import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

async function audit(page: Page, where: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const blocking = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
  if (blocking.length > 0) {
    console.warn(
      `\n[axe:${where}]`,
      blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })),
    )
  }
  expect(blocking, `${where} 存在 critical/serious 可访问性违规`).toEqual([])
}

async function loadDemo(page: Page) {
  await page.goto('/')
  await page
    .getByRole('button', { name: /先看示例/ })
    .first()
    .click()
  await expect(page.locator('.demo-bar')).toBeVisible()
  await expect(page.locator('.decision__verb')).toBeVisible({ timeout: 30_000 })
}

test.describe('可访问性', () => {
  test('空态与示例态在桌面宽度没有 critical/serious 违规', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/')
    await audit(page, '空态 Today')

    await loadDemo(page)
    await audit(page, '示例 Today')
  })

  test('390px 下 Today / Records / Load 与导入弹窗可扫描', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    await audit(page, '390 Today')

    // 顶栏图标按钮在移动端隐藏文字，必须有可访问名称
    const importButton = page.getByRole('button', { name: '导入记录' }).first()
    await expect(importButton).toBeVisible()
    await expect(importButton).toHaveAccessibleName('导入记录')

    await importButton.click()
    await expect(page.locator('[role="dialog"]')).toBeVisible()
    await audit(page, '390 导入弹窗')
    await page.keyboard.press('Escape')

    await page.getByRole('link', { name: '记录' }).click()
    await expect(page.locator('.record-card').first()).toBeVisible()
    await audit(page, '390 Records')

    await page.getByRole('link', { name: '负荷' }).click()
    await expect(page.locator('table').first()).toBeVisible()
    await audit(page, '390 Load')
  })
})
