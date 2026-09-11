# VERIFIED — environment-dependent runs (not covered by the test suite)

The test suite (`test/mock-footer.test.ts`) covers render logic against mock data.
Live pi-TUI behavior depends on the installed pi, terminal, and auth state, so it
is recorded here: command, real output, date.

## 1. Package name availability — 2026-09-09

```
$ npm view pi-token-footer name version
npm error code E404   # name free
$ npm view @drg407/pi-token-footer name
npm error code E404   # scoped variant also free
$ curl -s -o /dev/null -w "%{http_code}" https://pi.dev/packages/pi-token-footer
404                   # not in pi.dev catalog (catalog = published-to-npm)
```

## 2. Live TUI, fresh session (no responses yet) — 2026-09-09

Command (from `/tmp/pi-footer-test`):

```
{ sleep 12; } | script -q capture.txt pi
```

Footer lines after ANSI-strip (terminal 200x50, default model `qwen-q4` local llama-server):

```
last  –
total ↑0 ↓0                                  /private/tmp/pi-footer-test qwen-q4
```

## 3. Live TUI, seeded session with a completed response — 2026-09-09

Seeded a real session file (`type:session` v3 header + user + assistant entry;
assistant usage: input 100, output 40, cacheRead 500, cacheWrite 50, cost.total 0.0039,
response 3.2 s after the user message). Command:

```
{ sleep 14; } | script -q capture3.txt pi --session ~/.pi/agent/sessions/--private-tmp-pi-footer-test--/1700000000000_seeded0.jsonl
```

Footer lines after ANSI-strip:

```
last  ↑650 ↓40 ⏱3.2s ⚡214 tok/s $0.0039
total ↑650 ↓40 $0.0039 ⏱11m 8s ⚡1.0 tok/s   /private/tmp/pi-footer-test qwen-q4
```

Cross-check (independent of the extension): in = 100+500+50 = 650 ✓; out = 40 ✓;
cost 0.0039 ✓; 690 tokens / ~11 min ≈ 1.0 tok/s ✓. The `⚡214` vs 215.6 expected is
ms-level drift between the two `Date.now()` calls that seeded the timestamps —
arithmetic verified exactly in mock check 2 (deterministic timestamps).

## 4. Installed-from-git copy renders — 2026-09-09

```
$ pi remove ../../Developer/pi/pi-token-footer
Removed ../../Developer/pi/pi-token-footer
$ pi install git:github.com/drg407/pi-token-footer
Installed git:github.com/drg407/pi-token-footer        # npm install ran: 0 vulnerabilities
$ pi list | grep -A1 token-footer
  git:github.com/drg407/pi-token-footer
    /Users/david.guevara/.pi/agent/git/github.com/drg407/pi-token-footer
```

Live TUI on the installed copy (fresh session, same capture technique as #2) rendered:

```
last  –
total ↑0 ↓0                                  /private/tmp/pi-footer-test qwen-q4
```

## 5. Live TUI, seeded session, new footer (ctx % + no total rate) — 2026-09-09

Seeded a fresh session file (same shape as #3; provider `llamacpp` so the model
restores cleanly — `local-llm` produced a restore warning and fell back). Command from
the repo root:

```
{ sleep 14; } | script -q cap6.txt pi -ne -e ./src/index.ts --session ~/.pi/agent/sessions/--private-tmp-pi-footer-test--/1700000000002_seeded2.jsonl
```

`-ne` disables extension discovery so ONLY the working-tree code runs (the installed
git clone was still at v0.1.0 — see below). Footer lines after ANSI-strip
(80-col default terminal; total line tail truncated by width, by design):

```
last  ↑650 ctx <1% ↓40 ⏱ 3.2s ⚡12.5 tok/s $0.0039
total ↑650 ↓40 $0.0039
```

- `ctx <1%`: 650 prompt tokens vs the model's known window (650/window < 1%).
- `⚡12.5 tok/s` = 40 out ÷ 3.2 s — output-only, exact.
- `total` line shows **no rate** (removed: (in+out)÷age is not a speed).
- Same capture without `-ne` (installed clone, v0.1.0) rendered the OLD format:
  `last  ↑650 ↓40 ⏱3.2s ⚡216 tok/s … / total ↑650 ↓40 $0.0039 ⏱10m 0s ⚡1.1 tok/s` —
  proof the live footer only changes after **push + pi update of the git install**.

## Not yet verified (becomes work when the condition holds)

- **`(sub)` marker + `$` on a real subscription provider** — local `qwen-q4` has no
  catalog pricing, so the cost column has never rendered with live data. Trigger:
  user logs in with Claude Pro/Max or Codex (ChatGPT Plus/Pro) via `/login`, then
  re-run the capture technique from #2 in a session with at least one response.

## 2026-09-11 — extension status third line (v0.1.1)

- Runtime suite: `node --experimental-strip-types test/mock-footer.test.ts` →
  **19/19 ok** (was 15; +4 status-line checks: sorted third line, hostile
  non-string/control-char values, narrow-width truncation, empty value).
- RED first: check 16 went red against the unmodified source
  (`expected 3 lines … 2 !== 3`), green after the fix.
- `npm run typecheck` is blocked in this checkout by missing peer type
  declarations (TS2688 'node', then TS2307/TS7006 on the symlinked
  @earendil-works packages) — proven pre-existing: the stashed (unmodified)
  code fails with MORE errors. Runtime execution is the verification.
- Third line in a real TUI: **verified 2026-09-11** — user's TUI screenshot
  (`pi --model deepseek/deepseek-v4-pro`) shows the footer's third line
  `deepseek: off-peak` plus the notifier's visible `Warning: ✅ Off-Peak Hours`.
