# pi-token-footer

A plain-language, two-line token/cost/time footer for the [pi coding agent](https://pi.dev).

```
last  ↑1,234 ↓812 ⏱ 3.2s ⚡254 tok/s $0.0021
total ↑16,102 ↓373 ⏱ 14s ⚡1,165 tok/s $0.142 (sub)   ~/pi (main) claude-sonnet-4-5
```

pi's built-in footer shows `↑12k ↓1.3k R21k CH87.7% 5.2%/262k (auto)` — cryptic.
This footer shows the same data (plus per-response detail) in words:

| Symbol | Meaning |
|--------|---------|
| `last` | The **most recent response only**: tokens, cost, how long it took, its speed |
| `total` | **Session cumulative** across all responses (same accounting as pi's built-in footer: includes compaction/branch-summary and tool-reported usage) |
| `↑` | Tokens **in** — prompt tokens sent to the model (fresh input + cache-read + cache-write) |
| `↓` | Tokens **out** — tokens the model generated (includes reasoning tokens) |
| `$` | Cost in USD, computed by pi from its model-catalog pricing. **Never invented by this extension.** |
| `(sub)` | The provider is an OAuth subscription (e.g. Claude Pro/Max, Codex via ChatGPT Plus/Pro). The `$` figure is a catalog-price *estimate*, not your bill |
| `⏱` | Elapsed — response duration on the `last` line, session age on the `total` line |
| `⚡` | `last`: output ÷ response duration — generation speed (how fast the model produces text, ~30–100 tok/s). `total`: (in + out) ÷ session age — average throughput; inflated by prompt/cache tokens, so don't compare it to the `last` line |

The bottom line also keeps the working directory, git branch, session name, and model
so replacing the built-in footer loses no information.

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
