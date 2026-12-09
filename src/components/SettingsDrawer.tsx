/** 设置抽屉：运动员参数（决定心率区间与负荷），保存前跑同一套校验 */
import { useEffect, useState } from 'react'
import { Calculator, HeartPulse, Info, Save, Settings2, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { useFocusTrap } from '../lib/useFocusTrap'
import { useUI } from '../lib/ui'
import type { Athlete, Sex } from '../lib/types'
import { validateAthlete, LIMITS } from '../lib/validate'
import { clamp } from '../lib/math'
import { fmtPaceInput, parsePaceInput } from '../lib/format'
import { Chip } from './primitives'

export function SettingsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const drawerRef = useFocusTrap<HTMLElement>(open)
  const athlete = useStore((s) => s.athlete)
  const updateAthlete = useStore((s) => s.updateAthlete)
  const toast = useUI((s) => s.toast)
  const [form, setForm] = useState<Athlete>(athlete)
  const [thresholdText, setThresholdText] = useState('')

  useEffect(() => {
    if (open) {
      setForm(athlete)
      setThresholdText(fmtPaceInput(athlete.thresholdPaceSecPerKm))
    }
  }, [open, athlete])

  if (!open) return null

  const issues = validateAthlete(form)
  const threshold = thresholdText.trim() === '' ? null : parsePaceInput(thresholdText)
  const thresholdInvalid = thresholdText.trim() !== '' && threshold === null
  const hasError = issues.some((i) => i.level === 'error') || thresholdInvalid
  const set = (patch: Partial<Athlete>) => setForm((f) => ({ ...f, ...patch }))

  const save = () => {
    if (hasError) return
    updateAthlete({
      age: form.age,
      sex: form.sex,
      weightKg: form.weightKg,
      hrMax: form.hrMax,
      hrMaxSource: form.hrMaxSource,
      hrRest: form.hrRest,
      thresholdPaceSecPerKm: threshold,
    })
    toast('已保存运动员参数，全部指标已重算', 'success')
    onClose()
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside
        className="drawer"
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="drawer__head">
          <Settings2 width={17} height={17} aria-hidden />
          <div>
            <div className="drawer__title" id="settings-title">
              运动员参数
            </div>
            <div className="modal__sub">区间与负荷都基于这组数字</div>
          </div>
          <span className="spacer" />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭设置">
            <X aria-hidden />
          </button>
        </div>

        <div className="drawer__body">
          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="age">
                年龄 <span>bpm 估算用</span>
              </label>
              <input
                id="age"
                className="field__input"
                type="number"
                min={LIMITS.age[0]}
                max={LIMITS.age[1]}
                value={Number.isFinite(form.age) ? form.age : ''}
                onChange={(e) => set({ age: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="sex">
                性别 <span>Banister 系数</span>
              </label>
              <select
                id="sex"
                className="field__select"
                value={form.sex}
                onChange={(e) => set({ sex: e.target.value as Sex })}
              >
                <option value="M">男 · 0.64 / 1.92</option>
                <option value="F">女 · 0.86 / 1.67</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="hrMax">
              最大心率 <span>bpm</span>
              {form.hrMaxSource === 'estimated' ? (
                <Chip>按年龄估算</Chip>
              ) : (
                <Chip tone="cyan">手动 / 实测</Chip>
              )}
            </label>
            <div className="row" style={{ gap: 8 }}>
              <input
                id="hrMax"
                className={`field__input ${issues.some((i) => i.field === 'hrMax') ? 'field__input--invalid' : ''}`}
                type="number"
                min={LIMITS.hrMax[0]}
                max={LIMITS.hrMax[1]}
                value={Number.isFinite(form.hrMax) ? form.hrMax : ''}
                onChange={(e) => set({ hrMax: Number(e.target.value), hrMaxSource: 'manual' })}
              />
              <button
                type="button"
                className="btn"
                onClick={() => set({ hrMax: clamp(220 - form.age, 100, 230), hrMaxSource: 'estimated' })}
                title="220 − 年龄"
              >
                <Calculator aria-hidden />
                估算
              </button>
            </div>
            <p className="field__hint">
              实测优先：30 分钟全力跑最后 10 分钟的均值。220−年龄 只是群体平均，误差可达 ±10 bpm。
            </p>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="hrRest">
              静息心率 <span>bpm</span>
            </label>
            <input
              id="hrRest"
              className={`field__input ${issues.some((i) => i.field === 'hrRest') ? 'field__input--invalid' : ''}`}
              type="number"
              min={LIMITS.hrRest[0]}
              max={LIMITS.hrRest[1]}
              value={Number.isFinite(form.hrRest) ? form.hrRest : ''}
              onChange={(e) => set({ hrRest: Number(e.target.value) })}
            />
            <p className="field__hint">连续 3 天晨起均值。它决定储备心率，进而改变所有区间边界。</p>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="weight">
              体重 <span>kg · 可选</span>
            </label>
            <input
              id="weight"
              className="field__input"
              type="number"
              step="0.1"
              value={form.weightKg ?? ''}
              placeholder="不填不影响计算"
              onChange={(e) => set({ weightKg: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <p className="field__hint">用于估算能量消耗（kcal）；不影响 TRIMP 或 ACWR。</p>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="threshold">
              阈值配速 <span>mm:ss /km · 可选</span>
            </label>
            <input
              id="threshold"
              className={`field__input ${thresholdInvalid ? 'field__input--invalid' : ''}`}
              type="text"
              inputMode="numeric"
              placeholder="5:00"
              value={thresholdText}
              onChange={(e) => setThresholdText(e.target.value)}
            />
            <p className="field__hint">约能坚持 1 小时的配速。填了以后，无心率记录可用它估算强度。</p>
            {thresholdInvalid ? <p className="field__error">格式如 5:00（2:30–15:00）</p> : null}
          </div>

          <div className="pi-note" style={{ marginTop: 4 }}>
            <HeartPulse aria-hidden />
            <span>
              区间按储备心率法：Z1 50–60%、Z2 60–70%、Z3 70–80%、Z4 80–90%、Z5 90–100%； 当前区间为{' '}
              <strong>{Math.round(form.hrRest + (form.hrMax - form.hrRest) * 0.6)}</strong> bpm 起进入 Z2。
            </span>
          </div>

          {issues.length > 0 ? (
            <ul style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {issues.map((i, idx) => (
                <li key={idx} className={i.level === 'error' ? 'field__error' : 'field__hint'}>
                  {i.message}
                </li>
              ))}
            </ul>
          ) : null}

          <p className="field__hint" style={{ marginTop: 16, display: 'flex', gap: 6 }}>
            <Info width={13} height={13} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
            参数只存在本机 IndexedDB，不上传；清除浏览器数据会一并清空。
          </p>
        </div>

        <div className="drawer__foot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn--primary" onClick={save} disabled={hasError}>
            <Save aria-hidden />
            保存并重算
          </button>
        </div>
      </aside>
    </>
  )
}
