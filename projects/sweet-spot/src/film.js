// The Sweet Spot — one continuous scene inside a Claude Code-style window.
// Every bar, bead, price and curve is driven by src/model.js; captions stream in like Claude's replies.
import { W, H, C, F, E, clamp, lerp, inv, hash, rr, text, fmtK } from './core.js';
import { clawd, blinkAt } from './clawd.js';
import { drawApp, contextCard, RING, COMP, spinnerGlyph } from './ui.js';
import { simulate, WORKFLOWS, curve } from './model.js';
import { slideTrack } from './physics.js';

const S = WORKFLOWS.small, BASE = S.base;
const USD = 4e-6; // Opus 5.5 base input price per token; all model units are multiples of it
const usd = u => u * USD;
const money = (u, d) => { const v = usd(u); return '$' + v.toFixed(d ?? (v < 10 ? 2 : 0)); };
const kt = n => fmtK(n).replace('.0k', 'k');
export const EV = [];
const ev = (t, k, v = 1) => EV.push({ t, k, v });

// ---------------------------------------------------------------- data
const R1 = simulate({ ...S, cap: 5e6, work: S.work1, start: S.start1 });
const R2 = simulate({ ...S, cap: 400000, work: S.work1, start: S.start1 });
const C2 = R2.turns.map((t, i) => (t.compact ? i : -1)).filter(i => i >= 0);
// display steps: first/last single requests, then groups of 3; a compaction starts a group. Bars show one request.
const B = (() => { const n = R1.turns.length, b = [0, 1]; let i = 1; while (i < n - 1) { let e = Math.min(i + 3, n - 1); for (const c of C2) if (c > i && c < e) e = c; b.push(e); i = e; } b.push(n); return [...new Set(b)].sort((a, c) => a - c); })();
const reqCost = r => r.read + r.write + r.outc;
function group(R) {
  const g = [];
  for (let k = 0; k < B.length - 1; k++) {
    const rs = R.turns.slice(B[k], B[k + 1]), r0 = rs[0], last = rs[rs.length - 1];
    const cc = r0.compact ? r0.compact.cost : 0;
    g.push({ ctx0: r0.ctx0, ctx1: last.ctx1, add: r0.add, read: r0.read, write: r0.write, outc: r0.outc, compact: r0.compact, total0: r0.total - reqCost(r0) - cc, total: last.total });
  }
  return g;
}
const A1 = { turns: group(R1), total: R1.total }, A2 = { turns: group(R2), total: R2.total };
const N1 = A1.turns.length;
const comps2 = A2.turns.map((t, i) => (t.compact ? i : -1)).filter(i => i >= 0);
const LW = S.laneWork;
const CURVES = { small: curve(S, LW), big: curve(WORKFLOWS.big, LW), short: curve(WORKFLOWS.short, LW) };
const curveAt = (cv, cap) => {
  const lc = Math.log(cap);
  for (let i = 1; i < cv.length; i++) if (Math.log(cv[i][0]) >= lc) { const a = cv[i - 1], b = cv[i], k = (lc - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0])); return lerp(a[1], b[1], k); }
  return cv[cv.length - 1][1];
};
const LIMIT = curveAt(CURVES.small, 120000);
const LANES = [
  { cap: 967000, label: 'auto-compact at the old default (~967k)', dashed: true },
  { cap: 400000, label: '/autocompact 400k  (new default)' },
  { cap: 200000, label: '/autocompact 200k' },
  { cap: 120000, label: '/autocompact 120k' },
].map(l => { const r = simulate({ ...S, cap: l.cap, work: LW }); const final = curveAt(CURVES.small, l.cap); return { ...l, r, scale: final / r.total, final }; });
const BEST = LANES.reduce((b, l, i) => (l.final < LANES[b].final ? i : b), 0);
const first = A1.turns[0], lastT = A1.turns[N1 - 1];
const RATIO = Math.round(reqCost(lastT) / reqCost(first));
const CPT = A2.turns[comps2[0]].compact;
const REQ400 = 400000 * 0.05 + S.delta * 2 + S.out * 5;
const CMP_REQS = Math.round(CPT.cost / REQ400);
const SAVED = Math.round((1 - A2.total / A1.total) * 100);
const band = cv => { const m = Math.min(...cv.map(p => p[1])); const b = cv.filter(p => p[1] <= m * 1.03); return [b[0][0], b[b.length - 1][0], cv.find(p => p[1] === m)[0]]; };
const BANDS = { small: band(CURVES.small), big: band(CURVES.big), short: band(CURVES.short) };
const kfmt = c => Math.round(c / 10000) * 10 + 'k';

// ---------------------------------------------------------------- timeline
const T = {
  push: 6.4, s1: 9.2, cmp: 16.2, chart: 24.2, mid: 25.9, mont: 30.4, montD: 5.0, last: 35.5,
  a2: 40.8, a2run: 42.4, save: 56.2, lanesIn: 61.4, run: 65.4, runD: 9.2, a4: 85.2, curve: 87.6, arms: 89.6, drop: 90.4,
  b7: 97.8, pA: 100.0, pB: 108.6, pC: 116.6, pAll: 124.6, a6: 130.0, end: 143.0,
};
export const TIMES = T;
export const DURATION = T.end;
const CAPS = [
  { t0: 8.6, t1: 16.0, text: 'Every request, Claude re-reads the whole conversation.' },
  { t0: 16.2, t1: 23.9, text: 'Cached tokens are 95% cheaper…', sub: `…so re-reading ${kt(first.ctx0)} old tokens costs about the same as ${(S.delta / 1000).toFixed(1)}k new ones.`, subT: 18.6 },
  { t0: 24.1, t1: 30.3, text: '…but you pay for that re-read on every request.' },
  { t0: 30.5, t1: 40.6, text: 'The longer the session, the more each request costs.', sub: `At ${kt(lastT.ctx0)}, one request costs ${RATIO}× more, and most of it is re-reading.`, subT: 37.4 },
  { t0: 41.0, t1: 47.0, text: 'Auto-compact swaps the old conversation for a short summary.' },
  { t0: 47.2, t1: 53.4, text: `One compaction costs about as much as ${CMP_REQS} requests, plus ~100 s of waiting.` },
  { t0: 53.6, t1: 61.0, text: `But every request after it is cheaper: this stretch costs ${SAVED}% less.` },
  { t0: 61.2, t1: 65.0, text: 'So should you compact as early as possible?' },
  { t0: 65.2, t1: 75.0, text: 'Same work, four settings.' },
  { t0: 75.2, t1: 80.0, text: 'Compact too late: every request re-reads a huge context.' },
  { t0: 80.2, t1: 85.0, text: 'Compact too early: constant compactions eat the savings.' },
  { t0: 85.3, t1: 91.0, text: 'Plot the total cost of every setting and you get a U.' },
  { t0: 91.2, t1: 97.6, text: 'The bottom of the U is the sweet spot.' },
  { t0: 97.9, t1: 102.4, text: 'Where the sweet spot sits depends on the kind of work.' },
  { t0: 102.6, t1: 108.4, text: `Long sessions with many small requests: compact around ${kfmt(BANDS.small[0])}–${kfmt(BANDS.small[1])}.` },
  { t0: 108.6, t1: 116.4, text: 'Big tool outputs (screenshots, logs) mean fewer requests,', sub: `so re-reading matters less: compact later, around ${kfmt(BANDS.big[0])}–${kfmt(BANDS.big[1])}.`, subT: 111.4 },
  { t0: 116.6, t1: 124.4, text: 'Short tasks in fresh sessions or subagents rarely fill up,', sub: 'so the setting barely matters.', subT: 119.4 },
  { t0: 124.6, t1: 129.6, text: 'And fresh sessions are the cheapest of all.' },
];
CAPS.forEach(c => ev(c.t0, 'msg'));

const rowAt = (rows, t) => { if (!rows.length || t < rows[0].s) return null; let lo = 0, hi = rows.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; rows[m].s <= t ? (lo = m) : (hi = m - 1); } return rows[lo]; };

// ---------------------------------------------------------------- layout (acts 1-2)
const CARD = { x: 140, y: 96, w: 1640 };
const TRACK = { tx: CARD.x + 46, tw: CARD.w - 92, by: CARD.y + 146, bh: 30 };
const tokX = tk => TRACK.tx + (tk / 1e6) * TRACK.tw;
const CH = { x: 140, y: 362, w: 1080, h: 488 };
const PX0 = CH.x + 96, PX1 = CH.x + CH.w - 34, PTOP = CH.y + 96, PBASE = CH.y + CH.h - 40;
const YMAXT = 0.3 / USD;
const PPU = (PBASE - PTOP) / YMAXT;
const SLOT = (PX1 - PX0) / N1;
const slotX = i => PX0 + SLOT * (i + 0.5);
const RC = { x: 1250, y: 362, w: 530, h: 300 };
const SS = { x: 1250, y: 690, w: 530, h: 160 };
const ROWY = k => RC.y + 104 + k * 50;
const BEAD = 1250;

// A1 rows
const runDur = ctx => clamp(((ctx / 1e6) * TRACK.tw) / 520, 1.2, 2.6);
const A1R = [];
A1R.push({ s: T.s1, i: 0, kind: 'slow' });
for (let k = 1; k <= 4; k++) A1R.push({ s: T.mid + (k - 1) * 1.0, i: k, kind: 'mid' });
{ const n = N1 - 6, f = u => Math.log(1 + u * (Math.E ** 2.5 - 1)) / 2.5; for (let m = 0; m < n; m++) A1R.push({ s: T.mont + T.montD * f(m / n), i: 5 + m, kind: 'fast' }); }
A1R.push({ s: T.last, i: N1 - 1, kind: 'slow' });
A1R.forEach((r, j) => (r.d = (A1R[j + 1]?.s ?? T.a2 - 0.6) - r.s));

function slowPlan(r) {
  const tr = A1.turns[r.i], t0 = r.s, hop = r.i === 0 ? 0 : 0.7;
  const x0 = tokX(BASE * 0.4), x1 = tokX(tr.ctx1) + 2, run = runDur(tr.ctx1), r0 = t0 + hop + 0.55, r1 = r0 + run;
  const xAt = tt => lerp(x0, x1, E.io2(inv(r0, r1, tt)));
  const tOfX = X => { let a = r0, b = r1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; xAt(m) < X ? (a = m) : (b = m); } return (a + b) / 2; };
  const beads = [];
  const nG = Math.max(1, Math.round(tr.read / BEAD));
  for (let j = 0; j < nG; j++) { const X = tokX(((j + 0.5) / nG) * tr.ctx0); beads.push({ x: X, y: TRACK.by + TRACK.bh, te: tOfX(X), c: '#a6a49d', v: tr.read / nG, row: 0 }); }
  const nB = Math.max(1, Math.round(tr.write / BEAD)), bx = tokX((tr.ctx0 + tr.ctx1) / 2) + 4, tb = tOfX(bx - 6);
  for (let j = 0; j < nB; j++) beads.push({ x: bx, y: TRACK.by + TRACK.bh, te: tb + j * 0.07, c: C.neu, v: tr.write / nB, row: 1 });
  const nA = Math.max(1, Math.round(tr.outc / BEAD));
  for (let j = 0; j < nA; j++) beads.push({ x: x1 - 8, y: TRACK.by - 40, te: r1 + 0.2 + j * 0.09, c: C.amber, v: tr.outc / nA, row: 2 });
  beads.forEach((b, j) => { b.tl = b.te + 0.75; b.k = j + 1; });
  const done = Math.max(...beads.map(b => b.tl));
  return { tr, hop, x0, x1, r0, r1, xAt, beads, land: t0 + hop + 0.45, print: done + 0.35 };
}
const P1 = slowPlan(A1R[0]), PL = slowPlan(A1R[A1R.length - 1]);
P1.print = T.chart + 0.9; // the first bar prints once the chart is on screen
for (const P of [P1, PL]) { P.beads.forEach(b => ev(b.te, b.row === 1 ? 'bead2' : b.row === 2 ? 'bead3' : 'bead')); ev(P.land, 'stamp'); ev(P.print, 'pop'); }
ev(T.last, 'hop');
A1R.forEach(r => { if (r.kind === 'mid') { ev(r.s, 'stamp', 0.5); ev(r.s + 0.45, 'pop'); } if (r.kind === 'fast') ev(r.s, 'tick', clamp(r.d / 0.2)); });

// A2 rows (time budget per segment; compaction events are rows of their own)
const A2R = [];
{
  const segs = [[0, comps2[0], 3.0], [comps2[0], comps2[1], 2.4], [comps2[1], A2.turns.length, 1.6]];
  const cds = [5.2, 1.4];
  let t = T.a2run;
  segs.forEach(([a, b, D], si) => {
    if (si > 0) { A2R.push({ s: t, d: cds[si - 1], i: a, kind: 'compact' }); t += cds[si - 1]; }
    const ws = []; for (let g = a; g < b; g++) { const toC = si < 2 ? b - g : 99; ws.push(toC <= 3 ? 1 + (4 - toC) * 1.2 : 1); }
    const sw = ws.reduce((p, q) => p + q, 0);
    for (let g = a; g < b; g++) { const d = (D * ws[g - a]) / sw; A2R.push({ s: t, d, i: g, kind: 'fast' }); t += d; }
  });
}
function compactPlan(r) {
  const tr = A2.turns[r.i], cp = tr.compact, k = r.d / 5.2, t0 = r.s;
  const big = 5000, beads = [];
  let tt = t0 + 1.9 * k, j = 0;
  const cx = tokX(BASE + S.summary / 2);
  for (const [v, c, row] of [[cp.read, '#a6a49d', 0], [cp.out, C.amber, 1], [cp.write, C.neu, 2]]) {
    const n = Math.max(1, Math.round(v / big));
    for (let q = 0; q < n; q++) { j++; beads.push({ x: cx + (hash(j * 7 + r.i) - 0.5) * 30, y: TRACK.by + TRACK.bh, te: tt, c, v: v / n, row, big: true, tl: tt + 0.7, k: j }); tt += 0.026 * k; }
  }
  return { tr, cp, k, t0, d: r.d, beads, from: cp.from, print: t0 + 3.6 * k };
}
const CPS = {};
A2R.forEach(r => {
  if (r.kind === 'compact') { const p = compactPlan(r); CPS[r.i] = p; ev(r.s, 'pill'); ev(r.s + 0.4 * p.k, 'hop'); ev(r.s + 1.0 * p.k, 'squash'); ev(r.s + 1.9 * p.k, 'burst'); ev(r.s + 3.0 * p.k, 'stamp'); ev(p.print, 'pop'); }
  else ev(r.s, 'tick', clamp(r.d / 0.2) * 0.8);
});

// ---------------------------------------------------------------- shared helpers
const greyB = (() => { const b = []; for (let p = BASE, i = 0; p < 1.2e6; i++) { p += 26000 + hash(i + 3) * 46000; b.push(p); } return b; })();
function grey(from, to) {
  const out = []; let a = from;
  for (const b of greyB) { if (b <= a) continue; if (b >= to) break; out.push({ from: a, to: b, color: C.cached }); a = b; }
  if (to > a) out.push({ from: a, to, color: C.cached });
  return out;
}
function bezier(b, t, ex, ey) {
  const k = inv(b.te, b.tl, t); if (k <= 0 || k >= 1) return null;
  const u = E.io2(k), sx = b.x, sy = b.y;
  const cx = lerp(sx, ex, 0.35), cy = Math.min(sy, ey) - 120 - 50 * hash(b.k || 1);
  return { x: (1 - u) ** 2 * sx + 2 * (1 - u) * u * cx + u * u * ex, y: (1 - u) ** 2 * sy + 2 * (1 - u) * u * cy + u * u * ey, k };
}
function bead(x, p, c, sz) { if (!p) return; x.save(); x.globalAlpha *= clamp((1 - p.k) * 8) * clamp(p.k * 10); rr(x, p.x - sz / 2, p.y - sz / 2, sz, sz, 2.5); x.fillStyle = c; x.fill(); x.restore(); }
function card(x, X, Y, w, h, a = 1, stroke = C.cardLine, r = 24) {
  if (a <= 0) return;
  x.save(); x.globalAlpha *= a;
  x.save(); x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 40; x.shadowOffsetY = 10; rr(x, X, Y, w, h, r); x.fillStyle = C.card; x.fill(); x.restore();
  rr(x, X, Y, w, h, r); x.strokeStyle = stroke; x.lineWidth = stroke === C.cardLine ? 1.2 : 2.5; x.stroke();
  x.restore();
}
function receipt(x, o) {
  const a = o.alpha ?? 1; if (a <= 0) return;
  card(x, RC.x, RC.y, RC.w, RC.h, a);
  x.save(); x.globalAlpha *= a;
  text(x, o.title, RC.x + 34, RC.y + 54, F.sans(26, 600), '#ecebe6');
  if (o.tag) text(x, o.tag, RC.x + RC.w - 34, RC.y + 54, F.mono(20), C.claude, 'right');
  o.rows.forEach((r, k) => {
    const y = ROWY(k);
    if (r.hl > 0) { x.save(); x.globalAlpha *= r.hl; rr(x, RC.x + 16, y - 30, RC.w - 32, 44, 10); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fill(); x.restore(); }
    rr(x, RC.x + 34, y - 15, 16, 16, 4); x.fillStyle = r.c; x.fill();
    text(x, r.label, RC.x + 62, y, F.sans(21), C.text2);
    text(x, money(r.u, 3), RC.x + RC.w - 34, y, F.mono(22, 500), C.text, 'right');
  });
  x.fillStyle = '#34342f'; x.fillRect(RC.x + 34, RC.y + RC.h - 66, RC.w - 68, 1.5);
  text(x, o.totalLabel || 'This request', RC.x + 34, RC.y + RC.h - 26, F.sans(23, 600), '#ecebe6');
  text(x, money(o.total, 2), RC.x + RC.w - 34, RC.y + RC.h - 26, F.mono(28, 600), o.totalColor || C.text, 'right');
  x.restore();
}
function sessionCard(x, o) {
  const a = o.alpha ?? 1; if (a <= 0) return;
  card(x, SS.x, SS.y, SS.w, SS.h, a);
  x.save(); x.globalAlpha *= a;
  text(x, 'This session so far', SS.x + 34, SS.y + 48, F.sans(22, 500), C.text2);
  text(x, money(o.u, 2), SS.x + SS.w - 34, SS.y + 50, F.mono(30, 600), C.text, 'right');
  const bx = SS.x + 34, bw = SS.w - 68, by = SS.y + 86, bh = 14, max = A1.total * 1.08;
  rr(x, bx, by, bw, bh, 7); x.fillStyle = '#33332f'; x.fill();
  rr(x, bx, by, Math.max(bh, (bw * o.u) / max), bh, 7); x.fillStyle = '#e9e7df'; x.fill();
  if (o.ghost != null) { const gx = bx + (bw * o.ghost) / max; x.globalAlpha *= o.ghostA ?? 1; x.strokeStyle = '#9a988f'; x.lineWidth = 2.2; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(gx, by - 10); x.lineTo(gx, by + bh + 10); x.stroke(); x.setLineDash([]); text(x, `${money(o.ghost, 2)} without compaction`, gx, by + bh + 36, F.sans(17), C.text3, 'right'); }
  x.restore();
}

// ---------------------------------------------------------------- background app
let BLUR = null;
const appState = t => {
  const msg = 'Add retry logic to the uploader';
  const n = Math.floor(clamp((t - 1.2) / (msg.length * 0.055)) * msg.length);
  const s = { t, typed: t < 3.2 ? msg.slice(0, n) : '', caret: t < 3.2, send: Math.sin(Math.PI * inv(3.05, 3.3, t)), bubble: inv(3.2, 3.8, t), msg };
  s.items = [E.out3(inv(4.2, 4.5, t)), E.out3(inv(4.7, 5.0, t)), E.out3(inv(5.2, 5.5, t)), E.out3(inv(5.7, 6.0, t))];
  s.spin = inv(3.8, 4.1, t); s.spinText = 'Working…'; s.ring = 0.02 + 0.1 * E.out3(inv(4.2, 6.3, t));
  return s;
};
[...'Add retry logic to the uploader'].forEach((_, i) => ev(1.2 + i * 0.055 + hash(i) * 0.02, 'key'));
ev(3.1, 'send'); [4.2, 4.7, 5.2, 5.7].forEach(t => ev(t, 'pop'));
function endAppState(t) {
  const cmd = '/autocompact', n = Math.floor(clamp((t - T.a6 - 3.0) / (cmd.length * 0.075)) * cmd.length);
  return { typed: t > T.a6 + 3.0 ? cmd.slice(0, n) : '', caret: t > T.a6 + 2.5, bubble: 1, items: [1, 1, 1, 1], spin: 0, ring: 0.12 };
}
function background(x, t) {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.desk1); g.addColorStop(1, C.desk0); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const z = E.io3(inv(T.push, T.push + 1.8, t)) * (1 - E.io3(inv(T.a6, T.a6 + 2.2, t)));
  const ft = t < T.push + 0.5 ? t : t > T.a6 + 2.2 ? t : T.push + 0.5;
  x.save(); const sc = 1 + 0.18 * z; x.translate(RING.x, RING.y); x.scale(sc, sc); x.translate(-RING.x, -RING.y);
  if (z < 1) { const st = appState(ft); if (t > T.a6) Object.assign(st, endAppState(t)); x.save(); x.globalAlpha = 1 - z; drawApp(x, st); x.restore(); }
  if (z > 0) {
    if (!BLUR) { const c0 = new OffscreenCanvas(W, H), g0 = c0.getContext('2d'); g0.fillStyle = C.desk0; g0.fillRect(0, 0, W, H); drawApp(g0, appState(T.push + 0.5)); BLUR = new OffscreenCanvas(W, H); const gb = BLUR.getContext('2d'); gb.filter = 'blur(16px)'; gb.drawImage(c0, 0, 0); }
    x.save(); x.globalAlpha = z; x.drawImage(BLUR, 0, 0); x.restore();
  }
  x.restore();
  if (z > 0) { x.fillStyle = `rgba(10,10,9,${0.55 * z})`; x.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------- acts 1-2
const segs = tr => [[tr.read, '#8b8a84'], [tr.write, C.neu], [tr.outc, C.amber]];
function stackBar(x, i, sg, a = 1, ghost = false) {
  const X = slotX(i) - SLOT * 0.38, w = SLOT * 0.76; let y = PBASE, clipped = false, tot = 0;
  x.save(); x.globalAlpha *= a;
  for (const [v, c] of sg) {
    if (v <= 0) continue; tot += v;
    const top = Math.max(PTOP - 30, y - v * PPU), h = y - top;
    x.fillStyle = ghost ? 'rgba(150,148,140,0.12)' : c; x.fillRect(X, top, w, h);
    y = top; if (y <= PTOP - 29.5) { clipped = true; break; }
  }
  if (clipped && !ghost) { x.fillStyle = C.card; x.fillRect(X - 1, y + 8, w + 2, 3); text(x, money(tot, 2), X + w / 2, y - 10, F.mono(17, 600), C.amber, 'center'); }
  if (ghost) { x.strokeStyle = 'rgba(170,168,160,0.5)'; x.lineWidth = 1; x.strokeRect(X + 0.5, y + 0.5, w - 1, PBASE - y - 1); }
  x.restore();
}
const barTop = tr => PBASE - Math.min(reqCost(tr) * PPU, PBASE - PTOP + 30);
const reqRows = tr => [{ c: '#8b8a84', label: `Re-read ${kt(tr.ctx0)} tokens (cached)`, u: tr.read }, { c: C.neu, label: `New ${(tr.add / 1000).toFixed(1)}k tokens`, u: tr.write }, { c: C.amber, label: `Reply ${(S.out / 1000).toFixed(1)}k tokens`, u: tr.outc }];

function drawCompare(x, t) {
  const a = E.out3(inv(T.cmp + 0.3, T.cmp + 1.0, t)) * (1 - E.io2(inv(T.chart - 0.2, T.chart + 0.4, t)));
  if (a <= 0) return;
  card(x, CH.x, CH.y, CH.w, CH.h, a);
  x.save(); x.globalAlpha *= a;
  const L = CH.w - 340, sc = L / first.ctx0, X0 = CH.x + 60;
  const g1 = E.io3(inv(T.cmp + 0.9, T.cmp + 2.2, t)), g2 = E.io3(inv(T.cmp + 2.6, T.cmp + 3.4, t)), eq = E.out3(inv(T.cmp + 3.8, T.cmp + 4.4, t));
  text(x, `${kt(first.ctx0)} tokens re-read from cache`, X0, CH.y + 96, F.sans(24, 500), C.text2);
  rr(x, X0, CH.y + 116, Math.max(8, L * g1), 48, 8); x.fillStyle = C.cached; x.fill();
  text(x, money(first.read * g1, 3), X0 + L * g1 + 22, CH.y + 152, F.mono(32, 600), C.text);
  if (g2 > 0) {
    x.globalAlpha = a * clamp(g2 * 3);
    text(x, `${(S.delta / 1000).toFixed(1)}k new tokens`, X0, CH.y + 232, F.sans(24, 500), C.text2);
    rr(x, X0, CH.y + 252, Math.max(5, S.delta * sc * g2), 48, 4); x.fillStyle = C.neu; x.fill();
    text(x, money(first.write * g2, 3), X0 + S.delta * sc + 22, CH.y + 288, F.mono(32, 600), C.text);
  }
  if (eq > 0) {
    x.globalAlpha = a * eq;
    rr(x, X0, CH.y + 360, 620, 54, 27); x.fillStyle = 'rgba(71,177,129,0.14)'; x.fill(); x.strokeStyle = 'rgba(71,177,129,0.6)'; x.lineWidth = 1.4; x.stroke();
    text(x, 'about the same price: a cached token costs 1/40 of a new one', X0 + 310, CH.y + 395, F.sans(21, 500), C.summary, 'center');
  }
  x.restore();
}

function drawA12(x, t) {
  const leave = E.io3(inv(T.lanesIn, T.lanesIn + 1.0, t));
  const inA2 = t >= T.a2;
  let tokens = S.start1, blocks = [], kx = tokX(BASE * 0.4), pose = {}, cap = 967000, capStyle = 'dashed', capA = 1, glow = 0, sweep = null;
  let label = 'auto-compact at the old default (~967k)';
  let rec = null, sess = 0, ghostSess = null, beads = [], chip = null, pill = null, readTo = -1;
  let barsDone = -1, curBar = null, bars2 = -1, curBar2 = null;
  if (!inA2) {
    const r = rowAt(A1R, t);
    if (!r) { blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tokens)]; rec = { title: 'This request', rows: reqRows(first).map(q => ({ ...q, u: 0 })), total: 0 }; }
    else {
      const tr = A1.turns[r.i];
      if (r.kind === 'slow') {
        const P = r.i === 0 ? P1 : PL, q = inv(r.s + P.hop, P.land, t);
        blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tr.ctx0)];
        if (q > 0) blocks.push({ from: tr.ctx0, to: tr.ctx1, color: C.neu, dy: -(1 - E.out3(q)) * 80, alpha: clamp(q * 3), minW: 9 });
        tokens = q >= 1 ? tr.ctx1 : tr.ctx0;
        if (t < r.s + P.hop) { const k = inv(r.s, r.s + P.hop, t); kx = lerp(tokX(tr.ctx0) - 14, P.x0, E.io2(k)); pose = { jump: Math.sin(Math.PI * k) * 140, armsUp: 1 }; }
        else if (t < P.r0) { kx = P.x0; pose = { squash: 0.22 * Math.sin(Math.PI * inv(r.s + P.hop, r.s + P.hop + 0.2, t)) }; }
        else if (t < P.r1) { kx = P.xAt(t); pose = { walk: 1, phase: (t - P.r0) * 5 }; readTo = ((kx - TRACK.tx) / TRACK.tw) * 1e6; }
        else { kx = P.x1; pose = { armsUp: Math.sin(Math.PI * inv(P.r1, P.r1 + 0.6, t)) }; }
        const landed = [0, 0, 0]; P.beads.forEach(b => { if (t >= b.tl) landed[b.row] += b.v; });
        beads = P.beads;
        rec = { title: 'This request', rows: reqRows(tr).map((q, k) => ({ ...q, u: landed[k] })), total: landed[0] + landed[1] + landed[2] };
        if (t > P.print && t < P.print + 0.6) chip = { to: [slotX(r.i), barTop(tr)], k: E.io2(inv(P.print, P.print + 0.6, t)), u: reqCost(tr) };
        barsDone = r.i - 1; curBar = t >= P.print + 0.6 ? r.i : null;
        sess = tr.total0 + (rec.total / reqCost(tr)) * (tr.total - tr.total0);
        if (r.i === 0) { rec.rows[0].hl = Math.sin(Math.PI * inv(T.cmp + 0.9, T.cmp + 2.6, t)); rec.rows[1].hl = Math.sin(Math.PI * inv(T.cmp + 2.6, T.cmp + 4.4, t)); }
      } else {
        blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tr.ctx0), { from: tr.ctx0, to: tr.ctx1, color: C.neu, minW: 9 }];
        tokens = tr.ctx1;
        kx = lerp(tokX(tr.ctx0) - 14, tokX(tr.ctx1) - 14, E.out3(clamp((t - r.s) / Math.max(0.05, r.d * 0.6)))); pose = { walk: 1, phase: t * 7 };
        rec = { title: 'This request', rows: reqRows(tr), total: reqCost(tr) };
        if (r.kind === 'mid') {
          readTo = tr.ctx0 * clamp((t - r.s) / 0.4);
          const k = inv(r.s + 0.45, r.s + 0.85, t);
          if (k > 0 && k < 1) chip = { to: [slotX(r.i), barTop(tr)], k: E.io2(k), u: reqCost(tr) };
          barsDone = r.i - 1; curBar = k >= 1 ? r.i : null;
        } else { barsDone = r.i; sweep = { k: inv(r.s, r.s + r.d, t), a: clamp(r.d / 0.25) }; }
        sess = tr.total;
      }
    }
  } else {
    label = '/autocompact 400k'; ghostSess = A1.total;
    const rw = E.io3(inv(T.a2, T.a2 + 1.3, t));
    if (t < T.a2run) {
      tokens = lerp(lastT.ctx1, S.start1, rw); blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tokens)];
      kx = tokX(tokens) - 16; pose = { walk: 1, phase: -t * 9 };
      sess = lerp(A1.total, 0, rw); cap = rw >= 1 ? 400000 : null; capStyle = 'line'; capA = E.out3(inv(T.a2 + 1.0, T.a2 + 1.5, t));
      rec = { title: 'This request', rows: reqRows(A2.turns[0]).map(q => ({ ...q, u: 0 })), total: 0 };
    } else {
      cap = 400000; capStyle = 'line';
      const r = rowAt(A2R, t), tr = A2.turns[r.i], sumB = { from: BASE, to: BASE + S.summary, color: C.summary };
      if (r.kind === 'compact') {
        const P = CPS[r.i], k = P.k, u = t - r.s, from = P.from, had = r.i > comps2[0], sumTo = BASE + S.summary;
        const sq = E.io3(inv(1.0 * k, 2.0 * k, u)), map = v => (v <= BASE ? v : lerp(v, BASE + ((v - BASE) / (from - BASE)) * S.summary, sq));
        blocks = [{ from: 0, to: BASE, color: C.sys }];
        if (sq < 1) (had ? [sumB, ...grey(sumTo, from)] : grey(BASE, from)).forEach(b => blocks.push({ from: map(b.from), to: map(b.to), color: b.color, flash: 0.35 * Math.sin(Math.PI * inv(0.2 * k, 1.0 * k, u)) }));
        else blocks.push({ ...sumB, flash: 1 - inv(2.0 * k, 2.4 * k, u) });
        const aq = inv(3.0 * k, 3.5 * k, u);
        if (aq > 0) blocks.push({ from: sumTo, to: sumTo + S.attach, color: C.neu, dy: -(1 - E.out3(aq)) * 80, alpha: clamp(aq * 3) });
        tokens = sq < 1 ? map(from) : sumTo + (aq >= 1 ? S.attach : 0);
        glow = Math.sin(Math.PI * inv(0, 2.2 * k, u)) * 0.9;
        const head0 = tokX(from) - 16, mid = tokX(lerp(BASE, from, 0.5)), sumX = tokX(BASE + S.summary * 0.5);
        if (u < 1.0 * k) { const kk = inv(0.4 * k, 1.0 * k, u); kx = lerp(head0, mid, E.io2(kk)); pose = { jump: Math.sin(Math.PI * kk) * 120, armsUp: 1 }; }
        else if (u < 2.0 * k) { const kk = inv(1.0 * k, 2.0 * k, u); kx = lerp(mid, sumX, E.io3(kk)); pose = { squash: 0.35 * (1 - kk), armsUp: 0.3 }; }
        else if (u < 4.4 * k) { kx = sumX; pose = { armsUp: Math.sin(Math.PI * inv(2.0 * k, 2.6 * k, u)) }; }
        else { const kk = inv(4.4 * k, 5.0 * k, u); kx = lerp(sumX, tokX(sumTo + S.attach) - 16, E.io2(kk)); pose = { walk: 1, phase: u * 6 }; }
        const landed = [0, 0, 0]; P.beads.forEach(b => { if (t >= b.tl) landed[b.row] += b.v; });
        beads = P.beads;
        const secs = Math.round(100 * clamp(u / (P.d * 0.95)));
        rec = { title: 'Compaction', tag: `⏱ ${secs} s`, rows: [{ c: '#8b8a84', label: `Re-read ${kt(from)} tokens (cached)`, u: landed[0] }, { c: C.amber, label: `Write a ${S.summary / 1000}k summary (output)`, u: landed[1] }, { c: C.neu, label: `Cache summary + files (${(S.summary + S.attach) / 1000}k)`, u: landed[2] }], total: landed[0] + landed[1] + landed[2], totalLabel: 'This compaction', totalColor: C.amber };
        sess = tr.total0 + rec.total;
        if (t > P.print && t < P.print + 0.6) chip = { to: [slotX(r.i), PTOP - 30], k: E.io2(inv(P.print, P.print + 0.6, t)), u: P.cp.cost, c: C.amber };
        bars2 = r.i - 1; curBar2 = t >= P.print + 0.6 ? r.i : null;
        pill = { a: clamp(Math.min(u / 0.3, (P.d - u) / 0.3)), secs };
      } else {
        const had = r.i >= comps2[0];
        blocks = [{ from: 0, to: BASE, color: C.sys }, ...(had ? [sumB] : []), ...grey(had ? BASE + S.summary : BASE, tr.ctx0), { from: tr.ctx0, to: tr.ctx1, color: C.neu, minW: 9 }];
        tokens = tr.ctx1;
        kx = lerp(tokX(tr.ctx0) - 14, tokX(tr.ctx1) - 14, E.out3(clamp((t - r.s) / Math.max(0.05, r.d * 0.6)))); pose = { walk: 1, phase: t * 7 };
        rec = { title: 'This request', rows: reqRows(tr), total: reqCost(tr) };
        sess = tr.total; bars2 = r.i; sweep = { k: inv(r.s, r.s + r.d, t), a: clamp(r.d / 0.25) };
      }
    }
  }
  if (readTo > 0) blocks.forEach(b => { if (b.color === C.cached && b.to <= readTo) b.color = '#85847e'; });

  // lane morph (act 3 intro) and push-in from the context ring
  const L = E.io3(inv(T.lanesIn + 0.3, T.lanesIn + 1.6, t));
  const lx = lerp(CARD.x, LANE.x, L), ly = lerp(CARD.y, laneY(1), L), lw = lerp(CARD.w, LANE.w, L), ls = lerp(1, LANE.s, L);
  const ap = E.io3(inv(T.push + 0.1, T.push + 1.6, t));
  const fx = lerp(RING.x - 12, lx, ap), fy = lerp(RING.y - 12, ly, ap), fw = lerp(24, lw, ap), fs = lerp(0.1, ls, ap);
  if (t > T.lanesIn + 1.6) return;
  const reset = E.io3(inv(T.lanesIn + 0.6, T.lanesIn + 1.5, t));
  if (reset > 0) { tokens = lerp(tokens, BASE, reset); blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tokens)]; kx = lerp(kx, tokX(BASE) - 16, reset); pill = null; sweep = null; }

  drawCompare(x, t);
  const ca = E.out3(inv(T.chart, T.chart + 0.8, t)) * (1 - leave);
  if (ca > 0) {
    card(x, CH.x, CH.y + leave * 60, CH.w, CH.h, ca);
    x.save(); x.globalAlpha *= ca; x.translate(0, leave * 60);
    text(x, 'Cost of each request', CH.x + 40, CH.y + 54, F.sans(26, 500), '#ecebe6');
    [0.1, 0.2, 0.3].forEach(v => { const y = PBASE - (v / USD) * PPU; x.fillStyle = '#2a2a27'; x.fillRect(PX0, y, PX1 - PX0, 1); text(x, '$' + v.toFixed(2), PX0 - 14, y + 6, F.mono(17), C.text3, 'right'); });
    x.fillStyle = '#3a3a35'; x.fillRect(PX0, PBASE, PX1 - PX0, 1.5);
    const gA = inA2 ? E.io2(inv(T.a2, T.a2 + 1.0, t)) : 0;
    const nA1 = inA2 ? N1 : Math.max(barsDone + 1, curBar != null ? curBar + 1 : 0);
    for (let i = 0; i < nA1; i++) { if (inA2) stackBar(x, i, segs(A1.turns[i]), gA, true); if (gA < 1) stackBar(x, i, segs(A1.turns[i]), 1 - gA); }
    if (inA2 && t >= T.a2run) {
      for (let i = 0; i <= Math.min(bars2, A2.turns.length - 1); i++) { const tr = A2.turns[i], sg = segs(tr); if (tr.compact) sg.unshift([tr.compact.cost, C.amber]); stackBar(x, i, sg); }
      if (curBar2 != null) stackBar(x, curBar2, [[A2.turns[curBar2].compact.cost, C.amber]]);
      const sv = inv(T.save, T.save + 1.4, t);
      if (sv > 0) {
        x.save(); x.beginPath(); x.rect(PX0, PTOP - 40, (PX1 - PX0) * E.io2(sv), PBASE - PTOP + 40); x.clip();
        for (let i = 0; i < N1; i++) { const g = reqCost(A1.turns[i]), n = reqCost(A2.turns[i]); if (g > n) { x.fillStyle = 'rgba(71,177,129,0.45)'; x.fillRect(slotX(i) - SLOT * 0.38, PBASE - g * PPU, SLOT * 0.76, (g - n) * PPU); } }
        x.restore();
        const ch = E.back(clamp(inv(T.save + 1.0, T.save + 1.5, t)));
        if (ch > 0) { x.save(); x.translate(PX1 - 210, PTOP - 56); x.scale(ch, ch); rr(x, 0, 0, 210, 46, 23); x.fillStyle = 'rgba(71,177,129,0.16)'; x.fill(); x.strokeStyle = C.summary; x.lineWidth = 1.5; x.stroke(); text(x, `${SAVED}% cheaper`, 105, 31, F.sans(22, 600), C.summary, 'center'); x.restore(); }
      }
    }
    x.restore();
  }
  const ra = E.out3(inv(T.s1 - 0.2, T.s1 + 0.5, t)) * (1 - leave);
  if (rec && ra > 0) { x.save(); x.translate(leave * 80, 0); receipt(x, { ...rec, alpha: ra }); x.restore(); }
  const sa = E.out3(inv(T.chart + 0.3, T.chart + 1.1, t)) * (1 - leave);
  if (sa > 0) { x.save(); x.translate(leave * 80, 0); sessionCard(x, { u: sess, ghost: ghostSess, ghostA: inv(T.a2 + 0.6, T.a2 + 1.2, t), alpha: sa }); x.restore(); }

  const lab = L > 0.5 ? '/autocompact 400k  (new default)' : label;
  const cardG = contextCard(x, { x: fx, y: fy, w: fw, s: fs, tokens, blocks, cap, capStyle, capAlpha: capA, label: ap > 0.9 ? lab : '', glow, contentAlpha: inv(T.push + 0.9, T.push + 1.6, t), alpha: clamp(ap * 4) });
  if (sweep && sweep.a > 0.05 && ap >= 1) {
    const k = sweep.k, sx = cardG.tx + (tokens / 1e6) * cardG.tw * k;
    x.save(); x.globalAlpha = 0.45 * sweep.a * Math.sin(Math.PI * k); const gr = x.createLinearGradient(sx - 60, 0, sx + 10, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.8)'); x.fillStyle = gr; x.fillRect(sx - 60, cardG.by, 70, cardG.bh); x.restore();
  }
  if (pill && pill.a > 0) {
    x.save(); x.globalAlpha = pill.a; const px = fx + fw - 430, py = fy - 60;
    rr(x, px, py, 430, 44, 22); x.fillStyle = '#2a2927'; x.fill(); x.strokeStyle = 'rgba(217,119,87,0.6)'; x.lineWidth = 1.2; x.stroke();
    spinnerGlyph(x, px + 28, py + 22, 10, t); text(x, 'Compacting conversation…', px + 50, py + 30, F.sans(21, 500), C.claude); text(x, `${pill.secs}s`, px + 410, py + 30, F.mono(19), C.text2, 'right');
    x.restore();
  }
  if (ap >= 0.98) {
    const kx2 = fx + (kx - CARD.x) * (fw / CARD.w);
    clawd(x, kx2, cardG.by - 1 - (pose.jump || 0) * fs, 4.6 * fs, { ...pose, blink: blinkAt(t, 1), alpha: E.out3(inv(T.push + 1.4, T.push + 1.9, t)) });
  }
  for (const b of beads) bead(x, bezier(b, t, RC.x + RC.w - 150 - hash(b.k * 3) * 30, ROWY(b.row) - 8), b.c, b.big ? 11 : 9);
  if (chip) {
    const from = [RC.x + RC.w - 90, RC.y + RC.h - 34], px = lerp(from[0], chip.to[0], chip.k), py = lerp(from[1], chip.to[1], chip.k) - Math.sin(Math.PI * chip.k) * 80;
    x.save(); rr(x, px - 46, py - 18, 92, 36, 18); x.fillStyle = chip.c || '#e9e7df'; x.fill(); text(x, money(chip.u, 2), px, py + 7, F.mono(18, 600), '#151514', 'center'); x.restore();
  }
}

// ---------------------------------------------------------------- act 3: lanes
const LANE = { x: 110, w: 1290, s: 0.64 };
const LANE_H = 230 * LANE.s;
const laneY = i => 96 + i * 192;
const UP = { x: 1440, w: 370 };
const runW = t => LW * E.io2(inv(T.run, T.run + T.runD, t));
const tOfW = w => { let a = T.run, b = T.run + T.runD; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; runW(m) < w ? (a = m) : (b = m); } return (a + b) / 2; };
LANES.forEach((l, li) => { l.compT = l.r.turns.filter(tr => tr.compact).map(tr => tOfW(tr.done - S.delta)); l.compT.forEach((t, j) => { if (li < 3 || j % 4 === 0) ev(t, 'blip', 0.4 + li * 0.15); }); });
ev(T.run, 'go');
const laneState = (l, w) => { const ts = l.r.turns; let lo = 0, hi = ts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; ts[m].done >= w ? (hi = m) : (lo = m + 1); } const tr = ts[lo]; let n = 0; for (let i = 0; i <= lo; i++) if (ts[i].compact) n++; return { tr, n, cost: w <= 0 ? 0 : tr.total * l.scale }; };
function drawLanes(x, t) {
  if (t < T.lanesIn + 1.5 || t > T.a4 + 1.6) return;
  const out = E.io3(inv(T.a4, T.a4 + 1.2, t)), w = runW(t), started = t >= T.run, fin = t > T.run + T.runD;
  const hl0 = Math.sin(Math.PI * inv(75.2, 80.0, t)), hl3 = Math.sin(Math.PI * inv(80.2, 85.0, t));
  LANES.forEach((l, li) => {
    const ap = li === 1 ? 1 : E.out3(inv(T.lanesIn + 0.9 + li * 0.15, T.lanesIn + 1.9 + li * 0.15, t)), a = ap * (1 - out);
    if (a <= 0) return;
    const dim = 1 - 0.55 * Math.max(li !== 0 ? hl0 : 0, li !== 3 ? hl3 : 0);
    const Y = laneY(li) + (1 - ap) * 40, st = laneState(l, w), tr = st.tr, ctxNow = started ? tr.ctx1 : BASE;
    const blocks = [{ from: 0, to: BASE, color: C.sys }]; let p = BASE;
    if (started && st.n > 0) { blocks.push({ from: BASE, to: BASE + S.summary, color: C.summary }); p = BASE + S.summary; }
    if (started) { blocks.push(...grey(p, ctxNow - tr.add)); blocks.push({ from: ctxNow - tr.add, to: ctxNow, color: C.neu, minW: 6 }); }
    const lastC = started ? l.compT.filter(ct => ct <= t).pop() : null, flash = lastC != null ? 1 - inv(lastC, lastC + 0.28, t) : 0;
    x.save(); x.globalAlpha *= dim;
    const g = contextCard(x, { x: LANE.x, y: Y, w: LANE.w, s: LANE.s, tokens: ctxNow, blocks, cap: l.cap, capStyle: l.dashed ? 'dashed' : 'line', capLabel: false, label: l.label, labelSize: 21, glow: flash * 0.9, alpha: a });
    if (li === 0 && hl0 > 0) { x.save(); x.globalAlpha *= hl0; rr(x, g.tx - 4, g.by - 4, (ctxNow / 1e6) * g.tw + 8, g.bh + 8, 12); x.strokeStyle = C.amber; x.lineWidth = 3; x.stroke(); x.restore(); }
    if (st.n > 0 && started) {
      x.save(); x.globalAlpha *= a; x.font = F.mono(21); const tx0 = LANE.x + x.measureText(l.label).width + 34;
      for (let k = 0; k < st.n; k++) { x.fillStyle = li === 3 && hl3 > 0.2 ? C.amber : C.summary; rr(x, tx0 + k * 6.4, Y - 32, 3, 16, 1.5); x.fill(); }
      x.restore();
    }
    const head = g.tx + (ctxNow / 1e6) * g.tw - 10;
    let kx = head, jump = 0;
    if (lastC != null && t - lastC < 0.25) { const k = inv(lastC, lastC + 0.25, t); kx = lerp(g.tx + (l.cap / 1e6) * g.tw - 10, head, E.io2(k)); jump = Math.sin(Math.PI * k) * 30; }
    const best = li === BEST && fin, worst = (li === 3 || li === 0) && fin;
    clawd(x, kx, g.by - 1 - jump, 3.2, { walk: started && !fin ? 1 : 0, phase: t * 8 + li, blink: worst ? 0.6 : blinkAt(t, li), happy: best ? 1 : 0, squash: worst ? 0.15 : 0, alpha: a, armsUp: best ? 0.5 + 0.4 * Math.sin(t * 6) : 0 });
    const ua = E.out3(inv(T.lanesIn + 1.4 + li * 0.1, T.lanesIn + 2.3 + li * 0.1, t)) * (1 - out);
    if (ua > 0) {
      const outline = best ? C.summary : (li === 0 && hl0 > 0.3) || (li === 3 && hl3 > 0.3) ? C.amber : C.cardLine;
      card(x, UP.x, Y, UP.w, LANE_H, ua, outline);
      x.save(); x.globalAlpha *= ua;
      text(x, 'Cost of this work', UP.x + 28, Y + 40, F.sans(20, 500), C.text2);
      text(x, started ? money(st.cost, 0) : '$0', UP.x + 28, Y + 92, F.mono(40, 600), C.text);
      const bw = UP.w - 56;
      rr(x, UP.x + 28, Y + LANE_H - 30, bw, 10, 5); x.fillStyle = '#33332f'; x.fill();
      if (started) { rr(x, UP.x + 28, Y + LANE_H - 30, Math.max(10, (bw * st.cost) / (LIMIT * 1.02)), 10, 5); x.fillStyle = best ? C.summary : '#e9e7df'; x.fill(); }
      if (st.n > 0 && started) text(x, `${st.n} compaction${st.n > 1 ? 's' : ''}`, UP.x + UP.w - 28, Y + 92, F.sans(18), C.text3, 'right');
      x.restore();
    }
    x.restore();
  });
}

// ---------------------------------------------------------------- acts 4-5: the U and the three kinds of work
const CC = { x: 230, y: 70, w: 1460, h: 790 };
const QX0 = 410, QX1 = 1600, QTOP = 210, QBASE = 730;
const YMAXC = LIMIT * 1.12;
const capX = cap => QX0 + (Math.log(cap / 1e5) / Math.log(10)) * (QX1 - QX0);
const xCap = X => 1e5 * Math.pow(10, (X - QX0) / (QX1 - QX0));
const valY = v => QBASE - (v / YMAXC) * (QBASE - QTOP);
const yAt = X => valY(curveAt(CURVES.small, xCap(clamp(X, QX0, QX1))));
const TRACKC = slideTrack({ t0: T.drop, t1: T.end, x0: capX(124000), y0: QTOP - 120, yAt: X => yAt(X), xMin: QX0 + 26, xMax: QX1 - 26, g: 2400, damp: 1.3 });
if (TRACKC.landT) ev(TRACKC.landT, 'land');
TRACKC.bounces.slice(0, 5).forEach((t, i) => ev(t, 'boing', 1 / (1 + i)));
ev(T.a4, 'whoosh'); LANES.forEach((_, i) => ev(T.a4 + 1.4 + i * 0.25, 'plink', i)); ev(T.curve, 'draw');
const PAN = [{ x: 70, key: 'small' }, { x: 690, key: 'big' }, { x: 1310, key: 'short' }].map(p => ({ ...p, y: 70, w: 540, h: 790 }));
const PSC = (PAN[0].w - 96) / (QX1 - QX0);
const pPlot = p => ({ x0: p.x + 56, x1: p.x + 56 + (QX1 - QX0) * PSC, base: p.y + 620 });
const morphK = t => E.io3(inv(T.b7, T.b7 + 2.2, t));
function chartXform(x, t) {
  const k = morphK(t); if (k <= 0) return;
  const pp = pPlot(PAN[0]);
  x.translate(lerp(0, pp.x0 - QX0 * PSC, k), lerp(0, pp.base - QBASE * PSC, k)); const s = lerp(1, PSC, k); x.scale(s, s);
}
function drawCurveChart(x, t) {
  if (t < T.a4 || t > T.b7 + 2.3) return;
  const ca = E.out3(inv(T.a4 + 0.2, T.a4 + 1.1, t)), mk = morphK(t), ta = 1 - mk;
  x.save(); chartXform(x, t);
  card(x, CC.x, CC.y, CC.w, CC.h, ca * ta);
  x.save(); x.globalAlpha *= ca;
  x.save(); x.globalAlpha *= ta;
  text(x, 'Total cost of the same work, by auto-compact point', CC.x + 50, CC.y + 66, F.sans(28, 500), '#ecebe6');
  [50, 100, 150].forEach(v => { const y = valY(v / USD); if (y < QTOP - 20) return; x.fillStyle = '#2a2a27'; x.fillRect(QX0, y, QX1 - QX0, 1); text(x, '$' + v, QX0 - 16, y + 7, F.mono(20), C.text3, 'right'); });
  text(x, 'auto-compact at  →', QX1, QBASE + 84, F.sans(21), C.text3, 'right');
  x.fillStyle = '#3a3a35'; x.fillRect(QX0, QBASE, QX1 - QX0, 2);
  [[100000, '100k'], [200000, '200k'], [400000, '400k'], [600000, '600k'], [1000000, '1M']].forEach(([c, s]) => text(x, s, capX(c), QBASE + 40, F.mono(24), C.text2, 'center'));
  x.restore();
  const draw = E.io2(inv(T.curve, T.curve + 1.8, t));
  if (draw > 0) {
    const pts = []; for (let X = QX0; X <= QX1; X += 4) pts.push([X, yAt(X)]);
    x.save(); x.globalAlpha *= ta; x.beginPath(); x.rect(QX0 - 10, CC.y + 90, (QX1 - QX0 + 20) * draw, QBASE - CC.y - 88); x.clip();
    x.beginPath(); x.moveTo(QX0, QBASE); pts.forEach(([X, Y]) => x.lineTo(X, Y)); x.lineTo(QX1, QBASE); x.closePath();
    const ag = x.createLinearGradient(0, QTOP, 0, QBASE); ag.addColorStop(0, 'rgba(217,119,87,0.16)'); ag.addColorStop(1, 'rgba(217,119,87,0.02)'); x.fillStyle = ag; x.fill();
    x.beginPath(); pts.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y))); x.strokeStyle = C.claude; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke();
    x.restore();
    const aa = E.out3(inv(T.arms, T.arms + 0.8, t)) * ta;
    if (aa > 0) {
      x.save(); x.globalAlpha *= aa; x.strokeStyle = C.amber; x.lineWidth = 2;
      const lx = capX(150000), ly = yAt(lx);
      text(x, 'too early: compacting too often', lx + 34, ly - 44, F.sans(23, 500), C.amber); x.beginPath(); x.moveTo(lx + 28, ly - 38); x.lineTo(lx + 6, ly - 8); x.stroke();
      const rx = capX(800000), ry = yAt(rx);
      text(x, 'too late: re-reading a big context', rx + 20, ry - 78, F.sans(23, 500), C.amber, 'right'); x.beginPath(); x.moveTo(rx - 10, ry - 68); x.lineTo(rx - 2, ry - 12); x.stroke();
      x.restore();
    }
    const [b0, b1, bm] = BANDS.small, ss = E.out3(inv(T.drop + 4.6, T.drop + 5.6, t)) * ta;
    if (ss > 0) {
      x.save(); x.globalAlpha *= ss;
      x.fillStyle = 'rgba(71,177,129,0.12)'; x.fillRect(capX(b0), QTOP - 20, capX(b1) - capX(b0), QBASE - QTOP + 20);
      const mx = capX(bm), my = yAt(mx);
      rr(x, mx - 80, my - 132, 160, 42, 21); x.fillStyle = 'rgba(71,177,129,0.18)'; x.fill(); x.strokeStyle = C.summary; x.lineWidth = 1.5; x.stroke();
      text(x, 'sweet spot', mx, my - 104, F.sans(22, 600), C.summary, 'center');
      x.restore();
    }
  }
  LANES.forEach((l, li) => {
    const k = E.io3(inv(T.a4 + 0.4 + li * 0.25, T.a4 + 1.4 + li * 0.25, t)); if (k <= 0) return;
    const ex = capX(l.cap), ey = valY(l.final), sx = UP.x + 60, sy = laneY(li) + 80;
    const px = lerp(sx, ex, k), py = lerp(sy, ey, k) - Math.sin(Math.PI * k) * 120;
    x.save(); x.globalAlpha *= (1 - inv(T.drop + 3, T.drop + 4, t)) * ta;
    x.beginPath(); x.arc(px, py, 10, 0, Math.PI * 2); x.fillStyle = li === BEST ? C.summary : '#ecebe6'; x.fill(); x.lineWidth = 3; x.strokeStyle = C.card; x.stroke();
    if (k >= 1) text(x, money(l.final, 0), px + (li === 3 ? 20 : 0), py - 22, F.mono(19, 600), C.text2, li === 3 ? 'left' : 'center');
    x.restore();
  });
  if (t >= T.drop) {
    const s = TRACKC.at(t), sp = Math.abs(s.vx), settled = sp < 25 && !s.air;
    const ls = TRACKC.landT && t > TRACKC.landT ? 0.35 * (1 - inv(TRACKC.landT, TRACKC.landT + 0.25, t)) : 0;
    clawd(x, s.x, s.y - 3, 5.4, { tilt: s.air ? 0 : Math.atan(s.slope), walk: settled ? 0 : clamp(sp / 300), phase: t * (4 + sp / 60), armsUp: s.air ? 1 : clamp(sp / 500), squash: ls, blink: blinkAt(t, 4), happy: settled && t > T.drop + 5 ? 1 : 0, alpha: 1 - inv(T.b7 + 1.6, T.b7 + 2.2, t) });
  }
  x.restore(); x.restore();
}

const PANEL_T = [T.pA, T.pB, T.pC];
const PANEL_TXT = [['One long session', 'many small requests'], ['Big tool outputs', 'screenshots, logs, large files'], ['Short tasks', 'fresh sessions and subagents']];
const verdict = k => (k === 'short' ? 'barely matters above ~' + kfmt(BANDS.short[0]) : `sweet spot ${kfmt(BANDS[k][0])}–${kfmt(BANDS[k][1])}`);
function miniChart(x, p, key, t, a, clawdK) {
  const pp = pPlot(p), cv = CURVES[key], vmax = curveAt(cv, 120000) * 1.12, H0 = (QBASE - QTOP) * PSC;
  const X = cap => pp.x0 + (Math.log(cap / 1e5) / Math.log(10)) * (pp.x1 - pp.x0), Y = v => pp.base - (v / vmax) * H0;
  x.save(); x.globalAlpha *= a;
  const [b0, b1, bm] = BANDS[key];
  x.fillStyle = 'rgba(71,177,129,0.14)'; x.fillRect(X(b0), pp.base - H0 - 10, X(b1) - X(b0), H0 + 10);
  x.fillStyle = '#3a3a35'; x.fillRect(pp.x0, pp.base, pp.x1 - pp.x0, 1.5);
  [[100000, '100k'], [400000, '400k'], [1000000, '1M']].forEach(([c, s]) => text(x, s, X(c), pp.base + 30, F.mono(18), C.text3, 'center'));
  text(x, 'auto-compact at →', pp.x1, pp.base + 58, F.sans(16), C.text3, 'right');
  x.save(); x.beginPath(); x.rect(pp.x0 - 4, pp.base - H0 - 14, pp.x1 - pp.x0 + 8, H0 + 16); x.clip();
  x.beginPath(); for (let i = 0; i <= 120; i++) { const c = 1e5 * Math.pow(10, i / 120), px = X(c), py = Y(curveAt(cv, c)); i ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.strokeStyle = C.claude; x.lineWidth = 3.2; x.lineJoin = 'round'; x.stroke(); x.restore();
  text(x, 'cost', pp.x0 - 12, pp.base - H0 + 6, F.sans(16), C.text3, 'right');
  if (clawdK != null) { const cap = Math.exp(lerp(Math.log(1e6), Math.log(bm), E.out3(clawdK))), px = X(cap), py = Y(curveAt(cv, cap)); clawd(x, px, py - 2, 2.8, { walk: clawdK < 1 ? 1 : 0, phase: t * 7, happy: clawdK >= 1 ? 1 : 0, blink: blinkAt(t, 9) }); }
  x.restore();
}
function illustration(x, p, key, t) {
  const X0 = p.x + 40, Y0 = p.y + 150, w = p.w - 80;
  x.save();
  if (key === 'small' || key === 'big') {
    const per = key === 'small' ? 0.16 : 1.0, step = key === 'small' ? 9000 : 90000, cycle = key === 'small' ? 6.4 : 6.0;
    const lt = Math.max(0, t - PANEL_T[key === 'small' ? 0 : 1]) % cycle, n = Math.floor(lt / per);
    rr(x, X0, Y0 + 80, w, 22, 11); x.fillStyle = C.track; x.fill();
    rr(x, X0, Y0 + 80, w * (BASE / 1e6), 22, 6); x.fillStyle = C.sys; x.fill();
    let px = X0 + w * (BASE / 1e6) + 2;
    for (let i = 0; i < n && (BASE + (i + 1) * step) / 1e6 < 0.85; i++) { const bw = w * (step / 1e6) - 2; rr(x, px, Y0 + 80, bw, 22, 4); x.fillStyle = i === n - 1 ? C.neu : C.cached; x.fill(); px += bw + 2; }
    clawd(x, Math.min(px, X0 + w * 0.85) - 6, Y0 + 79, 2.6, { walk: 1, phase: t * 7, armsUp: key === 'big' ? 1 : 0 });
    if (key === 'big') {
      const k = (lt % per) / per, lab = ['screenshot', 'build log', 'test output'][n % 3], yy = lerp(Y0, Y0 + 62, E.in2(clamp(k * 1.6)));
      x.globalAlpha = 1 - clamp((k - 0.62) * 6);
      rr(x, px + 4, yy, 130, 32, 8); x.fillStyle = 'rgba(91,141,239,0.22)'; x.fill(); x.strokeStyle = C.neu; x.lineWidth = 1.4; x.stroke(); text(x, lab, px + 69, yy + 22, F.mono(16), '#c7d6fb', 'center');
      x.globalAlpha = 1; text(x, 'few requests, each one large', X0, Y0 + 150, F.sans(19), C.text3);
    } else {
      for (let i = 0; i < 18; i++) { const age = lt - i * per; if (age < 0) continue; const al = 1 - clamp(age / 3); if (al <= 0) continue; x.save(); x.globalAlpha = al; rr(x, X0 + (i % 9) * 52, Y0 + 4 + Math.floor(i / 9) * 26, 40, 14, 7); x.fillStyle = '#34425f'; x.fill(); x.restore(); }
      text(x, 'many requests, each one small', X0, Y0 + 150, F.sans(19), C.text3);
    }
  } else {
    const names = ['main', 'subagent', 'subagent'];
    for (let i = 0; i < 3; i++) {
      const st = PANEL_T[2] + i * 1.3, k = clamp((t - st) / 2.4), y = Y0 + i * 44;
      if (t < st) continue;
      text(x, names[i], X0, y + 17, F.mono(16), C.text3);
      const bx = X0 + 96, bw = w - 96, fill = (BASE + 140000 * E.out2(k)) / 1e6;
      rr(x, bx, y, bw, 20, 10); x.fillStyle = C.track; x.fill();
      rr(x, bx, y, bw * (BASE / 1e6), 20, 6); x.fillStyle = C.sys; x.fill();
      rr(x, bx + bw * (BASE / 1e6) + 2, y, bw * (fill - BASE / 1e6), 20, 6); x.fillStyle = C.cached; x.fill();
      if (k >= 1) text(x, '✓ done', bx + bw * fill + 14, y + 16, F.sans(16, 600), C.summary);
      else clawd(x, bx + bw * fill - 6, y - 1, 2.1, { walk: 1, phase: t * 7 + i, shadow: false });
    }
    text(x, 'each one stays small, then ends', X0, Y0 + 150, F.sans(19), C.text3);
  }
  x.restore();
}
function drawPanels(x, t) {
  if (t < T.b7) return;
  const out = E.io3(inv(T.a6, T.a6 + 1.6, t)); if (out >= 1) return;
  PAN.forEach((p, i) => {
    const st = i === 0 ? T.b7 + 0.6 : PANEL_T[i] - 0.4, ap = E.out3(inv(st, st + 1.0, t)) * (1 - out);
    if (ap <= 0) return;
    const cur = t >= PANEL_T[i] && (i === 2 || t < PANEL_T[i + 1]);
    const all = t >= T.pAll;
    x.save(); x.globalAlpha *= ap; x.translate(0, (1 - ap) * 30);
    card(x, p.x, p.y, p.w, p.h, 1, all ? (i === 2 ? C.summary : C.cardLine) : cur ? '#5f5e57' : C.cardLine);
    x.globalAlpha *= !all && !cur && t >= PANEL_T[0] ? 0.55 : 1;
    text(x, PANEL_TXT[i][0], p.x + 40, p.y + 60, F.sans(30, 600), '#ecebe6');
    text(x, PANEL_TXT[i][1], p.x + 40, p.y + 96, F.sans(21), C.text2);
    illustration(x, p, p.key, t);
    if (i > 0) miniChart(x, p, p.key, t, E.out3(inv(PANEL_T[i] + 0.2, PANEL_T[i] + 0.9, t)), t > PANEL_T[i] + 0.6 ? clamp((t - PANEL_T[i] - 0.6) / 1.4) : null);
    else miniChart(x, p, 'small', t, inv(T.b7 + 1.6, T.b7 + 2.2, t), t > T.b7 + 1.6 ? 1 : null);
    const va = E.out3(inv(PANEL_T[i] + 1.6, PANEL_T[i] + 2.3, t));
    if (va > 0) { x.save(); x.globalAlpha *= va; const vt = verdict(p.key); x.font = F.sans(23, 600); const vw = x.measureText(vt).width + 48; rr(x, p.x + p.w / 2 - vw / 2, p.y + 700, vw, 48, 24); x.fillStyle = 'rgba(71,177,129,0.16)'; x.fill(); x.strokeStyle = C.summary; x.lineWidth = 1.4; x.stroke(); text(x, vt, p.x + p.w / 2, p.y + 732, F.sans(23, 600), C.summary, 'center'); x.restore(); }
    x.restore();
  });
}
[T.pB, T.pC].forEach(t => ev(t - 0.4, 'whoosh')); PANEL_T.forEach(t => ev(t + 1.9, 'pop'));

// ---------------------------------------------------------------- captions (streamed like a Claude reply)
function captions(x, t) {
  for (const c of CAPS) {
    if (t < c.t0 || t > c.t1) continue;
    const a = Math.min(E.out3(inv(c.t0, c.t0 + 0.3, t)), 1 - E.in2(inv(c.t1 - 0.3, c.t1, t)));
    x.font = F.sans(34, 500); const tw = x.measureText(c.text).width;
    let sw = 0; if (c.sub) { x.font = F.sans(27); sw = x.measureText(c.sub).width; }
    const w = Math.max(tw, sw) + 136, h = c.sub ? 122 : 80, X = W / 2 - w / 2, Y = 1050 - h;
    x.save(); x.globalAlpha = a; x.translate(0, (1 - a) * 12);
    x.save(); x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 30; x.shadowOffsetY = 8; rr(x, X, Y, w, h, 24); x.fillStyle = 'rgba(40,40,38,0.97)'; x.fill(); x.restore();
    rr(x, X, Y, w, h, 24); x.strokeStyle = '#47463f'; x.lineWidth = 1.2; x.stroke();
    x.fillStyle = '#3a3935'; x.beginPath(); x.arc(X + 46, Y + 40, 20, 0, Math.PI * 2); x.fill();
    clawd(x, X + 46, Y + 48, 2.3, { shadow: false, blink: blinkAt(t, 2) });
    text(x, c.text.slice(0, Math.floor((t - c.t0) * 62)), X + 86, Y + 52, F.sans(34, 500), '#f2f0e8');
    if (c.sub && t >= c.subT) text(x, c.sub.slice(0, Math.floor((t - c.subT) * 62)), X + 86, Y + 96, F.sans(27), C.text2);
    x.restore();
  }
}

// ---------------------------------------------------------------- end
function drawEnd(x, t) {
  if (t < T.a6 + 1.6) return;
  const pop = E.back(clamp(inv(T.a6 + 4.4, T.a6 + 4.9, t)), 1.2), dim = E.io2(inv(T.a6 + 6.0, T.a6 + 7.2, t));
  if (dim > 0) { x.fillStyle = `rgba(12,12,11,${0.8 * dim})`; x.fillRect(0, 0, W, H); }
  if (pop > 0) {
    const PW = 640, PH = 236, PXx = COMP.x, PY = COMP.y - PH - 14;
    x.save(); x.globalAlpha = clamp(pop); x.translate(PXx, PY + PH); x.scale(1, clamp(pop, 0.5, 1.1)); x.translate(-PXx, -(PY + PH));
    card(x, PXx, PY, PW, PH, 1, '#46453f', 18);
    text(x, '/autocompact', PXx + 26, PY + 44, F.mono(21, 600), C.text);
    text(x, 'Compact when context reaches…', PXx + 214, PY + 44, F.sans(19), C.text2);
    const sx0 = PXx + 50, sx1 = PXx + PW - 50, sb = PY + 176, stp = PY + 78, cv = CURVES.small, lo = Math.min(...cv.map(p => p[1])), hi = curveAt(cv, 120000);
    const ys = v => sb - ((v - lo * 0.92) / (hi - lo * 0.92)) * (sb - stp), xs = cap => sx0 + (Math.log(cap / 1e5) / Math.log(10)) * (sx1 - sx0);
    x.save(); x.beginPath(); x.rect(sx0 - 4, stp - 6, sx1 - sx0 + 8, sb - stp + 8); x.clip();
    x.beginPath(); cv.forEach(([c, v], i) => (i ? x.lineTo(xs(c), ys(v)) : x.moveTo(xs(c), ys(v)))); x.strokeStyle = C.claude; x.lineWidth = 4; x.stroke(); x.restore();
    [[100000, '100k'], [400000, '400k'], [1000000, '1M']].forEach(([c, s]) => text(x, s, xs(c), sb + 34, F.mono(17), C.text3, 'center'));
    const bm = BANDS.small[2];
    clawd(x, xs(bm), ys(curveAt(cv, bm)) - 2, 3.2, { happy: t > T.a6 + 5.4 ? 1 : 0, blink: blinkAt(t, 7), armsUp: 0.3 * Math.sin(Math.PI * inv(T.a6 + 4.7, T.a6 + 5.3, t)) });
    x.restore();
  }
  const ta = E.out3(inv(T.a6 + 6.4, T.a6 + 7.6, t));
  if (ta > 0) {
    x.save(); x.globalAlpha = ta;
    text(x, 'Find your sweet spot.', W / 2, 320 + (1 - ta) * 14, F.sans(76, 600), C.text, 'center');
    text(x, 'For long sessions, the new 400k default sits close to it.', W / 2, 392 + (1 - ta) * 14, F.sans(30), C.text2, 'center');
    text(x, 'Fresh sessions and subagents are cheaper still.', W / 2, 436 + (1 - ta) * 14, F.sans(30), C.text2, 'center');
    x.restore();
  }
}
ev(T.push, 'whoosh'); ev(T.a2, 'rewind'); ev(T.save, 'shimmer'); ev(T.lanesIn, 'whoosh'); ev(T.b7, 'whoosh');
ev(T.a6, 'whoosh'); [...'/autocompact'].forEach((_, i) => ev(T.a6 + 3.0 + i * 0.075, 'key')); ev(T.a6 + 4.4, 'pop'); ev(T.a6 + 6.2, 'chime');

export const film = {
  duration: DURATION,
  draw(x, t) {
    background(x, t);
    if (t >= T.push && t < T.lanesIn + 1.7) drawA12(x, t);
    drawLanes(x, t);
    drawPanels(x, t);
    drawCurveChart(x, t);
    if (t > T.a6) drawEnd(x, t);
    captions(x, t);
    const f = Math.max(1 - inv(0, 0.8, t), inv(T.end - 1.0, T.end, t));
    if (f > 0) { x.fillStyle = `rgba(0,0,0,${f})`; x.fillRect(0, 0, W, H); }
  },
};
