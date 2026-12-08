import { describe, expect, it } from 'vitest'
import type { Workout, WorkoutSample } from '../src/lib/types'
import { buildGapSamples, computeElevationGain, gapFactor, gapSummary, minettiCr } from '../src/lib/gap'

function workout(patch: Partial<Workout> = {}): Workout {
  return {
    id: 'w-gap',
    date: '2026-11-01',
    startAt: null,
    type: 'easy',
    durationMin: 10,
    distanceKm: 1.8,
    avgHr: null,
    maxHr: null,
    samples: null,
    source: 'gpx',
    hasHr: false,
    loadBasis: 'none',
    rpe: null,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-11-01T08:00:00Z',
    ...patch,
  }
}

function ramp(altitudes: number[], speed = 3, step = 30): WorkoutSample[] {
  return altitudes.map((altitude, i) => ({
    t: i * step,
    hr: null,
    speed,
    cadence: null,
    altitude,
  }))
}

describe('Minetti 坡度能耗', () => {
  it('平地代价为 3.6 J/(kg·m)，GAP 系数为 1', () => {
    expect(minettiCr(0)).toBeCloseTo(3.6, 6)
    expect(gapFactor(0)).toBeCloseTo(1, 6)
  })

  it('上坡更贵、下坡更便宜', () => {
    expect(gapFactor(0.05)).toBeGreaterThan(1)
    expect(gapFactor(-0.05)).toBeLessThan(1)
  })

  it('极端坡度被限制在安全区间', () => {
    expect(gapFactor(0.45)).toBeLessThanOrEqual(1.75)
    expect(gapFactor(-0.45)).toBeGreaterThanOrEqual(0.55)
  })
})

describe('爬升计算', () => {
  it('连续上升按差值累加', () => {
    expect(computeElevationGain(ramp([100, 101, 102, 103, 104]))).toBeCloseTo(4, 1)
  })

  it('下降段重置基准，不把下降算成爬升', () => {
    // 100→105 上升 5，105→95 下降，95→100 上升 5
    expect(computeElevationGain(ramp([100, 105, 95, 100, 100]))).toBeCloseTo(10, 1)
  })

  it('没有海拔点返回 null', () => {
    const samples = ramp([100, 101, 102]).map((s) => ({ ...s, altitude: null }))
    expect(computeElevationGain(samples)).toBeNull()
  })

  it('小于 0.5 m 的抖动被忽略', () => {
    expect(computeElevationGain(ramp([100, 100.2, 100.1, 100.3, 100.2]))).toBe(0)
  })
})

describe('GAP 逐段计算', () => {
  it('上坡段的等效平地速度高于原始速度', () => {
    const samples = ramp([100, 101, 102, 103, 104], 3, 30)
    const gap = buildGapSamples(samples)
    const uphill = gap[1]!
    expect(uphill.grade).not.toBeNull()
    expect(uphill.grade!).toBeGreaterThan(0)
    expect(uphill.gapSpeed!).toBeGreaterThan(3)
  })

  it('没有海拔时按平地处理，但 grade 保持 null', () => {
    const samples = ramp([100, 101, 102]).map((s) => ({ ...s, altitude: null }))
    const gap = buildGapSamples(samples)
    expect(gap[1]!.gapSpeed).toBe(3)
    expect(gap[1]!.grade).toBeNull()
  })
})

describe('整次训练 GAP 摘要', () => {
  it('有逐点海拔时用 samples 方法，GAP 配速快于原始配速', () => {
    const samples = ramp([100, 101, 102, 103, 104], 3, 30)
    const res = gapSummary(workout({ samples, distanceKm: 1.8 }))
    expect(res).not.toBeNull()
    expect(res!.method).toBe('samples')
    expect(res!.elevationGainM).toBeCloseTo(4, 1)
    expect(res!.gapPace!).toBeLessThan(1000 / 3)
  })

  it('只有总爬升时用 average 方法', () => {
    const res = gapSummary(workout({ samples: null, distanceKm: 10, durationMin: 60, elevationGainM: 100 }))
    expect(res).not.toBeNull()
    expect(res!.method).toBe('average')
    expect(res!.avgGradePct).toBeCloseTo(1, 1)
    expect(res!.gapPace!).toBeLessThan(360)
  })

  it('既无海拔也无总爬升时返回 null', () => {
    expect(gapSummary(workout({ samples: null, elevationGainM: null }))).toBeNull()
  })
})
