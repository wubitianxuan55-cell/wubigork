import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContextTimeline } from '../../lib/types/context'

// P0 smoke: the vendored upstream view must render its own markup against a
// gaea timeline. Data flow only — styling/pixels are checked on the live app.
const contextViewMock = vi.fn()

vi.mock('../../lib/bridge', () => ({
  app: { ContextView: contextViewMock },
  onEvent: vi.fn(() => () => {}),
  openExternal: vi.fn(),
}))

const TIMELINE: ContextTimeline = {
  ok: true,
  window: 1_000_000,
  current: { system: 2100, tools: 10400, user: 20, skill: 0, inject: 21900, assistant: 93400, tool: 114000 },
  stats: { turns: 2, steps: 60, injects: 6, compacts: 1, prunes: 0, toolCalls: 279, images: 0, cacheHitPercent: 99.57, costEstimate: 3.83 },
  requests: [
    {
      seq: 8, ts: 1750000000, turn: 1, step: 1,
      category: { system: 2100, tools: 10400, user: 20, skill: 0, inject: 21000, assistant: 1200, tool: 8000 },
      briefUser: 'grep internal/gaea/config',
      briefResp: 'read internal/gaea/config/config.go',
      promptTokens: 350600, outputTokens: 93, cacheHitTokens: 350200, cacheMissTokens: 400,
    },
  ],
  events: [
    { kind: 'inject', seq: 2, delta: 10500, source: '指令注入', turn: 1, step: 4, ts: 1750000000 },
    { kind: 'compact', seq: 30, delta: -535500, source: 'ratio', turn: 2, step: 20, ts: 1750000100 },
  ],
  nodes: [
    { seq: 1, cat: 'system', tokens: 2100, text: '你是 gaea，土壤修复工程办公专用 AI 助手' },
    { seq: 4, cat: 'tool', tokens: 8000, text: 'package main' },
  ],
  archive: [{ seq: 30, cat: 'user', tokens: 12000, text: '旧的一轮用户输入内容', gone: 30 }],
  files: [
    { seq: 5, ts: 1750000005, turn: 1, step: 1, tool: 'read_file', action: 'read', path: 'internal/gaea/config/config.go' },
  ],
  commands: [],
}

describe('ContextViewMount (P0 vendored view)', () => {
  beforeEach(() => {
    contextViewMock.mockReset()
    contextViewMock.mockResolvedValue(TIMELINE)
  })

  it('renders upstream dsh-context markup for a gaea session', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/session.jsonl" fetchTimeline={contextViewMock} />)
    await waitFor(() => expect(contextViewMock).toHaveBeenCalledWith('/tmp/session.jsonl'))
    await waitFor(() => expect(container.querySelector('[class*="lc-"]')).not.toBeNull())
  })


  it('maps the contextHeaders projection from a gaea header archive', async () => {
    const { makeProjections } = await import('../adapter/projections')
    const headers = { headers: [{ seq: 3, time: 1750000000, systemTokens: 120, tools: [{ name: 'read_file', tokens: 45 }] }] }
    const projections = makeProjections(TIMELINE, null, headers)
    expect(projections('contextHeaders')).toEqual(headers)
    expect(makeProjections(TIMELINE, null, { headers: [] })('contextHeaders')).toBeNull()
  })

  it('flag is off unless ?ctx=upstream', async () => {
    const { upstreamContextEnabled } = await import('../../components/ContextViewSwitch')
    expect(upstreamContextEnabled()).toBe(false)
  })
})
