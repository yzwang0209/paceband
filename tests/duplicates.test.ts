import { describe, expect, it } from 'vitest'
import type { Workout } from '../src/lib/types'
import { isDuplicate, START_AT_TOLERANCE_MIN } from '../src/lib/duplicates'

function run(patch: Partial<Workout> = {}): Workout {
  return {
    id: Math.random().toString(36).slice(2),
    date: '2026-12-08',
    startAt: '2026-12-08T07:00:00.000Z',
    type: 'easy',
    durationMin: 45,
    distanceKm: 8,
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
    importedAt: '2026-12-08T09:00:00.000Z',
    ...patch,
  }
}

describe('重复记录判定', () => {
  it('同一天双练：时长与距离相同但开始时间相差 11 小时，保留两条', () => {
    const morning = run({ startAt: '2026-12-08T07:00:00.000Z' })
    const evening = run({ startAt: '2026-12-08T18:00:00.000Z' })
    expect(isDuplicate(morning, evening)).toBe(false)
  })

  it('同一次活动由两个 App 导出，开始时间只差 2 分钟，判重', () => {
    const fit = run({ startAt: '2026-12-08T07:00:00.000Z', source: 'fit' })
    const tcx = run({ startAt: '2026-12-08T07:02:00.000Z', source: 'tcx' })
    expect(isDuplicate(fit, tcx)).toBe(true)
  })

  it('开始时间差刚好在容差内仍判重，超出容差则保留', () => {
    const base = run()
    const within = run({
      startAt: new Date(Date.parse(base.startAt!) + START_AT_TOLERANCE_MIN * 60_000).toISOString(),
    })
    const beyond = run({
      startAt: new Date(Date.parse(base.startAt!) + (START_AT_TOLERANCE_MIN + 1) * 60_000).toISOString(),
    })
    expect(isDuplicate(base, within)).toBe(true)
    expect(isDuplicate(base, beyond)).toBe(false)
  })

  it('两边都没有 startAt 时退回宽松规则', () => {
    expect(isDuplicate(run({ startAt: null }), run({ startAt: null }))).toBe(true)
  })

  it('只有一边有 startAt 时仍按宽松规则判重', () => {
    expect(isDuplicate(run({ startAt: null }), run())).toBe(true)
  })

  it('无效的 startAt 按缺失处理', () => {
    expect(isDuplicate(run({ startAt: 'not-a-date' }), run())).toBe(true)
  })

  it('时长或距离差异超出阈值时不判重', () => {
    expect(isDuplicate(run(), run({ durationMin: 47 }))).toBe(false)
    expect(isDuplicate(run(), run({ distanceKm: 8.3 }))).toBe(false)
  })

  it('日期不同永远不是重复', () => {
    expect(isDuplicate(run(), run({ date: '2026-12-09', startAt: '2026-12-09T07:00:00.000Z' }))).toBe(false)
  })
})
