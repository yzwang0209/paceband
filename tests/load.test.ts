import { describe, expect, it } from 'vitest'
import type { Athlete, Workout, WorkoutSample } from '../src/lib/types'
import { analyzeWorkout, buildLoadContext, estimateIntensity, trimpBanister } from '../src/lib/load'
import { hrPct, polarizationIndex, toTriple, zoneOfHr, zoneMinutesFromSamples } from '../src/lib/zones'

export const ATHLETE: Athlete = {
  age: 32,
  sex: 'M',
  weightKg: 68,
  hrMax: 190,
  hrMaxSource: 'manual',
  hrRest: 50,
  model: 'banister',
  thresholdPaceSecPerKm: null,
}

export function makeWorkout(patch: Partial<Workout> = {}): Workout {
  return {
    id: 'w1',
    date: '2026-11-01',
    startAt: null,
    type: 'easy',
    durationMin: 60,
    distanceKm: 10,
    avgHr: 140,
    maxHr: 160,
    samples: null,
    source: 'fit',
    hasHr: true,
    loadBasis: 'hr',
    rpe: null,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-11-01T08:00:00.000Z',
    ...patch,
  }
}

function hrSamples(hrs: number[], step = 30): WorkoutSample[] {
  return hrs.map((hr, i) => ({ t: i * step, hr, speed: 3, cadence: 174, altitude: null }))
}

describe('Banister TRIMP', () => {
  it('按男系数计算', () => {
    const v = trimpBanister(60, 0.7, 'M')
    expect(v).toBeCloseTo(60 * 0.7 * 0.64 * Math.exp(1.92 * 0.7), 6)
  })

  it('女系数更高（同一强度）', () => {
    expect(trimpBanister(60, 0.7, 'F')).toBeGreaterThan(trimpBanister(60, 0.7, 'M'))
  })

  it('强度为 0 时负荷为 0', () => {
    expect(trimpBanister(60, 0, 'M')).toBe(0)
  })
})

describe('心率区间（Karvonen）', () => {
  it('50–60% 储备对应 Z1', () => {
    const hr = ATHLETE.hrRest + (ATHLETE.hrMax - ATHLETE.hrRest) * 0.55
    expect(hrPct(hr, ATHLETE)).toBeCloseTo(0.55, 5)
    expect(zoneOfHr(hr, ATHLETE)).toBe(1)
  })

  it('低于 50% 归到 Z0，而不是 Z1', () => {
    expect(zoneOfHr(100, ATHLETE)).toBe(0)
  })

  it('超过最大心率仍封顶在 Z5', () => {
    expect(zoneOfHr(215, ATHLETE)).toBe(5)
  })

  it('采样积分时长与采样步长一致', () => {
    const samples = hrSamples([150, 150, 150, 150, 150], 60) // 4 分钟
    const res = zoneMinutesFromSamples(makeWorkout({ samples }), ATHLETE)
    expect(res.coveredMin).toBeCloseTo(4, 5)
    expect(res.zones.z3).toBeCloseTo(4, 5)
  })

  it('心跳缺口不会被计入任何区间', () => {
    const samples: WorkoutSample[] = [
      { t: 0, hr: 150, speed: 3, cadence: 170, altitude: null },
      { t: 60, hr: null, speed: 3, cadence: 170, altitude: null },
      { t: 120, hr: null, speed: 3, cadence: 170, altitude: null },
      { t: 180, hr: 150, speed: 3, cadence: 170, altitude: null },
      { t: 240, hr: 150, speed: 3, cadence: 170, altitude: null },
    ]
    const res = zoneMinutesFromSamples(makeWorkout({ samples }), ATHLETE)
    // 0–60、120–180、180–240 三段各有一端心率；中间整段缺失不计
    expect(res.coveredMin).toBeCloseTo(3, 5)
  })
})

describe('analyzeWorkout', () => {
  it('有平均心率、无采样时整段进入对应区间', () => {
    const ctx = buildLoadContext([], ATHLETE)
    const a = analyzeWorkout(makeWorkout({ samples: null, avgHr: 150 }), ctx, 'banister')
    expect(a.loadBasis).toBe('hr')
    expect(a.zones!.z1 + a.zones!.z2 + a.zones!.z3 + a.zones!.z4 + a.zones!.z5).toBeCloseTo(60, 5)
    expect(a.load).toBeGreaterThan(0)
  })

  it('区间时间之和等于总时长（心率缺口按平均强度补齐）', () => {
    const samples = hrSamples([150, 150, 150], 60)
    const ctx = buildLoadContext([], ATHLETE)
    const a = analyzeWorkout(makeWorkout({ samples, durationMin: 60 }), ctx, 'banister')
    const total = a.zones!.z0 + a.zones!.z1 + a.zones!.z2 + a.zones!.z3 + a.zones!.z4 + a.zones!.z5
    expect(total).toBeCloseTo(60, 5)
  })

  it('无心率但有配速时按估算强度计算，并标注 basis=pace', () => {
    const ctx = buildLoadContext([], ATHLETE)
    const a = analyzeWorkout(makeWorkout({ hasHr: false, avgHr: null, maxHr: null }), ctx, 'banister')
    expect(a.loadBasis).toBe('pace')
    expect(a.estimatedIntensity).not.toBeNull()
    expect(a.load).toBeGreaterThan(0)
  })

  it('既无心率又无距离时不给负荷', () => {
    const ctx = buildLoadContext([], ATHLETE)
    const a = analyzeWorkout(
      makeWorkout({ hasHr: false, avgHr: null, maxHr: null, distanceKm: null }),
      ctx,
      'banister',
    )
    expect(a.loadBasis).toBe('none')
    expect(a.load).toBeNull()
  })

  it('没有个人回归时，阈值配速作为第二锚点', () => {
    const ctx = buildLoadContext([], { ...ATHLETE, thresholdPaceSecPerKm: 300 })
    const w = makeWorkout({ hasHr: false, avgHr: null, maxHr: null, distanceKm: 10, durationMin: 60 })
    const est = estimateIntensity(w, ctx)
    expect(est.basis).toBe('pace-threshold')
    // 10 km / 60 min = 2.778 m/s；阈值 3.333 m/s → 0.85 × 0.833 ≈ 0.708
    expect(est.pct).toBeCloseTo(0.708, 2)
    const a = analyzeWorkout(w, ctx, 'banister')
    expect(a.loadBasis).toBe('pace')
    expect(a.loadConfidence).toBe('medium')
    expect(a.load).toBeGreaterThan(0)
  })

  it('三种模型都为正且量纲不同', () => {
    const ctx = buildLoadContext([], ATHLETE)
    const w = makeWorkout({ samples: null, avgHr: 150, durationMin: 60 })
    const b = analyzeWorkout(w, ctx, 'banister').load!
    const e = analyzeWorkout(w, ctx, 'edwards').load!
    const l = analyzeWorkout(w, ctx, 'lucia').load!
    expect(b).toBeGreaterThan(0)
    expect(e).toBeGreaterThan(0)
    expect(l).toBeGreaterThan(0)
    expect(new Set([Math.round(b), Math.round(e), Math.round(l)]).size).toBe(3)
  })
})

describe('极化指数', () => {
  it('两极化时为正，灰区时为负', () => {
    expect(polarizationIndex(toTriple({ z0: 0, z1: 40, z2: 30, z3: 10, z4: 10, z5: 10 }))).toBe(80)
    expect(polarizationIndex(toTriple({ z0: 0, z1: 10, z2: 10, z3: 70, z4: 5, z5: 5 }))).toBe(-40)
  })

  it('没有时间时返回 null', () => {
    expect(polarizationIndex({ low: 0, mid: 0, high: 0 })).toBeNull()
  })
})
