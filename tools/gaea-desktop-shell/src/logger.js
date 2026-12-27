// 日志：一行一条、带时间，落 <root>\home\logs\desktop-shell.log（不入库）。写不进去只进 stderr，
// 永不影响壳运行。凭据不进日志——调用方过 redactUrl / redactText。

import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { redactText } from './url-policy.js'

export function createLogger(file) {
  const write = (level, message) => {
    const line = `[${new Date().toISOString()}] ${level} ${redactText(message)}\n`
    try {
      mkdirSync(dirname(file), { recursive: true })
      appendFileSync(file, line, 'utf8')
    } catch {
      process.stderr.write(line)
    }
  }
  return {
    info: (message) => write('INFO', message),
    warn: (message) => write('WARN', message),
    error: (message) => write('ERROR', message),
  }
}
