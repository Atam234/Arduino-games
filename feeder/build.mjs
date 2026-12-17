// Gumawa ng iisang app.js (para gumana sa browser, sa artifact at sa Android WebView na file://)
import { build } from 'esbuild';

const watch = process.argv.includes('--dev');
const t0 = Date.now();
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  target: ['chrome80', 'safari14', 'firefox78'],
  outfile: 'app.js',
  legalComments: 'none',
  logLevel: 'warning',
});
console.log('app.js ginawa sa ' + (Date.now() - t0) + ' ms');
