// The Sweet Spot — one continuous scene inside a Claude Code-style window.
// Every bar, bead and curve is driven by src/model.js.
import { W, H, C, F, E, clamp, lerp, inv, hash, rr, text, fmtK } from './core.js';
import { clawd, blinkAt } from './clawd.js';
import { drawApp, contextCard, usageCard, legend, pointer, RING, COMP, spinnerGlyph } from './ui.js';
import { simulate, WORKFLOWS, curve, PRICE } from './model.js';
import { slideTrack } from './physics.js';

const S = WORKFLOWS.small;
const BASE = S.base;
export const EV = []; // sound events {t, k, v}
const ev = (t, k, v = 1) => EV.push({ t, k, v });

// ---------- data
const START = S.start1, WORK1 = S.work1;
const R1 = simulate({ ...S, cap: 5e6, work: WORK1, start: START });
const R2 = simulate({ ...S, cap: 400000, work: WORK1, start: START });
// Requests are shown in display steps: the first and last are single requests (shown slowly), the rest are
// groups of 3; a compaction in R2 always starts a new group. Bars show the cost of one request.
const C2 = R2.turns.map((t, i) => (t.compact ? i : -1)).filter(i => i >= 0);
const B = (() => { const n = R1.turns.length, b = [0, 1]; let i = 1; while (i < n - 1) { let e = Math.min(i + 3, n - 1); for (const c of C2) if (c > i && c < e) e = c; b.push(e); i = e; } b.push(n); return [...new Set(b)].sort((a, c) => a - c); })();
const reqCost = r => r.read + r.write + r.outc;
function group(R) {
  const g = [];
  for (let k = 0; k < B.length - 1; k++) {
    const rs = R.turns.slice(B[k], B[k + 1]), r0 = rs[0], last = rs[rs.length - 1];
    const total0 = r0.total - reqCost(r0) - (r0.compact ? r0.compact.cost : 0);
    g.push({ ctx0: r0.ctx0, ctx1: last.ctx1, read: r0.read, write: r0.write, outc: r0.outc, compact: r0.compact, total0, total: last.total, groupCost: last.total - total0 - (r0.compact ? r0.compact.cost : 0), n: rs.length });
  }
  return g;
}
const A1 = { turns: group(R1), total: R1.total }, A2 = { turns: group(R2), total: R2.total };
const LANE_WORK = S.laneWork;
const CURVES = { small: curve(S, LANE_WORK), big: curve(WORKFLOWS.big, LANE_WORK), short: curve(WORKFLOWS.short, LANE_WORK) };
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
].map(l => {
  const r = simulate({ ...S, cap: l.cap, work: LANE_WORK });
  const final = curveAt(CURVES.small, l.cap);
  return { ...l, r, scale: final / r.total, final };
});
const BEST = LANES.reduce((b, l, i) => (l.final < LANES[b].final ? i : b), 0);

// conversation chunk boundaries (texture of the grey blocks)
const BND = [];
for (let p = BASE, i = 0; p < 1.2e6; i++) { p += 26000 + hash(i + 3) * 46000; BND.push(p); }
function grey(from, to, color = C.cached, extra = {}) {
  const out = []; let a = from;
  for (const b of BND) { if (b <= a) continue; if (b >= to) break; out.push({ from: a, to: b, color, ...extra }); a = b; }
  if (to > a) out.push({ from: a, to, color, ...extra });
  return out;
}

// ---------- timeline
const T = { push: 7.0 };
// act 1 turn table
function table(turns, opt) {
  const rows = []; let t = opt.t0;
  turns.forEach((tr, i) => {
    if (tr.compact && opt.compactDur) { const d = opt.compactDur(tr, i); rows.push({ s: t, d, i, kind: 'compact' }); t += d; }
    const d = opt.dur(i, tr); rows.push({ s: t, d, i, kind: opt.slow?.(i) ? 'slow' : 'fast' }); t += d;
  });
  return { rows, end: t };
}
const N1 = A1.turns.length;
const montage = (m, n, D) => { const f = u => Math.log(1 + u * (Math.E ** 3 - 1)) / 3; return D * (f((m + 1) / n) - f(m / n)); };
function slowRunDur(ctx) { return clamp(((ctx / 1e6) * 1548) / 760, 0.7, 1.9); }
const slowDur = tr => 0.55 + slowRunDur(tr.ctx1) + 0.95;
const TA1 = table(A1.turns, {
  t0: 9.4,
  slow: i => i === 0 || i === N1 - 1,
  dur: (i, tr) => (i === 0 ? slowDur(tr) + 0.5 : i === N1 - 1 ? slowDur(tr) + 0.3 : montage(i - 1, N1 - 2, 6.2)),
});
T.a2 = TA1.end + 1.6;
const comps2 = A2.turns.map((t, i) => (t.compact ? i : -1)).filter(i => i >= 0);
const TA2 = table(A2.turns, {
  t0: T.a2 + 1.6,
  compactDur: (tr, i) => (i === comps2[0] ? 2.3 : 1.5),
  dur: i => { const dd = Math.min(...comps2.map(c => (c - i > 0 ? c - i : 99))); return dd <= 4 ? 0.085 + (0.3 - 0.085) * (1 - (dd - 1) / 4) : 0.085; },
});
T.save = TA2.end + 0.3;
T.a3 = T.save + 3.6;
T.run = T.a3 + 2.6; T.runD = 11.5;
T.a4 = T.run + T.runD + 3.4;
T.curve = T.a4 + 2.6; T.drop = T.curve + 2.0;
T.a5 = T.drop + 6.6;
T.click2 = T.a5 + 3.4; T.click3 = T.click2 + 6.0;
T.a6 = T.click3 + 7.2;
T.end = T.a6 + 12.5;
export const DURATION = T.end;
export const TIMES = T;

const at = (tab, t) => { let lo = 0, hi = tab.rows.length - 1; if (t < tab.rows[0].s) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; tab.rows[m].s <= t ? (lo = m) : (hi = m - 1); } return tab.rows[lo]; };

// ---------- layout (acts 1-2)
const CARD = { x: 140, y: 72, w: 1640, h: 230 };
const CH = { x: 140, y: 334, w: 1640, h: 478 };
const PX0 = CH.x + 46, PX1 = CH.x + CH.w - 46, PBASE = CH.y + CH.h - 34, PTOP = CH.y + 70;
const YMAXT = 72000; // units per chart height
const PPU = (PBASE - PTOP) / YMAXT;
const SLOT = (PX1 - PX0) / (N1 + 1);
const slotX = i => PX0 + SLOT * (i + 0.5);
const UC = { x: 140, y: 842, w: 1640, h: 122 };
const TRACK = { tx: CARD.x + 46, tw: CARD.w - 92, by: CARD.y + 146, bh: 30 };
const tokX = tk => TRACK.tx + (tk / 1e6) * TRACK.tw;
const BEAD = 1250; // units per small bead
const turnCost = tr => tr.read + tr.write + tr.outc; // one representative request

// ---------- slow-turn choreography (precomputed beads)
function slowPlan(row, tr, t0) {
  const ctx0 = tr.ctx0, headPrev = tokX(ctx0) - 16, x0 = tokX(BASE * 0.5), x1 = tokX(tr.ctx1) + 2;
  const run = slowRunDur(tr.ctx1), r0 = t0 + 0.55, r1 = r0 + run;
  const xAt = tt => lerp(x0, x1, E.io2(inv(r0, r1, tt)));
  const tOfX = X => { let a = r0, b = r1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; xAt(m) < X ? (a = m) : (b = m); } return (a + b) / 2; };
  const beads = [];
  const nG = Math.max(1, Math.round(tr.read / BEAD));
  for (let j = 0; j < nG; j++) { const tk = ((j + 0.5) / nG) * ctx0; const X = tokX(tk); beads.push({ x: X, te: tOfX(X), c: '#a6a49d', v: tr.read / nG, kind: 'read' }); }
  const nB = Math.max(1, Math.round(tr.write / BEAD)), bx = tokX((ctx0 + tr.ctx1) / 2) + 4, tb = tOfX(bx - 6);
  for (let j = 0; j < nB; j++) beads.push({ x: bx + (hash(j + row.i) - 0.5) * 6, te: tb + j * 0.05, c: C.neu, v: tr.write / nB, kind: 'write' });
  const nA = Math.max(1, Math.round(tr.outc / BEAD));
  for (let j = 0; j < nA; j++) beads.push({ x: x1 - 10, te: r1 + 0.15 + j * 0.08, c: C.amber, v: tr.outc / nA, kind: 'out', fromClawd: true });
  // landing order = emission order (same flight time)
  beads.sort((a, b) => a.te - b.te);
  let stack = 0;
  for (const b of beads) { b.tl = b.te + 0.62; b.y0 = stack; stack += b.v; }
  return { headPrev, x0, x1, r0, r1, xAt, beads, land: t0 + 0.42 };
}
const PLANS = {};
TA1.rows.forEach(r => { if (r.kind === 'slow') PLANS['a1-' + r.i] = slowPlan(r, A1.turns[r.i], r.s); });
for (const k in PLANS) for (const b of PLANS[k].beads) ev(b.te, b.kind === 'write' ? 'bead2' : b.kind === 'out' ? 'bead3' : 'bead', 1);
TA1.rows.forEach(r => { if (r.kind === 'slow') { ev(r.s + 0.42, 'stamp'); ev(r.s + 0.05, 'hop'); } else ev(r.s, 'tick', clamp(r.d / 0.2)); });

// compaction plan (act 2)
function compactPlan(row, tr) {
  const t0 = row.s, d = row.d, from = tr.compact.from;
  const k = d / 2.3;
  const big = 5000; // units per big bead
  const beads = [];
  const cost = tr.compact.cost;
  const parts = [['read', tr.compact.read, '#a6a49d'], ['out', tr.compact.out, C.amber], ['write', tr.compact.write, C.neu]];
  let tt = t0 + 1.05 * k, stack = 0;
  const cx = tokX(BASE + S.summary / 2);
  for (const [kind, v, c] of parts) {
    const n = Math.max(1, Math.round(v / big));
    for (let j = 0; j < n; j++) { beads.push({ x: cx + (hash(j * 7 + row.i) - 0.5) * 40, te: tt, c, v: v / n, kind, big: true, tl: tt + 0.6, y0: stack }); stack += v / n; tt += 0.022 * k; }
  }
  return { t0, d, k, from, beads, cost };
}
TA2.rows.forEach(r => {
  if (r.kind === 'compact') {
    const p = compactPlan(r, A2.turns[r.i]); PLANS['a2c-' + r.i] = p;
    ev(r.s, 'pill'); ev(r.s + 0.18 * p.k, 'hop'); ev(r.s + 0.55 * p.k, 'squash'); ev(r.s + 1.05 * p.k, 'burst'); ev(r.s + 1.65 * p.k, 'stamp');
  } else ev(r.s, 'tick', clamp(r.d / 0.2) * 0.8);
});

// ---------- lanes (act 3)
const LANE_X = 110, LANE_W = 1330, LANE_S = 0.7, LANE_H = 230 * LANE_S;
const laneY = i => 104 + i * 236;
const UPX = 1470, UPW = 340;
const runW = t => LANE_WORK * E.io2(inv(T.run, T.run + T.runD, t));
const tOfW = w => { let a = T.run, b = T.run + T.runD; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; runW(m) < w ? (a = m) : (b = m); } return (a + b) / 2; };
LANES.forEach((l, li) => {
  l.compT = l.r.turns.filter(tr => tr.compact).map(tr => tOfW(tr.done - S.delta));
  l.compT.forEach((t, j) => { if (li === 3 ? j % 4 === 0 : true) ev(t, 'blip', 0.4 + li * 0.15); });
});
ev(T.run + T.runD - 0.02, 'alert');
const laneState = (l, w) => {
  const ts = l.r.turns; let lo = 0, hi = ts.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; ts[m].done >= w ? (hi = m) : (lo = m + 1); }
  const tr = ts[lo]; const ncomp = ts.slice(0, lo + 1).filter(q => q.compact).length;
  const cost = w <= 0 ? 0 : tr.total * l.scale;
  return { tr, ncomp, cost };
};

// ---------- curve chart (acts 4-5)
const CC = { x: 230, y: 96, w: 1460, h: 900 };
const QX0 = 380, QX1 = 1590, QTOP = 300, QBASE = 870;
const YMAXC = LIMIT * 1.12;
const capX = cap => QX0 + (Math.log(cap / 1e5) / Math.log(10)) * (QX1 - QX0);
const xCap = X => 1e5 * Math.pow(10, (X - QX0) / (QX1 - QX0));
const valY = v => QBASE - (v / YMAXC) * (QBASE - QTOP);
function weights(t) {
  const b = E.io3(inv(T.click2 + 0.1, T.click2 + 1.4, t)), c = E.io3(inv(T.click3 + 0.1, T.click3 + 1.4, t));
  return { small: (1 - b), big: b * (1 - c), short: c };
}
const curveVal = (cap, t) => { const w = weights(t); return w.small * curveAt(CURVES.small, cap) + w.big * curveAt(CURVES.big, cap) + w.short * curveAt(CURVES.short, cap); };
const yAt = (X, t) => valY(curveVal(xCap(clamp(X, QX0, QX1)), t));
const TRACKC = slideTrack({ t0: T.drop, t1: T.end, x0: capX(117000), y0: QTOP - 160, yAt, xMin: QX0 + 26, xMax: QX1 - 26, g: 2400, damp: 1.25 });
TRACKC.landT && ev(TRACKC.landT, 'land');
TRACKC.bounces.slice(0, 6).forEach((t, i) => ev(t, 'boing', 1 / (1 + i)));

// sound cues for UI beats
[...'Add retry logic to the uploader'].forEach((_, i) => ev(1.25 + i * 0.058 + hash(i) * 0.02, 'key'));
ev(3.25, 'send'); ev(4.45, 'pop'); ev(5.0, 'pop'); ev(5.6, 'pop'); ev(6.2, 'pop');
ev(T.push, 'whoosh');
ev(T.a2, 'rewind'); ev(T.save, 'shimmer');
ev(T.a3, 'whoosh'); ev(T.run, 'go');
ev(T.a4, 'whoosh'); LANES.forEach((_, i) => ev(T.a4 + 1.25 + i * 0.22, 'plink', i)); ev(T.curve, 'draw');
ev(T.click2, 'click'); ev(T.click2 + 0.1, 'morph'); ev(T.click3, 'click'); ev(T.click3 + 0.1, 'morph');
[0, 1, 2].forEach(i => ev(T.click3 + 1.0 + i * 0.35, 'pop'));
ev(T.a6, 'whoosh'); [...'/autocompact'].forEach((_, i) => ev(T.a6 + 2.9 + i * 0.075, 'key')); ev(T.a6 + 4.1, 'pop'); ev(T.a6 + 5.8, 'chime');

// ---------- background app
let BLUR = null;
const appState = t => {
  const msg = 'Add retry logic to the uploader';
  const typedN = Math.floor(clamp((t - 1.25) / (msg.length * 0.06)) * msg.length);
  const s = { t, typed: t < 3.3 ? msg.slice(0, typedN) : '', caret: t < 3.3, send: Math.sin(Math.PI * inv(3.2, 3.45, t)), bubble: inv(3.3, 3.9, t), msg };
  s.items = [E.out3(inv(4.4, 4.7, t)), E.out3(inv(5.0, 5.3, t)), E.out3(inv(5.6, 5.9, t)), E.out3(inv(6.2, 6.5, t))];
  s.spin = inv(3.9, 4.2, t) * (1 - inv(6.3, 6.5, t) * 0) ; s.spinText = 'Working…';
  s.ring = 0.02 + 0.1 * E.out3(inv(4.4, 6.8, t));
  return s;
};
function background(x, t) {
  // desk
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.desk1); g.addColorStop(1, C.desk0); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const zIn = E.io3(inv(T.push, T.push + 1.8, t)), zOut = E.io3(inv(T.a6, T.a6 + 2.2, t));
  const z = zIn * (1 - zOut);
  const ft = t < T.push + 0.5 ? t : t > T.a6 + 2.2 ? t : T.push + 0.5;
  const sc = 1 + 0.18 * z;
  x.save();
  x.translate(RING.x, RING.y); x.scale(sc, sc); x.translate(-RING.x, -RING.y);
  if (z < 1) {
    const st = appState(ft);
    if (t > T.a6) Object.assign(st, endAppState(t));
    x.save(); x.globalAlpha = 1 - z; drawApp(x, st); x.restore();
  }
  if (z > 0) {
    if (!BLUR) {
      const c0 = new OffscreenCanvas(W, H), g0 = c0.getContext('2d');
      g0.fillStyle = C.desk0; g0.fillRect(0, 0, W, H); drawApp(g0, appState(T.push + 0.5));
      BLUR = new OffscreenCanvas(W, H); const gb = BLUR.getContext('2d'); gb.filter = 'blur(16px)'; gb.drawImage(c0, 0, 0); gb.filter = 'none';
    }
    x.save(); x.globalAlpha = z; x.drawImage(BLUR, 0, 0); x.restore();
  }
  x.restore();
  if (z > 0) { x.fillStyle = `rgba(10,10,9,${0.5 * z})`; x.fillRect(0, 0, W, H); }
}

// ---------- act 1-2: context card, cost chart, usage
function a1Blocks(tr, q) {
  // q: landed fraction of the new block (0..1) for slow turns; fast turns show it landed
  const b = [{ from: 0, to: BASE, color: C.sys }];
  b.push(...grey(BASE, tr.ctx0));
  if (q > 0) b.push({ from: tr.ctx0, to: tr.ctx1, color: C.neu, dy: -(1 - E.out3(q)) * 70, alpha: clamp(q * 3), minW: 9 });
  return b;
}
function a2Blocks(tr, q = 1) {
  const b = [{ from: 0, to: BASE, color: C.sys }];
  const hasSum = A2.turns.indexOf(tr) >= comps2[0];
  let p = BASE;
  if (hasSum) { b.push({ from: BASE, to: BASE + S.summary, color: C.summary }); p = BASE + S.summary; }
  b.push(...grey(p, tr.ctx0, C.cached));
  if (q > 0) b.push({ from: tr.ctx0, to: tr.ctx1, color: C.neu, minW: 9 });
  return b;
}

function drawBead(x, b, t, slot, baseY) {
  const k = inv(b.te, b.tl, t);
  if (k <= 0 || k >= 1) return;
  const sx = b.fromClawd ? b.x : b.x, sy = b.fromClawd ? TRACK.by - 30 : TRACK.by + TRACK.bh + 4;
  const ex = slot + (hash(b.te * 13) - 0.5) * 6, ey = baseY - b.y0 * PPU - 4;
  const cx = lerp(sx, ex, 0.15), cy = Math.max(sy, ey) - (b.fromClawd ? -10 : 0) + 40;
  const u = E.in2(k) * 0.65 + k * 0.35;
  const px = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * ex;
  const py = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * (sy + 60) + u * u * ey;
  const sz = b.big ? 11 : 8;
  x.save(); x.globalAlpha = clamp((1 - k) * 6) * clamp(k * 8);
  rr(x, px - sz / 2, py - sz / 2, sz, sz, 2.5); x.fillStyle = b.c; x.fill();
  x.restore();
}

// stacked bar for a turn: segments [read, write, out(, compaction parts)]
function stackBar(x, i, segs, a = 1, ghost = false) {
  const X = slotX(i) - SLOT * 0.36, w = SLOT * 0.72;
  let y = PBASE;
  x.save(); x.globalAlpha *= a;
  for (const [v, c] of segs) {
    if (v <= 0) continue;
    let h = v * PPU; const top = Math.max(PTOP - 26, y - h); h = y - top;
    if (ghost) { x.fillStyle = 'rgba(150,148,140,0.10)'; x.fillRect(X, top, w, h); }
    else { rr(x, X, top, w, h, Math.min(2.5, h / 2)); x.fillStyle = c; x.fill(); }
    y = top;
    if (y <= PTOP - 26 + 0.5) { // clipped spike: zig-zag cap
      x.fillStyle = C.card; x.beginPath(); x.moveTo(X - 1, y + 9); for (let k = 0; k <= 4; k++) x.lineTo(X + (k / 4) * w, y + (k % 2 ? 3 : 10)); x.lineTo(X + w + 1, y + 9); x.lineTo(X + w + 1, y + 13); x.lineTo(X - 1, y + 13); x.fill();
      break;
    }
  }
  if (ghost) { x.strokeStyle = 'rgba(170,168,160,0.55)'; x.lineWidth = 1.2; x.setLineDash([3, 3]); x.strokeRect(X + 0.5, y + 0.5, w - 1, PBASE - y - 1); x.setLineDash([]); }
  x.restore();
  return y;
}
const segsOf = tr => [[tr.read, '#8b8a84'], [tr.write, C.neu], [tr.outc, C.amber]];

function drawPanels(x, t) {
  const appear = E.io3(inv(T.push, T.push + 1.8, t));
  const leave = E.io3(inv(T.a3, T.a3 + 1.0, t));
  const inA2 = t >= T.a2;
  // ---- state of the context card
  let tokens = START, blocks = [], clawdX = tokX(START) - 16, clawdPose = {}, cap = 967000, capStyle = 'dashed', glow = 0;
  let label = 'auto-compact at the old default (~967k)';
  let usage = 0, ghostUsage = null;
  const beads = [], slotBeads = [];
  let barsDone = -1, cur = null, curFrac = 0;
  if (!inA2) {
    const row = at(TA1, t);
    if (!row) { blocks = a1Blocks(A1.turns[0], 0); tokens = START; clawdX = tokX(BASE * 0.5); }
    else {
      const tr = A1.turns[row.i];
      barsDone = row.i - 1;
      usage = tr.total0 / LIMIT;
      if (row.kind === 'slow') {
        const P = PLANS['a1-' + row.i];
        const q = inv(row.s + 0.05, P.land, t);
        blocks = a1Blocks(tr, q);
        tokens = q >= 1 ? tr.ctx1 : tr.ctx0;
        // clawd: hop back (0-0.45), wait, run, reply
        if (t < row.s + 0.45) { const k = inv(row.s, row.s + 0.45, t); clawdX = lerp(row.i === 0 ? P.x0 : P.headPrev, P.x0, E.io2(k)); clawdPose = { jump: Math.sin(Math.PI * k) * (row.i === 0 ? 0 : 90), armsUp: 1, squash: 0 }; }
        else if (t < P.r0) { clawdX = P.x0; clawdPose = { squash: 0.25 * Math.sin(Math.PI * inv(row.s + 0.45, row.s + 0.6, t)) }; }
        else if (t < P.r1) { clawdX = P.xAt(t); clawdPose = { walk: 1, phase: (t - P.r0) * 5.5 }; }
        else { clawdX = P.x1; const k = inv(P.r1, P.r1 + 0.5, t); clawdPose = { armsUp: Math.sin(Math.PI * k), squash: -0.08 * Math.sin(Math.PI * k) }; }
        // landed cost
        let landed = 0; for (const b of P.beads) { if (t >= b.tl) landed += b.v; beads.push(b); }
        cur = { i: row.i, landed }; usage += (landed / turnCost(tr)) * tr.groupCost / LIMIT;
        // read sweep under Clawd
        if (t > P.r0 && t < P.r1) glow = 0;
      } else {
        const q = clamp((t - row.s) / Math.max(0.05, row.d * 0.6));
        blocks = a1Blocks(tr, 1);
        tokens = tr.ctx1;
        const prevHead = tokX(tr.ctx0) - 14, head = tokX(tr.ctx1) - 14;
        clawdX = lerp(prevHead, head, E.out3(q)); clawdPose = { walk: 1, phase: t * 7 };
        barsDone = row.i; usage = tr.total / LIMIT;
        blocks.sweep = { k: inv(row.s, row.s + row.d, t), a: clamp(row.d / 0.25) };
      }
    }
  } else {
    // act 2
    label = '/autocompact 400k';
    ghostUsage = A1.total / LIMIT;
    const rw = E.io3(inv(T.a2, T.a2 + 1.4, t));
    if (t < TA2.rows[0].s) {
      const endCtx = A1.turns[N1 - 1].ctx1;
      tokens = lerp(endCtx, START, rw);
      blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tokens)];
      clawdX = tokX(tokens) - 16; clawdPose = { walk: 1, phase: -t * 9 };
      usage = lerp(A1.total / LIMIT, 0, rw);
      cap = null;
      if (rw >= 1) { cap = 400000; capStyle = 'line'; }
    } else {
      cap = 400000; capStyle = 'line';
      const row = at(TA2, t);
      const tr = A2.turns[row.i];
      usage = tr.total0 / LIMIT;
      barsDone = row.i - 1;
      if (row.kind === 'compact') {
        const P = PLANS['a2c-' + row.i], k = P.k, u = t - row.s;
        const from = P.from;
        const squeeze = E.io3(inv(0.55 * k, 1.0 * k, u));
        const sumTo = BASE + S.summary;
        const map = v => (v <= BASE ? v : lerp(v, BASE + ((v - BASE) / (from - BASE)) * S.summary, squeeze));
        blocks = [{ from: 0, to: BASE, color: C.sys }];
        const hadSum = row.i > comps2[0];
        const gb = hadSum ? [{ from: BASE, to: BASE + S.summary, color: C.summary }, ...grey(BASE + S.summary, from)] : grey(BASE, from);
        if (squeeze < 1) gb.forEach(b => blocks.push({ from: map(b.from), to: map(b.to), color: b.color, flash: 0.35 * Math.sin(Math.PI * inv(0.1 * k, 0.5 * k, u)) }));
        else blocks.push({ from: BASE, to: sumTo, color: C.summary, flash: 1 - inv(1.0 * k, 1.4 * k, u) });
        // re-read block lands
        const rq = inv(1.45 * k, 1.65 * k, u);
        if (rq > 0) blocks.push({ from: sumTo, to: sumTo + S.attach, color: C.neu, dy: -(1 - E.out3(rq)) * 70, alpha: clamp(rq * 3) });
        tokens = squeeze < 1 ? map(from) : sumTo + (rq >= 1 ? S.attach : 0);
        glow = Math.sin(Math.PI * inv(0, 1.2 * k, u)) * 0.9;
        // clawd: jump to middle, stomp, walk back to head
        const head0 = tokX(from) - 16, mid = tokX(lerp(BASE, from, 0.5)), sumX = tokX(BASE + S.summary * 0.5);
        if (u < 0.55 * k) { const kk = inv(0.15 * k, 0.55 * k, u); clawdX = lerp(head0, mid, E.io2(kk)); clawdPose = { jump: Math.sin(Math.PI * kk) * 110, armsUp: 1 }; }
        else if (u < 1.0 * k) { const kk = inv(0.55 * k, 1.0 * k, u); clawdX = lerp(mid, sumX, E.io3(kk)); clawdPose = { squash: 0.35 * (1 - kk), armsUp: 0.3 }; }
        else if (u < 1.7 * k) { clawdX = sumX; clawdPose = { armsUp: Math.sin(Math.PI * inv(1.0 * k, 1.3 * k, u)) }; }
        else { const kk = inv(1.7 * k, 2.2 * k, u); clawdX = lerp(sumX, tokX(sumTo + S.attach) - 16, E.io2(kk)); clawdPose = { walk: 1, phase: u * 6 }; }
        for (const b of P.beads) beads.push(b);
        let landed = 0; for (const b of P.beads) if (t >= b.tl) landed += b.v;
        cur = { i: row.i, landed, compact: true };
        usage += landed / LIMIT;
        x.__pill = { a: Math.sin(Math.PI * inv(0, P.d, u)) > 0 ? clamp(Math.min(u / 0.25, (P.d - u) / 0.3)) : 0, t, secs: Math.round(100 * clamp(u / (P.d * 0.92))) };
      } else {
        const q = clamp((t - row.s) / Math.max(0.05, row.d * 0.6));
        blocks = a2Blocks(tr, 1);
        tokens = tr.ctx1;
        clawdX = lerp(tokX(tr.ctx0) - 14, tokX(tr.ctx1) - 14, E.out3(q)); clawdPose = { walk: 1, phase: t * 7 };
        barsDone = row.i; usage = tr.total / LIMIT;
        blocks.sweep = { k: inv(row.s, row.s + row.d, t), a: clamp(row.d / 0.25) };
        if (tr.compact) { const P = PLANS['a2c-' + row.i]; for (const b of P.beads) beads.push(b); }
      }
    }
  }

  // ---- geometry morph into lane slot (act 3 intro)
  const L = E.io3(inv(T.a3 + 0.3, T.a3 + 1.6, t));
  const cx = lerp(CARD.x, LANE_X, L), cy = lerp(CARD.y, laneY(1), L), cw = lerp(CARD.w, LANE_W, L), cs = lerp(1, LANE_S, L);
  // card grows out of the context ring during the push-in
  const g0 = { x: RING.x - 12, y: RING.y - 12, w: 24, s: 0.1 };
  const ap = E.io3(inv(T.push + 0.1, T.push + 1.6, t));
  const fx = lerp(g0.x, cx, ap), fy = lerp(g0.y, cy, ap), fw = lerp(g0.w, cw, ap), fs = lerp(g0.s, cs, ap);
  if (t > T.a3 + 1.6) return; // lanes take over
  const reset = E.io3(inv(T.a3 + 0.7, T.a3 + 1.5, t));
  if (reset > 0) { tokens = lerp(tokens, BASE, reset); blocks = [{ from: 0, to: BASE, color: C.sys }, ...grey(BASE, tokens)]; clawdX = lerp(clawdX, tokX(BASE) - 16, reset); }

  // ---- chart card
  const ca = appear * (1 - leave);
  if (ca > 0) {
    x.save(); x.globalAlpha = ca; x.translate(0, (1 - E.out3(inv(T.push + 0.8, T.push + 1.9, t))) * 40 + leave * 60);
    x.save(); x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 40; x.shadowOffsetY = 10; rr(x, CH.x, CH.y, CH.w, CH.h, 26); x.fillStyle = C.card; x.fill(); x.restore();
    rr(x, CH.x, CH.y, CH.w, CH.h, 26); x.strokeStyle = C.cardLine; x.lineWidth = 1.2; x.stroke();
    text(x, 'Cost of each request', CH.x + 46, CH.y + 52, F.sans(26, 500), '#ecebe6');
    // mini key: what each colour costs per token (cached 0.05x, new 2x, reply 5x)
    const keyItems = [['#8b8a84', 're-read (cached)'], [C.neu, 'new'], [C.amber, 'reply']];
    x.font = F.sans(19); let kx = CH.x + CH.w - 46;
    for (let i = keyItems.length - 1; i >= 0; i--) { const [c, s] = keyItems[i]; const tw = x.measureText(s).width; kx -= tw; text(x, s, kx, CH.y + 50, F.sans(19), C.text2); kx -= 26; rr(x, kx, CH.y + 36, 16, 16, 4); x.fillStyle = c; x.fill(); kx -= 30; }
    x.fillStyle = '#2c2c29'; x.fillRect(PX0, PBASE, PX1 - PX0, 1.5);
    // ghost of act 1 (shown in act 2)
    const ghostA = inA2 ? clamp(inv(T.a2, T.a2 + 1.0, t)) : 0;
    const a1Bars = inA2 ? N1 : barsDone + 1;
    for (let i = 0; i < Math.min(a1Bars, N1); i++) {
      const tr = A1.turns[i];
      if (inA2) stackBar(x, i, segsOf(tr), ghostA, true);
      if (!inA2 || ghostA < 1) stackBar(x, i, segsOf(tr), inA2 ? 1 - ghostA : 1);
    }
    if (!inA2 && cur) { // partially filled slow bar
      const tr = A1.turns[cur.i]; let left = cur.landed; const segs = [];
      for (const [v, c] of segsOf(tr)) { const take = Math.min(v, left); segs.push([take, c]); left -= take; }
      stackBar(x, cur.i, segs);
    }
    if (inA2 && t >= TA2.rows[0].s) {
      for (let i = 0; i <= Math.min(barsDone, A2.turns.length - 1); i++) {
        const tr = A2.turns[i];
        const segs = segsOf(tr);
        if (tr.compact) segs.push([tr.compact.read, '#8b8a84'], [tr.compact.out, C.amber], [tr.compact.write, C.neu]);
        stackBar(x, i, segs);
      }
      if (cur && cur.compact) {
        const tr = A2.turns[cur.i]; let left = cur.landed; const segs = [];
        for (const [v, c] of [[tr.compact.read, '#8b8a84'], [tr.compact.out, C.amber], [tr.compact.write, C.neu]]) { const take = Math.min(v, left); segs.push([take, c]); left -= take; }
        stackBar(x, cur.i, segs);
      }
      // savings reveal: green fill between the ghost ramp and the new bars
      const sv = inv(T.save, T.save + 1.4, t);
      if (sv > 0) {
        x.save(); x.beginPath(); x.rect(PX0, PTOP - 40, (PX1 - PX0) * E.io2(sv), PBASE - PTOP + 40); x.clip();
        for (let i = 0; i < N1; i++) {
          const g = turnCost(A1.turns[i]), n = A2.turns[i] ? turnCost(A2.turns[i]) : 0;
          if (g > n) { const X = slotX(i) - SLOT * 0.36, w = SLOT * 0.72; x.fillStyle = 'rgba(71,177,129,0.42)'; x.fillRect(X, PBASE - g * PPU, w, (g - n) * PPU); }
        }
        x.restore();
      }
    }
    x.restore();
  }

  // ---- usage card
  const ua = appear * (1 - leave);
  if (ua > 0) {
    x.save(); x.translate(0, (1 - E.out3(inv(T.push + 1.0, T.push + 2.0, t))) * 40 + leave * 80);
    const g = usageCard(x, { x: UC.x, y: UC.y, w: UC.w, h: UC.h, pct: usage, ghost: ghostUsage, ghostAlpha: clamp(inv(T.a2 + 0.6, T.a2 + 1.2, t)), alpha: ua });
    const sv = E.back(clamp(inv(T.save + 1.0, T.save + 1.5, t)));
    if (sv > 0 && g) {
      const pctSaved = Math.round((1 - A2.total / A1.total) * 100);
      const gx = g.bx + g.bw * clamp(ghostUsage);
      x.save(); x.globalAlpha = ua * clamp(sv); x.translate(gx + 18, g.by - 30); x.scale(sv, sv);
      rr(x, 0, -6, 92, 40, 12); x.fillStyle = 'rgba(71,177,129,0.18)'; x.fill(); x.strokeStyle = C.summary; x.lineWidth = 1.5; x.stroke();
      text(x, `−${pctSaved}%`, 46, 22, F.sans(22, 600), C.summary, 'center');
      x.restore();
    }
    x.restore();
  }
  legend(x, 1022, appear * (1 - leave));

  // ---- context card + clawd + beads (drawn last so beads fly over the chart)
  const fl = inv(T.a2 + 0.9, T.a2 + 1.4, t);
  const labelA = inA2 ? fl : 1;
  const card = contextCard(x, { x: fx, y: fy, w: fw, s: fs, tokens, blocks, cap: inA2 && t < T.a2 + 1.0 ? null : cap, capStyle, capAlpha: inA2 ? E.out3(inv(T.a2 + 1.0, T.a2 + 1.5, t)) : 1, label: (ap > 0.9 ? (L > 0.5 ? '/autocompact 400k  (new default)' : label) : ''), glow, contentAlpha: inv(T.push + 0.9, T.push + 1.6, t), alpha: clamp(ap * 4) });
  if (inA2 && labelA < 1 && t < T.a2 + 1.4) { /* label swap */ }
  // read sweep highlight
  if (blocks.sweep && blocks.sweep.a > 0.05 && ap >= 1) {
    const k = blocks.sweep.k, sx = card.tx + (tokens / 1e6) * card.tw * k;
    x.save(); x.globalAlpha = 0.5 * blocks.sweep.a * Math.sin(Math.PI * k); const gr = x.createLinearGradient(sx - 60, 0, sx + 10, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.8)');
    x.fillStyle = gr; x.fillRect(sx - 60, card.by, 70, card.bh); x.restore();
  }
  // compaction pill
  if (x.__pill && x.__pill.a > 0) {
    const pa = x.__pill.a; x.save(); x.globalAlpha = pa;
    const px = fx + fw - 380, py = fy - 52;
    rr(x, px, py, 380, 40, 20); x.fillStyle = '#2a2927'; x.fill(); x.strokeStyle = 'rgba(217,119,87,0.6)'; x.lineWidth = 1.2; x.stroke();
    spinnerGlyph(x, px + 26, py + 20, 9, t);
    text(x, 'Compacting conversation…', px + 46, py + 27, F.sans(19, 500), C.claude);
    text(x, `${x.__pill.secs}s`, px + 360, py + 27, F.mono(18), C.text2, 'right');
    x.restore();
  }
  x.__pill = null;
  if (ap >= 0.98) {
    const u = 4.6 * fs;
    const blink = blinkAt(t, 1);
    const jump = clawdPose.jump || 0;
    const kx = fx + (clawdX - CARD.x) * (fw / CARD.w);
    const ky = card.by - 1 - jump * fs;
    clawd(x, kx, ky, u, { ...clawdPose, blink, alpha: E.out3(inv(T.push + 1.4, T.push + 1.9, t)) });
  }
  for (const b of beads) drawBead(x, b, t, slotX(b.slot), PBASE);
  return card;
}
// tag beads with their slot once
for (const k in PLANS) { const i = +k.split('-')[1]; PLANS[k].beads.forEach(b => (b.slot = i)); }

// ---------- act 3: lanes
function drawLanes(x, t) {
  const inA = t > T.a3 + 1.5 ? 1 : 0; if (!inA) return;
  const out = E.io3(inv(T.a4, T.a4 + 1.2, t));
  const w = runW(t);
  LANES.forEach((l, li) => {
    const appear = li === 1 ? 1 : E.out3(inv(T.a3 + 0.9 + li * 0.15, T.a3 + 1.9 + li * 0.15, t));
    const a = appear * (1 - out);
    if (a <= 0) return;
    const Y = laneY(li) + (1 - appear) * 40;
    const st = laneState(l, w);
    const tr = st.tr;
    const started = t >= T.run;
    const ctxNow = started ? tr.ctx1 : BASE;
    const blocks = [{ from: 0, to: BASE, color: C.sys }];
    let p = BASE;
    if (started && st.ncomp > 0) { blocks.push({ from: BASE, to: BASE + S.summary, color: C.summary }); p = BASE + S.summary; }
    if (started) { blocks.push(...grey(p, ctxNow - tr.add)); blocks.push({ from: ctxNow - tr.add, to: ctxNow, color: C.neu, minW: 6 }); }
    const lastC = l.compT.filter(ct => ct <= t).pop();
    const flash = lastC != null ? 1 - inv(lastC, lastC + 0.28, t) : 0;
    const card = contextCard(x, { x: LANE_X, y: Y, w: LANE_W, s: LANE_S, tokens: ctxNow, blocks, cap: l.cap, capStyle: l.dashed ? 'dashed' : 'line', capLabel: false, label: l.label, glow: flash * 0.9, alpha: a });
    // tally of compactions
    if (st.ncomp > 0 && started) {
      x.save(); x.globalAlpha = a; x.font = F.mono(25 * LANE_S); const lw = x.measureText(l.label).width;
      const tx0 = LANE_X + lw + 40;
      for (let k = 0; k < st.ncomp; k++) { x.fillStyle = C.summary; x.globalAlpha = a * (k === st.ncomp - 1 ? 0.5 + 0.5 * (1 - flash) : 0.85); rr(x, tx0 + k * 7.5, Y - 36, 3.5, 17, 1.5); x.fill(); }
      x.restore();
    }
    // clawd riding the head
    const head = card.tx + (ctxNow / 1e6) * card.tw - 10;
    let kx = head, jump = 0, squash = 0;
    if (lastC != null && t - lastC < 0.25) { const k = inv(lastC, lastC + 0.25, t); const from = card.tx + (l.cap / 1e6) * card.tw - 10; kx = lerp(from, head, E.io2(k)); jump = Math.sin(Math.PI * k) * 36; squash = 0; }
    const final = t > T.run + T.runD;
    const best = li === BEST && final, worst = li === 3 && final;
    clawd(x, kx, card.by - 1 - jump, 3.3, { walk: started && !final ? 1 : 0, phase: t * 8 + li, blink: worst ? 0.7 : blinkAt(t, li), happy: best ? 1 : 0, squash: worst ? 0.18 : squash, alpha: a, armsUp: best ? 0.6 + 0.4 * Math.sin(t * 6) : 0 });
    // usage panel
    const pct = Math.min(1, st.cost / LIMIT);
    const lim = pct >= 0.999 && final;
    const shake = lim ? Math.sin(t * 60) * 4 * (1 - inv(T.run + T.runD, T.run + T.runD + 0.5, t)) : 0;
    const ua = E.out3(inv(T.a3 + 1.4 + li * 0.1, T.a3 + 2.3 + li * 0.1, t)) * (1 - out);
    usageCard(x, { x: UPX + shake, y: Y, w: UPW, h: LANE_H, s: 0.8, pct: started ? pct : 0, layout: 'stack', alpha: ua, limit: lim });
    if (best) { x.save(); x.globalAlpha = ua * inv(T.run + T.runD + 0.4, T.run + T.runD + 1.0, t); rr(x, UPX - 4, Y - 4, UPW + 8, LANE_H + 8, 24); x.strokeStyle = C.summary; x.lineWidth = 3; x.stroke(); x.restore(); }
  });
  legend(x, 1032, E.out3(inv(T.a3 + 1.8, T.a3 + 2.6, t)) * (1 - out));
}

// ---------- acts 4-5: the curve
function drawCurve(x, t) {
  if (t < T.a4) return;
  const ca = E.out3(inv(T.a4 + 0.2, T.a4 + 1.1, t)) * (1 - E.io3(inv(T.a6, T.a6 + 1.6, t)));
  if (ca <= 0) return;
  // card shrinks into the ring at the end
  const sh = E.io3(inv(T.a6, T.a6 + 1.8, t));
  x.save();
  if (sh > 0) { const k = 1 - sh * 0.92; x.translate(lerp(0, RING.x - (CC.x + CC.w / 2) * k, sh), lerp(0, RING.y - (CC.y + CC.h / 2) * k, sh)); x.scale(k, k); }
  x.globalAlpha = ca;
  x.save(); x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 50; x.shadowOffsetY = 12; rr(x, CC.x, CC.y, CC.w, CC.h, 28); x.fillStyle = C.card; x.fill(); x.restore();
  rr(x, CC.x, CC.y, CC.w, CC.h, 28); x.strokeStyle = C.cardLine; x.lineWidth = 1.2; x.stroke();
  const ttl = 1 - E.out3(inv(T.a5 - 0.2, T.a5 + 0.4, t));
  if (ttl > 0) { x.save(); x.globalAlpha *= ttl; text(x, 'Same work, different auto-compact points', CC.x + 50, CC.y + 66, F.sans(28, 500), '#ecebe6'); x.restore(); }
  // axes
  x.fillStyle = '#34342f'; x.fillRect(QX0, QBASE, QX1 - QX0, 2);
  [[100000, '100k'], [200000, '200k'], [400000, '400k'], [600000, '600k'], [1000000, '1M']].forEach(([c, s]) => {
    const X = capX(c); x.fillStyle = '#2a2a27'; x.fillRect(X - 0.5, QTOP - 20, 1, QBASE - QTOP + 20);
    text(x, s, X, QBASE + 40, F.mono(24), c === 400000 ? '#d6d3ca' : C.text2, 'center');
  });
  text(x, 'auto-compact at  →', QX1, QBASE + 82, F.sans(21), C.text3, 'right');
  x.save(); x.translate(QX0 - 44, (QTOP + QBASE) / 2); x.rotate(-Math.PI / 2); text(x, 'session usage  →', 0, 0, F.sans(21), C.text3, 'center'); x.restore();
  // chips (act 5)
  const chipA = E.out3(inv(T.a5, T.a5 + 0.9, t));
  const w = weights(t);
  const chips = [['small', 'many small turns'], ['big', 'big tool outputs'], ['short', 'short sessions + subagents']];
  const chipBoxes = [];
  if (chipA > 0) {
    x.save(); x.globalAlpha *= chipA; x.font = F.sans(21, 500);
    const ws = chips.map(c => x.measureText(c[1]).width + 96);
    let cxp = CC.x + CC.w / 2 - (ws.reduce((a, b) => a + b, 0) + 24) / 2;
    const cyp = CC.y + 44;
    rr(x, cxp - 8, cyp - 8, ws.reduce((a, b) => a + b, 0) + 40, 64, 18); x.fillStyle = '#232321'; x.fill();
    chips.forEach(([key, lab], i) => {
      const sel = w[key];
      rr(x, cxp, cyp, ws[i], 48, 13); x.fillStyle = `rgba(62,62,58,${sel})`; x.fill();
      if (sel > 0.5) { x.strokeStyle = 'rgba(236,235,230,0.25)'; x.lineWidth = 1; x.stroke(); }
      // glyph
      const gx = cxp + 18, gy = cyp + 18;
      if (key === 'small') for (let k = 0; k < 6; k++) { rr(x, gx + k * 7, gy, 5, 12, 1.5); x.fillStyle = k === 5 ? C.neu : C.cached; x.fill(); }
      if (key === 'big') for (let k = 0; k < 2; k++) { rr(x, gx + k * 22, gy, 19, 12, 2); x.fillStyle = k === 1 ? C.neu : C.cached; x.fill(); }
      if (key === 'short') for (let k = 0; k < 3; k++) { rr(x, gx, gy - 4 + k * 7, 14 + k * 3, 4.5, 1.5); x.fillStyle = C.cached; x.fill(); }
      text(x, lab, cxp + 70, cyp + 31, F.sans(21, 500), sel > 0.5 ? C.text : C.text2);
      chipBoxes.push({ x: cxp, y: cyp, w: ws[i], h: 48 });
      cxp += ws[i] + 8;
    });
    x.restore();
  }
  // curve
  const draw = E.io2(inv(T.curve, T.curve + 1.8, t));
  if (draw > 0) {
    const pts = [];
    for (let X = QX0; X <= QX1; X += 4) pts.push([X, yAt(X, t)]);
    x.save(); x.beginPath(); x.rect(QX0 - 10, CC.y + 112, (QX1 - QX0 + 20) * draw, QBASE - CC.y - 110); x.clip();
    // area
    x.beginPath(); x.moveTo(QX0, QBASE); pts.forEach(([X, Y]) => x.lineTo(X, Y)); x.lineTo(QX1, QBASE); x.closePath();
    const ag = x.createLinearGradient(0, QTOP, 0, QBASE); ag.addColorStop(0, 'rgba(217,119,87,0.16)'); ag.addColorStop(1, 'rgba(217,119,87,0.02)'); x.fillStyle = ag; x.fill();
    x.beginPath(); pts.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y)));
    x.strokeStyle = C.claude; x.lineWidth = 4.5; x.lineJoin = 'round'; x.stroke();
    x.restore();
    // sweet spot marker
    const settle = inv(T.drop + 4.6, T.drop + 5.6, t);
    let minX = QX0, minY = -1; for (const [X, Y] of pts) if (Y > minY) { minY = Y; minX = X; }
    const flat = w.short;
    if (settle > 0) {
      const ss = clamp(settle) * (1 - clamp(flat * 1.6));
      x.save(); x.globalAlpha *= ss;
      x.strokeStyle = 'rgba(71,177,129,0.8)'; x.setLineDash([6, 6]); x.lineWidth = 2; x.beginPath(); x.moveTo(minX, minY + 14); x.lineTo(minX, QBASE); x.stroke(); x.setLineDash([]);
      const gl = x.createRadialGradient(minX, QBASE, 0, minX, QBASE, 60); gl.addColorStop(0, 'rgba(71,177,129,0.5)'); gl.addColorStop(1, 'rgba(71,177,129,0)'); x.fillStyle = gl; x.fillRect(minX - 60, QBASE - 60, 120, 120);
      rr(x, minX - 76, minY - 128, 152, 40, 20); x.fillStyle = 'rgba(71,177,129,0.16)'; x.fill(); x.strokeStyle = C.summary; x.lineWidth = 1.5; x.stroke();
      text(x, 'sweet spot', minX, minY - 101, F.sans(21, 600), C.summary, 'center');
      x.restore();
    }
  }
  // lane dots fly in
  LANES.forEach((l, li) => {
    const k = E.io3(inv(T.a4 + 0.3 + li * 0.22, T.a4 + 1.3 + li * 0.22, t));
    if (k <= 0) return;
    const ex = capX(l.cap), ey = valY(curveVal(l.cap, t));
    const sx = UPX + 28 + (UPW - 56) * Math.min(1, l.final / LIMIT), sy = laneY(li) + LANE_H - 28;
    const px = lerp(sx, ex, k), py = lerp(sy, ey, k) - Math.sin(Math.PI * k) * 120;
    const fade = 1 - E.io2(inv(T.a5 + 0.5, T.a5 + 1.5, t));
    x.save(); x.globalAlpha *= fade;
    x.beginPath(); x.arc(px, py, 9, 0, Math.PI * 2); x.fillStyle = li === BEST ? C.summary : '#ecebe6'; x.fill(); x.lineWidth = 3; x.strokeStyle = C.card; x.stroke();
    x.restore();
  });
  // subagent / short-session minis
  const ms = E.out3(inv(T.click3 + 0.9, T.click3 + 1.9, t));
  if (ms > 0) {
    for (let i = 0; i < 3; i++) {
      const k = E.back(clamp(inv(T.click3 + 1.0 + i * 0.35, T.click3 + 1.5 + i * 0.35, t)));
      if (k <= 0) continue;
      const bx = 1120, by = 236 + i * 2 + i * 50, bw = 420;
      x.save(); x.globalAlpha *= clamp(k) * (1 - sh); x.translate(bx + bw / 2, by); x.scale(k, k); x.translate(-bw / 2, 0);
      rr(x, 0, 0, bw, 14, 7); x.fillStyle = C.track; x.fill();
      const fill = (BASE + 150000 * (0.6 + 0.4 * clamp((t - T.click3 - 1.5 - i * 0.35) / 2))) / 1e6;
      rr(x, 0, 0, bw * (BASE / 1e6), 14, 5); x.fillStyle = C.sys; x.fill();
      rr(x, bw * (BASE / 1e6) + 2, 0, bw * (fill - BASE / 1e6), 14, 5); x.fillStyle = C.cached; x.fill();
      clawd(x, bw * fill - 6, -1, 2.1, { walk: 1, phase: t * 6 + i, shadow: false });
      x.restore();
    }
  }
  // pointer (act 5)
  if (chipBoxes.length) {
    const c2 = chipBoxes[1], c3 = chipBoxes[2];
    const p0 = [1760, 760], p2 = [c2.x + c2.w * 0.55, c2.y + 30], p3 = [c3.x + c3.w * 0.5, c3.y + 30];
    let px, py;
    if (t < T.click2) { const k = E.io3(inv(T.click2 - 1.6, T.click2 - 0.1, t)); px = lerp(p0[0], p2[0], k); py = lerp(p0[1], p2[1], k); }
    else if (t < T.click3) { const k = E.io3(inv(T.click3 - 1.5, T.click3 - 0.1, t)); px = lerp(p2[0], p3[0], k); py = lerp(p2[1], p3[1], k); }
    else { const k = E.io3(inv(T.click3 + 0.6, T.click3 + 2.0, t)); px = lerp(p3[0], 1780, k); py = lerp(p3[1], 980, k); }
    const press = Math.max(Math.sin(Math.PI * inv(T.click2 - 0.05, T.click2 + 0.12, t)), Math.sin(Math.PI * inv(T.click3 - 0.05, T.click3 + 0.12, t)));
    const pa = inv(T.click2 - 1.7, T.click2 - 1.2, t) * (1 - inv(T.click3 + 1.6, T.click3 + 2.1, t));
    pointer(x, px, py, press, pa);
  }
  x.restore();
}

// Clawd on the curve
function drawCurveClawd(x, t) {
  if (t < T.drop || t > T.a6 + 1.2) return;
  const s = TRACKC.at(t);
  const sp = Math.abs(s.vx);
  const tilt = s.air ? 0 : Math.atan(s.slope);
  const settled = sp < 25 && !s.air;
  const out = E.io3(inv(T.a6, T.a6 + 1.0, t));
  const happy = settled && t > T.drop + 5.2 && weights(t).short < 0.5 ? 1 : weights(t).short > 0.9 && settled ? 1 : 0;
  const sh = E.io3(inv(T.a6, T.a6 + 1.8, t));
  x.save();
  if (sh > 0) { const k = 1 - sh * 0.92; x.translate(lerp(0, RING.x - (CC.x + CC.w / 2) * k, sh), lerp(0, RING.y - (CC.y + CC.h / 2) * k, sh)); x.scale(k, k); }
  const landSquash = TRACKC.landT ? Math.max(0, 0.35 * (1 - inv(TRACKC.landT, TRACKC.landT + 0.25, t))) * (t > TRACKC.landT ? 1 : 0) : 0;
  clawd(x, s.x, s.y - 3, 5.2, { tilt, walk: settled ? 0 : clamp(sp / 300), phase: t * (4 + sp / 60), armsUp: s.air ? 1 : clamp(sp / 500), squash: landSquash, blink: blinkAt(t, 4), happy, alpha: 1 - out * 0.0 });
  x.restore();
}

// ---------- act 6: end
function endAppState(t) {
  const s = {};
  const cmd = '/autocompact';
  const n = Math.floor(clamp((t - T.a6 - 2.9) / (cmd.length * 0.075)) * cmd.length);
  s.typed = t > T.a6 + 2.9 ? cmd.slice(0, n) : ''; s.caret = t > T.a6 + 2.4;
  s.bubble = 1; s.items = [1, 1, 1, 1]; s.spin = 0; s.ring = 0.12;
  return s;
}
function drawEnd(x, t) {
  if (t < T.a6 + 1.6) return;
  const pop = E.back(clamp(inv(T.a6 + 4.1, T.a6 + 4.6, t)), 1.2);
  const dim = E.io2(inv(T.a6 + 5.6, T.a6 + 7.0, t));
  if (dim > 0) { x.fillStyle = `rgba(12,12,11,${0.8 * dim})`; x.fillRect(0, 0, W, H); }
  // popover above the composer: the setting as a slider whose track is the curve
  if (pop > 0) {
    const PW = 640, PH = 236, PXx = COMP.x, PY = COMP.y - PH - 14;
    x.save(); x.globalAlpha = clamp(pop); x.translate(PXx, PY + PH); x.scale(1, clamp(pop, 0.5, 1.1)); x.translate(-PXx, -(PY + PH));
    x.save(); x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 40; x.shadowOffsetY = 10; rr(x, PXx, PY, PW, PH, 18); x.fillStyle = '#2b2a28'; x.fill(); x.restore();
    rr(x, PXx, PY, PW, PH, 18); x.strokeStyle = '#46453f'; x.lineWidth = 1.2; x.stroke();
    text(x, '/autocompact', PXx + 26, PY + 44, F.mono(21, 600), C.text);
    text(x, 'Compact when context reaches…', PXx + 214, PY + 44, F.sans(19), C.text2);
    const sx0 = PXx + 50, sx1 = PXx + PW - 50, sb = PY + 176, stp = PY + 78;
    const cv = CURVES.small; const lo = Math.min(...cv.map(p => p[1])), hi = curveAt(cv, 100000);
    const ys = v => sb - ((v - lo * 0.92) / (hi - lo * 0.92)) * (sb - stp);
    const xs = cap => sx0 + (Math.log(cap / 1e5) / Math.log(10)) * (sx1 - sx0);
    x.beginPath(); cv.forEach(([c, v], i) => (i ? x.lineTo(xs(c), ys(v)) : x.moveTo(xs(c), ys(v)))); x.strokeStyle = C.claude; x.lineWidth = 4; x.stroke();
    [[100000, '100k'], [400000, '400k'], [1000000, '1M']].forEach(([c, s]) => text(x, s, xs(c), sb + 34, F.mono(17), C.text3, 'center'));
    const thumbCap = cv.reduce((a, b) => (b[1] < a[1] ? b : a))[0], tx = xs(thumbCap), ty = ys(curveAt(cv, thumbCap));
    clawd(x, tx, ty - 2, 3.2, { tilt: 0, happy: t > T.a6 + 5.2 ? 1 : 0, blink: blinkAt(t, 7), armsUp: 0.3 * Math.sin(Math.PI * inv(T.a6 + 4.4, T.a6 + 5.0, t)) });
    x.restore();
  }
  // title
  const ta = E.out3(inv(T.a6 + 6.2, T.a6 + 7.4, t));
  if (ta > 0) {
    x.save(); x.globalAlpha = ta;
    text(x, 'Find your sweet spot.', W / 2, 330 + (1 - ta) * 14, F.sans(72, 600), C.text, 'center');
    text(x, 'Usage follows context size × turns.  Tune auto-compact to how you work.', W / 2, 398 + (1 - ta) * 14, F.sans(27), C.text2, 'center');
    x.restore();
  }
}

// ---------- end-of-app intro: clawd hops onto the composer
function drawA0Extras(x, t) {}

export const film = {
  duration: DURATION,
  draw(x, t) {
    background(x, t);
    if (t >= T.push && t < T.a3 + 1.7) drawPanels(x, t);
    if (t >= T.a3 + 1.4 && t < T.a4 + 1.4) drawLanes(x, t);
    drawCurve(x, t);
    drawCurveClawd(x, t);
    if (t > T.a6) {
      // redraw composer area unblurred on top when zoomed out
      drawEnd(x, t);
    }
    // fade in/out
    const fi = 1 - inv(0, 0.8, t), fo = inv(T.end - 1.0, T.end, t);
    const f = Math.max(fi, fo);
    if (f > 0) { x.fillStyle = `rgba(0,0,0,${f})`; x.fillRect(0, 0, W, H); }
  },
};
