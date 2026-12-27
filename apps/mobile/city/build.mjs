// Builds the page the app opens: one file, because a page inside an app cannot load modules from files.
//   node build.mjs                      -> ../assets/city/index.html
//   node build.mjs sample.json out.html -> the same page with a made-up drive and its map inside
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const [sample, out] = process.argv.slice(2);
const code = (await build({ entryPoints: [here('src/main.js').pathname], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' })).outputFiles[0].text;
const safe = (s) => s.replaceAll('</script', '<\\/script');
const base64 = (p) => readFileSync(here(p)).toString('base64');
const font = `@font-face{font-family:"Wanted Sans";src:url(data:font/woff2;base64,${base64('assets/WantedSans.woff2')}) format("woff2");font-weight:400 1000}`;
const drive = sample ? JSON.parse(readFileSync(sample, 'utf8')) : null;
const scripts = [
  `window.CITY_ASSETS={car:"${base64('../assets/garage3d/car.glb')}"}`,
  drive && `window.CITY_DRIVE=${JSON.stringify({ ...drive, sample: true })}`,
  safe(code),
].filter(Boolean).map((s) => `<script>${s}</script>`).join('\n');
const html = readFileSync(here('src/page.html'), 'utf8').replace('/*FONT*/', () => font).replace('<!--SCRIPT-->', () => scripts);
const target = out ?? here('../assets/city/index.html').pathname;
if (!out) mkdirSync(here('../assets/city/'), { recursive: true });
writeFileSync(target, html);
console.log(target, `${(html.length / 1e6).toFixed(1)} MB`);
