# 配速带 PaceBand

[![CI](https://github.com/yzwang0209/paceband/actions/workflows/ci.yml/badge.svg)](https://github.com/yzwang0209/paceband/actions/workflows/ci.yml)
[![Deploy](https://github.com/yzwang0209/paceband/actions/workflows/deploy.yml/badge.svg)](https://github.com/yzwang0209/paceband/actions/workflows/deploy.yml)

> 导入跑步记录，算出「这一周你到底累不累」，并给出下周该加量、维持还是减量的理由。

![今日](docs/screenshots/today.png)

跑步 App 都在展示配速和里程，但同样 10 公里，慢跑与节奏跑对身体的刺激可能差一倍。配速带把**心率、时长、强度**合成为可比较的训练负荷，用急性/慢性负荷比（ACWR）与强度分布回答一个具体问题：

> **现在加量，会不会过量？**

纯前端，无账号、无后端，导入的文件不离开浏览器。

**在线 Demo**：<https://yzwang0209.github.io/paceband/>

**第一次用**：看 [使用手册](docs/使用手册.md)（5 分钟，从导入到看懂结论）。

---

## 它不是什么

- 不是跑步社交，不做路线分享，不上传轨迹
- 不生成训练计划，只给方向（加量 / 维持 / 减量）与理由
- 不做医疗诊断，不预测伤病

## 功能

| 模块 | 内容                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 导入 | 按「你用什么记录」引导：手表导 FIT / TCX、App 导 GPX、Keep/Nike 手工记一笔；FIT / GPX / TCX / CSV 多文件拖拽；重复记录自动识别；无心率行可补 RPE |
| 负荷 | Banister / Edwards / Lucia 三种 TRIMP，可随时切换；三种模型的当前 ACWR 与相关性并列对比；心率 / RPE / 个人回归 / 阈值配速 / 类型兜底与置信度     |
| 坡度 | 读 FIT / GPX / TCX 海拔，按 Minetti 曲线算 GAP；无心率时的配速估算、分段与解耦都用等效平地速度                                                   |
| 比率 | EWMA 主曲线 + rolling 对照 + 对 28 天窗口做 1000 次 bootstrap 的 95% 区间                                                                        |
| 强度 | 五区时间（Karvonen）、三区堆叠、自定义极化指数                                                                                                   |
| 单次 | 每公里配速/GAP/心率、分段表、有氧解耦（Pa:HR drift）、按体重估算能量                                                                             |
| 首练 | 记录不足 21 天时，首页先给「本次训练」解读、一键 RPE 与 1/7/21/28 天解锁进度                                                                     |
| 预测 | Riegel 1.06 与保守 1.10 并列，不假装精确                                                                                                         |
| 记录 | 筛选、搜索、批量删除（二次确认）、手工录入、CSV 导出                                                                                             |
| 决策 | 一个动词 + 一句理由 + 三条依据 + 一条可执行建议；估算占比过高、近 7 天无训练或记录天数不足时明确说「数据不足」                                   |

### 截图

| 导入引导：按记录方式选一条路                   |
| ---------------------------------------------- |
| ![导入引导](docs/screenshots/import-guide.png) |

| 负荷                               | 单次                                  |
| ---------------------------------- | ------------------------------------- |
| ![负荷](docs/screenshots/load.png) | ![单次](docs/screenshots/workout.png) |

| 记录                                  | 移动端                                 |
| ------------------------------------- | -------------------------------------- |
| ![记录](docs/screenshots/records.png) | ![移动端](docs/screenshots/mobile.png) |

---

## 快速开始（从 GitHub 到浏览器）

只需要 **Node.js 20.19+（或 22.12+）** 和 git；不需要数据库、环境变量或后端。

```bash
# 1. 克隆仓库（在 GitHub 仓库页点 Code → HTTPS 复制地址）
git clone https://github.com/yzwang0209/paceband.git
cd paceband

# 2. 安装依赖，首次约 1 分钟
npm install

# 3. 启动开发服务器
npm run dev
```

终端出现 `Local: http://localhost:5173/` 后，在浏览器打开这个地址。

第一次打开没有数据，可以：

1. 点「先看示例（30 秒）」，用 12 周合成数据看完整分析；
2. 点「导入记录」，按你的记录方式选一条路（手表 / 手机 App / 没有记录），面板里写了从哪导出、导出哪一种；
3. 有文件就直接拖进页面，支持 `.fit` `.gpx` `.tcx` `.csv`，可多选。

**生产版本**：

```bash
npm run build
npm run preview     # http://localhost:4173
```

其他命令：`npm test`（185 个公开测试 + 7 个本地真机夹具，夹具缺失时自动跳过）、`npm run test:coverage`（分层门槛：逻辑 88%，页面 65%，组件 60%）、`npm run test:e2e`（Playwright，含 axe 可访问性扫描）、`npm run lint`（ESLint）、`npm run format`（Prettier）、`npm run format:check`（CI 强制）、`npm run check:contrast`（对比度门槛）、`npm run samples`（重新生成示例文件）。

**启动不顺利**：

| 现象                     | 处理                                                            |
| ------------------------ | --------------------------------------------------------------- |
| `npm` 不是内部或外部命令 | 没装 Node.js，去 [nodejs.org](https://nodejs.org) 装 LTS 版     |
| 提示 Node 版本过低       | Vite 7 要求 20.19+ 或 22.12+，升级后重试                        |
| 5173 端口被占用          | `npm run dev -- --port 5174`                                    |
| `npm install` 很慢       | `npm config set registry https://registry.npmmirror.com` 后重试 |
| 不想装 git               | 仓库页点 Code → Download ZIP，解压后从第 2 步开始               |

> 导出路径以 2026-11 版本菜单为准，只写已实测的品牌；找不到入口时一律落到「手工记一笔」，不编步骤。

### 示例数据声明

`public/samples/` 下的三个文件与「载入示例数据」生成的 12 周记录，都是**按真实记录结构合成的演示数据**，不是作者自采数据，也不代表任何真实跑者。界面顶部、导入面板与 README 均有标注；导入真实记录时示例数据会自动退出，顶栏「仅清除示例」不会删除你的记录。

---

## 算法口径（完整定义见 `docs/`）

```
ΔHR = (avgHR − HRrest) / (HRmax − HRrest)
Banister  TRIMP = t × ΔHR × 0.64 × e^(1.92·ΔHR)      // 男
                = t × ΔHR × 0.86 × e^(1.67·ΔHR)      // 女
Edwards   TRIMP = Σ(minutesInZone_i × i), i = 1..5
Lucia     TRIMP = Z1×1 + Z2×2 + Z3×3

acute   = Σ load(7d)
chronic = Σ load(28d) / 4
EWMA_7  = α7·load_t + (1−α7)·EWMA_7(t−1),  α7 = 2/8
EWMA_28 = α28·load_t + (1−α28)·EWMA_28(t−1), α28 = 2/29

PI = (低强度% + 高强度%) − 中等强度%
decoupling = (EF_first − EF_second) / EF_first × 100%
Riegel: T2 = T1 × (D2/D1)^1.06

GAP 速度 = 原始速度 × Cr(坡度) / Cr(0)
Cr(i) = 155.4i⁵ − 30.4i⁴ − 43.3i³ + 46.3i² + 19.5i + 3.6   // Minetti 2002
sRPE = RPE(1–10) × 分钟
VO2 = 3.5 + 0.2v + 0.9vG（跑步）· kcal = VO2 × 体重 / 1000 × 5 × 分钟
```

决策规则：

| ACWR      | 结论                                         |
| --------- | -------------------------------------------- |
| > 1.5     | 减量（总量 −20%~30%）                        |
| 1.3 – 1.5 | 维持（不加量，保 1 天完全休息）              |
| 0.8 – 1.3 | 维持；若中强度过多或无质量课，给结构调整建议 |
| < 0.8     | 加量（+10%，只加 Z2 时长）                   |

叠加修正：单调性 > 2.0 插入休息日；解耦 > 5% 降低长距离配速；中强度 > 85% 且无质量课加入一次节奏跑。

> 少于 21 天不显示 ACWR：首页先给「本次训练」解读与解锁进度；少于 28 天不画置信带。这是刻意的：样本不足时的比值不可靠。
> 近 28 天**配速估算**负荷占比 > 50% 时也不给加量/减量，改为「数据不足」——补心率或 RPE 比给一个假精确的结论更有用。RPE 占比高只加提示，不压结论。

无心率时的四级兜底：

```
RPE（1–10） > 个人 GAP 配速回归 > 阈值配速 > 按类型兜底
```

RPE 会通过个人校准或通用表映射成 %HRR，再走 TRIMP；sRPE 只作展示，避免与 TRIMP 量纲混用。

## 数据与隐私

- 解析全部在浏览器内完成，FIT/CSV 在 Web Worker，GPX/TCX 在主线程；**没有后端，没有账号，文件不上传**
- 只读取时间、心率、速度、步频、海拔；坐标只在文件没有设备距离时用于内存算距离，算完即丢弃，不存储、不上传
- 记录存本机 IndexedDB；清除浏览器数据会一并清空
- 无心率记录按 RPE / 个人 GAP 回归 / 阈值配速 / 类型四级兜底，界面标注置信度；估算占比过高时不给加量结论
- 能量消耗按体重估算，只作展示：ACWR 是比值，体重作为常数会在分子分母里约掉，不参与加量判断

## 项目结构

```
paceband/
├─ src/
│  ├─ lib/
│  │  ├─ types.ts        # 领域模型（缺失值一律 null）
│  │  ├─ load.ts         # 三种 TRIMP + 强度估算 + 置信度
│  │  ├─ gap.ts          # 海拔平滑、爬升、GAP 坡度修正
│  │  ├─ rpe.ts          # RPE 表、个人校准、sRPE
│  │  ├─ energy.ts       # ACSM 能量估算（只展示）
│  │  ├─ acwr.ts         # EWMA / rolling / bootstrap
│  │  ├─ zones.ts        # 心率区间与极化指数
│  │  ├─ decoupling.ts   # 有氧解耦
│  │  ├─ splits.ts       # 每公里分段
│  │  ├─ predict.ts      # Riegel
│  │  ├─ decide.ts       # 决策规则
│  │  ├─ series.ts       # 一次算出全部派生指标
│  │  ├─ validate.ts     # 字段校验（导入/录入/设置共用）
│  │  ├─ parse/          # FIT / GPX / TCX / CSV + Worker
│  │  └─ store.ts        # Zustand + IndexedDB
│  ├─ components/        # 手写 SVG 图表与交互组件
│  ├─ pages/             # 今日 / 负荷 / 单次 / 记录 / 说明
│  └─ styles/            # tokens / base / app
├─ public/samples/       # 3 个示例文件（合成）
├─ tests/                # 185 个公开测试 + 7 个本地夹具（缺失时跳过）
└─ docs/                 # 架构、模型、指标、数据格式、使用手册
```

## 已知局限

- 最大心率用 220−年龄 估算时误差可达 ±10 bpm，会直接移动所有区间边界
- 光学腕表心率在间歇课上有延迟，Edwards / Lucia 对区间边界更敏感
- ACWR 本身有学术争议，本工具把它当提醒而非诊断
- GPX 不含心率与设备距离时，优先用坐标估算并标注「可能偏低」；坐标也没有才需要手工补一次距离
- 部分手机 App 导出的 TCX 轨迹点时间可能是 1970 占位值；解析器会用 Activity/Id 或 Lap@StartTime 校正并忽略无效点
- 海拔受 GPS 噪声与气压漂移影响，GAP 是估算；只有总爬升时只能做平均坡度修正
- RPE 是主观值，通用表只是群体平均；有 ≥4 对「RPE + 心率」才会启用个人校准
- 能量消耗按 ACSM 方程与体重估算，只作展示，不进入 ACWR
- Riegel 会高估长距离成绩，所以同时给出保守指数
- Edwards 用 Karvonen `%HRR` 五区，而不是原始定义的 `%HRmax` 五区；两种口径在静息心率偏高时会给出不同的区间时间
- ACWR 的 `0.8 / 1.3 / 1.5` 阈值与「至少 8 天有记录」门槛是经验规则；结论未经教练或运动医学复核，也没有真实用户研究
- 数据只在本地计算，但结论不构成医疗建议；有伤病史请先咨询专业人士

## 文档

- [使用手册](docs/使用手册.md)
- [架构](docs/architecture.md)
- [实现注意点](docs/实现注意点.md)
- [三种负荷模型](docs/models.md)
- [指标定义（ACWR / 单调性 / 解耦 / 极化指数）](docs/metrics.md)
- [数据格式与字段校验](docs/data-format.md)
- [变更日志](CHANGELOG.md)

## License

MIT。示例数据单独声明为合成演示数据，不随 MIT 授权用于任何「真实训练记录」的表述。

---

_本工具用于训练负荷参考，不构成医疗建议，也不能替代教练。若出现胸痛、眩晕或持续疲劳，请停止训练并就医。_
