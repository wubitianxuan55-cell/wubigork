// dsh-resource 地址文法的单测：拼法必须与上游一致（地址是插件认 tab 身份的键）。
import { describe, expect, it } from 'vitest'
import { absoluteFileAddress, fileAddressFor, fileTitleOf, parseFileAddress, sessionFileAddress } from './address'

describe('dsh-resource 文件地址', () => {
  it('会话作用域：逐段编码，盘符的冒号保持字面量', () => {
    expect(sessionFileAddress('s1', 'docs/a b.md')).toBe('dsh-resource://file/session/s1/docs/a%20b.md')
    expect(sessionFileAddress('s1', 'docs\\中文 名.md')).toBe('dsh-resource://file/session/s1/docs/%E4%B8%AD%E6%96%87%20%E5%90%8D.md')
    expect(sessionFileAddress('s1', './docs/#x?.md')).toBe('dsh-resource://file/session/s1/docs/%23x%3F.md')
    expect(sessionFileAddress('s 1', 'a.md')).toBe('dsh-resource://file/session/s%201/a.md')
  })

  it('解析：会话作用域往返，absolute 作用域的三种绝对写法', () => {
    const session = sessionFileAddress('s1', 'C:/outside/a.md')
    expect(parseFileAddress(session)).toEqual({ scope: 'session', sessionId: 's1', path: 'C:/outside/a.md' })
    expect(parseFileAddress('dsh-resource://file/session/s1/%2Fabs/a.md')).toEqual({ scope: 'session', sessionId: 's1', path: '/abs/a.md' })
    expect(parseFileAddress('dsh-resource://file/session/s1/a.md#L3?x=1')).toEqual({ scope: 'session', sessionId: 's1', path: 'a.md' })
    expect(parseFileAddress(absoluteFileAddress('/home/me/x.txt'))).toEqual({ scope: 'absolute', path: '/home/me/x.txt' })
    expect(parseFileAddress(absoluteFileAddress('C:\\x\\y.txt'))).toEqual({ scope: 'absolute', path: 'C:/x/y.txt' })
    expect(parseFileAddress(absoluteFileAddress('\\\\server\\share\\x.txt'))).toEqual({ scope: 'absolute', path: '//server/share/x.txt' })
  })

  it('解析：不是文件地址、缺段、非法转义都回 undefined', () => {
    expect(parseFileAddress('https://example.com/a.md')).toBeUndefined()
    // 会话 id 后面没有路径段 = 不是地址；带一个空段 = 工作根自己（上游 fileAddressFor 的合法产出）。
    expect(parseFileAddress('dsh-resource://file/session/s1')).toBeUndefined()
    expect(parseFileAddress(sessionFileAddress('s1', ''))).toEqual({ scope: 'session', sessionId: 's1', path: '' })
    expect(parseFileAddress('dsh-resource://file/other/s1/a.md')).toBeUndefined()
    expect(parseFileAddress('dsh-resource://file/session/s1/a%ZZ.md')).toBeUndefined()
  })

  it('fileAddressFor：工作根之内用相对写法，之外保持绝对；相对路径原样', () => {
    const cwd = 'C:\\ws'
    expect(fileAddressFor('s1', cwd, 'docs/a.md')).toBe(sessionFileAddress('s1', 'docs/a.md'))
    expect(fileAddressFor('s1', cwd, 'C:\\ws\\docs\\a.md')).toBe(sessionFileAddress('s1', 'docs/a.md'))
    expect(fileAddressFor('s1', cwd, 'C:\\other\\a.md')).toBe(sessionFileAddress('s1', 'C:/other/a.md'))
    expect(fileAddressFor('s1', cwd, 'C:\\ws')).toBe(sessionFileAddress('s1', ''))
    // 工作根未知：绝对路径不冒进改写。
    expect(fileAddressFor('s1', undefined, 'C:\\ws\\docs\\a.md')).toBe(sessionFileAddress('s1', 'C:/ws/docs/a.md'))
  })

  it('fileTitleOf：取文件名，末尾的 :行号 去掉，不像行号的不动', () => {
    expect(fileTitleOf(sessionFileAddress('s1', 'docs/a.md'))).toBe('a.md')
    expect(fileTitleOf(sessionFileAddress('s1', 'docs/a.c:131'))).toBe('a.c')
    expect(fileTitleOf(sessionFileAddress('s1', 'docs/a.c:20-12'))).toBe('a.c:20-12')
    expect(fileTitleOf(sessionFileAddress('s1', 'C:131'))).toBe('C:131')
    expect(fileTitleOf(sessionFileAddress('s1', 'docs/data:2024.csv'))).toBe('data:2024.csv')
    expect(fileTitleOf('not-an-address')).toBeUndefined()
  })
})
