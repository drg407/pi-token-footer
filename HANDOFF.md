# HANDOFF — v0.1.0 shipped on GitHub and installed in user's pi; all green (2026-09-09)

You are walking into a finished, published, single-commit pi extension package: a
two-line token/cost/time footer (`last` = most recent response, `total` = session
cumulative) that replaces pi's cryptic built-in footer. It is public on GitHub,
installed in the user's pi from the git source, and the user has seen it render.
Nothing is broken; the only open item is an optional `npm publish` that waits on
the user.

## Where we are

- **Done + verified (2026-09-09):**
  - Built the extension + 12-check render test + typecheck + docs, commit `642fb19`
    (the only commit). Evidence: `test/mock-footer.test.ts` (12 checks, run green;
    RED-confirmed twice this session) and `VERIFIED.md` (live TUI runs with real
    output: fresh session, seeded session with cross-checked numbers, installed
    copy).
  - Published: `gh repo create drg407/pi-token-footer --public --source . --push`
    — https://github.com/drg407/pi-token-footer (user-approved).
  - Installed in user's pi: `pi install git:github.com/drg407/pi-token-footer`
    (replaced an earlier dev-path install); verified rendering from the installed
    copy — `VERIFIED.md` §4.
  - Name availability: `pi-token-footer` free on npm and pi.dev catalog (checked
    2026-09-09 — `VERIFIED.md` §1).
- **Unpushed:** none — `git log origin/main..HEAD --oneline` is empty.
- **Queued:**
  1. `npm publish` of `pi-token-footer@0.1.0` — **decider: the user** (they said
     "optional later… say the word"). Artifact: npm package `pi-token-footer`.

## Next work (candidates in readiness order)

- **npm publish** — trigger: user gives go-ahead. Steps: `npm login` (if needed),
  `npm publish` from repo root; then `pi install npm:pi-token-footer` works for
  others and the package appears on the pi.dev catalog.
- **Verify `(sub)` marker on a live subscription** — trigger: user logs in with
  Claude Pro/Max or Codex (ChatGPT Plus/Pro) via `/login`. Re-run the capture
  technique from `VERIFIED.md` §3 in a session with ≥1 response; confirm `$… (sub)`
  on the total line. (Mock-verified only so far — `VERIFIED.md` "Not yet verified".)

## Most recent commits

| Commit | What | Change (one line) | Evidence |
|--------|------|-------------------|----------|
| `642fb19` | v0.1.0 (2026-09-09) | Extension, 12-check render test, package.json (`type: module`, pi manifest → `./src/index.ts`, optional peers), README, LICENSE | `test/mock-footer.test.ts` 12/12 + `VERIFIED.md` §2–4 |

## Standing rules (outlived the last plan — still in force)

- **No push without explicit user go-ahead.** (This repo was pushed once, with
  explicit approval; the rule still applies to every future push.)
- **pi-injection-guard blocks ALL `rm` in bash** (even single files) — it is the
  user's own installed extension. Relocate test artifacts with `mv`, never `rm`.
- **pi's TUI never exits on stdin EOF** — any live-TUI capture must be bounded
  (`( { sleep N; } | script -q cap.txt pi … ) &` + `sleep` + `kill $BGPID`),
  never a blocking pipe.
- **`pkill -f <pattern>` self-matches your own shell's cmdline** — use `pkill -x`
  or build the pattern from split string fragments.
- One decider per queued item; state claims are re-derived in-turn, never
  inherited from this file.

## Environment gotchas (durable, verified by repro)

- **Session entry timestamps are ISO STRINGS** (`SessionEntryBase.timestamp:
  string`), not Unix-ms numbers — even though `AssistantMessage.timestamp` is a
  number. Scar: first version's `Number()` coercion turned every real timestamp
  into NaN and silently dropped the `⏱`/`⚡` columns; mock tests with number
  timestamps stayed green the whole time. Fix: `Date.parse` for strings
  (`tsMs()` in `src/index.ts`); tests now seed ISO strings to stay faithful.
- **Live-TUI capture without tmux** (no tmux on this machine):
  `{ sleep 14; } | script -q cap.txt pi …` from the target cwd, then
  `perl -pe 's/\e\[[0-9;?]*[a-zA-Z]//g; …'` to strip ANSI, `grep -E "^last|^total"`.
  Proven in `VERIFIED.md` §2–3.
- **User's default pi model is local** (`llama-server` host, `qwen-q4`) — no
  catalog pricing, so the `$` column does not render in their normal sessions.
  Not a bug.
- pi API surface here is pinned to **pi 0.85.1** (`setFooter` factory,
  `session_start`/`message_end` events, `ctx.sessionManager.getEntries()`,
  `Usage`/`ModelRegistry` types). A pi upgrade is the thing most likely to break
  the package.

## Test surface (state at handoff)

- `node --experimental-strip-types test/mock-footer.test.ts` → **12 checks**
  (last actual run 2026-09-09: all pass; suite went RED this session against a
  +7-token bug and against `Number()` timestamp coercion — it can fail).
- `npx tsc --noEmit` → 0 errors (last run 2026-09-09).
- Re-run: `npm install && npm run typecheck && node --experimental-strip-types test/mock-footer.test.ts`
  (devDeps include the pi packages; runtime peers resolve from the host pi install).

## Session-start checklist

1. `git status --short && git log origin/main..HEAD --oneline` — expect: both
   empty (clean tree, nothing unpushed).
2. `node --experimental-strip-types test/mock-footer.test.ts` — expect final line:
   `12 checks passed`.
3. `pi list | grep -A1 token-footer` — expect:
   `git:github.com/drg407/pi-token-footer` + a path under
   `~/.pi/agent/git/github.com/drg407/pi-token-footer`.
