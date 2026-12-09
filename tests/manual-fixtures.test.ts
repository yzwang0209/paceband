// @vitest-environment happy-dom
/**
 * manual-test 真实导出文件的回归：小米/系统健康/Keep/悦跑圈。
 *
 * 这些文件全部没有心率，所以断言集中在：解析字段、距离优先级、跨格式一致性与去重。
 * 心率/ACWR/GAP 的真机验证需要另一批带心率和海拔的数据，不在本文件里假装覆盖。
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import type { Athlete, Workout } from '../src/lib/types'
import { parseGpx } from '../src/lib/parse/gpx'
import { parseTcx } from '../src/lib/parse/tcx'
import { parseFit } from '../src/lib/parse/fit'
import { finalizeDraft, type WorkoutDraft } from '../src/lib/parse/normalize'
import { isDuplicate } from '../src/lib/duplicates'
import { analyzeWorkout, buildLoadContext } from '../src/lib/load'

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

const FIXTURES = {
  miGpx: '../manual-test/Mi-fist-test/gpx-test/20261207户外跑步.gpx',
  miTcx: '../manual-test/Mi-fist-test/tcx-test/20261207户外跑步.tcx',
  sysFit: '../manual-test/phone-system-app-data-test/fit-test/Running_20261207_100155.fit',
  sysTcx: '../manual-test/phone-system-app-data-test/tcx-test/Running_20261207_100155.tcx',
}

function readText(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

/** happy-dom 的 XML 解析器不接受单引号声明；真实浏览器 DOMParser 可以。测试里统一成双引号。 */
function readXml(path: string): string {
  return readText(path).replace(/^<\?xml[^>]*\?>/, '<?xml version="1.0" encoding="UTF-8"?>')
}

const CTX = buildLoadContext([], ATHLETE)
const describeFixtures = existsSync('manual-test/Mi-fist-test/gpx-test/20261207户外跑步.gpx')
  ? describe
  : describe.skip

function readBuffer(path: string): ArrayBuffer {
  const buf = readFileSync(new URL(path, import.meta.url))
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}

function finalize(draft: WorkoutDraft): Workout {
  const { workout, issues } = finalizeDraft(draft, ATHLETE)
  expect(issues.filter((i) => i.level === 'error')).toHaveLength(0)
  expect(workout).not.toBeNull()
  return workout!
}

describeFixtures('小米运动健康导出', () => {
  it('GPX 读取 totalDistance，不再要求手工补距离', () => {
    const res = parseGpx(readXml(FIXTURES.miGpx))
    expect(res.errors).toHaveLength(0)
    expect(res.drafts).toHaveLength(1)
    const d = res.drafts[0]!
    expect(d.distanceKm).toBeCloseTo(2.01, 2)
    expect(d.durationMin).toBeCloseTo(15.72, 1)
    expect(d.source).toBe('gpx')
    expect(d.warnings.some((w) => w.includes('无心率'))).toBe(true)
    expect(d.warnings.some((w) => w.includes('请补充距离'))).toBe(false)
  })

  it('TCX 能解析，距离/时长与 GPX 同源一致', () => {
    const gpx = parseGpx(readXml(FIXTURES.miGpx)).drafts[0]!
    const tcx = parseTcx(readXml(FIXTURES.miTcx))
    expect(tcx.errors).toHaveLength(0)
    expect(tcx.drafts).toHaveLength(1)
    const d = tcx.drafts[0]!
    expect(d.source).toBe('tcx')
    expect(d.distanceKm).toBeCloseTo(gpx.distanceKm!, 2)
    expect(Math.abs(d.durationMin - gpx.durationMin)).toBeLessThan(1.1)
  })

  it('同一活动导出两种格式会被判重', () => {
    const gpx = finalize(parseGpx(readXml(FIXTURES.miGpx)).drafts[0]!)
    const tcx = finalize(parseTcx(readXml(FIXTURES.miTcx)).drafts[0]!)
    expect(isDuplicate(gpx, tcx)).toBe(true)
    expect(gpx.loadBasis).toBe('pace')
    expect(analyzeWorkout(gpx, CTX, 'banister').load).toBeGreaterThan(0)
  })
})

describeFixtures('手机系统健康导出', () => {
  it('FIT 解析出 3.01 km / 24.17 min，无心率走配速估算', () => {
    return parseFit(readBuffer(FIXTURES.sysFit)).then((res) => {
      expect(res.errors).toHaveLength(0)
      expect(res.drafts).toHaveLength(1)
      const d = res.drafts[0]!
      expect(d.distanceKm).toBeCloseTo(3.01, 2)
      expect(d.durationMin).toBeCloseTo(24.17, 1)
      expect(d.avgHr).toBeNull()
      expect(d.source).toBe('fit')
      const w = finalize(d)
      expect(w.loadBasis).toBe('pace')
      expect(analyzeWorkout(w, CTX, 'banister').load).toBeGreaterThan(0)
    })
  })

  it('TCX 解析出同样的距离/时长', () => {
    const res = parseTcx(readXml(FIXTURES.sysTcx))
    expect(res.errors).toHaveLength(0)
    expect(res.drafts).toHaveLength(1)
    const d = res.drafts[0]!
    expect(d.distanceKm).toBeCloseTo(3.01, 2)
    expect(d.durationMin).toBeCloseTo(24.17, 1)
    expect(d.source).toBe('tcx')
  })

  it('FIT 与 TCX 是同一活动，判重为 true', async () => {
    const fit = finalize((await parseFit(readBuffer(FIXTURES.sysFit))).drafts[0]!)
    const tcx = finalize(parseTcx(readXml(FIXTURES.sysTcx)).drafts[0]!)
    expect(isDuplicate(fit, tcx)).toBe(true)
  })
})

describeFixtures('跨格式判重边界', () => {
  it('不同活动不会被误判为重复', () => {
    const mi = finalize(parseGpx(readXml(FIXTURES.miGpx)).drafts[0]!)
    const sys = finalize(parseTcx(readXml(FIXTURES.sysTcx)).drafts[0]!)
    expect(isDuplicate(mi, sys)).toBe(false)
  })
})
