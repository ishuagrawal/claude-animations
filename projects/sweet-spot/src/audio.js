// Sound design synthesized from the film's event list (no samples, no music loop): soft UI clicks,
// glassy beads, compaction squish, and one closing chord over a quiet room tone.
import { hash } from './core.js';
const SR = 48000;

export async function renderAudio(events, duration) {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * duration), SR);
  const master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
  master.connect(comp); comp.connect(ctx.destination);
  // short plate-ish reverb
  const ir = ctx.createBuffer(2, SR * 1.6, SR);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * 0.5; }
  const verb = ctx.createConvolver(); verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.22; verb.connect(wet); wet.connect(master);
  const bus = ctx.createGain(); bus.connect(master); bus.connect(verb);
  const noise = ctx.createBuffer(1, SR * 2, SR); { const d = noise.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } }

  const env = (g, t, a, peak, dcy, sus = 0) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, sus || 1e-4), t + a + dcy); };
  const tone = (t, f, dur, peak, type = 'sine', f2 = null, pan = 0) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain(); env(g, t, 0.004, peak, dur); const p = ctx.createStereoPanner(); p.pan.value = pan;
    o.connect(g); g.connect(p); p.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  };
  const nz = (t, dur, peak, f0, f1, q = 1, type = 'bandpass', pan = 0, attack = 0.003) => {
    const s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = 1;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); env(g, t, attack, peak, dur); const p = ctx.createStereoPanner(); p.pan.value = pan;
    s.connect(fl); fl.connect(g); g.connect(p); p.connect(bus); s.start(t, hash(t) * 1.5); s.stop(t + dur + 0.05);
  };

  // room tone: two very quiet detuned sines swelling at the end
  const pad = ctx.createGain(); pad.gain.setValueAtTime(0, 0); pad.gain.linearRampToValueAtTime(0.012, 3); pad.gain.setValueAtTime(0.012, duration - 14); pad.gain.linearRampToValueAtTime(0.03, duration - 6); pad.gain.linearRampToValueAtTime(0, duration);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; pad.connect(lp); lp.connect(master);
  [110, 110.6, 164.8].forEach(f => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(pad); o.start(0); o.stop(duration); });

  let lastBead = -1;
  for (const e of events) {
    const t = e.t; if (t < 0 || t > duration - 0.05) continue;
    const r = hash(t * 91.7);
    switch (e.k) {
      case 'key': nz(t, 0.03, 0.18, 3500 + r * 1500, 2500, 2); tone(t, 180 + r * 40, 0.025, 0.05, 'triangle'); break;
      case 'send': nz(t, 0.35, 0.12, 600, 3500, 0.8); tone(t + 0.02, 660, 0.12, 0.06, 'sine', 990); break;
      case 'msg': tone(t, 587, 0.12, 0.035, 'sine', 698); tone(t + 0.07, 880, 0.18, 0.03, 'sine'); break;
      case 'pop': tone(t, 740 + r * 80, 0.09, 0.07, 'sine', 1180); break;
      case 'whoosh': nz(t, 0.9, 0.12, 300, 2400, 0.7, 'bandpass', 0, 0.35); break;
      case 'tick': if (e.v > 0.05) tone(t, 1900 + r * 600, 0.03, 0.022 * e.v + 0.006, 'sine'); else if (t - lastBead > 0.05) { tone(t, 2400, 0.02, 0.008); lastBead = t; } break;
      case 'bead': if (t - lastBead > 0.025) { tone(t, 2800 + r * 900, 0.05, 0.035, 'sine', 2200, r - 0.5); lastBead = t; } break;
      case 'bead2': tone(t, 980 + r * 120, 0.08, 0.045, 'triangle', 700, 0.3); break;
      case 'bead3': tone(t, 1560 + r * 200, 0.12, 0.04, 'sine', 1900); break;
      case 'stamp': tone(t, 150, 0.16, 0.22, 'sine', 70); nz(t, 0.06, 0.08, 1800, 600, 1); break;
      case 'hop': tone(t, 420, 0.18, 0.06, 'sine', 820); break;
      case 'pill': tone(t, 880, 0.12, 0.05, 'sine'); tone(t + 0.08, 1320, 0.16, 0.04, 'sine'); break;
      case 'squash': nz(t, 0.45, 0.2, 3200, 260, 1.2, 'lowpass'); tone(t + 0.38, 120, 0.25, 0.22, 'sine', 55); break;
      case 'burst': for (let i = 0; i < 9; i++) tone(t + i * 0.035, 1500 + hash(i + t) * 1600, 0.16, 0.03, 'sine', 1200, hash(i) - 0.5); break;
      case 'rewind': { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(140, t + 1.2); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; const g = ctx.createGain(); env(g, t, 0.05, 0.04, 1.25); o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + 1.4); break; }
      case 'shimmer': for (let i = 0; i < 6; i++) tone(t + i * 0.12, [784, 988, 1175, 1568, 1976, 2349][i], 0.5, 0.03); break;
      case 'go': tone(t, 330, 0.3, 0.05, 'triangle', 660); break;
      case 'blip': tone(t, 520 + e.v * 500, 0.05, 0.025, 'sine', 900); break;
      case 'alert': tone(t, 440, 0.22, 0.1, 'triangle'); tone(t + 0.18, 349, 0.4, 0.1, 'triangle'); break;
      case 'plink': tone(t, [880, 988, 1175, 1319][e.v % 4], 0.35, 0.07, 'sine'); break;
      case 'draw': { const o = ctx.createOscillator(); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(520, t + 1.8); const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.4); g.gain.linearRampToValueAtTime(0, t + 1.9); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 2); break; }
      case 'land': tone(t, 170, 0.18, 0.2, 'sine', 80); nz(t, 0.1, 0.06, 900, 300, 1); nz(t + 0.05, 1.5, 0.05, 1600, 500, 0.8, 'bandpass', 0, 0.15); break;
      case 'boing': tone(t, 300, 0.25, 0.06 * e.v, 'sine', 420); break;
      case 'click': nz(t, 0.02, 0.2, 4000, 3000, 3); nz(t + 0.09, 0.02, 0.15, 3000, 2500, 3); break;
      case 'morph': { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(392, t); o.frequency.exponentialRampToValueAtTime(587, t + 0.9); const g = ctx.createGain(); env(g, t, 0.15, 0.04, 1.1); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 1.3); break; }
      case 'chime': [261.6, 329.6, 392, 493.9, 587.3].forEach((f, i) => tone(t + i * 0.09, f, 4.5, 0.05, 'sine')); break;
    }
  }
  const buf = await ctx.startRendering();
  return encodeWav(buf);
}

function encodeWav(buf) {
  const n = buf.length, ch = buf.numberOfChannels, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, SR, true); out.setUint32(28, SR * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true); o += 2; }
  const bytes = new Uint8Array(out.buffer); let s = ''; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}
