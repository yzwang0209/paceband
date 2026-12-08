#!/usr/bin/env node
/**
 * 对比度门槛检查（可挂 CI）
 *
 * 规则来自 docs/下一步完善计划_可读性与导入.md §3：
 * - 任何承载信息的文字，在所在面层上 ≥ 6.0:1
 * - 卡片面 / 页面底 ≥ 1.18:1（结构要看得见）
 *
 * 只读 tokens.css，不启动浏览器，秒级完成。
 */
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(resolve(here, '../src/styles/tokens.css'), 'utf8')

/** 从 :root 块里抓 --name: #hex */
function readTokens(text) {
  const out = {}
  const root = text.slice(text.indexOf(':root'), text.indexOf('@media'))
  for (const m of root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    out[m[1]] = m[2].toLowerCase()
  }
  return out
}

const T = readTokens(css)

function channel(c) {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function luminance(hex) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a, b) {
  const la = luminance(a)
  const lb = luminance(b)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

/** [前景, 背景, 门槛, 说明] */
const CHECKS = [
  ['ink', 'surface', 6, '正文 / 卡片'],
  ['ink-soft', 'surface', 6, '次级正文 / 卡片'],
  ['muted', 'surface', 6, '说明文字 / 卡片'],
  ['muted-2', 'surface', 6, '小字（图表刻度、脚注） / 卡片'],
  ['muted-2', 'surface-2', 6, '小字 / 输入框'],
  ['cyan', 'surface', 6, '强调青 / 卡片'],
  ['cyan', 'surface-2', 6, '强调青 / 输入框'],
  ['orange-text', 'surface', 6, '强调橙（文字） / 卡片'],
  ['orange-text', 'surface-2', 6, '强调橙（文字） / 输入框'],
  ['green', 'surface', 6, '合理 / 卡片'],
  ['amber', 'surface', 6, '偏高 / 卡片'],
  ['red-text', 'surface-2', 6, '错误红（文字） / 输入框'],
  ['red-text', 'surface', 6, '错误红（文字） / 卡片'],
  ['ink', 'surface-2', 6, '正文 / 输入框'],
]

/** 结构层次：卡片面必须从页面底浮起来 */
const SURFACE_CHECKS = [
  ['surface', 'bg', 1.18, '卡片面 / 页面底'],
  ['surface-2', 'bg', 1.25, '输入框 / 页面底'],
]

let failed = 0
const rows = []

for (const [fg, bg, min, label] of [...CHECKS, ...SURFACE_CHECKS]) {
  const a = T[fg]
  const b = T[bg]
  if (!a || !b) {
    rows.push({ label, value: '缺少令牌', min, ok: false })
    failed++
    continue
  }
  const v = contrast(a, b)
  rows.push({ label, value: v.toFixed(2), min, ok: v >= min })
  if (v < min) failed++
}

const pad = (s, n) => String(s).padEnd(n, ' ')
for (const r of rows) {
  const mark = r.ok ? '✓' : '✗'
  console.log(`${mark} ${pad(r.label, 34)} ${pad(r.value, 7)} 门槛 ${r.min}`)
}

if (failed > 0) {
  console.error(`\n${failed} 项未达标。改 tokens.css 后重跑：npm run check:contrast`)
  process.exit(1)
}
console.log('\n全部达标。')
