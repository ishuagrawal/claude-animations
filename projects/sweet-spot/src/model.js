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
// Request types (main thread): 88% of requests add <5k (mean 1.6k: Bash, Read, Edit); 12% add 5-20k (mean 8.4k:
//   Write, big reads, screenshots, logs); 7% are long replies (>4k output, mean 8.5k); in sessions that reach 400k,
//   one request in ~250 follows a break long enough for the 1-hour cache to expire and rewrites the whole context.
const MEASURED = { base: 47000, delta: 2500, out: 1300, summary: 22000, attach: 18000, reread: 15000 };
const COMMON = { ...MEASURED, start1: 120000, work1: 760000, laneWork: 2000000 };
export const WORKFLOWS = {
  // one long session with the measured mix of requests
  small: { ...COMMON },
  // mostly small tool steps (Bash, Read, Edit)
  steps: { ...COMMON, delta: 1600, out: 900 },
  // mostly big tool outputs (screenshots, big files, logs)
  big: { ...COMMON, delta: 10000, out: 1500 },
  // mostly long replies (writing code or docs): big output, which also lands in context
  replies: { ...COMMON, delta: 8500, out: 8500 },
  // breaks longer than the cache lifetime (or a model switch): the whole context is rewritten at 2x
  breaks: { ...COMMON, missEvery: 60 },
  // the same work split into short sessions / subagents (~150k of work each)
  short: { ...COMMON, session: 150000, handoff: 6000 },
};

// Replays `work` tokens of new context through one agent with auto-compact at `cap`, one record per request.
export function simulate({ cap, work, delta, out, base, summary, attach, reread, session = Infinity, handoff = 0, start = base, missEvery = 0 }) {
  const { READ, WRITE, OUT } = PRICE;
  let ctx = start, done = 0, total = 0, inSession = 0, debt = 0;
  const turns = [];
  while (done < work) {
    let compact = null;
    if (inSession >= session) {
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
