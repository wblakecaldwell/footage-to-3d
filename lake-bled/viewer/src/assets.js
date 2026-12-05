// Model files for pages opened straight from disk (file://), where browsers refuse to fetch
// neighbouring files. build.mjs writes each model's files into models/<id>.pack.js as data URLs;
// a <script> tag may load from disk, so the pack is injected and its data URLs used instead.
const files = () => (window.__BLED_FILES = window.__BLED_FILES || {});
export const fromDisk = location.protocol === 'file:';

export function loadPack(url) {
  if (!fromDisk) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = url;
    s.onload = ok; s.onerror = () => fail(new Error(`missing ${url}`));
    document.head.appendChild(s);
  });
}
export const assetUrl = (url) => files()[url] || url;
export async function fetchJson(url) {
  const f = files()[url];
  return f ? JSON.parse(atob(f.split(',')[1])) : (await fetch(url)).json();
}
