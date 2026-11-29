# contextui — vendored dsh-context view for gaea

P0 prototype: render upstream `dsh-context`'s context view against gaea's own
session data instead of hand-porting the UI.

## Layout

- `vendor/` — upstream `src/client` + `src/shared` closure, copied byte-for-byte
  (plus a `// @ts-nocheck` header). Written by `scripts/sync-dsh-context.mjs`;
  never edit by hand. Provenance + per-file sha256 in `vendor/UPSTREAM.json`.
- `shim/` — replacements for the four `@deepseek-ai/*` modules the vendor tree
  imports (`dsh-client-ui-primitives`, `dsh-util-workspace-path`, `cordis`,
  `dsh-session-projection`, plus `simple-icons`).
- `adapter/` — the only hand-written seam: gaea `ContextTimeline` → upstream
  `Snapshot`, the seven projection keys, and the ctx/kit/settings/heads host.
- `mount/ContextViewMount.tsx` — gaea entry, A/B switch target.

## Data contract

Upstream components are presentational: they read `props.useProjection(key)`.
gaea feeds seven keys — `contextTimeline`, `contextBreakdown`, `tokenUsage`,
`contextPressure`, `contextHeaders`, `agentTeam`, `subagentCatalog`. P0 maps
`contextTimeline` only; the rest return `null` and upstream falls back to its
empty states.

## Sync

```sh
node scripts/sync-dsh-context.mjs --tag v0.88.0
cd frontend && ./node_modules/.bin/tsc -p tsconfig.contextui.json
```

Upstream is Apache-2.0; `vendor/LICENSE` is kept.

## P0 status

- [x] vendor closure + provenance + shim + typecheck project
- [x] timeline mapping + mount skeleton
- [ ] live render in gaea (A/B switch, screenshots)
- [ ] P1: breakdown/tokenUsage/pressure headers, then delete the hand-written view
