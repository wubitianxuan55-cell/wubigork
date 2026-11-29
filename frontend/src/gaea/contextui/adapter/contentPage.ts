// The conversation page face upstream reads through ctx.inject(['remote','remote.session'])
// (client/historyPage.ts): `remote.session.page({address, throughSeq, beforeSeq}, signal)`
// answers `{ok, value: {records}}`. The vendored client turns those records into the
// step-detail content (user / assistant / tool call / tool result / header), so this
// face just routes the read to gaea's conversation page binding, picking the subagent
// transcript when the address names a child session.

export interface SessionPageArgs {
  address?: unknown
  throughSeq?: number
  beforeSeq?: number
  maxMessages?: number
}

export interface SessionPageFace {
  page(args: SessionPageArgs, signal?: AbortSignal): Promise<unknown>
}

/** 地址里的子代理引用：上游 sessionAddressOf 给 {kind:'subagent', childSessionId}；主会话返回空串。 */
export function subagentRefOf(address: unknown): string {
  if (address === null || typeof address !== 'object') return ''
  const rec = address as { kind?: unknown; childSessionId?: unknown }
  if (rec.kind !== 'subagent' || typeof rec.childSessionId !== 'string') return ''
  return rec.childSessionId
}

export function makeSessionPage(
  fetchPage: (throughSeq: number, ref: string) => Promise<{ records: unknown[] }>,
): SessionPageFace {
  return {
    async page(args) {
      const throughSeq = typeof args.throughSeq === 'number' && Number.isFinite(args.throughSeq) ? args.throughSeq : 0
      const page = await fetchPage(Math.max(0, Math.floor(throughSeq)), subagentRefOf(args.address))
      return { ok: true, value: { records: Array.isArray(page?.records) ? page.records : [] } }
    },
  }
}
