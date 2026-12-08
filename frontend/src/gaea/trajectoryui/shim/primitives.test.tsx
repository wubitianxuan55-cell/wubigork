import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  CodeBlock,
  DshIconSprite,
  IconSearchOutlineRegular,
  JsonTree,
  MarkdownText,
} from './primitives'

describe('trajectory primitives', () => {
  it('发布官方图标符号，并让工具栏图标引用同一 sprite', () => {
    const { container } = render(
      <>
        <DshIconSprite />
        <IconSearchOutlineRegular size={11} />
      </>,
    )

    expect(container.querySelector('symbol#dsw-icon-search-outline-regular')).not.toBeNull()
    expect(container.querySelector('use')?.getAttribute('href')).toBe('#dsw-icon-search-outline-regular')
  })

  it('轨迹 Markdown 使用语义块而不是整段 pre', () => {
    render(<MarkdownText text={'# 清单\n\n**已核验**\n\n| 项目 | 金额 |\n| --- | --- |\n| 土建 | 1200 |'} />)

    expect(screen.getByRole('heading', { name: '清单' })).toBeTruthy()
    expect(screen.getByText('已核验').tagName).toBe('STRONG')
    expect(screen.getByRole('table')).toBeTruthy()
  })

  it('代码块保留 DSH banner/copy 结构与语言标签', () => {
    const { container } = render(
      <CodeBlock code={'const answer = 42'} lang="ts" copyLabel="复制" copiedLabel="已复制" />,
    )

    expect(container.querySelector('[data-code-block-banner]')).not.toBeNull()
    expect(container.querySelector('[data-code-block-content]')?.textContent).toContain('const answer = 42')
    expect(screen.getByText('ts')).toBeTruthy()
  })

  it('JSON 检查器使用官方可展开树结构', () => {
    render(
      <JsonTree
        data={{ ok: true, data: { result: '完成' } }}
        label="结果 JSON"
        labels={{
          copyValue: '复制值',
          copyJson: '复制 JSON',
          copyPath: '复制路径',
          copyPrettyJson: '复制格式化 JSON',
          copyCompactJson: '复制紧凑 JSON',
          copied: '已复制',
          copyFailed: '复制失败',
          collapseNode: '收起',
          expandNode: '展开',
          copyButtonTitle: (action: string) => action,
        }}
      />,
    )

    const tree = screen.getByRole('tree', { name: '结果 JSON' })
    expect(tree.textContent).toContain('ok')
    expect(tree.textContent).toContain('true')
  })
})
