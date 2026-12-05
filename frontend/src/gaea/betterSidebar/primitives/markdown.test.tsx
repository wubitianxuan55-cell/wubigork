import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownText } from './markdown'

describe('betterSidebar MarkdownText', () => {
  it('renders semantic Markdown instead of the base <pre> shim', () => {
    const { container } = render(
      <MarkdownText
        text={'# 标题\n\n- **第一项**\n- 第二项\n\n| 列 | 值 |\n| --- | --- |\n| A | 1 |'}
      />,
    )

    expect(container.querySelector('h1')?.textContent).toBe('标题')
    expect(container.querySelectorAll('li')).toHaveLength(2)
    expect(container.querySelector('strong')?.textContent).toBe('第一项')
    expect(container.querySelector('table')).not.toBeNull()
    expect(container.querySelector('.dshp-md')).not.toBeNull()
    expect(container.querySelector('.lc-md-shim')).toBeNull()
  })
})
