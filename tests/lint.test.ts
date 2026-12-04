import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildApp } from '../src/app.js';
import { archive } from './helpers.js';

// Rendering needs Playwright's Chromium (npx playwright install chromium); without it those tests are skipped.
const browserAvailable = (() => { try { return existsSync(chromium.executablePath()); } catch { return false; } })();

async function server(t: test.TestContext, previews: boolean) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'artifact-lint-'));
  const app = await buildApp({ dataDir: root, publicUrl: 'http://127.0.0.1', previews });
  t.after(async () => { await app.close(); await rm(root, { recursive: true, force: true }); });
  if (previews) await app.listen({ port: 0, host: '127.0.0.1' });
  return app;
}
async function publish(app: Awaited<ReturnType<typeof buildApp>>, slug: string, html: string, extra: { name: string; content: string }[] = []) {
  const result = await app.inject({ method: 'POST', url: '/api/v1/artifacts', headers: { 'content-type': 'application/gzip', 'x-artifact-slug': slug, 'x-artifact-notice': 'false' }, payload: await archive([{ name: 'index.html', content: html }, ...extra]) });
  assert.equal(result.statusCode, 201, result.body);
}
const lint = (app: Awaited<ReturnType<typeof buildApp>>, slug: string, body: object = {}) =>
  app.inject({ method: 'POST', url: `/api/v1/artifacts/${slug}/lint`, payload: body });

test('lint is unavailable without server-side rendering, and not advertised', async t => {
  const app = await server(t, false);
  await publish(app, 'page', '<!doctype html><title>Page</title><p>Hi</p>');
  assert.ok(!(await app.inject('/api/v1/server')).json().capabilities.includes('lint'));
  const result = await lint(app, 'page');
  assert.equal(result.statusCode, 501);
  assert.equal(result.json().error.code, 'LINT_UNAVAILABLE');
});

const clean = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Search plan</title><meta name="description" content="How search will work.">
<style>body{font:16px/1.5 sans-serif;margin:0;padding:0 16px}nav a{margin-right:12px}</style></head><body>
<nav style="position:sticky;top:0;background:#fff"><a href="#why">Why</a><a href="#how">How</a><a href="#risks">Risks</a></nav>
<section id="why"><h2>Why</h2><p>Search only reads titles today.</p></section>
<section id="how"><h2>How</h2><table><tr><th>Step</th><th>Files</th></tr><tr><td>Extract text</td><td>src/text.ts</td></tr></table></section>
<section id="risks"><h2>Risks</h2><ul><li>Memory</li><li>Snippets</li><li>Ranking</li></ul></section></body></html>`;

const wall = Array(14).fill('This sentence goes on about details that belong in a list or a table instead.').join(' ');
const bad = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bad</title></head><body>
<h2>One</h2><p>${wall}</p><p>${wall}</p><p>${wall}</p>
<h2>Two</h2><div style="width:900px">wide</div><h2>Three</h2><p style="font-size:10px">Tiny text that nobody can read comfortably.</p>
<img src="missing.png"><img data-src="lazy-missing.png" alt="">${Array(13).fill('<img src="missing.png" alt="">').join('')}<script>notDefined()</script></body></html>`;

// A Mermaid diagram puts its node labels in <foreignObject><p> and its toolbar has icon SVGs: one diagram, no prose.
const labels = Array.from({ length: 8 }, (_, i) => `<foreignObject x="${i * 70}" y="10" width="60" height="30"><div xmlns="http://www.w3.org/1999/xhtml"><p>Node ${i}</p></div></foreignObject>`).join('');
const diagram = clean.replace('<section id="how"><h2>How</h2>', `<section id="how"><h2>How</h2><div data-diagram><button type="button"><svg width="12" height="12"></svg> Zoom</button><svg viewBox="0 0 600 60" style="width:100%;max-width:600px">${labels}</svg></div>`);

const scrolling = clean.replace('<nav style="position:sticky;top:0;background:#fff">', '<header style="position:sticky;top:0">Plan</header><nav>');

test('lint renders the page and reports concrete problems', { skip: !browserAvailable && 'Chromium is not installed' }, async t => {
  const app = await server(t, true);
  assert.ok((await app.inject('/api/v1/server')).json().capabilities.includes('lint'));
  await publish(app, 'clean', clean);
  await publish(app, 'bad', bad);
  await publish(app, 'scrolling', scrolling);
  await publish(app, 'diagram', diagram);

  const good = await lint(app, 'clean', { screenshots: true, widths: [1024, 390] });
  assert.equal(good.statusCode, 200, good.body);
  const report = good.json();
  assert.deepEqual(report.findings.filter((f: { severity: string }) => f.severity !== 'info'), []);
  assert.equal(report.stats.chapters, 3);
  assert.equal(report.stats.navLinks, 3);
  assert.equal(report.screenshots.length, 3); // each width, plus dark mode at the narrowest
  assert.ok(report.screenshots.every((s: { data: string; type: string; section?: string }) => s.type === 'jpeg' && s.data.length > 1000 && s.section === undefined));

  const result = (await lint(app, 'bad')).json();
  const checks = (severity: string) => result.findings.filter((f: { severity: string }) => f.severity === severity).map((f: { check: string }) => f.check).sort();
  assert.deepEqual(checks('error'), ['horizontal-overflow', 'missing-file', 'missing-file', 'no-global-nav', 'script-error']); // missing.png and lazy-missing.png
  for (const name of ['missing-description', 'heading-without-id', 'wall-of-text', 'chapter-without-visual', 'image-without-alt', 'small-text', 'eager-images']) assert.ok(checks('warning').includes(name), name);
  // A lazy image is loaded for the check, so its missing file is reported too.
  assert.ok(result.findings.some((f: { check: string; where?: string }) => f.check === 'missing-file' && f.where === 'lazy-missing.png'));
  const overflow = result.findings.find((f: { check: string }) => f.check === 'horizontal-overflow');
  assert.equal(overflow.width, 390);
  assert.equal(result.screenshots, undefined);

  const drawing = (await lint(app, 'diagram')).json();
  assert.deepEqual(drawing.findings.filter((f: { severity: string }) => f.severity !== 'info'), []);
  assert.equal(drawing.stats.paragraphs, 1);
  assert.equal(drawing.stats.diagrams, 1);

  // The same menu in the page body scrolls away: that is an error, not a pass.
  const moving = (await lint(app, 'scrolling')).json();
  assert.deepEqual(moving.findings.filter((f: { severity: string }) => f.severity === 'error').map((f: { check: string }) => f.check), ['nav-not-sticky']);
});

test('lint validates its options', { skip: !browserAvailable && 'Chromium is not installed' }, async t => {
  const app = await server(t, true);
  await publish(app, 'page', clean);
  assert.equal((await lint(app, 'page', { widths: [100] })).json().error.code, 'INVALID_LINT_OPTIONS');
  assert.equal((await lint(app, 'page', { version: 9 })).statusCode, 404);
  assert.equal((await lint(app, 'nothing')).statusCode, 404);
});

test('lint warns when a page carries a kit other than the one the server ships', { skip: !browserAvailable && 'Chromium is not installed' }, async t => {
  // The server's kit is the one in its seeded references (seed/<slug>/files/kit/kit.js).
  const root = await mkdtemp(path.join(os.tmpdir(), 'artifact-lint-kit-'));
  const seedDir = path.join(root, 'seed'), kit = 'window.Kit = { build: "current" };';
  await mkdir(path.join(seedDir, 'ref-plan', 'files', 'kit'), { recursive: true });
  await writeFile(path.join(seedDir, 'ref-plan', 'artifact.json'), JSON.stringify({ slug: 'ref-plan', title: 'Plan', description: 'A reference.' }));
  await writeFile(path.join(seedDir, 'ref-plan', 'files', 'index.html'), clean.replace('</head>', '<script src="kit/kit.js"></script></head>'));
  await writeFile(path.join(seedDir, 'ref-plan', 'files', 'kit', 'kit.js'), kit);
  const app = await buildApp({ dataDir: path.join(root, 'data'), publicUrl: 'http://127.0.0.1', previews: true, seedDir });
  t.after(async () => { await app.close(); await rm(root, { recursive: true, force: true }); });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const page = clean.replace('</head>', '<script src="kit/kit.js"></script></head>');
  await publish(app, 'fresh', page, [{ name: 'kit/kit.js', content: kit }]);
  await publish(app, 'copied', page, [{ name: 'kit/kit.js', content: 'window.Kit = { build: "older" };' }]);
  const checks = async (slug: string) => (await lint(app, slug)).json().findings.map((f: { check: string }) => f.check);
  assert.ok(!(await checks('fresh')).includes('kit-outdated'));
  assert.ok(!(await checks('ref-plan')).includes('kit-outdated'));
  const copied = (await lint(app, 'copied')).json().findings.find((f: { check: string }) => f.check === 'kit-outdated');
  assert.equal(copied?.severity, 'warning');
  assert.equal(copied?.where, 'kit/kit.js');
});

test('lint captures per-section and tiled crops on tall pages, and skips them on short pages', { skip: !browserAvailable && 'Chromium is not installed' }, async t => {
  const app = await server(t, true);
  const tallSections = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tall plan</title><meta name="description" content="Multi-section tall document.">
<style>body{margin:0;font:16px/1.5 sans-serif}section{box-sizing:border-box;padding:24px}</style></head><body><main>
<section id="overview" style="height:500px;background:#eef4ff"><h2>Overview</h2><p>Top section.</p></section>
<section id="deep-dive" style="height:1700px;background:#fff7e6"><h2>Deep dive</h2><p>Long section split into vertical slices.</p>
  <section id="nested" style="height:200px;background:#ffe0b2"><h3>Nested</h3><p>Included inside parent crop.</p></section>
</section>
<section id="summary" style="height:600px;background:#e8f5e9"><h2>Summary</h2><p>Bottom section well below 900 px.</p></section>
</main></body></html>`;
  const tallPlain = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tall plain</title><meta name="description" content="Unsectioned tall document.">
<style>body{margin:0;font:16px/1.5 sans-serif}</style></head><body>
<div style="height:2400px;background:linear-gradient(#eef,#efe)"><h1>Single tall block</h1></div>
</body></html>`;

  await publish(app, 'short', clean);
  await publish(app, 'tall-sections', tallSections);
  await publish(app, 'tall-plain', tallPlain);

  type Shot = { width: number; theme: string; type: string; fullPage: boolean; height: number; section?: string; data: string };
  const isJpeg = (data: string) => { const buf = Buffer.from(data, 'base64'); return buf.length > 500 && buf[0] === 0xff && buf[1] === 0xd8; };

  const shortReport = (await lint(app, 'short', { screenshots: true, widths: [1024, 390] })).json();
  assert.equal(shortReport.screenshots.filter((s: Shot) => s.section !== undefined).length, 0);

  const sectionReport = (await lint(app, 'tall-sections', { screenshots: true, widths: [1024, 390] })).json();
  const fullShots: Shot[] = sectionReport.screenshots.filter((s: Shot) => s.section === undefined);
  const crops: Shot[] = sectionReport.screenshots.filter((s: Shot) => s.section !== undefined);
  assert.equal(fullShots.length, 3);
  assert.ok(fullShots.every(s => s.fullPage && isJpeg(s.data)));
  assert.deepEqual(crops.map(s => s.section), ['01-overview', '02-deep-dive-1', '02-deep-dive-2', '03-summary']);
  assert.ok(crops.length <= 12);
  assert.ok(crops.every(s => s.width === 1024 && s.theme === 'light' && !s.fullPage && s.type === 'jpeg' && s.height > 0 && s.height <= 1450 && isJpeg(s.data)));
  assert.notEqual(crops[0].data, crops[3].data); // bottom section (y > 900) captures distinct content

  const plainReport = (await lint(app, 'tall-plain', { screenshots: true, widths: [1024] })).json();
  const bands: Shot[] = plainReport.screenshots.filter((s: Shot) => s.section !== undefined);
  assert.deepEqual(bands.map(s => s.section), ['part-01', 'part-02', 'part-03']);
  assert.ok(bands.every(s => !s.fullPage && isJpeg(s.data)));
});

test('lint warns diagram-too-wide when a rendered diagram shrinks too small at desktop width', {
  skip: (!browserAvailable || !existsSync(path.join(path.resolve(new URL('..', import.meta.url).pathname), 'libs/dist/diagram.js'))) && 'Chromium or libs/dist not available',
}, async t => {
  const repoRoot = path.resolve(new URL('..', import.meta.url).pathname);
  const root = await mkdtemp(path.join(os.tmpdir(), 'artifact-lint-wide-dg-'));
  const app = await buildApp({ dataDir: root, publicUrl: 'http://127.0.0.1', libsDir: path.join(repoRoot, 'libs/dist'), previews: true });
  t.after(async () => { await app.close(); await rm(root, { recursive: true, force: true }); });
  await app.listen({ port: 0, host: '127.0.0.1' });

  const { cp } = await import('node:fs/promises');
  const stage = path.join(root, '_stage');
  await mkdir(stage, { recursive: true });
  await cp(path.join(repoRoot, 'examples/reference/kit'), path.join(stage, 'kit'), { recursive: true });

  const wideHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Wide diagram</title><meta name="description" content="Tests diagram-too-wide lint warning.">
<link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/porcelain/porcelain.css"><script src="kit/kit.js" defer></script></head><body><main class="wrap section">
  <section id="arch"><h2>Architecture</h2>
    <div id="wide-dg" data-diagram data-layout="dagre"><script type="text/plain">flowchart TB
      subgraph S1["Stage 1"]
        A1["Google Ads, Meta Ads + Merchant Center Feed"]
        A2["GSC API, AI Bot Logs + Playwright Visual Diffs"]
        A3["Orders, ECB FX + Competitor Landed Cost Feed"]
        A4["Email AI + Live Chat + Site Search Telemetry"]
      end
      subgraph S2["Stage 2"]
        B1["22 Built Timers + Deep GSC / Vision / FX Jobs"]
        B2["14 Built Dashboard Views + 8 Studio Modules"]
      end
      subgraph S3["Stage 3"]
        C1["Ads Agent (POAS & Search Terms Optimization)"]
        C2["Merchandising Agent (Visual CRO & Price Tiers)"]
        C3["Content & AEO Agent (SEO, FAQs & Fact Parity)"]
        C4["Price Agent (14-Store Margin & FX Protection)"]
      end
      A1 --> B1
      A2 --> B1
      A3 --> B1
      A4 --> B1
      B1 --> B2
      B1 --> C1
      B1 --> C2
      B1 --> C3
      B1 --> C4</script></div>
  </section>
</main></body></html>`;

  const compactHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Compact diagram</title><meta name="description" content="Well-proportioned diagram.">
<link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/porcelain/porcelain.css"><script src="kit/kit.js" defer></script></head><body><main class="wrap section">
  <section id="arch"><h2>Architecture</h2>
    <div id="ok-dg" data-diagram><script type="text/plain">flowchart TB
      subgraph S1["Stage 1"]
        A1["Signals"] --> B1["Collector"]
      end
      subgraph S2["Stage 2"]
        B1 --> C1["Agent"]
      end</script></div>
  </section>
</main></body></html>`;

  const { Client } = await import('../src/client.js');
  const origin = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  await writeFile(path.join(stage, 'index.html'), wideHtml);
  await new Client(origin).publish(stage, { slug: 'wide-dg', title: 'Wide diagram', description: 'Wide', entry: 'index.html', notice: false, excludes: [] });
  await writeFile(path.join(stage, 'index.html'), compactHtml);
  await new Client(origin).publish(stage, { slug: 'ok-dg', title: 'Compact diagram', description: 'Compact', entry: 'index.html', notice: false, excludes: [] });

  const wideRes = (await lint(app, 'wide-dg', { widths: [1440] })).json();
  const finding = wideRes.findings.find((f: { check: string }) => f.check === 'diagram-too-wide');
  assert.ok(finding, `Expected diagram-too-wide warning, got: ${JSON.stringify(wideRes.findings)}`);
  assert.equal(finding.severity, 'warning');
  assert.equal(finding.where, '#wide-dg');

  const okRes = (await lint(app, 'ok-dg', { widths: [1440] })).json();
  assert.equal(okRes.findings.some((f: { check: string }) => f.check === 'diagram-too-wide'), false, `Unexpected diagram-too-wide on compact diagram: ${JSON.stringify(okRes.findings)}`);
});
