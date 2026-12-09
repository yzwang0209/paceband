/**
 * 校验规则（导入、手工录入、设置共用同一套）
 *
 * 分级：error = 阻止入库；warn = 允许入库但界面标注。
 * 所有范围都写在这里，别在组件里再写一遍 —— 否则前后端判断会打架。
 */
import type { Athlete, Workout } from './types'
import { isDayKey, todayKey, daysBetween } from './date'

export interface Issue {
  field: string
  level: 'error' | 'warn'
  message: string
}

export const LIMITS = {
  durationMin: [1, 1440] as const,
  distanceKm: [0, 400] as const,
  hr: [30, 240] as const,
  hrMax: [100, 230] as const,
  hrRest: [30, 100] as const,
  age: [10, 100] as const,
  weightKg: [30, 200] as const,
  speed: [0, 12.5] as const,
  rpe: [1, 10] as const,
  elevationGainM: [0, 10000] as const,
  altitude: [-500, 9000] as const,
  thresholdPaceSecPerKm: [150, 900] as const,
}

export function validateAthlete(a: Athlete): Issue[] {
  const issues: Issue[] = []
  const [ageLo, ageHi] = LIMITS.age
  if (!Number.isFinite(a.age) || a.age < ageLo || a.age > ageHi) {
    issues.push({ field: 'age', level: 'error', message: `年龄需在 ${ageLo}–${ageHi} 岁之间` })
  }
  const [maxLo, maxHi] = LIMITS.hrMax
  if (!Number.isFinite(a.hrMax) || a.hrMax < maxLo || a.hrMax > maxHi) {
    issues.push({ field: 'hrMax', level: 'error', message: `最大心率需在 ${maxLo}–${maxHi} bpm 之间` })
  }
  const [restLo, restHi] = LIMITS.hrRest
  if (!Number.isFinite(a.hrRest) || a.hrRest < restLo || a.hrRest > restHi) {
    issues.push({ field: 'hrRest', level: 'error', message: `静息心率需在 ${restLo}–${restHi} bpm 之间` })
  }
  if (a.hrMax - a.hrRest < 40) {
    issues.push({
      field: 'hrRest',
      level: 'error',
      message: '最大心率与静息心率之差需 ≥ 40 bpm，否则区间无意义',
    })
  }
  if (a.weightKg !== null) {
    const [wLo, wHi] = LIMITS.weightKg
    if (!Number.isFinite(a.weightKg) || a.weightKg < wLo || a.weightKg > wHi) {
      issues.push({ field: 'weightKg', level: 'warn', message: `体重通常在 ${wLo}–${wHi} kg，请确认` })
    }
  }
  if (typeof a.thresholdPaceSecPerKm === 'number' && Number.isFinite(a.thresholdPaceSecPerKm)) {
    const [pLo, pHi] = LIMITS.thresholdPaceSecPerKm
    if (a.thresholdPaceSecPerKm < pLo || a.thresholdPaceSecPerKm > pHi) {
      issues.push({
        field: 'thresholdPaceSecPerKm',
        level: 'error',
        message: '阈值配速需在 2:30–15:00 /km 之间',
      })
    }
  }
  return issues
}

export function validateWorkout(w: Workout, athlete?: Athlete): Issue[] {
  const issues: Issue[] = []
  const today = todayKey()

  if (!isDayKey(w.date)) {
    issues.push({ field: 'date', level: 'error', message: '日期格式应为 YYYY-MM-DD' })
  } else {
    const diff = daysBetween(w.date, today)
    if (diff < 0) issues.push({ field: 'date', level: 'error', message: '日期不能晚于今天' })
    if (diff > 365 * 10) issues.push({ field: 'date', level: 'warn', message: '这是 10 年前的记录，请确认' })
  }

  const [dLo, dHi] = LIMITS.durationMin
  if (!Number.isFinite(w.durationMin) || w.durationMin < dLo || w.durationMin > dHi) {
    issues.push({ field: 'durationMin', level: 'error', message: `时长需在 ${dLo}–${dHi} 分钟之间` })
  } else if (w.durationMin > 600) {
    issues.push({ field: 'durationMin', level: 'warn', message: '单次超过 10 小时，请确认是否误导入' })
  }

  if (w.distanceKm !== null) {
    const [kLo, kHi] = LIMITS.distanceKm
    if (!Number.isFinite(w.distanceKm) || w.distanceKm < kLo || w.distanceKm > kHi) {
      issues.push({ field: 'distanceKm', level: 'error', message: `距离需在 ${kLo}–${kHi} km 之间` })
    }
  }

  const [hrLo, hrHi] = LIMITS.hr
  if (w.avgHr !== null) {
    if (!Number.isFinite(w.avgHr) || w.avgHr < hrLo || w.avgHr > hrHi) {
      issues.push({ field: 'avgHr', level: 'error', message: `平均心率需在 ${hrLo}–${hrHi} bpm 之间` })
    }
    if (athlete && w.avgHr > athlete.hrMax + 2) {
      issues.push({
        field: 'avgHr',
        level: 'warn',
        message: `平均心率高于设定的最大心率 ${athlete.hrMax}，请检查心率带或最大心率设置`,
      })
    }
  }

  if (w.maxHr !== null) {
    if (!Number.isFinite(w.maxHr) || w.maxHr < hrLo || w.maxHr > 250) {
      issues.push({ field: 'maxHr', level: 'error', message: '最大心率数值超出合理范围' })
    }
    if (w.avgHr !== null && w.maxHr < w.avgHr) {
      issues.push({ field: 'maxHr', level: 'warn', message: '最大心率小于平均心率，数据可能颠倒' })
    }
  }

  if (w.hasHr !== (w.avgHr !== null)) {
    issues.push({ field: 'hasHr', level: 'error', message: '内部一致性错误：hasHr 与平均心率不一致' })
  }

  if (w.rpe !== null) {
    const [rLo, rHi] = LIMITS.rpe
    if (!Number.isInteger(w.rpe) || w.rpe < rLo || w.rpe > rHi) {
      issues.push({ field: 'rpe', level: 'error', message: `RPE 需为 ${rLo}–${rHi} 的整数` })
    }
  }

  if (w.elevationGainM !== null) {
    const [eLo, eHi] = LIMITS.elevationGainM
    if (!Number.isFinite(w.elevationGainM) || w.elevationGainM < eLo || w.elevationGainM > eHi) {
      issues.push({ field: 'elevationGainM', level: 'error', message: `爬升需在 ${eLo}–${eHi} 米之间` })
    } else if (w.distanceKm !== null && w.distanceKm > 0.5) {
      const grade = w.elevationGainM / (w.distanceKm * 1000)
      if (grade > 0.3) {
        issues.push({
          field: 'elevationGainM',
          level: 'warn',
          message: '爬升与距离的比例偏高（平均坡度 >30%），请确认单位是米',
        })
      }
    }
  }

  if (w.loadBasis === 'rpe' && w.rpe === null) {
    issues.push({ field: 'rpe', level: 'error', message: '内部一致性错误：负荷依据为 RPE，但没有 RPE 值' })
  }

  if (w.loadBasis === 'none' && w.distanceKm === null) {
    issues.push({
      field: 'distanceKm',
      level: 'warn',
      message: '没有心率也没有距离，这条记录只会计入次数与时长，不参与负荷',
    })
  }

  if (w.samples) {
    if (w.samples.length > 0) {
      let prev = -Infinity
      let badT = 0
      let badHr = 0
      let badSpeed = 0
      let badAlt = 0
      for (const s of w.samples) {
        if (!Number.isFinite(s.t) || s.t < 0 || s.t < prev) badT++
        prev = s.t
        if (s.hr !== null && (!Number.isFinite(s.hr) || s.hr < 20 || s.hr > 250)) badHr++
        if (s.speed !== null && (!Number.isFinite(s.speed) || s.speed < 0 || s.speed > LIMITS.speed[1]))
          badSpeed++
        if (
          s.altitude !== null &&
          (!Number.isFinite(s.altitude) || s.altitude < LIMITS.altitude[0] || s.altitude > LIMITS.altitude[1])
        ) {
          badAlt++
        }
      }
      if (badT > 0)
        issues.push({ field: 'samples', level: 'error', message: `采样时间戳有 ${badT} 处乱序或负数` })
      if (badHr > 0)
        issues.push({
          field: 'samples',
          level: 'warn',
          message: `${badHr} 个心率采样点超出 20–250 bpm，已忽略`,
        })
      if (badSpeed > 0)
        issues.push({
          field: 'samples',
          level: 'warn',
          message: `${badSpeed} 个速度采样点异常（>45 km/h），已忽略`,
        })
      if (badAlt > 0)
        issues.push({
          field: 'samples',
          level: 'warn',
          message: `${badAlt} 个海拔采样点超出 -500–9000 m，已忽略`,
        })
      const span = w.samples[w.samples.length - 1]!.t / 60
      if (span > w.durationMin + 5) {
        issues.push({ field: 'samples', level: 'warn', message: '采样跨度超过记录时长，可能包含暂停时间' })
      }
    }
  }

  return issues
}

export function hasBlockingIssue(issues: Issue[]): boolean {
  return issues.some((i) => i.level === 'error')
}
