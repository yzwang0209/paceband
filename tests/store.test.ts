import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_ATHLETE, isDemoNote, useStore } from '../src/lib/store'
import { createDemoWorkouts } from '../src/lib/demo'
import type { Workout } from '../src/lib/types'

function demoSet(): Workout[] {
  return createDemoWorkouts('2026-12-08', DEFAULT_ATHLETE)
}

function realFrom(demo: Workout, id: string): Workout {
  return { ...demo, id, note: '真实记录', source: 'manual' }
}

beforeEach(() => {
  useStore.setState({ workouts: [], isDemo: false, hasHydrated: true })
})

describe('示例数据生命周期', () => {
  it('导入真实记录时自动移除示例，不再混算', () => {
    const demos = demoSet()
    useStore.setState({ workouts: demos, isDemo: true })
    const real = realFrom(demos[0]!, 'real-1')

    const res = useStore.getState().addWorkouts([real])
    const state = useStore.getState()

    expect(res.added).toBe(1)
    expect(res.replacedDemo).toBe(demos.length)
    expect(state.workouts).toHaveLength(1)
    expect(state.workouts[0]!.id).toBe('real-1')
    expect(isDemoNote(state.workouts[0]!)).toBe(false)
    expect(state.isDemo).toBe(false)
  })

  it('仅清除示例时保留真实记录', () => {
    const demos = demoSet()
    const real = realFrom(demos[0]!, 'real-2')
    useStore.setState({ workouts: [demos[0]!, real], isDemo: true })

    const removed = useStore.getState().removeDemoWorkouts()
    const state = useStore.getState()

    expect(removed).toBe(1)
    expect(state.workouts).toHaveLength(1)
    expect(state.workouts[0]!.id).toBe('real-2')
    expect(state.isDemo).toBe(false)
  })

  it('已有真实记录时载入示例不会覆盖', () => {
    const demos = demoSet()
    const real = realFrom(demos[0]!, 'real-3')
    useStore.setState({ workouts: [real], isDemo: false })

    expect(useStore.getState().loadDemo()).toBe(0)
    expect(useStore.getState().workouts).toHaveLength(1)
    expect(useStore.getState().workouts[0]!.id).toBe('real-3')
  })
})
