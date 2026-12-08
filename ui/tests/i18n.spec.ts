import { beforeEach, describe, expect, it } from "vitest";

import { applyLocale, enUS, locale, t, zhCN } from "../src/i18n";

describe("i18n 字典与切换（PL030）", () => {
  beforeEach(() => applyLocale("zh-CN"));

  it("zh / en key 完全一致", () => {
    expect(Object.keys(enUS).sort()).toEqual(Object.keys(zhCN).sort());
  });

  it("t() 按当前语言取值并可插值", () => {
    expect(t("timer.clockIn")).toBe("上班");
    expect(t("app.autoOutNote", { seconds: 5 })).toBe("剩余 5 秒");

    applyLocale("en-US");
    expect(t("timer.clockIn")).toBe("Clock in");
    expect(t("app.autoOutNote", { seconds: 5 })).toBe("5s left");
  });

  it("applyLocale 同步 <html lang>", () => {
    applyLocale("en-US");
    expect(locale.value).toBe("en-US");
    expect(document.documentElement.lang).toBe("en-US");
  });

  it("英文长文案不超过预算（PL030）", () => {
    const budgets: Record<string, number> = {
      "settings.threshold": 18,
      "settings.thresholdDesc": 26,
      "settings.thresholdLocked": 24,
      "settings.notifyDesc": 24,
      "settings.autoOut": 20,
      "settings.autoOutLocked": 26,
      "settings.autoOutRange": 14,
      "settings.alwaysOnTopDesc": 26,
      "settings.snapDesc": 24,
      "settings.hotkeyVisible": 16,
      "settings.hotkeyVisibleRecording": 26,
      "settings.hotkeyVisibleDesc": 20,
      "settings.hotkeyTimerDesc": 20,
      "settings.languageDesc": 16,
      "settings.saveFail": 24,
      "app.autoOutMessage": 40,
      "app.recoveryBanner": 48,
      "celebrate.in": 12,
      "celebrate.out": 12,
      "app.settingsLoadFail": 32,
      "app.reminderListenFail": 26,
      "app.autoOutListenFail": 26,
      "app.autoOutPullFail": 26,
      "app.hotkeySaveFail": 26,
      "app.statsFail": 26,
      "hotkey.registerFail": 16,
      "stats.prevDay": 6,
      "stats.nextDay": 6,
      "stats.empty": 12,
      "stats.back": 6,
      "hover.notClockedIn": 10,
      "tray.focusMain": 14,
    };
    const en = enUS as unknown as Record<string, string>;
    const over = Object.entries(budgets).filter(([key, max]) => (en[key] ?? "").length > max);
    expect(over, "英文长文案超出预算").toEqual([]);
  });
});
