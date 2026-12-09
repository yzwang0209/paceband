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

  it('空文件与垃圾字节返回错误而不是抛异常', async () => {
    const empty = await parseFit(new ArrayBuffer(0))
    expect(empty.drafts).toHaveLength(0)
    expect(empty.errors.length).toBeGreaterThan(0)

    const junk = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]).buffer
    const bad = await parseFit(junk)
    expect(bad.drafts).toHaveLength(0)
    expect(bad.errors.length).toBeGreaterThan(0)
  })
})
