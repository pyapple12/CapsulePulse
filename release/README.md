# CapsulePulse 使用说明

玻璃质感的工作计时看板——打卡开启一天，班内计时 = 工作、空隙 = 休息，下班出在岗 / 工作 / 休息三值与时间图谱。

---

## 快速上手

1. 把 `capsule-pulse.exe` 放到任意文件夹（建议单独建一个，如 `D:\CapsulePulse\`）；
2. 双击运行——首次启动会在 exe 同级自动创建 `configs\` 与 `data\` 两个文件夹（设置与数据都住这里，**不要删**）；
3. 玻璃小板出现在屏幕上，点「上班」开始记录今天。

> 绿色单文件版，无需安装；换电脑 = 整个文件夹拷走。

## 日常使用

### 打卡与计时

- **上班**：点底部「上班」→ 确认框 → 开始记录今日在岗；**班内计时 = 工作**；
- **休息 / 工作**：三段控件随时切换——**工作 = 继续计时，休息 = 暂停**（休息也在岗，只是不计入工作）；
- **重置**：把当前工作段收段落库、大计时器清零，回到休息态（不自动开跑）；
- **下班**：点「下班」→ 确认框 → 收段落库并结算今日在岗 / 工作 / 休息三值。

### 提醒与沙漏

- 主页沙漏 = 距离下次休息提醒的进度：**连续工作满阈值**（默认 50 分钟）时响铃（系统通知 + 提示音）并弹出文案条；
- 沙漏**沉底**表示"当前没有在计时"（休息 / 未上班 / 刚打开）；开始工作后沙漏翻转回满、按阈值匀速漏，**铃声响起那一刻沙子刚好流完**；
- 工作中改阈值：沙漏**不翻、水位不跳**，只改流速（终点仍对齐铃声）；阈值下限随已工作时长收窄，**铃响后本段锁定**（暂停后才能再改）。

### 统计板

点左上角统计钮打开：**时间图谱**（每班一段、班间灰、节点=打卡/下班/自动下班）、**三值**（在岗 / 工作 / 休息，含与历史平均的偏离）、**周卡**（自然周七柱 + 总日均）、**当日明细**；左右箭头前后翻日，周卡随查看日联动。

### 设置板

点右上角齿轮打开，八行即时生效：提醒阈值（步进器 / 可手打）、自动下班小时数（4–12，今日已打卡则整日锁定）、提醒通知（系统通知与提示音一行一开关）、窗口置顶、贴边吸附、显隐快捷键、状态快捷键（录制新组合，**最多 3 键**）、语言（跟随系统 / 中文 / English）。

### 托盘与快捷键

- 关闭窗口 = **缩回托盘**（不退出）；托盘图标**悬停**出今日概览悬浮卡（三值 / 剩余 / 下次提醒倒计时）；**右键**出自绘菜单（聚焦主窗 / 切换状态 / 置顶 / 贴边 / 退出）；
- 默认全局快捷键：**Alt+Shift+S** 显隐主窗、**Alt+Shift+P** 切换工作 / 休息（可在设置板改）；
- 应用**不出现在任务栏**（只在托盘）：`Alt+Shift+S` 或**左键点托盘图标**把主窗唤回前台；关闭窗口依旧是缩回托盘。

### 自动下班与崩溃恢复

- 今日在岗累计满「自动下班小时数」时，到点前 60 秒弹确认框（可选「加班」把上限 +4 小时，硬顶 12 小时）；到点未操作即自动下班记账；
- 异常退出后重启：停机 ≤10 分钟**无缝续**（继续计时），更久则按最后心跳补记下班并提示。

### 备份与迁移

拷走 exe 同级的 `configs\` 与 `data\` 两个文件夹即可（设置 + 全部记录）。删除 `configs\config.json` 会回到默认设置。

### 系统要求

Windows 10 / 11（64 位）。玻璃观感依赖系统合成器：**平时窗口纯透明**（失焦带轻纱），**打开统计板 / 设置板且窗口聚焦时**才启用系统毛玻璃背板（Win11 22H2+ 效果最佳，旧版本回退为透明）；玻璃为**单一暗色形态**，不提供主题 / 跟随系统设置，Windows 浅色系统下同样保持深色观感；首次启动会写入一条**当前用户**的通知署名注册表项（`HKCU\SOFTWARE\Classes\AppUserModelId\com.pyapple12.capsule-pulse`），让系统通知正确署名 CapsulePulse 并带图标——不需要管理员权限，可随时删除（下次启动会重建）。

---

## 更新日志

### v0.2.4（玻璃单一形态与确认动效）

- 玻璃形态收敛：删除主题三态与浅色 / 跟随机制，玻璃暗色为唯一最终形态；不提供主题设置
- Windows 浅色系统下保持深色观感：DWM 暗色声明固定开，系统切换主题时自动重声明
- 打卡 / 下班确认框：出现缩放淡入、收起缩放淡出，尊重「减少动效」
- 成功庆祝：打卡「开工！」橙红扫光、下班「收工！」绿扫光 + 文案弹跳；失败与自动下班不庆祝
- 英文打卡按钮 `CLOCK IN` / `CLOCK OUT` 不再折行
- 托盘悬浮卡：数据未到时显示「加载中…」，拉取失败自动重试，避免启动早期空白

### v0.2.3（统计基准与短块吸附）

- 统计基准：历史平均只算已封口日，今天不再进分母；首日三值不再假 0%
- 周卡：无历史日均显示「—」；6 小时基线仅作无历史兜底，均线留 15% 顶部余量
- 短块吸附：<60 秒的误触反向块并入同类，在岗总时长不变
- 汇总缓存：days_rev 一次性重建；迁移失败不重建；缓存失效逐日现算

### v0.2.2（多语言与修复合集）

- 中英双语：界面 / 托盘菜单 / 悬浮卡 / 提醒通知统一切换，可跟随系统或设置里手动选择
- 启动恢复：以流水对账运行态缓存，无未闭合打卡即清缓存，堵住幽灵在岗；无缝续失败回滚整机快照
- 单实例：创建前清 last error、跨用户拒绝访问按已有实例处理
- 自动下班：基准缺失每 30 秒有界补武装；提示发送失败保留槽位按拍补发
- 表盘与统计：空态清在岗蓝条、周卡尺度入签名、切日失败清旧数据、周卡标签取后端 weekday
- 多语言排版：英文文案按场景预算精简；设置板八行固定布局，去掉多余滚动条
- 发布链：tag 触发自动构建与 Release；CI 增加行尾统一与 Linux 编译门禁

### v0.2.1（表盘分圈修复）

- 修复跨零点班表盘的圈号归属：次日 00:00 之后开始的工作 / 休息段，现在画在**内内圈（24–36）**，不再落回外圈（00–12）
- 表盘分圈算法抽为纯函数模块，圈号基准统一取**数据日零点**；补 6 条回归用例（跨零点 / 跨 12:00 / 底轨回归 / 超 36h / 等价性 / 组件接线）

### v0.2.0（首个公开版本）

- 打卡 / 下班双向确认；工作 / 休息 / 重置三段计时；下班结算在岗 / 工作 / 休息三值
- 时间图谱 + 三值偏离 + 周卡（自然周）+ 当日明细，可前后翻日
- 提醒阈值可配置（步进器 / 手打 / 长按连发），系统通知 + 提示音双通道
- 沙漏与提醒**严格同步**：沉底是常态，改阈值只改流速、铃声响起时沙子刚好流完
- 自动下班（可配 4–12 小时）+ 到点前确认框 + 加班步进（硬顶 12 小时）
- 崩溃恢复：停机 ≤10 分钟无缝续，更久按最后心跳补记下班
- 托盘常驻：悬停今日概览卡 + 自绘右键菜单（聚焦 / 切换状态 / 置顶 / 贴边 / 退出）
- 全局快捷键可自定义（显隐 / 状态切换，最多 3 键）
- 窗口置顶、贴边吸附、位置记忆、双击标题缩回托盘
- 按需毛玻璃：打开统计板 / 设置板且窗口聚焦时才启用系统背板，平时纯透明
- 通知署名修复：绿色单 exe 也能署名 CapsulePulse + 正式图标
- **不进任务栏**（只在托盘，`Alt+Shift+S` / 托盘左键唤回）；release 版也不再弹控制台黑窗
- 崩溃恢复精修：无缝续把停机前那段时长也算进本段 ⇒ 重启后沙漏水位与提醒倒计时**接着走**（不再从零重启）

---

CapsulePulse V0.2.4 · 仅用于学习与交流

---

# CapsulePulse — User Guide

A glassy work-timer board: clock in to start a day; in-shift time counts as work, gaps as rest; clock out to get on-duty / work / rest totals plus a timeline graph.

---

## Quick start

1. Put `capsule-pulse.exe` in any folder (e.g. `D:\CapsulePulse\`);
2. Double-click it — the first launch creates `configs\` and `data\` next to the exe (settings and records live there, **do not delete**);
3. The glass board appears; click "Clock in" to start today.

> Portable single-exe build, no installer. To move machines, just copy the whole folder.

## Everyday use

### Clock-in and timing

- **Clock in**: bottom pill → confirm → today's on-duty record starts; **in-shift time = work**;
- **Rest / Work**: switch anytime — **Work = keep counting, Rest = pause** (rest still counts as on-duty, just not as work);
- **Reset**: closes the current work segment into storage, zeroes the big timer and returns to rest (it does not auto-start);
- **Clock out**: bottom pill → confirm → closes the segment and settles today's on-duty / work / rest totals.

### Reminder and hourglass

- The hourglass shows progress toward the next break reminder: at the threshold (default 50 min) of continuous work it rings (system notification + chime) and shows a banner;
- A **sunk** hourglass means "nothing is being timed" (rest / off duty / just launched); once you start working it flips over and drains evenly, so **the sand runs out exactly when the chime rings**;
- Changing the threshold mid-shift **does not flip the hourglass and does not jump the water level** — only the drain rate changes (the end still lands on the chime); the lower bound narrows with elapsed work, and after a ring the segment **locks** (pause to change it again).

### Stats board

Open with the chart button (top-left): **timeline graph** (one bar per shift, grey gaps, nodes = clock-in / clock-out / auto clock-out), **totals** (on-duty / work / rest with deviation from your historical average), **week card** (natural week, seven bars + all-time daily average) and **today's detail**; arrows page through days, the week card follows.

### Settings board

Open with the gear (top-right); eight rows apply instantly: reminder threshold (stepper or typed), auto clock-out hours (4–12; locked for the day once you clock in today), reminder notifications (system notification and chime on one switch), always on top, snap to edge, show/hide hotkey, state hotkey (record a new combo, **at most 3 keys**), language (follow the system / 中文 / English).

### Tray and hotkeys

- Closing the window **hides it to the tray** (it does not quit); **hover** the tray icon for a today overview card (totals / remaining / next reminder countdown); **right-click** for a custom menu (focus main window / toggle state / always on top / snap to edge / quit);
- Default global hotkeys: **Alt+Shift+S** show/hide, **Alt+Shift+P** toggle work / rest (both changeable in settings);
- The app has **no taskbar entry** (tray-only): bring the window back with `Alt+Shift+S` or a **left-click on the tray icon**; closing the window still hides it to the tray.

### Auto clock-out and crash recovery

- When today's on-duty total reaches the configured hours, a confirm dialog appears 60 seconds before the deadline (choose "Overtime" to add 4 hours, hard cap 12); if untouched, it clocks out automatically and books the time;
- After an abnormal exit: downtime ≤10 minutes **resumes seamlessly** (timing continues); longer downtime books a clock-out at the last heartbeat and tells you.

### Backup and migration

Copy the `configs\` and `data\` folders next to the exe (settings + all records). Deleting `configs\config.json` restores default settings.

### Requirements

Windows 10 / 11 (64-bit). The glass look depends on the system compositor: the window is **fully transparent by default** (a light veil when unfocused) and only uses the system frosted backdrop while a stats/settings board is open and the window is focused (best on Win11 22H2+; older builds fall back to transparent). The glass is a **single dark form** with no theme / follow-system setting, and it stays dark on Windows light theme as well. The first launch writes one **current-user** notification-identity registry key (`HKCU\SOFTWARE\Classes\AppUserModelId\com.pyapple12.capsule-pulse`) so that system notifications are properly signed as CapsulePulse with its icon — no admin rights needed, safe to delete (it is recreated on the next launch).

---

## Changelog

### v0.2.4 (single dark glass + confirm motion)

- Glass is now a single dark form: removed the three-state theme and the light / follow-system machinery; no theme setting
- The app stays dark on Windows light theme: the DWM dark-mode declaration is always on and re-asserted when the system theme changes
- Clock-in / clock-out dialogs scale and fade in / out; reduced motion is respected
- Success celebration: "Let's go!" orange-red sweep on clock-in, "Day done!" green sweep on clock-out, with a bouncy caption; none on failure or auto clock-out
- English clock pill `CLOCK IN` / `CLOCK OUT` no longer wraps
- Tray hover card: shows "Loading…" until data arrives and retries transient failures, avoiding a blank shell right after startup

### v0.2.3 (stats baseline + short-block snapping)

- Stats baseline: historical averages use completed days only; today no longer enters the denominator, so day one stops showing a fake 0%
- Week card: with no history the daily average shows "—"; the 6h baseline is a no-history fallback only, and the average line keeps 15% headroom
- Short-block snapping: opposite blocks shorter than 60s between matching neighbours merge into the same kind; on-duty total is unchanged
- Summary cache: one-time days_rev rebuild; failed migration skips rebuild; an invalid cache falls back to live per-day reduction

### v0.2.2 (bilingual + fixes)

- Chinese / English across the UI, tray menu, hover card and reminder notifications; follow the system or choose manually in settings
- Startup recovery reconciles the runtime cache against the event log, so a closed shift cannot come back as a ghost; seamless-resume failure rolls back the full snapshot
- Single-instance gate: clear last error before create, treat cross-user access-denied as an existing instance
- Auto clock-out: bounded re-arm every 30 s when the deadline is missing; keep the notice slot and retry until delivered
- Dial and stats: clear the duty layer on empty days, include the week scale in the signature, clear stale data when switching days, take the weekday from the backend
- Language polish: tighter English copy with per-surface length budgets; the settings board keeps eight rows without a stray scrollbar
- Release chain: tag-triggered build and Release; CI now enforces LF and a Linux compile gate

### v0.2.1 (dial ring fix)

- Fixed ring assignment on the dial for shifts that cross midnight: work / rest segments that start after 00:00 now draw on the **innermost ring (24–36)** instead of falling back to the outer ring (00–12)
- Extracted the ring maths into a pure-function module keyed on the **data day's midnight**; added 6 regression cases (cross-midnight / cross-noon / track regression / beyond 36 h / equivalence / component wiring)

### v0.2.0 (first public release)

- Two-way confirmation for clock-in / clock-out; work / rest / reset three-state timing; clock-out settles on-duty / work / rest totals
- Timeline graph + totals deviation + natural-week card + daily detail, with day-by-day paging
- Configurable reminder threshold (stepper / typed / press-and-hold repeat), system notification + chime
- Hourglass **strictly synchronised** with the reminder: sunk is the default state, changing the threshold only changes the drain rate, and the sand runs out exactly when the chime rings
- Auto clock-out (4–12 hours configurable) with a pre-deadline confirm dialog and overtime stepping (hard cap 12 h)
- Crash recovery: downtime ≤10 minutes resumes seamlessly, longer downtime books a clock-out at the last heartbeat
- Tray residency: hover overview card + custom right-click menu (focus / toggle state / always on top / snap / quit)
- Customisable global hotkeys (show-hide / state toggle, at most 3 keys)
- Always on top, snap to edge, window position memory, double-click the title to hide to tray
- On-demand frosted backdrop: system backdrop only while a board is open and the window is focused; otherwise fully transparent
- Notification signature fixed: the portable single exe is signed as CapsulePulse with its real icon
- **No taskbar entry** (tray-only; bring it back via `Alt+Shift+S` or a left-click on the tray icon); the release build no longer opens a console window either
- Crash-recovery refinement: a seamless resume now counts the pre-downtime portion of the current segment, so the hourglass level and the reminder countdown **continue** instead of restarting from zero

---

CapsulePulse V0.2.4 · For learning and exchange only
