# 数据格式与字段校验

## 1. Workout（库内唯一形态）

| 字段             | 类型           | 允许为空 | 规则                                                    |
| ---------------- | -------------- | -------- | ------------------------------------------------------- |
| `id`             | string         | 否       | UUID；导入时生成                                        |
| `date`           | string         | 否       | 本地日历日 `YYYY-MM-DD`；不能晚于今天，不能早于 10 年前 |
| `startAt`        | string \| null | 是       | ISO 时间戳；仅用于排序与展示起跑时间                    |
| `type`           | enum           | 否       | `easy / long / tempo / interval / race / other`         |
| `durationMin`    | number         | 否       | 1–1440 分钟；> 600 给警告                               |
| `distanceKm`     | number \| null | 是       | 0–400 km；`null` 表示未知，**不用 0 代替**              |
| `avgHr`          | number \| null | 是       | 30–240 bpm；高于设定 HRmax 给警告                       |
| `maxHr`          | number \| null | 是       | 30–250 bpm；小于平均心率给警告                          |
| `samples`        | array \| null  | 是       | 按 `t` 升序；详见下                                     |
| `source`         | enum           | 否       | `fit / gpx / tcx / csv / manual`                        |
| `hasHr`          | boolean        | 否       | 必须等于 `avgHr !== null`，否则视为内部错误             |
| `loadBasis`      | enum           | 否       | `hr / rpe / pace / none`，由数据可用性推导              |
| `rpe`            | number \| null | 是       | CR10 主观用力，1–10 的整数；无心率时优先于配速估算      |
| `elevationGainM` | number \| null | 是       | 总爬升（米），0–10000；有采样海拔时由采样计算           |
| `title`          | string \| null | 是       | 文件里的活动名                                          |
| `note`           | string \| null | 是       | 解析警告、示例标记、手工录入标记                        |
| `importedAt`     | string         | 否       | ISO 导入时间                                            |

采样点：

| 字段       | 类型           | 说明                                                   |
| ---------- | -------------- | ------------------------------------------------------ |
| `t`        | number         | 自起跑起的秒数，导入后归零；乱序或负值整条拒绝         |
| `hr`       | number \| null | 20–250，越界置 null                                    |
| `speed`    | number \| null | m/s，0–12.5（45 km/h），越界置 null                    |
| `cadence`  | number \| null | 步/分，0–260                                           |
| `altitude` | number \| null | 海拔（米），-500–9000；用于 GAP 与爬升，不涉及位置隐私 |

采样时间间隔 > 60 秒时按 60 秒计（防止丢点造成虚假权重）。

## 2. Athlete

| 字段                    | 类型           | 规则                                                          |
| ----------------------- | -------------- | ------------------------------------------------------------- |
| `age`                   | number         | 10–100                                                        |
| `sex`                   | `M` \| `F`     | 决定 Banister 系数                                            |
| `weightKg`              | number \| null | 30–200；用于能量估算，不参与 TRIMP / ACWR                     |
| `hrMax`                 | number         | 100–230；`hrMax − hrRest` 必须 ≥ 40                           |
| `hrMaxSource`           | enum           | `estimated / manual / measured`                               |
| `hrRest`                | number         | 30–100                                                        |
| `model`                 | enum           | `banister / edwards / lucia`                                  |
| `thresholdPaceSecPerKm` | number \| null | 150–900 秒/公里（2:30–15:00）；无心率且无个人回归时的强度锚点 |

修改年龄时，若 `hrMaxSource = estimated` 则自动更新 `hrMax = 220 − age`；手动改 HRmax 会把来源置为 `manual`。

## 3. FIT

依赖 `fit-file-parser`（v6，ESM，浏览器可用）。字段优先级：

| 目标     | 优先级                                                                             |
| -------- | ---------------------------------------------------------------------------------- |
| 时长     | `session.total_timer_time`（秒）> `session.total_elapsed_time` > 采样时间跨度      |
| 距离     | `session.total_distance`（米）> 最后一个 `record.distance`                         |
| 平均心率 | `session.avg_heart_rate` > 采样时间加权均值                                        |
| 最大心率 | `session.max_heart_rate` > 采样最大值                                              |
| 爬升     | `session.total_ascent`（米）> 采样海拔累计                                         |
| 采样     | `record.timestamp / heart_rate / speed / cadence / altitude`，10 秒或 1 秒粒度均可 |
| 类型     | `session.sport = running` → 跑步；其他运动按 `other` 导入并警告                    |

- 坐标（`position_lat/long`）默认不读取；只有文件缺少设备距离时才用于内存距离兜底，算完即丢弃，不写入 Workout、不上传。海拔（`altitude` / `enhanced_altitude`）读取，用于 GAP。
- 多次运动会话只导入第一段，并给出警告。
- 时长 < 1 分钟视为无效文件。

## 4. GPX

用 `DOMParser` 解析。**坐标默认不读取**；只有缺少设备距离时才在内存中用 `lat` / `lon` 算一次距离，算完即丢弃（隐私优先）。

| 目标 | 来源                                                                               |
| ---- | ---------------------------------------------------------------------------------- |
| 时间 | `trkpt/time`                                                                       |
| 心率 | `trkpt/extensions` 中 localName 为 `hr` / `heartrate` 的节点（Garmin `gpxtpx:hr`） |
| 速度 | `extensions` 中 `speed` / `velocity`                                               |
| 海拔 | `trkpt/ele`（米）                                                                  |
| 距离 | `trk/extensions/totalDistance`（米）优先；没有时用坐标在内存中估算                 |
| 名称 | `trk/name`                                                                         |
| 类型 | `trk/type`，缺失时按名称推断                                                       |

GPX 通常没有距离。处理顺序：

1. 设备声明了 `totalDistance` → 直接用（小米运动健康会带这个字段）；
2. 没有声明 → 用 `lat/lon` 在内存中算 Haversine 距离（唯一会读坐标的分支），导入后标注「按坐标估算，可能偏低」；
3. 两者都没有 → 要求用户补一次距离。

坐标在任何情况下都不写入 Workout、不上传；只有第 2 种情况会在内存中读取。

如果轨迹里有 >30 秒的间隔，会提示「含约 X 秒停顿或信号中断，时长按总时长计算」。当前不做自动剔除，避免把真实慢跑误删。

## 5. TCX

TCX 是 Garmin Training Center 的 XML 格式，小米/系统健康等 App 也会导出。用 `DOMParser` 在主线程解析。

| 目标          | 来源                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| 开始时间      | `Activity/Id` > `Lap@StartTime` > 第一个有效 `Trackpoint/Time`                                           |
| 时长          | Σ `Lap/TotalTimeSeconds` > 轨迹时间跨度                                                                  |
| 距离          | Σ `Lap/DistanceMeters` > 坐标兜底 > null                                                                 |
| 平均/最大心率 | `Lap/AverageHeartRateBpm/Value`、`Lap/MaximumHeartRateBpm/Value`；缺失时由采样补算                       |
| 采样          | `Trackpoint/Time`、`Position`、`AltitudeMeters`、`HeartRateBpm/Value`、`Cadence`、`Extensions/TPX/Speed` |
| 类型          | `Activity@Sport`，缺失时按 `Run` 推断                                                                    |

边界处理：

- 部分手机导出的 `Trackpoint/Time` 是 `1970-01-01` 占位值。解析器以 `Activity/Id` 或 `Lap@StartTime` 为准，忽略早于开始时间 5 分钟以上的点，并提示忽略数量。
- 采样时间归零到第一个有效点，避免「声明开始时间 → 首个轨迹点」的空档影响区间积分。
- 坐标只在没有 `DistanceMeters` 时用于内存距离兜底，不写入 Workout。

## 6. CSV

### 6.1 列名映射

自动识别逗号 / 分号 / 制表符；列名忽略大小写、空格、下划线与括号。

| 字段     | 可用列名（示例）                                                                            |
| -------- | ------------------------------------------------------------------------------------------- |
| 日期     | `date` `activity date` `start time` `日期` `开始时间` `时间`                                |
| 类型     | `type` `activity type` `运动类型` `类型`                                                    |
| 时长     | `elapsed time` `moving time` `duration` `time` `时长` `用时` `运动时长` `总时长` `训练时长` |
| 距离     | `distance` `距离` `里程`                                                                    |
| 平均心率 | `average heart rate` `avg hr` `平均心率` `心率`                                             |
| 最大心率 | `max heart rate` `max hr` `最大心率`                                                        |
| RPE      | `rpe` `session rpe` `perceived exertion` `自觉强度` `主观强度` `用力程度`                   |
| 爬升     | `elevation gain` `total ascent` `ascent` `爬升` `累计爬升` `爬升高度` `总爬升`              |
| 名称     | `name` `title` `名称`                                                                       |

同名列冲突时按「日期 → 时长 → 距离 → 心率 → RPE → 爬升 → 类型」顺序分配，`时间` 优先给日期，若日期已占用则给时长。

### 6.2 值解析

| 输入                        | 解析结果                       |
| --------------------------- | ------------------------------ |
| `1:02:33`                   | 62.55 分钟（时:分:秒）         |
| `42:10`                     | 42.17 分钟（分:秒）            |
| `3725`                      | 62.08 分钟（> 300 视为秒）     |
| `45`                        | 45 分钟（≤ 300 视为分钟）      |
| `62 min` / `1小时2分`       | 62 分钟                        |
| `10.24`                     | 10.24 km                       |
| `10240`                     | 10.24 km（> 500 视为米）       |
| `6.2 mi`                    | 9.98 km                        |
| `RPE 6` / `6`               | 6（超出 1–10 置 null）         |
| `50` / `50 m` / `50米`      | 50 米爬升                      |
| `164 ft` / `164英尺`        | 50 米爬升                      |
| `0.05 km`                   | 50 米爬升                      |
| `2026-11-17` / `2026/11/17` | 2026-11-17                     |
| `11/17/2026`                | 2026-11-17（美式）             |
| `17/11/2026`                | 2026-11-17（首段 > 12 视为日） |
| `Nov 17, 2026, 7:12 AM`     | 2026-11-17                     |

无法解析的行逐行报错（最多 8 条），不静默丢弃。`Total` / `合计` 行自动跳过。

### 6.3 编码

先按 UTF-8 解码；若替换字符（U+FFFD）比例超过 0.5%，改用 GBK 重新解码（兼容中文 Excel 导出）。

## 7. 类型映射

| 原始值                               | 结果                           |
| ------------------------------------ | ------------------------------ |
| 含 `interval` `间歇` `track` `vo2`   | interval                       |
| 含 `race` `比赛` `赛事`              | race                           |
| 含 `tempo` `threshold` `节奏` `乳酸` | tempo                          |
| 含 `long` `lsd` `长距离`             | long                           |
| 含 `easy` `jog` `轻松` `恢复`        | easy                           |
| 含 `run` `跑步` `训练` `workout`     | 距离 ≥ 16 km → long，否则 easy |
| 空                                   | 距离 ≥ 16 km → long，否则 easy |
| 其他                                 | other                          |

## 8. 重复识别

同时满足以下条件即判为重复，导入时跳过并在提示里计数：

1. `date` 相同；
2. 两条都有可解析的 `startAt` 时，开始时间差 ≤ 20 分钟；任一方缺失则跳过这一条（宽松规则）；
3. `|durationMin 之差| ≤ 1`；
4. 距离都为 null，或都在 ±0.15 km 内。

同一天 07:00 与 18:00 各跑一次 45 分钟 / 8 km 属于合法双练：第 2 条会把它们区分开，不会只入库一条。

## 9. 单位与舍入

- 距离保留 2 位小数；时长保留 2 位小数（分钟）；负荷保留 1 位小数。
- 配速为秒/公里，展示为 `5'42"`。
- 速度内部统一为 m/s；海拔与爬升统一为米。
- RPE 为 1–10 的整数，sRPE 为 `RPE × 分钟`（AU）。
- 日期一律本地日历日，避免 UTC 把夜跑算到第二天。
