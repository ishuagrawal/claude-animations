// The Sweet Spot (v3) — the whole argument told on one graph.
// The same plot morphs: cost per request -> running total -> total per setting (the U) -> one U per kind of work.
// Every line comes from src/model.js (Opus 5.5 prices, request sizes measured from real sessions).
import { W, H, C, F, E, clamp, lerp, inv, rr, text } from './core.js';
import { clawd, blinkAt } from './clawd.js';
import { simulate, WORKFLOWS, curve } from './model.js';
import { slideTrack } from './physics.js';
import { ICONS, iconGauge } from './icons.js';

const S = WORKFLOWS.small, LW = S.laneWork;
const USD = 4e-6, usd = u => u * USD;
const money = (u, d = 2) => '$' + usd(u).toFixed(d);
const kfmt = c => Math.round(c / 10000) * 10 + 'k';
export const EV = [];
const ev = (t, k, v = 1) => EV.push({ t, k, v });

// ---------------------------------------------------------------- data
const reqCost = r => r.read + r.write + r.outc;
const CURVES = Object.fromEntries(Object.entries(WORKFLOWS).map(([k, wf]) => [k, curve(wf, LW)]));
const curveAt = (cv, cap) => {
  const lc = Math.log(cap);
  for (let i = 1; i < cv.length; i++) if (Math.log(cv[i][0]) >= lc) { const a = cv[i - 1], b = cv[i], k = (lc - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0])); return lerp(a[1], b[1], k); }
  return cv[cv.length - 1][1];
};
const minOf = cv => cv.reduce((a, b) => (b[1] < a[1] ? b : a));
const band = cv => { const m = minOf(cv)[1]; const b = cv.filter(p => p[1] <= m * 1.03); return [b[0][0], b[b.length - 1][0], minOf(cv)[0]]; };
const BANDS = Object.fromEntries(Object.keys(CURVES).map(k => [k, band(CURVES[k])]));
const LINES = [
  { cap: 967000, name: 'old default (967k)', color: '#d9d6cc' },
  { cap: 400000, name: '400k (new default)', color: C.claude },
  { cap: 120000, name: '120k', color: '#86aaff' },
].map(l => {
  const r = simulate({ ...S, cap: l.cap, work: LW });
  const final = curveAt(CURVES.small, l.cap), sc = final / r.total;
  const req = r.turns.map(reqCost), cum = r.turns.map(t => t.total * sc);
  const spikes = r.turns.map((t, i) => (t.compact ? { i, u: t.compact.cost, parts: [t.compact.read, t.compact.out, t.compact.write] } : null)).filter(Boolean);
  const nw = r.turns.map(t => t.write + t.outc);
  return { ...l, r, final, req, cum, spikes, nw };
});
const [L967, L400, L120] = LINES;
const N = L967.req.length;

// ---------------------------------------------------------------- timeline
const T = { A: 0.6, Ad: [1.2, 8.6], M: 10.0, B: 23.0, Bd: [23.6, 30.0], C: 32.0, Cd: [32.8, 40.0], D: 42.0, Dd: [42.6, 46.6], E: 49.0, F: 57.0, G: 69.0, S: 98.8, H: 106.4, end: 113.0 };
export const TIMES = T;
export const DURATION = T.end;
const A_STOP = L967.spikes[0].i - 4; // beat A stops just before the first (old default) compaction
// kinds of requests, shown one at a time (measured mix first)
// kinds of request, each with parameters measured from my own sessions (see src/model.js)
const TYPES = [
  { key: 'shell', name: 'shell commands', color: '#f0b268', stats: '53% of my requests · +2.2k context each', step: 2200 },
  { key: 'read', name: 'reading files & images', color: '#86aaff', stats: '19% of my requests · +3.3k each · 89% include an image', step: 3300 },
  { key: 'browser', name: 'browser & computer use', color: '#6fd0d6', stats: '10% of my requests (incl. simulator) · +1.4k each', step: 1400 },
  { key: 'write', name: 'writing files', color: '#c59cf0', stats: '4% of my requests · +7.1k each · 6.9k of output', step: 7100 },
  { key: 'breaks', name: 'breaks & cache resets', color: '#f07a6e', stats: 'whole context rewritten once per 90 requests (my busiest 10%)', step: 2500 },
  { key: 'subagents', name: 'subagents', color: C.summary, stats: '67% of my total cost · start at 66k · median run adds 189k', step: 3200 },
  { key: 'setup', name: 'heavy setup', color: '#e8d27a', stats: 'my heaviest 10% start at 86k before any work (median 47k)', step: 2500 },
].map((ty, i) => ({ ...ty, t: T.G + 2.6 + i * 3.7 }));
const rng = k => (k === 'subagents' ? `anything above ${kfmt(BANDS.subagents[0])}` : `${kfmt(BANDS[k][0])}–${kfmt(BANDS[k][1])}`);
const G9 = { cap: 967000, color: '#d9d6cc' }, G4 = { cap: 400000, color: C.claude }, G1 = { cap: 120000, color: '#86aaff' };
const TITLES = [
  { t0: T.A, t1: T.M - 0.2, icon: G9, title: 'Every request re-reads the whole conversation.', subs: [[T.A + 2.2, 'Cached reads are 95% cheaper, but you pay for them again on every request.']] },
  { t0: T.M, t1: T.B - 0.2, title: 'How each request is priced.', subs: [[T.M + 0.6, 'Opus 5.5, per million tokens: cached $0.20 · new $8 · output $20.']] },
  { t0: T.B, t1: T.C - 0.2, icon: G9, title: 'Auto-compact swaps it for a short summary.', subs: [[T.B + 1.2, 'Each compaction costs about $0.80–0.95 and ~100 s, then requests start cheap again.']] },
  { t0: T.C, t1: T.D - 0.2, icon: G4, title: 'Compact at 400k, and you skip the most expensive requests.', subs: [[T.C + 1.6, 'The green area is what you save.']] },
  { t0: T.D, t1: T.E - 0.2, icon: G1, title: 'Compact too early, and the compactions take over.', subs: [[T.D + 1.2, `120k compacts ${L120.spikes.length} times for the same work.`]] },
  { t0: T.E, t1: T.E + 3.4, title: 'Add it all up.', subs: [[T.E + 0.5, 'Total spent on the same work: 2M tokens, ~800 requests.']] },
  { t0: T.E + 3.6, t1: T.F - 0.2, icon: G4, title: 'The middle setting spends the least.', subs: [[T.E + 4.4, 'Too late or too early, both cost more.']] },
  { t0: T.F, t1: T.G - 0.2, title: 'Try every setting, and the totals form a U.', subs: [[T.F + 5.6, 'The bottom of the U is the sweet spot.']] },
  { t0: T.G, t1: T.S - 0.2, typed: true, title: 'Where the sweet spot sits, by kind of request.', subs: [[T.G + 0.8, `My own mix of requests: compact around ${rng('small')}.`], ...TYPES.map(ty => [ty.t, ty.key === 'subagents' ? `Subagents: keep it above ${kfmt(BANDS.subagents[0])}.` : `${ty.name[0].toUpperCase() + ty.name.slice(1)}: compact around ${rng(ty.key)}.`])] },
  { t0: T.S, t1: T.H - 0.2, title: 'Where to compact, by kind of work.', subs: [[T.S + 1.0, 'Modelled on 66,900 requests from my own Claude Code sessions.']] },
  { t0: T.H, t1: T.end, title: 'Find your sweet spot.', subs: [[T.H + 1.0, 'For most long sessions, the new 400k default is close.']], big: true },
];
TITLES.forEach(tt => ev(tt.t0, 'msg'));

// ---------------------------------------------------------------- plot geometry
const PX0 = 250, PX1 = 1540, PTOP = 300, PBASE = 920;
const PH = PBASE - PTOP;
const xReq = i => PX0 + (i / (N - 1)) * (PX1 - PX0);
let REQMAX = 0.3; // dollars at the top of the per-request axis; widens to $1.00 when the first compaction lands
const yReq = u => PBASE - (usd(u) / REQMAX) * PH;
const zoomReq = t => E.io3(inv(T.B, T.B + 0.9, t));
const YC = 170; // dollars at the top of the total-cost axis
const yCum = u => PBASE - (usd(u) / YC) * PH;
const capX = cap => PX0 + (Math.log(cap / 1e5) / Math.log(10)) * (PX1 - PX0);
const xCap = X => 1e5 * Math.pow(10, (X - PX0) / (PX1 - PX0));
const RLO = 0.8, RHI = 2.2;
const yRel = r => PBASE - ((r - RLO) / (RHI - RLO)) * PH;

const prog = (l, t) => {
  if (l === L967) return t < T.B ? A_STOP * E.io2(inv(...T.Ad, t)) : A_STOP + (N - 1 - A_STOP) * E.io2(inv(...T.Bd, t));
  if (l === L400) return (N - 1) * E.io2(inv(...T.Cd, t));
  return (N - 1) * E.io2(inv(...T.Dd, t));
};
const tOfProg = (l, i) => { let a = 0, b = T.E; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; prog(l, m) < i ? (a = m) : (b = m); } return (a + b) / 2; };
LINES.forEach((l, li) => { l.spikeT = l.spikes.map(s => tOfProg(l, s.i)); l.doneT = tOfProg(l, N - 1); l.spikeT.forEach((t, j) => { if (li < 2 || j % 3 === 0) ev(t, li < 2 ? 'stamp' : 'blip', li < 2 ? 0.8 : 0.5); }); });
for (let t = T.Ad[0]; t < T.Dd[1]; t += 0.11) if (t < T.Ad[1] || (t > T.Bd[0] && t < T.Bd[1]) || (t > T.Cd[0] && t < T.Cd[1]) || (t > T.Dd[0] && t < T.Dd[1])) ev(t, 'tick', 0.35);

const kCum = t => E.io3(inv(T.E + 0.4, T.E + 2.6, t));
const kU = t => E.io3(inv(T.F + 0.4, T.F + 2.4, t));
const kRel = t => E.io3(inv(T.G + 0.4, T.G + 2.0, t));
ev(T.E + 0.4, 'morph'); ev(T.F + 0.4, 'whoosh'); ev(T.G + 0.4, 'morph');

const UDRAW = [T.F + 2.4, T.F + 4.0];
const SMIN = minOf(CURVES.small)[1];
const yU = (X, t) => { const v = curveAt(CURVES.small, xCap(clamp(X, PX0, PX1))); return lerp(yCum(v), yRel(v / SMIN), kRel(t)); };
const DROP = T.F + 4.6;
const TRACK = slideTrack({ t0: DROP, t1: T.G, x0: capX(128000), y0: PTOP - 140, yAt: X => yU(X, DROP), xMin: PX0 + 24, xMax: PX1 - 24, g: 2400, damp: 1.35 });
if (TRACK.landT) ev(TRACK.landT, 'land');
TRACK.bounces.slice(0, 4).forEach((t, i) => ev(t, 'boing', 1 / (1 + i)));
ev(UDRAW[0], 'draw'); LINES.forEach((_, i) => ev(T.F + 1.6 + i * 0.2, 'plink', i));

// ---------------------------------------------------------------- helpers
function polyline(x, pts, color, w, a = 1) {
  if (pts.length < 2 || a <= 0) return;
  x.save(); x.globalAlpha *= a; x.beginPath(); pts.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y)));
  x.strokeStyle = color; x.lineWidth = w; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); x.restore();
}
const tint = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const label = (x, s, X, Y, color, size = 24, align = 'left', weight = 500) => text(x, s, X, Y, F.sans(size, weight), color, align);
function pill(x, s, X, Y, color, size = 22) {
  x.font = F.sans(size, 600); const w = x.measureText(s).width + 36;
  rr(x, X - w / 2, Y - size - 8, w, size + 22, (size + 22) / 2); x.fillStyle = 'rgba(20,20,19,0.9)'; x.fill(); x.strokeStyle = color; x.lineWidth = 1.5; x.stroke();
  text(x, s, X, Y + 2, F.sans(size, 600), color, 'center');
}
function linePts(l, t, upto) {
  const kc = kCum(t), pts = [], n = Math.floor(upto);
  for (let i = 0; i <= n; i += 2) pts.push([xReq(i), lerp(yReq(l.req[i]), yCum(l.cum[i]), kc)]);
  const i0 = Math.min(N - 1, n), f = upto - i0, i1 = Math.min(N - 1, i0 + 1);
  pts.push([xReq(Math.min(N - 1, upto)), lerp(yReq(lerp(l.req[i0], l.req[i1], f)), yCum(lerp(l.cum[i0], l.cum[i1], f)), kc)]);
  return pts;
}
const headY = (l, t, p) => { const i0 = Math.floor(p), f = p - i0, i1 = Math.min(N - 1, i0 + 1); return lerp(yReq(lerp(l.req[i0], l.req[i1], f)), yCum(lerp(l.cum[i0], l.cum[i1], f)), kCum(t)); };

const MINS = Object.fromEntries(Object.keys(CURVES).map(k => [k, minOf(CURVES[k])[1]]));
const niceStep = span => { const raw = span / 5; for (const st of [5, 10, 20, 25, 50, 100]) if (st >= raw) return st; return 100; };
function dollarTicks(k) { const m = usd(MINS[k]), lo = RLO * m, hi = RHI * m, st = niceStep(hi - lo); const v = []; for (let d = Math.ceil(lo / st) * st; d <= hi; d += st) v.push(d); return v; }
function axes(x, t) {
  const a = E.out3(inv(0.2, 1.0, t)) * (1 - 0.6 * E.io2(inv(T.H + 1.0, T.H + 2.0, t)));
  x.save(); x.globalAlpha = a;
  x.fillStyle = '#3a3a35'; x.fillRect(PX0, PBASE, PX1 - PX0, 2); x.fillRect(PX0, PTOP - 30, 2, PH + 30);
  const kc = kCum(t), ku = kU(t), kr = kRel(t), ks = kSum(t), z = zoomReq(t);
  const tick = (y, s, aa) => { if (aa <= 0.01 || y < PTOP - 34 || y > PBASE + 1) return; x.save(); x.globalAlpha *= aa; x.fillStyle = '#2c2c29'; x.fillRect(PX0 + 2, y, PX1 - PX0, 1); text(x, s, PX0 - 16, y + 8, F.mono(24, 500), '#d2cfc5', 'right'); x.restore(); };
  const yV = v => PBASE - (v / REQMAX) * PH;
  [0.05, 0.1, 0.15, 0.2, 0.25, 0.3].forEach(v => tick(yV(v), '$' + v.toFixed(2), (1 - inv(0, 0.3, z)) * (1 - kc)));
  [0.25, 0.5, 0.75, 1.0].forEach(v => tick(yV(v), '$' + v.toFixed(2), inv(0.55, 1, z) * (1 - inv(0, 0.4, kc))));
  [25, 50, 75, 100, 125, 150].forEach(v => tick(yCum(v / USD), '$' + v, inv(0.6, 1, kc) * (1 - inv(0, 0.35, kr))));
  // per-kind scale: real dollars for the curve on screen
  const owners = [['small', T.G, TYPES[0].t], ...TYPES.map((ty, i) => [ty.key, ty.t, TYPES[i + 1]?.t ?? T.S])];
  owners.forEach(([k, t0, t1]) => {
    const w = (k === 'small' ? inv(0.65, 1, kr) : E.out3(inv(t0, t0 + 0.35, t))) * (1 - E.io2(inv(t1 - 0.05, t1 + 0.3, t))) * (1 - ks);
    if (w <= 0.01) return;
    dollarTicks(k).forEach(v => { const u = v / USD, y = k === 'small' ? lerp(yCum(u), yRel(u / MINS.small), kr) : yRel(u / MINS[k]); tick(y, '$' + v, w); });
  });
  [['cost of each request', 1 - inv(0, 0.4, kc)], ['total spent', inv(0.6, 1, kc) * (1 - inv(0, 0.35, kr))], ['total cost of the same work', inv(0.65, 1, kr) * (1 - ks)]].forEach(([s, aa]) => { if (aa <= 0.01) return; x.save(); x.globalAlpha *= aa; x.translate(PX0 - 120, (PTOP + PBASE) / 2); x.rotate(-Math.PI / 2); text(x, s, 0, 0, F.sans(23, 500), '#a9a69c', 'center'); x.restore(); });
  x.save(); x.globalAlpha *= 1 - ku;
  [0, 200, 400, 600, 800].forEach(v => text(x, String(v), xReq(Math.min(N - 1, v)), PBASE + 38, F.mono(22), C.text2, 'center'));
  text(x, 'requests in one long session  →', PX1, PBASE + 80, F.sans(22), C.text3, 'right');
  x.restore();
  x.save(); x.globalAlpha *= ku;
  [[100000, '100k'], [200000, '200k'], [400000, '400k'], [600000, '600k'], [1000000, '1M']].forEach(([c, s]) => text(x, s, capX(c), PBASE + 38, F.mono(22), C.text2, 'center'));
  text(x, 'auto-compact at  →', PX1, PBASE + 80, F.sans(22), C.text3, 'right');
  x.restore();
  x.restore();
}

function titles(x, t) {
  for (const tt of TITLES) {
    if (t < tt.t0 || t > tt.t1) continue;
    const a = Math.min(E.out3(inv(tt.t0, tt.t0 + 0.35, t)), 1 - E.in2(inv(tt.t1 - 0.35, tt.t1, t)));
    x.save(); x.globalAlpha = a; x.translate(0, (1 - a) * 10);
    const size = tt.big ? 64 : 46;
    const at = tt.typed ? activeType(t) : null;
    if (at) ICONS[at.key](x, PX0 - 80, 108, 44, at.color);
    else if (tt.icon) iconGauge(x, PX0 - 92, 110, 56, tt.icon.color, tt.icon.cap / 1e6);
    else clawd(x, PX0 - 70, 120, 2.6, { shadow: false, blink: blinkAt(t, 3) });
    text(x, tt.title.slice(0, Math.floor((t - tt.t0) * 70)), PX0 - 20, 124, F.sans(size, 600), '#f2f0e8');
    let sub = null; for (const [st, s] of tt.subs) if (t >= st) sub = [st, s];
    if (sub) { x.globalAlpha = a * E.out3(inv(sub[0], sub[0] + 0.3, t)); text(x, sub[1].slice(0, Math.floor((t - sub[0]) * 70)), PX0 - 20, 124 + (tt.big ? 66 : 56), F.sans(30), C.text2); }
    x.restore();
  }
}

// ---------------------------------------------------------------- beats A-E: per-request cost, then running totals
function drawLines(x, t) {
  if (t > T.F + 2.6) return;
  const fadeU = 1 - kU(t), kc = kCum(t);
  // what each request pays for (under the old-default line)
  const bandA = E.out3(inv(3.6, 4.6, t)) * (1 - E.io2(inv(T.C, T.C + 0.8, t)));
  if (bandA > 0) {
    const n = Math.floor(prog(L967, t)), n2 = n - (n % 2);
    x.save(); x.globalAlpha = bandA * 0.5;
    x.beginPath(); x.moveTo(xReq(0), PBASE); for (let i = 0; i <= n2; i += 2) x.lineTo(xReq(i), yReq(L967.nw[i])); x.lineTo(xReq(n2), PBASE); x.closePath(); x.fillStyle = 'rgba(91,141,239,0.6)'; x.fill();
    x.beginPath(); for (let i = 0; i <= n2; i += 2) x.lineTo(xReq(i), yReq(L967.nw[i])); for (let i = n2; i >= 0; i -= 2) x.lineTo(xReq(i), yReq(L967.req[i])); x.closePath(); x.fillStyle = 'rgba(160,158,150,0.55)'; x.fill();
    x.restore();
    const li = Math.min(n, A_STOP - 10);
    if (li > 220) {
      x.save(); x.globalAlpha = bandA * E.out3(inv(4.4, 5.2, t));
      const lx = xReq(li * 0.62), i = Math.floor(li * 0.62);
      label(x, 'cached re-read', lx, (yReq(L967.nw[i]) + yReq(L967.req[i])) / 2 + 8, '#e2e0d8', 23, 'center', 600);
      label(x, 'new + reply', lx, (yReq(L967.nw[i]) + PBASE) / 2 + 8, '#d3defc', 23, 'center', 600);
      x.restore();
    }
  }
  // what 400k saves
  const gA = E.out3(inv(T.Cd[0] + 0.5, T.Cd[0] + 1.5, t)) * (1 - E.io2(inv(T.D, T.D + 0.8, t)));
  if (gA > 0) {
    const n = Math.floor(prog(L400, t)), w = (PX1 - PX0) / (N - 1) + 0.6;
    x.save(); x.globalAlpha = gA; x.fillStyle = 'rgba(71,177,129,0.3)';
    for (let i = 0; i <= n; i++) { const a = L967.req[i], b = L400.req[i]; if (a > b) x.fillRect(xReq(i), yReq(a), w, yReq(b) - yReq(a)); }
    x.restore();
  }
  LINES.forEach(l => {
    const p = prog(l, t); if (p <= 0) return;
    let a = fadeU;
    if (l === L967 && t > T.C && t < T.E) a *= 1 - 0.55 * E.io2(inv(T.C, T.C + 0.8, t));
    if (l === L400 && t > T.D && t < T.E) a *= 1 - 0.45 * E.io2(inv(T.D, T.D + 0.8, t));
    if (t > T.E) a = fadeU;
    // soft fill under the line being drawn
    const fillA = l === L400 ? E.out3(inv(T.Cd[0], T.Cd[0] + 0.6, t)) * (1 - E.io2(inv(T.D, T.D + 0.6, t))) : l === L120 ? E.out3(inv(T.Dd[0], T.Dd[0] + 0.6, t)) * (1 - E.io2(inv(T.E, T.E + 0.6, t))) : 0;
    if (fillA > 0) {
      const pts = linePts(l, t, p), gr = x.createLinearGradient(0, PTOP, 0, PBASE); gr.addColorStop(0, tint(l.color, 0.22)); gr.addColorStop(1, tint(l.color, 0.03));
      x.save(); x.globalAlpha = fillA * a; x.beginPath(); x.moveTo(pts[0][0], PBASE); pts.forEach(([X, Y]) => x.lineTo(X, Y)); x.lineTo(pts[pts.length - 1][0], PBASE); x.closePath(); x.fillStyle = gr; x.fill(); x.restore();
    }
    // compactions: a solid column from $0 to the compaction's real cost, split like the pricing breakdown
    const sa = a * (1 - kc) * (l !== L120 ? 1 - 0.7 * E.io2(inv(T.D, T.D + 0.6, t)) : 1);
    if (sa > 0) {
      const labA = l !== L120 ? 1 - E.io2(inv(T.D, T.D + 0.5, t)) : 1, w = l === L120 ? 7 : 26;
      l.spikes.forEach((s, j) => {
        if (s.i > p) return;
        const g = E.out3(inv(l.spikeT[j], l.spikeT[j] + 0.45, t));
        const X = xReq(s.i), top = PBASE - (PBASE - yReq(s.u)) * g;
        x.save(); x.globalAlpha = sa;
        rr(x, X - w / 2, top, w, PBASE - top, Math.min(w / 2, 8)); x.clip();
        let y = PBASE;
        s.parts.forEach((v, k) => { const h = (PBASE - yReq(v)) * g; x.fillStyle = ['#a3a19a', C.amber, C.neu][k]; x.fillRect(X - w / 2, y - h, w, h + 0.5); y -= h; });
        x.restore();
        if (l !== L120) {
          x.save(); x.globalAlpha = sa; x.strokeStyle = '#121211'; x.lineWidth = 2; rr(x, X - w / 2, top, w, PBASE - top, 8); x.stroke(); x.restore();
          x.save(); x.globalAlpha = sa * g * labA; pill(x, money(s.u), X, top - 16, l === L400 ? C.claude : '#e6e3da', 20); x.restore();
        } else if (j === 0) { x.save(); x.globalAlpha = sa * g; pill(x, `${money(s.u)} each, ${L120.spikes.length} times`, X + 130, top - 16, l.color, 20); x.restore(); }
      });
    }
    polyline(x, linePts(l, t, p), l.color, l === L400 ? 4.5 : 3.5, a);
  });
  // labels at the line ends
  const ends = LINES.map(l => ({ l, y: lerp(yReq(l.req[N - 1]), yCum(l.cum[N - 1]), kc), a: inv(l.doneT - 0.2, l.doneT + 0.4, t) * fadeU }));
  ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + (kc > 0.5 ? 70 : 34));
  ends.forEach(({ l, y, a }) => {
    if (a <= 0) return;
    x.save(); x.globalAlpha = a * (l === L967 && t > T.C && t < T.E ? 0.6 : 1);
    iconGauge(x, PX1 + 44, y + 1, 34, l.color, l.cap / 1e6);
    label(x, l.name, PX1 + 74, y + 8, l.color, 22, 'left', 600);
    const ma = E.out3(inv(T.E + 2.0, T.E + 2.8, t));
    if (ma > 0) { x.globalAlpha *= ma; text(x, '$' + usd(l.final).toFixed(0), PX1 + 74, y + 44, F.mono(30, 600), l.color); }
    x.restore();
  });
  const ht = Math.sin(Math.PI * inv(T.Ad[1] - 0.2, T.M + 0.8, t));
  if (ht > 0) { const i = A_STOP, ctx = L967.r.turns[i].ctx0; x.save(); x.globalAlpha = ht; pill(x, `${Math.round(ctx / 1000)}k of context → ${money(L967.req[i])} per request`, xReq(i) - 60, yReq(L967.req[i]) - 76, '#d9d6cc', 22); x.restore(); }
  const wa = E.out3(inv(T.E + 3.6, T.E + 4.4, t)) * fadeU;
  if (wa > 0) { x.save(); x.globalAlpha = wa; const y = yCum(L400.cum[N - 1]); x.strokeStyle = C.summary; x.lineWidth = 2; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(PX0, y); x.lineTo(PX1, y); x.stroke(); x.setLineDash([]); x.restore(); }
}

function lineClawd(x, t) {
  if (t < T.Ad[0] || t > T.F + 0.6) return;
  const l = t < T.C - 0.2 ? L967 : t < T.D - 0.2 ? L400 : t < T.E ? L120 : L400;
  const p = t >= T.E ? N - 1 : prog(l, t);
  let X = xReq(p), Y = headY(l, t, p), jump = 0;
  const hopFrom = (t0, t1, lFrom) => { const k = inv(t0, t1, t); if (k > 0 && k < 1) { X = lerp(xReq(N - 1), xReq(0), E.io2(k)); Y = lerp(headY(lFrom, t, N - 1), headY(l, t, 0), E.io2(k)); jump = Math.sin(Math.PI * k) * 170; } };
  if (t >= T.C - 0.2 && t < T.Cd[0]) hopFrom(T.C - 0.2, T.Cd[0], L967);
  if (t >= T.D - 0.2 && t < T.Dd[0]) hopFrom(T.D - 0.2, T.Dd[0], L400);
  const pa = Math.max(0, p - 6), pb = Math.min(N - 1, p + 6);
  const slope = (headY(l, t, pb) - headY(l, t, pa)) / (xReq(pb) - xReq(pa) || 1);
  let hop = 0; for (const st of l.spikeT) { const k = inv(st - 0.05, st + 0.3, t); if (k > 0 && k < 1) hop = Math.max(hop, Math.sin(Math.PI * k) * (l === L120 ? 20 : 64)); }
  const moving = (t > T.Ad[0] && t < T.Ad[1]) || (t > T.Bd[0] && t < T.Bd[1]) || (t > T.Cd[0] && t < T.Cd[1]) || (t > T.Dd[0] && t < T.Dd[1]);
  if (t >= T.E) { X = xReq(N - 1); Y = lerp(headY(L400, t, N - 1), yCum(L400.cum[N - 1]), kCum(t)); }
  clawd(x, X, Y - 3 - jump - hop, 4.2, { tilt: jump || t >= T.E ? 0 : Math.atan(slope) * 0.8, walk: moving ? 1 : 0, phase: t * 7, armsUp: jump || hop > 10 ? 1 : 0, blink: blinkAt(t, 1), happy: t > T.E + 4 ? 1 : 0, alpha: 1 - E.io2(inv(T.F, T.F + 0.6, t)) });
}

// ---------------------------------------------------------------- beats F-G: the U, then one curve per kind of request
const relY = (k, X) => yRel(curveAt(CURVES[k], xCap(clamp(X, PX0, PX1))) / minOf(CURVES[k])[1]);
const activeType = t => { if (t < TYPES[0].t || t >= T.S) return null; let a = null; for (const ty of TYPES) if (t >= ty.t) a = ty; return a; };
const kSum = t => E.io3(inv(T.S, T.S + 1.0, t));
TYPES.forEach(ty => { ev(ty.t, 'draw'); ev(ty.t + 0.2, 'hop'); });
ev(T.S + 0.2, 'morph'); ev(T.H + 0.6, 'chime');
const ROWS = [{ key: 'small', name: 'my own mix', color: C.claude }, ...TYPES.map(ty => ({ key: ty.key, name: ty.name, color: ty.color }))];
const rowY = i => PTOP + 30 + i * 76;
function drawU(x, t) {
  if (t < T.F) return;
  const ku = kU(t), kr = kRel(t), act = activeType(t), ks = kSum(t);
  const fadeAll = 1 - ks;
  LINES.forEach(l => {
    const X = lerp(PX1, capX(l.cap), ku), Y = lerp(yCum(l.final), yRel(l.final / SMIN), kr), a = 1 - E.io2(inv(T.G + 1.6, T.G + 2.4, t));
    if (a <= 0) return;
    x.save(); x.globalAlpha = a; x.beginPath(); x.arc(X, Y, 10, 0, Math.PI * 2); x.fillStyle = l.color; x.fill(); x.lineWidth = 3; x.strokeStyle = '#121211'; x.stroke();
    if (ku > 0.9) text(x, '$' + usd(l.final).toFixed(0), X + (l === L120 ? 18 : 0), Y - 22, F.mono(22, 600), l.color, l === L120 ? 'left' : 'center');
    x.restore();
  });
  const d = E.io2(inv(...UDRAW, t));
  if (d > 0 && fadeAll > 0) {
    const pts = []; for (let X = PX0; X <= PX1; X += 4) pts.push([X, yU(X, t)]);
    x.save(); x.globalAlpha = fadeAll; x.beginPath(); x.rect(PX0, PTOP - 60, (PX1 - PX0) * d, PH + 60); x.clip();
    polyline(x, pts, C.claude, 5, 1 - E.io2(inv(TYPES[0].t - 0.1, TYPES[0].t + 0.3, t)));
    x.restore();
    const aa = E.out3(inv(UDRAW[1], UDRAW[1] + 0.8, t)) * (1 - E.io2(inv(T.G, T.G + 0.6, t)));
    if (aa > 0) {
      x.save(); x.globalAlpha = aa; x.strokeStyle = C.amber; x.lineWidth = 2;
      const lx = capX(150000), ly = yU(lx, t); label(x, 'too early: compaction spikes', lx + 36, ly - 42, C.amber, 24); x.beginPath(); x.moveTo(lx + 30, ly - 36); x.lineTo(lx + 6, ly - 8); x.stroke();
      const rx = capX(820000), ry = yU(rx, t); label(x, 'too late: re-reading a big context', rx + 30, ry - 74, C.amber, 24, 'right'); x.beginPath(); x.moveTo(rx - 4, ry - 64); x.lineTo(rx, ry - 12); x.stroke();
      x.restore();
    }
  }
  // sweet spot of the measured mix
  const sb = E.out3(inv(DROP + 3.6, DROP + 4.4, t)) * (1 - E.io2(inv(TYPES[0].t, TYPES[0].t + 0.5, t)));
  if (sb > 0) { const [b0, b1, bm] = BANDS.small; x.save(); x.globalAlpha = sb; x.fillStyle = 'rgba(71,177,129,0.14)'; x.fillRect(capX(b0), PTOP - 30, capX(b1) - capX(b0), PH + 30); pill(x, 'sweet spot', capX(bm), yU(capX(bm), t) - 96, C.summary, 23); x.restore(); }
  // one curve per kind of request, on its own dollar scale
  TYPES.forEach((ty, ti) => {
    const t1 = TYPES[ti + 1]?.t ?? T.S, wa = E.out3(inv(ty.t, ty.t + 0.3, t)) * (1 - E.io2(inv(t1 - 0.05, t1 + 0.3, t))) * fadeAll;
    if (wa <= 0) return;
    const dd = E.io2(inv(ty.t, ty.t + 0.8, t)), pts = []; for (let X = PX0; X <= PX1; X += 4) pts.push([X, relY(ty.key, X)]);
    const [b0, b1, bm] = BANDS[ty.key], k = E.out3(inv(ty.t + 0.5, ty.t + 1.0, t));
    x.save(); x.globalAlpha = wa * k; x.fillStyle = 'rgba(71,177,129,0.13)'; x.fillRect(capX(b0), PTOP - 30, capX(b1) - capX(b0), PH + 30); x.restore();
    x.save(); x.globalAlpha = wa; x.beginPath(); x.rect(PX0, PTOP - 60, (PX1 - PX0) * dd, PH + 60); x.clip();
    polyline(x, pts, ty.color, 5, 1); x.restore();
    x.save(); x.globalAlpha = wa * k;
    const mx = capX(bm), my = relY(ty.key, mx);
    x.fillStyle = ty.color; x.beginPath(); x.arc(mx, my, 8, 0, Math.PI * 2); x.fill();
    text(x, 'best ' + money(MINS[ty.key], 0), mx, my + 46, F.mono(22, 600), ty.color, 'center');
    ICONS[ty.key](x, PX1 + 40, relY(ty.key, PX1), 30, ty.color);
    label(x, ty.name, PX1 + 66, relY(ty.key, PX1) + 8, ty.color, 23, 'left', 600);
    x.restore();
  });
  // what this kind of work looks like, with its measured numbers
  { const ty = activeType(t); if (ty && fadeAll > 0) fingerprint(x, ty, t, E.out3(inv(ty.t, ty.t + 0.4, t)) * fadeAll); }
  // summary: where to compact, by kind of work
  if (ks > 0) {
    x.save();
    const x400 = capX(400000), x967 = capX(967000);
    x.globalAlpha = ks * (1 - 0.5 * E.io2(inv(T.H + 1.0, T.H + 2.0, t)));
    x.setLineDash([7, 7]); x.lineWidth = 2;
    x.strokeStyle = C.claude; x.beginPath(); x.moveTo(x400, PTOP - 30); x.lineTo(x400, PBASE); x.stroke();
    x.strokeStyle = '#8f8d86'; x.beginPath(); x.moveTo(x967, PTOP - 30); x.lineTo(x967, PBASE); x.stroke(); x.setLineDash([]);
    text(x, 'new default', x400, PTOP - 40, F.sans(19, 600), C.claude, 'center');
    text(x, 'old default', x967, PTOP - 40, F.sans(19, 600), '#a9a69c', 'center');
    ROWS.forEach((r, i) => {
      const k = E.out3(inv(T.S + 0.4 + i * 0.18, T.S + 1.0 + i * 0.18, t)); if (k <= 0) return;
      const [b0, b1, bm] = BANDS[r.key], y = rowY(i), x0 = capX(b0), x1 = capX(b1);
      x.save(); x.globalAlpha *= k;
      if (i % 2 === 0) { x.save(); x.globalAlpha *= 0.5; x.fillStyle = 'rgba(255,255,255,0.045)'; x.fillRect(PX0 + 4, y - 27, PX1 - PX0 - 4, 76); x.restore(); }
      ICONS[r.key](x, PX0 + 32, y + 11, 28, r.color);
      text(x, r.name, PX0 + 58, y + 19, F.sans(22, 600), r.color);
      rr(x, x0, y, Math.max(16, (x1 - x0) * k), 22, 11); x.fillStyle = r.color; x.globalAlpha *= 0.85; x.fill();
      if (r.key === 'subagents') { x.beginPath(); x.moveTo(x1 + 6, y - 2); x.lineTo(x1 + 22, y + 11); x.lineTo(x1 + 6, y + 24); x.fill(); }
      x.globalAlpha = k * ks; text(x, rng(r.key), Math.min(x1, PX1) + (r.key === 'subagents' ? 34 : 14), y + 18, F.mono(19), C.text2);
      x.restore();
    });
    x.restore();
  }
  // Clawd: slides into the U, then hops to each kind of request's best point, then sits on its row
  if (t >= DROP) {
    let X, Y, tilt = 0, walk = 0, armsUp = 0, happy = 0, squash = 0;
    if (t < T.G) {
      const s = TRACK.at(t), sp = Math.abs(s.vx); X = s.x; Y = s.y; tilt = s.air ? 0 : Math.atan(s.slope); walk = sp > 25 ? clamp(sp / 300) : 0; armsUp = s.air ? 1 : clamp(sp / 500); happy = sp < 25 && t > DROP + 4 ? 1 : 0;
      if (TRACK.landT && t > TRACK.landT) squash = 0.35 * (1 - inv(TRACK.landT, TRACK.landT + 0.25, t));
    } else {
      const stops = [{ t: T.G, X: TRACK.at(T.G - 0.01).x, y: X0 => yU(X0, t) }, ...TYPES.map(ty => ({ t: ty.t + 0.2, X: capX(ty.key === 'subagents' ? 560000 : BANDS[ty.key][2]), y: X0 => relY(ty.key, X0) })), { t: T.S + 0.6, X: capX(BANDS.small[2]), y: () => rowY(0) }];
      let cur = stops[0]; X = cur.X; Y = cur.y(X); happy = 1;
      for (let i = 1; i < stops.length; i++) {
        const st = stops[i], kk = inv(st.t, st.t + 0.6, t);
        if (kk <= 0) break;
        if (kk >= 1) { cur = st; X = st.X; Y = st.y(X); happy = 1; continue; }
        X = lerp(cur.X, st.X, E.io2(kk)); Y = lerp(cur.y(cur.X), st.y(st.X), E.io2(kk)) - Math.sin(Math.PI * kk) * 140; armsUp = 1; happy = 0; break;
      }
    }
    clawd(x, X, Y - 3, 5, { tilt, walk, phase: t * 7, armsUp, happy, squash, blink: blinkAt(t, 4) });
  }
}

// a card above the plot: how this kind of request fills the context, at its measured sizes
function fingerprint(x, ty, t, a) {
  if (a <= 0) return;
  const X = 1250, Y = 56, Wd = 630, Hh = 190, sx = X + 26, sw = Wd - 52, win = 300000, k = (t - ty.t) * 1.0;
  x.save(); x.globalAlpha = a;
  rr(x, X, Y, Wd, Hh, 20); x.fillStyle = 'rgba(30,30,28,0.96)'; x.fill(); x.strokeStyle = tint(ty.color, 0.55); x.lineWidth = 1.5; x.stroke();
  ICONS[ty.key](x, X + 44, Y + 40, 34, ty.color);
  text(x, ty.name, X + 76, Y + 50, F.sans(26, 600), ty.color);
  const strip = (yy, base, fill, flash = 0) => {
    rr(x, sx, yy, sw, 22, 11); x.fillStyle = '#2b2b29'; x.fill();
    rr(x, sx, yy, (sw * base) / win, 22, 6); x.fillStyle = C.sys; x.fill();
    let px = sx + (sw * base) / win + 2, n = 0;
    while (px < sx + (sw * Math.min(win, base + fill)) / win - 1 && n < 400) { const w = Math.max(1.5, (sw * ty.step) / win - 1.5); x.fillStyle = n % 2 ? C.cached : '#6c6b67'; x.fillRect(px, yy + 2, Math.min(w, sx + sw - px - 2), 18); px += w + 1.5; n++; }
    if (flash > 0) { x.save(); x.globalAlpha *= flash; rr(x, sx, yy, (sw * Math.min(win, base + fill)) / win, 22, 6); x.fillStyle = '#f07a6e'; x.fill(); x.restore(); }
  };
  const grow = (k % 3.2) / 3.2;
  if (ty.key === 'subagents') { [102000, 189000, 312000].forEach((run, i) => { const kk = clamp((k - i * 0.5) / 1.6); if (kk > 0) strip(Y + 72 + i * 27, 66000, run * E.out2(kk)); }); }
  else if (ty.key === 'breaks') { const fl = Math.max(0, Math.sin(Math.PI * clamp((grow - 0.7) / 0.25))); strip(Y + 86, S.base, 230000 * grow, fl); if (fl > 0.1) { x.save(); x.globalAlpha *= fl; text(x, 'cache expired: rewrite all at 2×', sx + sw - 4, Y + 80, F.sans(18, 600), '#f07a6e', 'right'); x.restore(); } }
  else strip(Y + 86, ty.key === 'setup' ? 86000 : S.base, 230000 * grow);
  text(x, ty.stats, sx, Y + Hh - 26, F.sans(20), C.text2);
  x.restore();
}

// ---------------------------------------------------------------- the pricing sequence
const R0 = L967.r.turns[A_STOP], CP = L967.r.turns[L967.spikes[0].i].compact;
const kt = n => Math.round(n / 1000) + 'k';
const MATH = [
  { y: 352, head: `One request at ${kt(R0.ctx0)} of context`, rows: [
    [R0.ctx0, '#9a9891', `${kt(R0.ctx0)} context`, '$0.20 / M', 'cached', R0.read],
    [R0.add, C.neu, `${(R0.add / 1000).toFixed(1)}k new input (tool results, your message)`, '$8 / M', 'new, written to cache', R0.write],
    [S.out, C.amber, `${(S.out / 1000).toFixed(1)}k Claude's reply (output)`, '$20 / M', 'output', R0.outc],
  ], total: R0.read + R0.write + R0.outc, unit: 'per request' },
  { y: 652, head: `One compaction at ${kt(CP.from)}`, rows: [
    [CP.from, '#9a9891', `${kt(CP.from)} context`, '$0.20 / M', 'read once more to summarise', CP.read],
    [S.summary, C.amber, `${S.summary / 1000}k summary`, '$20 / M', 'written as output', CP.out],
    [S.summary + S.attach, C.neu, `${(S.summary + S.attach) / 1000}k summary + files`, '$8 / M', 'cached again', CP.write],
  ], total: CP.cost, unit: 'per compaction, plus ~100 s' },
];
MATH.forEach((g, gi) => { const t0 = T.M + 0.6 + gi * 5.6; g.rows.forEach((_, ri) => { ev(t0 + 0.4 + ri * 1.0, 'pop'); }); ev(t0 + 3.6, 'stamp'); g.t0 = t0; });
function drawMath(x, t) {
  const fade = 1 - E.io2(inv(T.B - 0.9, T.B - 0.2, t)); if (fade <= 0) return;
  const BX = 300, BW = 560, PCX = 1010, RX = 1600;
  MATH.forEach((g, gi) => {
    const ga = E.out3(inv(g.t0, g.t0 + 0.4, t)) * fade; if (ga <= 0) return;
    x.save(); x.globalAlpha = ga;
    if (gi === 0) clawd(x, BX - 34, g.y + 2, 2.6, { shadow: false }); else iconGauge(x, BX - 36, g.y - 10, 34, '#d9d6cc', CP.from / 1e6);
    text(x, g.head, BX, g.y, F.sans(30, 600), '#f2f0e8');
    g.rows.forEach(([tok, col, lab, price, why, cost], ri) => {
      const t0 = g.t0 + 0.4 + ri * 1.0, k = E.out3(inv(t0, t0 + 0.5, t)); if (k <= 0) return;
      const y = g.y + 58 + ri * 56, w = Math.max(8, (tok / 967000) * BW) * k;
      x.save(); x.globalAlpha = ga * clamp(k * 3);
      rr(x, BX, y - 22, w, 32, 6); x.fillStyle = col; x.fill();
      const inside = w > 230;
      text(x, lab, inside ? BX + 14 : BX + w + 14, y + 2, F.sans(22, 600), inside ? '#141413' : '#e6e3da');
      const pk = E.back(clamp(inv(t0 + 0.35, t0 + 0.65, t)), 1.4);
      if (pk > 0) { x.globalAlpha = ga * clamp(pk); text(x, '×  ' + price, PCX, y + 2, F.mono(25, 600), '#f2f0e8'); text(x, why, PCX + 200, y + 2, F.sans(20), C.text3); }
      const rk = inv(t0 + 0.6, t0 + 1.0, t);
      if (rk > 0) { x.globalAlpha = ga * clamp(rk * 2); text(x, '= ' + money(cost * E.out2(rk), 2), RX, y + 2, F.mono(26, 600), col === '#9a9891' ? '#e6e3da' : col, 'right'); }
      x.restore();
    });
    const tk = inv(g.t0 + 3.5, g.t0 + 4.0, t);
    if (tk > 0) {
      const y = g.y + 58 + 3 * 56 + 6;
      x.fillStyle = '#4a4943'; x.fillRect(RX - 420 * E.out3(tk), y - 34, 420 * E.out3(tk), 2);
      x.globalAlpha = ga * clamp(tk * 2);
      text(x, money(g.total, 2), RX, y + 4, F.mono(34, 700), gi === 0 ? '#f2f0e8' : C.amber, 'right');
      text(x, g.unit, RX - 130, y + 2, F.sans(21), C.text2, 'right');
    }
    x.restore();
  });
}

let LAYER = null;
export const film = {
  duration: DURATION,
  draw(x, t) {
    REQMAX = lerp(0.3, 1.0, zoomReq(t));
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#171716'); g.addColorStop(1, '#0e0e0d'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const dim = E.io2(inv(T.M, T.M + 0.6, t)) * (1 - E.io2(inv(T.B - 0.9, T.B - 0.2, t)));
    if (dim > 0) {
      LAYER ??= new OffscreenCanvas(W, H); const g2 = LAYER.getContext('2d'); g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, W, H);
      axes(g2, t); drawLines(g2, t); lineClawd(g2, t);
      x.save(); x.globalAlpha = 1 - 0.86 * dim; x.drawImage(LAYER, 0, 0); x.restore();
      drawMath(x, t);
    } else { axes(x, t); drawLines(x, t); drawU(x, t); lineClawd(x, t); }
    titles(x, t);
    const f = Math.max(1 - inv(0, 0.6, t), inv(T.end - 1.0, T.end, t));
    if (f > 0) { x.fillStyle = `rgba(0,0,0,${f})`; x.fillRect(0, 0, W, H); }
  },
};
