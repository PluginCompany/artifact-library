// Builds ./libs/dist: the shared browser libraries the server serves at /_artifact/libs/ (see src/libs.ts).
// Sources are the small adapters in libs/src/ — the only interface kit.js uses — bundled with esbuild:
//   diagram.js    very-nice-mermaid (+ lazy mermaid) Kit.diagram, [data-diagram]
//   chart.js      Apache ECharts                     Kit.chart.echarts, [data-chart]
//   highlight.js  Shiki (JavaScript regex engine)    pre[data-lang], diffs
//   d3.js         d3                                 Kit.libs.load("d3")
// Entry files keep their names (pages ask for them); everything else is a content-hashed chunk under
// chunks/, so diagram types and grammars load only when a page uses them. libs/dist/manifest.json
// lists versions; LICENSES.txt carries the licence of every package that ended up in the bundle.
import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const out = path.join(root, 'libs/dist');
const entries = ['diagram', 'chart', 'highlight', 'd3'];
const version = async name => JSON.parse(await readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
const vnmVersion = await version('very-nice-mermaid');
const echartsVersion = await version('echarts');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const result = await build({
  entryPoints: Object.fromEntries(entries.map(name => [name, path.join(root, 'libs/src', name + '.js')])),
  outdir: out,
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  legalComments: 'none',
  entryNames: '[name]',
  chunkNames: 'chunks/[name]-[hash]',
  metafile: true,
  logLevel: 'warning',
  // Node-only lazy branches inside very-nice-mermaid (guarded by inNodeRuntime()); never reached in browsers.
  external: ['jsdom', '@resvg/resvg-js', 'commander'],
  define: {
    'process.env.NODE_ENV': '"production"',
    '__VNM_VERSION__': JSON.stringify(vnmVersion),
    '__ECHARTS_VERSION__': JSON.stringify(echartsVersion),
  },
});

// Licences of every bundled package, found from the inputs esbuild actually used.
const packages = new Map();
for (const input of Object.keys(result.metafile.inputs)) {
  const norm = input.replace(/\\/g, '/');
  const match = /^(.*node_modules\/((?:@[^/]+\/)?[^/]+))\//.exec(norm);
  if (!match) continue;
  const [, relDir, name] = match;
  if (packages.has(name)) continue;
  const dir = path.resolve(root, relDir);
  const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'));
  const file = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license', 'LICENCE', 'COPYING'].map(n => path.join(dir, n)).find(existsSync);
  packages.set(name, { version: pkg.version, license: typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? 'see package', text: file ? await readFile(file, 'utf8') : '' });
}
const sorted = [...packages].sort(([a], [b]) => a.localeCompare(b));
await writeFile(path.join(out, 'LICENSES.txt'), 'Third-party software bundled in the Artifact Library shared libraries (/_artifact/libs/).\n\n' +
  sorted.map(([name, p]) => `${'='.repeat(78)}\n${name} ${p.version} — ${p.license}\n${'='.repeat(78)}\n${p.text.trim() || '(no licence file in the package; licence: ' + p.license + ')'}\n`).join('\n'));

const manifest = {
  built: new Date().toISOString(),
  libs: {
    diagram: { file: 'diagram.js', veryNiceMermaid: vnmVersion, mermaid: packages.get('mermaid')?.version ?? 'unknown' },
    chart: { file: 'chart.js', echarts: echartsVersion },
    highlight: { file: 'highlight.js', shiki: await version('shiki') },
    d3: { file: 'd3.js', d3: await version('d3') },
  },
  packages: Object.fromEntries(sorted.map(([name, p]) => [name, { version: p.version, license: p.license }])),
};
await writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const outputs = Object.entries(result.metafile.outputs);
const bytes = outputs.reduce((n, [, o]) => n + o.bytes, 0);
const entrySizes = entries.map(name => { const o = result.metafile.outputs[path.relative(root, path.join(out, name + '.js')).replace(/\\/g, '/')]; return `${name}.js ${o ? (o.bytes / 1024).toFixed(0) + ' KiB' : '?'}`; });
console.log(`Shared libraries in libs/dist/: ${entrySizes.join(', ')}; ${outputs.length} files, ${(bytes / 1048576).toFixed(1)} MiB in all, ${packages.size} packages`);
