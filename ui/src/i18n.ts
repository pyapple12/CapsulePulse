/**
 * 界面文案字典与语言切换（PL030）。
 *
 * 设计：`zhCN` 是 key 事实源（`as const`），`enUS` 用 `Record<keyof typeof zhCN, string>`
 * 强制 key 对齐；`t()` 读响应式 `locale`，组件只写 key、不写中文。
 * 首帧语言由 Rust 的 `initialization_script` 注入 `window.__CP_LOCALE__`（C 分支）；
 * B 分支由 localStorage 镜像兜底；两者都没有时默认中文。
 */
import { ref } from "vue";
import { invoke } from "@tauri-apps/api/core";

export type Locale = "zh-CN" | "en-US";
export type LanguageMode = "system" | Locale;

/** 中文 = key 事实源：所有用户可见文案 key 在此定义。 */
export const zhCN = {
  "app.stats": "统计",
  "app.settings": "设置",
  "app.autoOutBanner": "已于 {time} 自动下班",
  "app.recoveryBanner": "上次未打卡下班就离开了，已按 {time} 结束工作记账；要继续请重新打卡",
  "app.confirmInTitle": "确认上班打卡",
  "app.confirmOutTitle": "打卡下班喽！",
  "app.confirmInMessage": "(・∀・) EXCITED 上班啦！",
  "app.confirmOutMessage": "＼(＾▽＾)／ YAY, Party!!!",
  "celebrate.in": "开工！",
  "celebrate.out": "收工！",
  "app.autoOutTitle": "即将自动下班",
  "app.autoOutMessage": "今日在岗累计满 {hours} 小时，到点将自动下班。",
  "app.autoOutNote": "剩余 {seconds} 秒",
  "app.autoOutNow": "正在自动下班…",
  "app.clockOut": "下班",
  "app.overtime": "加班",
  "app.statsFail": "数据刷新失败，正在自动重试",
  "app.settingsLoadFail": "设置加载失败，请重启应用重试",
  "app.languageFail": "语言切换失败",
  "app.hideToTrayFail": "缩回托盘失败",
  "app.clockInFail": "打卡失败",
  "app.clockOutFail": "下班失败",
  "app.overtimeFail": "加班失败",
  "app.reminderListenFail": "提醒监听注册失败",
  "app.recoveryFail": "恢复提示加载失败",
  "app.autoOutListenFail": "自动下班提示监听失败",
  "app.autoOutListenRegisterFail": "自动下班提示监听注册失败",
  "app.autoOutPullFail": "自动下班提示拉取失败",
  "app.hotkeySaveFail": "快捷键保存失败：{label}",

  "hotkey.empty": "热键组合为空",
  "hotkey.noModifier": "缺少修饰键",
  "hotkey.noMain": "缺少主键",
  "hotkey.unsupported": "不支持的按键",
  "hotkey.duplicate": "重复的按键段",
  "hotkey.tooMany": "按键过多",
  "hotkey.poisoned": "设置锁已中毒",
  "hotkey.registerFail": "快捷键注册失败",
  "hotkey.fallback": "保存失败",

  "timer.clockIn": "上班",
  "timer.clockOut": "下班",
  "timer.work": "工作",
  "timer.rest": "休息",
  "timer.reset": "重置",
  "timer.hourglassAria": "提醒阈值沙漏",
  "timer.actionFail": "操作失败",

  "stats.duty": "在岗",
  "stats.work": "工作",
  "stats.rest": "休息",
  "stats.todayDetail": "今日明细",
  "stats.dailyAvg": "日均",
  "stats.noHistory": "—",
  "stats.today": "今",
  "stats.prevDay": "前一日",
  "stats.nextDay": "后一日",
  "stats.dayOff": "休假日",
  "stats.notClockedIn": "未上班",
  "stats.onDuty": "在岗中",
  "stats.paused": "暂下班",
  "stats.ended": "已下班",
  "stats.detailToday": "今日明细",
  "stats.detailDate": "{date}明细",
  "stats.empty": "本日无打卡记录",
  "stats.back": "返回统计",
  "stats.ongoing": "至今",
  "stats.dayLabel": "{date} · {weekday} · {state}",
  "stats.axisStart": "上班",
  "stats.axisEnd": "下班",

  "settings.threshold": "提醒阈值（分钟）",
  "settings.thresholdLocked": "本段已触发提醒，暂停后可改",
  "settings.thresholdDesc": "连续工作达到阈值提醒休息",
  "settings.decrease": "减少",
  "settings.increase": "增加",
  "settings.notify": "提醒通知",
  "settings.notifyDesc": "达到阈值发送系统通知并播放提示音",
  "settings.autoOut": "自动下班（小时）",
  "settings.autoOutLocked": "今日已开启上班，明日上班前可改",
  "settings.autoOutRange": "上限 {min}~{max} 小时",
  "settings.alwaysOnTop": "窗口置顶",
  "settings.alwaysOnTopDesc": "窗口恒在最前",
  "settings.snap": "贴边吸附",
  "settings.snapDesc": "拖动松手自动贴边停驻",
  "settings.hotkeyVisible": "显隐快捷键",
  "settings.hotkeyVisibleRecording": "按下新组合键（Esc 取消）",
  "settings.hotkeyVisibleDesc": "全局唤起 / 收起主窗",
  "settings.hotkeyTimer": "状态快捷键",
  "settings.hotkeyTimerDesc": "全局切换工作 / 休息",
  "settings.language": "语言",
  "settings.languageDesc": "界面语言",
  "settings.languageSystem": "System",
  "settings.languageZh": "中文",
  "settings.languageEn": "EN",
  "settings.saveFail": "设置保存失败",
  "settings.recording": "录制中…",

  "confirm.ok": "确认",
  "confirm.cancel": "取消",

  "tray.focusMain": "聚焦主窗",
  "tray.toggleTimer": "切换状态",
  "tray.alwaysOnTop": "窗口置顶",
  "tray.snap": "贴边吸附",
  "tray.quit": "退出",

  "hover.notClockedIn": "未在岗",
  "hover.loading": "加载中…",
  "hover.paused": "暂下班",
  "hover.shift": "本班",
  "hover.overtime1": "1st 加班",
  "hover.overtime2": "2nd 加班",
  "hover.remaining": "剩余",
  "hover.work": "工作",
  "hover.rest": "休息",
  "hover.untilReminder": "离休息提醒",
  "hover.untilReminderValue": "{minutes} 分钟",

  "unit.hour": "小时",
  "unit.minute": "分钟",
  "unit.minuteShort": "分",
  "unit.second": "秒",

  "weekday.1": "一",
  "weekday.2": "二",
  "weekday.3": "三",
  "weekday.4": "四",
  "weekday.5": "五",
  "weekday.6": "六",
  "weekday.7": "日",
} as const;

/** 英文：必须与中文 key 完全一致（缺 key 编译报错）。 */
export const enUS: Record<keyof typeof zhCN, string> = {
  "app.stats": "Stats",
  "app.settings": "Settings",
  "app.autoOutBanner": "Auto clock-out at {time}",
  "app.recoveryBanner": "Missed clock-out; end booked at {time}.",
  "app.confirmInTitle": "Clock in?",
  "app.confirmOutTitle": "Clock out?",
  "app.confirmInMessage": "(・∀・) Clocking in!",
  "app.confirmOutMessage": "＼(＾▽＾)／ Party!!!",
  "celebrate.in": "Let's go!",
  "celebrate.out": "Day done!",
  "app.autoOutTitle": "Auto clock-out soon",
  "app.autoOutMessage": "Duty reaches {hours}h; auto clock-out.",
  "app.autoOutNote": "{seconds}s left",
  "app.autoOutNow": "Clocking out…",
  "app.clockOut": "Clock out",
  "app.overtime": "Overtime",
  "app.statsFail": "Refresh failed; retrying",
  "app.settingsLoadFail": "Settings load failed; restart.",
  "app.languageFail": "Language switch failed",
  "app.hideToTrayFail": "Hide to tray failed",
  "app.clockInFail": "Clock-in failed",
  "app.clockOutFail": "Clock-out failed",
  "app.overtimeFail": "Overtime failed",
  "app.reminderListenFail": "Reminder listener failed",
  "app.recoveryFail": "Recovery notice failed",
  "app.autoOutListenFail": "Auto-out listener failed",
  "app.autoOutListenRegisterFail": "Auto-out listener failed",
  "app.autoOutPullFail": "Auto-out notice failed",
  "app.hotkeySaveFail": "Hotkey failed: {label}",

  "hotkey.empty": "Hotkey is empty",
  "hotkey.noModifier": "Modifier missing",
  "hotkey.noMain": "Main key missing",
  "hotkey.unsupported": "Unsupported key",
  "hotkey.duplicate": "Duplicate key",
  "hotkey.tooMany": "Too many keys",
  "hotkey.poisoned": "Settings lock poisoned",
  "hotkey.registerFail": "Hotkey failed",
  "hotkey.fallback": "Save failed",

  "timer.clockIn": "Clock in",
  "timer.clockOut": "Clock out",
  "timer.work": "Work",
  "timer.rest": "Rest",
  "timer.reset": "Reset",
  "timer.hourglassAria": "Reminder hourglass",
  "timer.actionFail": "Action failed",

  "stats.duty": "Duty",
  "stats.work": "Work",
  "stats.rest": "Rest",
  "stats.todayDetail": "Today's detail",
  "stats.dailyAvg": "Daily avg",
  "stats.noHistory": "—",
  "stats.today": "Now",
  "stats.prevDay": "Prev",
  "stats.nextDay": "Next",
  "stats.dayOff": "Day off",
  "stats.notClockedIn": "Not clocked in",
  "stats.onDuty": "On duty",
  "stats.paused": "Paused",
  "stats.ended": "Clocked out",
  "stats.detailToday": "Today's detail",
  "stats.detailDate": "{date} detail",
  "stats.empty": "No records",
  "stats.back": "Back",
  "stats.ongoing": "now",
  "stats.dayLabel": "{date} · {weekday} · {state}",
  "stats.axisStart": "Clock in",
  "stats.axisEnd": "Clock out",

  "settings.threshold": "Reminder (min)",
  "settings.thresholdLocked": "Fired; pause to edit",
  "settings.thresholdDesc": "Rest reminder at this mark",
  "settings.decrease": "Decrease",
  "settings.increase": "Increase",
  "settings.notify": "Reminder",
  "settings.notifyDesc": "Notification + sound",
  "settings.autoOut": "Auto clock-out (h)",
  "settings.autoOutLocked": "Locked after clock-in",
  "settings.autoOutRange": "{min}–{max} h",
  "settings.alwaysOnTop": "Always on top",
  "settings.alwaysOnTopDesc": "Stay above other windows",
  "settings.snap": "Snap to edge",
  "settings.snapDesc": "Snap to screen edge",
  "settings.hotkeyVisible": "Show/hide key",
  "settings.hotkeyVisibleRecording": "Press keys (Esc cancels)",
  "settings.hotkeyVisibleDesc": "Show / hide window",
  "settings.hotkeyTimer": "Timer key",
  "settings.hotkeyTimerDesc": "Work / rest toggle",
  "settings.language": "Language",
  "settings.languageDesc": "UI language",
  "settings.languageSystem": "System",
  "settings.languageZh": "中文",
  "settings.languageEn": "EN",
  "settings.saveFail": "Settings save failed",
  "settings.recording": "Recording…",

  "confirm.ok": "OK",
  "confirm.cancel": "Cancel",

  "tray.focusMain": "Show window",
  "tray.toggleTimer": "Toggle timer",
  "tray.alwaysOnTop": "Always on top",
  "tray.snap": "Snap to edge",
  "tray.quit": "Quit",

  "hover.notClockedIn": "Off duty",
  "hover.loading": "Loading…",
  "hover.paused": "Paused",
  "hover.shift": "This shift",
  "hover.overtime1": "1st overtime",
  "hover.overtime2": "2nd overtime",
  "hover.remaining": "Remaining",
  "hover.work": "Work",
  "hover.rest": "Rest",
  "hover.untilReminder": "Until break",
  "hover.untilReminderValue": "{minutes}m",

  "unit.hour": "h ",
  "unit.minute": "m",
  "unit.minuteShort": "m",
  "unit.second": "s",

  "weekday.1": "Mo",
  "weekday.2": "Tu",
  "weekday.3": "We",
  "weekday.4": "Th",
  "weekday.5": "Fr",
  "weekday.6": "Sa",
  "weekday.7": "Su",
};

export type MessageKey = keyof typeof zhCN;

/** 周卡单字星期（1=周一…7=周日）；en 两位避免 M/T/T/S 歧义。 */
export const WEEKDAY_KEYS = [
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
  "weekday.7",
] as const;

const dicts: Record<Locale, Record<MessageKey, string>> = {
  "zh-CN": zhCN,
  "en-US": enUS,
};

/** 注入的启动语言（C 分支）；无则 null。 */
function injectedLocale(): Locale | null {
  const raw = (window as Window & { __CP_LOCALE__?: string }).__CP_LOCALE__;
  return raw === "en-US" ? "en-US" : raw === "zh-CN" ? "zh-CN" : null;
}

/** 当前语言（响应式；`t()` 读它，组件模板自动重渲染）。 */
export const locale = ref<Locale>(injectedLocale() ?? "zh-CN");
const mode = ref<LanguageMode>("system");

/** 取当前语言文案；`{name}` 占位符替换；缺 key 回退中文/key。 */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let text = dicts[locale.value][key] ?? dicts["zh-CN"][key] ?? key;
  if (params != null) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

/** 应用语言：更新响应式状态 + `<html lang>`。 */
export function applyLocale(next: Locale): void {
  locale.value = next;
  document.documentElement.lang = next;
}

applyLocale(locale.value);

/** 切换语言模式：显式值本地应用；`system` 交给 Rust 解析。 */
export async function setLanguageMode(next: LanguageMode): Promise<void> {
  mode.value = next;
  if (next === "system") {
    const resolved = await invoke<Locale>("effective_language", { mode: next });
    applyLocale(resolved);
  } else {
    applyLocale(next);
  }
}

/** 启动初始化：显式值直接应用；`system` 已由注入脚本解析则跳过重复 IPC。 */
export async function initLanguage(next: LanguageMode): Promise<void> {
  mode.value = next;
  if (next !== "system") {
    applyLocale(next);
    return;
  }
  if (injectedLocale() != null) {
    return;
  }
  try {
    const resolved = await invoke<Locale>("effective_language", { mode: "system" });
    applyLocale(resolved);
  } catch (err) {
    console.error("effective_language 调用失败，保持当前语言", err);
  }
}

/** 当前语言模式（测试/诊断用）。 */
export function currentMode(): LanguageMode {
  return mode.value;
}
