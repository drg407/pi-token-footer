# HANDOFF — v0.1.0 published; two footer fixes landed locally, unpushed (2026-09-09)

You are walking into a published pi extension package — a two-line token/cost/time
footer (`last` = most recent response, `total` = session cumulative) that replaces pi's
cryptic built-in footer. Two small fixes were made this session and are committed locally
but **NOT pushed**, so the user's live git-installed pi does not show them yet. The main
open item is pushing those fixes (needs user go-ahead); `npm publish` and a live `(sub)`
check remain queued from before.

## Where we are

- **Done + verified this session (2026-09-09):**
  - `6ec7f21` — space after the `⏱` clock glyph on both lines (`⏱ 3.2s`, was `⏱3.2s`).
  - `c00bc67` — `last`-line `⚡` is now **output-only generation speed** (`out ÷ duration`),
    not `(in+out)/duration`. The old formula counted prompt tokens (≈93–98% of "in" is
    cache-read) as generated throughput and read ~30–75× too high (real session this
    session: showed ~2,000 tok/s while actual generation was ~66 tok/s). `total`-line `⚡`
    is unchanged (`(in+out)/session age`). Verified against the live session JSONL (read-only
    recompute) and the mock test.
  - `6b37d28` — made the README + src-header example's `last`-line rate consistent with the
    new formula (254, was 660).
  - Evidence: `test/mock-footer.test.ts` (12 checks, green this session) + `npx tsc --noEmit`
    (0 errors). Real-session numbers in the gotchas below.
- **Unpushed (4):** `a8338a0` (prior HANDOFF — was never pushed), `6ec7f21`, `c00bc67`,
  `6b37d28`. origin/main = `642fb19` (the v0.1.0 tag). The prior handoff's "unpushed: none"
  was stale.
- **Queued:**
  1. **Push the 4 unpushed commits** — **decider: the user** (no push without explicit
     go-ahead). Artifact: GitHub `drg407/pi-token-footer` main → HEAD. This is what makes the
     two fixes visible to the user's live pi (after a pi pull — see gotcha).
  2. **npm publish** `pi-token-footer` — **decider: the user** (optional, "say the word").
     Publish as **0.1.1** — the two fixes postdate the `0.1.0` tag `642fb19`, so bump
     `version` in package.json first.

## Next work (candidates in readiness order)

- **Push** — trigger: user go-ahead. `git push origin main`. Then the user's live footer
  updates only after pi re-pulls the git install (see gotcha). After push, verify the new
  format renders on a live session (space + generation-speed tok/s).
- **npm publish** — trigger: user go-ahead. `npm version patch` (→0.1.1), `npm publish`.
  Then `pi install npm:pi-token-footer` works and it appears on the pi.dev catalog.
- **Verify `(sub)` marker live** — trigger: user logs in with Claude Pro/Max or Codex
  (ChatGPT Plus/Pro) via `/login`. Re-run the capture technique (VERIFIED.md §3) with ≥1
  response; confirm `$… (sub)` on the total line. (Mock-verified only so far.)

## Most recent commits

| Commit | What | Change (one line) | Evidence |
|--------|------|-------------------|----------|
| `6b37d28` | docs (2026-09-09) | Last-line example rate 660→254 to match output-only formula | mock 12/12 |
| `c00bc67` | footer (2026-09-09) | `last` `⚡` → output-only (out/duration); `total` unchanged | mock 12/12 + live-session recompute |
| `6ec7f21` | footer (2026-09-09) | Space after `⏱` glyph on both lines | mock 12/12 |
| `a8338a0` | HANDOFF (2026-09-09) | Prior handoff (v0.1.0 shipped) — unpushed | — |
| `642fb19` | v0.1.0 (= origin/main) | Initial package: extension + 12-check test + docs | VERIFIED.md §2–4 |

## Standing rules (outlived the last plan — still in force)

- **No push without explicit user go-ahead.** (Repo was pushed once with approval; still
  applies.)
- **pi-injection-guard blocks ALL `rm` in bash** (even single files) — the user's own
  installed extension. Relocate test artifacts with `mv`, never `rm`.
- **pi's TUI never exits on stdin EOF** — any live-TUI capture must be bounded
  (`{ sleep N; } | script -q cap.txt pi …` + `sleep` + `kill $BGPID`), never a blocking pipe.
- **`pkill -f <pattern>` self-matches your own shell's cmdline** — use `pkill -x` or
  split-fragment patterns.
- One decider per queued item; state claims are re-derived in-turn, never inherited from
  this file.

## Environment gotchas (durable, verified by repro)

- **`(in+out)/duration` for the `last`-line `⚡` is a misleading "tok/s".** It counts
  prompt tokens (mostly cache-read, re-sent each turn but not *generated*) as throughput.
  Real session 2026-09-09: last response in=27,428 (27,058 cache-read, 370 fresh),
  out=931, window 14.1 s → old formula ≈2,014 tok/s vs actual output speed 66 tok/s. This is
  why the fix is output-only on the `last` line. Repro: an inline `node -e` over
  `~/.pi/agent/sessions/<cwd-hash>/<latest>.jsonl` that sums each assistant entry's
  input/cacheRead/cacheWrite/output and prints both `(in+out)/dur` and `out/dur`.
- **Session entry timestamps are ISO STRINGS** (`SessionEntryBase.timestamp: string`), not
  Unix-ms numbers — even though `AssistantMessage.timestamp` is a number. Scar: the first
  version's `Number()` coercion turned every real timestamp into NaN and silently dropped
  the `⏱`/`⚡` columns while number-timestamp mock tests stayed green. Fix: `Date.parse` in
  `tsMs()`; tests seed ISO strings to stay faithful.
- **Live-TUI capture without tmux** (no tmux on this machine):
  `{ sleep 14; } | script -q cap.txt pi …` from the target cwd, then
  `perl -pe 's/\e\[[0-9;?]*[a-zA-Z]//g; …'` to strip ANSI, `grep -E "^last|^total"`.
  (Proven in VERIFIED.md §2–3.)
- **The user's default pi model is local** (`llama-server`, `qwen-q4`) — no catalog
  pricing, so the `$` column does not render in their normal sessions. Not a bug.
- **pi API surface here is pinned to pi 0.85.1** (`setFooter` factory, `session_start`/
  `message_end` events, `sessionManager.getEntries()`, `Usage`/`ModelRegistry` types). A pi
  upgrade is the most likely thing to break the package.
- **The live pi install is a git clone** at `~/.pi/agent/git/github.com/drg407/pi-token-footer`
  — it only reflects new commits after the user **pushes AND pi pulls/updates** that install.
  So after `git push`, the user must re-run pi / pull for the footer to actually change.

## Test surface (state at handoff)

- `node --experimental-strip-types test/mock-footer.test.ts` → **12 checks** (last actual run
  2026-09-09: all pass after the tok/s change; the single-response assertion now expects
  `⚡12.5 tok/s` = 40 out / 3.2 s).
- `npx tsc --noEmit` → 0 errors (last run 2026-09-09).
- Re-run: `node --experimental-strip-types test/mock-footer.test.ts && npx tsc --noEmit`
  (devDeps include the pi packages; runtime peers resolve from the host pi install).

## Session-start checklist

1. `git status --short && git log origin/main..HEAD --oneline` — expect: clean tree +
   **5** unpushed (this `HANDOFF` commit on top of `6b37d28`, `c00bc67`, `6ec7f21`,
   `a8338a0`); origin/main = `642fb19`. The substantive ones are the two fixes
   (`c00bc67`, `6ec7f21`), the docs (`6b37d28`), and the prior unpushed handoff
   (`a8338a0`).
2. `node --experimental-strip-types test/mock-footer.test.ts` — expect final line:
   `12 checks passed`.
3. `pi list | grep -A1 token-footer` — expect: `git:github.com/drg407/pi-token-footer` + a
   path under `~/.pi/agent/git/github.com/drg407/pi-token-footer`.
4. Ask the user whether to push the 4 unpushed commits (that gates the live pi showing the
   new footer).
