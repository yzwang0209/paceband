/**
 * 用 Playwright 拍界面截图（三档宽度 + 空态 + 单次页）
 * 运行前先启动 dev server：npm run dev -- --port 5199
 *   node scripts/shots.mjs
 */
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
// 截图脚本不在依赖里：先 `npm i -D playwright`，或用 PLAYWRIGHT_PATH 指向已安装的模块
let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  ;({ chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright'))
}

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../.shots')
mkdirSync(outDir, { recursive: true })

const BASE = process.env.BASE ?? 'http://127.0.0.1:5199/'

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()

const shot = async (name, opts = {}) => {
  await page.mouse.move(2, 2)
  await page.waitForTimeout(450)
  await page.screenshot({ path: resolve(outDir, `${name}.png`), ...opts })
  console.log('shot', name)
}

await page.goto(BASE, { waitUntil: 'networkidle' })
await shot('01-empty', { fullPage: true })

// 载入示例数据
await page
  .getByRole('button', { name: /先看示例|载入示例数据/ })
  .first()
  .click()
await page.waitForTimeout(4800)
await shot('02-today', { fullPage: true })

// 负荷
await page.goto(`${BASE}#/load`, { waitUntil: 'networkidle' })
await shot('03-load', { fullPage: true })

// 记录
await page.goto(`${BASE}#/records`, { waitUntil: 'networkidle' })
await shot('04-records', { fullPage: true })

// 单次：点第一行
await page.locator('tbody tr').first().click()
await page.waitForTimeout(500)
await shot('05-workout', { fullPage: true })

// 说明
await page.goto(`${BASE}#/about`, { waitUntil: 'networkidle' })
await shot('06-about', { fullPage: true })

// 平板
await page.setViewportSize({ width: 1024, height: 900 })
await page.goto(BASE, { waitUntil: 'networkidle' })
await shot('07-today-1024', { fullPage: true })

// 手机
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(BASE, { waitUntil: 'networkidle' })
await shot('08-today-390', { fullPage: true })

await page.goto(`${BASE}#/records`, { waitUntil: 'networkidle' })
await shot('09-records-390', { fullPage: true })

await page.goto(`${BASE}#/workout/demo-w11-3`, { waitUntil: 'networkidle' })
await shot('10-workout-390', { fullPage: true })

// 导入面板（回到桌面宽度）
await page.setViewportSize({ width: 1440, height: 960 })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /导入跑步记录|导入记录|^导入$/ }).click()
await shot('11-import', {})
await page.keyboard.press('Escape')

// 搜索
await page.keyboard.press('Control+k')
await shot('12-search', {})
await page.keyboard.press('Escape')

await browser.close()
console.log('done →', outDir)
