import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SHELL_ACTION_PATH, classifyNavigation, isAppUrl, redactText, redactUrl, shellAction } from '../src/url-policy.js'

const BASE = 'http://127.0.0.1:3094'

test('应用内地址：同源且不带用户名密码', () => {
  assert.equal(isAppUrl('http://127.0.0.1:3094/', BASE), true)
  assert.equal(isAppUrl('http://127.0.0.1:3094/?token=abc_-123', BASE), true)
  assert.equal(isAppUrl('http://user:pw@127.0.0.1:3094/', BASE), false)
})

test('应用内地址只认回环源：换主机、换端口、换协议都不算', () => {
  assert.equal(isAppUrl('http://localhost:3094/', BASE), false)
  assert.equal(isAppUrl('http://192.168.2.71:3094/', BASE), false)
  assert.equal(isAppUrl('https://wudesk.dns.army:8443/', BASE), false)
  assert.equal(isAppUrl('https://127.0.0.1:3094/', BASE), false)
  assert.equal(isAppUrl('http://127.0.0.1:3095/', BASE), false)
  assert.equal(isAppUrl('http://127.0.0.1:30940/', BASE), false)
  assert.equal(isAppUrl('http://127.0.0.1:3094.evil.example/', BASE), false)
  assert.equal(isAppUrl('not a url', BASE), false)
  assert.equal(isAppUrl('http://127.0.0.1:3094/', undefined), false, '没有基准地址就什么都不算应用内')
})

test('导航分类：应用内放行、外部 http(s) 外送、其它协议拒绝', () => {
  assert.equal(classifyNavigation('http://127.0.0.1:3094/api/x', BASE), 'app')
  assert.equal(classifyNavigation('https://example.com/a?b=1', BASE), 'external')
  assert.equal(classifyNavigation('http://example.com', BASE), 'external')
  assert.equal(classifyNavigation('file:///C:/Windows/win.ini', BASE), 'deny')
  assert.equal(classifyNavigation('javascript:alert(1)', BASE), 'deny')
  assert.equal(classifyNavigation('dsh-app://app/', BASE), 'deny')
  assert.equal(classifyNavigation('mailto:a@b.c', BASE), 'deny')
  assert.equal(classifyNavigation('', BASE), 'deny')
})

test('连接页的动作地址：只认应用内源下的两个动作', () => {
  assert.equal(shellAction(`${BASE}${SHELL_ACTION_PATH}retry`, BASE), 'retry')
  assert.equal(shellAction(`${BASE}${SHELL_ACTION_PATH}open-browser`, BASE), 'open-browser')
  assert.equal(shellAction(`${BASE}${SHELL_ACTION_PATH}quit`, BASE), null)
  assert.equal(shellAction(`http://evil.example${SHELL_ACTION_PATH}retry`, BASE), null)
  assert.equal(shellAction(`${BASE}/api/gaea-memory`, BASE), null)
})

test('带凭据的地址不落日志', () => {
  assert.equal(redactUrl('http://127.0.0.1:3094/?token=abc_-123'), 'http://127.0.0.1:3094/')
  assert.equal(redactUrl('http://127.0.0.1:3094/x?token=abc&next=/y#frag'), 'http://127.0.0.1:3094/x')
  assert.equal(redactUrl('::bad::'), '<invalid url>')
  assert.equal(redactText('failed http://127.0.0.1:3094/?token=SECRET_1 after'), 'failed http://127.0.0.1:3094/?token=<redacted> after')
  assert.equal(redactText('no token here'), 'no token here')
})
