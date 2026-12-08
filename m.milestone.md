# 版本里程碑（m.milestone.md）

> 文件职责：版本级里程碑与 `y.problems.md` 开放项的版本归属。问题详情与方案仍在 `y.problems.md`，本文件只回答“哪个版本解决什么、按什么顺序”。
> 规则：按版本顺序推进，不预设日期；每个问题只归一个目标版本；版本发布后回写本文件状态与 `y.problems.md` 条目状态。
> 来源：用户 2026-12-06 定案。

## 排期总表

| 版本   | 主题                         | 解决问题                          | 状态             |
| ------ | ---------------------------- | --------------------------------- | ---------------- |
| v0.2.3 | 统计基准与短块吸附           | #15、#16                          | 已发布           |
| v0.2.4 | 玻璃单一形态（删除主题机制） | #10（消解）、#11、#12             | 已收口（不发版） |
| v0.2.5 | 周卡增强与确认动效           | #6、#13                           | 计划             |
| v0.3.0 | 三端适配与单实例             | #1、#14                           | 计划             |
| 未排期 | —                            | 设置板「基准切换（平均 / 前日）」 | 待讨论           |

> #3 已于 2026-12-06 定案“不实现（不适用）”；#10 于 2026-12-08 随主题删除而消解（见下文「已消解」），#11 / #12 定案“不实现（玻璃为唯一最终形态，无主题功能）”（见下文「定案不实现」）。

> 状态：计划 / 进行中 / 已发布 / 已收口（不发版）。未排期项不占版本。

## v0.2.3 —— 统计基准与短块吸附

**目标**：修正首日 / 首周统计均线与尺度失真；把分钟级误触块并入相邻同类块。

**解决**：[#15](y.problems.md)、[#16](y.problems.md)。

> 方案：`z.plan.md` 附录 PL031；执行任务：`x.progress.md` PL031。

**主要落点**：

- #15：历史平均只算已封口日；无历史三值 `na`、周卡数字 `—`；周卡 6h 基线只在无历史时用，余量条件 `weekPeak <= avgLine`（有历史 + 周一空周也留）；有历史但工作平均 0 ⇒ `0h 00m` / 0 线，不回退 6h；不做时间进度归一化。改 `core/src/commands/workday.rs` 的 history 字段与 `ui/components/StatsView.vue` 的均线 / 尺度。
- #16：在 `core/src/workday.rs` 的 `reduce_day` 按窗口合并 <60s 反向块（阈值固定，不设配置）；`days` 用 `days_rev` 清空重建；`migrate_on_start` 成功才重建（失败不置 `days_rev`）；`days_rev` 无效时旧行不读、全部过去日现算；补 A,B,A / =60s / 首尾 / 未闭合 / 多窗口 / 同秒相接 / 级联用例。

**验收**：首日三值 `na`、周卡柱不顶格 / 均线不贴顶 / 日均 `—`；次日今天变化不改历史平均；5s 误触合并且在工作 / 休息间转移、在岗不变，**总高不变时周卡 work/rest 堆叠也重建**；明细 / 图谱 / 主表盘 / 悬浮卡 / 周卡 / 累计一致；`cargo test` + `npm test` + live。

**备注**：口径已定案，按 PL031 执行；v0.2.3 版本号已在 V0.2.3.1 推进。

> 进度（2026-12-07）：`.1`–`.9` 已收口；v0.2.3 已发布（提交 / tag / Release 随后执行）。

## v0.2.4 —— 玻璃单一形态（删除主题机制）

**目标**：删除主题三态与浅色 / 跟随机制，明确当前玻璃暗色为唯一最终形态；DWM 暗色声明固定开、系统主题变化时重声明，**Windows** 浅色系统下整个 app 保持当前深色观感（亚克力仅设置板 / 统计板；主界面 CSS 暗色无背板）；不新增任何主题设置。

**解决**：[#10](y.problems.md)（随主题删除而消解）、[#11](y.problems.md) / [#12](y.problems.md)（定案：玻璃为最终形态，无主题功能）。

> 方案：`z.plan.md` 附录 PL032；执行任务：`x.progress.md` PL032。

**主要落点**：

- `ui/src/styles/glass.css`：三块令牌（浅色 `:root` / `@media` 跟随 / `[data-theme]` 手动）合并为单一暗色 `:root`，删除两个主题选择块。
- `index.html`：移除 `data-theme="dark"`。
- `ui/src/styles/boards.css`：`.stepper-btn .st-frame` 的 `stroke` 改 `var(--panel-ring)`（视觉不变，单一来源；#10 消解）。
- 注释：`glass.css` 的“深浅主题同值”、`boards.css` 的“框面随主题”、`SettingsPanel.vue` 的“暗主题”与 `title-particles.ts` 的“按主题”措辞，以及 `timer.css:157` / `topbar.css:46` 的“与主题无关 / 不随主题”一并清理；不动 `prefers-reduced-motion`。
- DWM 暗色固定开：`glass_backdrop.rs` 设 `DWMWA_USE_IMMERSIVE_DARK_MODE`（20，旧 Win10 回退 19）；`lib.rs` 在 setup 与 `ThemeChanged` 时重声明；`set_backdrop(true)` 前后各重声明；`glass.css` 加 `:root { color-scheme: dark }`，`html/body` 保持透明。亚克力仅设置板 / 统计板；主界面无背板；`ThemeChanged` 只保证颜色不变浅，档位由板开合管理。
- `AGENTS.md` / `CapsulePulse_plan.md` / `y.problems.md` / `z.plan.md` / `x.progress.md`：统一“单一玻璃形态、无主题、DWM 暗色固定”口径。

**验收**：代码检查：生产源码（`index.html` + `ui/`，排除 `ui/tests` / `ui/src/dev`）无 `data-theme\s*=` / `@media (prefers-color-scheme` 残留，`prefers-reduced-motion` 原样保留；DWM 暗色声明固定开、`ThemeChanged` 与 `set_backdrop(true)` 前后均重声明；`prettier` / `vue-tsc` / `npm test` / `npm run build` 全绿，Rust 改动走 `cargo fmt` / `clippy` / `check` / `test` / `doc`。人工验证：不做（用户 2026-12-08 定案）。

**备注**：不新增设置行、不加 Rust 字段、不做浅色走查；主题功能若发展另立项目，不在本产品内做。人工目测 / 观感验证不做，代码验证照常；发布叙事 = 内部简化，深色系统观感不变，Windows 浅色系统统一为深色观感。亚克力仅设置板 / 统计板；`ThemeChanged` 只保证颜色不变浅；方案依赖 `DWMWA_USE_IMMERSIVE_DARK_MODE` 对亚克力 tint 生效。

> 进度（2026-12-08）：`.1`–`.7` 已勾选；本次不发版（发布步骤未执行）。

## v0.2.5 —— 周卡增强与确认动效

**目标**：周卡补“与上周相比”delta 与周起始日配置；打卡 / 下班确认流动效。

**解决**：[#6](y.problems.md)、[#13](y.problems.md)。

**主要落点**：

- #6：`week_detail` 支持取“上一起始周”；前端恢复 `wc-delta` 行；设置项 `week_start`（先定周一 / 周日）；前后端窗口锚定参数化；从 git 历史取回旧 `.wc-delta*` 样式参考重写。
- #13：`ConfirmModal.vue` 出现 / 收起过渡（缩放 + 淡入，复用板飞出曲线，尊重 reduced-motion）；确认后一次性庆祝动效（扫光 / 粒子 / 数字跳动），复用 `title-particles.ts`。

**验收**：#6 delta 与上周数据一致、周起始日切换后周卡与明细对齐；#13 动效流畅、reduced-motion 降级、用户目测签认。

**备注**：#6 先定周起始日选项；#13 具体视觉方向需用户拍板。

## v0.3.0 —— 三端适配与单实例

**目标**：macOS / Linux 可运行、可打包；补非 Windows 单实例判重。

**解决**：[#1](y.problems.md)、[#14](y.problems.md)。

**主要落点**：

- #1：macOS vibrancy 真玻璃 + `.app` / dmg；Linux blur 妥协 + AppImage / deb；按计划书 §2.4 / §7 分支逻辑逐端实测。
- #14：Unix 用 `flock` / `fcntl` 独占 `data/pulse.lock` 判重；`SIGUSR1` 或本地 socket 唤前；与 Windows 分支同口径验收（第二实例零副作用 + 唤回首窗）。
- 需要 macOS / Linux 实机或借机 / CI；不在 Windows 上假宣布跨平台可用。

**验收**：三端启动、玻璃 / 通知 / 托盘 / 单实例；打包产物可运行；用户实机签认。

**备注**：本版依赖可用 macOS / Linux 环境；#14 随 Phase 7。

## 未排期

- **设置板「基准切换（平均 / 前日）」**：待讨论，未立项；定方向后再分配版本。

## 已消解

- **#10 步进器内环暗色值**（2026-12-08）：随主题删除而消解。浅色不实现，暗色 0.14 即唯一形态的正确值；PL032 只把 `stroke` 改 `var(--panel-ring)` 做单一来源，视觉不变。详见 [y.problems.md](y.problems.md) #10。

## 定案不实现

- **#3 paths 地标校验与进程内缓存**（2026-12-06）：不实现（不适用）。编译型应用锚点稳定；标记会随 exe / `data/` / `configs/` 一起丢失，覆盖不了移动 exe 或删除数据的真实场景，还会误伤首次启动与主动重置；缓存无热路径。详见 [y.problems.md](y.problems.md) #3。
- **#11 / #12 浅色主题、主题三态与持久化**（2026-12-08）：不实现。玻璃暗色为唯一最终形态，不提供主题 / 三态 / 跟随系统；v0.2.4 的 PL032 删除浅色令牌、`data-theme` 与主题机制，不新增主题设置。详见 [y.problems.md](y.problems.md) #11–#12。

## 维护规则

- 新问题先入 `y.problems.md`；确定版本后在本文件总表登记，并回写问题条目为“已排期”。
- 版本发布后：本文件状态改“已发布”，`y.problems.md` 对应条目改“已解决”或销项；随机制删除而消失的记「已消解」。
- 不预设日期；版本顺序固定，插队需用户确认。
