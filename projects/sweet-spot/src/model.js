// Cost model the film animates. Units: multiples of the base input price per token
// (Opus 5.5: input $4/M -> cache read 0.05x, 1-hour cache write 2x, output 5x).
export const PRICE = { READ: 0.05, WRITE: 2, OUT: 5 };

// Parameters measured from the author's own Claude Code history (66,900 main-thread requests,
// 37 compactions, Dec 2026):
//   first request of a session ~47k tokens (system prompt, tools, CLAUDE.md, first message; p10-p90 41k-75k)
//   context grows ~2.5k per request (mean; median 1.4k, p90 5.7k), ~1.3k output tokens per request (mean)
//   a compaction leaves a ~22k summary (11k-38k) and the next request is ~85k (51k-129k): base + summary
//   + ~18k of re-attached files; the following requests refill faster for a while (re-reading files)
//   a compaction takes ~100 s (68-204 s)
// Request types, measured per request on the main thread (64,417 request-to-request steps; growth = context added
// after a request, attributed to the tools that request called; output = that request's output tokens):
//   shell commands 52.9% of requests, +2.2k, 1.32k out · reading files 18.6%, +3.3k, 0.42k out (89% contained an image)
//   browser / computer / simulator 10.4%, +1.4k, 0.57k out · writing files 4.1%, +7.1k, 6.87k out
// Cache rewrites in sessions that pass 400k (141 after a >55 min gap, 130 from edits, rewinds or tool changes,
//   1 model switch): none in half of them, one per 182 requests at p75, one per 90 at p90.
// Subagents (2,364 runs, 67% of all cost): start at ~66k, add 102k / 189k / 312k / 445k per run (p25/p50/p75/p90),
//   +3.2k and ~0.95k output per request. Session setup: first request p50 47k, p90 86k.
const MEASURED = { base: 47000, delta: 2500, out: 1300, summary: 22000, attach: 18000, reread: 15000 };
const COMMON = { ...MEASURED, start1: 120000, work1: 760000, laneWork: 2000000 };
export const WORKFLOWS = {
  small: { ...COMMON },                                    // my measured mix
  shell: { ...COMMON, delta: 2200, out: 1320 },
  read: { ...COMMON, delta: 3300, out: 420 },
  browser: { ...COMMON, delta: 1400, out: 570 },
  write: { ...COMMON, delta: 7100, out: 6870 },
  breaks: { ...COMMON, missEvery: 90 },                    // my break-heaviest 10% of long sessions
  subagents: { ...COMMON, base: 66000, delta: 3200, out: 950, runs: [102000, 189000, 312000, 445000] },
  setup: { ...COMMON, base: 86000 },                       // my heaviest 10% of session setups
};

// Replays `work` tokens of new context through one agent with auto-compact at `cap`, one record per request.
export function simulate({ cap, work, delta, out, base, summary, attach, reread, session = Infinity, handoff = 0, start = base, missEvery = 0, runs = null }) {
  const { READ, WRITE, OUT } = PRICE;
  let ctx = start, done = 0, total = 0, inSession = 0, debt = 0, run = 0;
  if (runs) session = runs[0];
  const turns = [];
  while (done < work) {
    let compact = null;
    if (inSession >= session) {
      if (runs) { run++; session = runs[run % runs.length]; }
      total += handoff * WRITE; ctx = base + handoff; inSession = 0;
      compact = { kind: 'session', cost: handoff * WRITE, from: 0, to: ctx };
    } else if (ctx + delta > cap) {
      // the summarising request re-reads the whole (cached) context and writes the summary as output;
      // the next request writes the summary and re-attached files into a fresh cache entry
      const read = ctx * READ, o = summary * OUT, w = (summary + attach) * WRITE;
      compact = { kind: 'compact', cost: read + o + w, read, out: o, write: w, from: ctx, to: base + summary + attach };
      total += compact.cost; ctx = base + summary + attach; debt = reread;
    }
    const extra = Math.min(debt, 3000); debt -= extra;
    const add = delta + extra;
    const miss = missEvery > 0 && (turns.length + 1) % missEvery === 0;
    const read = ctx * (miss ? WRITE : READ), write = add * WRITE, outc = out * OUT, ctx0 = ctx;
    ctx += add; done += delta; inSession += delta;
    total += read + write + outc;
    turns.push({ ctx0, ctx1: ctx, add, read, write, outc, compact, total, done, miss });
  }
  return { turns, total };
}

// Total for a cap, averaged over where the first compaction lands (removes stair-steps).
export function totalFor(cap, work, wf) {
  let s = 0; const N = 6;
  for (let i = 0; i < N; i++) s += simulate({ ...wf, cap: cap + (i / N) * wf.delta * 2, work }).total;
  return s / N;
}

export function curve(wf, work, lo = 105000, hi = 1000000, n = 80) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const cap = lo * Math.pow(hi / lo, i / n); pts.push([cap, totalFor(cap, work, wf)]); }
  return pts.map((p, i) => {
    let a = 0, w = 0;
    for (let j = -3; j <= 3; j++) { const q = pts[i + j]; if (!q) continue; const ww = 1 / (1 + Math.abs(j)); a += q[1] * ww; w += ww; }
    return [p[0], a / w];
  });
}
