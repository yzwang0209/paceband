// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SessionInsightCard } from '../src/components/SessionInsightCard'
import { buildAnalysis } from '../src/lib/series'
import { createDemoWorkouts } from '../src/lib/demo'
import { DEFAULT_ATHLETE, useStore } from '../src/lib/store'
import { useUI } from '../src/lib/ui'

const ASOF = '2026-12-08'
const demos = createDemoWorkouts(ASOF, DEFAULT_ATHLETE)

afterEach(cleanup)

function recentSingle() {
  return [{ ...demos[0]!, date: ASOF, id: 'single' }]
}

function renderCard(workouts = recentSingle()) {
  const analysis = buildAnalysis(workouts, DEFAULT_ATHLETE, 'banister', ASOF)
  useStore.setState({ workouts, isDemo: true, hasHydrated: true })
  useUI.setState({ toasts: [], importOpen: false })
  const navigate = vi.fn()
  const view = render(<SessionInsightCard analysis={analysis} navigate={navigate} />)
  return { view, navigate, analysis }
}

describe('首练卡', () => {
  it('只有一条记录时先解释这次训练，并给出解锁进度', () => {
    const { view, analysis } = renderCard()
    const text = view.container.textContent ?? ''
    expect(screen.getByRole('heading', { name: /本次训练/ })).toBeTruthy()
    expect(text).toContain('已记录 1 天')
    expect(text).toContain('单次解读')
    expect(text).toContain('近 7 天趋势')
    expect(text).toContain('还差 20 天')
    expect(text).toContain('先看单次，再等基线')

    expect(text).toContain('12月8日')
    expect(analysis.coverage.observedDays).toBe(1)
  })

  it('点“查看本次分析”会带着记录 id 跳转', () => {
    const { navigate, analysis } = renderCard()
    fireEvent.click(screen.getByRole('button', { name: /查看本次分析/ }))
    expect(navigate).toHaveBeenCalledWith({ name: 'workout', id: analysis.analyses[0]!.workout.id })
  })

  it('没有记录时不渲染卡片', () => {
    const analysis = buildAnalysis([], DEFAULT_ATHLETE, 'banister', ASOF)
    const { container } = render(<SessionInsightCard analysis={analysis} navigate={() => {}} />)
    expect(container.innerHTML).toBe('')
  })
})
