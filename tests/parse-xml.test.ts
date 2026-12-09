// @vitest-environment happy-dom
/**
 * GPX / TCX 解析器的边界用例，不依赖真机夹具。
 *
 * 真机导出文件（小米/系统健康等）在 tests/manual-fixtures.test.ts；
 * 那部分含个人轨迹，默认不提交，缺失时整组跳过。
 */
import { describe, expect, it } from 'vitest'
import { parseGpx } from '../src/lib/parse/gpx'
import { parseTcx } from '../src/lib/parse/tcx'

describe('GPX / TCX 解析器边界', () => {
  it('GPX 没有 totalDistance 时按坐标估算，并明确标注', () => {
    const gpx = `<?xml version="1.0"?><gpx><trk><trkseg>
      <trkpt lat="26.0000" lon="119.0000"><time>2026-12-07T10:00:00Z</time></trkpt>
      <trkpt lat="26.0009" lon="119.0000"><time>2026-12-07T10:00:30Z</time></trkpt>
      <trkpt lat="26.0018" lon="119.0000"><time>2026-12-07T10:01:00Z</time></trkpt>
    </trkseg></trk></gpx>`
    const res = parseGpx(gpx)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.distanceKm).toBeGreaterThan(0.15)
    expect(d.distanceKm).toBeLessThan(0.25)
    expect(d.warnings.some((w) => w.includes('按坐标估算'))).toBe(true)
  })

  it('TCX 没有 DistanceMeters 时按坐标兜底', () => {
    const tcx = `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running">
      <Lap><TotalTimeSeconds>60</TotalTimeSeconds><Track>
        <Trackpoint><Time>2026-12-07T10:00:00Z</Time><Position><LatitudeDegrees>26.0000</LatitudeDegrees><LongitudeDegrees>119.0000</LongitudeDegrees></Position></Trackpoint>
        <Trackpoint><Time>2026-12-07T10:00:30Z</Time><Position><LatitudeDegrees>26.0009</LatitudeDegrees><LongitudeDegrees>119.0000</LongitudeDegrees></Position></Trackpoint>
        <Trackpoint><Time>2026-12-07T10:01:00Z</Time><Position><LatitudeDegrees>26.0018</LatitudeDegrees><LongitudeDegrees>119.0000</LongitudeDegrees></Position></Trackpoint>
      </Track></Lap></Activity></Activities></TrainingCenterDatabase>`
    const res = parseTcx(tcx)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.distanceKm).toBeGreaterThan(0.15)
    expect(d.warnings.some((w) => w.includes('按坐标估算'))).toBe(true)
  })

  it('GPX 声明 totalDistance 时不读坐标，并提示停顿与缺失指标', () => {
    const gpx = `<?xml version="1.0"?><gpx><trk>
      <extensions><totalDistance>500</totalDistance></extensions>
      <trkseg>
        <trkpt lat="26.0000" lon="119.0000"><time>2026-12-07T10:00:00Z</time></trkpt>
        <trkpt lat="26.0010" lon="119.0000"><time>2026-12-07T10:01:30Z</time></trkpt>
      </trkseg></trk></gpx>`
    const res = parseGpx(gpx)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.distanceKm).toBeCloseTo(0.5, 3)
    expect(d.warnings.some((w) => w.includes('停顿'))).toBe(true)
    expect(d.warnings.some((w) => w.includes('无心率'))).toBe(true)
    expect(d.warnings.some((w) => w.includes('按坐标估算'))).toBe(false)
  })

  it('GPX 损坏时给出可读错误，而不是崩溃', () => {
    const res = parseGpx('<gpx><trk><trkseg>')
    expect(res.drafts).toHaveLength(0)
    expect(res.errors[0]).toContain('XML')
  })

  it('TCX 的 1970 占位点按声明开始时间忽略，日期回到活动当天', () => {
    const tcx = `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running">
      <Id>2026-12-07T10:00:00Z</Id>
      <Lap StartTime="2026-12-07T10:00:00Z"><TotalTimeSeconds>300</TotalTimeSeconds><DistanceMeters>1000</DistanceMeters><Track>
        <Trackpoint><Time>1970-01-01T00:00:00Z</Time></Trackpoint>
        <Trackpoint><Time>1970-01-01T00:00:10Z</Time></Trackpoint>
        <Trackpoint><Time>2026-12-07T10:00:00Z</Time><HeartRateBpm><Value>140</Value></HeartRateBpm></Trackpoint>
        <Trackpoint><Time>2026-12-07T10:05:00Z</Time><HeartRateBpm><Value>150</Value></HeartRateBpm></Trackpoint>
      </Track></Lap></Activity></Activities></TrainingCenterDatabase>`
    const res = parseTcx(tcx)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.date).toBe('2026-12-07')
    expect(d.distanceKm).toBeCloseTo(1, 3)
    expect(d.warnings.some((w) => w.includes('无效时间点'))).toBe(true)
  })

  it('TCX 缺少 Lap 时返回明确错误', () => {
    const res = parseTcx(
      '<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-07T10:00:00Z</Id></Activity></Activities></TrainingCenterDatabase>',
    )
    expect(res.drafts).toHaveLength(0)
    expect(res.errors[0]).toContain('Lap')
  })

  it('Garmin 风格命名空间的心率与速度扩展能读取', () => {
    const gpx = `<?xml version="1.0"?><gpx xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><trkseg>
      <trkpt lat="26.0000" lon="119.0000"><time>2026-12-07T10:00:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>142</gpxtpx:hr><gpxtpx:speed>3.1</gpxtpx:speed></gpxtpx:TrackPointExtension></extensions></trkpt>
      <trkpt lat="26.0010" lon="119.0000"><time>2026-12-07T10:05:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>148</gpxtpx:hr><gpxtpx:speed>3.2</gpxtpx:speed></gpxtpx:TrackPointExtension></extensions></trkpt>
    </trkseg></trk></gpx>`
    const res = parseGpx(gpx)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.samples!.some((sample) => sample.hr === 142)).toBe(true)
    expect(d.warnings.some((w) => w.includes('无心率'))).toBe(false)
    expect(d.warnings.some((w) => w.includes('无速度扩展'))).toBe(false)
    expect(d.warnings.some((w) => w.includes('按坐标估算'))).toBe(true)
  })

  it('没有 Lap@StartTime 的 TCX 仍能用首个轨迹点定位日期', () => {
    const tcx = `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running">
      <Lap><TotalTimeSeconds>600</TotalTimeSeconds><Track>
        <Trackpoint><Time>2026-12-07T10:00:00Z</Time><Position><LatitudeDegrees>26.0000</LatitudeDegrees><LongitudeDegrees>119.0000</LongitudeDegrees></Position></Trackpoint>
        <Trackpoint><Time>2026-12-07T10:10:00Z</Time><Position><LatitudeDegrees>26.0020</LatitudeDegrees><LongitudeDegrees>119.0000</LongitudeDegrees></Position></Trackpoint>
      </Track></Lap></Activity></Activities></TrainingCenterDatabase>`
    const res = parseTcx(tcx)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.date).toBe('2026-12-07')
    expect(d.distanceKm).toBeGreaterThan(0.1)
    expect(d.warnings.some((w) => w.includes('无设备距离'))).toBe(true)
  })
})
