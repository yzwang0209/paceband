// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WorkoutPage } from '../src/pages/Workout'
import { buildAnalysis } from '../src/lib/series'
import { createDemoWorkouts } from '../src/lib/demo'
import { DEFAULT_ATHLETE, useStore } from '../src/lib/store'
import { useUI } from '../src/lib/ui'

const ASOF = '2026-12-08'
const demos = createDemoWorkouts(ASOF, DEFAULT_ATHLETE)
const analysis = buildAnalysis(demos, DEFAULT_ATHLETE, 'banister', ASOF)
const latest = analysis.analyses[0]!.workout

afterEach(cleanup)

function setup(id = latest.id) {
  useStore.setState({ workouts: demos, isDemo: true, hasHydrated: true })
  useUI.setState({ toasts: [], searchOpen: false })
  const navigate = vi.fn()
  const view = render(<WorkoutPage analysis={analysis} id={id} navigate={navigate} />)
  return { view, navigate }
}

describe('单次训练页', () => {
  it('展示配速、区间与分段，并标注来源', () => {
    const { view } = setup()
    const text = view.container.textContent ?? ''

    expect(text).toContain('平均配速')
    expect(text).toContain('区间时间')
    expect(text).toContain('每公里')
    expect(text).toContain('FIT')
    expect(screen.getByRole('button', { name: /分段 CSV/ })).toBeTruthy()
  })

  it('删除按钮先弹确认，取消后不删除', () => {
    const { view } = setup()
    fireEvent.click(screen.getByRole('button', { name: /删除/ }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(view.container.textContent).toContain('删除')

    const cancel = screen.getAllByRole('button').find((b) => /取消/.test(b.textContent ?? ''))
    if (cancel) fireEvent.click(cancel)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useStore.getState().workouts).toHaveLength(demos.length)
  })

  it('记录不存在时给出返回入口', () => {
    const { navigate } = setup('missing-id')
    expect(screen.getByText(/找不到这条记录/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /返回记录/ }))
    expect(navigate).toHaveBeenCalledWith({ name: 'records' })
  })
})
