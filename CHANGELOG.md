# Changelog

## 1.2.4 — 2026-12-09

### Fixed

- **Load page estimated share**: the three-model table now includes `paceShare` in its gate. With more than 50% of load coming from pace estimation, it shows the ACWR as reference, marks every model “数据不足”, and never claims “结论一致” — matching Today.
- **Duplicate detection**: `isDuplicate` now compares `startAt` when both records have one. Two same-day sessions with identical duration/distance no longer collapse into one; exports of the same activity still dedupe within 20 minutes.

### Changed

- **Mobile import**: the top-bar button keeps the visible label “导入” at ≤520px instead of becoming an icon-only button.
- **Accessibility**: the compact table’s empty header now has screen-reader text instead of only `aria-label` (axe minor cleared).
- **Formatting**: repository formatted with Prettier; `format:check` now runs in CI.
- Added tests for About, RpePicker and SettingsDrawer; duplicate rules; Garmin-style GPX, TCX without `Lap@StartTime`, and invalid FIT input.

## 1.2.3 — 2026-12-09

### Fixed

- **Unlock progress**: the first-run card counted calendar span as “已记录 N 天”. A single 85-day-old workout showed “已记录 85 天” with every milestone unlocked. Progress now uses observed training days, matching the baseline gate.
- **Baseline progress copy**: Today now says “再记录 N 天（有训练）” instead of counting empty calendar days.

### Changed

- **Coverage scope**: `components` and `pages` are now measured, with layered thresholds (lib 88% lines, pages 65%, components 60%) instead of one global number that hid untested UI.
- Added component/page tests for Today, Records, Load, Workout, ImportDialog, DecisionCard and SessionInsightCard; E2E also covers records pagination.

## 1.2.2 — 2026-12-09

### Fixed

- **Load page baseline**: the three-model table now shares the same sufficiency gate as Today. With no load in the last 7 days or fewer than 8 observed days, ACWR shows `—`, verdicts show “数据不足”, and the card no longer claims “结论一致”. Correlation with Banister is hidden in that state.
- **Mobile import button**: the icon-only top-bar button now has an accessible name, so screen readers and axe no longer see an unnamed button.
- **Conditional hook**: `Today` called `useUI` after an early return; moved it above the empty-state branch to keep hook order stable.

### Changed

- **Typography**: functional labels, chart ticks, badges and metadata now use at least 12px. Leaf text nodes below 12px on Today and Records dropped from 78/118 to 0 at both 1440px and 390px.
- **Records list**: paginated at 20 items per page for both the table and mobile cards; source badge appears once per card; the footer keeps total count and pager.
- **Privacy wording**: FIT/GPX/TCX sections now consistently say coordinates are only read for in-memory distance fallback, never stored or uploaded.
- **Domain limits**: documents that Edwards uses Karvonen `%HRR` rather than the original `%HRmax` zones, and that ACWR thresholds plus the 8-day gate are heuristics without clinical review or user studies.

### Engineering

- Added ESLint and Prettier configuration plus `lint` / `format` scripts; CI runs `lint` and `typecheck`.
- Added `@axe-core/playwright`; E2E now fails on critical/serious axe violations across Today, Records, Load and the import dialog at desktop and 390px.
- Added `check:contrast` to the deploy workflow.
- Parser boundary tests for GPX `totalDistance` / pauses / malformed XML and TCX 1970 placeholders / missing laps.

## 1.2.1 — 2026-12-08

### Fixed

- **Demo data lifecycle**: importing real workouts now removes demo records automatically; the banner action only removes demo records and never deletes real ones. Loading the demo is blocked when real records already exist.
- **ACWR cold start**: chronic load is now divided by the actual observed window length (`days / 7`) before day 28; a 21-day constant load returns 1.00 instead of 1.33.
- **Baseline checks**: calendar span alone no longer unlocks ACWR. At least 8 observed training days and non-zero load in the last 7 days are required; otherwise the app returns “本周无训练” or “记录天数不足”.
- **Decoupling copy**: “long run” wording is only used when the decoupling actually comes from a long run; easy/tempo decoupling gets its own label and action.
- **Decision consistency**: normal ACWR range with no quality session now returns “结构调整 / 总量不变” instead of “小幅加量 +5%”, matching the documented rule.
- **Accessibility**: focus trap and focus restore for import dialog and settings drawer; background inert; zone strip no longer nests buttons inside `role="img"`; scrollable tables are keyboard-focusable; import button accessible name matches visible text; chip contrast raised; visible keyboard focus ring.
- **Mobile layout**: section headings no longer break mid-word at 390px; prediction stat values do not overflow; record metadata keeps “km” with its value; small label size raised to 12px.

### Engineering

- Added Vitest coverage thresholds for pure logic and parsers.
- Added Playwright E2E tests for demo/real isolation, import dialog focus trap, and 390px overflow.
- Added CI for coverage and E2E, plus issue and pull-request templates.

## 1.2.0 — 2026-12-07

- First-run session insight, one-tap RPE, baseline progress, estimated zone degradation.
- TCX import, GPX `totalDistance` support, cross-format duplicate detection.
- Manual fixture tests and data catalog.

## 1.1.0

- Initial public release: FIT/GPX/CSV import, three TRIMP models, ACWR, GAP, decoupling, records and settings.
