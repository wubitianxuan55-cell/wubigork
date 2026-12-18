# Upstream and local compatibility patch

- Upstream package: `@goodjin2/dsh-acp-agent@0.3.2`
- Upstream repository: <https://github.com/goodjin/dsh-acp-agent>
- License: MIT (see `LICENSE`)
- Original tarball SHA256:
  `A7D171BA7E416D166F82F6585E374EC3DE2138DA28179720395E6651BDA52DE9`

Gaea vendors this copy because DSH 0.3.0-rc.2 needs five small compatibility
changes before the adapter can run inside Pantheon:

1. `engines.dsh` accepts `<0.4` instead of `<0.3`.
2. The ACP preset config gains `allowDelegatedChild` (default `false`). When
   explicitly enabled, an ACP preset takes over a real DSH `spawn` Child
   Session whose header has `origin: subagent` / `delegationDepth: 1`.
   Upstream keeps all delegated children native because inherited ACP presets
   would otherwise hand a child back to the external agent. Pantheon instead
   selects a distinct ACP preset per seat and needs the takeover on that child.
3. DSH 0.3 protects the first surface `system/message` as the prompt head.
   Upstream writes ACP live-status notes as later `system/message` nodes, which
   makes a real engine Child Session unloadable (`system/message requires a
   protected first surface head`). The local writer drops those duplicate
   status notes; Agent state and streaming frames remain the live-status source.
4. A dedicated `zcode-acp` dialect reads ZCode's model selector from
   `configOptions`, sets models with `session/set_config_option`, maps its
   standard ACP tool updates, and uses `session/resume`. It is intentionally
   distinct from the upstream model-backed `zcode` row, which is an API model
   using DSH's native tools rather than ZCode's native app-server/tools.
5. A settled tool card must not be reopened by a later faceless update.
   Upstream writes a `tool/call` node for every `tool_call_update` that carries
   no title/kind/input/output, and lets a later `tool/result` replace the
   result of an earlier call with the same id. When an engine keeps sending
   bare `in_progress` heartbeats for a tool call that already failed (seen
   with ZCode after a rejected tool call), a later turn/step then emits a
   phantom `tool/call` named `tool` with empty arguments that is never
   resolved, and the session log fails the v4 relation check on reload
   (`step/end leaves unresolved tool call`). The local projection
   (`src/runner.ts`, `src/content-writer.ts`; compiled copies in `lib/src`)
   keeps a `settledCards` ledger per prompt, drops bare non-terminal updates
   for settled calls, and starts a new lifecycle only when the call is
   announced again. Regression: `scripts/host-smoke/pantheon-chair.test.mjs`
   (section J replays the real frame sequence and includes an undo control).

Observed on the isolated DSH 0.3.0-rc.2 lab:

- all 16 upstream bundle rows mount;
- a live root Agent can spawn a child with an ACP preset;
- assistant text, tool call/result, usage and turn state stay in the real DSH
  Child Session;
- native `sendMessage`, `interrupt`, catalog and cold resume work;
- the official `subagentchat` right Sidebar opens the same Child Session.
- real Codex, Grok and ZCode children execute their own tools and land the
  resulting tool/message events in the DSH Child Session.

Upstream UI-only model-backed rows (`acp-zcode`, `acp-minimax`) are not used by
Pantheon as real ZCode sessions: that route is an API model plugin without
ZCode's native Session/tools. Pantheon will use its own ZCode ACP preset.

Unused DSH 0.2 runtime dependencies were removed from the local package
metadata: compiled runtime imports use neither `dsh-session` nor
`dsh-api-session-controller`.
