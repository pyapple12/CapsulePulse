<script setup lang="ts">
/** 托盘 hover 今日概览（PL028.1；PATCH007.3/.6/.8 收口）：按后端 DTO 渲染 1 行（未在岗）或
 * 3 行（在岗 / 暂下班）。**几何归 Rust**：宽固定 `hover::WINDOW_WIDTH`、高由本组件量内容后
 * 经 `tray_hover_resize` 命令重设（JS `setSize` 需 ACL 会静默拒绝）；本组件只渲染 + 量高。
 * 数据：挂载拉一次 + 后端每次显示与每秒节拍推 `hover-update`（PATCH007.1/.6）。
 * 格式：行①②数字为 `X小时Y分钟`（数字列右对齐）；行③「离休息提醒」为 `X.X 分钟`（一位小数）。
 * 布局：**全部左对齐**。 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { splitDuration } from "../../format";
import { measureChrome, snap4 } from "../measure-window";
import { applyLocale, initLanguage, t, type Locale, type MessageKey } from "../i18n";
import type { HoverSummary, ReminderSettings } from "../../types";

const summary = ref<HoverSummary | null>(null);
/** 量尺寸的对象 = **内容层**（PATCH007.21：卡片是 `height: 100%` 铺满窗，量卡片会自反馈 ✗） */
const bodyEl = ref<HTMLElement | null>(null);
/** 读 CSS 用（内边距/边框/外边距从样式里取 ✓，不手抄常量 ✓） */
const cardEl = ref<HTMLElement | null>(null);
let unlisten: (() => void) | undefined;
let unlistenLanguage: (() => void) | undefined;

// PATCH007.12 方案 B：数字拆三段交 CSS `.num`（min-width:2ch + 右对齐）对齐，不做字符补位 ✓
const remainParts = computed(() => splitDuration((summary.value?.remaining_secs ?? 0) / 60));
const workParts = computed(() => splitDuration((summary.value?.work_secs ?? 0) / 60));
const restParts = computed(() => splitDuration((summary.value?.rest_secs ?? 0) / 60));
/** 行①文案（PL030）：Rust 只给 key，前端渲染。 */
const labelText = computed(() => (summary.value ? t(summary.value.label_key as MessageKey) : ""));
/** 行③「离休息提醒」小数分钟（PL030：中文带空格，英文紧凑 `6.5m`）。 */
const untilReminderText = computed(() =>
  t("hover.untilReminderValue", { minutes: (summary.value?.until_reminder_min ?? 0).toFixed(1) }),
);

/** 窗尺寸自适应（PATCH007.8 + .14 + .23 + .24）：**高恒按内容实测**、**单行宽按内容实测**
 * （PATCH007.14 用户定案）；量法与取整见 `measure-window`（FIX007.12 与菜单窗同源）——
 * 多行态传 `null` 交后端取固定 228（= 4×57，已双整数）。Rust 命令设完会**重锚托盘**（右缘恒对齐
 * 图标右缘 ⇒ 宽度变化表现为**左缘移动、右缘不动**）。 */
/** FIX006.19b：上次已下发尺寸的键（`宽|高`）——相同即跳过 invoke（后端每秒推 `hover-update`，
 * 原实现每秒都 `set_size` + 重锚，含跨线程窗口调用，而尺寸其实不变）。 */
let lastSizeKey = "";
/** FIX010.12：上次已**测量**的内容键（单行标记 + 卡片全文）——`hover-update` 每秒推一次，但卡片文本
 * 是**分钟级**（行①/② 走 `splitDuration` 取分钟、行③ `toFixed(1)` 为 6 秒粒度）⇒ 内容没变时
 * 不必再量（`getBoundingClientRect` + `getComputedStyle` 各是一次强制布局读）。 */
let lastMeasureKey = "";
async function resizeToContent(): Promise<void> {
  await nextTick();
  // FIX010.12：内容键不变 ⇒ **整段早退**（连测量都省）。内容一样 ⇒ 量出的尺寸必然一样
  // ⇒ 不会出现"少测导致窗口偏窄、右缘被裁"（PATCH007.19 修过的那个坑）。
  // FIX011.14：键只在**尺寸下发成功**（或尺寸无需下发）之后才记；invoke 失败不记，同文本下一拍
  // 自然重测重试（原实现先记键 ⇒ 一次 resize 失败后同文本永久早退）。
  const measureKey = `${summary.value?.single_line === true}|${cardEl.value?.textContent ?? ""}`;
  if (measureKey === lastMeasureKey) {
    return;
  }
  // FIX007.12：量内容层 + 从 CSS 读 chrome 的管线收敛到 `measure-window`（元素缺失回 null ⇒
  // 本轮跳过；原实现里那对重复的空值守卫一并收进该函数）
  const measured = measureChrome(bodyEl.value, cardEl.value);
  if (measured == null) {
    return;
  }
  // 本窗语义留在本窗：单行宽按内容实测、多行传 `null`（后端固定 228）
  const singleLine = summary.value?.single_line === true;
  const width = singleLine ? snap4(measured.contentW + measured.chromeX) : null;
  const height = snap4(measured.contentH + measured.chromeY);
  // FIX006.19b：尺寸与上次相同 ⇒ 不再打扰后端；测量本身成功 ⇒ 记键，避免每拍重测
  const sizeKey = `${width}|${height}`;
  if (sizeKey === lastSizeKey) {
    lastMeasureKey = measureKey;
    return;
  }
  try {
    await invoke("tray_hover_resize", { width, height });
    lastSizeKey = sizeKey;
    lastMeasureKey = measureKey;
  } catch (err) {
    console.error("悬浮窗尺寸调整失败", err);
  }
}

watch(summary, () => {
  void resizeToContent();
});

/** 概览拉取（失败自动重试 3 次 × 400ms）：应用启动早期 IPC / 存储未就绪时 summary 会保持 null，
 * 悬浮卡成"纯黑空壳"；重试覆盖这类瞬时失败，仍失败则停在空态文案（不阻断窗口显隐） */
let hoverRetries = 0;
async function pullSummary(): Promise<void> {
  try {
    summary.value = await invoke<HoverSummary>("tray_hover");
    hoverRetries = 0;
  } catch (err) {
    console.error("tray_hover 调用失败", err);
    if (hoverRetries < 3) {
      hoverRetries += 1;
      window.setTimeout(() => void pullSummary(), 400);
    }
  }
}

onMounted(() => {
  // 高度链修正（PATCH007.3，抄 CT `TrayPreview.vue`）：`html`/`body`/`#app` 无显式高度时
  // `height: 100%` 会塌缩为内容高 ⇒ 窗体剩余区露出 webview 默认底（用户截图"两层"）。
  // 本窗实例直改，只影响悬浮窗、不动主窗布局。
  document.documentElement.style.height = "100%";
  document.documentElement.style.background = "transparent";
  document.documentElement.style.overflow = "hidden"; // PATCH007.19：任何瞬时溢出都不出滚动条 ✓
  document.body.style.height = "100%";
  document.body.style.background = "transparent";
  document.body.style.overflow = "hidden";
  const root = document.getElementById("app");
  if (root != null) {
    root.style.height = "100%";
    root.style.background = "transparent";
    root.style.overflow = "hidden";
  }
  // PL030：先 listen 语言事件，再取设置（PATCH007.5 先 listen 后取值纪律）
  listen<string>("language-changed", (event) => {
    applyLocale(event.payload as Locale);
    void resizeToContent();
  })
    .then((un) => {
      unlistenLanguage = un;
    })
    .catch((err) => console.error("language-changed 监听注册失败", err));
  void invoke<ReminderSettings>("get_settings")
    .then((settings) => initLanguage(settings.language))
    .catch((err) => console.error("get_settings 调用失败", err));
  void pullSummary();
  listen<HoverSummary>("hover-update", (event) => {
    summary.value = event.payload;
  })
    .then((un) => {
      unlisten = un;
    })
    .catch((err) => console.error("hover-update 监听注册失败", err));
  // 空态（summary 未到）也要量一次：占位文案有行高，避免窗口停在 HEIGHT_MIN 裁字
  void resizeToContent();
});

onUnmounted(() => {
  unlisten?.();
  unlistenLanguage?.();
});
</script>

<template>
  <div ref="cardEl" class="hover-card">
    <div ref="bodyEl" class="hover-body">
      <template v-if="summary">
        <div class="row main">
          <span class="label">{{ labelText }}</span>
          <span v-if="summary.remaining_secs != null" class="value">
            {{ t("hover.remaining") }} <span class="num">{{ remainParts.h }}</span
            >{{ t("unit.hour") }}<span class="num">{{ remainParts.m }}</span
            >{{ t("unit.minute") }}
          </span>
        </div>
        <template v-if="!summary.single_line">
          <div class="row">
            <span class="label">{{ t("hover.work") }}</span>
            <span class="value">
              <span class="num">{{ workParts.h }}</span
              >{{ t("unit.hour") }}<span class="num">{{ workParts.m }}</span
              >{{ t("unit.minute") }}
            </span>
            <span class="label gap">{{ t("hover.rest") }}</span>
            <span class="value">
              {{ restParts.h }}{{ t("unit.hour") }}<span class="num">{{ restParts.m }}</span
              >{{ t("unit.minute") }}
            </span>
          </div>
          <div class="row">
            <span class="label">{{ t("hover.untilReminder") }}</span>
            <span class="value">{{ untilReminderText }}</span>
          </div>
        </template>
      </template>
      <div v-else class="row main">
        <span class="label">{{ t("hover.loading") }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 悬浮卡（PL028.1）：窗为纯 alpha 透明（tauri.conf transparent），卡自带玻璃配方——
   窗内采样有效（与浮板同款：深纱 + backdrop blur）；圆角/描边与主窗浮板同语言。
   纯展示件：`user-select: none` 防"按住拖选卡片文字"（PATCH007.3，抄 CT TrayPreview 同款）。 */
.hover-card {
  box-sizing: border-box;
  /* PATCH007.21/.23（用户定案）：**卡片 ≡ 窗**（`height: 100%` 铺满 + **无 margin** ✓ —— 与 CT
     `TrayPreview` 同构 ✓）：`.21` 曾写成 `margin: 1px 0`（简写 = **上下** 1px、左右 0 —— 顺序写反 ✗）
     ⇒ 卡片比窗高 1px、下缘掉出窗外 ⇒ **底边框整个被裁**（`.22` 高度吸附救不了：溢出恒 1px、与窗高
     无关 ✓）。归零后卡片外缘 = 窗边缘 ⇒ 边框永远画在窗内 ✓（**PATCH007.24 起窗尺寸恒为"逻辑 +
     物理双整数"（4 的倍数）⇒ 无半像素机会 ✓**）。去掉 `width: 100%`（块级 auto 宽 = 容器宽 ✓；
     **PATCH007.25 起单行态同款铺满 ✓**） */
  height: 100%;
  margin: 0;
  padding: 8px 9px; /* PATCH007.19：**左右 9px**（让出被 1px 边框吃掉的 1px ×2 ✓ —— 内容可用宽
     与"窗 230 + 内边距 10"完全等价 ✓；文字距外缘 10px vs CT 的 11px，差 1px 不可见 ✓）；上下保持 8px ✓ */
  border-radius: 8px; /* 照抄 CT（TrayPreview 原值 ✓；原 10px 已按用户指示改回 8 ✓） */
  background: rgba(18, 20, 26, 0.86); /* 保持 CP 现状 ✓ */
  /* PATCH007.16（照抄 CT）：**无外投影** ✗（卡片两种态都正好铺满窗 ⇒ 投影必被窗裁切 ⇒ 下/右暗带、
     上/左干净 = 用户报的"不一致" ✓）、**无 backdrop-filter** ✗（透明窗内无采样对象 ✓）、
     边框改**真 `border`** ✓（原用 `inset` box-shadow 模拟 ✗ —— 其描边在圆角处宽度被压缩 ⇒ 直段与
     角上粗细不均 ✓；真 border 由浏览器按圆角均匀绘制 ✓）。圆角 10 / 底色 0.86 按用户定保持 ✓ */
  border: 1px solid rgba(255, 255, 255, 0.18); /* 照抄 CT ✓（PATCH007.18 试 0.8px 无变化 ⇒ 已回退 ✓） */
  color: #f2f4f8;
  font-family: system-ui, sans-serif;
  display: flex;
  flex-direction: column;
  justify-content: center;
  user-select: none;
  cursor: default;
}
/* 测量对象（PATCH007.8；PATCH007.25 补 `width: max-content`）：**内容层收缩包裹** ⇒ 量出的宽 =
   内容固有宽 ✓（卡片已铺满窗，若 body 被拉伸则量到的是窗宽 = 自反馈 ✗）；高度随内容 ✓ */
.hover-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: max-content;
}
/* PATCH007.14/.25：单行态窗宽自适应改由**内容层**承担（`.hover-body { width: max-content }` ✓）——
   PATCH007.25 起**卡片一律铺满窗**（原 `.single { width: max-content }` 让卡片比窗窄 ≤1px ⇒
   右缘露背景 = 亮/暗缝 ✗，已删 ✓）。外投影/blur 已在基础样式统一去掉（PATCH007.16）✓ */
/* 三行**全部左对齐**（PATCH007.8：不做任何右对齐） */
.row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 11px;
  line-height: 1.2;
}
.row.main .label,
.row.main .value {
  font-size: 13px;
  font-weight: 600;
}
.label {
  opacity: 0.72;
}
.value {
  font-variant-numeric: tabular-nums;
}
/* PATCH007.12 方案 B：数字列定宽右对齐（`ch` = "0" 的宽 ⇒ 与数字同宽、不依赖字体 ✓）——
   单位数右端与两位数对齐；「不补 0」只是空出 1ch 位置 ✓；休息小时位不加 `.num`（恒单字符 ✓） */
.num {
  display: inline-block;
  min-width: 2ch;
  text-align: right;
}
.gap {
  margin-left: 8px;
}
</style>
