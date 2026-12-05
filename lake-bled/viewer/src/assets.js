// Model files for pages opened straight from disk (file://), where browsers refuse to fetch
// neighbouring files. build.mjs writes every model file `models/x` also as `models/x.js`, a script
// holding it as a data URL; a <script> tag may load from disk, so on file:// pages that copy is used.
const files = () => (window.__BLED_FILES = window.__BLED_FILES || {});
export const fromDisk = location.protocol === 'file:';

export function loadScript(url) {
  return new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = url;
    s.onload = ok; s.onerror = () => fail(new Error(`missing ${url}`));
    document.head.appendChild(s);
  });
}
// call before using url; a no-op on a web server
export async function loadPack(url) { if (fromDisk && !files()[url]) await loadScript(`${url}.js`); }
export const assetUrl = (url) => files()[url] || url;
const b64 = (u) => Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), (c) => c.charCodeAt(0));
export async function fetchJson(url) {
  await loadPack(url);
  const f = files()[url];
  return f ? JSON.parse(new TextDecoder().decode(b64(f))) : (await fetch(url)).json();
}
export async function fetchBytes(url) {
  await loadPack(url);
  const f = files()[url];
  return f ? b64(f) : new Uint8Array(await (await fetch(url)).arrayBuffer());
}
