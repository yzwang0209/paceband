// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TodayPage } from '../src/pages/Today'
import { buildAnalysis } from '../src/lib/series'
import { createDemoWorkouts } from '../src/lib/demo'
import { DEFAULT_ATHLETE, useStore } from '../src/lib/store'
import { useUI } from '../src/lib/ui'

const ASOF = '2026-12-08'
const demos = createDemoWorkouts(ASOF, DEFAULT_ATHLETE)

afterEach(cleanup)

function setup(workouts = demos) {
  const analysis = buildAnalysis(workouts, DEFAULT_ATHLETE, 'banister', ASOF)
  useStore.setState({ workouts, isDemo: true, hasHydrated: true })
  useUI.setState({ toasts: [], importOpen: false })
  const navigate = vi.fn()
  const view = render(<TodayPage analysis={analysis} navigate={navigate} isDemo />)
  return { view, navigate, analysis }
}

describe('今日页', () => {
  it('基线足够时给出决策、ACWR 与强度结构', () => {
    const { view } = setup()
    const text = view.container.textContent ?? ''

    expect(screen.getByRole('heading', { name: /维持|加量|减量/ })).toBeTruthy()
    expect(text).toContain('为什么是这个结论')
    expect(text).toContain('急性 / 慢性负荷比')
    expect(text).toContain('强度分布')
    expect(text).toContain('示例')
  })

  it('基线不足时先给本次训练与解锁进度', () => {
    const single = [{ ...demos[0]!, date: ASOF, id: 'first' }]
    const { view } = setup(single)
    const text = view.container.textContent ?? ''

    expect(screen.getByRole('heading', { name: /本次训练/ })).toBeTruthy()
    expect(text).toContain('基线进度')
    expect(text).toContain('ACWR 需要 21 天')
  })

  it('“负荷与模型”跳到负荷页', () => {
    const { navigate } = setup()
    fireEvent.click(screen.getByRole('button', { name: /负荷与模型/ }))
    expect(navigate).toHaveBeenCalledWith({ name: 'load' })
  })
})
