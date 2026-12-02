/* Diagrams for kit pages: powered by very-nice-mermaid, served by the server at /_artifact/libs/diagram.js.
   kit.js only uses this module's exports, so the libraries behind it can be upgraded on the server
   without changing pages that were published earlier. Keep these signatures stable:

     mount(el, source, {vars, dark, look, style, theme, edges, bridges, font, mono, radius, minimap, name})
       → Promise<{type, width, height, interactive, fit, zoomIn, zoomOut, resetLayout, svg, destroy}>
     render(source, {vars, dark, look, style, theme, edges, bridges, font, mono, radius})
       → Promise<{svg, type}>
     parse(source)
       → Promise<{type}>
     version
       very-nice-mermaid version string

   Flowcharts render natively with zero mermaid.js download. Clean sequence, class and state diagrams
   use very-nice-mermaid's native interactive/re-skinned renderer; diagrams with blocks/notes that the
   native reader would omit, and other Mermaid diagram types (ER, gantt, pie, gitGraph, quadrant,
   xyChart, …), render through the lazily loaded mermaid.js chunk styled with the same kit tokens. */
import {
  classify,
  defineTheme,
  layout as layoutFlowchart,
  layoutClass,
  layoutSequence,
  layoutState,
  loadMermaid,
  mount as mountVnm,
  mountClass,
  mountSequence,
  mountState,
  parse as parseFlowchart,
  readClassModel,
  readSequenceModel,
  readStateModel,
  renderClassSvg,
  renderSequenceSvg,
  renderStateSvg,
  renderSvg,
  toMermaidTheme,
} from "very-nice-mermaid";

/* global __VNM_VERSION__ */
export const version = typeof __VNM_VERSION__ !== "undefined" ? __VNM_VERSION__ : "0.0.0";

let seq = 0, queue = Promise.resolve();
// Non-flowchart paths configure global Mermaid state: serialize renders so each gets its own theme.
const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

const FATAL_PARSE_CODES = new Set([
  "unmatched-end",
  "unterminated-subgraph",
  "expected-node",
  "unterminated-quote",
  "unterminated-shape",
  "bad-class-ref",
]);

const SAFE_FONT = /^[A-Za-z0-9 ,'"-]+$/;
function cleanFont(font) {
  if (!font) return undefined;
  const trimmed = String(font).trim();
  if (!trimmed || trimmed === "inherit" || trimmed.length > 200) return undefined;
  return SAFE_FONT.test(trimmed) ? trimmed : undefined;
}

function stripComments(source) {
  return String(source)
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/%%.*$/, "").trim())
    .filter(Boolean);
}

// very-nice-mermaid's flowchart parser splits labels on <br/> and real newlines, but leaves literal \n
// inside Mermaid labels verbatim. Normalize \n → <br/> inside quoted and bracketed labels so standard
// Mermaid syntax ("Line 1\nLine 2" or [Line 1\nLine 2]) renders multi-line automatically.
function replaceEscapedNewlines(s) {
  return s.split("\\\\").map((part) => part.replace(/\\n/g, "<br/>")).join("\\\\");
}
function normalizeFlowchartNewlines(source) {
  return String(source)
    .split(/\r\n|\r|\n/)
    .map((line) => {
      if (!line.includes("\\n") || /^\s*(?:%%|click\b|style\b|classDef\b|linkStyle\b)/i.test(line)) return line;
      let out = line.replace(/"((?:[^"\\]|\\.)*)"/g, (m) => replaceEscapedNewlines(m));
      out = out.replace(/(\[[^\]\n]*\\n[^\]\n]*\]|\([^)\n]*\\n[^)\n]*\)|\{[^}\n]*\\n[^}\n]*\}|\|[^|\n]*\\n[^|\n]*\|)/g, (m) => replaceEscapedNewlines(m));
      return out;
    })
    .join("\n");
}

// Native sequence/state/class readers parse Mermaid's SVG into a simplified model and omit
// control-flow boxes, notes, namespaces and nested states. Route those to the Mermaid fallback
// so no authored content is silently dropped.
function sequenceNeedsFallback(source) {
  return stripComments(source).some((l) =>
    /^(?:Note\b|alt\b|else\b|opt\b|loop\b|par\b|and\b|critical\b|option\b|break\b|rect\b|box\b|autonumber\b|create\b|destroy\b)/i.test(l),
  );
}
function stateNeedsFallback(source) {
  return stripComments(source).some((l) =>
    /^(?:state\s+.*\{|note\b|--\s*$)/i.test(l) || /<<(choice|fork|join)>>/i.test(l),
  );
}
function classNeedsFallback(source) {
  return stripComments(source).some((l) => /^(?:namespace\b|note\b)/i.test(l));
}

function resolveRenderStyle(opts = {}) {
  const s = opts.style || opts.look;
  return s === "sketch" || s === "handDrawn" || s === "hand" ? "sketch" : "clean";
}

function hexToRgba(hex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return undefined;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function buildTheme(opts = {}) {
  const dark = Boolean(opts.dark);
  const v = opts.vars || {};
  const panel = v.background || (dark ? "#15181d" : "#ffffff");
  const soft = v.tertiaryColor || v.clusterBkg || (dark ? "#1b1f25" : "#f6f7f9");
  const strong = v.tertiaryBorderColor || v.clusterBorder || (dark ? "#3a4152" : "#cbd5e1");
  const ink = v.primaryTextColor || v.textColor || (dark ? "#e7eaf2" : "#1b2030");
  const muted = v.lineColor || (dark ? "#94a3b8" : "#64748b");
  const accent = v.primaryBorderColor || (dark ? "#6f9bff" : "#2563eb");
  const accentSoft = v.primaryColor || v.mainBkg || (dark ? "#1f2a44" : "#eff4ff");
  const good = v.doneTaskBorderColor || (dark ? "#34d399" : "#15803d");
  const goodSoft = v.doneTaskBkgColor || (dark ? "#102d25" : "#ecfdf5");
  const warn = v.noteBorderColor || (dark ? "#fbbf24" : "#b45309");
  const warnSoft = v.noteBkgColor || (dark ? "#332812" : "#fffbeb");
  const bad = v.critBorderColor || (dark ? "#f87171" : "#b91c1c");
  const badSoft = v.critBkgColor || (dark ? "#351a1d" : "#fef2f2");

  const minimapBg = hexToRgba(soft, 0.92) || (dark ? "rgba(24,28,36,0.92)" : "rgba(246,247,249,0.92)");
  const minimapViewport = hexToRgba(accent, dark ? 0.3 : 0.22) || "rgba(59,130,246,0.24)";

  const preset = typeof opts.theme === "string" ? opts.theme.trim().toLowerCase() : "";
  const fontFamily = cleanFont(opts.font);
  const monoFamily = cleanFont(opts.mono);
  const edgeStyle = opts.edges === "curved" ? "curved" : opts.edges === "elbow" ? "elbow" : undefined;

  if (preset === "arch" || preset === "arch-light") {
    const base = preset === "arch-light" ? "arch-light" : dark ? "arch" : "arch-light";
    return defineTheme(
      {
        colors: { background: panel, edgeLabelBg: panel, minimapBg, minimapViewport },
        ...(monoFamily ? { font: { family: monoFamily, mono: monoFamily } } : {}),
        ...(edgeStyle ? { edge: { style: edgeStyle } } : {}),
      },
      { base, name: "kit-" + base },
    );
  }

  if (preset === "fancy") {
    return defineTheme(
      {
        colors: { background: panel, edgeLabelBg: panel, accent, minimapBg, minimapViewport },
        ...(fontFamily ? { font: { family: fontFamily } } : {}),
        edge: { style: edgeStyle || "curved" },
        effects: { gradient: true },
      },
      { base: dark ? "fancy" : "light", name: "kit-fancy" },
    );
  }

  const r = Number.isFinite(opts.radius) ? Math.max(6, Math.min(12, Math.round(opts.radius))) : 8;
  return defineTheme(
    {
      colors: {
        background: panel,
        surface: soft,
        surfaceStroke: strong,
        text: ink,
        textMuted: muted,
        edge: muted,
        edgeLabelBg: panel,
        edgeLabelText: ink,
        subgraphFill: accentSoft,
        subgraphStroke: strong,
        subgraphText: muted,
        accent,
        minimapBg,
        minimapViewport,
        roles: {
          accent: { fill: accentSoft, stroke: accent, text: ink },
          success: { fill: goodSoft, stroke: good, text: ink },
          warn: { fill: warnSoft, stroke: warn, text: ink },
          danger: { fill: badSoft, stroke: bad, text: ink },
        },
      },
      radii: { node: r, card: r, label: Math.max(4, Math.min(8, Math.round(r * 0.75))) },
      font: {
        ...(fontFamily ? { family: fontFamily } : {}),
        ...(monoFamily ? { mono: monoFamily } : {}),
        size: 13.5,
      },
      ...(edgeStyle ? { edge: { style: edgeStyle } } : {}),
    },
    { base: dark ? "dark" : "light", name: dark ? "kit-dark" : "kit-light" },
  );
}

function expandLabelBounds(positioned, theme) {
  const b = positioned && positioned.bounds;
  if (!b) return;
  let x0 = b.x, y0 = b.y, x1 = b.x + b.width, y1 = b.y + b.height;
  const charW = (theme.tokens.font.size || 13.5) * 0.65;
  for (const e of positioned.edges || []) {
    if (!e.label || !e.labelPos) continue;
    const halfW = Math.max(24, (String(e.label).length * charW) / 2 + 16);
    x0 = Math.min(x0, e.labelPos.x - halfW);
    x1 = Math.max(x1, e.labelPos.x + halfW);
    y0 = Math.min(y0, e.labelPos.y - 16);
    y1 = Math.max(y1, e.labelPos.y + 16);
  }
  positioned.bounds = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

// Namespace very-nice-mermaid's fixed <defs> IDs (vnm-arrow, vnm-shadow, …) per diagram instance
// so multiple inline SVGs on one artifact page never collide on marker or filter URLs.
function namespaceSvgIds(svg, id) {
  const prefix = `vnm-${id}-`;
  return String(svg)
    .replace(/\bid="vnm-([^"]+)"/g, `id="${prefix}$1"`)
    .replace(/url\(#vnm-([^)]+)\)/g, `url(#${prefix}$1)`)
    .replace(/\b((?:xlink:)?href)="#vnm-([^"]+)"/g, `$1="#${prefix}$2"`);
}

function svgDimensions(svg) {
  const vb = /viewBox="\s*-?[\d.]+\s+-?[\d.]+\s+([\d.]+)\s+([\d.]+)/.exec(svg);
  if (vb) return { width: parseFloat(vb[1]), height: parseFloat(vb[2]) };
  const w = /\bwidth="([\d.]+)/.exec(svg);
  const h = /\bheight="([\d.]+)/.exec(svg);
  return { width: w ? parseFloat(w[1]) : 640, height: h ? parseFloat(h[1]) : 360 };
}

function triggerSvgDownload(svgString, bg, name) {
  let out = String(svgString || "");
  if (!/xmlns=/.test(out)) out = out.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  if (bg && !/<rect[^>]*width="100%"[^>]*height="100%"/.test(out)) {
    out = out.replace(/(<svg\b[^>]*>)/, `$1<rect width="100%" height="100%" fill="${bg}"/>`);
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([out], { type: "image/svg+xml" }));
  a.download = String(name || "diagram").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".svg";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Add an SVG download button to seqRuntime / fallback toolbars so every diagram has consistent export.
function appendSvgButton(root, getSvg, bg, name) {
  const toolbar = root.querySelector(".vnm-toolbar");
  if (!toolbar || toolbar.querySelector(".vnm-export-btn")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "SVG";
  btn.title = "Save as SVG";
  btn.className = "vnm-export-btn";
  btn.setAttribute(
    "style",
    "height:28px;padding:0 9px;border:1px solid var(--vnm-surface-stroke);border-radius:6px;background:var(--vnm-surface);color:var(--vnm-text);cursor:pointer;font-size:12px;font-weight:600;line-height:1;",
  );
  btn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const s = getSvg();
    if (s) triggerSvgDownload(s, bg, name);
  });
  toolbar.appendChild(btn);
}

// Interactive pan/zoom canvas for Mermaid fallback SVGs (ER, gitGraph, quadrant, sequence with Note/alt, …)
// mirroring VNM's seqRuntime DOM structure (.vnm-viewport, .vnm-world, .vnm-toolbar) for uniform UX.
function mountFallbackCanvas(root, svg, theme, name, fitPadding) {
  const size = svgDimensions(svg);
  const contentW = Math.max(1, size.width);
  const contentH = Math.max(1, size.height);
  const pad = Number.isFinite(fitPadding) ? fitPadding : (theme.tokens.spacing.fitPadding || 32);
  let tx = 0, ty = 0, scale = 1, mode = "none", startX = 0, startY = 0, startTx = 0, startTy = 0;

  root.classList.add("vnm-root");
  if (getComputedStyle(root).position === "static") root.style.position = "relative";
  const viewport = document.createElement("div");
  viewport.className = "vnm-viewport";
  viewport.setAttribute(
    "style",
    "position:absolute;inset:0;overflow:hidden;background:var(--vnm-bg);cursor:grab;touch-action:none;user-select:none;font-family:var(--vnm-font);" + theme.cssVars(),
  );
  root.appendChild(viewport);

  const world = document.createElement("div");
  world.className = "vnm-world";
  world.setAttribute("style", "position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;");
  world.innerHTML = svg;
  const innerSvg = world.querySelector("svg");
  if (innerSvg) {
    innerSvg.setAttribute("width", String(contentW));
    innerSvg.setAttribute("height", String(contentH));
    innerSvg.style.maxWidth = "none";
    innerSvg.style.display = "block";
  }
  viewport.appendChild(world);

  const clampScale = (v) => Math.max(0.2, Math.min(4, v));
  const applyTransform = () => { world.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`; };
  const fit = () => {
    const vw = viewport.clientWidth || 800;
    const vh = viewport.clientHeight || 400;
    scale = clampScale(Math.min(1, (vw - pad * 2) / contentW, (vh - pad * 2) / contentH));
    tx = (vw - contentW * scale) / 2;
    ty = (vh - contentH * scale) / 2;
    applyTransform();
  };
  const zoomAt = (cx, cy, next) => {
    const wx = (cx - tx) / scale, wy = (cy - ty) / scale;
    scale = clampScale(next);
    tx = cx - wx * scale;
    ty = cy - wy * scale;
    applyTransform();
  };
  const zoomBy = (factor) => zoomAt(viewport.clientWidth / 2, viewport.clientHeight / 2, scale * factor);

  const toolbar = document.createElement("div");
  toolbar.className = "vnm-toolbar";
  toolbar.setAttribute("style", "position:absolute;left:12px;top:12px;display:flex;gap:6px;");
  const mkBtn = (label, title, on) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.title = title;
    btn.setAttribute("style", "width:28px;height:28px;border:1px solid var(--vnm-surface-stroke);border-radius:6px;background:var(--vnm-surface);color:var(--vnm-text);cursor:pointer;font-size:15px;line-height:1;");
    btn.addEventListener("click", (ev) => { ev.stopPropagation(); on(); });
    toolbar.appendChild(btn);
  };
  mkBtn("\u2922", "Fit to view", fit);
  mkBtn("+", "Zoom in", () => zoomBy(1.2));
  mkBtn("\u2212", "Zoom out", () => zoomBy(1 / 1.2));
  viewport.appendChild(toolbar);
  appendSvgButton(root, () => svg, theme.tokens.colors.background, name);

  const onDown = (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest(".vnm-toolbar")) return;
    mode = "pan"; startX = ev.clientX; startY = ev.clientY; startTx = tx; startTy = ty;
    viewport.style.cursor = "grabbing";
    try { viewport.setPointerCapture(ev.pointerId); } catch {}
  };
  const onMove = (ev) => {
    if (mode !== "pan") return;
    tx = startTx + (ev.clientX - startX);
    ty = startTy + (ev.clientY - startY);
    applyTransform();
  };
  const onUp = (ev) => {
    viewport.style.cursor = "grab";
    try { viewport.releasePointerCapture(ev.pointerId); } catch {}
    mode = "none";
  };
  const onWheel = (ev) => {
    ev.preventDefault();
    const rect = viewport.getBoundingClientRect();
    zoomAt(ev.clientX - rect.left, ev.clientY - rect.top, scale * (ev.deltaY < 0 ? 1.1 : 1 / 1.1));
  };
  viewport.addEventListener("pointerdown", onDown);
  viewport.addEventListener("pointermove", onMove);
  viewport.addEventListener("pointerup", onUp);
  viewport.addEventListener("wheel", onWheel, { passive: false });

  if (viewport.clientWidth === 0) requestAnimationFrame(fit);
  else fit();

  return {
    width: contentW,
    height: contentH,
    fit,
    zoomIn: () => zoomBy(1.2),
    zoomOut: () => zoomBy(1 / 1.2),
    resetLayout: fit,
    svg: () => svg,
    destroy() {
      viewport.removeEventListener("pointerdown", onDown);
      viewport.removeEventListener("pointermove", onMove);
      viewport.removeEventListener("pointerup", onUp);
      viewport.removeEventListener("wheel", onWheel);
      viewport.remove();
    },
  };
}

function failure(error) {
  const message = String((error && (error.str || error.message)) || error || "Unknown error");
  const hash = error && error.hash;
  const diag = error && Array.isArray(error.diagnostics) ? error.diagnostics[0] : null;
  const line =
    (error && error.line) ||
    (diag && diag.line) ||
    (/\bline (\d+)/i.exec(message) || [])[1] ||
    (hash && hash.loc ? hash.loc.first_line : undefined);
  const out = new Error(message.replace(/^Error:\s*/, ""));
  if (line) out.line = Number(line);
  return out;
}

function validateFlowchart(source) {
  const model = parseFlowchart(source);
  const fatal = model.warnings.find((w) => FATAL_PARSE_CODES.has(w.code));
  if (fatal) {
    const err = new Error(fatal.message);
    err.line = fatal.line;
    throw err;
  }
  if (model.nodes.length === 0) {
    const first = model.warnings[0];
    const err = new Error(first ? first.message : "No diagram nodes found");
    if (first?.line) err.line = first.line;
    throw err;
  }
  return model;
}

async function renderFallback(source, opts, theme, id) {
  const mermaid = await loadMermaid();
  const mapped = toMermaidTheme(theme);
  const dark = Boolean(opts.dark);
  // Published artifacts with older kit.js (and kit.js for ER/gantt/pie/gitGraph/xyChart) pass full
  // Mermaid themeVariables in opts.vars; merge them over VNM's mapped tokens so all chart types match.
  const themeVariables = {
    ...mapped.themeVariables,
    ...(opts.vars || {}),
    darkMode: dark,
    fontFamily: opts.font || mapped.fontFamily,
  };
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "loose",
    theme: "base",
    darkMode: dark,
    themeVariables,
    fontFamily: opts.font || mapped.fontFamily,
    look: resolveRenderStyle(opts) === "sketch" ? "handDrawn" : "classic",
    flowchart: { curve: "basis", padding: 12, htmlLabels: true },
    sequence: { mirrorActors: false, showSequenceNumbers: false },
    gantt: { useWidth: 960 },
  });
  const mmdId = "kit-mmd-" + id;
  try {
    const res = await mermaid.render(mmdId, source);
    return res.svg;
  } catch (e) {
    document.getElementById("d" + mmdId)?.remove();
    throw failure(e);
  }
}

export function parse(source) {
  return serial(async () => {
    const text = String(source);
    const c = await classify(text);
    if (c.renderer === "flowchart") {
      try {
        validateFlowchart(normalizeFlowchartNewlines(text));
        return { type: "flowchart" };
      } catch (e) {
        throw failure(e);
      }
    }
    try {
      const mermaid = await loadMermaid();
      const r = await mermaid.parse(text);
      return { type: (r && r.diagramType) || c.type };
    } catch (e) {
      throw failure(e);
    }
  });
}

export function render(source, opts = {}) {
  return serial(async () => {
    const text = String(source);
    const id = ++seq;
    const theme = buildTheme(opts);
    const style = resolveRenderStyle(opts);
    const bridges = typeof opts.bridges === "boolean" ? opts.bridges : undefined;
    const c = await classify(text);

    try {
      if (c.renderer === "flowchart") {
        const flow = normalizeFlowchartNewlines(text);
        validateFlowchart(flow);
        const svg = renderSvg(flow, { theme, background: "transparent", style, bridges });
        return { svg: namespaceSvgIds(svg, id), type: "flowchart" };
      }

      if (c.renderer === "sequence" && !sequenceNeedsFallback(text)) {
        const model = await readSequenceModel(text);
        const layout = layoutSequence(model, { theme });
        const svg = renderSequenceSvg(layout, theme, "transparent", style);
        return { svg: namespaceSvgIds(svg, id), type: "sequence" };
      }

      if (c.renderer === "class" && !classNeedsFallback(text)) {
        const model = await readClassModel(text);
        const layout = layoutClass(model, { theme, bridges });
        expandLabelBounds(layout.model, theme);
        const svg = renderClassSvg(layout, theme, "transparent", style);
        return { svg: namespaceSvgIds(svg, id), type: "class" };
      }

      if (c.renderer === "state" && !stateNeedsFallback(text)) {
        const model = await readStateModel(text);
        const layout = layoutState(model, { theme, bridges });
        expandLabelBounds(layout.model, theme);
        const svg = renderStateSvg(layout, theme, "transparent", style);
        return { svg: namespaceSvgIds(svg, id), type: "state" };
      }

      const svg = await renderFallback(text, opts, theme, id);
      return { svg, type: c.detected || c.type };
    } catch (e) {
      throw failure(e);
    }
  });
}

export function mount(el, source, opts = {}) {
  return serial(async () => {
    const text = String(source);
    const id = ++seq;
    const theme = buildTheme(opts);
    const style = resolveRenderStyle(opts);
    const bridges = typeof opts.bridges === "boolean" ? opts.bridges : undefined;
    const minimap = opts.minimap !== false;
    const fitPadding = Number.isFinite(opts.fitPadding) ? opts.fitPadding : undefined;
    const mountOpts = { theme, style, bridges, persist: false, minimap, ...(fitPadding != null ? { fitPadding } : {}) };
    const c = await classify(text);

    el.innerHTML = "";
    try {
      if (c.renderer === "flowchart") {
        const flow = normalizeFlowchartNewlines(text);
        const parsed = validateFlowchart(flow);
        const positioned = layoutFlowchart(parsed, { theme, bridges });
        const handle = mountVnm(el, flow, mountOpts);
        return {
          type: "flowchart",
          interactive: true,
          width: positioned.bounds.width,
          height: positioned.bounds.height,
          fit: () => handle.fit(),
          zoomIn: () => handle.zoomIn(),
          zoomOut: () => handle.zoomOut(),
          resetLayout: () => handle.resetLayout(),
          svg: () => handle.toSvgString(),
          destroy: () => handle.destroy(),
        };
      }

      if (c.renderer === "sequence" && !sequenceNeedsFallback(text)) {
        const model = await readSequenceModel(text);
        const layout = layoutSequence(model, { theme });
        const handle = mountSequence(el, layout, theme, { style, minimap, ...(fitPadding != null ? { fitPadding } : {}) });
        const innerSvg = el.querySelector(".vnm-world svg");
        if (innerSvg) innerSvg.outerHTML = namespaceSvgIds(innerSvg.outerHTML, id);
        const getSvg = () => renderSequenceSvg(layout, theme, "transparent", style);
        appendSvgButton(el, getSvg, theme.tokens.colors.background, opts.name);
        return {
          type: "sequence",
          interactive: true,
          width: layout.bounds.width,
          height: layout.bounds.height,
          fit: () => handle.fit(),
          zoomIn: () => handle.zoomIn(),
          zoomOut: () => handle.zoomOut(),
          resetLayout: () => handle.fit(),
          svg: getSvg,
          destroy: () => handle.destroy(),
        };
      }

      if (c.renderer === "class" && !classNeedsFallback(text)) {
        const model = await readClassModel(text);
        const layout = layoutClass(model, { theme, bridges });
        expandLabelBounds(layout.model, theme);
        const handle = mountClass(el, layout, theme, { style, bridges, persist: false, minimap, ...(fitPadding != null ? { fitPadding } : {}) });
        return {
          type: "class",
          interactive: true,
          width: layout.model.bounds.width,
          height: layout.model.bounds.height,
          fit: () => handle.fit(),
          zoomIn: () => handle.zoomIn(),
          zoomOut: () => handle.zoomOut(),
          resetLayout: () => handle.resetLayout(),
          svg: () => handle.toSvgString(),
          destroy: () => handle.destroy(),
        };
      }

      if (c.renderer === "state" && !stateNeedsFallback(text)) {
        const model = await readStateModel(text);
        const layout = layoutState(model, { theme, bridges });
        expandLabelBounds(layout.model, theme);
        const handle = mountState(el, layout, theme, { style, bridges, persist: false, minimap, ...(fitPadding != null ? { fitPadding } : {}) });
        return {
          type: "state",
          interactive: true,
          width: layout.model.bounds.width,
          height: layout.model.bounds.height,
          fit: () => handle.fit(),
          zoomIn: () => handle.zoomIn(),
          zoomOut: () => handle.zoomOut(),
          resetLayout: () => handle.resetLayout(),
          svg: () => handle.toSvgString(),
          destroy: () => handle.destroy(),
        };
      }

      const svg = await renderFallback(text, opts, theme, id);
      const canvas = mountFallbackCanvas(el, svg, theme, opts.name, fitPadding);
      return {
        type: c.detected || c.type,
        interactive: true,
        ...canvas,
      };
    } catch (e) {
      el.innerHTML = "";
      throw failure(e);
    }
  });
}
