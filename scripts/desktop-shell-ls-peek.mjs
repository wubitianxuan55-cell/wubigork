#!/usr/bin/env node
// 只读诊断：从桌面壳配置的 localStorage LevelDB 日志里捞出某个键的历次取值（追加写，越靠后越新）。
// 「设置好了不保存 / 重启变回去」这类问题先用它看落盘了没有、是谁改的，别靠猜。
//
//   node scripts/desktop-shell-ls-peek.mjs <leveldb 目录> <键名> [--full]
//   正式壳：%APPDATA%\gaea-desktop-shell\Local Storage\leveldb
//   探针壳（隔离配置）：work\desktop-shell-test\userdata\Local Storage\leveldb
//
// 记录格式（LevelDB WriteBatch）：type(1) varint keyLen key varint valueLen value；
// Chromium DOMStorage 的 value 首字节是编码（0 = UTF-16LE，1 = Latin-1）。只解指定的键，别的键不看、不打印。
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const [dir, keyName, flag] = process.argv.slice(2)
if (!dir || !keyName) {
  console.error('用法：node scripts/desktop-shell-ls-peek.mjs <leveldb 目录> <键名> [--full]')
  process.exit(2)
}
const needle = Buffer.from(keyName, 'latin1')
const readVarint = (buf, p) => {
  let value = 0
  let shift = 0
  while (true) {
    const byte = buf[p++]
    value += (byte & 0x7f) * 2 ** shift
    if (!(byte & 0x80)) break
    shift += 7
  }
  return [value, p]
}
let total = 0
for (const name of readdirSync(dir).filter((f) => /\.(log|ldb)$/.test(f)).sort()) {
  const buf = readFileSync(join(dir, name))
  let at = buf.indexOf(needle)
  let n = 0
  while (at !== -1) {
    n++
    total++
    // 键长在键之前：回退找 type + varint(keyLen)，keyLen 应正好把指针带到键名末尾
    const keyStart = buf.lastIndexOf(Buffer.from('0_http', 'latin1'), at)
    const [, afterLen] = readVarint(buf, keyStart - 1)
    if (afterLen === keyStart) {
      let p = at + needle.length
      const [valueLen, q] = readVarint(buf, p)
      p = q
      const enc = buf[p]
      const body = buf.slice(p + 1, p + valueLen)
      const text = enc === 0 ? body.toString('utf16le') : body.toString('latin1')
      console.log(`--- ${name} @${at}（第 ${n} 次写入，值 ${valueLen} 字节）---`)
      try {
        console.log(JSON.stringify(JSON.parse(text), null, flag === '--full' ? 1 : 0).slice(0, flag === '--full' ? 6000 : 2400))
      } catch {
        console.log(text.slice(0, 600))
      }
    } else {
      console.log(`--- ${name} @${at}: 记录头没对上（${keyStart}/${afterLen}），跳过`)
    }
    at = buf.indexOf(needle, at + needle.length)
  }
}
console.log(`共 ${total} 处（目录 ${dir}）`)
