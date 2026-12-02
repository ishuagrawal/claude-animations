export const W = 1920, H = 1080, FPS = 60;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, t) => clamp((t - a) / (b - a));
export const E = {
  lin: t => t,
  out2: t => 1 - (1 - t) * (1 - t),
  out3: t => 1 - Math.pow(1 - t, 3),
  out5: t => 1 - Math.pow(1 - t, 5),
  in2: t => t * t,
  in3: t => t * t * t,
  io2: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  io3: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t, s = 1.6) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  spring: (t, z = 0.42, w = 16) => (t <= 0 ? 0 : 1 - Math.exp(-z * w * t) * Math.cos(w * Math.sqrt(1 - z * z) * t)),
};
export const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export function rr(x, X, Y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); x.beginPath(); x.roundRect(X, Y, Math.max(0, w), Math.max(0, h), r); }
export const F = {
  sans: (s, w = 400) => `${w} ${s}px system-ui, -apple-system, "Helvetica Neue", sans-serif`,
  mono: (s, w = 400) => `${w} ${s}px "SF Mono", ui-monospace, Menlo, monospace`,
};
export const C = {
  desk0: '#121211', desk1: '#1c1b19',
  win: '#262624', side: '#1f1e1d', line: '#383733', line2: '#2f2e2b',
  text: '#f2f0e8', text2: '#a9a69c', text3: '#74716a',
  bubble: '#353533', composer: '#30302e', composerLine: '#46453f',
  card: '#1a1a19', cardLine: '#2d2d2a', track: '#2b2b29',
  sys: '#d4693f', summary: '#47b181', cached: '#5f5f5c', neu: '#5b8def', amber: '#e7a04f',
  claude: '#d97757', clawd: '#d97757', send: '#c6613f', green: '#47b181', red: '#e0625a',
  read: '#8d8c87',
};
export function text(x, s, X, Y, font, color, align = 'left', base = 'alphabetic') {
  x.font = font; x.fillStyle = color; x.textAlign = align; x.textBaseline = base; x.fillText(s, X, Y);
}
export function fmtK(n) { return n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : (n / 1000).toFixed(1) + 'k'; }
