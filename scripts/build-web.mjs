// Bundles the React app in web/src into web/dist.
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';

const watch = process.argv.includes('--watch');
rmSync('web/dist', { recursive: true, force: true });
mkdirSync('web/dist/assets', { recursive: true });
copyFileSync('web/index.html', 'web/dist/index.html');
copyFileSync('web/logo-sapp.svg', 'web/dist/logo-sapp.svg');

const options = {
  entryPoints: { app: 'web/src/main.tsx' },
  bundle: true,
  outdir: 'web/dist/assets',
  format: 'esm',
  target: 'es2020',
  jsx: 'automatic',
  minify: !watch,
  sourcemap: watch,
  loader: { '.css': 'css' },
  define: { 'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production') },
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
