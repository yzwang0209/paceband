/** 右下角提示 */
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { useUI } from '../lib/ui'

export function Toaster() {
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismiss)

  if (toasts.length === 0) return null

  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'warn'
              ? AlertTriangle
              : t.tone === 'error'
                ? XCircle
                : Info
        return (
          <div key={t.id} className={`toast toast--${t.tone}`} onClick={() => dismiss(t.id)}>
            <Icon aria-hidden />
            <span>{t.text}</span>
          </div>
        )
      })}
    </div>
  )
}
