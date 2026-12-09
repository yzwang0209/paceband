/**
 * 导入编排：按扩展名分发，FIT/CSV 走 Worker，GPX/TCX 走主线程（DOMParser）。
 */
import type { WorkoutDraft } from './normalize'
import type { WorkerRequest, WorkerResponse } from './worker'
import { parseGpx } from './gpx'
import { parseTcx } from './tcx'

export interface ImportFailure {
  file: string
  message: string
}

export interface ImportOutcome {
  drafts: WorkoutDraft[]
  failures: ImportFailure[]
}

const MAX_BYTES = 60 * 1024 * 1024

/**
 * 不支持的文件不要只说「不支持」——告诉用户下一步点哪里。
 * 这一段是首次使用者最容易卡住的地方，文案按「最可能的下一步」排序。
 */
function explainUnsupported(ext: string): string {
  if (ext === 'zip' || ext === 'rar' || ext === '7z' || ext === 'gz') {
    return '这是压缩包：解压后选里面的 .fit / .gpx / .tcx / .csv 文件'
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'heic', 'gif', 'bmp', 'tif', 'tiff'].includes(ext)) {
    return '这是图片，不是记录文件：截图无法解析心率；请导出原始记录，或用手工记一笔'
  }
  if (ext === 'xlsx' || ext === 'xls' || ext === 'numbers') {
    return '表格文件请另存为 CSV 再导入（Excel：文件 → 另存为 → CSV UTF-8）'
  }
  if (ext === 'json') {
    return 'JSON 不是可导入格式：优先用 FIT / TCX 或 GPX；也可以按示例 CSV 的列整理后导入'
  }
  if (ext === '') {
    return '这个文件没有扩展名：请确认它是 .fit / .gpx / .tcx / .csv'
  }
  return `不支持 .${ext}：请用 FIT / GPX / TCX / CSV；找不到对应文件就用手工记一笔`
}

function extOf(name: string): string {
  const i = name.lastIndexOf('.')
  return i < 0 ? '' : name.slice(i + 1).toLowerCase()
}

export async function parseFiles(files: File[]): Promise<ImportOutcome> {
  const drafts: WorkoutDraft[] = []
  const failures: ImportFailure[] = []
  const jobs: { file: File; id: number; kind: 'fit' | 'csv' }[] = []
  let nextId = 1

  for (const file of files) {
    const ext = extOf(file.name)
    if (file.size > MAX_BYTES) {
      failures.push({ file: file.name, message: '文件超过 60 MB，已跳过' })
      continue
    }
    if (ext === 'fit') {
      jobs.push({ file, id: nextId++, kind: 'fit' })
    } else if (ext === 'csv' || ext === 'txt') {
      jobs.push({ file, id: nextId++, kind: 'csv' })
    } else if (ext === 'gpx') {
      try {
        const text = await file.text()
        const res = parseGpx(text)
        drafts.push(...res.drafts)
        for (const e of res.errors) failures.push({ file: file.name, message: e })
      } catch (err) {
        failures.push({
          file: file.name,
          message: `GPX 读取失败：${err instanceof Error ? err.message : String(err)}`,
        })
      }
    } else if (ext === 'tcx') {
      try {
        const text = await file.text()
        const res = parseTcx(text)
        drafts.push(...res.drafts)
        for (const e of res.errors) failures.push({ file: file.name, message: e })
      } catch (err) {
        failures.push({
          file: file.name,
          message: `TCX 读取失败：${err instanceof Error ? err.message : String(err)}`,
        })
      }
    } else {
      failures.push({ file: file.name, message: explainUnsupported(ext) })
    }
  }

  if (jobs.length > 0) {
    let worker: Worker | null = null
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      const results = await Promise.all(
        jobs.map(
          (job) =>
            new Promise<{ job: typeof job; res: WorkerResponse | null; error: string | null }>((resolve) => {
              const handle = (event: MessageEvent<WorkerResponse>) => {
                if (event.data.id !== job.id) return
                worker?.removeEventListener('message', handle)
                resolve({ job, res: event.data, error: null })
              }
              worker!.addEventListener('message', handle)
              worker!.addEventListener('error', () => {
                worker?.removeEventListener('message', handle)
                resolve({ job, res: null, error: '解析线程异常' })
              })
              job.file
                .arrayBuffer()
                .then((buffer) => {
                  const req: WorkerRequest = { id: job.id, kind: job.kind, name: job.file.name, buffer }
                  worker!.postMessage(req, [buffer])
                })
                .catch((err) => resolve({ job, res: null, error: String(err) }))
            }),
        ),
      )
      for (const { job, res, error } of results) {
        if (error || !res) {
          failures.push({ file: job.file.name, message: error ?? '解析失败' })
          continue
        }
        if (!res.ok) {
          failures.push({ file: job.file.name, message: res.error })
          continue
        }
        drafts.push(...(res.drafts as WorkoutDraft[]))
        for (const e of res.errors) failures.push({ file: job.file.name, message: e })
      }
    } catch (err) {
      failures.push({
        file: '解析线程',
        message: `无法启动解析线程：${err instanceof Error ? err.message : String(err)}`,
      })
    } finally {
      worker?.terminate()
    }
  }

  return { drafts, failures }
}
