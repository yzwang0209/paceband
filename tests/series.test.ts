import { describe, expect, it } from 'vitest'
import type { Athlete, Workout } from '../src/lib/types'
import { buildAnalysis } from '../src/lib/series'
import { addDays } from '../src/lib/date'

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

function run(date: string, opts: Partial<Workout> = {}): Workout {
  return {
    id: `w-${date}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    startAt: `${date}T07:00:00.000Z`,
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
    importedAt: `${date}T08:00:00.000Z`,
    ...opts,
  }
}

function series(n: number, start = '2026-09-01'): Workout[] {
  return Array.from({ length: n }, (_, i) => run(addDays(start, i)))
}

describe('buildAnalysis 汇总', () => {
  it('空数据给出 insufficient 而不是崩溃', () => {
    const a = buildAnalysis([], ATHLETE, 'banister', '2026-11-18')
    expect(a.hasData).toBe(false)
    expect(a.decision.verdict).toBe('insufficient')
    expect(a.days).toHaveLength(0)
    expect(a.weeks).toHaveLength(0)
  })

  it('每天相同负荷 → ACWR 接近 1', () => {
    const a = buildAnalysis(series(35), ATHLETE, 'banister', '2026-10-05')
    const last = a.days[a.days.length - 1]!
    expect(last.acwrEwma).not.toBeNull()
    expect(last.acwrEwma!).toBeCloseTo(1, 1)
    expect(last.load).toBeCloseTo(108, 0)
  })

  it('只有一条旧记录时不把日历跨度当基线，也不推断加量', () => {
    const a = buildAnalysis([run('2026-11-12')], ATHLETE, 'banister', '2026-12-08')
    expect(a.coverage.historyDays).toBe(27)
    expect(a.coverage.observedDays).toBe(1)
    expect(a.coverage.recent7Load).toBe(0)
    expect(a.decision.verdict).toBe('insufficient')
    expect(a.decision.verb).toBe('本周无训练')
    expect(a.decision.acwr).toBeNull()
  })

  it('休息日负荷为 0 且计入 7 天窗口', () => {
    const workouts = series(10).filter((w) => w.date !== '2026-09-05')
    const a = buildAnalysis(workouts, ATHLETE, 'banister', '2026-09-10')
    const rest = a.dayByDate['2026-09-05']!
    expect(rest.load).toBe(0)
    expect(rest.count).toBe(0)
    expect(a.days).toHaveLength(10)
  })

  it('周汇总按周一起算，跨年不出错', () => {
    const workouts = [run('2025-12-31'), run('2026-01-02')]
    const a = buildAnalysis(workouts, ATHLETE, 'banister', '2026-01-02')
    const week = a.weeks.find((w) => w.start === '2025-12-29')!
    expect(week).toBeDefined()
    expect(week.count).toBe(2)
    expect(week.end).toBe('2026-01-04')
  })

  it('未来日期被裁剪到 asOf 之外不会出现', () => {
    const a = buildAnalysis([run('2026-11-10'), run('2026-11-25')], ATHLETE, 'banister', '2026-11-18')
    expect(a.days[a.days.length - 1]!.date).toBe('2026-11-25')
    expect(a.asOf).toBe('2026-11-25')
  })

  it('无心率记录走配速估算，并计入估算占比', () => {
    const workouts = [run('2026-09-01'), run('2026-09-02', { hasHr: false, avgHr: null, maxHr: null })]
    const a = buildAnalysis(workouts, ATHLETE, 'banister', '2026-09-03')
    const est = a.analyses.find((x) => x.workout.date === '2026-09-02')!
    expect(est.loadBasis).toBe('pace')
    expect(est.load).toBeGreaterThan(0)
    expect(a.coverage.estimatedShare).toBeGreaterThan(0)
    expect(a.coverage.estimatedShare).toBeLessThan(1)
    expect(a.coverage.paceShare).toBeGreaterThan(0)
    expect(a.coverage.rpeShare).toBe(0)
  })

  it('RPE 记录单独计入 rpeShare，不污染 paceShare', () => {
    const workouts = [
      run('2026-09-01'),
      run('2026-09-02', { hasHr: false, avgHr: null, maxHr: null, rpe: 6, loadBasis: 'rpe' }),
    ]
    const a = buildAnalysis(workouts, ATHLETE, 'banister', '2026-09-03')
    const rpe = a.analyses.find((x) => x.workout.date === '2026-09-02')!
    expect(rpe.loadBasis).toBe('rpe')
    expect(a.coverage.rpeShare).toBeGreaterThan(0)
    expect(a.coverage.paceShare).toBe(0)
    expect(a.coverage.estimatedShare).toBeCloseTo(a.coverage.rpeShare, 6)
  })

  it('没有可用负荷的记录不会拉低 ACWR 分母以外的统计', () => {
    const workouts = [
      ...series(30),
      run('2026-10-02', {
        hasHr: false,
        avgHr: null,
        maxHr: null,
        distanceKm: null,
        durationMin: 30,
        type: 'other',
      }),
    ]
    const a = buildAnalysis(workouts, ATHLETE, 'banister', '2026-10-02')
    const none = a.analyses.find((x) => x.workout.durationMin === 30 && x.workout.distanceKm === null)!
    expect(none.load).toBeNull()
    expect(none.loadBasis).toBe('none')
    expect(a.totals.count).toBe(31)
  })

  it('三模型周负荷都产出且量纲不同', () => {
    const a = buildAnalysis(series(28), ATHLETE, 'banister', '2026-09-28')
    const b = a.modelWeeks.banister.at(-1)!
    const e = a.modelWeeks.edwards.at(-1)!
    const l = a.modelWeeks.lucia.at(-1)!
    expect(b).toBeGreaterThan(0)
    expect(e).toBeGreaterThan(0)
    expect(l).toBeGreaterThan(0)
    expect(Math.abs(b - e)).toBeGreaterThan(1)
  })

  it('本周统计与上周同期口径一致', () => {
    const a = buildAnalysis(series(3, '2026-11-16'), ATHLETE, 'banister', '2026-11-18')
    expect(a.current.start).toBe('2026-11-16')
    expect(a.current.count).toBe(3)
    expect(a.current.loadDeltaPct).toBeNull()
  })

  it('切换模型会改变负荷百分比但保留区间时间', () => {
    const workouts = series(10)
    const b = buildAnalysis(workouts, ATHLETE, 'banister', '2026-09-10')
    const e = buildAnalysis(workouts, ATHLETE, 'edwards', '2026-09-10')
    const bw = b.analyses[0]!
    const ew = e.analyses[0]!
    expect(bw.zones).toEqual(ew.zones)
    expect(bw.load).not.toBe(ew.load)
  })
})
