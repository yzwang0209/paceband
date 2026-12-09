/**
 * 手工录入：给没有文件的人一条最小可用路径
 *
 * 拆成两层：
 * - ManualFields：只有表单，可嵌进导入面板的「手工记一笔」页签
 * - ManualEntry：记录页用的弹窗外壳
 */
import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import type { WorkoutType } from '../lib/types'
import { finalizeDraft, type WorkoutDraft } from '../lib/parse/normalize'
import { useStore } from '../lib/store'
import { useUI } from '../lib/ui'
import { TYPE_LABEL } from '../lib/format'
import { todayKey } from '../lib/date'
import { analyzeWorkout, buildLoadContext } from '../lib/load'
import { rpeLabel } from '../lib/rpe'

const TYPES: WorkoutType[] = ['easy', 'long', 'tempo', 'interval', 'race', 'other']

export interface ManualFieldsHandle {
  canSave: boolean
}

/**
 * 表单本体。保存按钮放在外层（用 form={formId} 关联），
 * 这样导入面板与记录页弹窗都能复用同一个底部操作条。
 */
export function ManualFields({
  formId,
  onSaved,
  onValidityChange,
  showKeepHint = false,
}: {
  formId: string
  onSaved: () => void
  onValidityChange?: (canSave: boolean) => void
  /** 从 Keep / Nike 路径进来时，提示照抄哪几个数字 */
  showKeepHint?: boolean
}) {
  const athlete = useStore((s) => s.athlete)
  const addWorkouts = useStore((s) => s.addWorkouts)
  const toast = useUI((s) => s.toast)

  const [date, setDate] = useState(todayKey())
  const [type, setType] = useState<WorkoutType>('easy')
  const [duration, setDuration] = useState('')
  const [distance, setDistance] = useState('')
  const [avgHr, setAvgHr] = useState('')
  const [maxHr, setMaxHr] = useState('')
  const [rpe, setRpe] = useState('')
  const [elevation, setElevation] = useState('')

  const draft: WorkoutDraft = {
    date,
    startAt: null,
    type,
    durationMin: Number(duration),
    distanceKm: distance.trim() === '' ? null : Number(distance.replace(',', '.')),
    avgHr: avgHr.trim() === '' ? null : Number(avgHr),
    maxHr: maxHr.trim() === '' ? null : Number(maxHr),
    samples: null,
    source: 'manual',
    title: null,
    note: '手工录入',
    warnings: [],
    rpe: rpe === '' ? null : Number(rpe),
    elevationGainM: elevation.trim() === '' ? null : Number(elevation.replace(',', '.')),
  }
  const { workout, issues: rawIssues } = finalizeDraft(draft, athlete, 'manual-preview')
  // 还没开始填就不要报错：空表单直接标红「时长需在 1–1440 之间」会让人以为自己做错了
  const issues = duration.trim() === '' ? [] : rawIssues
  const errors = issues.filter((i) => i.level === 'error')
  const canSave = workout !== null && duration.trim() !== '' && Number(duration) > 0
  const previewLoad = workout
    ? analyzeWorkout(workout, buildLoadContext(useStore.getState().workouts, athlete), athlete.model).load
    : null

  // 用 ref 持有回调，避免父组件每次渲染都触发 effect
  const cbRef = useRef(onValidityChange)
  cbRef.current = onValidityChange
  useEffect(() => {
    cbRef.current?.(canSave)
  }, [canSave])

  return (
    <form
      id={formId}
      onSubmit={(e) => {
        e.preventDefault()
        if (!workout) return
        const res = addWorkouts([workout])
        const msg =
          res.added > 0
            ? `已添加 1 条记录${res.replacedDemo > 0 ? `，并移除 ${res.replacedDemo} 条示例数据` : ''}`
            : '这条记录与已有数据重复，已跳过'
        toast(msg, res.added > 0 ? 'success' : 'warn')
        onSaved()
      }}
    >
      {showKeepHint ? (
        <p className="field__hint" style={{ marginBottom: 14, display: 'flex', gap: 6 }}>
          <span aria-hidden style={{ color: 'var(--cyan)' }}>
            ↳
          </span>
          照着 Keep 的跑步详情页填：日期、时长必填；距离和平均心率有就填，没有也能记。
        </p>
      ) : null}

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="m-date">
            日期
          </label>
          <input
            id="m-date"
            className="field__input"
            type="date"
            value={date}
            max={todayKey()}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-type">
            类型
          </label>
          <select
            id="m-type"
            className="field__select"
            value={type}
            onChange={(e) => setType(e.target.value as WorkoutType)}
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="m-dur">
            时长 <span>分钟</span>
          </label>
          <input
            id="m-dur"
            className={`field__input ${errors.some((e) => e.field === 'durationMin') ? 'field__input--invalid' : ''}`}
            type="number"
            min={1}
            inputMode="decimal"
            placeholder="45"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-dist">
            距离 <span>公里 · 可空</span>
          </label>
          <input
            id="m-dist"
            className="field__input"
            type="number"
            step="0.01"
            min={0}
            placeholder="8.42"
            value={distance}
            onChange={(e) => setDistance(e.target.value)}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="m-hr">
            平均心率 <span>bpm · 可空</span>
          </label>
          <input
            id="m-hr"
            className="field__input"
            type="number"
            min={30}
            max={240}
            placeholder="152"
            value={avgHr}
            onChange={(e) => setAvgHr(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-max">
            最大心率 <span>bpm · 可空</span>
          </label>
          <input
            id="m-max"
            className="field__input"
            type="number"
            min={30}
            max={250}
            placeholder="171"
            value={maxHr}
            onChange={(e) => setMaxHr(e.target.value)}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="m-rpe">
            RPE <span>1–10 · 可空</span>
          </label>
          <select id="m-rpe" className="field__select" value={rpe} onChange={(e) => setRpe(e.target.value)}>
            <option value="">不填</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} · {rpeLabel(n)}
              </option>
            ))}
          </select>
          <p className="field__hint">没有心率时优先用它，比配速估算可靠。</p>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-elev">
            爬升 <span>米 · 可空</span>
          </label>
          <input
            id="m-elev"
            className="field__input"
            type="number"
            min={0}
            step="1"
            placeholder="50"
            value={elevation}
            onChange={(e) => setElevation(e.target.value)}
          />
          <p className="field__hint">有爬升时填，用于坡度修正与能量估算。</p>
        </div>
      </div>

      {issues.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {issues.slice(0, 4).map((i, idx) => (
            <p key={idx} className={i.level === 'error' ? 'field__error' : 'field__hint'}>
              {i.message}
            </p>
          ))}
        </div>
      ) : (
        <p className="field__hint">
          {workout?.hasHr
            ? '将按心率计算负荷。'
            : workout !== null && workout.rpe !== null
              ? `无心率：按 RPE ${workout.rpe}（${rpeLabel(workout.rpe)}）估算强度，负荷约 ${previewLoad === null ? '—' : Math.round(previewLoad)} 点。`
              : workout?.distanceKm
                ? `无心率：按配速估算强度，负荷约 ${previewLoad === null ? '—' : Math.round(previewLoad)} 点。`
                : '只记录时长，不参与负荷。'}
        </p>
      )}
    </form>
  )
}

export function ManualEntry({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [canSave, setCanSave] = useState(false)

  useEffect(() => {
    if (open) setCanSave(false)
  }, [open])

  if (!open) return null

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="manual-title">
        <div className="modal__panel">
          <div className="modal__head">
            <div>
              <div className="modal__title" id="manual-title">
                手工添加一次训练
              </div>
              <div className="modal__sub">没有导出文件时用；没有心率就填距离，负荷会按配速估算</div>
            </div>
            <span className="spacer" />
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
              <X aria-hidden />
            </button>
          </div>

          <div className="modal__body">
            <ManualFields formId="manual-form-page" onSaved={onClose} onValidityChange={setCanSave} />
          </div>

          <div className="modal__foot">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" form="manual-form-page" className="btn btn--primary" disabled={!canSave}>
              <Check aria-hidden />
              添加
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
