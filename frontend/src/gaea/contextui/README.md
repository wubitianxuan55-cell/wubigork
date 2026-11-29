# contextui — vendored dsh-context view for gaea

The context tab of both boards (office + wenxue) renders upstream
`dsh-context`'s own client components against gaea's data. The hand-written
view (1990 lines + its `context/` helpers) is gone.

## Layout

- `vendor/` — upstream `src/client` + `src/shared` closure, copied byte-for-byte
  (plus a `// @ts-nocheck` header). Written by `scripts/sync-dsh-context.mjs`;
  never edit by hand. Provenance + per-file sha256 in `vendor/UPSTREAM.json`.
- `shim/` — replacements for the `@deepseek-ai/*` modules the vendor tree
  imports (`dsh-client-ui-primitives`, `dsh-util-workspace-path`, `cordis`,
  `dsh-session-projection`, plus `simple-icons`). Icons map to
  `@ant-design/icons`; StateDot/colors use gaea tokens.
- `adapter/` — the hand-written seam: gaea `ContextTimeline` → upstream
  `Snapshot`, the projection keys, gaea `AgentNetwork` → `agentTeam`, and the
  ctx/kit/settings/heads host.
- `mount/ContextViewMount.tsx` — host-agnostic mount (caller supplies fetchers).

## Data contract

Upstream components are presentational: they read `props.useProjection(key)`.
gaea feeds every key the view asks for:

| key | gaea source |
| --- | --- |
| `contextTimeline` | `GaeaContextView` → `ContextTimeline` (renamed to `Snapshot`) |
| `contextBreakdown` | `timeline.current` (system / tools / messages) |
| `tokenUsage` | per-request cache hit/miss + output tokens |
| `contextPressure` | current total + window |
| `contextHeaders` | `GaeaContextHeaders` (request_header archive) |
| `agentTeam` / `subagentCatalog` | `GaeaAgentNetwork` snapshot |

## Insights tab

`mount/InsightsMount.tsx` renders upstream `overviewPanel` and installs a route
bridge: the vendored `route.ts` is patched during sync to dispatch
`api/dsh-context/overview` through `globalThis.__gaeaRouteFetch`, which
`adapter/overviewBridge.ts` implements on top of `GaeaContextInsights`
(summary / days / page / tally / projects). A/B: `?insights=upstream`.

## Sync

```sh
node scripts/sync-dsh-context.mjs --tag v0.88.0
cd frontend && ./node_modules/.bin/tsc -p tsconfig.contextui.json
```

Vendored sources are excluded from gaea's design-system contracts
(`appearance/*.test`): upstream CSS is not ours to restyle.

Upstream is Apache-2.0; `vendor/LICENSE` is kept.

## Status

- [x] vendor closure + provenance + shim + typecheck project
- [x] all seven projection keys wired
- [x] office + wenxue boards on the vendored view, legacy view deleted
- [x] light/dark walkthrough, 1680/1100 widths
- [x] Insights tab on upstream `overviewPanel` (route bridge over `GaeaContextInsights`)
- [x] Fleet tab on upstream `fleetView` (sessions face from `AgentNetwork`; messages from
      `FamilyEvents`; roster / descriptor / lastReply enriched from `SubagentRuns`)
- [ ] upstream version-bump sync drill (next tag)
