/**
 * 导入面板：三个页签（从 App 导出 / 拖入文件 / 手工记一笔）→ 解析（Worker）→ 逐条确认 → 入库
 *
 * 设计要点：
 * - 默认停在「从 App 导出」：普通人缺的不是格式说明，而是「我的 App 能不能导出、点哪里」
 * - 每个页签都有兜底：找不到导出按钮 → 手工记一笔；没有数据 → 载入示例
 * - 缺距离又缺心率的行必须补一个数字，否则无法算负荷（界面明确说明）
 * - 解析失败逐文件列出原因，并给「下一步」，不只说「不支持」
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFocusTrap } from '../lib/useFocusTrap'
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  Download,
  FileWarning,
  FolderOpen,
  Info,
  UploadCloud,
  X,
} from 'lucide-react'
import type { WorkoutDraft } from '../lib/parse/normalize'
import { finalizeDraft } from '../lib/parse/normalize'
import { parseFiles, type ImportFailure } from '../lib/parse'
import { useStore } from '../lib/store'
import { useUI, type ImportTab } from '../lib/ui'
import type { WorkoutType } from '../lib/types'
import { LIMITS } from '../lib/validate'
import { TYPE_LABEL } from '../lib/format'
import { Chip } from './primitives'
import { ImportGuide } from './ImportGuide'
import { ManualFields } from './ManualEntry'

type FileState = { name: string; size: number; status: 'pending' | 'ok' | 'error'; message?: string }

interface Row {
  key: string
  draft: WorkoutDraft
  include: boolean
  type: WorkoutType
  distance: string
  rpe: string
}

const TYPES: WorkoutType[] = ['easy', 'long', 'tempo', 'interval', 'race', 'other']

const TABS: { key: ImportTab; label: string; icon: typeof Compass }[] = [
  { key: 'guide', label: '从 App 导出', icon: Compass },
  { key: 'files', label: '拖入文件', icon: UploadCloud },
  { key: 'manual', label: '手工记一笔', icon: ClipboardList },
]

const TAB_SUB: Record<ImportTab, string> = {
  guide: '按你记录的方式选一条路，里面写了从哪导出、导出哪一种。',
  files:
    'FIT / GPX / TCX / CSV 都在本地解析，文件不会离开这台设备；只读取时间、心率、速度、步频、海拔，坐标只用于算距离、算完即丢弃。',
  manual: '没有文件也能记：填时长即可；有心率最准，没有心率就填 RPE 或距离。',
}

function sizeLabel(bytes: number): string {
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function ImportDialog({
  open,
  onClose,
  initialFiles,
}: {
  open: boolean
  onClose: () => void
  initialFiles: File[] | null
}) {
  const modalRef = useFocusTrap<HTMLDivElement>(open)
  const athlete = useStore((s) => s.athlete)
  const addWorkouts = useStore((s) => s.addWorkouts)
  const loadDemo = useStore((s) => s.loadDemo)
  const toast = useUI((s) => s.toast)
  const tab = useUI((s) => s.importTab)
  const setTab = useUI((s) => s.setImportTab)
  const guidePath = useUI((s) => s.guidePath)
  const setGuidePath = useUI((s) => s.setGuidePath)

  const [busy, setBusy] = useState(false)
  const [files, setFiles] = useState<FileState[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [failures, setFailures] = useState<ImportFailure[]>([])
  const [over, setOver] = useState(false)
  const [parsedAny, setParsedAny] = useState(false)
  const [manualCanSave, setManualCanSave] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const runParse = useCallback(
    async (list: File[]) => {
      if (list.length === 0) return
      setTab('files')
      setBusy(true)
      setParsedAny(false)
      setFailures([])
      setRows([])
      setFiles(list.map((f) => ({ name: f.name, size: f.size, status: 'pending' })))
      const outcome = await parseFiles(list)
      setFailures(outcome.failures)
      const nextRows: Row[] = outcome.drafts.map((d, i) => ({
        key: `${i}-${d.date}-${d.source}`,
        draft: d,
        include: true,
        type: d.type,
        distance: d.distanceKm === null ? '' : String(d.distanceKm),
        rpe: d.rpe === null ? '' : String(d.rpe),
      }))
      setRows(nextRows)
      setFiles((prev) =>
        prev.map((f) => {
          const failed = outcome.failures.find((x) => x.file === f.name)
          return failed ? { ...f, status: 'error', message: failed.message } : { ...f, status: 'ok' }
        }),
      )
      setBusy(false)
      setParsedAny(true)
      if (outcome.drafts.length === 0 && outcome.failures.length === 0) {
        toast('没有解析到训练记录', 'warn')
      }
    },
    [setTab, toast],
  )

  useEffect(() => {
    if (open && initialFiles && initialFiles.length > 0) {
      void runParse(initialFiles)
    }
    if (!open) {
      setFiles([])
      setRows([])
      setFailures([])
      setParsedAny(false)
      setBusy(false)
      setManualCanSave(false)
    }
  }, [open, initialFiles, runParse])

  const preview = useMemo(
    () =>
      rows.map((row) => {
        const merged: WorkoutDraft = {
          ...row.draft,
          type: row.type,
          distanceKm: row.distance.trim() === '' ? null : Number(row.distance.replace(',', '.')),
          rpe: row.rpe === '' ? null : Number(row.rpe),
        }
        const res = finalizeDraft(merged, athlete, 'preview')
        return { row, workout: res.workout, issues: res.issues }
      }),
    [rows, athlete],
  )

  const included = preview.filter((p) => p.row.include)
  const importable = included.filter((p) => p.workout !== null)
  const blocked = included.filter((p) => p.workout === null)

  const onFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    void runParse(Array.from(fileList))
  }

  const onConfirm = () => {
    const built = included
      .map(
        (p) =>
          finalizeDraft(
            {
              ...p.row.draft,
              type: p.row.type,
              distanceKm: p.row.distance.trim() === '' ? null : Number(p.row.distance.replace(',', '.')),
              rpe: p.row.rpe === '' ? null : Number(p.row.rpe),
            },
            athlete,
          ).workout,
      )
      .filter((w): w is NonNullable<typeof w> => w !== null)
    if (built.length === 0) {
      toast('没有可导入的记录', 'warn')
      return
    }
    const res = addWorkouts(built)
    const parts = [`已导入 ${res.added} 条`]
    if (res.duplicates > 0) parts.push(`跳过重复 ${res.duplicates} 条`)
    if (res.replacedDemo > 0) parts.push(`已移除 ${res.replacedDemo} 条示例数据`)
    toast(parts.join('，'), res.added > 0 ? 'success' : 'warn')
    onClose()
  }

  if (!open) return null

  const loadDemoAndClose = () => {
    const n = loadDemo()
    if (n === 0) {
      toast('已有真实记录，示例数据仅用于空数据体验', 'warn')
      return
    }
    toast(`已载入示例数据 ${n} 条（合成，仅用于演示）`, 'info')
    onClose()
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div
        className="modal modal--wide"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
      >
        <div className="modal__panel">
          <div className="modal__head">
            <div>
              <div className="modal__title" id="import-title">
                {parsedAny ? '确认导入' : '导入跑步记录'}
              </div>
              <div className="modal__sub">
                {parsedAny ? '逐条确认后入库：可改类型与距离，取消勾选可跳过这一条。' : TAB_SUB[tab]}
              </div>
            </div>
            <span className="spacer" />
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
              <X aria-hidden />
            </button>
          </div>

          {!parsedAny ? (
            <div className="tabs" role="tablist" aria-label="导入方式">
              {TABS.map((t) => {
                const Icon = t.icon
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={`tabs__tab ${tab === t.key ? 'is-active' : ''}`}
                    onClick={() => setTab(t.key)}
                  >
                    <Icon aria-hidden />
                    {t.label}
                  </button>
                )
              })}
            </div>
          ) : null}

          <div className="modal__body">
            <input
              ref={inputRef}
              type="file"
              accept=".fit,.gpx,.tcx,.csv,.txt"
              multiple
              hidden
              onChange={(e) => onFiles(e.target.files)}
            />

            {!parsedAny && tab === 'guide' ? (
              <ImportGuide
                path={guidePath}
                onPath={setGuidePath}
                onFiles={() => inputRef.current?.click()}
                onManual={() => setTab('manual')}
                onDemo={loadDemoAndClose}
              />
            ) : null}

            {!parsedAny && tab === 'files' ? (
              <>
                <div
                  className={`drop ${over ? 'is-over' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setOver(true)
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setOver(false)
                    onFiles(e.dataTransfer.files)
                  }}
                  onClick={() => inputRef.current?.click()}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
                  }}
                >
                  <div className="drop__title">把文件拖到这里，或点击选择</div>
                  <div className="drop__hint">
                    一次可以导入多个文件；同一天、时长与距离相同的记录会自动判为重复并跳过。 GPX
                    若没有心率，请补充距离，负荷将按配速估算。
                  </div>
                  <div className="drop__actions">
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => inputRef.current?.click()}
                    >
                      <UploadCloud aria-hidden />
                      选择文件
                    </button>
                    <button type="button" className="btn" onClick={() => setTab('manual')}>
                      <ClipboardList aria-hidden />
                      没有文件，手工记
                    </button>
                  </div>
                  <div className="drop__formats">
                    <span>.FIT</span>
                    <span>.GPX</span>
                    <span>.CSV</span>
                  </div>
                </div>

                <div className="file-list">
                  {files.map((f) => (
                    <div
                      className={`file-row ${f.status === 'error' ? 'file-row--error' : f.status === 'ok' ? 'file-row--ok' : ''}`}
                      key={f.name}
                    >
                      {f.status === 'pending' ? (
                        <span className="spinner" />
                      ) : f.status === 'ok' ? (
                        <CheckCircle2 aria-hidden />
                      ) : (
                        <FileWarning aria-hidden />
                      )}
                      <span className="file-row__name">{f.name}</span>
                      <span className="file-row__status">{f.message ?? sizeLabel(f.size)}</span>
                    </div>
                  ))}
                </div>

                <div className="card card--flat card--tight" style={{ marginTop: 16 }}>
                  <div className="row" style={{ marginBottom: 8 }}>
                    <Download width={14} height={14} aria-hidden />
                    <strong style={{ fontSize: 13.5 }}>示例文件下载</strong>
                    <Chip tone="warn">合成示例</Chip>
                  </div>
                  <p className="field__hint" style={{ marginBottom: 10 }}>
                    三个文件按真实记录结构合成，分别回答「FIT 长什么样」「GPX 为什么缺心率」「表格怎么填」；
                    不是作者自采数据，也不代表任何真实跑者。
                  </p>
                  <div className="row row--wrap" style={{ gap: 8 }}>
                    <a className="btn btn--sm" href="./samples/watch-original.fit" download>
                      <FolderOpen aria-hidden />
                      手表原始记录（FIT）
                    </a>
                    <a className="btn btn--sm" href="./samples/route-only.gpx" download>
                      <FolderOpen aria-hidden />
                      只有轨迹，没有心率（GPX）
                    </a>
                    <a className="btn btn--sm" href="./samples/week-4-runs.csv" download>
                      <FolderOpen aria-hidden />
                      一周四次训练（CSV）
                    </a>
                  </div>
                </div>
              </>
            ) : null}

            {!parsedAny && tab === 'manual' ? (
              <ManualFields
                formId="import-manual-form"
                onSaved={onClose}
                onValidityChange={setManualCanSave}
                showKeepHint={guidePath === 'app-manual'}
              />
            ) : null}

            {parsedAny ? (
              <>
                <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
                  <Chip tone={importable.length > 0 ? 'good' : 'warn'}>{importable.length} 条可导入</Chip>
                  {blocked.length > 0 ? <Chip tone="risk">{blocked.length} 条需修正</Chip> : null}
                  {failures.length > 0 ? <Chip tone="warn">{failures.length} 个文件失败</Chip> : null}
                  <span className="spacer" />
                  <button
                    type="button"
                    className="btn btn--sm btn--quiet"
                    onClick={() => inputRef.current?.click()}
                  >
                    继续添加
                  </button>
                </div>

                {failures.length > 0 ? (
                  <div className="file-list" style={{ marginTop: 0 }}>
                    {failures.map((f, i) => (
                      <div className="file-row file-row--error" key={`${f.file}-${i}`}>
                        <FileWarning aria-hidden />
                        <span className="file-row__name">{f.file}</span>
                        <span className="file-row__status">{f.message}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div
                  className="table-wrap table-wrap--fade"
                  style={{ maxHeight: '46vh', overflow: 'auto' }}
                  tabIndex={0}
                  role="region"
                  aria-label="待导入记录表"
                >
                  <table className="review-table">
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: 26 }}>
                          选
                        </th>
                        <th scope="col">日期</th>
                        <th scope="col">类型</th>
                        <th scope="col">时长</th>
                        <th scope="col">距离 km</th>
                        <th scope="col">心率</th>
                        <th scope="col">RPE</th>
                        <th scope="col">依据</th>
                        <th scope="col">提示</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map(({ row, workout, issues }) => {
                        const errors = issues.filter((i) => i.level === 'error')
                        const warns = issues.filter((i) => i.level === 'warn')
                        const message = errors[0]?.message ?? warns[0]?.message ?? row.draft.warnings[0] ?? ''
                        const basis =
                          workout === null
                            ? null
                            : workout.hasHr
                              ? '心率'
                              : workout.rpe !== null
                                ? `RPE ${workout.rpe}`
                                : '配速估算'
                        return (
                          <tr key={row.key}>
                            <td>
                              <button
                                type="button"
                                className={`checkbox ${row.include ? 'is-checked' : ''}`}
                                aria-label={row.include ? '取消这条' : '选择这条'}
                                aria-pressed={row.include}
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) => (r.key === row.key ? { ...r, include: !r.include } : r)),
                                  )
                                }
                              >
                                <Check aria-hidden />
                              </button>
                            </td>
                            <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{row.draft.date}</td>
                            <td>
                              <select
                                value={row.type}
                                aria-label="训练类型"
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.key === row.key ? { ...r, type: e.target.value as WorkoutType } : r,
                                    ),
                                  )
                                }
                              >
                                {TYPES.map((t) => (
                                  <option key={t} value={t}>
                                    {TYPE_LABEL[t]}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td
                              style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--muted)' }}
                            >
                              {Math.round(row.draft.durationMin)}′
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                min={LIMITS.distanceKm[0]}
                                max={LIMITS.distanceKm[1]}
                                value={row.distance}
                                placeholder={workout?.hasHr ? '可空' : '必填'}
                                aria-label="距离（公里）"
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.key === row.key ? { ...r, distance: e.target.value } : r,
                                    ),
                                  )
                                }
                              />
                            </td>
                            <td
                              style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--muted)' }}
                            >
                              {workout?.avgHr ?? '—'}
                            </td>
                            <td>
                              <select
                                value={row.rpe}
                                aria-label="RPE（1–10）"
                                style={{ minWidth: 58 }}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((r) => (r.key === row.key ? { ...r, rpe: e.target.value } : r)),
                                  )
                                }
                              >
                                <option value="">—</option>
                                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                                  <option key={n} value={n}>
                                    {n}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td
                              style={{
                                fontSize: 12,
                                color: basis === '心率' ? 'var(--muted)' : 'var(--amber)',
                              }}
                            >
                              {basis ?? '—'}
                            </td>
                            <td
                              className={`review-table__issue ${errors.length > 0 ? 'review-table__issue--error' : ''}`}
                            >
                              {message}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="field__hint scroll-hint">左右滑动表格可查看「依据」与提示</p>
                <p className="field__hint" style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                  <Info width={13} height={13} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
                  没有心率的记录优先用 RPE 估算；不填 RPE 才按配速估算。有心率的行填 RPE
                  可用于个人校准。界面会标注「估算」，两者都没有的行不参与负荷统计。
                </p>
              </>
            ) : null}
          </div>

          {parsedAny ? (
            <div className="modal__foot">
              <span className="field__hint" style={{ marginRight: 'auto' }}>
                {busy ? '正在解析…' : `共 ${rows.length} 条解析结果`}
              </span>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={onConfirm}
                disabled={importable.length === 0}
              >
                <CheckCircle2 aria-hidden />
                导入 {included.filter((p) => p.row.include).length} 条
              </button>
            </div>
          ) : tab === 'guide' ? (
            <div className="modal__foot">
              <span className="field__hint" style={{ marginRight: 'auto' }}>
                文件在本机解析，不上传；不确定就选「手工记一笔」
              </span>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                关闭
              </button>
            </div>
          ) : (
            <div className="modal__foot">
              <span className="field__hint" style={{ marginRight: 'auto' }}>
                {busy
                  ? '正在解析…'
                  : tab === 'manual'
                    ? '只填时长也能记，但不参与负荷；补距离或 RPE 后可算'
                    : '支持多选，单文件上限 60 MB'}
              </span>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
              {tab === 'manual' ? (
                <button
                  type="submit"
                  form="import-manual-form"
                  className="btn btn--primary"
                  disabled={!manualCanSave}
                >
                  <Check aria-hidden />
                  添加
                </button>
              ) : (
                <button type="button" className="btn btn--primary" onClick={() => inputRef.current?.click()}>
                  <UploadCloud aria-hidden />
                  选择文件
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
