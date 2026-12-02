// Deterministic slide of Clawd along a time-varying curve y(x, t) (screen space, y down).
// Precomputed once at a fixed step so every frame of the render is reproducible.
export function slideTrack({ t0, t1, x0, y0, yAt, xMin, xMax, g = 2600, damp = 1.6, dt = 1 / 240 }) {
  const out = [];
  let x = x0, y = y0, vx = 0, vy = 0, air = true, t = t0, landT = null, bounces = [];
  let lastSign = 0;
  while (t <= t1 + dt) {
    if (air) {
      vy += g * dt; y += vy * dt; x += vx * dt;
      const yc = yAt(x, t);
      if (y >= yc) {
        const sl = (yAt(x + 1, t) - yAt(x - 1, t)) / 2;
        vx = (vy * sl) / (1 + sl * sl) * 0.9;
        y = yc; air = false; landT = t;
      }
    } else {
      const sl = (yAt(x + 1, t) - yAt(x - 1, t)) / 2;
      const ax = (g * sl) / (1 + sl * sl) - damp * vx;
      vx += ax * dt; x += vx * dt;
      if (x < xMin) { x = xMin; vx = Math.abs(vx) * 0.3; }
      if (x > xMax) { x = xMax; vx = -Math.abs(vx) * 0.3; }
      y = yAt(x, t);
      const sg = Math.sign(vx);
      if (lastSign && sg && sg !== lastSign && Math.abs(ax) > 30) bounces.push(t);
      if (sg) lastSign = sg;
    }
    const sl = (yAt(x + 1, t) - yAt(x - 1, t)) / 2;
    out.push({ t, x, y, vx, air, slope: sl });
    t += dt;
  }
  return {
    landT, bounces,
    at(tq) {
      if (tq <= t0) return out[0];
      const i = Math.min(out.length - 1, Math.floor((tq - t0) / dt));
      return out[i];
    },
  };
}
