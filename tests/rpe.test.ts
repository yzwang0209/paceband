import { describe, expect, it } from 'vitest'
import type { Athlete, Workout } from '../src/lib/types'
import { analyzeWorkout, buildLoadContext } from '../src/lib/load'
import { buildRpeModel, estimatePctFromRpe, rpeLabel, rpeToPct, srpe } from '../src/lib/rpe'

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

function workout(patch: Partial<Workout> = {}): Workout {
  return {
    id: `w-${Math.random().toString(36).slice(2, 6)}`,
    date: '2026-11-01',
    startAt: null,
    type: 'easy',
    durationMin: 60,
    distanceKm: 10,
    avgHr: null,
    maxHr: null,
    samples: null,
    source: 'manual',
    hasHr: false,
    loadBasis: 'rpe',
    rpe: 6,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-11-01T08:00:00Z',
    ...patch,
  }
}

function hrFor(pct: number): number {
  return Math.round(ATHLETE.hrRest + (ATHLETE.hrMax - ATHLETE.hrRest) * pct)
}

describe('RPE 表', () => {
  it('随 RPE 单调上升，端点符合表值', () => {
    expect(rpeToPct(1)).toBeCloseTo(0.4, 5)
    expect(rpeToPct(10)).toBeCloseTo(0.95, 5)
    for (let r = 2; r <= 10; r++) {
      expect(rpeToPct(r)).toBeGreaterThan(rpeToPct(r - 1))
    }
  })

  it('标签覆盖五个区间', () => {
    expect(rpeLabel(1)).toBe('很轻松')
    expect(rpeLabel(4)).toBe('轻松')
    expect(rpeLabel(6)).toBe('有点累')
    expect(rpeLabel(8)).toBe('很累')
    expect(rpeLabel(10)).toBe('极限')
  })

  it('sRPE = RPE × 分钟', () => {
    expect(srpe(6, 50)).toBe(300)
  })
})

describe('个人 RPE → %HRR 校准', () => {
  const pairs = [4, 5, 6, 7, 8].map((rpe) =>
    workout({ rpe, avgHr: hrFor(rpeToPct(rpe)), hasHr: true, loadBasis: 'hr' }),
  )

  it('有 ≥4 对样本时建立个人模型', () => {
    const model = buildRpeModel(pairs, ATHLETE)!
    expect(model).not.toBeNull()
    expect(model.n).toBe(5)
    expect(model.r2).toBeGreaterThan(0.9)
    expect(estimatePctFromRpe(6, model).basis).toBe('rpe-personal')
    expect(estimatePctFromRpe(6, model).pct).toBeCloseTo(rpeToPct(6), 1)
  })

  it('样本不足时退回通用表', () => {
    const model = buildRpeModel(pairs.slice(0, 2), ATHLETE)
    expect(model).toBeNull()
    expect(estimatePctFromRpe(6, null).basis).toBe('rpe-table')
  })
})

describe('RPE 进入负荷计算', () => {
  it('无心率但有 RPE 时用 RPE，且优先于配速', () => {
    const ctx = buildLoadContext([], ATHLETE)
    const a = analyzeWorkout(workout({ rpe: 8, distanceKm: 10 }), ctx, 'banister')
    expect(a.loadBasis).toBe('rpe')
    expect(a.loadConfidence).toBe('low')
    expect(a.load).toBeGreaterThan(0)
    expect(a.estimatedIntensity).toBeCloseTo(rpeToPct(8), 5)
  })

  it('有个人校准时置信度升到 medium', () => {
    const pairs = [4, 5, 6, 7, 8].map((rpe) =>
      workout({ rpe, avgHr: hrFor(rpeToPct(rpe)), hasHr: true, loadBasis: 'hr' }),
    )
    const ctx = buildLoadContext(pairs, ATHLETE)
    const a = analyzeWorkout(workout({ rpe: 6 }), ctx, 'banister')
    expect(a.loadBasis).toBe('rpe')
    expect(a.loadConfidence).toBe('medium')
  })
})
