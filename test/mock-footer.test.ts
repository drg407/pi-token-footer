/**
 * Mock render test for pi-token-footer.
 *
 * Imports the real extension, feeds it a mock pi API + mock session entries,
 * and asserts on the rendered footer lines. Run with:
 *
 *   node --experimental-strip-types test/mock-footer.test.ts
 *
 * Exits non-zero on the first failure.
 */

import assert from "node:assert";
import { visibleWidth } from "@earendil-works/pi-tui";
import factory from "../src/index.ts";

type UsageLike = {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cost: { input: number; output: number; cacheRead: number; cacheWrite: number; total: number };
};

const mkUsage = (o: Partial<{ i: number; o: number; cr: number; cw: number; cost: number }>): UsageLike => ({
	input: o.i ?? 0,
	output: o.o ?? 0,
	cacheRead: o.cr ?? 0,
	cacheWrite: o.cw ?? 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: o.cost ?? 0 },
});

type Entry = { type: string; timestamp: number | string; message?: { role: string; usage?: UsageLike }; usage?: UsageLike };

const now = Date.now();
const T0 = now - 600_000; // session started 10 minutes ago
// Real session entries carry ISO string timestamps (SessionEntryBase.timestamp: string).
const iso = (ms: number): string => new Date(ms).toISOString();

function makeEnv(entries: Entry[], opts: { oauth?: boolean; sub?: boolean; model?: boolean; window?: number } = {}) {
	const setFooterCalls: Array<unknown> = [];
	const commands: Record<string, { handler: (a: string, ctx: unknown) => Promise<void> }> = {};
	const handlers: Record<string, Array<(e: unknown, ctx: unknown) => void>> = {};

	const pi = {
		on: (name: string, h: (e: unknown, ctx: unknown) => void) => {
			(handlers[name] ??= []).push(h);
		},
		registerCommand: (name: string, def: { handler: (a: string, ctx: unknown) => Promise<void> }) => {
			commands[name] = def;
		},
	};
	factory(pi as never);

	const ctx = {
		mode: "tui",
		model: opts.model === false ? undefined : { id: "test-model", provider: "testprov", ...(opts.window !== undefined ? { contextWindow: opts.window } : {}) },
		modelRegistry: {
			isUsingOAuth: () => opts.oauth ?? false,
			getProvider: () => (opts.sub ? { auth: { oauth: { isSubscription: true } } } : { auth: {} }),
		},
		sessionManager: {
			getEntries: () => entries,
			getCwd: () => "/home/u/proj",
			getSessionName: () => undefined,
		},
		ui: {
			setFooter: (f: unknown) => setFooterCalls.push(f),
			notify: () => {},
		},
	};

	const start = handlers["session_start"]!;
	assert.ok(start.length === 1, "exactly one session_start handler registered");
	start[0]({}, ctx);

	return { setFooterCalls, commands, ctx, handlers };
}

function renderLines(setFooterCalls: Array<unknown>, width: number, statuses?: Map<string, string>): string[] {
	const f = setFooterCalls[setFooterCalls.length - 1] as (
		tui: { requestRender(): void },
		theme: { fg: (s: string, t: string) => string },
		data: { getGitBranch(): string; onBranchChange(cb: () => void): () => void; getExtensionStatuses(): Map<string, string> },
	) => { dispose(): void; invalidate(): void; render(w: number): string[] };
	assert.ok(typeof f === "function", "setFooter called with a factory");
	const comp = f(
		{ requestRender: () => {} },
		{ fg: (_s, t) => t },
		{ getGitBranch: () => "main", onBranchChange: () => () => {}, getExtensionStatuses: () => statuses ?? new Map() },
	);
	return comp.render(width);
}

let passed = 0;
const check = async (name: string, fn: () => void | Promise<void>) => {
	await fn();
	passed++;
	console.log(`ok   ${name}`);
};

// 1. Empty session: no entries at all.
await check("empty session -> 0s, no cost/time, identity kept", () => {
	const { setFooterCalls } = makeEnv([]);
	const [l1, l2] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  –");
	assert.ok(l2.startsWith("total ↑0 ↓0"), `got: ${l2}`);
	assert.ok(!l2.includes("$"), "no cost shown");
	assert.ok(!l2.includes("⏱"), "no time shown yet");
	assert.ok(l2.includes("/home/u/proj (main)"), "identity kept");
	assert.ok(l2.includes("test-model"), "model shown");
});

// 2. One normal response, known numbers.
await check("single response -> exact last line, total accumulates", () => {
	const A = mkUsage({ i: 100, o: 40, cr: 500, cw: 50, cost: 0.0039 }); // in=650 out=40
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 3200), message: { role: "assistant", usage: A } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const [l1, l2] = renderLines(setFooterCalls, 100);
	// rate = out/duration = 40/3.2s = 12.5 -> "12.5 tok/s" (output-only generation speed)
	assert.strictEqual(l1, "last  ↑650 ↓40 ⏱ 3.2s ⚡12.5 tok/s $0.0039");
	assert.ok(l2.startsWith("total ↑650 ↓40 $0.0039 ⏱"), `got: ${l2}`);
	assert.ok(/⏱ (9|10)m\b/.test(l2), `session age ~10m: ${l2}`);
	assert.ok(!l2.includes("⚡"), `total line shows no rate (removed: (in+out)÷age is not a speed): ${l2}`);
});

// 3. Assistant entry without usage (hostile: field missing).
await check("assistant entry missing usage -> no crash, contributes 0", () => {
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 1000), message: { role: "assistant" } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const [l1] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  –", "no usage -> no last line content");
});

// 4. All-zero usage (legitimate value that truthiness checks drop).
await check("all-zero usage -> shows ↑0 ↓0, no cost", () => {
	const Z = mkUsage({});
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 500), message: { role: "assistant", usage: Z } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const [l1] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  ↑0 ↓0");
});

// 5. toolResult usage counts in total only, not in last.
await check("toolResult usage -> total only", () => {
	const A = mkUsage({ i: 10, o: 5, cost: 0.01 });
	const TR = mkUsage({ i: 7, o: 3, cost: 0.02 });
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 2000), message: { role: "assistant", usage: A } },
		{ type: "message", timestamp: iso(T0 + 4000), message: { role: "toolResult", usage: TR } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const [l1, l2] = renderLines(setFooterCalls, 100);
	assert.ok(l1.startsWith("last  ↑10 ↓5"), `last must be assistant only: ${l1}`);
	assert.ok(l2.startsWith("total ↑17 ↓8 $0.030"), `got: ${l2}`);
});

// 6. compaction entry usage counts in total only.
await check("compaction usage -> total only", () => {
	const C = mkUsage({ i: 1000, o: 200, cost: 0.5 });
	const entries: Entry[] = [{ type: "compaction", timestamp: iso(T0), usage: C }];
	const { setFooterCalls } = makeEnv(entries);
	const [l1, l2] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  –");
	assert.ok(l2.startsWith("total ↑1,000 ↓200 $0.500"), `got: ${l2}`);
});

// 7. Subscription provider: (sub) marker even with zero cost.
await check("subscription provider -> (sub) marker, estimate cost", () => {
	const Z = mkUsage({});
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 500), message: { role: "assistant", usage: Z } },
	];
	const { setFooterCalls } = makeEnv(entries, { oauth: true, sub: true });
	const [l1, l2] = renderLines(setFooterCalls, 100);
	assert.ok(l1.includes("$0.000"), `last shows estimate: ${l1}`);
	assert.ok(l2.includes("$0.000 (sub)"), `total shows (sub): ${l2}`);
});

// 8. Narrow width: both lines fit, no crash.
await check("narrow terminal (width 20) -> truncated, fits", () => {
	const A = mkUsage({ i: 123456, o: 654321, cr: 999, cw: 1, cost: 12.345 });
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 3200), message: { role: "assistant", usage: A } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const lines = renderLines(setFooterCalls, 20);
	assert.strictEqual(lines.length, 2);
	for (const line of lines) assert.ok(visibleWidth(line) <= 20, `line too wide: "${line}"`);
});

// 9. Reversed timestamps (hostile): duration clamps to 0, no crash.
await check("reversed timestamps -> clamped, no time shown", () => {
	const A = mkUsage({ i: 5, o: 5, cost: 0.01 });
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0 + 9000), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 1000), message: { role: "assistant", usage: A } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const [l1] = renderLines(setFooterCalls, 100);
	assert.ok(l1 === "last  ↑5 ↓5 $0.010", `got: ${l1}`);
});

// 10. Fresh session (<1s elapsed): no time/rate on total line.
await check("fresh session (<1s) -> no time or rate", () => {
	const A = mkUsage({ i: 5, o: 5, cost: 0.01 });
	const t = Date.now();
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(t), message: { role: "user" } },
		{ type: "message", timestamp: iso(t + 10), message: { role: "assistant", usage: A } },
	];
	const { setFooterCalls } = makeEnv(entries);
	const [, l2] = renderLines(setFooterCalls, 100);
	assert.ok(!l2.includes("⏱"), `no time: ${l2}`);
	assert.ok(!l2.includes("⚡"), `no rate: ${l2}`);
});

// 11. /token-footer toggles off (restores built-in) and back on.
await check("/token-footer toggles off and on", async () => {
	const { setFooterCalls, commands, ctx } = makeEnv([]);
	assert.strictEqual(setFooterCalls.length, 1, "installed on session_start");
	assert.ok(typeof setFooterCalls[0] === "function");
	const cmd = commands["token-footer"];
	assert.ok(cmd, "command registered");
	await cmd.handler("", ctx);
	assert.strictEqual(setFooterCalls.length, 2);
	assert.strictEqual(setFooterCalls[1], undefined, "undefined restores built-in footer");
	await cmd.handler("", ctx);
	assert.strictEqual(setFooterCalls.length, 3);
	assert.ok(typeof setFooterCalls[2] === "function", "re-enables with a fresh factory");
});

// 12. Non-TUI mode: session_start must not install a footer.
await check("print mode -> no footer installed", () => {
	const setFooterCalls: Array<unknown> = [];
	const handlers: Record<string, Array<(e: unknown, ctx: unknown) => void>> = {};
	const pi = {
		on: (n: string, h: (e: unknown, ctx: unknown) => void) => {
			(handlers[n] ??= []).push(h);
		},
		registerCommand: () => {},
	};
	factory(pi as never);
	const ctx = {
		mode: "print",
		model: { id: "m", provider: "p" },
		modelRegistry: { isUsingOAuth: () => false, getProvider: () => undefined },
		sessionManager: { getEntries: () => [], getCwd: () => "/x", getSessionName: () => undefined },
		ui: { setFooter: (f: unknown) => setFooterCalls.push(f), notify: () => {} },
	};
	handlers["session_start"]![0]({}, ctx);
	assert.strictEqual(setFooterCalls.length, 0, "no footer in print mode");
});

// 13. Known context window -> ctx % on last line (handoff timing).
await check("known context window -> ctx % on last line", () => {
	const A = mkUsage({ i: 150, o: 40, cr: 500, cw: 0, cost: 0 }); // in=650
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 3200), message: { role: "assistant", usage: A } },
	];
	const { setFooterCalls } = makeEnv(entries, { window: 1000 });
	const [l1] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  ↑650 ↓40 ⏱ 3.2s ⚡12.5 tok/s ctx 65%");
});

// 14. Zero tokens in with known window -> no ctx segment (zero handled, not dropped).
await check("zero tokens in + known window -> no ctx segment", () => {
	const Z = mkUsage({});
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 500), message: { role: "assistant", usage: Z } },
	];
	const { setFooterCalls } = makeEnv(entries, { window: 1000 });
	const [l1] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  ↑0 ↓0");
});

// 15. Tiny fill -> "<1%", never a misleading "0%".
await check("tiny fill -> ctx <1%", () => {
	const A = mkUsage({ i: 5, o: 5, cost: 0.01 });
	const entries: Entry[] = [
		{ type: "message", timestamp: iso(T0), message: { role: "user" } },
		{ type: "message", timestamp: iso(T0 + 900), message: { role: "assistant", usage: A } },
	];
	const { setFooterCalls } = makeEnv(entries, { window: 1000 });
	const [l1] = renderLines(setFooterCalls, 100);
	assert.strictEqual(l1, "last  ↑5 ↓5 $0.010 ctx <1%");
});

// 16. Extension statuses (e.g. deepseek-peak-notifier) -> third line, keys sorted.
await check("extension statuses -> third line, sorted by key", () => {
	const { setFooterCalls } = makeEnv([]);
	const statuses = new Map<string, string>([
		["deepseek-peak", "deepseek: off-peak"],
		["aaa", "alpha"],
	]);
	const lines = renderLines(setFooterCalls, 100, statuses);
	assert.strictEqual(lines.length, 3, `expected 3 lines: ${JSON.stringify(lines)}`);
	assert.strictEqual(lines[2], "alpha deepseek: off-peak", `got: ${lines[2]}`);
});

// 17. Hostile status values: non-string + control chars -> sanitized, no crash.
await check("hostile status values -> sanitized, no crash", () => {
	const { setFooterCalls } = makeEnv([]);
	const statuses = new Map<string, unknown>([["a", 42], ["b", "evil\nnewline"]]);
	const lines = renderLines(setFooterCalls, 100, statuses as Map<string, string>);
	assert.strictEqual(lines.length, 3, `expected 3 lines: ${JSON.stringify(lines)}`);
	assert.ok(!lines[2].includes("\n"), `control char survived: ${JSON.stringify(lines[2])}`);
	assert.ok(lines[2].includes("42"), `non-string value stringified: ${JSON.stringify(lines[2])}`);
	assert.ok(lines[2].includes("evilnewline"), `stripped chars joined: ${JSON.stringify(lines[2])}`);
});

// 18. Status line + narrow width -> truncated, fits.
await check("status line, narrow width (20) -> truncated, fits", () => {
	const { setFooterCalls } = makeEnv([]);
	const statuses = new Map<string, string>([["deepseek-peak", "deepseek: off-peak and a bit more"]]);
	const lines = renderLines(setFooterCalls, 20, statuses);
	assert.strictEqual(lines.length, 3, `expected 3 lines: ${JSON.stringify(lines)}`);
	for (const line of lines) assert.ok(visibleWidth(line) <= 20, `line too wide: "${line}"`);
});

// 19. Empty-string status value -> no crash, key never printed.
await check("empty status value -> no crash, no key text", () => {
	const { setFooterCalls } = makeEnv([]);
	const statuses = new Map<string, string>([["somesecret", ""]]);
	const lines = renderLines(setFooterCalls, 100, statuses);
	assert.strictEqual(lines.length, 3, `expected 3 lines: ${JSON.stringify(lines)}`);
	assert.ok(!lines[2].includes("somesecret"), `key must not be printed: ${JSON.stringify(lines[2])}`);
});

console.log(`\n${passed} checks passed`);
