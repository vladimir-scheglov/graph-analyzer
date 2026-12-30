const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const isProd = process.env.NODE_ENV === 'production';

async function build() {
  // Старые чанки не должны переживать сборку (хеши меняются, CDN-код прошлого
  // билда иначе остаётся в dist и попадает в проверки).
  fs.rmSync(path.join(ROOT, 'dist/chunks'), { recursive: true, force: true });

  // Зависимости вендорятся в бандл (офлайн-работа, без CDN importmap).
  // splitting: модалки грузятся отдельными чанками по флагу open (P10).
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/web/entry.tsx')],
    bundle: true,
    splitting: true,
    format: 'esm',
    outdir: path.join(ROOT, 'dist'),
    entryNames: 'web.bundle',
    chunkNames: 'chunks/[name]-[hash]',
    target: ['es2020'],
    jsx: 'automatic',
    minify: isProd,
    sourcemap: !isProd,
    logLevel: 'info',
    metafile: true,
    alias: {
      // CDN отдавал @dagrejs/dagre под именем dagre — сохраняем совместимость.
      dagre: '@dagrejs/dagre'
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify(isProd ? 'production' : 'development')
    }
  });

  // CSS reactflow — локально вместо CDN.
  const rfCss = path.join(ROOT, 'node_modules/reactflow/dist/style.css');
  fs.copyFileSync(rfCss, path.join(ROOT, 'dist/reactflow.css'));

  // Monaco целиком (min/vs) — локально вместо cdnjs; шрифты — вместо Google Fonts.
  fs.cpSync(
    path.join(ROOT, 'node_modules/monaco-editor/min/vs'),
    path.join(ROOT, 'dist/monaco/vs'),
    { recursive: true }
  );
  fs.cpSync(
    path.join(ROOT, 'src/web/assets/fonts'),
    path.join(ROOT, 'dist/fonts'),
    { recursive: true }
  );

  const outputs = result.metafile.outputs;
  const entry = Object.entries(outputs).find(([k]) => k.endsWith('web.bundle.js'));
  const chunks = Object.keys(outputs).filter((k) => k.includes('/chunks/'));
  if (entry) {
    console.log(`✓ entry web.bundle.js: ${(entry[1].bytes / 1024 / 1024).toFixed(2)} MB, ленивых чанков: ${chunks.length}`);
  }

  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/web/styles/index.css')],
    bundle: true,
    outfile: path.join(ROOT, 'dist/web.bundle.css'),
    minify: isProd,
    logLevel: 'info',
    // Шрифты раздаются сервером из dist/fonts — url() оставляем как есть.
    external: ['/fonts/*']
  });

  // Воркер маркеров: самодостаточный IIFE (без externals — importmap
  // страницы в воркере недоступен). DOM-зависимые модули подменяются стабами.
  const workerStubs = {
    name: 'worker-stubs',
    setup(b) {
      b.onResolve({ filter: /(useGraphStore|open-file|dialogs)$/ }, () => ({
        path: path.join(ROOT, 'src/web/lib/monaco/worker-stubs.ts'),
      }));
    },
  };
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/web/lib/monaco/marker-worker.ts')],
    bundle: true,
    outfile: path.join(ROOT, 'dist/marker-worker.js'),
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    minify: isProd,
    sourcemap: !isProd,
    logLevel: 'info',
    plugins: [workerStubs],
    define: {
      'process.env.NODE_ENV': JSON.stringify(isProd ? 'production' : 'development')
    }
  });

  console.log('✓ Bundles built: dist/web.bundle.js, dist/web.bundle.css, dist/marker-worker.js');
}

build().catch((err) => {
  console.error('✗ Build failed:', err);
  process.exit(1);
});