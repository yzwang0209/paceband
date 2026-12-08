import { describe, expect, it } from 'vitest'
import { createDemoWorkouts } from '../src/lib/demo'
import { buildAnalysis } from '../src/lib/series'
import type { Athlete } from '../src/lib/types'

const ATHLETE: Athlete = {
  age: 32,
  sex: 'M',
  weightKg: 68,
  hrMax: 190,
  hrMaxSource: 'manual',
  hrRest: 52,
  model: 'banister',
  thresholdPaceSecPerKm: null,
}

describe('示例数据', () => {
  const workouts = createDemoWorkouts('2026-11-18', ATHLETE)
  const a = buildAnalysis(workouts, ATHLETE, 'banister', '2026-11-18')

  it('生成 12 周记录，没有未来日期', () => {
    expect(workouts.length).toBeGreaterThan(40)
    expect(workouts.every((w) => w.date <= '2026-11-18')).toBe(true)
    expect(new Set(workouts.map((w) => w.date)).size).toBeGreaterThan(40)
  })

  it('负荷全部可计算，三条路径都有样本', () => {
    expect(a.analyses.every((x) => x.load !== null)).toBe(true)
    expect(a.analyses.some((x) => x.loadBasis === 'hr')).toBe(true)
    expect(a.analyses.some((x) => x.loadBasis === 'pace')).toBe(true)
  })

  it('周负荷整体上升', () => {
    const firstMonth = a.weeks.slice(0, 4).reduce((s, w) => s + w.load, 0) / 4
    const lastMonth = a.weeks.slice(8, 12).reduce((s, w) => s + w.load, 0) / 4
    expect(lastMonth).toBeGreaterThan(firstMonth * 1.15)
  })

  it('ACWR 在合理范围附近，决策有明确动词', () => {
    const last = a.days[a.days.length - 1]!
    expect(last.acwrEwma).not.toBeNull()
    expect(last.acwrEwma!).toBeGreaterThan(0.6)
    expect(last.acwrEwma!).toBeLessThan(1.8)
    expect(a.decision.verb.length).toBeGreaterThan(0)
  })
})
