import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import SettingsPanel from "../components/SettingsPanel.vue";
import type { ReminderSettings } from "../types";

const settings: ReminderSettings = {
  threshold_min: 50,
  sound_enabled: true,
  notify_enabled: true,
  language: "system",
  workday_auto_out_hours: 8,
  always_on_top: false,
  snap_to_edge: true,
  hotkey_toggle_visible: "Alt+Shift+S",
  hotkey_toggle_timer: "Alt+Shift+P",
  window_pos: null,
};

describe("设置板语言行（PL030）", () => {
  it("点击 EN 上抛整结构 language: en-US", async () => {
    const wrapper = mount(SettingsPanel, { props: { open: true, settings } });
    expect(wrapper.findAll(".setting-row")).toHaveLength(8);
    const buttons = wrapper.findAll(".lang-seg button");
    expect(buttons).toHaveLength(3);
    await buttons[2]!.trigger("click");

    const emitted = wrapper.emitted("save") as Array<[ReminderSettings]>;
    expect(emitted[0]![0].language).toBe("en-US");
  });
});
