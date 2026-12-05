import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync('src/shell.html', 'utf8').replace('/*BUNDLE*/', () => js);
fs.mkdirSync('../out', { recursive: true });
fs.writeFileSync('../out/island-viewer.html', html);
console.log('wrote out/island-viewer.html', (html.length / 1024).toFixed(0), 'KB');
