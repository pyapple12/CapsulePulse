/**
 * 确认框出现 / 收起（PATCH016）：只做组件级 DOM 断言。
 *
 * jsdom 不算样式，故不测过渡类本身；VTU 默认自动 stub `<Transition>`——不要设
 * `global.stubs.transition = false`，那会关闭自动 stub、启用真实 Transition，
 * leave 元素会滞留在 DOM 里导致断言 flaky。庆祝层触发走 App 代码走查 + live 目测。
 */
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { describe, expect, it } from "vitest";

import ConfirmModal from "../components/ConfirmModal.vue";

describe("ConfirmModal 出现 / 收起（PATCH016）", () => {
  it("open 控制 .overlay 的渲染与移除", async () => {
    const wrapper = mount(ConfirmModal, {
      props: { open: true, title: "title", message: "message" },
    });
    expect(wrapper.find(".overlay").exists()).toBe(true);

    await wrapper.setProps({ open: false });
    await nextTick();
    expect(wrapper.find(".overlay").exists()).toBe(false);
  });
});
