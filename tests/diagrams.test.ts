import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildApp } from '../src/app.js';
import { Client } from '../src/client.js';
import { parse, render } from '../libs/src/diagram.js';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const browserAvailable = (() => { try { return existsSync(chromium.executablePath()); } catch { return false; } })();

test('diagram adapter renders flowcharts natively, namespaces SVG IDs, supports arch/sketch and reports syntax error lines', async () => {
  const first = await render('flowchart LR\n  Web([Browser]):::frontend --> API[Server]:::backend', { dark: false });
  const second = await render('flowchart LR\n  API[Server]:::backend -- "cache lookup" --> DB[(Redis)]:::database', { dark: true, theme: 'arch' });
  const sketch = await render('flowchart LR\n  A[Draft] --> B([Ship])', { dark: false, look: 'sketch' });

  assert.equal(first.type, 'flowchart');
  assert.match(first.svg, /^<svg\b/);
  assert.equal(second.type, 'flowchart');
  assert.match(second.svg, /cache/); // arch semantic edge legend / label
  assert.equal(sketch.type, 'flowchart');
  assert.match(sketch.svg, /Kalam/); // embedded sketch font

  // Each render must produce distinct <defs> IDs so multiple diagrams on one page never collide.
  const idsOf = (svg: string) => [...svg.matchAll(/\bid="(vnm-[^"]+)"/g)].map(m => m[1]);
  const ids1 = new Set(idsOf(first.svg));
  const ids2 = idsOf(second.svg);
  assert.ok(ids1.size > 0);
  assert.ok(ids2.every(id => !ids1.has(id)), 'SVG <defs> IDs collided across renders');

  assert.deepEqual(await parse('flowchart TD\n  A --> B'), { type: 'flowchart' });
  await assert.rejects(
    () => render('flowchart LR\n  A[Start] --> B[Unclosed'),
    (err: Error & { line?: number }) => err.line === 2 && /unterminated/i.test(err.message),
  );
});

test('diagram rendering in browser: native flowcharts skip mermaid.core, sequence fallback preserves Note/alt, errors show line numbers', { skip: (!browserAvailable || !existsSync(path.join(root, 'libs/dist/diagram.js'))) && 'Chromium or libs/dist not available' }, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'artifact-diagrams-'));
  const app = await buildApp({ dataDir, publicUrl: 'http://127.0.0.1', libsDir: path.join(root, 'libs/dist'), previews: false });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const origin = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  t.after(async () => { await app.close(); await rm(dataDir, { recursive: true, force: true }); });

  const dir = path.join(dataDir, '_page');
  await mkdir(dir, { recursive: true });
  await cp(path.join(root, 'examples/reference/kit'), path.join(dir, 'kit'), { recursive: true });
  await writeFile(path.join(dir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flowchart</title><link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/clean/clean.css"><script src="kit/kit.js" defer></script></head><body><main class="wrap section">
  <div id="flow" data-diagram><script type="text/plain">flowchart LR\n  A[Web]:::frontend --> B[(DB)]:::database</script></div>
</main></body></html>`);
  await writeFile(path.join(dir, 'mixed.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mixed</title><link rel="stylesheet" href="kit/kit.css"><link rel="stylesheet" href="kit/themes/clean/clean.css"><script src="kit/kit.js" defer></script></head><body><main class="wrap section">
  <div id="seq-native" data-diagram><script type="text/plain">sequenceDiagram\n  participant A as Web App\n  participant B as PostgreSQL\n  A->>B: query orders\n  B-->>A: rows</script></div>
  <div id="seq-note" data-diagram><script type="text/plain">sequenceDiagram\n  participant A as Agent\n  participant S as Server\n  Note over A: prepares update\n  alt ok\n    A->>S: publish\n  end</script></div>
  <div id="state" data-diagram><script type="text/plain">stateDiagram-v2\n  [*] --> Draft\n  Draft --> Review: submit\n  Review --> Draft: request changes</script></div>
  <div id="er" data-diagram><script type="text/plain">erDiagram\n  ARTIFACT ||--o{ VERSION : has</script></div>
  <div id="bad" data-diagram><script type="text/plain">flowchart LR\n  A --> B[broken</script></div>
</main></body></html>`);

  await new Client(origin).publish(dir, { slug: 'diag-test', title: 'Diag Test', description: 'Test', entry: 'index.html', notice: false, excludes: [] });

  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const reqs: string[] = [];
    page.on('request', req => { const p = new URL(req.url()).pathname; if (p.startsWith('/_artifact/libs/')) reqs.push(p); });

    await page.goto(`${origin}/artifacts/diag-test/`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('#flow')?.getAttribute('data-state') === 'ready', { timeout: 10000 });
    assert.equal(reqs.filter(p => p.includes('mermaid.core')).length, 0, `Flowchart-only page loaded mermaid.core: ${reqs.join(', ')}`);

    await page.goto(`${origin}/artifacts/diag-test/mixed.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelectorAll('.kit-diagram:not([data-state]), .kit-diagram[data-drawing]').length === 0, { timeout: 15000 });
    const res = await page.evaluate(() => Object.fromEntries(
      ['seq-native', 'seq-note', 'state', 'er', 'bad'].map(id => {
        const el = document.getElementById(id)!;
        const svg = el.querySelector('svg');
        return [id, { state: el.dataset.state, type: el.dataset.type, text: svg?.textContent || '', err: el.querySelector('.kit-block-error')?.textContent || '' }];
      }),
    ));
    assert.equal(res['seq-native'].state, 'ready');
    assert.equal(res['seq-note'].state, 'ready');
    assert.match(res['seq-note'].text, /prepares update/);
    assert.equal(res['state'].state, 'ready');
    assert.equal(res['er'].state, 'ready');
    assert.equal(res['bad'].state, 'error');
    assert.match(res['bad'].err, /\(line 2\)/);
    await ctx.close();
  } finally {
    await browser.close();
  }
});
