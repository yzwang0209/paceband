import { describe, expect, it } from 'vitest'
import type { Athlete, Workout } from '../src/lib/types'
import { finalizeDraft, mapType, sanitizeSamples, type WorkoutDraft } from '../src/lib/parse/normalize'
import { validateAthlete, validateWorkout } from '../src/lib/validate'
import { weekRange, startOfWeek, addDays, daysBetween, isDayKey } from '../src/lib/date'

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

function draft(patch: Partial<WorkoutDraft> = {}): WorkoutDraft {
  return {
    date: '2026-11-10',
    startAt: '2026-11-10T07:00:00.000Z',
    type: 'easy',
    durationMin: 50,
    distanceKm: 9,
    avgHr: 145,
    maxHr: 160,
    samples: null,
    source: 'fit',
    title: null,
    note: null,
    warnings: [],
    rpe: null,
    elevationGainM: null,
    ...patch,
  }
}

describe('采样清洗', () => {
  it('排序、去重并把时间归零', () => {
    const warnings: string[] = []
    const samples = sanitizeSamples(
      [
        { t: 60, hr: 150, speed: 3, cadence: 176, altitude: null },
        { t: 0, hr: 140, speed: 3, cadence: 174, altitude: null },
        { t: 0.1, hr: 141, speed: 3.1, cadence: 175, altitude: null },
        { t: 30, hr: 145, speed: 3, cadence: 175, altitude: null },
      ],
      warnings,
    )!
    expect(samples.length).toBe(3)
    expect(samples[0]!.t).toBe(0)
    expect(samples[0]!.hr).toBe(140) // 重复时间点保留先到的值
    expect(samples[2]!.t).toBe(60)
  })

  it('丢弃越界心率与速度', () => {
    const warnings: string[] = []
    const samples = sanitizeSamples(
      [
        { t: 0, hr: 400, speed: 30, cadence: 170, altitude: null },
        { t: 30, hr: 150, speed: 3, cadence: 170, altitude: null },
      ],
      warnings,
    )!
    expect(samples[0]!.hr).toBeNull()
    expect(samples[0]!.speed).toBeNull()
  })

  it('少于 2 个点返回 null', () => {
    expect(sanitizeSamples([{ t: 0, hr: 140, speed: 3, cadence: 170, altitude: null }], [])).toBeNull()
  })
})

describe('finalizeDraft', () => {
  it('缺平均心率时用采样时间加权补算', () => {
    const samples = Array.from({ length: 11 }, (_, i) => ({
      t: i * 60,
      hr: 150 + (i > 5 ? 10 : 0),
      speed: 3,
      cadence: 176,
      altitude: null,
    }))
    const { workout } = finalizeDraft(draft({ avgHr: null, maxHr: null, samples }), ATHLETE)
    expect(workout).not.toBeNull()
    expect(workout!.hasHr).toBe(true)
    expect(workout!.avgHr).toBeGreaterThan(150)
    expect(workout!.avgHr).toBeLessThan(162)
    expect(workout!.loadBasis).toBe('hr')
  })

  it('无心率但有距离 → loadBasis=pace', () => {
    const { workout } = finalizeDraft(draft({ avgHr: null, maxHr: null }), ATHLETE)
    expect(workout!.loadBasis).toBe('pace')
    expect(workout!.hasHr).toBe(false)
  })

  it('无心率也无距离 → loadBasis=none', () => {
    const { workout } = finalizeDraft(draft({ avgHr: null, maxHr: null, distanceKm: null }), ATHLETE)
    expect(workout!.loadBasis).toBe('none')
  })

  it('未来日期被拦截', () => {
    const future = addDays(new Date().toISOString().slice(0, 10), 2)
    const { workout, issues } = finalizeDraft(draft({ date: future }), ATHLETE)
    expect(workout).toBeNull()
    expect(issues.some((i) => i.level === 'error')).toBe(true)
  })

  it('非法日期被拦截', () => {
    const { workout } = finalizeDraft(draft({ date: '2026-13-40' }), ATHLETE)
    expect(workout).toBeNull()
  })

  it('时长缺失时用采样跨度兜底', () => {
    const samples = Array.from({ length: 21 }, (_, i) => ({
      t: i * 30,
      hr: 150,
      speed: 3,
      cadence: 176,
      altitude: null,
    }))
    const { workout } = finalizeDraft(draft({ durationMin: 0, samples }), ATHLETE)
    expect(workout!.durationMin).toBeCloseTo(10, 1)
  })
})

describe('校验规则', () => {
  const base: Workout = {
    id: 'w',
    date: '2026-11-01',
    startAt: null,
    type: 'easy',
    durationMin: 50,
    distanceKm: 9,
    avgHr: 145,
    maxHr: 160,
    samples: null,
    source: 'fit',
    hasHr: true,
    loadBasis: 'hr',
    rpe: null,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-11-01T00:00:00Z',
  }

  it('时长必须为正', () => {
    expect(
      validateWorkout({ ...base, durationMin: 0 }).some(
        (i) => i.field === 'durationMin' && i.level === 'error',
      ),
    ).toBe(true)
  })

  it('距离为负报错', () => {
    expect(validateWorkout({ ...base, distanceKm: -1 }).some((i) => i.field === 'distanceKm')).toBe(true)
  })

  it('最高心率小于平均心率给出警告', () => {
    const issues = validateWorkout({ ...base, maxHr: 130 })
    expect(issues.some((i) => i.field === 'maxHr' && i.level === 'warn')).toBe(true)
  })

  it('心率超过设定最大心率给出提示', () => {
    const issues = validateWorkout({ ...base, avgHr: 196 }, ATHLETE)
    expect(issues.some((i) => i.field === 'avgHr' && i.level === 'warn')).toBe(true)
  })

  it('hasHr 与平均心率不一致视为内部错误', () => {
    const issues = validateWorkout({ ...base, hasHr: false })
    expect(issues.some((i) => i.field === 'hasHr' && i.level === 'error')).toBe(true)
  })

  it('运动员参数范围', () => {
    expect(validateAthlete(ATHLETE)).toHaveLength(0)
    expect(validateAthlete({ ...ATHLETE, age: 3 }).some((i) => i.level === 'error')).toBe(true)
    expect(validateAthlete({ ...ATHLETE, hrMax: 60 }).some((i) => i.level === 'error')).toBe(true)
    expect(validateAthlete({ ...ATHLETE, hrRest: 185 }).some((i) => i.level === 'error')).toBe(true)
  })
})

describe('日期工具', () => {
  it('周一为一周起点', () => {
    expect(startOfWeek('2026-11-18')).toBe('2026-11-16')
    expect(weekRange('2026-11-18')).toEqual({ start: '2026-11-16', end: '2026-11-22' })
  })

  it('跨年周仍然连续', () => {
    expect(weekRange('2026-01-01')).toEqual({ start: '2025-12-29', end: '2026-01-04' })
  })

  it('日期格式校验', () => {
    expect(isDayKey('2026-02-29')).toBe(false)
    expect(isDayKey('2024-02-29')).toBe(true)
    expect(isDayKey('2026-1-1')).toBe(false)
  })

  it('日差计算跨月正确', () => {
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2)
  })
})

describe('类型映射补充', () => {
  it('长距离的通用 Run 会按距离推断', () => {
    expect(mapType('Run', 18)).toBe('long')
    expect(mapType('Run', 8)).toBe('easy')
  })
})
