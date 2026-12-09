// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RecordsPage } from '../src/pages/Records'
import { buildAnalysis } from '../src/lib/series'
import { createDemoWorkouts } from '../src/lib/demo'
import { DEFAULT_ATHLETE, useStore } from '../src/lib/store'
import { useUI } from '../src/lib/ui'

const ASOF = '2026-12-08'
const analysis = buildAnalysis(createDemoWorkouts(ASOF, DEFAULT_ATHLETE), DEFAULT_ATHLETE, 'banister', ASOF)

beforeEach(() => {
  useStore.setState({ workouts: [], isDemo: false, hasHydrated: true })
  useUI.setState({ toasts: [], importOpen: false, settingsOpen: false, searchOpen: false })
})

afterEach(cleanup)

function renderPage() {
  return render(<RecordsPage analysis={analysis} navigate={() => {}} />)
}

describe('记录页分页', () => {
  it('默认每页 20 条，并显示总页数', () => {
    const { container } = renderPage()
    expect(container.querySelectorAll('.record-card')).toHaveLength(20)
    const foot = container.querySelector('.records-card__foot')!
    expect(within(foot as HTMLElement).getByText('共 49 条')).toBeTruthy()
    expect(screen.getByText('1 / 3')).toBeTruthy()
    expect(screen.getByRole('button', { name: '上一页' })).toHaveProperty('disabled', true)
  })

  it('翻到第二页时卡片内容变化，页码同步', () => {
    const { container } = renderPage()
    const firstBefore = container.querySelector('.record-card__date')?.textContent

    fireEvent.click(screen.getByRole('button', { name: '下一页' }))

    expect(screen.getByText('2 / 3')).toBeTruthy()
    expect(container.querySelectorAll('.record-card')).toHaveLength(20)
    const firstAfter = container.querySelector('.record-card__date')?.textContent
    expect(firstAfter).not.toBe(firstBefore)
  })

  it('筛选后回到第一页，结果不足一页时隐藏分页', () => {
    const { container } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: '下一页' }))
    expect(screen.getByText('2 / 3')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('按类型筛选'), { target: { value: 'race' } })

    const cards = container.querySelectorAll('.record-card').length
    expect(cards).toBeLessThanOrEqual(20)
    expect(screen.queryByRole('button', { name: '下一页' })).toBeNull()
    expect(container.querySelector('.pager')).toBeNull()
  })
})
