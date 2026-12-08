// Pure URL parameter parsing and share-link building for the Lake Bled explorer.

export const MIN_HOUR = 4.5;
export const MAX_HOUR = 23.5;

export function clampHour(h) {
  return Math.min(MAX_HOUR, Math.max(MIN_HOUR, h));
}

export function parseTimeParam(val, times, defaultHour) {
  if (val == null || val === '') return defaultHour;
  const preset = times.find((t) => t.id === String(val).toLowerCase());
  if (preset) return preset.hour;
  const n = Number(val);
  return Number.isFinite(n) ? clampHour(n) : defaultHour;
}

export function parseCamParam(val) {
  if (!val) return null;
  const parts = String(val).split(',');
  if (parts.length !== 6 || parts.some((p) => p.trim() === '')) return null;
  const n = parts.map(Number);
  if (!n.every(Number.isFinite)) return null;
  return { pos: n.slice(0, 3), look: n.slice(3, 6) };
}

export function parsePanelParam(val) {
  if (val === '0' || val === 'false') return false;
  if (val === '1' || val === 'true') return true;
  return null;
}

export function buildShareUrl({ base, mode, tour, view, cam, speed = 1, hour, weather = 'clear', hide = false, times, defaultHour }) {
  const q = new URLSearchParams();
  if (mode === 'tour') {
    q.set('tour', tour);
    if (speed !== 1) q.set('speed', String(speed));
  } else if (mode === 'view') {
    q.set('view', view);
  } else if (cam) {
    const vals = [...cam.pos, ...cam.look].map((n) => +n.toFixed(1));
    q.set('cam', vals.join(','));
  }
  const timePreset = times.find((t) => Math.abs(t.hour - hour) < 0.05);
  if (timePreset) {
    if (Math.abs(timePreset.hour - defaultHour) >= 0.05) q.set('time', timePreset.id);
  } else if (Number.isFinite(hour)) {
    q.set('time', String(+clampHour(hour).toFixed(2)));
  }
  if (weather && weather !== 'clear') q.set('weather', weather);
  if (hide) q.set('panel', '0');
  const cleanBase = String(base).split(/[?#]/)[0];
  const qs = q.toString();
  return qs ? `${cleanBase}?${qs}` : cleanBase;
}
