# pi-token-footer

A plain-language token/cost/time footer for the [pi coding agent](https://pi.dev) — two lines, plus a third when extensions set footer statuses.

```
last  ↑12,894 ↓812 ⏱ 3.2s ⚡254 tok/s $0.0021 ctx 6%
total ↑16,102 ↓373 ⏱ 14s $0.142 (sub)   ~/pi (main) claude-sonnet-4-5
```

pi's built-in footer shows `↑12k ↓1.3k R21k CH87.7% 5.2%/262k (auto)` — cryptic.
This footer shows the same data (plus per-response detail) in words:

| Symbol | Meaning |
|--------|---------|
| `last` | The **most recent response only**: tokens, context fill, cost, how long it took, its speed |
| `total` | **Session cumulative** across all responses (same accounting as pi's built-in footer: includes compaction/branch-summary, tool-reported usage, and recorded `usage` entries such as a subagent leg or a cache warm) |
| `↑` | Tokens **in** — prompt tokens sent to the model (fresh input + cache-read + cache-write) |
| `ctx` | `last` line only — **current context fill**: the last request's prompt tokens as a % of the model's context window. This is the number to watch for when to hand off / start a new session. Hidden when the model has no known window or there are no prompt tokens yet |
| `↓` | Tokens **out** — tokens the model generated (includes reasoning tokens) |
| `$` | Cost in USD, computed by pi from its model-catalog pricing. **Never invented by this extension.** |
| `(sub)` | The provider is an OAuth subscription (e.g. Claude Pro/Max, Codex via ChatGPT Plus/Pro). The `$` figure is a catalog-price *estimate*, not your bill |
| `⏱` | Elapsed — response duration on the `last` line, session age on the `total` line |
| `⚡` | `last` line only: output ÷ response duration — generation speed (how fast the model produces text, ~30–100 tok/s). The `total` line shows no rate: (in+out)÷age is not a speed — most of "in" is re-sent prompt (never generated) and the age includes your reading time |

The bottom line also keeps the working directory, git branch, session name, and model
so replacing the built-in footer loses no information.

Extensions' footer statuses (e.g. [pi-deepseek-peak-notifier](https://github.com/drg407/pi-deepseek-peak-notifier)'s
`deepseek: off-peak` / `\u26a0\ufe0f deepseek: PEAK (2\u00d7)`) render on a third dim line — the same
final-line behavior as pi's built-in footer (keys alphabetical, values only,
truncated with a dim ellipsis) — so replacing the footer no longer silently
hides other extensions' indicators. (0.1.1, 2026-09-11.)

## Install

From this repo (git):

```bash
pi install git:github.com/drg407/pi-token-footer
```

Or from npm once published:

```bash
pi install npm:pi-token-footer
```

Remove with `pi remove npm:pi-token-footer` (or the git spec you installed with).

## Usage

The footer is enabled automatically when a TUI session starts.

- `/token-footer` — toggle off (restores the built-in footer) and back on.
- No configuration. No external services. No auth access.

## What this extension does (and doesn't)

- Hooks `session_start` to install the footer and `message_end` to refresh it after
  each response. All numbers are computed from the session file itself
  (`ctx.sessionManager.getEntries()`); nothing is sent anywhere.
- Cost comes from `usage.cost` that pi already computes per request from catalog
  pricing. Models without catalog pricing simply show no `$`.
- Runs only in TUI mode; in print/rpc modes it is a no-op.

## How it works — where every number comes from

All numbers are computed **at render time** from the session's own entries
(`ctx.sessionManager.getEntries()`) — the same data pi's built-in footer reads.
No state is kept between renders, and nothing is sent anywhere.

**Render lifecycle.** On `session_start` (TUI mode only) the footer is installed
via `ctx.ui.setFooter`; on every `message_end` a re-render is requested. The TUI
calls the footer's `render(width)` on each draw, so the numbers are *as of the
last draw*: during a long tool-call turn they update with each tool result, and
the total-line clock is frozen at the last draw instant (it is not a live ticker).
`/token-footer` toggles; off restores the built-in footer.

### The `last` line

The footer finds the newest `message` entry with role `assistant` that carries
`usage`; every field on the line comes from that single entry:

| Field | Computed as | Shown when |
|-------|-------------|------------|
| `↑N` | `usage.input + usage.cacheRead + usage.cacheWrite` — every prompt token pi sent for that request, whether fresh or served from cache | always |
| `ctx N%` | `↑ ÷ model.contextWindow × 100`, rounded; prints `<1%` while the raw value is below 1 | the model has a known context window and `↑ > 0` |
| `↓N` | `usage.output` — tokens generated, reasoning tokens included | always |
| `⏱` | this entry's timestamp minus the **immediately preceding entry's** timestamp (any entry type). In a tool-call turn the preceding entry is the tool result, so this is the API call's think + generate window | duration ≥ 1 s |
| `⚡` | `↓ ÷ ⏱` — output tokens only; input is prompt/cache, not generated | same as `⏱` |
| `$` | `usage.cost.total` — pi's own per-request cost from model-catalog pricing, never estimated by this extension | cost > 0, or the provider is a subscription |

Entry timestamps in the session file are ISO strings (some embedded messages
carry Unix-ms numbers); both forms are handled.

Formatting: elapsed prints `3.2s` under 10 s, `45s` under a minute, `8m 40s`
under an hour, `1h 4m` beyond. Rate prints one decimal below 100 (`40.9`) and an
integer at/above (`254`). Cost prints 4 decimals under $0.01, otherwise 3.

### The `total` line

Summed over **all** session entries, mirroring pi's built-in accounting:

- `message` entries with role `assistant` **or** `toolResult` that carry usage,
  plus
- `branch_summary` and `compaction` entries, which carry their own `usage` for
  the summarization request, plus
- `usage` entries (pi 1.8.0 `pi.appendUsage`): spend that is not an assistant
  message — a subagent leg recorded by the subagent extension, or pi's own cache
  warm. Any `kind` counts; a malformed entry contributes 0 rather than poisoning
  the sums.

`↑` and `↓` are those sums; `$` is the sum of per-request `cost.total`, with
`(sub)` appended when the current model uses OAuth and the provider is marked
`isSubscription` (the figure stays a catalog estimate, not a bill). `⏱` is the
session age — `now − first entry's timestamp` — shown from 1 s up, with the same
formatting as the `last` line. There is deliberately no rate on this line:
(in+out)÷age is not a speed — most of "in" is re-sent prompt (never generated)
and the age includes your reading time.

### The identity (right side of `total`)

`~/cwd` (with `$HOME` abbreviated) plus, when present: `(git branch)`,
`• session name`, and `model id`. Both lines are truncated to terminal width by
the TUI, with the identity right-aligned.

## Customizing the glyphs

Some terminal fonts render `⏱` or `⚡` as boxes. If yours does, edit the `GLYPHS`
constant at the top of `src/index.ts` (e.g. `rate: "tok/s"`) — one place, no other
code to change.

## Development

```bash
npm install        # dev deps: pi packages + typescript
npm run typecheck  # tsc --noEmit
node --experimental-strip-types test/mock-footer.test.ts   # render-logic test
```

Try it in a live pi session without installing:

```bash
pi -e ./src/index.ts
```

## License

MIT — see [LICENSE](./LICENSE).
