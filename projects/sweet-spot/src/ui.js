// Claude Code desktop-style chrome: window, sidebar, transcript, composer, context card, usage card, pointer.
import { C, F, rr, text, clamp, lerp, E, fmtK } from './core.js';
import { clawd } from './clawd.js';

export const WIN = { x: 60, y: 36, w: 1800, h: 1008, r: 16 };
export const SIDE = 300;
export const COMP = { x: 680, y: 878, w: 860, h: 132, r: 22 };
export const RING = { x: COMP.x + COMP.w - 96, y: COMP.y + COMP.h - 33, r: 10 };

const SESSIONS = ['Add upload retries', 'Fix flaky CI test', 'Caching guide draft', 'Refactor auth middleware', 'Bump dependencies', 'Profile slow builds'];

function spinnerGlyph(x, cx, cy, r, t, color = C.claude) {
  x.save(); x.translate(cx, cy); x.rotate(t * 2.4);
  x.strokeStyle = color; x.lineCap = 'round'; x.lineWidth = r * 0.34;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, k = 0.55 + 0.45 * Math.sin(t * 7 + i);
    x.beginPath(); x.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2); x.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k); x.stroke();
  }
  x.restore();
}
export { spinnerGlyph };

function toolRow(x, X, Y, w, name, path, extra, extraColor, a) {
  if (a <= 0) return;
  x.save(); x.globalAlpha *= a; x.translate(0, (1 - a) * 10);
  rr(x, X, Y, w, 40, 10); x.fillStyle = '#2b2a28'; x.fill(); x.strokeStyle = C.line2; x.lineWidth = 1; x.stroke();
  // icon
  rr(x, X + 14, Y + 12, 16, 16, 4); x.strokeStyle = C.text3; x.lineWidth = 1.6; x.stroke();
  text(x, name, X + 42, Y + 26, F.sans(17, 600), C.text);
  x.font = F.sans(17, 600); const nw = x.measureText(name).width;
  text(x, path, X + 52 + nw, Y + 26, F.mono(15.5), C.text2);
  if (extra) { x.font = F.mono(15.5); const pw = x.measureText(path).width; text(x, extra, X + 66 + nw + pw, Y + 26, F.mono(15.5), extraColor); }
  x.restore();
}

// s: { t, typed, caret, send (0..1 press), bubble (0..1), items: [a1..a4], spin (0..1 alpha), ring (0..1 pct), slash (0..1), slashText }
export function drawApp(x, s) {
  const { x: X, y: Y, w: Wd, h: Hd } = WIN;
  // window shadow + body
  x.save();
  x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 60; x.shadowOffsetY = 18;
  rr(x, X, Y, Wd, Hd, WIN.r); x.fillStyle = C.win; x.fill();
  x.restore();
  x.save(); rr(x, X, Y, Wd, Hd, WIN.r); x.clip();
  // sidebar
  x.fillStyle = C.side; x.fillRect(X, Y, SIDE, Hd);
  x.fillStyle = C.line2; x.fillRect(X + SIDE, Y, 1, Hd);
  // traffic lights
  ['#ed6a5e', '#f5bf4f', '#61c554'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(X + 26 + i * 22, Y + 24, 6.5, 0, Math.PI * 2); x.fill(); });
  // new session
  rr(x, X + 16, Y + 56, SIDE - 32, 40, 10); x.fillStyle = '#2a2927'; x.fill();
  text(x, '+', X + 34, Y + 83, F.sans(22, 400), C.text2);
  text(x, 'New session', X + 56, Y + 82, F.sans(17, 500), C.text);
  text(x, 'Today', X + 22, Y + 132, F.sans(14, 600), C.text3);
  SESSIONS.forEach((n, i) => {
    const ry = Y + 146 + i * 44;
    if (i === 0) { rr(x, X + 12, ry, SIDE - 24, 38, 9); x.fillStyle = '#2f2e2b'; x.fill(); }
    const pulse = i === 0 ? 0.55 + 0.45 * Math.sin(s.t * 4) : 1;
    x.fillStyle = i === 0 ? C.claude : '#55534d'; x.globalAlpha = i === 0 ? pulse : 1;
    x.beginPath(); x.arc(X + 30, ry + 19, 4, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
    text(x, n, X + 44, ry + 25, F.sans(16, i === 0 ? 500 : 400), i === 0 ? C.text : C.text2);
  });
  // sidebar footer
  x.fillStyle = C.line2; x.fillRect(X + 16, Y + Hd - 62, SIDE - 32, 1);
  x.fillStyle = '#3a3935'; x.beginPath(); x.arc(X + 36, Y + Hd - 31, 13, 0, Math.PI * 2); x.fill();
  clawd(x, X + 36, Y + Hd - 25, 1.55, { shadow: false });
  text(x, 'Claude Code', X + 60, Y + Hd - 25, F.sans(15, 500), C.text2);
  // header
  const MX = X + SIDE;
  text(x, 'Add upload retries', MX + 28, Y + 31, F.sans(17, 600), C.text);
  text(x, 'uploader  ·  main', MX + 200, Y + 31, F.mono(14), C.text3);
  x.fillStyle = C.line2; x.fillRect(MX, Y + 52, Wd - SIDE, 1);
  [0, 1, 2].forEach(i => { rr(x, X + Wd - 130 + i * 38, Y + 13, 26, 24, 6); x.strokeStyle = '#4a4943'; x.lineWidth = 1.5; x.stroke(); });

  // transcript
  const tx = COMP.x, tw = COMP.w;
  if (s.bubble > 0) {
    const msg = s.msg || 'Add retry logic to the uploader';
    x.font = F.sans(18); const mw = x.measureText(msg).width + 40;
    const by = lerp(COMP.y + 20, 104, E.out3(s.bubble)), bx = tx + tw - mw;
    x.save(); x.globalAlpha *= clamp(s.bubble * 3);
    rr(x, bx, by, mw, 52, 16); x.fillStyle = C.bubble; x.fill();
    text(x, msg, bx + 20, by + 33, F.sans(18), C.text);
    x.restore();
  }
  const it = s.items || [];
  if (it[0] > 0) {
    x.save(); x.globalAlpha *= it[0];
    clawd(x, tx + 12, 222, 1.9, { shadow: false, phase: s.t * 2, walk: 0 });
    text(x, "I'll add retries with exponential backoff to the upload client.", tx + 36, 220, F.sans(18), C.text);
    x.restore();
  }
  toolRow(x, tx, 248, tw, 'Read', 'src/upload/client.ts', '', C.text2, it[1] || 0);
  toolRow(x, tx, 298, tw, 'Edit', 'src/upload/client.ts', '+24 −3', C.green, it[2] || 0);
  toolRow(x, tx, 348, tw, 'Bash', 'npm test', '✓ 42 passed', C.green, it[3] || 0);
  if (s.spin > 0) {
    x.save(); x.globalAlpha *= s.spin;
    spinnerGlyph(x, tx + 12, 424, 10, s.t);
    text(x, s.spinText || 'Working…', tx + 32, 430, F.sans(17, 500), C.claude);
    x.restore();
  }

  // composer
  x.save();
  rr(x, COMP.x, COMP.y, COMP.w, COMP.h, COMP.r); x.fillStyle = C.composer; x.fill(); x.strokeStyle = C.composerLine; x.lineWidth = 1.2; x.stroke();
  const typed = s.typed || '';
  if (!typed) text(x, 'Ask Claude to build, fix or explain…', COMP.x + 24, COMP.y + 44, F.sans(19), C.text3);
  else text(x, typed, COMP.x + 24, COMP.y + 44, typed.startsWith('/') ? F.mono(19) : F.sans(19), C.text);
  if (s.caret) { x.font = typed.startsWith('/') ? F.mono(19) : F.sans(19); const cw = x.measureText(typed).width; if (Math.floor(s.t * 2.2) % 2 === 0) { x.fillStyle = C.text; x.fillRect(COMP.x + 25 + cw, COMP.y + 26, 2, 24); } }
  // bottom row chips
  const cy = COMP.y + COMP.h - 50;
  rr(x, COMP.x + 16, cy, 34, 34, 9); x.strokeStyle = '#4a4943'; x.lineWidth = 1.3; x.stroke(); text(x, '+', COMP.x + 33, cy + 25, F.sans(22), C.text2, 'center');
  rr(x, COMP.x + 60, cy, 112, 34, 9); x.stroke(); text(x, 'Opus 5.5', COMP.x + 74, cy + 23, F.sans(15, 500), C.text2);
  text(x, '⌄', COMP.x + 152, cy + 19, F.sans(15, 500), C.text3);
  rr(x, COMP.x + 182, cy, 118, 34, 9); x.stroke(); text(x, 'Auto mode', COMP.x + 196, cy + 23, F.sans(15, 500), C.text2);
  // context ring
  const ring = s.ring || 0;
  x.lineWidth = 3.2; x.strokeStyle = '#4a4943'; x.beginPath(); x.arc(RING.x, RING.y, RING.r, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = C.claude; x.beginPath(); x.arc(RING.x, RING.y, RING.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, ring)); x.stroke();
  // send
  const sp = s.send || 0;
  x.save(); x.translate(COMP.x + COMP.w - 36, cy + 17); x.scale(1 - sp * 0.12, 1 - sp * 0.12);
  rr(x, -17, -17, 34, 34, 9); x.fillStyle = typed ? C.send : '#4a4542'; x.fill();
  x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 8); x.lineTo(0, -8); x.moveTo(-6, -2); x.lineTo(0, -8); x.lineTo(6, -2); x.stroke();
  x.restore();
  x.restore();
  x.restore();
}

// Context window card in the style of Claude Code's context popover.
// o: { x, y, w, s, tokens, blocks:[{from,to,color,alpha,stroke}], cap, capStyle:'dashed'|'line', label, alpha, hi }
export function contextCard(x, o) {
  const s = o.s ?? 1, X = o.x, Y = o.y, Wd = o.w, Hh = (o.h ?? 230) * s;
  const pad = 46 * s;
  const g = { tx: X + pad, tw: Wd - pad * 2, by: Y + 146 * s, bh: 30 * s, h: Hh };
  const a = o.alpha ?? 1;
  if (a <= 0) return g;
  x.save(); x.globalAlpha *= a;
  if (o.label) text(x, o.label, X + 6 * s, Y - (o.labelSize ? 14 : 22 * s), F.mono(o.labelSize || 25 * s), o.labelColor || '#b9b6ad');
  x.save(); x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 40 * s; x.shadowOffsetY = 10 * s;
  rr(x, X, Y, Wd, Hh, 26 * s); x.fillStyle = C.card; x.fill(); x.restore();
  rr(x, X, Y, Wd, Hh, 26 * s); x.strokeStyle = C.cardLine; x.lineWidth = 1.2; x.stroke();
  const ca = o.contentAlpha ?? 1;
  x.globalAlpha *= ca;
  // clock icon + title
  const ix = X + pad + 14 * s, iy = Y + 58 * s;
  x.strokeStyle = '#d8d6cf'; x.lineWidth = 2.6 * s; x.beginPath(); x.arc(ix, iy, 13 * s, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(ix, iy - 7 * s); x.lineTo(ix, iy); x.lineTo(ix + 5 * s, iy + 3 * s); x.stroke();
  text(x, 'Context window', ix + 30 * s, Y + 70 * s, F.sans(34 * s, 500), '#ecebe6');
  const pct = Math.round((o.tokens / 1e6) * 100);
  text(x, `${fmtK(o.tokens)} / 1M (${pct}%)`, X + Wd - pad - 44 * s, Y + 70 * s, F.sans(32 * s), '#9e9c95', 'right');
  x.strokeStyle = '#bdbbb3'; x.lineWidth = 2.6 * s; x.beginPath();
  const vx = X + Wd - pad - 12 * s, vy = Y + 58 * s; x.moveTo(vx - 9 * s, vy - 4 * s); x.lineTo(vx, vy + 5 * s); x.lineTo(vx + 9 * s, vy - 4 * s); x.stroke();
  // track
  rr(x, g.tx, g.by, g.tw, g.bh, g.bh / 2); x.fillStyle = C.track; x.fill();
  if (o.glow) { x.save(); x.globalAlpha *= o.glow; rr(x, g.tx - 4 * s, g.by - 4 * s, g.tw + 8 * s, g.bh + 8 * s, g.bh); x.strokeStyle = C.summary; x.lineWidth = 3 * s; x.stroke(); x.restore(); }
  // blocks
  const gap = 3 * s;
  for (const b of o.blocks || []) {
    const bx = g.tx + (b.from / 1e6) * g.tw, bw = Math.max(((b.to - b.from) / 1e6) * g.tw - gap, (b.minW || 0) * s);
    if (bw <= 0.5) continue;
    x.save(); x.globalAlpha *= b.alpha ?? 1;
    const yy = g.by + (b.dy || 0);
    rr(x, bx, yy, bw, g.bh, Math.min(7 * s, bw / 2)); x.fillStyle = b.color; x.fill();
    if (b.stroke) { x.strokeStyle = b.stroke; x.lineWidth = 2.2 * s; x.stroke(); }
    if (b.flash) { x.globalAlpha *= b.flash; x.fillStyle = '#fff'; x.fill(); }
    x.restore();
  }
  // cap marker
  if (o.cap) {
    const mx = g.tx + (o.cap / 1e6) * g.tw;
    x.save(); x.globalAlpha *= o.capAlpha ?? 1;
    if (o.capStyle === 'line') {
      x.strokeStyle = C.summary; x.lineWidth = 2.4 * s; x.beginPath(); x.moveTo(mx, g.by - 12 * s); x.lineTo(mx, g.by + g.bh + 12 * s); x.stroke();
      if (o.capLabel !== false) text(x, 'auto-compact', mx - 2 * s, g.by + g.bh + 42 * s, F.mono(21 * s), C.summary);
    } else {
      x.strokeStyle = '#cfcdc6'; x.lineWidth = 2 * s; x.setLineDash([5 * s, 5 * s]); x.beginPath(); x.moveTo(mx, g.by - 12 * s); x.lineTo(mx, g.by + g.bh + 12 * s); x.stroke(); x.setLineDash([]);
    }
    x.restore();
  }
  x.restore();
  return g;
}

// Usage card ("Current session ... % used"), layout 'row' or 'stack'.
export function usageCard(x, o) {
  const s = o.s ?? 1, X = o.x, Y = o.y, Wd = o.w, Hh = o.h;
  const a = o.alpha ?? 1; if (a <= 0) return;
  x.save(); x.globalAlpha *= a;
  x.save(); x.shadowColor = 'rgba(0,0,0,0.4)'; x.shadowBlur = 36 * s; x.shadowOffsetY = 8 * s;
  rr(x, X, Y, Wd, Hh, 22 * s); x.fillStyle = C.card; x.fill(); x.restore();
  rr(x, X, Y, Wd, Hh, 22 * s); x.strokeStyle = o.limit ? 'rgba(224,98,90,0.7)' : C.cardLine; x.lineWidth = 1.2; x.stroke();
  const pct = clamp(o.pct, 0, 1), lim = o.limit;
  const fillC = lim ? C.red : '#e9e7df';
  let bx, bw, byy, bh, pctX, pctY, pctAlign = 'right';
  if (o.layout === 'stack') {
    text(x, 'Current session', X + 28 * s, Y + 42 * s, F.sans(21 * s, 500), C.text2);
    text(x, lim ? 'Limit reached' : `${Math.round(pct * 100)}% used`, X + 28 * s, Y + 92 * s, F.sans(36 * s, 600), lim ? C.red : C.text);
    bx = X + 28 * s; bw = Wd - 56 * s; byy = Y + Hh - 34 * s; bh = 12 * s;
  } else {
    text(x, 'Current session', X + 40 * s, Y + Hh / 2 - 4 * s, F.sans(27 * s, 500), '#ecebe6');
    text(x, 'Plan usage', X + 40 * s, Y + Hh / 2 + 26 * s, F.sans(19 * s), C.text3);
    bx = X + 330 * s; bw = Wd - 330 * s - 230 * s; byy = Y + Hh / 2 - 7 * s; bh = 14 * s;
    pctX = X + Wd - 40 * s; pctY = Y + Hh / 2 + 11 * s;
    text(x, `${Math.round(pct * 100)}% used`, pctX, pctY, F.sans(28 * s, 500), C.text, 'right');
  }
  rr(x, bx, byy, bw, bh, bh / 2); x.fillStyle = '#33332f'; x.fill();
  if (pct > 0) { rr(x, bx, byy, Math.max(bh, bw * pct), bh, bh / 2); x.fillStyle = fillC; x.fill(); }
  if (o.ghost != null) {
    const gx = bx + bw * o.ghost;
    x.save(); x.globalAlpha *= o.ghostAlpha ?? 1;
    x.strokeStyle = '#8d8b84'; x.lineWidth = 2.5 * s; x.setLineDash([4 * s, 4 * s]);
    x.beginPath(); x.moveTo(gx, byy - 12 * s); x.lineTo(gx, byy + bh + 12 * s); x.stroke(); x.setLineDash([]);
    x.restore();
  }
  x.restore();
  return { bx, bw, by: byy, bh };
}

export function legend(x, cy, a = 1, items) {
  if (a <= 0) return;
  items = items || [[C.sys, 'system prompt + tools'], [C.summary, 'summary'], [C.cached, 'conversation (cached)'], [C.neu, 'new this turn']];
  x.save(); x.globalAlpha *= a; x.font = F.sans(21);
  const ws = items.map(i => x.measureText(i[1]).width + 30 + 44);
  let px = 960 - ws.reduce((p, q) => p + q, 0) / 2 + 22;
  items.forEach((it, i) => {
    rr(x, px, cy - 9, 18, 18, 4); x.fillStyle = it[0]; x.fill();
    text(x, it[1], px + 28, cy + 7, F.sans(21), C.text2);
    px += ws[i];
  });
  x.restore();
}

export function pointer(x, px, py, press = 0, a = 1) {
  if (a <= 0) return;
  x.save(); x.globalAlpha *= a; x.translate(px, py); const k = 1.35 * (1 - press * 0.12); x.scale(k, k);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 22); x.lineTo(5.5, 17); x.lineTo(9.5, 26); x.lineTo(13, 24.5); x.lineTo(9, 16); x.lineTo(16, 16); x.closePath();
  x.fillStyle = '#111'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.6; x.lineJoin = 'round'; x.stroke();
  x.restore();
}
