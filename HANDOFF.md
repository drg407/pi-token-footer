# HANDOFF — ctx % + no-total-rate landed locally, unpushed (2026-09-09)

You are walking into a published pi extension package — a two-line token/cost/time
footer (`last` = most recent response, `total` = session cumulative). This session
landed two behavior changes (committed locally, **NOT pushed**): a `ctx N%`
context-fill segment on the `last` line (handoff timing) and removal of the `⚡` rate
from the `total` line ((in+out)÷age is not a speed). The main open item is pushing
(needs user go-ahead); `npm publish` and a live `(sub)` check remain queued.

## Where we are

- **Done + verified this session (2026-09-09):**
  - `src/index.ts` — `last` line gains `ctx N%` between `↑in` and `↓out`: the last
    request's prompt tokens ÷ the model's `contextWindow`. Hidden when the model has
    no known window or `inTok == 0`; renders `<1%` (never a misleading `0%`) below 1%.
  - `src/index.ts` — `total` line no longer shows `⚡`: (in+out)÷session-age counts
    re-sent prompt tokens (never generated) and the user's reading time as "speed".
  - Bug caught by the new test 15 BEFORE this landed: `Math.round(0.5)` is `1`, so a
    `pct > 0 ? … : "<1%"` branch was dead code for 0.5–1.49%. Fixed: threshold on the
    RAW pct, round only for display.
  - `test/mock-footer.test.ts` — 12 → **15 checks** (13: known window → `ctx 65%`;
    14: zero-in + known window → no ctx segment; 15: tiny fill → `ctx <1%`).
    All 15 pass; `npx tsc --noEmit` 0 errors.
  - Live-verified (VERIFIED.md §5): seeded session + `pi -ne -e ./src/index.ts`
    rendered `last  ↑650 ctx <1% ↓40 ⏱ 3.2s ⚡12.5 tok/s $0.0039` /
    `total ↑650 ↓40 $0.0039`. Same capture WITHOUT `-ne` (installed clone at v0.1.0)
    rendered the OLD format — proof the live footer only changes after push + update.
  - README example + symbol table updated to the new format (ctx row added; ⚡ row now
    last-line-only).
- **Unpushed (7):** `a8338a0`, `6ec7f21`, `c00bc67`, `6b37d28`, `2daff97` (prior
  HANDOFF), the ctx/no-total-rate change, this HANDOFF. origin/main = `642fb19`
  (the v0.1.0 tag).
- **Queued:**
  1. **Push the unpushed commits** — **decider: the user** (no push without explicit
     go-ahead). After push, the user's live footer updates only after pi updates the
     git install (`pi update` or reinstall — see gotcha).
  2. **npm publish** `pi-token-footer` — **decider: the user** (optional, "say the
     word"). Publish as **0.1.1** — all changes postdate the `0.1.0` tag `642fb19`,
     so bump `version` in package.json first.
  3. **Verify `(sub)` marker live** — **decider: the user** (logs in with Claude
     Pro/Max or Codex via `/login`). Re-run the capture technique with ≥1 response;
     confirm `$… (sub)` on the total line. (Mock-verified only so far.)

## Most recent commits

| Commit | What | Change (one line) | Evidence |
|--------|------|-------------------|----------|
| (this) | HANDOFF (2026-09-09) | Fresh-state bridge for ctx % + no-total-rate | — |
| (this) | footer + docs (2026-09-09) | `last` gains `ctx N%`; `total` drops `⚡`; README + VERIFIED §5 | mock 15/15 + live §5 |
| `2daff97` | HANDOFF (2026-09-09) | Prior handoff (two fixes unpushed) — unpushed | — |
| `6b37d28` | docs (2026-09-09) | Last-line example rate 660→254 to match output-only formula | mock 12/12 |
| `c00bc67` | footer (2026-09-09) | `last` `⚡` → output-only (out/duration) | mock 12/12 + live recompute |
| `6ec7f21` | footer (2026-09-09) | Space after `⏱` glyph on both lines | mock 12/12 |
| `a8338a0` | HANDOFF (2026-09-09) | Prior handoff (v0.1.0 shipped) — unpushed | — |
| `642fb19` | v0.1.0 (= origin/main) | Initial package | VERIFIED.md §2–4 |

## Standing rules (outlived the last plan — still in force)

- **No push without explicit user go-ahead.**
- **pi-injection-guard blocks ALL `rm` in bash** (even single files) — relocate test
  artifacts with `mv`, never `rm`.
- **pi's TUI never exits on stdin EOF** — bound live captures (`{ sleep N; } |
  script -q cap.txt pi …` + `sleep` + `kill $BGPID` + `pkill -x script`).
- **`pkill -f <pattern>` self-matches your own shell's cmdline** — use `pkill -x`
  or split-fragment patterns.
- One decider per queued item; state claims are re-derived in-turn, never inherited.

## Environment gotchas (durable, verified by repro)

- **The live pi install is a git clone** at `~/.pi/agent/git/github.com/drg407/pi-token-footer`
  — it reflects new commits only after **push AND `pi update` (or reinstall)**.
  Demonstrated 2026-09-09 (VERIFIED §5): same seeded capture rendered old format from
  the clone, new format via `pi -ne -e ./src/index.ts`. To live-test working-tree
  code: `pi -ne -e ./src/index.ts --session <file>` from the repo root (`-ne`
  disables extension discovery; explicit `-e` still loads).
- **Seed files must use the user's real provider** — seeding `provider: "local-llm"`
  produced `Warning: Could not restore model local-llm/qwen-q4. Using llamacpp/qwen-q4`.
  The real provider is `llamacpp` (local llama-server, model `qwen-q4`).
- **`ctx <1%` threshold must be on the raw pct** — `Math.round(0.5)` is `1`, so
  rounding first kills the `<1%` branch for 0.5–1.49% (test 15 goes red).
- **`(in+out)/duration` is a misleading "tok/s"** — counts prompt tokens (mostly
  cache-read, never generated) as throughput. Real session 2026-09-09: showed ~2,014
  tok/s vs actual output speed 66 tok/s. Why `last` is output-only and `total` shows
  no rate at all.
- **Session entry timestamps are ISO STRINGS** — `Date.parse` in `tsMs()`; mock tests
  seed ISO strings to stay faithful. `Number()` coercion silently dropped `⏱`/`⚡`.
- **The user's default pi model is local** (`llamacpp/qwen-q4`) — no catalog pricing,
  so the `$` column does not render in their normal sessions. Not a bug. Its
  `contextWindow` IS known (live ctx rendered `<1%` for 650 tokens, §5).
- **pi API surface pinned to pi 0.85.1** (`setFooter` factory, `session_start`/
  `message_end` events, `sessionManager.getEntries()`, `Usage`/`ModelRegistry`,
  `ctx.model.contextWindow`). A pi upgrade is the most likely thing to break it.

## Test surface (state at handoff)

- `node --experimental-strip-types test/mock-footer.test.ts` → **15 checks** (last run
  2026-09-09: all pass).
- `npx tsc --noEmit` → 0 errors (last run 2026-09-09).
- Re-run: `node --experimental-strip-types test/mock-footer.test.ts && npx tsc --noEmit`

## Session-start checklist

1. `git status --short && git log origin/main..HEAD --oneline` — expect: clean tree +
   **7** unpushed on top of origin/main (`642fb19`).
2. `node --experimental-strip-types test/mock-footer.test.ts` — expect: `15 checks passed`.
3. `pi list | grep -A1 token-footer` — expect the git install; the clone is stale until
   push + `pi update`.
4. Ask the user: push the 7 unpushed commits? (gates the live footer showing ctx %).
