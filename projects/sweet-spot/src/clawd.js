// Clawd, drawn from the pixel grid of refs/claude-mascot.png:
// 12 x 8 units — body cols 2-9 rows 0-5, arms cols 0-1 / 10-11 rows 2-3, legs cols 2,4,7,9 rows 6-7, eyes row 1 cols 3,8.
import { C } from './core.js';
const LEGS = [2, 4, 7, 9];

// (cx, by) = bottom centre (feet). u = pixel unit.
export function clawd(x, cx, by, u, o = {}) {
  const { phase = 0, walk = 0, squash = 0, blink = 0, armsUp = 0, tilt = 0, alpha = 1, look = 0, color = C.clawd, shadow = true, happy = 0 } = o;
  if (alpha <= 0) return;
  x.save();
  x.globalAlpha *= alpha;
  x.translate(cx, by);
  if (shadow) {
    x.fillStyle = 'rgba(0,0,0,0.28)';
    x.beginPath(); x.ellipse(0, 0, 6.2 * u * (1 + squash * 0.4), 0.9 * u, 0, 0, Math.PI * 2); x.fill();
  }
  x.rotate(tilt);
  x.scale(1 + squash * 0.45, 1 - squash);
  const ox = -6 * u, oy = -8 * u;
  const bob = walk ? -Math.abs(Math.sin(phase * Math.PI * 2)) * 0.45 * u * walk : 0;
  x.fillStyle = color;
  x.fillRect(ox + 2 * u, oy + bob, 8 * u, 6 * u + 0.6);
  const ay = 2 * u - armsUp * 1.7 * u + (walk ? Math.sin(phase * Math.PI * 2) * 0.35 * u * walk : 0);
  x.fillRect(ox - 0.01, oy + ay + bob, 2 * u + 0.6, 2 * u);
  const ay2 = 2 * u - armsUp * 1.7 * u - (walk ? Math.sin(phase * Math.PI * 2) * 0.35 * u * walk : 0);
  x.fillRect(ox + 10 * u - 0.6, oy + ay2 + bob, 2 * u + 0.6, 2 * u);
  LEGS.forEach((c, i) => {
    const lift = walk ? Math.max(0, Math.sin(phase * Math.PI * 2 + (i % 2 ? Math.PI : 0))) * 0.95 * u * walk : 0;
    x.fillRect(ox + c * u, oy + 6 * u + bob - 0.5, u, 2 * u - lift + 0.5);
  });
  x.fillStyle = '#141413';
  const look2 = look * u * 0.35;
  if (happy > 0.5) {
    // ^ ^ eyes
    [3, 8].forEach(c => {
      const ex = ox + c * u + look2, ey = oy + u + bob;
      x.fillRect(ex, ey + u * 0.35, u * 0.34, u * 0.34);
      x.fillRect(ex + u * 0.33, ey, u * 0.34, u * 0.34);
      x.fillRect(ex + u * 0.66, ey + u * 0.35, u * 0.34, u * 0.34);
    });
  } else {
    const eh = u * (1 - 0.82 * blink);
    [3, 8].forEach(c => x.fillRect(ox + c * u + look2, oy + u + (u - eh) / 2 + bob, u, eh));
  }
  x.restore();
}

// periodic blink helper: returns 0..1
export function blinkAt(t, seed = 0) {
  const period = 3.1 + (seed % 3) * 0.7;
  const p = ((t + seed * 1.37) % period) / period;
  const b = Math.abs(p - 0.96) < 0.02 ? 1 - Math.abs(p - 0.96) / 0.02 : 0;
  return b;
}
