# contextui — vendored dsh-context view for gaea

The context / insights / fleet tabs of both boards (office + wenxue) render upstream
`dsh-context`'s own client components against gaea's data. The hand-written
view (1990 lines + its `context/` helpers) is gone.

**`vendor/` is read-only.** It is a byte-for-byte copy of upstream so the next upstream
version can be dropped in wholesale. Everything gaea-specific lives outside it:
`adapter/`, `mount/`, `shim/`, `dswTokens.css`, `mount/context-view-shim.css`.

## Layout

- `vendor/` — upstream `src/client` + `src/shared` closure, copied byte-for-byte
  (plus a `// @ts-nocheck` header). Written by `scripts/sync-dsh-context.mjs`;
  never edit by hand. Provenance + per-file sha256 in `vendor/UPSTREAM.json`.
  Current pin: `v0.90.1` (`5d8f87c`, 2026-12-03; vendored 2026-12-04).
- `shim/` — replacements for the `@deepseek-ai/*` modules the vendor tree
  imports (`dsh-client-ui-primitives`, `dsh-util-workspace-path`, `cordis`,
  `dsh-session-projection`, plus `simple-icons`). Icons map to
  `@ant-design/icons`; StateDot/colors use gaea tokens.
- `dswTokens.css` — colour bridge (see below).
- `adapter/` — the hand-written seam, pure and unit-tested:
  - `snapshot.ts` — gaea `ContextTimeline` → upstream `Snapshot` and the sibling
    seat projections. The one place gaea shapes are translated (seconds → ms,
    request seq = response seq, file `action` → `kind`, cost by provider/model…).
  - `timelineRoutes.ts` — `/detail`, `/facts`, `/history` built from one timeline.
  - `sessionsFace.ts` — the long-lived `sessions` service (rows with per-member
    projections; content-key change detection).
  - `fleet.ts` — `/fleet` detail / summary / batch from family events, the run
    ledger and transcripts.
  - `overview.ts` — the five `/overview` parts from `GaeaContextInsights`.
  - `routeHub.ts` — the single `__gaeaRouteFetch` the patched `route.ts` posts
    through: a registry of mounted sessions + board sources, refcounted.
  - `host.ts` — ctx (services, `inject` faces), kit, settings (upstream's own
    `createContextSettings()` over gaea's prefs store), locale, agent heads.
  - `contentPage.ts` — the conversation page face for step-detail content.
- `mount/` — `useContextSession` (one mounted session = latest data + sessions
  face + route registration + host), `ContextViewMount`, `FleetMount`,
  `InsightsMount`, `upstreamTheme`, and the mount-level CSS overrides.

## Data contract

Upstream components are presentational: they read `props.useProjection(key)`.
gaea feeds every key the view asks for:

| key | gaea source |
| --- | --- |
| `contextTimeline` | `GaeaContextView` → `ContextTimeline` (translated to `Snapshot`) |
| `contextBreakdown` | `timeline.current` (system / tools / messages) |
| `tokenUsage` | per-request cache hit/miss + output tokens |
| `contextPressure` | current total + window |
| `contextHeaders` | `GaeaContextHeaders` (request_header archive) |
| `agentTeam` / `subagentCatalog` | `GaeaAgentNetwork` snapshot |

Routes (all answered through `adapter/routeHub.ts`):

| route | gaea source |
| --- | --- |
| `/detail` `/facts` `/history` | the session's `ContextTimeline` (+ headers) |
| `/heads` | root timeline / per-member `GaeaSubagentContextView` |
| `/fleet` | `GaeaFamilyEvents` + `GaeaSubagentRuns` + `GaeaSubagentTranscript` + `GaeaAgentNetwork` |
| `/overview` | `GaeaContextInsights` (day / calendar / coverage / group / query / sort / pick / page) |
| `/commands` | `GaeaContextCommands` |
| `/skills` | `ListSkills` |
| `/version` | "up to date" (stops the upstream retry loop) |
| `/balance` `/backfill` | gaea has no platform balance / backfill: `null` / no-op |
| `/delta` `/attachment` | not bridged (404); upstream falls back gracefully |

Host services: `sessions` (from `sessionsFace`), `remote.session.page`
(`GaeaContextConversationPage`, step-detail content), `connection.rpc` (open file),
`uiWorkspace.openSession` (subagent context modal), `sidebarRight.openResource`
(subagent chat pane), `pluginNavigation` (settings), `uiConversation.imageUrl`.

## Refresh model

The vendored tree re-reads through `useSyncExternalStore` and refetches from each
row's `updatedAt` stamp and from invalidations. gaea pushes new data in (timeline on
the live-reload tick, agent network on its 5 s poll while a tab is mounted); the
sessions face compares a content key and only then swaps its snapshot and notifies;
changed members get `invalidate('heads')`, the family `invalidate('fleet')`. The face
and the host are never rebuilt on a data tick, so the view keeps its state.

## Colour

`dswTokens.css` maps upstream's `--dsw-*` names onto gaea tokens and is declared on
`<body>`: upstream declares its own `--lc-*` aliases on `<body>` and resolves them
there, so a mount-scoped bridge leaves them empty (tiles without fill, no lines).

- Surfaces / text / lines / focus / hover / accent follow the gaea theme. The canvas
  is transparent (the gaea page shows through); cards float on it.
- Data colours are upstream's categorical palette: unchanged in light, lifted as a
  whole in dark (`body[data-ds-dark-theme]`, mirrored from gaea's dark mode by
  `mount/upstreamTheme.ts`). They are deliberately not mapped onto gaea's theme
  palette — gaea's presets are low-chroma neighbouring hues and ten categories
  would collapse into one.
- Neutral data colours (zero lines, event flags) follow gaea ink.
- The insights heatmap ramp follows the accent (`mount/context-view-shim.css`).

## Sync

```sh
node scripts/sync-dsh-context.mjs --tag v0.90.1
cd frontend && ./node_modules/.bin/tsc -p tsconfig.contextui.json
```

After a sync, re-check the seam against the new upstream: projection keys, routes
(`vendor/src/client/apiRoutes.ts`, `route.ts`) and the body-level `--lc-*` aliases in
`vendor/src/client/styles/base.css`.

Vendored sources are excluded from gaea's design-system contracts
(`appearance/*.test`) and from ESLint: upstream CSS is not ours to restyle.

Upstream is Apache-2.0; `vendor/LICENSE` is kept.

## Status

- [x] vendor closure + provenance + shim + typecheck project
- [x] all seven projection keys wired
- [x] office + wenxue boards on the vendored view, legacy view deleted
- [x] Insights tab on upstream `overviewPanel`
- [x] Fleet tab on upstream `fleetView`, on both boards
- [x] full seam: timeline routes, sessions face, fleet detail, overview scope,
      step-detail content, settings, locale, navigation (2026-11-29)
- [x] colour bridge on `<body>`; light/dark walkthrough with measured contrasts
- [x] upstream version-bump sync drill: `v0.90.1` includes duration / throughput /
      cache timeline metrics and the host-day overview anchor
