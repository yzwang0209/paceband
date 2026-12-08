import { describe, expect, it } from 'vitest'
import type { Athlete, Workout, WorkoutSample } from '../src/lib/types'
import { estimateKcal, vo2ForSpeed } from '../src/lib/energy'

const ATHLETE: Athlete = {
  age: 32,
  sex: 'M',
  weightKg: 60,
  hrMax: 190,
  hrMaxSource: 'manual',
  hrRest: 50,
  model: 'banister',
  thresholdPaceSecPerKm: null,
}

function workout(patch: Partial<Workout> = {}): Workout {
  return {
    id: 'w-energy',
    date: '2026-11-01',
    startAt: null,
    type: 'easy',
    durationMin: 60,
    distanceKm: 10,
    avgHr: 150,
    maxHr: 165,
    samples: null,
    source: 'fit',
    hasHr: true,
    loadBasis: 'hr',
    rpe: null,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-11-01T08:00:00Z',
    ...patch,
  }
}

describe('ACSM 代谢方程', () => {
  it('跑步 3 m/s 对应 VO2 39.5 ml/kg/min', () => {
    expect(vo2ForSpeed(3, 0)).toBeCloseTo(39.5, 5)
  })

  it('步行速度用步行方程', () => {
    expect(vo2ForSpeed(1.5, 0)).toBeCloseTo(12.5, 5)
  })

  it('上坡提高 VO2', () => {
    expect(vo2ForSpeed(3, 0.05)).toBeGreaterThan(vo2ForSpeed(3, 0))
  })
})

describe('能量估算', () => {
  it('60 kg 跑 10 km / 60 分钟约 663 kcal', () => {
    const res = estimateKcal(workout(), ATHLETE)!
    expect(res.method).toBe('average')
    expect(res.kcal).toBeGreaterThan(650)
    expect(res.kcal).toBeLessThan(675)
  })

  it('体重越大，同样距离热量越高', () => {
    const light = estimateKcal(workout(), ATHLETE)!
    const heavy = estimateKcal(workout(), { ...ATHLETE, weightKg: 80 })!
    expect(heavy.kcal).toBeGreaterThan(light.kcal * 1.25)
  })

  it('爬升会提高估算热量', () => {
    const flat = estimateKcal(workout(), ATHLETE)!
    const hill = estimateKcal(workout({ elevationGainM: 100 }), ATHLETE)!
    expect(hill.kcal).toBeGreaterThan(flat.kcal)
    expect(hill.gradePct).toBeCloseTo(1, 1)
  })

  it('没有体重时返回 null', () => {
    expect(estimateKcal(workout(), { ...ATHLETE, weightKg: null })).toBeNull()
  })

  it('有采样时按逐段积分', () => {
    const samples: WorkoutSample[] = Array.from({ length: 61 }, (_, i) => ({
      t: i * 60,
      hr: 150,
      speed: 3,
      cadence: 176,
      altitude: 100 + i * 0.1,
    }))
    const res = estimateKcal(workout({ samples, distanceKm: 10.8, elevationGainM: 6 }), ATHLETE)!
    expect(res.method).toBe('samples')
    expect(res.kcal).toBeGreaterThan(600)
    expect(res.kcal).toBeLessThan(900)
  })
})
