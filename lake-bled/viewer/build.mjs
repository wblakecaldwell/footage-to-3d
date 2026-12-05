// Bundles the explorer into one self-contained page: ../explore/index.html
// (served at https://blakecaldwell.net/footage-to-3d/lake-bled/explore/)
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, '../explore');
const SITE = 'https://blakecaldwell.net/footage-to-3d/lake-bled/explore/';
const TITLE = 'Lake Bled, Slovenia: fly-by tours in 3D';
const DESC = 'Fly around the island and its church in a 3D model built from a single drone video. Pick a tour or drag to explore.';

const r = await build({
  entryPoints: [path.join(here, 'src/main.js')], bundle: true, format: 'iife', minify: true, write: false,
  alias: { three: path.join(here, 'node_modules/three') }, // one copy of three for the viewer and the v1 model code
  logLevel: 'warning',
});
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const head = [
  `<title>${esc(TITLE)}</title>`,
  `<meta name="description" content="${esc(DESC)}">`,
  `<meta property="og:type" content="website">`,
  `<meta property="og:title" content="${esc(TITLE)}">`,
  `<meta property="og:description" content="${esc(DESC)}">`,
  `<meta property="og:url" content="${SITE}">`,
  `<meta property="og:image" content="${SITE}share.jpg">`,
  `<meta property="og:image:width" content="1200">`,
  `<meta property="og:image:height" content="800">`,
  `<meta name="twitter:card" content="summary_large_image">`,
  `<meta name="twitter:image" content="${SITE}share.jpg">`,
].join('\n');
const html = fs.readFileSync(path.join(here, 'src/shell.html'), 'utf8').replace('<!--HEAD-->', () => head).replace('/*BUNDLE*/', () => js);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
const share = path.join(here, '../versions/v1/preview/share.jpg');
if (fs.existsSync(share)) fs.copyFileSync(share, path.join(out, 'share.jpg'));
// packs for opening the page from disk: every file of a model, as data URLs (see src/assets.js)
const mdir = path.join(out, 'models');
const MIME = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json' };
for (const f of fs.existsSync(mdir) ? fs.readdirSync(mdir).filter((f) => f.endsWith('.glb')) : []) {
  const id = f.slice(0, -4), parts = [`${id}.glb`, `${id}-backdrop.webp`, `${id}-backdrop.json`].filter((x) => fs.existsSync(path.join(mdir, x)));
  const map = Object.fromEntries(parts.map((x) => [`models/${x}`, `data:${MIME[path.extname(x)]};base64,${fs.readFileSync(path.join(mdir, x)).toString('base64')}`]));
  fs.writeFileSync(path.join(mdir, `${id}.pack.js`), `Object.assign(window.__BLED_FILES = window.__BLED_FILES || {}, ${JSON.stringify(map)});\n`);
}
console.log('wrote explore/index.html', (html.length / 1024).toFixed(0), 'KB');
