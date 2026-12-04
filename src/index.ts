/**
 * pi-token-footer — plain-language two-line token/cost/time footer for pi.
 *
 *   last  ↑12,894 ↓812 ⏱ 3.2s ⚡254 tok/s $0.0021 ctx 6%
 *   total ↑16,102 ↓373 ⏱ 14s $0.142 (sub)   ~/pi (main) claude-sonnet-4-5
 *
 * What the numbers mean:
 * - last  : the most recent response only (tokens, context fill, cost, how long it
 *           took, generation speed).
 * - total : session cumulative (all responses, including compaction/branch-summary
 *           and tool-reported usage, plus recorded `usage` entries — a subagent leg's
 *           spend or a cache warm, neither of which is an assistant message). Same
 *           accounting as pi's built-in footer.
 * - ↑ in  : prompt tokens sent to the model (fresh input + cache-read + cache-write).
 * - ctx   : last line only — current context fill: the last request's prompt tokens
 *           as a % of the model's context window. This is the number to watch for
 *           when to hand off / start a new session. Hidden when the model has no
 *           known window or there are no prompt tokens yet.
 * - ↓ out : tokens the model generated (includes reasoning tokens).
 * - $     : pi's own per-request cost (model-catalog pricing). "(sub)" marks an
 *           OAuth subscription provider (e.g. Claude Pro/Max, Codex via ChatGPT
 *           Plus/Pro) — the figure is a catalog-price estimate, not your bill.
 * - ⏱     : elapsed (last: response duration; total: since session start).
 * - ⚡     : last line only: output ÷ response duration (generation speed, how fast
 *           the model produces text, ~30–100 tok/s). The total line shows no rate —
 *           an (in+out)÷age figure there is not a speed: most of "in" is re-sent
 *           prompt (never generated) and the age includes your reading time.
 *
 * /token-footer toggles this footer; the built-in footer is restored when off.
 * If a glyph shows as a box in your terminal font, change it in GLYPHS below.
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Usage } from "@earendil-works/pi-ai";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

/** Display glyphs. Swap any of these if your terminal font lacks them. */
const GLYPHS = {
	in: "↑",
	out: "↓",
	time: "⏱",
	rate: "⚡",
} as const;

type SessionEntryLike = {
	type: string;
	/** Unix ms as a number on message entries; some entry types carry it as a string. */
	timestamp: number | string;
	message?: { role: string; usage?: Usage };
	usage?: Usage;
};

const tsMs = (v: number | string): number | undefined => {
	// Entry timestamps are ISO strings; some embedded messages use Unix ms numbers.
	const n = typeof v === "number" ? v : Date.parse(v);
	return Number.isFinite(n) ? n : undefined;
};

const USAGE_KEYS = ["input", "output", "cacheRead", "cacheWrite"] as const;

/** Entry usage is data written by other code (recorded usage entries, older pi): coerce, never concatenate. */
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** All prompt tokens sent to the model (fresh input + cached portions). */
const inOf = (usage: Usage): number => num(usage.input) + num(usage.cacheRead) + num(usage.cacheWrite);
/** Tokens the model generated (reasoning tokens are a subset of output). */
const outOf = (usage: Usage): number => num(usage.output);
/** Only pi's own `cost` object shape is trusted; a malformed cost contributes 0. */
const costOf = (usage: Usage): number => (usage.cost && typeof usage.cost === "object" ? num(usage.cost.total) : 0);

const fmtInt = (n: number): string => Math.round(n).toLocaleString("en-US");

const fmtElapsed = (ms: number): string => {
	const s = ms / 1000;
	if (s < 10) return `${s.toFixed(1)}s`;
	if (s < 60) return `${Math.floor(s)}s`;
	const m = Math.floor(s / 60);
	if (m < 60) return `${m}m ${Math.floor(s % 60)}s`;
	const h = Math.floor(m / 60);
	return `${h}h ${m % 60}m`;
};

const fmtCost = (cost: number): string => `$${cost === 0 ? "0.000" : cost.toFixed(cost < 0.01 ? 4 : 3)}`;
const fmtRate = (rate: number): string => (rate >= 100 ? `${fmtInt(rate)} tok/s` : `${rate.toFixed(1)} tok/s`);

export default function (pi: ExtensionAPI) {
	let enabled = true;
	let requestRender: (() => void) | undefined;

	type Stats = { tokensIn: number; tokensOut: number; cost: number; firstTs: number | undefined };

	const computeTotals = (ctx: ExtensionContext): Stats => {
		let tokensIn = 0;
		let tokensOut = 0;
		let cost = 0;
		let firstTs: number | undefined;
		for (const entry of ctx.sessionManager.getEntries() as SessionEntryLike[]) {
			if (firstTs === undefined) firstTs = tsMs(entry.timestamp);
			if (entry.type === "message" && entry.message) {
				const usage = entry.message.usage;
				if (usage && (entry.message.role === "assistant" || entry.message.role === "toolResult")) {
					tokensIn += inOf(usage);
					tokensOut += outOf(usage);
					cost += costOf(usage);
				}
			} else if (
				(entry.type === "branch_summary" || entry.type === "compaction" || entry.type === "usage") && entry.usage
			) {
				// "usage" entries are recorded usage that is not an assistant message: a subagent
				// leg (pi.appendUsage) or pi's own cache warm. Unknown `kind` values count as
				// normal usage, per the session-format spec.

				tokensIn += inOf(entry.usage);
				tokensOut += outOf(entry.usage);
				cost += costOf(entry.usage);
			}
		}
		return { tokensIn, tokensOut, cost, firstTs };
	};

	/** The last assistant response and how long it took (ms), or undefined. */
	const lastResponse = (ctx: ExtensionContext): { usage: Usage; durationMs: number } | undefined => {
		const entries = ctx.sessionManager.getEntries() as SessionEntryLike[];
		let lastIdx = -1;
		for (let i = entries.length - 1; i >= 0; i--) {
			const e = entries[i];
			if (e.type === "message" && e.message?.role === "assistant" && e.message.usage) {
				lastIdx = i;
				break;
			}
		}
		if (lastIdx === -1) return undefined;
		const last = entries[lastIdx]!;
		const prev = lastIdx > 0 ? entries[lastIdx - 1] : undefined;
		const lastTs = tsMs(last.timestamp);
		const prevTs = prev ? tsMs(prev.timestamp) : undefined;
		const durationMs = lastTs !== undefined && prevTs !== undefined ? Math.max(0, lastTs - prevTs) : 0;
		return { usage: last.message!.usage!, durationMs };
	};

	const isSubscription = (ctx: ExtensionContext): boolean => {
		const model = ctx.model;
		if (!model) return false;
		return (
			ctx.modelRegistry.isUsingOAuth(model) &&
			ctx.modelRegistry.getProvider(model.provider)?.auth?.oauth?.isSubscription === true
		);
	};

	const lastLine = (ctx: ExtensionContext): string => {
		const last = lastResponse(ctx);
		if (!last) return "last  –";
		const inTok = inOf(last.usage);
		const parts = [`↑${fmtInt(inTok)}`];
		parts.push(`↓${fmtInt(outOf(last.usage))}`);
		if (last.durationMs >= 1000) {
			parts.push(`${GLYPHS.time} ${fmtElapsed(last.durationMs)}`);
			// Generation speed: output tokens ÷ response window (not in+out — that counts
			// prompt/cache tokens as if they were generated and reads ~30–75× too high).
			const rate = (outOf(last.usage) / last.durationMs) * 1000;
			parts.push(`${GLYPHS.rate}${fmtRate(rate)}`);
		}
		const cost = costOf(last.usage);
		if (cost > 0 || isSubscription(ctx)) parts.push(fmtCost(cost));
		// Context fill (handoff timing), last on the line: last request's prompt tokens vs the model's window.
		const window = ctx.model?.contextWindow;
		if (typeof window === "number" && window > 0 && inTok > 0) {
			// Threshold on the RAW pct: Math.round(0.5) is 1, which would print "1%"
			// for anything up to 1.49% and make the <1% branch dead code.
			const pct = (inTok / window) * 100;
			parts.push(`ctx ${pct < 1 ? "<1%" : `${Math.round(pct)}%`}`);
		}
		return `last  ${parts.join(" ")}`;
	};

	const totalLine = (ctx: ExtensionContext): string => {
		const { tokensIn, tokensOut, cost, firstTs } = computeTotals(ctx);
		const parts = [`↑${fmtInt(tokensIn)}`, `↓${fmtInt(tokensOut)}`];
		const sub = isSubscription(ctx);
		if (cost > 0 || sub) parts.push(`${fmtCost(cost)}${sub ? " (sub)" : ""}`);
		const elapsedMs = firstTs !== undefined ? Math.max(0, Date.now() - firstTs) : 0;
		if (elapsedMs >= 1000) {
			parts.push(`${GLYPHS.time} ${fmtElapsed(elapsedMs)}`);
			// No rate on the total line: (in+out)÷age is not a speed — most of "in" is
			// re-sent prompt (never generated) and the age includes the user's reading time.
		}
		return `total ${parts.join(" ")}`;
	};

	const install = (ctx: ExtensionContext) => {
		ctx.ui.setFooter((tui, theme, footerData) => {
			requestRender = () => tui.requestRender();
			const unsub = footerData.onBranchChange(() => tui.requestRender());
			return {
				dispose: unsub,
				invalidate() {},
				render(width: number): string[] {
					const home = process.env.HOME ?? process.env.USERPROFILE;
					let left = ctx.sessionManager.getCwd();
					if (home) left = left.replace(home, "~");
					const branch = footerData.getGitBranch();
					if (branch) left += ` (${branch})`;
					const sessionName = ctx.sessionManager.getSessionName();
					if (sessionName) left += ` • ${sessionName}`;
					if (ctx.model?.id) left += ` ${ctx.model.id}`;

					const l1 = lastLine(ctx);
					// Bottom line: totals on the left, identity on the right.
					const totals = theme.fg("dim", totalLine(ctx));
					const identity = theme.fg("dim", left);
					const pad = " ".repeat(Math.max(1, width - visibleWidth(totals) - visibleWidth(identity)));
					const lines = [truncateToWidth(l1, width), truncateToWidth(totals + pad + identity, width)];
					// Extension statuses (e.g. deepseek-peak-notifier): pi's built-in footer
					// renders them on a final dim line — keep that when replacing the footer.
					// Keys alphabetical, one line, values only. Status text is other
					// extensions' input: stringify + strip control chars before printing.
					const statuses = footerData.getExtensionStatuses();
					if (statuses.size > 0) {
						const statusLine = Array.from(statuses.entries())
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([, text]) => String(text).replace(/[\u0000-\u001f\u007f]/g, ""))
							.join(" ");
						lines.push(truncateToWidth(statusLine, width, theme.fg("dim", "...")));
					}
					return lines;
				},
			};
		});
	};

	pi.on("session_start", (_event, ctx) => {
		if (enabled && ctx.mode === "tui") install(ctx);
	});

	pi.on("message_end", () => {
		requestRender?.();
	});

	pi.registerCommand("token-footer", {
		description: "Toggle the two-line token/cost/time footer (off restores the built-in footer)",
		handler: async (_args, ctx) => {
			enabled = !enabled;
			if (enabled) {
				if (ctx.mode === "tui") install(ctx);
				ctx.ui.notify("Token footer: on", "info");
			} else {
				ctx.ui.setFooter(undefined);
				ctx.ui.notify("Token footer: off (built-in footer restored)", "info");
			}
		},
	});
}
