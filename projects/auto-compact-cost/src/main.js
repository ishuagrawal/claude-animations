// ?render=1 exposes window.FILM for render/render.mjs; otherwise a scrubbable preview player.
import { W, H, FPS } from './core.js';
import { film, EV, TIMES } from './film.js';
import { renderAudio } from './audio.js';

const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
const cx = cv.getContext('2d', { alpha: false });
function draw(t) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.filter = 'none'; film.draw(cx, t); return cv; }

const q = new URLSearchParams(location.search);
if (q.has('render')) {
  const s = document.createElement('canvas');
  window.FILM = {
    ready: document.fonts.ready.then(() => true),
    info: () => ({ duration: film.duration, fps: FPS, w: W, h: H, times: TIMES }),
    frame(t, k = 1) {
      const c = draw(t); if (k === 1) return c.toDataURL('image/png');
      s.width = Math.round(W * k); s.height = Math.round(H * k); const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/png');
    },
    audioWav: () => renderAudio(EV.slice().sort((a, b) => a.t - b.t), film.duration),
  };
} else document.fonts.ready.then(() => {
  const v = document.getElementById('view').getContext('2d'), sc = document.getElementById('scrub'), l = document.getElementById('time'), b = document.getElementById('play');
  sc.max = film.duration; let t = +(q.get('t') || 0), on = false, t0, a;
  const show = () => { v.drawImage(draw(t), 0, 0); sc.value = t; l.textContent = t.toFixed(2) + ' / ' + film.duration.toFixed(1); };
  const tick = () => { if (!on) return; t = a + (performance.now() - t0) / 1000; if (t > film.duration) { on = false; return; } show(); requestAnimationFrame(tick); };
  b.onclick = () => { on = !on; a = t; t0 = performance.now(); tick(); };
  sc.oninput = () => { on = false; t = +sc.value; show(); };
  show();
});
