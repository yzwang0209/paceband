/**
 * TCX 解析（主线程，DOMParser）
 *
 * TCX 是 Garmin Training Center 的 XML 格式，小米/系统健康等 App 也会导出。
 * 标准字段：Lap/TotalTimeSeconds、DistanceMeters、Trackpoint/Time、Position、
 * AltitudeMeters、HeartRateBpm/Value、Cadence、Extensions/TPX/Speed。
 *
 * 隐私：坐标只在「文件没有 DistanceMeters」时用于内存距离兜底，不写入 Workout、不上传。
 */
import type { WorkoutDraft } from './normalize'
import { isoToDay, mapType } from './normalize'
import type { WorkoutSample } from '../types'
import { distanceFromPositions, type GeoPoint } from './geo'

export interface TcxParseResult {
  drafts: WorkoutDraft[]
  errors: string[]
}

function firstText(el: Element, tag: string): string | null {
  const node = el.getElementsByTagName(tag)[0]
  const v = node?.textContent?.trim()
  return v ? v : null
}

function firstNum(el: Element, tag: string): number | null {
  const v = firstText(el, tag)
  if (v === null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function hrValue(el: Element, tag: string): number | null {
  const node = el.getElementsByTagName(tag)[0]
  if (!node) return null
  const raw = node.getElementsByTagName('Value')[0]?.textContent?.trim() ?? node.textContent?.trim() ?? ''
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

function findLocal(el: Element, names: string[]): string | null {
  const nodes = el.getElementsByTagName('*')
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    const local = (node.localName ?? node.nodeName).toLowerCase()
    if (names.includes(local)) {
      const v = node.textContent?.trim()
      if (v) return v
    }
  }
  return null
}

export function parseTcx(text: string): TcxParseResult {
  const drafts: WorkoutDraft[] = []
  const errors: string[] = []
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return { drafts, errors: ['TCX 不是合法 XML，文件可能损坏'] }
  }

  const activities = Array.from(doc.getElementsByTagName('Activity'))
  if (activities.length === 0) {
    return { drafts, errors: ['TCX 中没有 <Activity>，不是训练记录文件'] }
  }

  for (const activity of activities) {
    const laps = Array.from(activity.getElementsByTagName('Lap'))
    if (laps.length === 0) {
      errors.push('TCX 中没有 <Lap>，无法读取汇总数据')
      continue
    }

    const points = Array.from(activity.getElementsByTagName('Trackpoint'))
    if (points.length < 2) {
      errors.push('TCX 中没有足够的轨迹点')
      continue
    }

    // Activity/Id 或 Lap@StartTime 是权威开始时间；部分手机导出的 Trackpoint 时间会是 1970
    const idText = firstText(activity, 'Id')
    const lapStartText = laps[0]?.getAttribute('StartTime') ?? null
    const declaredStart = idText ? new Date(idText) : lapStartText ? new Date(lapStartText) : null
    let baseTime: Date | null = declaredStart && !Number.isNaN(declaredStart.getTime()) ? declaredStart : null

    const samples: WorkoutSample[] = []
    const positions: GeoPoint[] = []
    let lastTime: Date | null = null
    let hrCount = 0
    let altCount = 0
    let skipped = 0

    for (const pt of points) {
      const timeText = firstText(pt, 'Time')
      if (!timeText) continue
      const t = new Date(timeText)
      if (Number.isNaN(t.getTime())) continue
      if (baseTime === null) baseTime = t
      // 早于声明开始时间 5 分钟以上的点视为无效（1970 占位、跨天脏数据）
      if (t.getTime() < baseTime.getTime() - 5 * 60 * 1000) {
        skipped++
        continue
      }
      lastTime = t
      const elapsed = (t.getTime() - baseTime.getTime()) / 1000

      const pos = pt.getElementsByTagName('Position')[0]
      const lat = pos ? firstNum(pos, 'LatitudeDegrees') : null
      const lon = pos ? firstNum(pos, 'LongitudeDegrees') : null
      if (lat !== null && lon !== null) positions.push({ lat, lon })

      const hr = hrValue(pt, 'HeartRateBpm')
      if (hr !== null) hrCount++
      const altitude = firstNum(pt, 'AltitudeMeters')
      if (altitude !== null && altitude >= -500 && altitude <= 9000) altCount++
      const cadence = firstNum(pt, 'Cadence')
      const speedRaw = findLocal(pt, ['speed'])
      const speed = speedRaw !== null ? Number(speedRaw) : null

      samples.push({
        t: Math.round(elapsed * 10) / 10,
        hr,
        speed:
          speed !== null && Number.isFinite(speed) && speed >= 0 && speed <= 12.5
            ? Math.round(speed * 1000) / 1000
            : null,
        cadence: cadence !== null && Number.isFinite(cadence) ? Math.round(cadence) : null,
        altitude:
          altitude !== null && Number.isFinite(altitude) && altitude >= -500 && altitude <= 9000
            ? Math.round(altitude * 10) / 10
            : null,
      })
    }

    if (baseTime === null || lastTime === null || samples.length < 2) {
      errors.push('TCX 中没有可用的带时间戳轨迹点')
      continue
    }

    // 把采样时间归零到第一个有效点，避免「声明开始时间 → 首个轨迹点」的空档影响区间积分
    const t0 = samples[0]!.t
    for (const s of samples) s.t = Math.round((s.t - t0) * 10) / 10

    const lapTime = laps.reduce((sum, lap) => sum + (firstNum(lap, 'TotalTimeSeconds') ?? 0), 0)
    const spanSec = (lastTime.getTime() - baseTime.getTime()) / 1000
    const durationSec = lapTime > 0 ? lapTime : spanSec
    const durationMin = durationSec / 60
    if (!(durationMin >= 1)) {
      errors.push('TCX 的时长不足 1 分钟，无法作为训练记录')
      continue
    }

    const lapDistance = laps.reduce((sum, lap) => sum + (firstNum(lap, 'DistanceMeters') ?? 0), 0)
    const estimatedM = lapDistance > 0 ? 0 : distanceFromPositions(positions)
    const distanceM = lapDistance > 0 ? lapDistance : estimatedM
    const distanceKm = distanceM > 0 ? Math.round((distanceM / 1000) * 100) / 100 : null

    const sport = activity.getAttribute('Sport')?.trim() ?? ''
    const date = isoToDay(baseTime.toISOString())
    const warnings: string[] = []
    if (hrCount === 0) {
      warnings.push(distanceKm !== null ? 'TCX 无心率，负荷按配速估算' : 'TCX 无心率；补距离后才能算负荷')
    }
    if (altCount === 0) warnings.push('TCX 无海拔，无法做坡度修正')
    if (skipped > 0) warnings.push(`TCX 有 ${skipped} 个无效时间点（早于开始时间），已忽略`)
    if (lapDistance <= 0 && estimatedM > 0) {
      warnings.push(`TCX 无设备距离，按坐标估算 ${(estimatedM / 1000).toFixed(2)} km（可能偏低）`)
    }
    if (distanceKm === null) {
      warnings.push(hrCount > 0 ? 'TCX 无距离，分段表不可用' : 'TCX 无距离，请补充距离')
    }

    drafts.push({
      date,
      startAt: baseTime.toISOString(),
      type: mapType(sport || 'Run', distanceKm),
      durationMin: Math.round(durationMin * 100) / 100,
      distanceKm,
      avgHr: hrValue(laps[0]!, 'AverageHeartRateBpm'),
      maxHr: hrValue(laps[0]!, 'MaximumHeartRateBpm'),
      samples,
      source: 'tcx',
      title: null,
      note: null,
      warnings,
      rpe: null,
      elevationGainM: null,
    })
  }

  if (drafts.length === 0 && errors.length === 0) {
    return { drafts, errors: ['TCX 中没有可用的训练记录'] }
  }
  return { drafts, errors }
}
