// Small flat icons, one per scenario, drawn centred at (cx, cy) inside an s×s box.
import { rr } from './core.js';
import { clawd } from './clawd.js';

const stroke = (x, c, w) => { x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; };

// auto-compact setting: a context bar with the compaction mark at `frac` of the window
export function iconGauge(x, cx, cy, s, c, frac) {
  const w = s * 1.25, h = s * 0.34, X = cx - w / 2, Y = cy - h / 2;
  rr(x, X, Y, w, h, h / 2); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fill();
  rr(x, X, Y, Math.max(h, w * frac), h, h / 2); x.fillStyle = c; x.fill();
  stroke(x, '#f2f0e8', s * 0.06); x.beginPath(); x.moveTo(X + w * frac, Y - h * 0.55); x.lineTo(X + w * frac, Y + h * 1.55); x.stroke();
}
// small tool steps: a terminal prompt
export function iconSteps(x, cx, cy, s, c) {
  const w = s, h = s * 0.8; rr(x, cx - w / 2, cy - h / 2, w, h, s * 0.14); stroke(x, c, s * 0.08); x.stroke();
  x.beginPath(); x.moveTo(cx - w * 0.28, cy - h * 0.14); x.lineTo(cx - w * 0.1, cy + h * 0.02); x.lineTo(cx - w * 0.28, cy + h * 0.18); x.stroke();
  x.beginPath(); x.moveTo(cx - w * 0.02, cy + h * 0.2); x.lineTo(cx + w * 0.26, cy + h * 0.2); x.stroke();
}
// big tool outputs: a screenshot
export function iconBig(x, cx, cy, s, c) {
  const w = s, h = s * 0.8; rr(x, cx - w / 2, cy - h / 2, w, h, s * 0.12); stroke(x, c, s * 0.08); x.stroke();
  x.beginPath(); x.moveTo(cx - w * 0.38, cy + h * 0.3); x.lineTo(cx - w * 0.1, cy - h * 0.02); x.lineTo(cx + w * 0.08, cy + h * 0.16); x.lineTo(cx + w * 0.2, cy + h * 0.04); x.lineTo(cx + w * 0.38, cy + h * 0.3); x.stroke();
  x.beginPath(); x.arc(cx + w * 0.2, cy - h * 0.2, s * 0.08, 0, Math.PI * 2); x.fillStyle = c; x.fill();
}
// long replies: a written page
export function iconReplies(x, cx, cy, s, c) {
  const w = s * 0.74, h = s, X = cx - w / 2, Y = cy - h / 2, f = s * 0.22;
  stroke(x, c, s * 0.08); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w - f, Y); x.lineTo(X + w, Y + f); x.lineTo(X + w, Y + h); x.lineTo(X, Y + h); x.closePath(); x.stroke();
  for (let i = 0; i < 4; i++) { const yy = Y + h * (0.36 + i * 0.16); x.beginPath(); x.moveTo(X + w * 0.2, yy); x.lineTo(X + w * (i === 3 ? 0.55 : 0.8), yy); x.stroke(); }
}
// breaks: a coffee cup
export function iconBreaks(x, cx, cy, s, c) {
  const w = s * 0.62, h = s * 0.5, X = cx - w / 2 - s * 0.08, Y = cy - h * 0.1;
  stroke(x, c, s * 0.08); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w, Y); x.lineTo(X + w * 0.9, Y + h); x.lineTo(X + w * 0.1, Y + h); x.closePath(); x.stroke();
  x.beginPath(); x.arc(X + w + s * 0.06, Y + h * 0.36, s * 0.13, -Math.PI / 2, Math.PI / 2); x.stroke();
  for (let i = 0; i < 2; i++) { const sx = X + w * (0.34 + i * 0.32); x.beginPath(); x.moveTo(sx, Y - s * 0.08); x.quadraticCurveTo(sx + s * 0.08, Y - s * 0.2, sx, Y - s * 0.32); x.stroke(); }
}
// subagents and short sessions: three small Clawds
export function iconShort(x, cx, cy, s, c) {
  [-1, 0, 1].forEach(k => clawd(x, cx + k * s * 0.42, cy + s * 0.3 - (k === 0 ? s * 0.1 : 0), s * 0.034, { shadow: false, color: c }));
}
// the measured mix: Clawd itself
export function iconMix(x, cx, cy, s, c) { clawd(x, cx, cy + s * 0.32, s * 0.07, { shadow: false, color: c }); }

// browser, computer use and simulator: a window with a pointer
export function iconBrowser(x, cx, cy, s, c) {
  const w = s, h = s * 0.8; rr(x, cx - w / 2, cy - h / 2, w, h, s * 0.12); stroke(x, c, s * 0.08); x.stroke();
  x.beginPath(); x.moveTo(cx - w / 2, cy - h * 0.2); x.lineTo(cx + w / 2, cy - h * 0.2); x.stroke();
  const px = cx + w * 0.02, py = cy - h * 0.02; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py + s * 0.38); x.lineTo(px + s * 0.1, py + s * 0.29); x.lineTo(px + s * 0.27, py + s * 0.29); x.closePath(); x.fillStyle = c; x.fill();
}
// heavy setup: stacked layers (system prompt, tools, CLAUDE.md) loaded before any work
export function iconSetup(x, cx, cy, s, c) {
  [0, 1, 2].forEach(i => { rr(x, cx - s * 0.48, cy - s * 0.4 + i * s * 0.3, s * 0.96, s * 0.2, s * 0.06); x.fillStyle = c; x.fill(); });
}
export const ICONS = { shell: iconSteps, read: iconBig, browser: iconBrowser, write: iconReplies, breaks: iconBreaks, subagents: iconShort, setup: iconSetup, small: iconMix };
