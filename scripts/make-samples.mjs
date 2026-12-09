/**
 * 生成 public/samples 下的三个示例文件（FIT / GPX / CSV）。
 *
 * ⚠️ 这些是**按真实记录结构合成的演示文件**，不是作者自采数据，界面与 README 均标注「示例」。
 * 真实提交前请用自己手表导出的文件替换。
 *
 * 运行：npm run samples
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FitEncoder, FitBaseType } from 'fit-file-parser'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../public/samples')
mkdirSync(outDir, { recursive: true })

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const round = (v, d = 0) => Number(v.toFixed(d))

// ---------- 1. FIT：12.4 km 节奏跑 ----------
function buildFit() {
  const start = new Date('2026-11-12T07:05:00+08:00')
  const durationSec = 58 * 60
  const rand = rng(42)
  const enc = new FitEncoder()

  // file_id
  enc.writeMessage(
    0,
    [
      { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 }, // activity
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 }, // garmin
      { number: 2, size: 2, baseType: FitBaseType.Uint16, value: 3113 },
      { number: 3, size: 4, baseType: FitBaseType.Uint32z, value: 3901234567 },
      { number: 4, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(start) },
    ],
    0,
  )

  // records：10 秒一个点
  let distance = 0
  let hr = 128
  let maxHr = hr
  let speedSum = 0
  let count = 0
  const step = 10
  for (let t = 0; t <= durationSec; t += step) {
    const p = t / durationSec
    // 前 8 分钟渐入，主体 4'35"/km，最后 6 分钟略提速
    let speed
    if (t < 480) speed = 2.35 + (t / 480) * 0.45
    else if (p > 0.9) speed = 3.72
    else speed = 3.62
    speed += (rand() - 0.5) * 0.06
    const targetHr = t < 480 ? 128 + (t / 480) * 26 : 154 + (p > 0.85 ? 8 : 0)
    hr = Math.round(hr * 0.9 + targetHr * 0.1 + (rand() - 0.5) * 1.2)
    maxHr = Math.max(maxHr, hr)
    distance += speed * step
    speedSum += speed
    count++
    enc.writeMessage(
      20,
      [
        {
          number: 253,
          size: 4,
          baseType: FitBaseType.Uint32,
          value: FitEncoder.toFitTimestamp(new Date(start.getTime() + t * 1000)),
        },
        { number: 3, size: 1, baseType: FitBaseType.Uint8, value: hr },
        { number: 4, size: 1, baseType: FitBaseType.Uint8, value: Math.round(176 + (rand() - 0.5) * 4) },
        { number: 5, size: 4, baseType: FitBaseType.Uint32, value: Math.round(distance * 100) },
        { number: 6, size: 2, baseType: FitBaseType.Uint16, value: Math.round(speed * 1000) },
      ],
      1,
    )
  }

  const end = new Date(start.getTime() + durationSec * 1000)
  const avgSpeed = speedSum / count

  // lap
  enc.writeMessage(
    19,
    [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(end) },
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(start) },
      { number: 7, size: 4, baseType: FitBaseType.Uint32, value: durationSec * 1000 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: durationSec * 1000 },
      { number: 9, size: 4, baseType: FitBaseType.Uint32, value: Math.round(distance * 100) },
    ],
    2,
  )

  // session
  enc.writeMessage(
    18,
    [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(end) },
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(start) },
      { number: 5, size: 1, baseType: FitBaseType.Enum, value: 1 }, // running
      { number: 6, size: 1, baseType: FitBaseType.Enum, value: 0 },
      { number: 7, size: 4, baseType: FitBaseType.Uint32, value: durationSec * 1000 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: durationSec * 1000 },
      { number: 9, size: 4, baseType: FitBaseType.Uint32, value: Math.round(distance * 100) },
      { number: 11, size: 2, baseType: FitBaseType.Uint16, value: 742 },
      { number: 13, size: 2, baseType: FitBaseType.Uint16, value: Math.round(avgSpeed * 1000) },
      { number: 14, size: 2, baseType: FitBaseType.Uint16, value: Math.round(3.78 * 1000) },
      { number: 16, size: 1, baseType: FitBaseType.Uint8, value: Math.round(hr * 0.96) },
      { number: 17, size: 1, baseType: FitBaseType.Uint8, value: maxHr },
      { number: 18, size: 1, baseType: FitBaseType.Uint8, value: 176 },
    ],
    3,
  )

  // activity
  enc.writeMessage(
    34,
    [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(end) },
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
    ],
    4,
  )

  return { bytes: enc.close(), distanceKm: round(distance / 1000, 2), durationSec }
}

// ---------- 2. GPX：21.1 km 长距离 ----------
function buildGpx() {
  const start = new Date('2026-11-15T06:40:00+08:00')
  const durationSec = 122 * 60
  const rand = rng(7)
  const points = []
  const step = 5
  let lat = 26.0745
  let lon = 119.2965
  let hr = 138
  for (let t = 0; t <= durationSec; t += step) {
    const p = t / durationSec
    const speed = 3.05 - 0.12 * Math.max(0, p - 0.5) + (rand() - 0.5) * 0.05
    // 仅用于让坐标连续变化；解析器不会读取坐标
    lat += (speed * step * 0.85) / 111320
    lon += (speed * step * 0.5) / (111320 * Math.cos((lat * Math.PI) / 180))
    const target = 138 + Math.min(1, p * 4) * 8 + Math.max(0, p - 0.55) * 12
    hr = Math.round(hr * 0.92 + target * 0.08)
    const time = new Date(start.getTime() + t * 1000).toISOString()
    points.push(
      `    <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${(10 + Math.sin(t / 300) * 3).toFixed(1)}</ele><time>${time}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr><gpxtpx:speed>${speed.toFixed(3)}</gpxtpx:speed></gpxtpx:TrackPointExtension></extensions></trkpt>`,
    )
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="PaceBand Sample" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <metadata><time>${start.toISOString()}</time></metadata>
  <trk>
    <name>周日长距离 21K</name>
    <type>running</type>
    <trkseg>
${points.join('\n')}
    </trkseg>
  </trk>
</gpx>
`
}

// ---------- 3. CSV：Strava 导出风格 ----------
function buildCsv() {
  const rows = [
    ['Activity Date', 'Activity Type', 'Elapsed Time', 'Distance', 'Average Heart Rate', 'Max Heart Rate'],
    ['"Nov 2, 2026, 7:02:11 AM"', 'Run', '46:30', '8.10', '141', '158'],
    ['"Nov 4, 2026, 7:05:00 AM"', 'Workout', '54:00', '11.40', '157', '176'],
    ['"Nov 6, 2026, 8:20:41 AM"', 'Run', '38:15', '6.60', '', ''],
    ['"Nov 8, 2026, 6:40:00 AM"', 'Long Run', '1:58:00', '20.40', '146', '163'],
  ]
  return `${rows.map((r) => r.join(',')).join('\n')}\n`
}

const fit = buildFit()
writeFileSync(resolve(outDir, 'watch-original.fit'), Buffer.from(fit.bytes))
writeFileSync(resolve(outDir, 'route-only.gpx'), buildGpx(), 'utf8')
writeFileSync(resolve(outDir, 'week-4-runs.csv'), buildCsv(), 'utf8')

console.log('已生成示例文件：')
console.log(
  `  watch-original.fit    ${fit.bytes.length} bytes · ${fit.distanceKm} km · ${fit.durationSec / 60} min`,
)
console.log('  route-only.gpx       21.1 km · 122 min · 无心率（演示 GPX 缺心率）')
console.log('  week-4-runs.csv      4 行 · 其中 1 行无心率')
