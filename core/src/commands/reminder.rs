//! 提醒副作用与设置命令：系统通知（降级白名单）、reminder-due 事件、提醒设置读写。

use std::sync::atomic::AtomicBool;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;

use super::session::ReminderDecision;
use super::{lock, poison, AppContext, CommandError};
use crate::locale::Locale;
use crate::reminder::ReminderConfig;
use crate::session::Clock;
use crate::settings::ReminderSettings;

/// 提醒文案（PATCH012.8 用户定案）：**首次**带阈值分钟数、**重发**不带数值（换句式）。
/// 纯函数 ⇒ 单测直测；系统通知正文与 `reminder-due` 事件 payload 共用同一份文案（单一来源）。
pub(super) fn reminder_text(locale: Locale, refire: bool, threshold_min: u32) -> String {
    const PREFIX_ZH: &str = "～旦_(´ー｀*) CHILL，";
    const PREFIX_EN: &str = "～旦_(´ー｀*) CHILL, ";
    match (locale, refire) {
        (Locale::ZhCn, true) => format!("{PREFIX_ZH}还没休息吗？快休息！"),
        (Locale::ZhCn, false) => {
            format!("{PREFIX_ZH}连续工作 {threshold_min} 分钟，快休息！")
        }
        (Locale::EnUs, true) => format!("{PREFIX_EN}Still working? Take a break!"),
        (Locale::EnUs, false) => {
            format!("{PREFIX_EN}Worked {threshold_min} min straight — take a break!")
        }
    }
}

/// 提醒副作用：系统通知（notify_enabled 门控；失败降级仅声音——容错白名单）+ reminder-due 事件。
/// FIX007.6：本函数**只在"要发"时被调用**（`ReminderDecision` 由 `then_some` 产出）⇒ 无 `fire` 守卫。
/// PATCH012.8：payload 由"阈值分钟数"改为**完整文案字符串**（文案只在 Rust 一处定义）。
pub(super) fn deliver_reminder(
    app: &AppHandle,
    decision: ReminderDecision,
) -> Result<(), CommandError> {
    let text = reminder_text(decision.language, decision.refire, decision.threshold_min);
    if decision.notify_enabled {
        send_notification(app, &text);
    }
    app.emit("reminder-due", text)
        .map_err(|e| CommandError::Event(e.to_string()))
}

/// 系统通知（容错白名单：发送失败降级仅声音——错误落日志，不阻断事件）。
fn send_notification(app: &AppHandle, body: &str) {
    if let Err(err) = app
        .notification()
        .builder()
        .title("CapsulePulse")
        .body(body)
        .show()
    {
        crate::warn_diag(&format!("系统通知发送失败（降级仅声音）：{err}"));
    }
}

/// 提醒评估节拍（毫秒，FIX006.5；2026-10-17 用户定案**恢复精度**）：取 **100ms**，与前端
/// `session_status` 轮询（TimerCard `TICK_MS = 100`）和沙漏水位粒度**同档** ⇒ 保住"沙子流完
/// 那一刻响铃"的同步承诺（曾试 1000ms，响铃可滞后近 1 秒 ✗）。每拍只锁内存 + 算术（零查库），
/// 10Hz 唤醒成本可忽略。
const REMINDER_TICK_MS: u64 = 100;

/// 提醒评估内核（FIX006.5：**后端唯一评估者**）：达阈值 / 到重发点即返回决策，否则 None。
/// 会推进段内触发状态（`evaluate` 记 `last_fired`）——守候线程与单测共用同一入口；
/// 前端 `session_status` 只读快照、不再评估（杜绝两处实现与重复响铃）。锁序：session → settings → fire。
pub(super) fn reminder_check_inner<C: Clock>(
    ctx: &AppContext<C>,
) -> Result<Option<ReminderDecision>, CommandError> {
    let segment = lock(ctx)?.segment_secs();
    let (threshold_min, notify_enabled, fire_now, refire, language) = {
        let settings = poison("设置", ctx.settings.lock())?;
        let config = ReminderConfig::from_minutes(settings.threshold_min);
        let mut fire = poison("提醒", ctx.fire.lock())?;
        // `evaluate` 之前读 `last_fired`——有值即"本段此前已响过" ⇒ 本次是重发（PATCH012.8）
        let was_fired = fire.last_fired().is_some();
        let should = fire.evaluate(segment, &config);
        (
            settings.threshold_min,
            settings.notify_enabled,
            should,
            was_fired,
            crate::locale::resolve(&settings.language),
        )
    };
    Ok(fire_now.then_some(ReminderDecision {
        threshold_min,
        refire,
        notify_enabled,
        language,
    }))
}

/// 提醒评估守候线程（FIX006.5）：**不依赖前端轮询**——主窗收到托盘 / WebView 节流定时器 /
/// 前端崩溃时，提醒仍按阈值准时触发（与自动下班兜底线程同一条纪律：功能本体不押在前端活着上）。
/// 每 [`REMINDER_TICK_MS`]（100ms）评估一次；评估只读内存态（零查库）。
/// 失败仅落档不阻断——**本线程是 100ms 热循环，故两处失败都必须走 `warn_diag_once`**
/// （FIX007.1：锁中毒是终态、每拍落档会刷爆 `pulse.log`；与 `lib.rs` 悬停/菜单守候同款）。
pub(crate) fn spawn_reminder_watcher(app: &AppHandle) {
    // 热路径"只记一次"闩（一失败一闩；FIX007.1）
    static DELIVER_FAIL_LOGGED: AtomicBool = AtomicBool::new(false);
    static EVAL_FAIL_LOGGED: AtomicBool = AtomicBool::new(false);
    let app = app.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_millis(REMINDER_TICK_MS));
        let ctx = app.state::<AppContext>();
        match reminder_check_inner(&ctx) {
            Ok(Some(decision)) => {
                if let Err(err) = deliver_reminder(&app, decision) {
                    crate::warn_diag_once(
                        &DELIVER_FAIL_LOGGED,
                        &format!("提醒事件发送失败（后续同类失败不再重复记录）：{err}"),
                    );
                }
            }
            Ok(None) => {}
            Err(err) => crate::warn_diag_once(
                &EVAL_FAIL_LOGGED,
                &format!("提醒评估失败（后续同类失败不再重复记录）：{err}"),
            ),
        }
    });
}

/// 语言守候单步纯判据（PL030）：返回 `(下一 last, 是否广播)`。
/// 非 system ⇒ 清空；system + last 缺失 ⇒ 记当前、不广播（刚切到 system 时前端已应用）；
/// system + last 不同 ⇒ 记当前、广播；system + last 相同 ⇒ 保持、不广播。
fn locale_watch_step(mode: &str, last: Option<Locale>, current: Locale) -> (Option<Locale>, bool) {
    if mode != "system" {
        return (None, false);
    }
    match last {
        None => (Some(current), false),
        Some(prev) if prev != current => (Some(current), true),
        Some(_) => (last, false),
    }
}

/// 30 秒系统语言守候（PL030）：仅 `system` 模式轮询 `system_locale`，变化广播
/// `language-changed`；失败只记一次（热循环纪律）。非 Windows 的 `LANG` 进程内不变，等价 no-op。
pub(crate) fn spawn_locale_watcher(app: &AppHandle) {
    static WATCH_FAIL_LOGGED: AtomicBool = AtomicBool::new(false);
    let app = app.clone();
    std::thread::spawn(move || {
        let mut last = match app.state::<AppContext>().settings.lock() {
            Ok(settings) if settings.language == "system" => Some(crate::locale::system_locale()),
            _ => None,
        };
        loop {
            std::thread::sleep(std::time::Duration::from_secs(30));
            let ctx = app.state::<AppContext>();
            let mode = match ctx.settings.lock() {
                Ok(settings) => settings.language.clone(),
                Err(err) => {
                    crate::warn_diag_once(
                        &WATCH_FAIL_LOGGED,
                        &format!("语言守候：设置锁中毒（跳过本轮）：{err:?}"),
                    );
                    continue;
                }
            };
            let current = crate::locale::system_locale();
            let (next, should_emit) = locale_watch_step(&mode, last, current);
            last = next;
            if should_emit {
                if let Err(err) = app.emit("language-changed", current.as_tag()) {
                    crate::warn_diag_once(
                        &WATCH_FAIL_LOGGED,
                        &format!("语言守候：事件发送失败（后续同类失败不再重复记录）：{err}"),
                    );
                }
            }
        }
    });
}

/// 设置读取。
fn get_settings_inner<C: Clock>(ctx: &AppContext<C>) -> Result<ReminderSettings, CommandError> {
    Ok(poison("设置", ctx.settings.lock())?.clone())
}

/// 设置保存：校验 → 持久化 → 更新内存态（任一步失败不污染内存态）。
/// **窗口位置归 Rust 管辖**（PATCH001.4）：提交值只覆盖提醒字段，位置从内存态继承——否则
/// 设置板提交的陈旧副本会把用户刚挪的窗口位置抹回旧值（前端不参与位置读写）。
/// **在岗禁改自动下班小时**（PL025.5）：本班基准不可中途改（账目口径唯一）；**整日锁定**
/// （PATCH005.3）：今天一旦开启上班 → 基准今天内（含今天下班后）不可改，仅"第二天未上班"可改；
/// **阈值受限**（PATCH010.6，用户定案）：本段已触发过提醒 ⇒ 禁改（只有暂停后才能改）；
/// 未触发 ⇒ 须 ≥ ceil(本段分钟) + 1（改完仍留 ≥ 1 分钟余量，沙漏才能与铃响同刻流完）；
/// **热键归热键写路径管辖**（PL028.2）：本结构提交的热键字段从内存态继承，防陈旧副本抹掉刚录的新键。
/// 锁序 workday → session → settings → fire 单向合法（见 AppContext 注释）。
fn set_settings_inner<C: Clock>(
    ctx: &AppContext<C>,
    settings: &ReminderSettings,
) -> Result<(), CommandError> {
    let (
        inherited_pos,
        inherited_hotkeys,
        current_hours,
        current_threshold,
        on_duty,
        segment,
        fired,
    ) = {
        let workday = poison("工作日", ctx.workday.lock())?;
        // 锁序 workday → session → settings → fire：session 必须先于 settings 取用
        let segment = lock(ctx)?.segment_secs();
        let current = poison("设置", ctx.settings.lock())?;
        let fired = poison("提醒", ctx.fire.lock())?.last_fired().is_some();
        (
            current.window_pos,
            (
                current.hotkey_toggle_visible.clone(),
                current.hotkey_toggle_timer.clone(),
            ),
            current.workday_auto_out_hours,
            current.threshold_min,
            workday.is_on_duty(),
            segment,
            fired,
        )
    };
    // PATCH005.3 整日锁定：今天**一旦开启上班**（今天日历日内有打卡）→ 基准整日不可改（含今天
    // 下班后）；仅"第二天且未上班"可改——跨零点夜班过了零点即视为第二天，可改（与用户定案一致）。
    let today_start = crate::period::day_start_secs(
        &chrono::TimeZone::timestamp_opt(&chrono::Local, super::now_secs(ctx)?, 0)
            .single()
            .ok_or(CommandError::Clock)?,
    );
    let today_has_clock_in = poison("存储", ctx.storage.lock())?
        .events_between(today_start, today_start + 86_400)?
        .iter()
        .any(|(_, kind)| *kind == crate::workday::EventKind::ClockIn);
    if settings.workday_auto_out_hours != current_hours {
        if on_duty {
            return Err(CommandError::AutoOutLockedOnDuty(current_hours));
        }
        if today_has_clock_in {
            return Err(CommandError::AutoOutLockedToday(current_hours));
        }
    }
    // PATCH010.6（用户定案）：提醒阈值在"计时器启动后"受限——① 本段**已触发过** ⇒ 禁改
    // （只有暂停后才能改）；② 未触发 ⇒ 须 ≥ ceil(本段分钟) + 1（保证改完仍留 ≥ 1 分钟余量，
    // 沙漏才能与铃响同刻流完）。仅当阈值**真的变了**才拦（在岗时改开关 / 其它字段照常）。
    if settings.threshold_min != current_threshold {
        if fired {
            return Err(CommandError::ThresholdLockedAfterFire);
        }
        if !segment.is_zero() {
            let segment_min = segment.as_secs().div_ceil(60) as u32;
            let min = segment_min + 1;
            if settings.threshold_min < min {
                return Err(CommandError::ThresholdBelowElapsed { min, segment_min });
            }
        }
    }
    let mut merged = settings.clone();
    merged.window_pos = inherited_pos;
    merged.hotkey_toggle_visible = inherited_hotkeys.0;
    merged.hotkey_toggle_timer = inherited_hotkeys.1;
    merged.save(&ctx.settings_path)?;
    *poison("设置", ctx.settings.lock())? = merged;
    Ok(())
}

/// 读取提醒设置。
#[tauri::command]
pub fn get_settings(handle: State<'_, AppContext>) -> Result<ReminderSettings, CommandError> {
    get_settings_inner(&handle)
}

/// 保存提醒设置（校验 → 持久化 → 更新内存态，即时生效）。
/// PL028.3 起落库后再做两件窗口偏好副作用：应用置顶到主窗 + 同步双入口
/// （广播 prefs-changed + 托盘勾选态）——设置面板改偏好即时生效的唯一出口。
#[tauri::command]
pub fn set_settings(
    app: AppHandle,
    handle: State<'_, AppContext>,
    settings: ReminderSettings,
) -> Result<(), CommandError> {
    let previous_language = poison("设置", handle.settings.lock())?.language.clone();
    set_settings_inner(&handle, &settings)?;
    apply_always_on_top(&app, &handle);
    crate::sync_prefs_ui(&app);
    if previous_language != settings.language {
        emit_language_changed(&app, &handle);
    }
    Ok(())
}

/// 广播界面语言（PL030）：`language-changed` 载荷 = 已解析的 BCP-47 标签。
pub(crate) fn emit_language_changed<C: Clock>(app: &AppHandle, ctx: &AppContext<C>) {
    let tag = match ctx.settings.lock() {
        Ok(settings) => crate::locale::resolve(&settings.language).as_tag(),
        Err(err) => {
            crate::warn_diag(&format!("language-changed 读取失败（跳过广播）：{err:?}"));
            return;
        }
    };
    if let Err(err) = app.emit("language-changed", tag) {
        crate::warn_diag(&format!("language-changed 事件发送失败：{err}"));
    }
}

/// 解析界面语言（PL030）：`system` 走系统解析，显式值原样返回；非法严格报错。
#[tauri::command]
pub fn effective_language(mode: String) -> Result<String, CommandError> {
    if matches!(mode.as_str(), "system" | "zh-CN" | "en-US") {
        Ok(crate::locale::resolve(&mode).as_tag().to_string())
    } else {
        Err(CommandError::InvalidLanguage(mode))
    }
}

/// 窗口偏好项（PL028.3）：托盘右键菜单与设置面板双入口共用的开关标识。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PrefKind {
    /// 窗口置顶（恒在最前）
    AlwaysOnTop,
    /// 贴边吸附（拖动松手贴边停驻）
    SnapToEdge,
}

/// 窗口偏好快照（PL028.3）：`prefs-changed` 广播载荷——键名漂移从此编译期可查，
/// 前端回显与托盘勾选态共享同一份事实源（照 CT FIX005.9 结构化载荷纪律）。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrefsSnapshot {
    /// 窗口置顶开关
    pub always_on_top: bool,
    /// 贴边吸附开关
    pub snap_to_edge: bool,
}

/// 全量广播窗口偏好（PL028.3）：任一路径改动后调用，前端据此回显开关态。
/// 锁中毒跳过广播（纯同步层——落库已完成，不回滚不报错）。
pub(crate) fn emit_prefs_changed<C: Clock>(app: &AppHandle, ctx: &AppContext<C>) {
    let snapshot = match ctx.settings.lock() {
        Ok(settings) => PrefsSnapshot {
            always_on_top: settings.always_on_top,
            snap_to_edge: settings.snap_to_edge,
        },
        Err(err) => {
            crate::warn_diag(&format!("prefs-changed 读取失败（跳过广播）：{err:?}"));
            return;
        }
    };
    if let Err(err) = app.emit("prefs-changed", snapshot) {
        crate::warn_diag(&format!("prefs-changed 广播失败：{err}"));
    }
}

/// 读单个窗口偏好（PL028.3）：托盘菜单路径取当前值（取反后写回）。
pub(crate) fn window_pref<C: Clock>(
    ctx: &AppContext<C>,
    kind: PrefKind,
) -> Result<bool, CommandError> {
    let settings = poison("设置", ctx.settings.lock())?;
    Ok(match kind {
        PrefKind::AlwaysOnTop => settings.always_on_top,
        PrefKind::SnapToEdge => settings.snap_to_edge,
    })
}

/// 写单个窗口偏好（PL028.3 单一写路径）：落库 + 置顶即时应用到主窗。托盘菜单与设置
/// 面板共用；广播与托盘勾选态由调用方经 [`crate::sync_prefs_ui`] 收口（单一同步出口）。
pub(crate) fn set_window_pref<C: Clock>(
    app: &AppHandle,
    ctx: &AppContext<C>,
    kind: PrefKind,
    on: bool,
) -> Result<(), CommandError> {
    set_window_pref_core(ctx, kind, on)?;
    if let PrefKind::AlwaysOnTop = kind {
        apply_always_on_top(app, ctx);
    }
    Ok(())
}

/// [`set_window_pref`] 核心实现：更新内存态 + 原子落盘（窗口操作在壳层；直测 = 临时
/// 路径内存库，禁触真实用户数据）。
/// FIX007.2：**锁内取副本 → 锁外落盘 → 成功后才替换内存**（与 [`set_hotkey_core`] 同款范式）。
fn set_window_pref_core<C: Clock>(
    ctx: &AppContext<C>,
    kind: PrefKind,
    on: bool,
) -> Result<(), CommandError> {
    let mut merged = poison("设置", ctx.settings.lock())?.clone();
    match kind {
        PrefKind::AlwaysOnTop => merged.always_on_top = on,
        PrefKind::SnapToEdge => merged.snap_to_edge = on,
    }
    merged.save(&ctx.settings_path)?;
    *poison("设置", ctx.settings.lock())? = merged;
    Ok(())
}

/// 把置顶设置应用到主窗（PL028.3）：失败落日志不阻断——设置已落库，下次启动 setup
/// 按 config 重应用即自愈（窗口为装饰层，不反噬业务；容错白名单登记项）。
pub(crate) fn apply_always_on_top<C: Clock>(app: &AppHandle, ctx: &AppContext<C>) {
    let on = match ctx.settings.lock() {
        Ok(settings) => settings.always_on_top,
        Err(err) => {
            crate::warn_diag(&format!("设置锁中毒，置顶未应用：{err:?}"));
            return;
        }
    };
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if let Err(err) = window.set_always_on_top(on) {
        crate::warn_diag(&format!("置顶应用失败：{err}"));
    }
}

/// 快捷键动作标识（PL028.2）：两条动作共用一条写命令与一套录键 UI。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HotkeyAction {
    /// 窗口显隐切换（"显" = 显示 + 聚焦主窗）
    ToggleVisible,
    /// 工作 / 休息切换
    ToggleTimer,
}

impl HotkeyAction {
    /// 读该动作当前落库的组合串（缺省值见 settings.rs）。
    fn current<C: Clock>(self, ctx: &AppContext<C>) -> Result<String, CommandError> {
        let settings = poison("设置", ctx.settings.lock())?;
        Ok(match self {
            HotkeyAction::ToggleVisible => settings.hotkey_toggle_visible.clone(),
            HotkeyAction::ToggleTimer => settings.hotkey_toggle_timer.clone(),
        })
    }
}

/// 按动作注册全局热键（PL028.2）：`on_shortcut` 注册 + 挂处理函数（注册失败上抛字符串，
/// 命令层据此回滚；启动路径仅落日志）。处理函数只认 `Pressed`（防按/放双触发）。
pub(crate) fn register_action(
    app: &AppHandle,
    action: HotkeyAction,
    combo: &str,
) -> Result<(), String> {
    app.global_shortcut()
        .on_shortcut(combo, move |app, _shortcut, event| {
            if event.state != ShortcutState::Pressed {
                return;
            }
            match action {
                HotkeyAction::ToggleVisible => crate::toggle_main_window(app),
                HotkeyAction::ToggleTimer => {
                    let ctx = app.state::<AppContext>();
                    if let Err(err) = super::session::toggle_session(&ctx) {
                        crate::warn_diag(&format!("热键计时切换失败：{err}"));
                    }
                }
            }
        })
        .map_err(|err| err.to_string())
}

/// 写全局热键（PL028.2 单一写路径）：校验规范化 → 撤旧 → 注册（失败则回滚旧注册并上抛，
/// 内存态与磁盘不动）→ 落库。
///
/// FIX008.1：**不再"无变化早退"**——配置串相同 ≠ 运行态已注册（启动注册可失败、仅落日志
/// 放行，见容错白名单 PL028.2 条）。同串也走一次"先撤后建"，把"配置在、热键却没注册"的
/// 缺口救回来；失败照下面分支上抛（用户主动操作要即时反馈）并回滚旧注册。
///
/// # 返回
/// 规范化后的组合串——前端据此回显，与落库值同源。
#[tauri::command]
pub fn set_hotkey(
    app: AppHandle,
    handle: State<'_, AppContext>,
    action: HotkeyAction,
    combo: String,
) -> Result<String, CommandError> {
    let normalized = crate::hotkey::parse(&combo)?;
    let old = action.current(&handle)?;
    let unchanged = normalized == old;
    // 撤旧：旧键可能本就没注册成功（启动注册失败仅日志），故失败也仅记、继续换新
    if let Err(err) = app.global_shortcut().unregister(old.as_str()) {
        crate::warn_diag(&format!("旧热键撤销失败（继续换新）：{err}"));
    }
    if let Err(err) = register_action(&app, action, &normalized) {
        // 回滚：恢复旧注册（失败仅日志——旧键可用性交由下次启动按 config 恢复）
        if let Err(rollback) = register_action(&app, action, &old) {
            crate::warn_diag(&format!("旧热键回滚注册失败：{rollback}"));
        }
        return Err(CommandError::HotkeyRegister(format!(
            "快捷键注册失败（已保留 {old}）：{err}"
        )));
    }
    if unchanged {
        // 配置未变：上面那步已把注册态补齐 ⇒ 无需落盘/写内存（值本就一致）
        return Ok(normalized);
    }
    // FIX006.12：落盘/内存更新失败 ⇒ **回滚注册**（此刻新键已生效、旧键已撤；不回滚会出现
    // "运行态 = 新键、config = 旧键"的不一致——界面报失败却能用新键，重启后新键又失效）
    if let Err(err) = set_hotkey_core(&handle, action, &normalized) {
        if let Err(un) = app.global_shortcut().unregister(normalized.as_str()) {
            crate::warn_diag(&format!("新热键撤销失败（回滚中）：{un}"));
        }
        if let Err(rollback) = register_action(&app, action, &old) {
            crate::warn_diag(&format!("旧热键回滚注册失败：{rollback}"));
        }
        return Err(err);
    }
    Ok(normalized)
}

/// [`set_hotkey`] 核心实现：更新内存态 + 原子落盘（注册在壳层；直测 = 临时路径内存库，
/// 禁触真实用户数据）。
/// FIX007.2：**锁内取副本 → 锁外落盘 → 成功后才替换内存**（照 `set_settings_inner` 范式）——
/// 落盘失败时内存与磁盘都不动（原实现先改内存 ⇒ 后续"无变化早退"会把"重录同一组合"误判为
/// 无变化而跳过注册；且持锁做文件 IO 会拖住 100ms 链路上取 settings 锁者）。
fn set_hotkey_core<C: Clock>(
    ctx: &AppContext<C>,
    action: HotkeyAction,
    combo: &str,
) -> Result<(), CommandError> {
    let mut merged = poison("设置", ctx.settings.lock())?.clone();
    match action {
        HotkeyAction::ToggleVisible => merged.hotkey_toggle_visible = combo.to_string(),
        HotkeyAction::ToggleTimer => merged.hotkey_toggle_timer = combo.to_string(),
    }
    merged.save(&ctx.settings_path)?;
    *poison("设置", ctx.settings.lock())? = merged;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::test_support::{begin_duty, ctx, secs, FakeClock};
    use crate::settings::WindowPos;

    /// FIX007.2：**落盘失败时内存态与磁盘都不动**——原实现先改内存 ⇒ 内存被污染，后续
    /// `set_hotkey` 的"无变化早退"会把"重录同一组合"误判为无变化而**跳过注册**（界面报成功、
    /// 键实际未注册）。本条同时覆盖"锁外落盘"（不再持 settings 锁做文件 IO）。
    #[test]
    fn settings_write_paths_keep_memory_on_save_failure() {
        let mut ctx = ctx(FakeClock::new());
        // 造"不可写"：设置路径落在一个**普通文件**下面 ⇒ 落盘必失败（跨平台确定）
        let blocker = crate::commands::test_support::temp_settings_path("blocker");
        std::fs::write(&blocker, b"x").unwrap();
        ctx.settings_path = blocker.join("config.json");

        let before = get_settings_inner(&ctx).unwrap();
        assert!(
            set_hotkey_core(&ctx, HotkeyAction::ToggleVisible, "Ctrl+Alt+Z").is_err(),
            "热键落盘失败应上抛"
        );
        assert!(
            set_window_pref_core(&ctx, PrefKind::AlwaysOnTop, true).is_err(),
            "窗口偏好落盘失败应上抛"
        );
        assert_eq!(
            get_settings_inner(&ctx).unwrap(),
            before,
            "内存态必须保持旧值（不得被落盘失败污染）"
        );
        assert!(!ctx.settings_path.exists(), "磁盘不得出现半成品文件");

        let _ = std::fs::remove_file(&blocker);
    }

    /// T4a：set_settings 校验 + 持久化 + 内存态更新；非法阈值被拒。
    #[test]
    fn settings_set_persists_and_validates() {
        let mut ctx = ctx(FakeClock::new());
        // 独立设置文件：避免与同模块其他用例争用 temp_settings_path("ctx")（并行执行会互相覆盖）
        ctx.settings_path = crate::commands::test_support::temp_settings_path("settings-set");
        let s = ReminderSettings {
            threshold_min: 30,
            sound_enabled: false,
            notify_enabled: true,
            language: "system".to_string(),
            workday_auto_out_hours: 9,
            always_on_top: false,
            snap_to_edge: true,
            hotkey_toggle_visible: "Alt+Shift+S".to_string(),
            hotkey_toggle_timer: "Alt+Shift+P".to_string(),
            window_pos: None,
        };
        set_settings_inner(&ctx, &s).unwrap();
        assert_eq!(get_settings_inner(&ctx).unwrap(), s);
        assert!(std::fs::read_to_string(&ctx.settings_path)
            .unwrap()
            .contains("\"threshold_min\": 30"));

        let bad = ReminderSettings {
            threshold_min: 0,
            sound_enabled: true,
            notify_enabled: true,
            language: "system".to_string(),
            workday_auto_out_hours: 8,
            always_on_top: false,
            snap_to_edge: true,
            hotkey_toggle_visible: "Alt+Shift+S".to_string(),
            hotkey_toggle_timer: "Alt+Shift+P".to_string(),
            window_pos: None,
        };
        assert!(matches!(
            set_settings_inner(&ctx, &bad),
            Err(CommandError::Settings(
                crate::settings::SettingsError::InvalidThreshold { got: 0, .. }
            ))
        ));
    }

    /// PATCH005.3 整日锁定：今天已开启上班（含今天下班后）→ 改小时数被拒；无今日打卡 → 放行。
    #[test]
    fn auto_out_hours_locked_for_whole_day() {
        let mut ctx = ctx(FakeClock::new());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("auto-out-lock");
        begin_duty(&ctx); // 今天打卡（clock_in 落在"今天"日历日内）
        let s = ReminderSettings {
            workday_auto_out_hours: 6,
            ..get_settings_inner(&ctx).unwrap()
        };
        assert!(
            matches!(
                set_settings_inner(&ctx, &s),
                Err(CommandError::AutoOutLockedOnDuty(_))
            ),
            "在岗中：拒改（既有口径优先命中）"
        );
        // 今天下班后：非在岗，但今天已有打卡 → 整日锁定同样拒改
        crate::commands::workday::clock_out_inner(&ctx, 2_000, crate::workday::EventKind::ClockOut)
            .unwrap();
        assert!(
            matches!(
                set_settings_inner(&ctx, &s),
                Err(CommandError::AutoOutLockedToday(_))
            ),
            "今天下班后仍整日锁定（非在岗但今日已有打卡）"
        );
    }

    /// PATCH010.6：计时器启动后阈值下限 = ceil(本段分钟) + 1（已过 2:30 ⇒ 最低 4）。
    #[test]
    fn set_settings_rejects_threshold_below_elapsed() {
        let clock = FakeClock::new();
        let mut ctx = ctx(clock.clone());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("threshold-floor");
        begin_duty(&ctx); // 打卡即工作 → Running
        clock.advance(secs(150)); // 本段 2:30
        let base = get_settings_inner(&ctx).unwrap();
        let too_low = ReminderSettings {
            threshold_min: 3, // < ceil(2.5) + 1 = 4
            ..base.clone()
        };
        assert!(matches!(
            set_settings_inner(&ctx, &too_low),
            Err(CommandError::ThresholdBelowElapsed {
                min: 4,
                segment_min: 3
            })
        ));
        let at_floor = ReminderSettings {
            threshold_min: 4,
            ..base
        };
        set_settings_inner(&ctx, &at_floor).unwrap();
        assert_eq!(get_settings_inner(&ctx).unwrap().threshold_min, 4);
    }

    /// PATCH010.6：本段已触发过提醒 ⇒ 禁改阈值（只有暂停后才能改）。
    #[test]
    fn set_settings_rejects_threshold_after_fire() {
        let clock = FakeClock::new();
        let mut ctx = ctx(clock.clone());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("threshold-lock");
        begin_duty(&ctx);
        clock.advance(secs(3_000)); // 满 50 分钟（默认阈值）⇒ 触发并写入 last_fired
        assert!(
            reminder_check_inner(&ctx).unwrap().is_some(),
            "恰达阈值应触发"
        );

        let changed = ReminderSettings {
            threshold_min: 60,
            ..get_settings_inner(&ctx).unwrap()
        };
        assert!(matches!(
            set_settings_inner(&ctx, &changed),
            Err(CommandError::ThresholdLockedAfterFire)
        ));

        // 暂停（clear）后恢复可改：下限 = ceil(50) + 1 = 51 ⇒ 60 放行
        poison("提醒", ctx.fire.lock()).unwrap().clear();
        set_settings_inner(&ctx, &changed).unwrap();
        assert_eq!(get_settings_inner(&ctx).unwrap().threshold_min, 60);
    }

    /// PATCH010.6：已触发时只改**其它字段**（阈值不变）照常通过——校验只在阈值真的变了时生效。
    #[test]
    fn set_settings_allows_other_fields_while_locked() {
        let clock = FakeClock::new();
        let mut ctx = ctx(clock.clone());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("threshold-others");
        begin_duty(&ctx);
        clock.advance(secs(3_000));
        assert!(reminder_check_inner(&ctx).unwrap().is_some());

        let base = get_settings_inner(&ctx).unwrap();
        let toggled = !base.notify_enabled;
        let other = ReminderSettings {
            notify_enabled: toggled,
            snap_to_edge: !base.snap_to_edge,
            ..base
        };
        set_settings_inner(&ctx, &other).unwrap();
        let after = get_settings_inner(&ctx).unwrap();
        assert_eq!(after.notify_enabled, toggled, "其它字段照常生效");
        assert_eq!(after.threshold_min, 50, "阈值未被改动");
    }

    /// PATCH012.8 / PL030：提醒文案——首次带阈值、重发换句式；中英两套逐字断言。
    #[test]
    fn reminder_text_first_vs_refire() {
        assert_eq!(
            reminder_text(Locale::ZhCn, false, 50),
            "～旦_(´ー｀*) CHILL，连续工作 50 分钟，快休息！"
        );
        assert_eq!(
            reminder_text(Locale::ZhCn, true, 50),
            "～旦_(´ー｀*) CHILL，还没休息吗？快休息！"
        );
        assert_eq!(
            reminder_text(Locale::EnUs, false, 50),
            "～旦_(´ー｀*) CHILL, Worked 50 min straight — take a break!"
        );
        assert_eq!(
            reminder_text(Locale::EnUs, true, 50),
            "～旦_(´ー｀*) CHILL, Still working? Take a break!"
        );
    }

    /// PL030：语言守候只在 system 模式且语言真的变化时广播。
    #[test]
    fn locale_watch_step_only_emits_on_system_change() {
        assert_eq!(
            locale_watch_step("zh-CN", Some(Locale::EnUs), Locale::ZhCn),
            (None, false)
        );
        assert_eq!(
            locale_watch_step("system", None, Locale::ZhCn),
            (Some(Locale::ZhCn), false)
        );
        assert_eq!(
            locale_watch_step("system", Some(Locale::EnUs), Locale::ZhCn),
            (Some(Locale::ZhCn), true)
        );
        assert_eq!(
            locale_watch_step("system", Some(Locale::ZhCn), Locale::ZhCn),
            (Some(Locale::ZhCn), false)
        );
    }

    /// PATCH001.4：整结构覆盖不抹窗口位置（位置归 Rust 管辖，命令层从内存态继承）。
    /// 播种方式与生产一致 = 直接写内存态（`save_window_position` 就是这么做的），
    /// 再走设置板路径提交一份不含位置的副本，断言位置未被抹。
    #[test]
    fn settings_set_preserves_window_pos() {
        let mut ctx = ctx(FakeClock::new());
        // 独立设置文件：避免与同模块其他用例争用 temp_settings_path("ctx")（并行执行会互相覆盖）
        ctx.settings_path =
            crate::commands::test_support::temp_settings_path("preserve-window-pos");
        {
            let mut settings = ctx.settings.lock().unwrap();
            settings.window_pos = Some(WindowPos { x: 320, y: 80 });
            settings.save(&ctx.settings_path).unwrap();
        }

        // 前端提交的副本不含位置（None）→ 位置应保留，提醒字段照常覆盖
        let incoming = ReminderSettings {
            threshold_min: 30,
            ..ReminderSettings::default()
        };
        assert_eq!(incoming.window_pos, None);
        set_settings_inner(&ctx, &incoming).unwrap();

        let after = get_settings_inner(&ctx).unwrap();
        assert_eq!(after.threshold_min, 30, "提醒字段照常覆盖");
        assert_eq!(
            after.window_pos,
            Some(WindowPos { x: 320, y: 80 }),
            "窗口位置未被抹"
        );
        assert!(std::fs::read_to_string(&ctx.settings_path)
            .unwrap()
            .contains("\"x\": 320"));
    }

    /// PL028.3：窗口偏好写路径 core 直测——托盘与设置面板共用的落库口径（临时路径
    /// 内存库，禁触真实用户数据）；读回一致 + 另一字段不受牵连。
    #[test]
    fn window_pref_set_and_get_roundtrip() {
        let mut ctx = ctx(FakeClock::new());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("window-pref");
        assert!(
            !window_pref(&ctx, PrefKind::AlwaysOnTop).unwrap(),
            "置顶缺省关"
        );
        assert!(
            window_pref(&ctx, PrefKind::SnapToEdge).unwrap(),
            "贴边缺省开"
        );

        set_window_pref_core(&ctx, PrefKind::AlwaysOnTop, true).unwrap();
        assert!(window_pref(&ctx, PrefKind::AlwaysOnTop).unwrap());
        assert!(
            window_pref(&ctx, PrefKind::SnapToEdge).unwrap(),
            "另一字段不受牵连"
        );

        set_window_pref_core(&ctx, PrefKind::SnapToEdge, false).unwrap();
        assert!(!window_pref(&ctx, PrefKind::SnapToEdge).unwrap());

        // 落盘重读确认持久化（重启后由 setup 应用）
        let loaded = crate::settings::ReminderSettings::load(&ctx.settings_path).unwrap();
        assert!(loaded.always_on_top && !loaded.snap_to_edge);
    }

    /// PL028.3：prefs-changed 载荷键名契约锁定——前端回显按此键名取值，
    /// 新增偏好字段须同步补断言防键名漂移（照 CT 同款契约纪律）。
    #[test]
    fn prefs_snapshot_serialization_contract() {
        let json = serde_json::to_string(&PrefsSnapshot {
            always_on_top: true,
            snap_to_edge: false,
        })
        .unwrap();
        assert!(json.contains("\"always_on_top\":true"));
        assert!(json.contains("\"snap_to_edge\":false"));
    }

    /// PL028.2：热键写路径 core 直测——规范化串落库 + 回读一致 + 另一条动作不受牵连
    /// （临时路径内存库，禁触真实用户数据）。
    #[test]
    fn hotkey_set_persists_normalized_combo() {
        let mut ctx = ctx(FakeClock::new());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("hotkey-set");
        assert_eq!(
            get_settings_inner(&ctx).unwrap().hotkey_toggle_visible,
            "Alt+Shift+S",
            "缺省值 = 原硬编码热键"
        );
        set_hotkey_core(&ctx, HotkeyAction::ToggleVisible, "Ctrl+Alt+C").unwrap();
        let after = get_settings_inner(&ctx).unwrap();
        assert_eq!(after.hotkey_toggle_visible, "Ctrl+Alt+C");
        assert_eq!(after.hotkey_toggle_timer, "Alt+Shift+P", "另一条不受牵连");
        // 落盘重读确认持久化（重启由 setup 按 config 注册）
        let loaded = ReminderSettings::load(&ctx.settings_path).unwrap();
        assert_eq!(loaded.hotkey_toggle_visible, "Ctrl+Alt+C");
    }

    /// PL028.2：设置面板整结构提交不抹热键（热键归热键写路径管辖，命令层从内存态继承）。
    #[test]
    fn settings_set_preserves_hotkeys() {
        let mut ctx = ctx(FakeClock::new());
        ctx.settings_path = crate::commands::test_support::temp_settings_path("preserve-hotkeys");
        set_hotkey_core(&ctx, HotkeyAction::ToggleTimer, "Ctrl+Alt+T").unwrap();

        // 前端提交的副本不含新热键（陈旧默认值）→ 热键应保留，提醒字段照常覆盖
        let incoming = ReminderSettings {
            threshold_min: 30,
            ..ReminderSettings::default()
        };
        set_settings_inner(&ctx, &incoming).unwrap();

        let after = get_settings_inner(&ctx).unwrap();
        assert_eq!(after.threshold_min, 30, "提醒字段照常覆盖");
        assert_eq!(after.hotkey_toggle_timer, "Ctrl+Alt+T", "热键未被抹");
    }

    /// PL028.2：HotkeyAction 载荷键名契约锁定（前端按 snake_case 动作名传参）。
    #[test]
    fn hotkey_action_serialization_contract() {
        assert_eq!(
            serde_json::to_string(&HotkeyAction::ToggleVisible).unwrap(),
            "\"toggle_visible\""
        );
        assert_eq!(
            serde_json::to_string(&HotkeyAction::ToggleTimer).unwrap(),
            "\"toggle_timer\""
        );
    }

    /// PL025.5：在岗期间禁改自动下班小时数（本班基准不可中途改）；其余字段照常可改；
    /// 未在岗可改。
    #[test]
    fn settings_set_rejects_auto_hours_change_on_duty() {
        let duty_ctx = ctx(FakeClock::new());
        begin_duty(&duty_ctx); // 上班 → 在岗（默认 8h）

        let changed = ReminderSettings {
            workday_auto_out_hours: 9,
            ..ReminderSettings::default()
        };
        assert!(matches!(
            set_settings_inner(&duty_ctx, &changed),
            Err(CommandError::AutoOutLockedOnDuty(8))
        ));

        // 其余字段照常可改（hours 维持 8）
        let others = ReminderSettings {
            threshold_min: 30,
            ..ReminderSettings::default()
        };
        set_settings_inner(&duty_ctx, &others).unwrap();
        let after = get_settings_inner(&duty_ctx).unwrap();
        assert_eq!(after.threshold_min, 30, "在岗不拦其他字段");
        assert_eq!(after.workday_auto_out_hours, 8, "小时数未被改动");

        // 未在岗：可改
        let off_ctx = ctx(FakeClock::new());
        set_settings_inner(&off_ctx, &changed).unwrap();
        assert_eq!(
            get_settings_inner(&off_ctx).unwrap().workday_auto_out_hours,
            9
        );
    }
}
