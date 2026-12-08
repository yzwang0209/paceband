/// <reference lib="webworker" />
/**
 * 解析 Worker：FIT 与 CSV 在后台线程跑，主线程只负责 GPX（需要 DOMParser）。
 * 每个文件独立返回结果，单个失败不影响其他文件。
 */
import { parseFit } from './fit'
import { parseCsv } from './csv'

export interface WorkerRequest {
  id: number
  kind: 'fit' | 'csv'
  name: string
  buffer: ArrayBuffer
}

export type WorkerResponse =
  | { id: number; ok: true; drafts: unknown[]; errors: string[] }
  | { id: number; ok: false; error: string }

function decodeText(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
  const bad = (utf8.match(/\uFFFD/g) ?? []).length
  if (bad > 3 && bad / Math.max(utf8.length, 1) > 0.005) {
    try {
      return new TextDecoder('gbk').decode(buffer)
    } catch {
      return utf8
    }
  }
  return utf8
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, kind, buffer } = event.data
  try {
    if (kind === 'fit') {
      const res = await parseFit(buffer)
      ;(self as unknown as Worker).postMessage({ id, ok: true, drafts: res.drafts, errors: res.errors })
    } else {
      const res = parseCsv(decodeText(buffer))
      ;(self as unknown as Worker).postMessage({ id, ok: true, drafts: res.drafts, errors: res.errors })
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    ;(self as unknown as Worker).postMessage({ id, ok: false, error: message })
  }
}
