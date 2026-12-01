/* Diagrams for kit pages: powered by very-nice-mermaid, served by the server at /_artifact/libs/diagram.js.
   kit.js only uses this module's exports, so the libraries behind it can be upgraded on the server
   without changing pages that were published earlier. Keep these signatures stable:

     render(source, {vars, dark, look, style, theme, edges, bridges, font, mono, radius}) → Promise<{svg, type}>
     parse(source)                                                                        → Promise<{type}>
     version                                                                              very-nice-mermaid version string

   Flowcharts render natively with zero mermaid.js download. Clean sequence, class and state diagrams
   use very-nice-mermaid's native re-skinned renderer; diagrams with blocks/notes that the native reader
   would omit, and other Mermaid diagram types (ER, gantt, pie, gitGraph, quadrant, xyChart, …), render
   through the lazily loaded mermaid.js chunk styled with the same kit tokens. */
import {
  classify,
  defineTheme,
  layoutClass,
  layoutSequence,
  layoutState,
  loadMermaid,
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

  const preset = typeof opts.theme === "string" ? opts.theme.trim().toLowerCase() : "";
  const fontFamily = cleanFont(opts.font);
  const monoFamily = cleanFont(opts.mono);
  const edgeStyle = opts.edges === "curved" ? "curved" : opts.edges === "elbow" ? "elbow" : undefined;

  if (preset === "arch" || preset === "arch-light") {
    const base = preset === "arch-light" ? "arch-light" : dark ? "arch" : "arch-light";
    return defineTheme(
      {
        colors: { background: panel, edgeLabelBg: panel },
        ...(monoFamily ? { font: { family: monoFamily, mono: monoFamily } } : {}),
        ...(edgeStyle ? { edge: { style: edgeStyle } } : {}),
      },
      { base, name: "kit-" + base },
    );
  }

  if (preset === "fancy") {
    return defineTheme(
      {
        colors: { background: panel, edgeLabelBg: panel, accent },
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
        validateFlowchart(text);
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
        validateFlowchart(text);
        const svg = renderSvg(text, { theme, background: "transparent", style, bridges });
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
