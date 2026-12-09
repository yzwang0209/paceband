import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, Command, Gauge, List, Settings2, Sparkles, UploadCloud } from 'lucide-react'
import { useRoute, ROUTE_PATH, type Route } from './lib/router'
import { useAnalysis } from './lib/useAnalysis'
import { useStore, isDemoNote } from './lib/store'
import { useUI } from './lib/ui'
import { weekRange, todayKey } from './lib/date'
import { weekLabel } from './lib/date'
import { Brand } from './components/Brand'
import { ModelSwitch } from './components/WeekCard'
import { ImportDialog } from './components/ImportDialog'
import { SettingsDrawer } from './components/SettingsDrawer'
import { CommandPalette } from './components/CommandPalette'
import { Toaster } from './components/Toast'
import { TodayPage } from './pages/Today'
import { LoadPage } from './pages/Load'
import { RecordsPage } from './pages/Records'
import { WorkoutPage } from './pages/Workout'
import { AboutPage } from './pages/About'
import { VERSION } from './lib/version'

const NAV: { route: Route['name']; label: string; href: string; icon: typeof Gauge }[] = [
  { route: 'today', label: '今日', href: ROUTE_PATH.today, icon: Gauge },
  { route: 'load', label: '负荷', href: ROUTE_PATH.load, icon: BarChart3 },
  { route: 'records', label: '记录', href: ROUTE_PATH.records, icon: List },
  { route: 'about', label: '说明', href: ROUTE_PATH.about, icon: BookOpen },
]

export function App() {
  const [route, navigate] = useRoute()
  const analysis = useAnalysis()
  const athlete = useStore((s) => s.athlete)
  const workouts = useStore((s) => s.workouts)
  const hasHydrated = useStore((s) => s.hasHydrated)
  const setModel = useStore((s) => s.setModel)
  const removeDemoWorkouts = useStore((s) => s.removeDemoWorkouts)
  const demoCount = workouts.filter(isDemoNote).length
  const realCount = workouts.length - demoCount
  const isDemo = demoCount > 0

  const ui = useUI()
  const [pending, setPending] = useState<File[] | null>(null)
  const [dragging, setDragging] = useState(false)

  const wr = weekRange(todayKey())
  const week = weekLabel(wr.start, wr.end)

  const routeKey = route.name === 'workout' ? `workout:${route.id}` : route.name

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [routeKey])

  useEffect(() => {
    const titles: Record<Route['name'], string> = {
      today: '今日',
      load: '负荷',
      records: '记录',
      workout: '单次',
      about: '说明',
    }
    document.title = `配速带 PaceBand · ${titles[route.name]}`
  }, [route])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        ui.setSearch(!ui.searchOpen)
      }
      if (e.key === 'Escape') {
        ui.setSearch(false)
        ui.closeSettings()
        ui.closeImport()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ui])

  useEffect(() => {
    let depth = 0
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      depth++
      setDragging(true)
    }
    const onLeave = () => {
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const onDrop = (e: DragEvent) => {
      e.preventDefault()
      depth = 0
      setDragging(false)
      const files = e.dataTransfer?.files
      if (!files || files.length === 0) return
      setPending(Array.from(files))
      ui.openImport()
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [ui])

  const closeImport = () => {
    ui.closeImport()
    setPending(null)
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        跳到主要内容
      </a>

      <header className="topbar">
        <div className="topbar__inner">
          <Brand href={ROUTE_PATH.today} />
          <div className="topbar__meta">
            <span className="topbar__week">{week}</span>
            <span className="topbar__tag">
              {analysis.coverage.observedDays > 0
                ? `${analysis.coverage.observedDays} 天有记录 · 本地存储`
                : '本地存储 · 无需账号'}
            </span>
          </div>

          <nav className="nav" aria-label="主导航">
            {NAV.map((item) => {
              const active =
                route.name === item.route || (item.route === 'records' && route.name === 'workout')
              return (
                <a
                  key={item.route}
                  className={`nav__link ${active ? 'is-active' : ''}`}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                >
                  <item.icon aria-hidden />
                  <span>{item.label}</span>
                </a>
              )
            })}
          </nav>

          <div className="topbar__model">
            <ModelSwitch value={athlete.model} onChange={setModel} />
          </div>

          <div className="topbar__actions">
            <button
              type="button"
              className="icon-btn"
              aria-label="搜索（⌘K）"
              title="搜索（⌘K）"
              onClick={() => ui.setSearch(true)}
            >
              <Command aria-hidden />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="运动员参数"
              title="运动员参数"
              onClick={() => ui.openSettings()}
            >
              <Settings2 aria-hidden />
            </button>
            <button
              type="button"
              className="btn"
              aria-label="导入记录"
              title="导入记录"
              onClick={() => ui.openImport('guide')}
            >
              <UploadCloud aria-hidden />
              <span className="hide-xs">导入记录</span>
              <span className="show-xs">导入</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main" id="main">
        {isDemo ? (
          <div className="page" style={{ paddingBottom: 0 }}>
            <div className="demo-bar">
              <Sparkles aria-hidden />
              <span>
                <strong>示例数据</strong>
                {realCount > 0
                  ? ` + 你的记录（${realCount} 条） · 示例仅用于演示；清除只删示例，不会动你的记录。`
                  : ' · 12 周合成记录，仅用于演示分析流程；不是作者自采数据。真实使用请导入自己的文件。'}
              </span>
              <div className="demo-bar__actions">
                <button type="button" className="btn btn--sm" onClick={() => ui.openImport('guide')}>
                  导入我的记录
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--quiet"
                  onClick={() => {
                    const n = removeDemoWorkouts()
                    ui.toast(`已移除 ${n} 条示例数据${realCount > 0 ? '，你的记录已保留' : ''}`, 'success')
                  }}
                >
                  仅清除示例
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {!hasHydrated ? (
          <div className="page">
            <div
              className="card"
              style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 420, margin: '80px auto' }}
            >
              <span className="spinner" />
              <span style={{ fontSize: 13.5, color: 'var(--muted)' }}>正在读取本机记录…</span>
            </div>
          </div>
        ) : null}

        {hasHydrated && route.name === 'today' ? (
          <TodayPage analysis={analysis} navigate={navigate} isDemo={isDemo} />
        ) : null}
        {hasHydrated && route.name === 'load' ? <LoadPage analysis={analysis} /> : null}
        {hasHydrated && route.name === 'records' ? (
          <RecordsPage analysis={analysis} navigate={navigate} zone={route.zone} />
        ) : null}
        {hasHydrated && route.name === 'workout' ? (
          <WorkoutPage analysis={analysis} id={route.id} navigate={navigate} />
        ) : null}
        {hasHydrated && route.name === 'about' ? <AboutPage version={VERSION} /> : null}
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <span>配速带 PaceBand v{VERSION}</span>
          <span className="footer__dot" />
          <span>纯前端 · 文件不离开浏览器 · MIT License</span>
          <span className="footer__dot" />
          <span>本工具用于训练负荷参考，不构成医疗建议</span>
          <span className="spacer" />
          <span className="mono">
            HRmax {athlete.hrMax} · HRrest {athlete.hrRest}
          </span>
        </div>
      </footer>

      <ImportDialog open={ui.importOpen} onClose={closeImport} initialFiles={pending} />
      <SettingsDrawer open={ui.settingsOpen} onClose={ui.closeSettings} />
      <CommandPalette open={ui.searchOpen} onClose={() => ui.setSearch(false)} navigate={navigate} />
      <Toaster />

      {dragging ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 300,
            background: 'rgba(11,17,25,.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              border: '1px dashed var(--cyan)',
              borderRadius: 4,
              padding: '48px 64px',
              textAlign: 'center',
              background: 'rgba(88,199,224,.06)',
            }}
          >
            <UploadCloud
              width={28}
              height={28}
              aria-hidden
              style={{ margin: '0 auto 10px', color: 'var(--cyan)' }}
            />
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>松手开始解析</div>
            <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 6 }}>
              FIT / GPX / TCX / CSV · 支持多文件
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
