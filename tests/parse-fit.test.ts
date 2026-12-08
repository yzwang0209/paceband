import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseFit } from '../src/lib/parse/fit'

describe('示例 FIT 解析', () => {
  it('能把公开示例 FIT 解析成可导入草稿', async () => {
    const buf = readFileSync(new URL('../public/samples/watch-original.fit', import.meta.url))
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    const res = await parseFit(arrayBuffer)
    expect(res.errors).toHaveLength(0)
    const d = res.drafts[0]!
    expect(d.source).toBe('fit')
    expect(d.distanceKm).toBeGreaterThan(5)
    expect(d.durationMin).toBeGreaterThan(30)
    expect(d.avgHr).toBeGreaterThan(100)
  })
})
