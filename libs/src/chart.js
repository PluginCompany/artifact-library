/* Interactive charts for kit pages: Apache ECharts, served by the server at /_artifact/libs/chart.js.
   kit.js uses create(el, option, theme, opts) for [data-chart] / Kit.chart.echarts(), and advanced
   pages can also import { echarts } via Kit.libs.load("chart"). Built-in SVG Kit.chart.* stays intact. */
import * as echarts from "echarts";

/* global __ECHARTS_VERSION__ */
export const version = typeof __ECHARTS_VERSION__ !== "undefined" ? __ECHARTS_VERSION__ : "0.0.0";
export { echarts };

function hexAlpha(hex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// Clone plain JSON/object option while preserving JS callback functions (formatter, etc.).
function cloneOption(val) {
  if (val == null || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(cloneOption);
  const out = {};
  for (const [k, v] of Object.entries(val)) out[k] = typeof v === "function" ? v : cloneOption(v);
  return out;
}

function deepMerge(base, over) {
  if (!over || typeof over !== "object" || Array.isArray(over)) return over !== undefined ? over : base;
  const out = { ...(base && typeof base === "object" ? base : {}) };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])
      ? deepMerge(out[k], v)
      : v;
  }
  return out;
}

function palette(theme = {}) {
  const dark = Boolean(theme.dark);
  const baseSeries = Array.isArray(theme.series) && theme.series.length
    ? theme.series
    : dark
      ? ["#6f9bff", "#34d399", "#fbbf24", "#c084fc", "#fb7185"]
      : ["#2563eb", "#059669", "#d97706", "#7c3aed", "#e11d48"];
  const extra = dark
    ? ["#38bdf8", "#fb923c", "#a3e635", "#f472b6", "#2dd4bf"]
    : ["#0284c7", "#ea580c", "#65a30d", "#db2777", "#0d9488"];
  return {
    dark,
    ink: theme.ink || (dark ? "#e7eaf2" : "#111827"),
    muted: theme.muted || (dark ? "#94a3b8" : "#64748b"),
    panel: theme.panel || (dark ? "#15181d" : "#ffffff"),
    soft: theme.soft || (dark ? "#1b1f25" : "#f6f7f9"),
    line: theme.line || (dark ? "#2a303c" : "#e5e7eb"),
    strong: theme.strong || (dark ? "#3a4152" : "#cbd5e1"),
    accent: theme.accent || baseSeries[0],
    font: theme.font || 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    mono: theme.mono || 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: [...baseSeries, ...extra],
  };
}

export function buildTheme(theme = {}) {
  const p = palette(theme);
  const split = hexAlpha(p.line, p.dark ? 0.8 : 0.95);
  const axis = {
    axisLine: { show: true, lineStyle: { color: p.strong } },
    axisTick: { show: false, lineStyle: { color: p.strong } },
    axisLabel: { color: p.muted, fontFamily: p.font, fontSize: 12 },
    nameTextStyle: { color: p.muted, fontFamily: p.font, fontSize: 12 },
    splitLine: { show: true, lineStyle: { color: [split] } },
    splitArea: { show: false },
  };
  return {
    color: p.color,
    backgroundColor: "transparent",
    textStyle: { color: p.ink, fontFamily: p.font, fontSize: 12.5 },
    title: {
      textStyle: { color: p.ink, fontWeight: 600, fontSize: 15, fontFamily: p.font },
      subtextStyle: { color: p.muted, fontSize: 12.5, fontFamily: p.font },
    },
    legend: { textStyle: { color: p.ink, fontSize: 12.5 }, pageTextStyle: { color: p.muted }, pageIconColor: p.ink, pageIconInactiveColor: p.line },
    tooltip: {
      backgroundColor: p.dark ? "#0d1016" : "#111827",
      borderColor: p.dark ? "#334155" : "#1f2937",
      borderWidth: 1,
      textStyle: { color: "#f8fafc", fontFamily: p.font, fontSize: 12.5 },
      axisPointer: { lineStyle: { color: p.strong }, crossStyle: { color: p.strong }, shadowStyle: { color: hexAlpha(p.accent, p.dark ? 0.14 : 0.08) } },
    },
    toolbox: { iconStyle: { borderColor: p.muted }, emphasis: { iconStyle: { borderColor: p.accent } } },
    dataZoom: {
      backgroundColor: "transparent",
      borderColor: p.line,
      fillerColor: hexAlpha(p.accent, p.dark ? 0.22 : 0.14),
      handleStyle: { color: p.panel, borderColor: p.accent },
      textStyle: { color: p.muted },
    },
    visualMap: { textStyle: { color: p.muted } },
    categoryAxis: { ...axis, splitLine: { show: false } },
    valueAxis: { ...axis, axisLine: { show: false } },
    logAxis: { ...axis, axisLine: { show: false } },
    timeAxis: { ...axis, splitLine: { show: false } },
    radar: {
      axisName: { color: p.ink, fontSize: 12 },
      splitLine: { lineStyle: { color: [split] } },
      splitArea: { areaStyle: { color: [hexAlpha(p.soft, 0.5), "transparent"] } },
      axisLine: { lineStyle: { color: p.line } },
    },
    bar: { itemStyle: { borderRadius: [5, 5, 0, 0] } },
    line: { smooth: 0.2, symbolSize: 6, lineStyle: { width: 2.25 } },
    pie: { itemStyle: { borderColor: p.panel, borderWidth: 2, borderRadius: 4 }, label: { color: p.ink } },
    sankey: { label: { color: p.ink }, lineStyle: { color: "gradient", curveness: 0.5 } },
    treemap: { itemStyle: { borderColor: p.panel, borderWidth: 2, gapWidth: 2 } },
    funnel: { itemStyle: { borderColor: p.panel, borderWidth: 1.5 }, label: { color: p.ink } },
    gauge: { title: { color: p.muted }, detail: { color: p.ink, fontFamily: p.mono } },
  };
}

export function create(el, rawOption, theme = {}, opts = {}) {
  if (!rawOption || typeof rawOption !== "object") {
    throw new Error("ECharts option must be a JSON object");
  }
  const p = palette(theme);
  const option = cloneOption(rawOption);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasCartesian = option.xAxis != null || option.yAxis != null;
  const seriesArr = Array.isArray(option.series) ? option.series : option.series ? [option.series] : [];

  const hasLegendObj = option.legend && typeof option.legend === "object";
  if (option.legend === false) option.legend = { show: false };
  const showLegend = (hasLegendObj && option.legend.show !== false) || (seriesArr.length > 1 && hasCartesian && option.legend == null);
  const yAxes = Array.isArray(option.yAxis) ? option.yAxis : option.yAxis ? [option.yAxis] : [];
  const hasYName = yAxes.some((a) => a && a.name);
  const gridTop = showLegend ? (hasYName ? 60 : 44) : (hasYName ? 34 : 20);

  const defaults = {
    backgroundColor: "transparent",
    animation: !reducedMotion,
    animationDuration: 360,
    tooltip: {
      trigger: hasCartesian ? "axis" : "item",
      confine: true,
      padding: [8, 12],
      extraCssText: "border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);",
    },
    ...(hasCartesian ? { grid: { top: gridTop, right: 18, bottom: option.dataZoom ? 56 : 16, left: 16, containLabel: true } } : {}),
    ...(showLegend ? { legend: { type: "scroll", top: 4, itemWidth: 12, itemHeight: 10, itemGap: 14 } } : {}),
  };

  // Horizontal bar charts should round the right end instead of the top.
  const isHorizontalBar = option.yAxis && !Array.isArray(option.yAxis) && option.yAxis.type === "category"
    && option.xAxis && !Array.isArray(option.xAxis) && (option.xAxis.type === "value" || !option.xAxis.type);
  if (isHorizontalBar && Array.isArray(option.series)) {
    option.series = option.series.map((s) => (s && s.type === "bar" && !(s.itemStyle && s.itemStyle.borderRadius)
      ? { ...s, itemStyle: { ...(s.itemStyle || {}), borderRadius: [0, 5, 5, 0] } }
      : s));
  }

  const merged = deepMerge(defaults, option);
  // Keep tooltip.backgroundColor / borderColor harmonized with kit theme unless author explicitly styled them.
  if (merged.tooltip && typeof merged.tooltip === "object") {
    if (!option.tooltip || option.tooltip.backgroundColor == null) merged.tooltip.backgroundColor = p.dark ? "#0d1016" : "#111827";
    if (!option.tooltip || option.tooltip.borderColor == null) merged.tooltip.borderColor = p.dark ? "#334155" : "#1f2937";
    if (!option.tooltip || option.tooltip.confine == null) merged.tooltip.confine = true;
  }

  const instance = echarts.init(el, buildTheme(theme), { renderer: opts.renderer === "svg" ? "svg" : "canvas" });
  instance.setOption(merged, true);
  return instance;
}
