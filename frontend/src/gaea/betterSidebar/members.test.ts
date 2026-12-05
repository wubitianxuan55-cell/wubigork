import { describe, expect, it } from 'vitest'
import { buildSessionsSnapshot, type SessionsInput } from '../contextui/adapter/sessionsFace'
import { sidebarMembersOf, sidebarRootLiveOf } from './members'

describe('sidebarMembersOf', () => {
  it('run 台账映射为官方 sessions 成员，保留嵌套父子与时序', () => {
    const members = sidebarMembersOf([
      {
        ref: 'sa_parent',
        status: 'completed',
        task: '梳理章节',
        createdAt: '2026-12-05T01:00:00.000Z',
        updatedAt: '2026-12-05T01:02:00.000Z',
      },
      {
        ref: 'sa_child',
        status: 'running',
        task: '校验时间线',
        kind: 'subagent',
        parentRef: 'sa_parent',
        lastText: '正在核对',
        lastTool: 'read_file',
        updatedAt: '2026-12-05T01:03:00.000Z',
      },
      { ref: 'sa_child', status: 'completed', task: '最新快照' },
    ])
    expect(members).toHaveLength(2)
    expect(members[1]).toMatchObject({
      id: 'sa_child',
      name: '最新快照',
      status: 'completed',
      mode: 'continuable',
    })
    expect(members[0]).toMatchObject({
      id: 'sa_parent',
      firstTs: Math.floor(Date.parse('2026-12-05T01:00:00.000Z') / 1000),
      lastTs: Math.floor(Date.parse('2026-12-05T01:02:00.000Z') / 1000),
    })
  })

  it('Side: 线程保留官方前缀，任务树可过滤且侧聊会话仍可见', () => {
    const [member] = sidebarMembersOf([{
      ref: 'sa_side',
      status: 'completed',
      task: 'Side: 检查章节',
      createdAt: '2026-12-05T00:00:00Z',
    }])
    expect(member).toMatchObject({
      id: 'sa_side',
      name: 'Side: 检查章节',
      mode: 'continuable',
    })
  })
})

describe('sessionsFace subagent projections', () => {
  it('嵌套 parentId + projectionsBySession 供官方 SubagentView 建树', () => {
    const input: SessionsInput = {
      rootId: 'gaea:s',
      title: '主会话',
      running: true,
      enableTeamProjection: false,
      catalogMode: 'parent',
      members: [
        { id: 'sa_parent', name: '父代理', status: 'completed' },
        { id: 'sa_child', name: '子代理', status: 'running', parentId: 'sa_parent' },
      ],
    }
    const snapshot = buildSessionsSnapshot(input, 1000)
    expect(snapshot.byId['gaea:s'].id).toBe('gaea:s')
    expect(snapshot.byId.sa_child.id).toBe('sa_child')
    expect(snapshot.byId.sa_child.parentId).toBe('sa_parent')
    expect(snapshot.projectionsBySession['gaea:s'].values.agentTeam).toMatchObject({
      enabled: false,
      members: [],
    })
    expect(snapshot.projectionsBySession['gaea:s'].values.subagentCatalog).toEqual([
      { id: 'sa_parent', createdAt: 0, name: '父代理', label: '父代理', mode: 'continuable' },
    ])
    expect(snapshot.projectionsBySession.sa_parent.values.subagentCatalog).toEqual([
      { id: 'sa_child', createdAt: 0, name: '子代理', label: '子代理', mode: 'continuable' },
    ])
    expect(snapshot.projectionsBySession.sa_child).toMatchObject({
      values: { subagentCatalog: [] },
      state: 'ready',
    })
  })

  it('悬空父级与父级环收敛到根会话，不从树里丢失', () => {
    const snapshot = buildSessionsSnapshot({
      rootId: 'gaea:s',
      title: '主会话',
      running: true,
      enableTeamProjection: false,
      catalogMode: 'parent',
      members: [
        { id: 'missing-parent', name: '悬空', status: 'completed', parentId: 'gone' },
        { id: 'cycle-a', name: '环 A', status: 'completed', parentId: 'cycle-b' },
        { id: 'cycle-b', name: '环 B', status: 'completed', parentId: 'cycle-a' },
        { id: 'self-parent', name: '自环', status: 'completed', parentId: 'self-parent' },
      ],
    }, 1000)
    expect(Object.values(snapshot.byId).filter((row) => row.origin === 'subagent').map((row) => row.parentId))
      .toEqual(['gaea:s', 'gaea:s', 'gaea:s', 'gaea:s'])
    expect(snapshot.projectionsBySession['gaea:s'].values.subagentCatalog).toHaveLength(4)
  })
})

describe('sidebarRootLiveOf', () => {
  it('取主会话自己最后的回复与最后的工具；子代理回投的条目不算主会话自己的', () => {
    const live = sidebarRootLiveOf([
      { kind: 'user', text: '核对章节' },
      { kind: 'assistant', text: '先读目录', subagentRef: 'sa_1' },
      { kind: 'tool', name: 'read_file', args: '{"path":"a.md"}', parentId: 'call_1', status: 'done' },
      { kind: 'tool', name: 'grep', args: '{"pattern":"TODO"}', status: 'running' },
      { kind: 'assistant', text: '  找到 3 处待办  ' },
    ])
    expect(live).toEqual({ lastText: '找到 3 处待办', lastTool: 'grep', lastToolArgs: '{"pattern":"TODO"}', toolRunning: true })
  })

  it('空白回复与空工具名跳过；什么都没有回空对象；超长参数不带，超长文本截到 400 字', () => {
    expect(sidebarRootLiveOf([{ kind: 'assistant', text: '   ' }, { kind: 'tool', name: ' ' }])).toEqual({})
    const longText = '字'.repeat(500)
    const live = sidebarRootLiveOf([
      { kind: 'assistant', text: longText },
      { kind: 'tool', name: 'write_file', args: `{"content":"${'x'.repeat(9000)}"}`, status: 'done' },
    ])
    expect(live.lastText).toHaveLength(400)
    expect(live.lastText?.endsWith('…')).toBe(true)
    expect(live).toMatchObject({ lastTool: 'write_file' })
    expect(live.lastToolArgs).toBeUndefined()
    expect(live.toolRunning).toBeUndefined()
  })
})

describe('sessionsFace：没结算的成员', () => {
  it('排队中的成员按运行中报（否则任务树把它画成已完成），运行中成员的 subagentTiming 带必填的 settledMs', () => {
    const snapshot = buildSessionsSnapshot({
      rootId: 'gaea:s',
      title: '主会话',
      running: true,
      enableTeamProjection: false,
      catalogMode: 'parent',
      members: [
        { id: 'sa_q', name: '等槽的', status: 'queued' },
        { id: 'sa_r', name: '在跑的', status: 'running', firstTs: 100 },
        { id: 'sa_d', name: '同秒完成的', status: 'completed', firstTs: 100, lastTs: 100 },
      ],
    }, 60_000)
    expect(snapshot.byId.sa_q.running).toBe(true)
    // 还没有创建时间：给不出计时，整段不给（上游按「没有」隐藏该行）。
    expect(snapshot.byId.sa_q.updatedAt).toBe(60_000)
    expect((snapshot.projectionsBySession.sa_q.values as Record<string, unknown>).subagentTiming).toBeUndefined()
    expect((snapshot.projectionsBySession.sa_r.values as Record<string, unknown>).subagentTiming)
      .toEqual({ settledMs: 0, active: { since: 100_000, through: 60_000 } })
    expect((snapshot.projectionsBySession.sa_d.values as Record<string, unknown>).subagentTiming).toBeUndefined()
  })
})
