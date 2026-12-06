import { beforeEach, describe, expect, it } from "vitest";

import { formatDuration } from "../format";
import { applyLocale } from "../src/i18n";

describe("formatDuration（PL030）", () => {
  beforeEach(() => applyLocale("zh-CN"));

  it("zh：固定两段 / 短分钟 / 三值卡补零", () => {
    expect(formatDuration(5)).toBe("0小时5分钟");
    expect(formatDuration(60)).toBe("1小时0分钟");
    expect(formatDuration(125)).toBe("2小时5分钟");
    expect(formatDuration(5, { style: "m" })).toBe("5分");
    expect(formatDuration(125, { padMinutes: true })).toBe("2h05m");
  });

  it("en：0h 5m / 1h 0m / 5m", () => {
    applyLocale("en-US");
    expect(formatDuration(5)).toBe("0h 5m");
    expect(formatDuration(60)).toBe("1h 0m");
    expect(formatDuration(5, { style: "m" })).toBe("5m");
  });

  it("负数 clamp 到 0", () => {
    expect(formatDuration(-5)).toBe("0小时0分钟");
  });
});
