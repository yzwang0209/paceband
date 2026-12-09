import { describe, expect, it } from 'vitest'
import type { Athlete, Workout, WorkoutSample } from '../src/lib/types'
import { buildAnalysis } from '../src/lib/series'
import { buildSessionInsight } from '../src/lib/insight'

const ATHLETE: Athlete = {
  age: 32,
  sex: 'M',
  weightKg: 68,
  hrMax: 190,
  hrMaxSource: 'manual',
  hrRest: 50,
  model: 'banister',
  thresholdPaceSecPerKm: null,
}

function run(patch: Partial<Workout> = {}): Workout {
  return {
    id: 'w-session',
    date: '2026-12-07',
    startAt: '2026-12-07T10:00:00Z',
    type: 'easy',
    durationMin: 24,
    distanceKm: 3,
    avgHr: null,
    maxHr: null,
    samples: null,
    source: 'fit',
    hasHr: false,
    loadBasis: 'pace',
    rpe: null,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-12-07T11:00:00Z',
    ...patch,
  }
}

function steadySamples(hr: number | null): WorkoutSample[] {
  return Array.from({ length: 49 }, (_, i) => ({
    t: i * 30,
    hr,
    speed: 3,
    cadence: 176,
    altitude: null,
  }))
}

describe('单次训练解读', () => {
  it('无心率时说明配速估算，并提示补 RPE', () => {
    const a = buildAnalysis([run()], ATHLETE, 'banister', '2026-12-07')
    const insight = buildSessionInsight(a)!
    expect(insight.headline).toContain('24 分钟')
    expect(insight.detail).toContain('按配速估算')
    expect(insight.detail).toContain('没有心率')
    expect(insight.needsRpe).toBe(true)
    expect(insight.unlock.to7).toBe(6)
    expect(insight.unlock.to21).toBe(20)
    expect(insight.unlock.to28).toBe(27)
  })

  it('有 RPE 时改为 RPE 估算，不再提示补 RPE', () => {
    const a = buildAnalysis([run({ rpe: 6, loadBasis: 'rpe' })], ATHLETE, 'banister', '2026-12-07')
    const insight = buildSessionInsight(a)!
    expect(insight.detail).toContain('RPE 6')
    expect(insight.needsRpe).toBe(false)
  })

  it('有心率时按实测强度，并给出配速稳定性', () => {
    const a = buildAnalysis(
      [run({ hasHr: true, avgHr: 150, maxHr: 160, loadBasis: 'hr', samples: steadySamples(150) })],
      ATHLETE,
      'banister',
      '2026-12-07',
    )
    const insight = buildSessionInsight(a)!
    expect(insight.detail).toContain('平均')
    expect(insight.detail).toContain('% HRR')
    expect(insight.needsRpe).toBe(false)
    expect(insight.pacing).toBe('前后半程配速基本稳定。')
  })

  it('取最新一条，而不是最旧一条', () => {
    const a = buildAnalysis(
      [run({ date: '2026-12-01', distanceKm: 5 }), run({ date: '2026-12-07', distanceKm: 3 })],
      ATHLETE,
      'banister',
      '2026-12-07',
    )
    const insight = buildSessionInsight(a)!
    expect(insight.latest.workout.date).toBe('2026-12-07')
    expect(insight.latest.workout.distanceKm).toBe(3)
  })

  it('没有距离时标记需要补距离', () => {
    const a = buildAnalysis(
      [run({ distanceKm: null, loadBasis: 'none' })],
      ATHLETE,
      'banister',
      '2026-12-07',
    )
    const insight = buildSessionInsight(a)!
    expect(insight.needsDistance).toBe(true)
    expect(insight.detail).toContain('没有可用负荷')
  })

  it('解锁进度按有记录的天数算，不按日历跨度', () => {
    // 一条 85 天前的记录：跨度很大，但只练过 1 天
    const a = buildAnalysis([run({ date: '2026-09-15' })], ATHLETE, 'banister', '2026-12-08')
    const insight = buildSessionInsight(a)!
    expect(a.coverage.historyDays).toBeGreaterThan(80)
    expect(insight.unlock.days).toBe(1)
    expect(insight.unlock.to7).toBe(6)
    expect(insight.unlock.to21).toBe(20)
    expect(insight.unlock.to28).toBe(27)
  })
})
