import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContextEvent, ContextTimeline } from '../../lib/types/context'
import type { ContextSource } from '../adapter/routeHub'

// 上下文时间线本体：多步数据下柱状图出得来不出得来、事件标记点在不在、按步 / 按轮
// 与 DNA 模式切换后画面是否真的变。上游图表是 DOM 画的：一根柱子一个 .lc-bar，
// DNA 是 .lc-dna-cell，事件标记在 .lc-milestones 里的 .lc-ms-flag。

const contextViewMock = vi.fn()
vi.mock('../../lib/bridge', () => ({
  app: { ContextView: contextViewMock },
  onEvent: vi.fn(() => () => {}),
  openExternal: vi.fn(),
}))

const ts = 1750000000
const CATS = { system: 2100, tools: 10400, user: 20, skill: 0, inject: 21900, assistant: 93400, tool: 114000 }

function richTimeline(): ContextTimeline {
  const stepsPerTurn = [4, 5, 3]
  const requests: ContextTimeline['requests'] = []
  let seq = 10
  stepsPerTurn.forEach((steps, turnIndex) => {
    for (let step = 1; step <= steps; step++) {
      seq += 3
      requests.push({
        seq, responseSeq: seq + 1, ts: ts + seq, turn: turnIndex + 1, step,
        provider: 'gaea', model: turnIndex === 0 ? 'glm-a' : 'glm-x',
        category: { ...CATS, tool: CATS.tool + step * 1500 + turnIndex * 9000 },
        promptTokens: 240_000 + seq, outputTokens: 40 + step, cacheHitTokens: 239_000, cacheMissTokens: 1000 + step, activeMs: 8000 + step * 500,
      })
      seq += 1
    }
    seq += 1
  })
  const events: ContextEvent[] = [
    { kind: 'inject', seq: 20, delta: 10500, source: 'AGENTS.md', form: 'file', turn: 1, step: 2, ts: ts + 20 },
    { kind: 'switch', seq: 30, delta: 0, from: 'glm-a', to: 'glm-x', turn: 2, step: 1, ts: ts + 30 },
    { kind: 'agent', seq: 36, delta: 0, name: '核对工程量', turn: 2, step: 3, ts: ts + 36 },
    { kind: 'compact', seq: 44, delta: -535_500, count: 3, turn: 3, step: 1, ts: ts + 44 },
    { kind: 'ask', seq: 50, delta: 0, name: '选口径', items: ['A', 'B'], count: 1, turn: 3, step: 2, ts: ts + 50 },
    { kind: 'prune', seq: 56, delta: 0, source: 'bash', turn: 3, step: 3, ts: ts + 56 },
  ]
  return {
    ok: true, window: 200_000, model: 'glm-x', provider: 'gaea',
    current: { ...CATS, tool: CATS.tool + 30_000 },
    stats: {
      turns: 3, steps: 12, injects: 1, compacts: 1, prunes: 1, toolCalls: 120, images: 0, skills: 1,
      assistantReasoning: 12_000, assistantAnswerTokens: 34_000, assistantCallTokens: 8000, cacheHitPercent: 99,
    },
    requests,
    events,
    nodes: [
      { seq: 14, ts: ts + 14, cat: 'inject', tokens: 10_500, text: 'Referenced context' },
      { seq: 17, ts: ts + 17, cat: 'user', tokens: 20, text: '第一轮的问题' },
      { seq: 18, ts: ts + 18, cat: 'assistant', tokens: 36_000, text: '第一步的回复', reasoning: 9000, answerTokens: 21_000, callTokens: 6000 },
      { seq: 26, ts: ts + 26, cat: 'tool', tokens: 52_000, text: 'package main …', tool: 'read_file' },
      { seq: 29, ts: ts + 29, cat: 'skill', tokens: 300, text: '技能正文', tool: 'run_skill', name: '造价-结算' },
    ],
    archive: [],
    files: [
      { seq: 24, ts: ts + 24, turn: 1, step: 2, tool: 'read_file', action: 'read', path: 'internal/gaea/config/config.go' },
      { seq: 33, ts: ts + 33, turn: 2, step: 2, tool: 'write_file', action: 'write', path: 'docs/结论.md', added: 42 },
    ],
    commands: [
      { seq: 40, resultSeq: 41, time: ts + 40, tool: 'bash', cmd: 'go build ./...', turn: 2, step: 4, start: ts + 40, end: ts + 41, status: 'completed', exit: 0, derived: true },
    ],
    commandStats: { runs: 1, failed: 0, ms: 1000, bg: 0 },
    timing: { wallMs: 120_000, ttftMs: 9000, genMs: 60_000, calls: 12, toolsMs: 8000, toolCalls: 2, tools: [{ name: 'read_file', calls: 1, ms: 1000 }], outputTokens: 500 },
    toolTally: { read_file: 1, write_file: 1 },
  }
}

const source: ContextSource = {
  board: 'office',
  fetchTimeline: (path) => contextViewMock(path),
  fetchSubagentTimeline: async () => { throw new Error('no subagents') },
  // 请求头档案：系统提示词 + 两个工具定义（DNA 里系统 / 工具两段的来源）。
  fetchHeaders: async () => ({
    headers: [
      { seq: 9, time: ts + 9, systemTokens: 2100, tools: [{ name: 'read_file', tokens: 5200 }, { name: 'bash', tokens: 5200 }] },
      { seq: 27, time: ts + 27, systemTokens: 2100, tools: [{ name: 'read_file', tokens: 5200 }, { name: 'bash', tokens: 5200 }] },
    ],
  }),
  fetchConversationPage: async () => ({ records: [] }),
}

const barsOf = (root: HTMLElement): number => root.querySelectorAll('[class~="lc-bar"]').length
const pressedToggle = (root: HTMLElement, label: string): HTMLElement => {
  const hit = Array.from(root.querySelectorAll('button[aria-pressed]')).find((b) => (b.textContent ?? '').trim() === label)
  if (hit === undefined) throw new Error('toggle not found: ' + label + ' / ' + Array.from(root.querySelectorAll('button[aria-pressed]')).map((b) => b.textContent?.trim()).join('|'))
  return hit as HTMLElement
}

describe('上下文时间线（上游图表吃多步 gaea 数据）', () => {
  beforeEach(() => {
    localStorage.setItem('gaea-lang', 'zh')
    contextViewMock.mockReset()
    contextViewMock.mockResolvedValue(richTimeline())
  })

  it('每个请求一根柱：12 步就是 12 根', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/s.jsonl" source={source} />)
    await waitFor(() => expect(barsOf(container)).toBe(12))
  })

  it('事件标记点落在时间线上，事件面板里六类事件都在', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/s.jsonl" source={source} />)
    await waitFor(() => expect(container.querySelector('.lc-milestones')).not.toBeNull())
    expect(container.querySelectorAll('.lc-ms-flag').length).toBeGreaterThan(0)
    const text = container.textContent ?? ''
    // 上游事件面板的行格式：切换「切换：a → b」、压缩带条数、派生代理带任务名、
    // 询问带选项（题面不进行）、注入带来源。
    for (const fragment of ['切换：glm-a → glm-x', '压缩', '剪枝', '核对工程量', 'A, B', 'AGENTS.md']) {
      expect(text).toContain(fragment)
    }
  })

  it('按轮切换后一根柱是一轮（12 步 → 3 轮），切回按步恢复 12 根', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/s.jsonl" source={source} />)
    await waitFor(() => expect(barsOf(container)).toBe(12))
    const stepToggle = pressedToggle(container, '步骤')
    const turnToggle = pressedToggle(container, '轮次')
    expect(stepToggle.getAttribute('aria-pressed')).toBe('true')
    await act(async () => {
      turnToggle.click()
    })
    expect(turnToggle.getAttribute('aria-pressed')).toBe('true')
    expect(stepToggle.getAttribute('aria-pressed')).toBe('false')
    expect(barsOf(container)).toBe(3)
    await act(async () => {
      stepToggle.click()
    })
    expect(barsOf(container)).toBe(12)
  })

  it('0.93 时间线指标选择器：耗时 / 输出速度 / 缓存命中率', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/s.jsonl" source={source} />)
    await waitFor(() => expect(barsOf(container)).toBe(12))
    // 0.93 起指标从 aria-pressed 按钮组改为 StepPick（触发钮 + portal listbox）。
    const metricTrigger = () =>
      container.querySelector<HTMLElement>('.lc-timeline-metric button[aria-haspopup="listbox"]')
    expect(metricTrigger()).toBeTruthy()
    expect(metricTrigger()!.getAttribute('data-value')).toBe('duration')
    const pickOption = async (value: string) => {
      await act(async () => {
        metricTrigger()!.click()
      })
      const option = document.body.querySelector<HTMLElement>(`button[role="option"][data-value="${value}"]`)
      expect(option).toBeTruthy()
      await act(async () => {
        option!.click()
      })
    }
    await pickOption('tps')
    expect(metricTrigger()!.getAttribute('data-value')).toBe('tps')
    await pickOption('cache')
    expect(metricTrigger()!.getAttribute('data-value')).toBe('cache')
  })

  it('DNA 模式：关着时没有 DNA 柱，打开后每根柱变成分类色阶（系统 / 工具 / 消息各类一色）', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/s.jsonl" source={source} />)
    await waitFor(() => expect(barsOf(container)).toBe(12))
    const dnaBarsBefore = container.querySelectorAll('.lc-bar-dna').length
    expect(dnaBarsBefore).toBe(0)
    const dnaToggle = pressedToggle(container, 'DNA 模式')
    expect(dnaToggle.getAttribute('aria-pressed')).toBe('false')
    await act(async () => {
      dnaToggle.click()
    })
    expect(dnaToggle.getAttribute('aria-pressed')).toBe('true')
    // DNA 柱是 .lc-bar 的子元素：12 步都有（每步都带系统提示词与工具定义两段）。
    await waitFor(() => expect(container.querySelectorAll('.lc-bar-dna').length).toBe(12))
    const backgrounds = new Set(Array.from(container.querySelectorAll('.lc-bar-dna')).map((bar) => (bar as HTMLElement).style.background))
    // 色阶是 linear-gradient(分类色 …)：上游的分类色是 --color-*-500 变量引用；
    // 一根柱里至少有系统 / 工具 / 助手等四类不同的颜色。
    const stops = new Set([...backgrounds].flatMap((bg) => bg.match(/var\(--color-[a-z]+-[0-9]+\)/g) ?? []))
    expect(stops.size).toBeGreaterThanOrEqual(4)
    // 后面的步比前面的步多出节点段，色阶不完全相同。
    expect(backgrounds.size).toBeGreaterThan(1)
  })

  it('步详情里有计时条带的数据（秒粒度如实给）', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const { container } = render(<ContextViewMount sessionPath="/tmp/s.jsonl" source={source} />)
    await waitFor(() => expect(barsOf(container)).toBe(12))
    expect(container.textContent).toContain('模型等待')
    expect(container.textContent).toContain('工具执行')
  })
})
