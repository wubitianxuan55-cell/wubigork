// whatif.test.ts — what-if 推演的 CPM 取数口径单源回归钉（W3 FE9-07）。
// 曾裸调 computeCpm(tasks, links)：cd（日历天）任务或设了目标竣工的项目上，
// 基线与页面展示的 CPM（projectCpmOpts 三键）是两个口径——基线总工期、关键
// 集合、推演 delta 都能对不上。这里钉死「基线 = 页面口径」。
import { describe, expect, it } from 'vitest'
import { computeCpm } from './cpm'
import { projectCpmOpts } from './deadline'
import { whatIfDuration } from './whatif'
import type { CpmResult, SchedProject, TaskCpm } from './types'

function cdDeadlineProject(): SchedProject {
  return {
    name: '口径样板',
    startDate: '2026-09-07', // 周一
    deadline: '2026-09-09', // 目标竣工比计算工期紧 → 规程负时差口径（planFinish 锚生效）
    calendar: { workweek: [1, 2, 3, 4, 5], holidays: [] },
    tasks: [
      { id: 'a', name: '养护', duration: 5, level: 1, progress: 0, durationUnit: 'cd' },
      { id: 'b', name: '收尾', duration: 1, level: 1, progress: 0 },
    ],
    links: [{ id: 'l1', from: 'a', to: 'b', type: 'FS', lag: 0 }],
  } as unknown as SchedProject
}

const criticalNamesOf = (p: SchedProject, r: CpmResult): string[] => {
  const byId = new Map(p.tasks.map((t) => [t.id, t]))
  return (Object.entries(r.rows) as [string, TaskCpm][])
    .filter(([, row]) => row.critical)
    .sort((x, y) => x[1].es - y[1].es || x[1].ef - y[1].ef)
    .map(([id]) => byId.get(id)?.name ?? id)
}

describe('whatIfDuration 取数口径（FE9-07）', () => {
  it('cd+deadline 项目的基线与页面 CPM（projectCpmOpts）同口径', () => {
    const p = cdDeadlineProject()
    const page = computeCpm(p.tasks, p.links, projectCpmOpts(p))
    expect(page.ok).toBe(true)
    const naive = computeCpm(p.tasks, p.links)
    // 夹具自检：裸调与页面口径在关键集合上确实分叉（分叉消失时本例失去钉味）。
    expect(criticalNamesOf(p, naive)).not.toEqual(criticalNamesOf(p, page))

    const r = whatIfDuration(p, 'a', 1)
    expect(r.ok).toBe(true)
    expect(r.baseDuration).toBe(page.duration)
    expect(r.baseCritical).toEqual(criticalNamesOf(p, page))
    expect(r.whatIfDuration).toBe(computeCpm(
      p.tasks.map((t) => (t.id === 'a' ? { ...t, duration: t.duration + 1 } : t)),
      p.links,
      projectCpmOpts(p),
    ).duration)
  })
})
