/**
 * GPX 解析（主线程，DOMParser）
 *
 * 隐私：坐标不写入 Workout、不上传。只有在文件没有设备声明的总距离时，
 * 才在内存里用坐标算一次距离，算完即丢弃。
 *
 * 距离优先级：<trk><extensions><totalDistance>（米）> 坐标兜底 > null。
 * 小米运动健康的 GPX 就带 totalDistance，优先用它，避免手工补距离。
 */
import type { WorkoutDraft } from './normalize'
import { isoToDay, mapType } from './normalize'
import type { WorkoutSample } from '../types'
import { distanceFromPositions, type GeoPoint } from './geo'

export interface GpxParseResult {
  drafts: WorkoutDraft[]
  errors: string[]
}

function findExtension(el: Element, names: string[]): string | null {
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

function directChild(el: Element, name: string): Element | null {
  for (let i = 0; i < el.children.length; i++) {
    const child = el.children[i]!
    if ((child.localName ?? child.nodeName).toLowerCase() === name) return child
  }
  return null
}

/** 读取 <trk><extensions> 里的数值（totalDistance / totalAscent） */
function trackNumber(trk: Element, names: string[]): number | null {
  const ext = directChild(trk, 'extensions')
  if (!ext) return null
  const raw = findExtension(ext, names)
  if (raw === null) return null
  const n = Number(raw.replace(/[^\d.,-]/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function parseGpx(text: string): GpxParseResult {
  const drafts: WorkoutDraft[] = []
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return { drafts, errors: ['GPX 不是合法 XML，文件可能损坏'] }
  }

  const tracks = Array.from(doc.getElementsByTagName('trk'))
  if (tracks.length === 0) {
    return { drafts, errors: ['GPX 中没有 <trk> 轨迹，可能是路线文件（<rte>）而不是跑步记录'] }
  }

  for (const trk of tracks) {
    const name = trk.getElementsByTagName('name')[0]?.textContent?.trim() ?? null
    const typeRaw = trk.getElementsByTagName('type')[0]?.textContent?.trim() ?? ''
    const points = Array.from(trk.getElementsByTagName('trkpt'))
    if (points.length < 2) continue

    const declaredDistance =
      trackNumber(trk, ['totaldistance']) ?? trackNumber(doc.documentElement, ['totaldistance'])
    const declaredAscent =
      trackNumber(trk, ['totalascent', 'elevationgain', 'totalascentmeters']) ??
      trackNumber(doc.documentElement, ['totalascent', 'elevationgain'])
    const needPositionDistance = declaredDistance === null || declaredDistance <= 0
    const positions: GeoPoint[] = []

    const samples: WorkoutSample[] = []
    let firstTime: Date | null = null
    let lastTime: Date | null = null
    let hrCount = 0
    let speedCount = 0
    let altCount = 0
    let pauseSec = 0
    let prevTime: number | null = null

    for (const pt of points) {
      const timeText = pt.getElementsByTagName('time')[0]?.textContent?.trim()
      if (!timeText) continue
      const t = new Date(timeText)
      if (Number.isNaN(t.getTime())) continue
      if (firstTime === null) firstTime = t
      lastTime = t
      if (prevTime !== null) {
        const gap = (t.getTime() - prevTime) / 1000
        if (gap > 30) pauseSec += gap
      }
      prevTime = t.getTime()
      const elapsed = (t.getTime() - firstTime.getTime()) / 1000

      const hrRaw = findExtension(pt, ['hr', 'heartrate'])
      const hr = hrRaw !== null ? Number(hrRaw) : null
      if (hr !== null && Number.isFinite(hr) && hr > 0) hrCount++
      const speedRaw = findExtension(pt, ['speed', 'velocity'])
      const speed = speedRaw !== null ? Number(speedRaw) : null
      if (speed !== null && Number.isFinite(speed) && speed > 0) speedCount++

      if (needPositionDistance) {
        const lat = Number(pt.getAttribute('lat'))
        const lon = Number(pt.getAttribute('lon'))
        if (Number.isFinite(lat) && Number.isFinite(lon)) positions.push({ lat, lon })
      }

      // 海拔用于坡度修正；坐标不写入 Workout
      const eleText = pt.getElementsByTagName('ele')[0]?.textContent?.trim()
      const ele = eleText ? Number(eleText) : null
      const altitude = ele !== null && Number.isFinite(ele) && ele >= -500 && ele <= 9000 ? ele : null
      if (altitude !== null) altCount++

      samples.push({
        t: Math.round(elapsed * 10) / 10,
        hr: hr !== null && Number.isFinite(hr) ? hr : null,
        speed: speed !== null && Number.isFinite(speed) ? speed : null,
        cadence: null,
        altitude,
      })
    }

    if (firstTime === null || lastTime === null || samples.length < 2) continue
    const durationMin = (lastTime.getTime() - firstTime.getTime()) / 60000
    if (!(durationMin >= 1)) {
      return { drafts, errors: ['GPX 轨迹的时间跨度不足 1 分钟，无法作为训练记录'] }
    }

    const estimatedM = needPositionDistance ? distanceFromPositions(positions) : 0
    const distanceM = declaredDistance !== null && declaredDistance > 0 ? declaredDistance : estimatedM
    const distanceKm = distanceM > 0 ? Math.round((distanceM / 1000) * 100) / 100 : null

    const date = isoToDay(firstTime.toISOString())
    const warnings: string[] = []
    if (hrCount === 0) {
      warnings.push(distanceKm !== null ? 'GPX 无心率，负荷按配速估算' : 'GPX 无心率；补距离后才能算负荷')
    }
    if (speedCount === 0) warnings.push('GPX 无速度扩展，分段表将按平均配速推算')
    if (altCount === 0) warnings.push('GPX 无海拔（<ele>），无法做坡度修正')
    if (pauseSec >= 30) warnings.push(`GPX 含约 ${Math.round(pauseSec)} 秒停顿或信号中断，时长按总时长计算`)
    if (needPositionDistance && estimatedM > 0) {
      warnings.push(`GPX 无设备距离，按坐标估算 ${(estimatedM / 1000).toFixed(2)} km（可能偏低）`)
    }
    if (distanceKm === null) {
      warnings.push(hrCount > 0 ? 'GPX 无距离，分段表不可用' : 'GPX 无距离，请补充距离')
    }

    drafts.push({
      date,
      startAt: firstTime.toISOString(),
      type: mapType(typeRaw || name),
      durationMin: Math.round(durationMin * 100) / 100,
      distanceKm,
      avgHr: null,
      maxHr: null,
      samples,
      source: 'gpx',
      title: name,
      note: null,
      warnings,
      rpe: null,
      elevationGainM: declaredAscent !== null && declaredAscent > 0 ? declaredAscent : null,
    })
  }

  if (drafts.length === 0) {
    return { drafts, errors: ['GPX 中没有可用的带时间戳轨迹点'] }
  }
  return { drafts, errors: [] }
}
