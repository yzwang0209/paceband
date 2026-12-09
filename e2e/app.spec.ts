import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const FIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/samples/watch-original.fit')

async function loadDemo(page: Page) {
  await page
    .getByRole('button', { name: /先看示例/ })
    .first()
    .click()
  await expect(page.locator('.demo-bar')).toBeVisible()
  await expect(page.locator('.decision__verb')).toBeVisible({ timeout: 30_000 })
}

async function openImport(page: Page) {
  const trigger = page.getByRole('button', { name: /导入我的(跑步)?记录/ }).first()
  await trigger.click()
  await expect(page.locator('[role="dialog"]')).toBeVisible()
  return trigger
}

test.describe('核心流程', () => {
  test('空态能打开导入与示例', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/配速带/)
    await expect(page.getByRole('button', { name: '导入我的跑步记录' })).toBeVisible()
    await expect(page.getByRole('button', { name: /先看示例/ }).first()).toBeVisible()
  })

  test('载入示例后出现决策卡与示例条', async ({ page }) => {
    await page.goto('/')
    await loadDemo(page)
    await expect(page.locator('.decision__verb')).not.toHaveText('')
    await expect(page.locator('.demo-bar')).toContainText('示例数据')
  })

  test('导入真实 FIT 后自动移除示例，不把旧记录判成可加量', async ({ page }) => {
    await page.goto('/')
    await loadDemo(page)
    await openImport(page)
    await page.locator('input[type=file]').first().setInputFiles(FIT)
    await expect(page.getByRole('button', { name: '导入 1 条' })).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: '导入 1 条' }).click()

    await expect(page.locator('.demo-bar')).toHaveCount(0)
    await expect(page.locator('.topbar__tag')).toContainText('1 天有记录')
    await expect(page.locator('body')).toContainText('本周无训练')
    await expect(page.locator('body')).not.toContainText('加量 0.00')
  })

  test('Load 页在无近期训练时不给模型判定', async ({ page }) => {
    await page.goto('/')
    await loadDemo(page)
    await openImport(page)
    await page.locator('input[type=file]').first().setInputFiles(FIT)
    await expect(page.getByRole('button', { name: '导入 1 条' })).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: '导入 1 条' }).click()

    await page.getByRole('link', { name: '负荷' }).click()
    const models = page.locator('.card', { hasText: '三种模型' })
    await expect(models).toContainText('数据不足，不给结论')
    await expect(models).not.toContainText('结论一致')

    const acwr = models.locator('tbody tr td:nth-child(3)')
    await expect(acwr).toHaveText(['—', '—', '—'])
    await expect(models.locator('tbody tr td:nth-child(4)')).toHaveText(['数据不足', '数据不足', '数据不足'])
  })

  test('记录页每页 20 条，翻页后内容变化', async ({ page }) => {
    await page.goto('/')
    await loadDemo(page)
    await page.getByRole('link', { name: '记录' }).click()

    await expect(page.locator('.pager__label')).toHaveText('1 / 3')
    await expect(page.locator('.record-card')).toHaveCount(20)
    await page.getByRole('button', { name: '下一页' }).click()
    await expect(page.locator('.pager__label')).toHaveText('2 / 3')
    await expect(page.locator('.record-card')).toHaveCount(20)
    await expect(page.getByRole('button', { name: '下一页' })).toBeEnabled()
    await page.getByRole('button', { name: '上一页' }).click()
    await expect(page.locator('.pager__label')).toHaveText('1 / 3')
  })

  test('导入弹窗焦点被困在内部，关闭后回到触发按钮', async ({ page }) => {
    await page.goto('/')
    const trigger = await openImport(page)
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)

    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(page.locator('[role="dialog"]')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('390px 下关键标题不拆词、统计数字不溢出、记录 meta 不孤行', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await loadDemo(page)

    const overflow = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('.stat__value'))
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent),
    )
    expect(overflow).toEqual([])

    const title = await page
      .locator('.section-head__title', { hasText: '为什么是这个结论' })
      .first()
      .boundingBox()
    expect(title).not.toBeNull()
    expect(title!.height).toBeLessThan(35)

    const action = await page
      .locator('.section-head > .link')
      .first()
      .evaluate((el) => getComputedStyle(el).whiteSpace)
    expect(action).toBe('nowrap')
  })
})
