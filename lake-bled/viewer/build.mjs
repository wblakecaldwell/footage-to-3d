// Bundles the explorer into one self-contained page: ../explore/index.html
// (served at https://blakecaldwell.net/footage-to-3d/lake-bled/explore/)
import { build } from 'esbuild';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';

const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, '../explore');
const SITE = 'https://blakecaldwell.net/footage-to-3d/lake-bled/explore/';
const TITLE = 'Lake Bled, Slovenia: fly-by tours in 3D';
const DESC = 'Fly around the island and its church in a 3D model built from a single drone video. Pick a tour or drag to explore.';

// the splat renderer, as its own script (loaded only when a splat model is picked); it uses the page's three
const shared = { name: 'shared-three', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'page-three' }));
  b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(here, 'node_modules/three/examples/jsm', a.path.slice('three/addons/'.length)) }));
  b.onLoad({ filter: /.*/, namespace: 'page-three' }, () => ({ contents: 'module.exports = window.__THREE;', loader: 'js' }));
} };
await build({
  entryPoints: [path.join(here, 'src/splat-entry.js')], bundle: true, format: 'iife', minify: true, outfile: path.join(out, 'splat.js'),
  plugins: [shared], logLevel: 'warning',
});
// the page asks for splat.js by content hash, so a browser never pairs a new page with an old cached copy
const splatUrl = `splat.js?v=${crypto.createHash('sha256').update(fs.readFileSync(path.join(out, 'splat.js'))).digest('hex').slice(0, 10)}`;
fs.mkdirSync(out, { recursive: true });
const r = await build({
  entryPoints: [path.join(here, 'src/main.js')], bundle: true, format: 'iife', minify: true, write: false,
  alias: { three: path.join(here, 'node_modules/three') }, // one copy of three for the viewer and the v1 model code
  define: { __SPLAT_URL__: JSON.stringify(splatUrl) }, logLevel: 'warning',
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
fs.writeFileSync(path.join(out, 'index.html'), html);
const share = path.join(here, '../versions/v1/preview/share.jpg');
if (fs.existsSync(share)) fs.copyFileSync(share, path.join(out, 'share.jpg'));
// copies for opening the page from disk: every model file as a script holding a data URL (see src/assets.js)
const mdir = path.join(out, 'models');
const MIME = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json', '.spz': 'application/octet-stream' };
for (const f of fs.existsSync(mdir) ? fs.readdirSync(mdir) : []) {
  if (f.endsWith('.js')) { if (!fs.existsSync(path.join(mdir, f.slice(0, -3)))) fs.unlinkSync(path.join(mdir, f)); continue; }
  const mime = MIME[path.extname(f)]; if (!mime) continue;
  const data = `data:${mime};base64,${fs.readFileSync(path.join(mdir, f)).toString('base64')}`;
  fs.writeFileSync(path.join(mdir, `${f}.js`), `(window.__BLED_FILES = window.__BLED_FILES || {})[${JSON.stringify(`models/${f}`)}] = ${JSON.stringify(data)};\n`);
}
console.log('wrote explore/index.html', (html.length / 1024).toFixed(0), 'KB');
