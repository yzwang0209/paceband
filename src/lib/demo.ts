/**
 * 示例数据：12 周、每周 4 次训练，按真实训练结构生成（含心率曲线、后半程漂移）。
 *
 * ⚠️ 这是**合成示例**，不是作者自采数据，界面与 README 都明确标注「示例数据，仅用于演示」。
 * 它的作用是让没有手表数据的人也能看到完整分析链路；真实提交时请用自采文件替换。
 */
import type { Athlete, Workout, WorkoutSample, WorkoutSource, WorkoutType } from './types'
import { addDays, startOfWeek, todayKey } from './date'
import { mulberry32 } from './math'

export const DEMO_NOTE = '示例数据 · 仅用于演示'

interface Segment {
  min: number
  pct: number
  /** 秒/公里 */
  pace: number
}

interface SessionPlan {
  offset: number
  type: WorkoutType
  minutes: number
  source: WorkoutSource
  noHr?: boolean
}

const WEEKS: { easy1: number; quality: number; easy2: number; long: number }[] = [
  { easy1: 40, quality: 32, easy2: 34, long: 70 },
  { easy1: 42, quality: 34, easy2: 36, long: 75 },
  { easy1: 44, quality: 36, easy2: 38, long: 80 },
  { easy1: 34, quality: 27, easy2: 30, long: 58 },
  { easy1: 46, quality: 38, easy2: 40, long: 82 },
  { easy1: 48, quality: 40, easy2: 42, long: 86 },
  { easy1: 50, quality: 42, easy2: 44, long: 90 },
  { easy1: 36, quality: 29, easy2: 32, long: 62 },
  { easy1: 52, quality: 44, easy2: 46, long: 94 },
  { easy1: 54, quality: 46, easy2: 48, long: 98 },
  { easy1: 34, quality: 26, easy2: 28, long: 56 },
  { easy1: 58, quality: 50, easy2: 50, long: 116 },
]

function segmentsFor(type: WorkoutType, minutes: number, weekIndex: number): Segment[] {
  const progression = Math.min(1.06, 0.96 + weekIndex * 0.008)
  if (type === 'long') {
    return [{ min: minutes, pct: 0.665, pace: 358 / progression }]
  }
  if (type === 'tempo') {
    const warm = Math.round(minutes * 0.26)
    const cool = Math.round(minutes * 0.18)
    return [
      { min: warm, pct: 0.67, pace: 372 },
      { min: minutes - warm - cool, pct: 0.875, pace: 288 / progression },
      { min: cool, pct: 0.65, pace: 385 },
    ]
  }
  if (type === 'interval') {
    const warm = Math.round(minutes * 0.3)
    const cool = Math.round(minutes * 0.14)
    const segs: Segment[] = [{ min: warm, pct: 0.67, pace: 375 }]
    let rest = minutes - warm - cool
    let work = true
    while (rest > 4) {
      const len = Math.min(rest, work ? 3 : 2)
      segs.push({ min: len, pct: work ? 0.94 : 0.6, pace: work ? 252 / progression : 430 })
      rest -= len
      work = !work
    }
    segs.push({ min: cool, pct: 0.64, pace: 390 })
    return segs
  }
  return [{ min: minutes, pct: 0.625, pace: 346 / progression }]
}

interface SampleOptions {
  athlete: Athlete
  type: WorkoutType
  segments: Segment[]
  seed: number
}

function buildSamples({ athlete, type, segments, seed }: SampleOptions): {
  samples: WorkoutSample[]
  distanceKm: number
} {
  const rand = mulberry32(seed)
  const hrr = athlete.hrMax - athlete.hrRest
  const totalMin = segments.reduce((s, x) => s + x.min, 0)
  const step = 30
  const samples: WorkoutSample[] = []
  let distanceKm = 0
  let segIndex = 0
  let segStart = 0

  for (let t = 0; t <= totalMin * 60; t += step) {
    while (segIndex < segments.length - 1 && t >= (segStart + segments[segIndex]!.min) * 60) {
      segStart += segments[segIndex]!.min
      segIndex++
    }
    const seg = segments[segIndex]!
    const inSeg = (t - segStart * 60) / (seg.min * 60)
    let pct = seg.pct
    let pace = seg.pace

    // 起步 6 分钟渐入
    if (t < 360) {
      const from = Math.max(0.5, seg.pct - 0.14)
      pct = from + (seg.pct - from) * (t / 360)
      pace = seg.pace + 30 * (1 - t / 360)
    }

    if (type === 'long' && inSeg > 0.5) {
      const drift = (inSeg - 0.5) * 2
      pct += 0.06 * drift
      pace += 19 * drift
    }
    if (type === 'easy' && inSeg > 0.55) {
      const drift = (inSeg - 0.55) * 2
      pct += 0.025 * drift
      pace += 6 * drift
    }
    if (type === 'tempo' && segIndex === 1 && inSeg > 0.6) {
      pct += 0.02 * (inSeg - 0.6)
      pace += 5 * (inSeg - 0.6)
    }

    pct += (rand() - 0.5) * 0.02
    pace += (rand() - 0.5) * 6
    const hr = Math.round(athlete.hrRest + pct * hrr)
    const speed = 1000 / pace
    distanceKm += (speed * step) / 1000
    samples.push({
      t,
      hr: t === 0 ? Math.round(athlete.hrRest + Math.max(0.5, pct) * hrr) : hr,
      speed: Math.round(speed * 1000) / 1000,
      cadence: Math.round(168 + rand() * 10 + (pace < 320 ? 4 : 0)),
      altitude: null,
    })
  }

  return { samples, distanceKm: Math.round(distanceKm * 100) / 100 }
}

export function createDemoWorkouts(asOf: string = todayKey(), athlete: Athlete): Workout[] {
  const out: Workout[] = []
  const weekStartThis = startOfWeek(asOf)
  const totalWeeks = WEEKS.length

  // 12 个完整周结束于上周日，再补上本周已发生的训练：任何一天打开都有完整的上周数据
  for (let w = 0; w < totalWeeks; w++) {
    const plan = WEEKS[w]!
    const monday = addDays(weekStartThis, -7 * (totalWeeks - w))
    const sessions: SessionPlan[] = [
      { offset: 1, type: 'easy', minutes: plan.easy1, source: 'fit' },
      { offset: 3, type: w % 2 === 0 ? 'tempo' : 'interval', minutes: plan.quality, source: 'fit' },
      {
        offset: 5,
        type: 'easy',
        minutes: plan.easy2,
        source: w === 2 || w === 7 ? 'csv' : w === 8 ? 'gpx' : 'manual',
      },
      { offset: 6, type: 'long', minutes: plan.long, source: 'fit' },
    ]

    sessions.forEach((s, idx) => {
      const date = addDays(monday, s.offset)
      if (date > asOf) return
      const segments = segmentsFor(s.type, s.minutes, w)
      const noHr = s.source === 'csv'
      const { samples, distanceKm } = buildSamples({
        athlete,
        type: s.type,
        segments,
        seed: 1000 + w * 10 + idx,
      })
      const hrValues = noHr ? [] : samples.filter((x) => x.hr !== null).map((x) => x.hr as number)
      const avgHr =
        hrValues.length > 0 ? Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length) : null
      const maxHr = hrValues.length > 0 ? Math.max(...hrValues) + 2 : null

      out.push({
        id: `demo-w${w}-${idx}`,
        date,
        startAt: new Date(`${date}T07:0${idx}:00`).toISOString(),
        type: s.type,
        durationMin: s.minutes,
        distanceKm,
        avgHr: noHr ? null : avgHr,
        maxHr: noHr ? null : maxHr,
        samples: noHr ? null : samples,
        source: s.source,
        hasHr: !noHr,
        loadBasis: noHr ? 'pace' : 'hr',
        rpe: null,
        elevationGainM: null,
        title: null,
        note: noHr ? `${DEMO_NOTE}；无心率，负荷为配速估算` : DEMO_NOTE,
        importedAt: new Date(`${date}T08:00:00`).toISOString(),
      })
    })
  }

  // 本周（周一至今天）只补入已发生的周二轻松跑，模拟真实使用中的「本周进行中」
  const currentPlan = WEEKS[WEEKS.length - 1]!
  const tuesday = addDays(weekStartThis, 1)
  if (tuesday <= asOf) {
    const segments = segmentsFor('easy', Math.round(currentPlan.easy1 * 0.85), WEEKS.length)
    const { samples, distanceKm } = buildSamples({ athlete, type: 'easy', segments, seed: 9000 })
    const hrValues = samples.filter((x) => x.hr !== null).map((x) => x.hr as number)
    out.push({
      id: 'demo-current-0',
      date: tuesday,
      startAt: new Date(`${tuesday}T07:10:00`).toISOString(),
      type: 'easy',
      durationMin: segments.reduce((a, s) => a + s.min, 0),
      distanceKm,
      avgHr: Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length),
      maxHr: Math.max(...hrValues) + 2,
      samples,
      source: 'fit',
      hasHr: true,
      loadBasis: 'hr',
      rpe: null,
      elevationGainM: null,
      title: null,
      note: DEMO_NOTE,
      importedAt: new Date(`${tuesday}T08:00:00`).toISOString(),
    })
  }

  return out
}

export const DEMO_ATHLETE: Athlete = {
  age: 32,
  sex: 'M',
  weightKg: 68,
  hrMax: 190,
  hrMaxSource: 'manual',
  hrRest: 52,
  model: 'banister',
  thresholdPaceSecPerKm: 300,
}

export function sampleWorkoutCount(): number {
  return WEEKS.length * 4
}
