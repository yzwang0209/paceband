import { describe, expect, it } from 'vitest'
import type { Workout } from '../src/lib/types'
import { decide } from '../src/lib/decide'
import { decoupling } from '../src/lib/decoupling'
import { buildSplits, halfComparison } from '../src/lib/splits'
import { predict } from '../src/lib/predict'
import { parseDurationMin, parseDistanceKm, parseDateCell, parseCsv } from '../src/lib/parse/csv'
import { mapType } from '../src/lib/parse/normalize'
import { fmtPaceInput, parsePaceInput } from '../src/lib/format'

function base(acwr: number | null, patch: Partial<Parameters<typeof decide>[0]> = {}) {
  return decide({
    acwr,
    historyDays: 40,
    observedDays: 40,
    recent7Load: 100,
    monotony: 1.6,
    decouplingPct: 4.2,
    decouplingIsLong: true,
    triple: { low: 60, mid: 30, high: 10 },
    qualityCount: 1,
    estimatedShare: 0,
    hasData: true,
    hasHrData: true,
    ...patch,
  })
}

describe('决策规则表', () => {
  it('ACWR > 1.5 减量', () => {
    const d = base(1.62)
    expect(d.verdict).toBe('reduce')
    expect(d.verb).toBe('减量')
    expect(d.action).toContain('20%')
  })

  it('1.3–1.5 维持且明确不加量', () => {
    const d = base(1.42)
    expect(d.verdict).toBe('hold')
    expect(d.action).toContain('不加量')
  })

  it('< 0.8 可加量，只加 Z2', () => {
    const d = base(0.62)
    expect(d.verdict).toBe('increase')
    expect(d.action).toContain('Z2')
  })

  it('合理区间但中强度过多时给结构调整', () => {
    const d = base(1.05, { triple: { low: 35, mid: 55, high: 10 }, qualityCount: 0 })
    expect(d.verdict).toBe('hold')
    expect(d.reason).toContain('灰色地带')
  })

  it('合理区间且无质量课时只调结构，不加总量', () => {
    const d = base(1.1, { triple: { low: 75, mid: 20, high: 5 }, qualityCount: 0 })
    expect(d.verdict).toBe('hold')
    expect(d.verb).toBe('结构调整')
    expect(d.action).toContain('总量不变')
  })

  it('单调性 > 2 时插入休息日', () => {
    const d = base(1.1, { monotony: 2.6 })
    expect(d.action).toContain('休息')
  })

  it('长距离解耦 > 5% 时降低长距离配速', () => {
    const d = base(1.1, { decouplingPct: 7.4, decouplingIsLong: true })
    expect(d.action).toContain('长距离')
  })

  it('非长距离解耦不冒充长距离', () => {
    const d = base(1.1, { decouplingPct: 7.4, decouplingIsLong: false })
    expect(d.evidence.some((e) => e.text.includes('非长距离'))).toBe(true)
    expect(d.action).not.toContain('长距离配速')
  })

  it('近 7 天没有训练时不推断加量', () => {
    const d = base(0, { historyDays: 27, observedDays: 1, recent7Load: 0 })
    expect(d.verdict).toBe('insufficient')
    expect(d.verb).toBe('本周无训练')
    expect(d.acwr).toBeNull()
  })

  it('日历跨度够但有记录天数不足时不给结论', () => {
    const d = base(1, { historyDays: 27, observedDays: 2, recent7Load: 60 })
    expect(d.verdict).toBe('insufficient')
    expect(d.verb).toBe('记录天数不足')
  })

  it('基线不足不给数值结论', () => {
    const d = base(null, { historyDays: 12 })
    expect(d.verdict).toBe('insufficient')
    expect(d.acwr).toBeNull()
    expect(d.reason).toContain('21')
  })

  it('基线不足时不再误写「没有可用的配速」', () => {
    const d = base(null, { historyDays: 1, hasHrData: false, estimatedShare: 1, paceShare: 1 })
    expect(d.reason).toContain('至少需要 21 天')
    expect(d.reason).not.toContain('没有可用的配速')
    expect(d.evidence[1]!.text).toContain('配速估算')
  })

  it('只有 RPE 估算时，依据改成补心率', () => {
    const d = base(null, { historyDays: 1, hasHrData: false, estimatedShare: 1, paceShare: 0 })
    expect(d.evidence[1]!.text).toContain('RPE 估算')
    expect(d.evidence[1]!.text).toContain('补心率')
  })

  it('估算负荷占比超过一半时不给加量/减量', () => {
    const d = base(1.62, { estimatedShare: 0.62 })
    expect(d.verdict).toBe('insufficient')
    expect(d.verb).toBe('数据不足')
    expect(d.reason).toContain('62%')
    expect(d.caveat).toContain('估算')
  })

  it('RPE 占比高但配速估算低时仍给结论（只加 caveat）', () => {
    const d = base(1.62, { estimatedShare: 0.9, paceShare: 0.1 })
    expect(d.verdict).toBe('reduce')
    expect(d.caveat).toContain('配速/RPE')
  })

  it('没有数据时引导导入', () => {
    const d = decide({
      acwr: null,
      historyDays: 0,
      observedDays: 0,
      recent7Load: 0,
      monotony: null,
      decouplingPct: null,
      decouplingIsLong: false,
      triple: null,
      qualityCount: 0,
      estimatedShare: 0,
      hasData: false,
      hasHrData: false,
    })
    expect(d.verdict).toBe('insufficient')
    expect(d.verb).toContain('数据')
  })
})

function seWorkout(patch: Partial<Workout> = {}): Workout {
  const samples = []
  for (let i = 0; i <= 120; i++) {
    const t = i * 30
    const firstHalf = t < 1800
    samples.push({
      t,
      hr: firstHalf ? 150 + (t / 1800) * 4 : 157 + ((t - 1800) / 1800) * 4,
      speed: firstHalf ? 3.2 : 3.2 * 0.94,
      cadence: 176,
      altitude: null,
    })
  }
  return {
    id: 'w',
    date: '2026-11-10',
    startAt: null,
    type: 'long',
    durationMin: 60,
    distanceKm: 11.4,
    avgHr: 154,
    maxHr: 165,
    samples,
    source: 'fit',
    hasHr: true,
    loadBasis: 'hr',
    rpe: null,
    elevationGainM: null,
    title: null,
    note: null,
    importedAt: '2026-11-10T09:00:00Z',
    ...patch,
  }
}

describe('有氧解耦', () => {
  it('后半程降速 + 心率上升 → 正解耦', () => {
    const r = decoupling(seWorkout())
    expect(r).not.toBeNull()
    expect(r!.decouplingPct).toBeGreaterThan(5)
    expect(r!.speedChangePct).toBeLessThan(0)
    expect(r!.hrDriftPct).toBeGreaterThan(0)
    expect(r!.gradeAdjusted).toBe(false)
  })

  it('爬坡导致降速但 GAP 稳定时，不再误判为解耦', () => {
    const samples = []
    let alt = 100
    for (let i = 0; i <= 120; i++) {
      const t = i * 30
      const second = t >= 1800
      if (second && i > 0) alt += 1.54
      samples.push({
        t,
        hr: 150,
        speed: second ? 2.7 : 3,
        cadence: 176,
        altitude: alt,
      })
    }
    const r = decoupling(seWorkout({ samples, distanceKm: 10.26, durationMin: 60 }))
    expect(r).not.toBeNull()
    expect(r!.gradeAdjusted).toBe(true)
    expect(Math.abs(r!.decouplingPct)).toBeLessThan(2)
  })

  it('不足 40 分钟不计算', () => {
    const w = { ...seWorkout(), durationMin: 30 }
    expect(decoupling(w)).toBeNull()
  })

  it('间歇课不参与（避免结构干扰）', () => {
    expect(decoupling({ ...seWorkout(), type: 'interval' })).toBeNull()
  })
})

describe('分段', () => {
  it('恒定 3 m/s 跑 30 分钟得到 5.4 km、每公里 333 秒', () => {
    const samples = []
    for (let i = 0; i <= 1800; i += 10)
      samples.push({ t: i, hr: 150, speed: 3, cadence: 176, altitude: null })
    const w = seWorkout({ samples, distanceKm: 5.4, durationMin: 30 })
    const res = buildSplits(w)!
    expect(res.method).toBe('samples')
    expect(res.splits.length).toBe(6)
    expect(res.splits[0]!.pace).toBeGreaterThan(325)
    expect(res.splits[0]!.pace).toBeLessThan(342)
    expect(res.calibrationPct!).toBeCloseTo(0, 3)
  })

  it('无采样时按平均配速均分并明确标注', () => {
    const w = seWorkout({ samples: null, distanceKm: 10, durationMin: 50 })
    const res = buildSplits(w)!
    expect(res.method).toBe('average')
    expect(res.splits.every((s) => Math.abs(s.pace - 300) < 1)).toBe(true)
  })

  it('没有海拔时不产生 GAP 列', () => {
    const w = seWorkout({ samples: null, distanceKm: 10, durationMin: 50, elevationGainM: null })
    const res = buildSplits(w)!
    expect(res.splits.every((s) => s.gapPace === null)).toBe(true)
  })

  it('有总爬升时按平均坡度给出 GAP 配速', () => {
    const w = seWorkout({ samples: null, distanceKm: 10, durationMin: 50, elevationGainM: 50 })
    const res = buildSplits(w)!
    expect(res.splits[0]!.gapPace).not.toBeNull()
    expect(res.splits[0]!.gapPace!).toBeLessThan(res.splits[0]!.pace)
  })

  it('前后半程对比按里程加权', () => {
    const splits = [
      { index: 1, km: 1, durationSec: 300, pace: 300, gapPace: null, avgHr: 150, avgCadence: 176 },
      { index: 2, km: 1, durationSec: 300, pace: 300, gapPace: null, avgHr: 152, avgCadence: 176 },
      { index: 3, km: 1, durationSec: 330, pace: 330, gapPace: null, avgHr: 158, avgCadence: 174 },
      { index: 4, km: 1, durationSec: 330, pace: 330, gapPace: null, avgHr: 160, avgCadence: 174 },
    ]
    const h = halfComparison(splits)!
    expect(h.first).toBeCloseTo(300, 5)
    expect(h.second).toBeCloseTo(330, 5)
    expect(h.deltaPct).toBeCloseTo(10, 5)
  })
})

describe('Riegel 预测', () => {
  it('10 km 50 分钟推算半马约 1:50', () => {
    const w = seWorkout({ distanceKm: 10, durationMin: 50, date: '2026-11-01' })
    const p = predict([w])!
    expect(p.equivalent5kSec).toBeCloseTo(50 * 60 * Math.pow(5 / 10, 1.06), 0)
    expect(p.halfSec / 60).toBeGreaterThan(108)
    expect(p.halfSec / 60).toBeLessThan(114)
    expect(p.fullSec).toBeGreaterThan(p.halfSec)
    expect(p.halfConservativeSec).toBeGreaterThan(p.halfSec)
  })

  it('没有 5–10 km 的基准时返回 null', () => {
    expect(predict([{ ...seWorkout(), distanceKm: 30 }])).toBeNull()
  })
})

describe('CSV 字段解析', () => {
  it('时长格式', () => {
    expect(parseDurationMin('1:02:33')).toBeCloseTo(62.55, 2)
    expect(parseDurationMin('42:10')).toBeCloseTo(42 + 10 / 60, 4)
    expect(parseDurationMin('3725')).toBeCloseTo(62.08, 2)
    expect(parseDurationMin('45', '时长')).toBe(45)
    expect(parseDurationMin('62 min')).toBe(62)
  })

  it('距离单位', () => {
    expect(parseDistanceKm('10.24')).toBe(10.24)
    expect(parseDistanceKm('10240')).toBe(10.24)
    expect(parseDistanceKm('10.2 km')).toBe(10.2)
    expect(parseDistanceKm('6.2 mi')).toBeCloseTo(9.98, 1)
  })

  it('日期格式', () => {
    expect(parseDateCell('2026-11-17')!.day).toBe('2026-11-17')
    expect(parseDateCell('2026/11/17 07:12:33')!.day).toBe('2026-11-17')
    expect(parseDateCell('11/17/2026')!.day).toBe('2026-11-17')
    expect(parseDateCell('17/11/2026')!.day).toBe('2026-11-17')
    expect(parseDateCell('Nov 17, 2026, 7:12:33 AM')!.day).toBe('2026-11-17')
  })

  it('类型映射', () => {
    expect(mapType('Long Run')).toBe('long')
    expect(mapType('Workout')).toBe('easy')
    expect(mapType('节奏跑')).toBe('tempo')
    expect(mapType('Interval')).toBe('interval')
    expect(mapType('')).toBe('easy')
  })

  it('Strava 风格表头可整表解析', () => {
    const csv = [
      'Activity Date,Activity Type,Elapsed Time,Distance,Average Heart Rate,Max Heart Rate',
      '"Nov 17, 2026, 7:12:33 AM",Run,42:10,8.42,152,171',
      '"Nov 15, 2026, 8:02:00 AM",Long Run,1:12:30,14.10,148,165',
    ].join('\n')
    const res = parseCsv(csv)
    expect(res.errors).toHaveLength(0)
    expect(res.drafts).toHaveLength(2)
    expect(res.drafts[0]!.date).toBe('2026-11-17')
    expect(res.drafts[0]!.durationMin).toBeCloseTo(42 + 10 / 60, 3)
    expect(res.drafts[0]!.avgHr).toBe(152)
    expect(res.drafts[1]!.type).toBe('long')
  })

  it('坏行逐行报错而不是静默丢弃', () => {
    const csv = ['Date,Duration,Distance', 'not-a-date,42:10,8', '2026-11-17,oops,8'].join('\n')
    const res = parseCsv(csv)
    expect(res.drafts).toHaveLength(0)
    expect(res.errors.length).toBe(2)
    expect(res.errors[0]).toContain('第 2 行')
  })

  it('RPE、爬升与「训练时长」表头可解析', () => {
    const csv = ['日期,训练时长,距离,平均心率,RPE,爬升', '2026-11-17,42:10,8.42,152,6,50'].join('\n')
    const res = parseCsv(csv)
    expect(res.errors).toHaveLength(0)
    expect(res.drafts[0]!.durationMin).toBeCloseTo(42 + 10 / 60, 3)
    expect(res.drafts[0]!.rpe).toBe(6)
    expect(res.drafts[0]!.elevationGainM).toBe(50)
  })

  it('爬升支持米与英尺', () => {
    const csv = ['Date,Duration,Distance,Elevation Gain', '2026-11-17,42:10,8.42,"164 ft"'].join('\n')
    const res = parseCsv(csv)
    expect(res.drafts[0]!.elevationGainM).toBe(50)
  })
})

describe('阈值配速输入', () => {
  it('接受 5:00、5\'00" 与 300', () => {
    expect(parsePaceInput('5:00')).toBe(300)
    expect(parsePaceInput('5\'00"')).toBe(300)
    expect(parsePaceInput('300')).toBe(300)
  })

  it('输出 5:00 而不是 5\'00"', () => {
    expect(fmtPaceInput(300)).toBe('5:00')
    expect(fmtPaceInput(null)).toBe('')
  })

  it('拒绝无效值', () => {
    expect(parsePaceInput('')).toBeNull()
    expect(parsePaceInput('abc')).toBeNull()
    expect(parsePaceInput('5:99')).toBeNull()
  })
})
