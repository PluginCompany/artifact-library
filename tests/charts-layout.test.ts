import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildApp } from '../src/app.js';
import { Client } from '../src/client.js';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const browserAvailable = (() => { try { return existsSync(chromium.executablePath()); } catch { return false; } })();

test('Apache ECharts, built-in SVG charts, rich Kit.questions/Kit.risks and wide breakouts work end to end', {
  skip: (!browserAvailable || !existsSync(path.join(root, 'libs/dist/chart.js'))) && 'Chromium or libs/dist not available',
}, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'artifact-charts-layout-'));
  const app = await buildApp({ dataDir, publicUrl: 'http://127.0.0.1', libsDir: path.join(root, 'libs/dist'), previews: true });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const origin = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  t.after(async () => { await app.close(); await rm(dataDir, { recursive: true, force: true }); });

  const risksJson = JSON.stringify([{
    risk: '- Cache stampede on cold boot\n- Memory spikes <script>bad()</script>',
    likelihood: 'medium',
    impact: 'Higher p95',
    plan: ['Warm cache on deploy', 'Cap worker RSS at **4 GB** via `limits`'],
  }]).replace(/'/g, '&#39;');
  const questionsJson = JSON.stringify({
    questions: [{
      id: 'q-cache',
      title: 'Where should the cache live?',
      details: [
        { label: 'What happened', text: 'Cold starts saturated the primary database.' },
        { label: 'Why it happened', text: 'Every worker computed the same catalog snapshot independently.' },
        { label: 'Why it’s a problem', items: ['p95 latency jumped to **4.2 s**', 'DB CPU hit `98%` during deploys'] },
        { label: 'What you’re deciding', text: 'Whether to share a Redis instance or persist snapshots on disk.' },
      ],
      evidence: ['src/cache.ts:18-45', 'Measured `4.2 s` p95 on **staging** under 50 concurrent requests with cold workers'],
      updates: [{ text: 'Verified `redis:7` config in **staging**.' }],
      recommended: 'redis',
      why: 'Shared Redis eliminates duplicate warmups and lets workers **keep `td-*` streams** immediately.',
      options: [
        { id: 'redis', label: 'Shared Redis', summary: 'One shared cache in `redis:7`.', pros: ['Instant sharing across workers via `redis:7`'], cons: ['Extra container'], effort: 'S', then: 'Provision `redis:7` and wire TTL.' },
        { id: 'disk', label: 'Disk snapshot', summary: 'Serialized JSON on the volume.', pros: ['Zero new services'], cons: ['Stale across hosts'], effort: 'M', then: 'Write atomic snapshot files.' },
      ],
    }],
  }).replace(/'/g, '&#39;');

  const makePage = (tableAttr: string, wrapClass = 'wrap section') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Charts and layout</title><meta name="description" content="Verification page for charts, tables and decisions.">
<link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/clean/clean.css">
<script src="kit/kit.js" defer></script><script src="kit/kit-data.js" defer></script>
</head><body>
<header class="topbar"><a class="brand" href="#top"><i>T</i><span>Test</span></a><nav class="topnav" data-toc></nav><span class="spacer"></span><button class="icon-btn" type="button" data-theme-toggle></button></header>
<main id="top">
  <section id="charts" class="wrap section"><h2>Charts</h2>
    <div class="grid cols-2">
      <div class="chart-card" id="ec-card">
        <header><div><h3>Interactive ECharts</h3><p>Requests per day</p></div><button class="as-table" type="button">Table</button></header>
        <div id="ec-chart" data-chart data-height="260"><script type="application/json">
          {"xAxis":{"type":"category","data":["Mon","Tue","Wed"]},"yAxis":{"type":"value"},"series":[{"name":"Requests","type":"bar","data":[120,180,150]},{"name":"Errors","type":"line","data":[4,2,3]}]}
        </script></div>
      </div>
      <div class="chart-card" id="svg-card">
        <header><div><h3>Built-in SVG</h3><p>Weekly checks</p></div><button class="as-table" type="button">Table</button></header>
        <div id="svg-chart" data-chart="line" data-spec='{"labels":["W1","W2","W3"],"series":[{"name":"Checks","values":[10,14,19]}]}'></div>
      </div>
    </div>
  </section>
  <section id="wide-sec" class="${wrapClass}"><h2>Wide comparison</h2>
    <div class="table-wrap" ${tableAttr}><table class="table compare" id="wide-table" style="min-width:1320px">
      <thead><tr><th>Option</th><th>Host</th><th>Services</th><th>Availability</th><th>Trade-offs</th></tr></thead>
      <tbody>
        <tr class="rec"><td>Option A: Dedicated staging stack with full integration harness</td><td>host-a</td><td>api, worker, cache</td><td class="nowrap">24/7</td><td><ul><li>Zero shared blast radius</li><li>Matches production topology</li></ul></td></tr>
        <tr><td>Option B: Shared sandbox</td><td>host-b</td><td>api</td><td class="nowrap">Business hours</td><td><ul><li>Lower idle cost</li><li>Shared database state</li></ul></td></tr>
      </tbody>
    </table></div>
  </section>
  <section id="risks" class="wrap section"><h2>Risks</h2>
    <div id="risk-box" data-risks='${risksJson}'></div>
  </section>
  <section id="decisions" class="wrap section"><h2>Decisions</h2>
    <div id="q-box" data-questions='${questionsJson}'></div>
  </section>
</main></body></html>`;

  const client = new Client(origin);
  for (const [slug, attr] of [['narrow-tbl', ''], ['wide-tbl', 'data-width="wide"']] as const) {
    const dir = path.join(dataDir, `_${slug}`);
    await mkdir(dir, { recursive: true });
    await cp(path.join(root, 'examples/reference/kit'), path.join(dir, 'kit'), { recursive: true });
    await writeFile(path.join(dir, 'index.html'), makePage(attr));
    await client.publish(dir, { slug, title: slug, description: 'Test page', entry: 'index.html', notice: false, excludes: [] });
  }

  // Lint catches desktop horizontal table scroll when constrained, and clears it with data-width="wide" without page overflow.
  const narrowLint = (await app.inject({ method: 'POST', url: '/api/v1/artifacts/narrow-tbl/lint', payload: { widths: [1440, 390] } })).json();
  assert.ok(narrowLint.findings.some((f: { check: string; severity: string; width?: number }) => f.check === 'table-scrolls-desktop' && f.severity === 'warning' && f.width === 1440),
    `Expected table-scrolls-desktop warning, got: ${JSON.stringify(narrowLint.findings)}`);

  const wideLint = (await app.inject({ method: 'POST', url: '/api/v1/artifacts/wide-tbl/lint', payload: { widths: [1440, 390] } })).json();
  assert.equal(wideLint.findings.filter((f: { severity: string }) => f.severity === 'error').length, 0,
    `Unexpected lint errors on wide-tbl: ${JSON.stringify(wideLint.findings)}`);
  assert.ok(!wideLint.findings.some((f: { check: string }) => f.check === 'table-scrolls-desktop'),
    `Expected data-width="wide" to clear table-scrolls-desktop, got: ${JSON.stringify(wideLint.findings)}`);

  // Interactive browser verification of ECharts, SVG coexistence, .as-table toggle, dark mode redraw, rich decisions and risks.
  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));

    await page.goto(`${origin}/artifacts/wide-tbl/`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('#ec-chart')?.getAttribute('data-state') === 'ready', { timeout: 15000 });

    const initial = await page.evaluate(() => {
      const ec = document.querySelector('#ec-chart')!;
      const canvas = ec.querySelector('canvas');
      const svg = document.querySelector('#svg-chart svg');
      const q = document.querySelector('#q-box .kit-q')!;
      const ev = q.querySelector('.kit-q-evidence') as HTMLElement | null;
      const evRect = ev?.getBoundingClientRect();
      const qRect = q.getBoundingClientRect();
      const pcCode = q.querySelector('.kit-q-pc code') as HTMLElement | null;
      const thenEl = q.querySelector('.kit-q-then') as HTMLElement | null;
      const whyStrong = q.querySelector('.kit-q-why strong') as HTMLElement | null;
      const evTag = q.querySelector('.kit-q-evidence .tag') as HTMLElement | null;
      const updateP = q.querySelector('.kit-q-update p') as HTMLElement | null;
      const dlabels = Array.from(q.querySelectorAll('.kit-q-details .kit-q-dlabel')) as HTMLElement[];
      const firstDlabel = dlabels[0];
      const firstTextNode = firstDlabel?.nextSibling;
      let dlabelStackedAboveText = false;
      if (firstDlabel && firstTextNode) {
        const range = document.createRange();
        range.selectNodeContents(firstTextNode);
        dlabelStackedAboveText = range.getBoundingClientRect().top >= firstDlabel.getBoundingClientRect().bottom - 1;
      }
      return {
        ecCanvasW: canvas?.getBoundingClientRect().width || 0,
        ecCanvasH: canvas?.getBoundingClientRect().height || 0,
        hasSvgChart: Boolean(svg && svg.getBoundingClientRect().width > 100),
        detailLabels: dlabels.map(el => el.textContent?.replace(/:$/, '').trim()),
        detailLabelsAllBlock: dlabels.length > 0 && dlabels.every(el => getComputedStyle(el).display === 'block'),
        dlabelStackedAboveText,
        detailBullets: q.querySelectorAll('.kit-q-details ul li').length,
        hasWhy: Boolean(q.querySelector('.kit-q-why')?.textContent?.includes('Shared Redis')),
        whyStrongText: whyStrong?.textContent || '',
        whyStrongCode: whyStrong?.querySelector('code')?.textContent || '',
        whyRawMarkers: /[`*]/.test(q.querySelector('.kit-q-why')?.textContent?.replace('td-*', '') || ''),
        hasThen: Boolean(thenEl?.textContent?.includes('Provision redis:7')),
        thenCode: thenEl?.querySelector('code')?.textContent || '',
        thenHasBacktick: Boolean(thenEl?.textContent?.includes('`')),
        updateCode: updateP?.querySelector('code')?.textContent || '',
        updateStrong: updateP?.querySelector('strong')?.textContent || '',
        pcCodeWidth: pcCode?.getBoundingClientRect().width || 0,
        evidenceFits: Boolean(evRect && evRect.width <= qRect.width + 1),
        evidenceTags: q.querySelectorAll('.kit-q-evidence .tag').length,
        evidenceTagIsFlex: evTag ? /flex/.test(getComputedStyle(evTag).display) : true,
        evidenceCode: q.querySelector('.kit-q-evidence .tag code')?.textContent || '',
        evidenceStrong: q.querySelector('.kit-q-evidence .tag strong')?.textContent || '',
        riskBullets: document.querySelectorAll('#risk-box td li').length,
        riskEscapedScript: !document.querySelector('#risk-box script'),
        riskHasCode: Boolean(document.querySelector('#risk-box td code')?.textContent === 'limits'),
        pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });

    assert.ok(initial.ecCanvasW > 200 && initial.ecCanvasH >= 240, `ECharts canvas too small: ${initial.ecCanvasW}x${initial.ecCanvasH}`);
    assert.equal(initial.hasSvgChart, true, 'Built-in SVG chart did not render alongside ECharts');
    assert.deepEqual(initial.detailLabels, ['What happened', 'Why it happened', 'Why it’s a problem', 'What you’re deciding']);
    assert.equal(initial.detailLabelsAllBlock, true, '.kit-q-details .kit-q-dlabel should render as display: block');
    assert.equal(initial.dlabelStackedAboveText, true, '.kit-q-details .kit-q-dlabel should occupy its own line above its text');
    assert.equal(initial.detailBullets, 2);
    assert.equal(initial.hasWhy, true, 'Verdict (why) should render even when options define then');
    assert.equal(initial.whyStrongText, 'keep td-* streams', 'Bold wrapping inline code with * should render cleanly');
    assert.equal(initial.whyStrongCode, 'td-*', 'Inline code inside bold should render as <code>');
    assert.equal(initial.whyRawMarkers, false, 'Formatted why text should not leak raw backticks or asterisks');
    assert.equal(initial.hasThen, true);
    assert.equal(initial.thenCode, 'redis:7', '.kit-q-then should render inline code as <code>');
    assert.equal(initial.thenHasBacktick, false, '.kit-q-then should not contain raw backticks');
    assert.equal(initial.updateCode, 'redis:7', 'Agent updates should render inline code');
    assert.equal(initial.updateStrong, 'staging', 'Agent updates should render inline bold');
    assert.ok(initial.pcCodeWidth > 30, `Inline <code> inside .kit-q-pc collapsed to ${initial.pcCodeWidth}px`);
    assert.equal(initial.evidenceFits, true, 'Evidence tags overflowed question card');
    assert.equal(initial.evidenceTags, 2);
    assert.equal(initial.evidenceTagIsFlex, false, '.kit-q-evidence .tag must not be a flex container so inline code/bold flows naturally');
    assert.equal(initial.evidenceCode, '4.2 s', 'Evidence tags should render inline code');
    assert.equal(initial.evidenceStrong, 'staging', 'Evidence tags should render inline bold');
    assert.equal(initial.riskBullets, 4, 'Kit.risks should render bullets for array and - prefixed lines');
    assert.equal(initial.riskEscapedScript, true, 'Kit.risks must escape raw HTML/script tags');
    assert.equal(initial.riskHasCode, true);
    assert.equal(initial.pageOverflow, false, 'Wide breakout caused page horizontal overflow');

    // Toggle .as-table on ECharts card and back to chart.
    await page.locator('#ec-card .as-table').click();
    await page.waitForFunction(() => document.querySelector('#ec-chart')?.getAttribute('data-state') === 'table');
    const tableText = await page.locator('#ec-chart table').textContent();
    assert.match(tableText || '', /Requests/);
    assert.match(tableText || '', /180/);
    await page.locator('#ec-card .as-table').click();
    await page.waitForFunction(() => document.querySelector('#ec-chart')?.getAttribute('data-state') === 'ready');

    // Switch to dark mode and verify ECharts redraws cleanly without errors.
    await page.evaluate(() => (window as unknown as { Kit: { theme: { set: (m: string) => void } } }).Kit.theme.set('dark'));
    await page.waitForTimeout(200);
    await page.waitForFunction(() => document.querySelector('#ec-chart')?.getAttribute('data-state') === 'ready');
    assert.equal(await page.locator('#ec-chart canvas').count(), 1);
    assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);

    // Wide breakout centering at 1920px: symmetric even with custom --wrap-wide and scrollbar-gutter,
    // and data-width="wide" inside an already-wide .wrap.wide section stays flush with its heading.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(100);
    const alignment = await page.evaluate(() => {
      document.documentElement.style.scrollbarGutter = 'stable';
      document.documentElement.style.setProperty('--wrap-wide', '1380px');
      const body = document.body.getBoundingClientRect();
      const tw = document.querySelector('#wide-sec .table-wrap') as HTMLElement;
      const r1 = tw.getBoundingClientRect();
      const diffBreakout = Math.abs((r1.left - body.left) - (body.right - r1.right));
      // Now make the section itself .wrap.wide and verify the direct child stays flush with the section heading.
      const sec = document.querySelector('#wide-sec') as HTMLElement;
      sec.classList.add('wide');
      const h2 = sec.querySelector('h2') as HTMLElement;
      const r2 = tw.getBoundingClientRect();
      const rh = h2.getBoundingClientRect();
      return {
        diffBreakout,
        flushLeftDiff: Math.abs(r2.left - rh.left),
        flushCenterDiff: Math.abs((r2.left - body.left) - (body.right - r2.right)),
      };
    });
    assert.ok(alignment.diffBreakout <= 2, `Wide breakout was not symmetrically centered: ${JSON.stringify(alignment)}`);
    assert.ok(alignment.flushLeftDiff <= 2, `data-width="wide" inside .wrap.wide shifted away from heading: ${JSON.stringify(alignment)}`);
    assert.ok(alignment.flushCenterDiff <= 2, `.wrap.wide table was not centered: ${JSON.stringify(alignment)}`);

    // Mobile 390px: zero horizontal page overflow even with data-width="wide".
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(mobileOverflow, false, 'Wide breakout caused horizontal overflow at 390px');
    await ctx.close();
  } finally {
    await browser.close();
  }
});

test('collapsible and resizable .side navigation inside .shell works across tablet and mobile viewports', {
  skip: !browserAvailable && 'Chromium not available',
}, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'artifact-side-nav-'));
  const app = await buildApp({ dataDir, publicUrl: 'http://127.0.0.1', libsDir: path.join(root, 'libs/dist'), previews: false });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const origin = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  t.after(async () => { await app.close(); await rm(dataDir, { recursive: true, force: true }); });

  const dir = path.join(dataDir, '_side-nav');
  await mkdir(dir, { recursive: true });
  await cp(path.join(root, 'examples/reference/kit'), path.join(dir, 'kit'), { recursive: true });
  await writeFile(path.join(dir, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Side Navigation</title>
<link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/clean/clean.css">
<script src="kit/kit.js" defer></script>
</head><body>
<header class="topbar"><a class="brand" href="#top"><i>S</i><span>Shell Test</span></a><span class="spacer"></span><button class="icon-btn" type="button" data-theme-toggle></button></header>
<div class="shell">
  <aside class="side" data-toc></aside>
  <main class="main" id="top">
    <section id="overview" class="section"><h2>Overview</h2><p>Summary content for side navigation behavior testing.</p></section>
    <section id="details" class="section"><h2>Details</h2><p>Secondary section so the chapter menu renders links.</p></section>
  </main>
</div>
</body></html>`);

  await new Client(origin).publish(dir, { slug: 'side-nav', title: 'Side Nav', description: 'Side nav test', entry: 'index.html', notice: false, excludes: [] });

  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 1366 } });
    const page = await ctx.newPage();

    await page.goto(`${origin}/artifacts/side-nav/`, { waitUntil: 'load' });
    await page.waitForSelector('[data-side-toggle]');

    // Tablet portrait (1024x1366): toggle is visible with a non-empty SVG icon.
    const before = await page.evaluate(() => {
      const btn = document.querySelector('[data-side-toggle]') as HTMLElement;
      const svg = btn.querySelector('svg');
      const side = document.querySelector('.side') as HTMLElement;
      const main = document.querySelector('main') as HTMLElement;
      return {
        btnVisible: btn.getBoundingClientRect().width > 0 && btn.getBoundingClientRect().height > 0,
        hasSvgIcon: Boolean(svg && svg.children.length > 0 && svg.getBoundingClientRect().width > 0),
        sideW: side.getBoundingClientRect().width,
        mainW: main.getBoundingClientRect().width,
      };
    });
    assert.equal(before.btnVisible, true, '[data-side-toggle] should be visible at 1024x1366');
    assert.equal(before.hasSvgIcon, true, '[data-side-toggle] should render a non-empty SVG icon');
    assert.ok(before.sideW > 200, `Expected expanded .side width > 200px, got ${before.sideW}`);

    // Clicking toggle collapses .side to 0px, widens <main>, and persists kit-side-collapsed === '1'.
    await page.locator('[data-side-toggle]').click();
    await page.waitForFunction(() => document.querySelector('.side')!.getBoundingClientRect().width < 1, { timeout: 5000 });
    const collapsed = await page.evaluate(() => ({
      hasClass: document.querySelector('.shell')!.classList.contains('side-collapsed'),
      sideW: document.querySelector('.side')!.getBoundingClientRect().width,
      mainW: document.querySelector('main')!.getBoundingClientRect().width,
      stored: localStorage.getItem('kit-side-collapsed'),
    }));
    assert.equal(collapsed.hasClass, true, 'Clicking [data-side-toggle] should add .shell.side-collapsed');
    assert.ok(collapsed.sideW < 1, `Expected collapsed .side width to be 0px, got ${collapsed.sideW}`);
    assert.ok(collapsed.mainW > before.mainW + 100, `Expected <main> to widen when .side collapses (before=${before.mainW}, after=${collapsed.mainW})`);
    assert.equal(collapsed.stored, '1', 'Collapsed state should persist in localStorage as kit-side-collapsed === "1"');

    // Reloading preserves collapsed state.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('[data-side-toggle]');
    const afterReload = await page.evaluate(() => ({
      hasClass: document.querySelector('.shell')!.classList.contains('side-collapsed'),
      sideW: document.querySelector('.side')!.getBoundingClientRect().width,
      stored: localStorage.getItem('kit-side-collapsed'),
    }));
    assert.equal(afterReload.hasClass, true, 'Collapsed state did not persist across reload');
    assert.ok(afterReload.sideW < 1, `Expected .side width 0px after reload, got ${afterReload.sideW}`);
    assert.equal(afterReload.stored, '1');

    // Clicking toggle again restores .side.
    await page.locator('[data-side-toggle]').click();
    await page.waitForFunction(() => document.querySelector('.side')!.getBoundingClientRect().width > 200, { timeout: 5000 });
    const restored = await page.evaluate(() => ({
      hasClass: document.querySelector('.shell')!.classList.contains('side-collapsed'),
      sideW: document.querySelector('.side')!.getBoundingClientRect().width,
      stored: localStorage.getItem('kit-side-collapsed'),
    }));
    assert.equal(restored.hasClass, false, 'Clicking [data-side-toggle] again should remove .side-collapsed');
    assert.ok(restored.sideW > 200, `Expected restored .side width > 200px, got ${restored.sideW}`);
    assert.equal(restored.stored, null);

    // Dragging .kit-side-grip resizes .side down to ~190px and clamps at SIDE_MIN (172px).
    const gripBox = (await page.locator('.kit-side-grip').boundingBox())!;
    assert.ok(gripBox && gripBox.width > 0, '.kit-side-grip should be visible on wide screens');
    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + 120);
    await page.mouse.down();
    await page.mouse.move(190, gripBox.y + 120, { steps: 8 });
    await page.mouse.up();
    const resizedW = await page.evaluate(() => document.querySelector('.side')!.getBoundingClientRect().width);
    assert.ok(Math.abs(resizedW - 190) <= 6, `Expected .side resized to ~190px, got ${resizedW}`);

    const gripBox2 = (await page.locator('.kit-side-grip').boundingBox())!;
    await page.mouse.move(gripBox2.x + gripBox2.width / 2, gripBox2.y + 120);
    await page.mouse.down();
    await page.mouse.move(80, gripBox2.y + 120, { steps: 6 });
    await page.mouse.up();
    const minW = await page.evaluate(() => document.querySelector('.side')!.getBoundingClientRect().width);
    assert.ok(minW >= 172 && minW <= 174, `Expected .side width clamped at SIDE_MIN (172px), got ${minW}`);

    // Mobile (390x844): clicking toggle opens .side.open and .kit-side-scrim.open; Escape closes both.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);
    await page.locator('[data-side-toggle]').click();
    const mobileOpen = await page.evaluate(() => ({
      sideOpen: document.querySelector('.side')!.classList.contains('open'),
      scrimOpen: document.querySelector('.kit-side-scrim')!.classList.contains('open'),
    }));
    assert.equal(mobileOpen.sideOpen, true, 'Mobile toggle should add .side.open');
    assert.equal(mobileOpen.scrimOpen, true, 'Mobile toggle should add .kit-side-scrim.open');

    await page.keyboard.press('Escape');
    const mobileClosed = await page.evaluate(() => ({
      sideOpen: document.querySelector('.side')!.classList.contains('open'),
      scrimOpen: document.querySelector('.kit-side-scrim')!.classList.contains('open'),
    }));
    assert.equal(mobileClosed.sideOpen, false, 'Escape should close .side.open on mobile');
    assert.equal(mobileClosed.scrimOpen, false, 'Escape should close .kit-side-scrim.open on mobile');

    await ctx.close();
  } finally {
    await browser.close();
  }
});

test('kit defaults to porcelain style and styles bare tables inside .table-wrap', {
  skip: !browserAvailable && 'Chromium is not installed',
}, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'artifact-porcelain-table-'));
  const app = await buildApp({ dataDir, publicUrl: 'http://127.0.0.1', previews: false });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const origin = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  t.after(async () => { await app.close(); await rm(dataDir, { recursive: true, force: true }); });

  const dir = path.join(dataDir, '_page');
  await mkdir(dir, { recursive: true });
  await cp(path.join(root, 'examples/reference/kit'), path.join(dir, 'kit'), { recursive: true });

  await writeFile(path.join(dir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Porcelain & Bare Table</title><link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/porcelain/porcelain.css"><script src="kit/kit.js" defer></script></head><body><main class="wrap section">
  <div class="table-wrap" id="bare-wrap"><table><thead><tr><th>Mailbox</th><th>Replies</th><th>Share</th></tr></thead><tbody><tr><td><code>info@example.com</code></td><td>63</td><td>73.0%</td></tr></tbody></table></div>
</main></body></html>`);

  await new Client(origin).publish(dir, { slug: 'porcelain-table', title: 'Porcelain Table', description: 'Test', entry: 'index.html', notice: false, excludes: [] });

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`${origin}/artifacts/porcelain-table/`, { waitUntil: 'load' });
    const res = await page.evaluate(() => {
      const wrap = document.querySelector('#bare-wrap') as HTMLElement;
      const tbl = wrap.querySelector('table') as HTMLElement;
      const th = tbl.querySelector('th:nth-child(2)') as HTMLElement;
      const td = tbl.querySelector('td') as HTMLElement;
      const thStyle = getComputedStyle(th);
      const tdStyle = getComputedStyle(td);
      return {
        styleAttr: document.documentElement.getAttribute('data-kit-style'),
        tableW: Math.round(tbl.getBoundingClientRect().width),
        wrapW: Math.round(wrap.clientWidth),
        thAlign: thStyle.textAlign,
        tdPadLeft: parseFloat(tdStyle.paddingLeft),
        tdPadTop: parseFloat(tdStyle.paddingTop),
      };
    });
    assert.equal(res.styleAttr, 'porcelain', 'Expected kit to open in porcelain style by default');
    assert.ok(Math.abs(res.tableW - res.wrapW) <= 2, `Expected bare .table-wrap > table to span full card width: ${JSON.stringify(res)}`);
    assert.equal(res.thAlign, 'left', `Expected bare .table-wrap > table th to be left-aligned, got ${res.thAlign}`);
    assert.ok(res.tdPadLeft >= 14 && res.tdPadTop >= 10, `Expected full cell padding on bare .table-wrap > table, got ${JSON.stringify(res)}`);
  } finally {
    await browser.close();
  }
});
