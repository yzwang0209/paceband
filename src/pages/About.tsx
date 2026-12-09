/** 说明：模型、指标定义、隐私、局限与免责声明 */
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Cpu,
  Database,
  Gauge,
  HeartPulse,
  Keyboard,
  Layers,
  Mountain,
  ShieldCheck,
  Timer,
  Trophy,
  Waves,
} from 'lucide-react'
import { Disclaimer } from '../components/primitives'

const TOC = [
  { id: 'what', label: '它回答什么' },
  { id: 'load', label: '三种负荷模型' },
  { id: 'gap', label: '坡度、RPE 与能量' },
  { id: 'acwr', label: 'ACWR 与争议' },
  { id: 'zones', label: '强度与解耦' },
  { id: 'predict', label: '成绩预测' },
  { id: 'data', label: '数据与隐私' },
  { id: 'limits', label: '局限' },
]

export function AboutPage({ version }: { version: string }) {
  return (
    <div className="page page--narrow">
      <div className="about-grid">
        <article className="prose">
          <h1>方法与局限</h1>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>
            配速带是一个纯前端工具：它把跑步记录变成训练负荷，再回答「下周该不该加量」。
            这一页把每个数字怎么来的写清楚，也包括它算不准的地方。
          </p>

          <h2 id="what">
            <Gauge aria-hidden />
            它回答什么
          </h2>
          <p>
            跑步 App 通常展示配速、里程和心率曲线，但这些数字不能直接比较：同样 10
            公里，慢跑与节奏跑对身体的刺激可能差一倍。 配速带把心率与时长合成为负荷点，再用「最近 7 天 / 最近
            28 天」的比值判断负荷上升得是否过快。
          </p>
          <ul>
            <li>
              做：三种 TRIMP 模型、急性/慢性负荷比与置信带、强度分布、有氧解耦、Riegel
              预测、一个明确动词的决策。
            </li>
            <li>
              不做：社交、路线地图、训练计划生成、伤病预测、医疗诊断。不存储 GPS
              坐标；只有文件缺距离时在内存里算一次，算完即丢弃。
            </li>
          </ul>

          <h2 id="load">
            <Layers aria-hidden />
            三种负荷模型
          </h2>
          <p>
            三个模型共用同一份心率区间时间，差别在于「如何给强度加权」。切换模型后所有曲线与结论同步重算。
          </p>
          <div className="formula">
            <b>Banister</b>
            {'\n'}
            ΔHR = (avgHR − HRrest) / (HRmax − HRrest){'\n'}
            TRIMP = t × ΔHR × 0.64 × e^(1.92·ΔHR) // 男{'\n'}
            TRIMP = t × ΔHR × 0.86 × e^(1.67·ΔHR) // 女{'\n\n'}
            <b>Edwards</b>
            {'\n'}
            TRIMP = Σ (minutesInZone_i × i)，i = 1..5{'\n\n'}
            <b>Lucia</b>
            {'\n'}
            TRIMP = Z1×1 + Z2×2 + Z3×3（三区聚合）
          </div>
          <p>
            Banister 的指数项会放大高强度训练；Edwards 只关心在区间里待了多久；Lucia
            最粗，适合看结构而不是总量。 三者量纲不同，<strong>不跨模型比较绝对值</strong>
            ，只比较同一模型内的相对变化。
          </p>
          <p>
            没有心率的记录按四级兜底：先看 RPE（主观用力，1–10）；没有 RPE 时用本人历史拟合「GAP 速度 →
            %HRR」；
            再没有就用设置里的阈值配速；最后才按训练类型给保守强度。界面标注负荷置信度；配速估算占比超过一半时，首页不再给加量/减量结论。
          </p>

          <h2 id="gap">
            <Mountain aria-hidden />
            坡度、RPE 与能量
          </h2>
          <div className="formula">
            GAP 速度 = 原始速度 × Cr(坡度) / Cr(0){'\n'}
            Cr 用 Minetti (2002) 跑步能耗曲线，平地 Cr(0) = 3.6 J/(kg·m){'\n\n'}
            RPE 1–10 → %HRR：通用表 40%…95%；有 ≥4 对「RPE + 心率」时改用个人回归{'\n'}
            阈值配速：%HRR ≈ 0.85 × GAP 速度 / 阈值速度{'\n\n'}
            ACSM：VO2 = 3.5 + 0.2v + 0.9vG（跑步）· 3.5 + 0.1v + 1.8vG（步行）{'\n'}
            kcal = VO2 × 体重 / 1000 × 5 × 分钟
          </div>
          <p>
            GAP 用于无心率时的配速估算、分段表和有氧解耦，避免爬坡被误判为「效率下降」。
            能量消耗按体重估算，只作展示——ACWR
            是比值，体重作为常数会在分子分母里约掉，所以体重不参与加量判断。
          </p>

          <h2 id="acwr">
            <Waves aria-hidden />
            ACWR 与争议
          </h2>
          <div className="formula">
            acute = Σ load(最近 7 天){'\n'}
            chronic = Σ load(最近 28 天) ÷ 4{'\n'}
            ACWR_rolling = acute / chronic{'\n\n'}
            EWMA_7 = α7 × load_t + (1 − α7) × EWMA_7(t−1)，α7 = 2/8{'\n'}
            EWMA_28 = α28 × load_t + (1 − α28) × EWMA_28(t−1)，α28 = 2/29
          </div>
          <p>
            主曲线用 EWMA，因为它对最近负荷更敏感；浅色虚线是 rolling 版本，用来对照算法差异。 阴影是对 28
            天窗口做 1000 次 bootstrap 得到的 95% 区间，只反映慢性负荷的抽样不确定性，不包含测量误差。
          </p>
          <ul>
            <li>样本少于 21 天不显示比值，首页先给「本次训练」解读与解锁进度；少于 28 天不画置信带。</li>
            <li>0.8–1.3 为合理区间；1.3–1.5 偏高；&gt;1.5 高风险；&lt;0.8 偏低。</li>
            <li>
              ACWR 在学术界仍有争议（滚动窗口相关性、比例指标等问题），这里把它当作一个「提醒」而不是诊断。
            </li>
          </ul>

          <h2 id="zones">
            <HeartPulse aria-hidden />
            强度分布与有氧解耦
          </h2>
          <div className="formula">
            区间（储备心率法）:{'\n'}
            Z1 50–60% · Z2 60–70% · Z3 70–80% · Z4 80–90% · Z5 90–100%{'\n\n'}
            三区聚合：低 = Z1+Z2 · 中 = Z3 · 高 = Z4+Z5{'\n'}
            极化指数 PI = (低% + 高%) − 中%（自定义指标，非文献标准）
          </div>
          <p>
            PI &gt; 20 表示两极化明显；−20…20 为金字塔；&lt; −20 说明中等强度过多，容易卡在「灰色地带」。
            这个指数是为了回答「练得对不对称」而自定义的，论文中会明确说明它不是既有文献指标。
          </p>
          <div className="formula">
            EF = 半程平均 GAP 速度 ÷ 半程平均心率{'\n'}
            decoupling = (EF_first − EF_second) / EF_first × 100%
          </div>
          <p>
            只对时长 ≥ 40 分钟、类型为轻松/长距离/节奏、且前后半程各有 ≥ 8 分钟有效采样的训练计算。 有海拔时用
            GAP 速度抵消坡度，避免起伏路线被误判为效率下降；间歇课不参与，避免结构本身造成的假漂移。 &gt; 5%
            提示有氧耐力、配速控制或补水问题，不做伤病推断。
          </p>

          <h2 id="predict">
            <Trophy aria-hidden />
            成绩预测
          </h2>
          <div className="formula">
            T2 = T1 × (D2 / D1)^1.06 // Riegel{'\n'}
            T2 = T1 × (D2 / D1)^1.10 // 保守
          </div>
          <p>
            从本人记录里挑「等效 5K 最快」的一次 4.5–10.6 km 训练作为基准，推算半马与全马。
            两个指数并列显示：耐力基础不足时 1.06 会偏乐观，两条之间的区间比单个数字更值得参考。
          </p>

          <h2 id="data">
            <Database aria-hidden />
            数据与隐私
          </h2>
          <ul>
            <li>解析全部在浏览器内完成，FIT/CSV 在 Web Worker 中跑；没有后端，没有账号，文件不上传。</li>
            <li>
              只读取时间、心率、速度、步频、海拔；坐标只在文件没有设备距离时用于内存算距离，算完即丢弃，不存储、不上传。
            </li>
            <li>结果存在本机 IndexedDB；清除浏览器数据会一并清空。换设备不会同步。</li>
            <li>示例文件与内置示例数据均为合成数据，界面与 README 明确标注，不代表任何真实跑者。</li>
          </ul>

          <h2 id="limits">
            <AlertTriangle aria-hidden />
            局限
          </h2>
          <ul>
            <li>最大心率若用 220−年龄 估算，误差可达 ±10 bpm，会直接移动所有区间边界。</li>
            <li>光学腕表心率在间歇课上有延迟，Edwards 与 Lucia 对区间边界更敏感。</li>
            <li>三模型结论可能不一致；界面只比较相对变化，不提供「唯一正确答案」。</li>
            <li>海拔受 GPS 噪声与气压漂移影响，GAP 是估算；只有总爬升时只能做平均坡度修正。</li>
            <li>RPE 是主观值，通用表只是群体平均；有 ≥4 对「RPE + 心率」才会启用个人校准。</li>
            <li>能量消耗按 ACSM 方程与体重估算，只作展示，不进入 ACWR 或加量判断。</li>
            <li>少于 28 天的记录不足以建立慢性负荷基线，此时的 ACWR 不可靠。</li>
            <li>Riegel 假设同一运动员的耐力曲线稳定，长距离比赛常被高估。</li>
          </ul>

          <div className="callout callout--risk" style={{ marginTop: 24 }}>
            <Disclaimer />
            <p style={{ marginTop: 10, marginBottom: 0, fontSize: 12.5, color: 'var(--muted)' }}>
              本工具不提供医疗诊断，也不预测伤病；出现持续疲劳、静息心率异常升高或疼痛时，请减少训练并咨询专业人士。
            </p>
          </div>

          <h2>
            <Keyboard aria-hidden />
            快捷键
          </h2>
          <ul>
            <li>
              <span className="kbd">⌘K</span> / <span className="kbd">Ctrl K</span> 搜索训练与动作
            </li>
            <li>
              <span className="kbd">Esc</span> 关闭弹层；图表聚焦后 <span className="kbd">←</span>{' '}
              <span className="kbd">→</span> 移动读数
            </li>
            <li>所有图表都可以切到「数据表」，供屏幕阅读器逐行读取</li>
          </ul>

          <p style={{ marginTop: 24, fontSize: 12, color: 'var(--muted-2)' }}>
            PaceBand v{version} · MIT License · 训练负荷算法与界面均为手写实现
          </p>
        </article>

        <aside className="about-aside">
          <div className="card card--tight">
            <div className="label" style={{ marginBottom: 10 }}>
              本页目录
            </div>
            <nav className="toc" aria-label="本页目录">
              {TOC.map((t) => (
                <a
                  key={t.id}
                  href={`#${t.id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    document.getElementById(t.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  {t.label}
                </a>
              ))}
            </nav>
          </div>
          <div className="card card--tight">
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <ShieldCheck width={15} height={15} aria-hidden />
              <strong style={{ fontSize: 13 }}>隐私</strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
              没有服务器，没有账号。文件在浏览器里解析完就留在本机；关掉网络也能用。
            </p>
          </div>
          <div className="card card--tight">
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <Cpu width={15} height={15} aria-hidden />
              <strong style={{ fontSize: 13 }}>技术</strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
              Vite + React + TypeScript；图表为手写 SVG；解析在 Web Worker；状态与记录存 IndexedDB。
            </p>
          </div>
          <div className="card card--tight">
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <BookOpen width={15} height={15} aria-hidden />
              <strong style={{ fontSize: 13 }}>文档</strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
              仓库内 docs/ 提供模型、指标、数据格式与架构说明，数字口径以文档为准。
            </p>
          </div>
          <div className="card card--tight">
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <Activity width={15} height={15} aria-hidden />
              <strong style={{ fontSize: 13 }}>范围</strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
              三种导入、三种模型、六项指标。刻意不做训练计划生成，也不做社交与路线分享。
            </p>
          </div>
          <div className="card card--tight">
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <Timer width={15} height={15} aria-hidden />
              <strong style={{ fontSize: 13 }}>版本</strong>
            </div>
            <p className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
              {version}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
