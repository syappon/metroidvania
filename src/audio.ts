// DESIGN §10.4 WebAudio 合成音のみ
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
export let soundOn = true;
export function setSound(on: boolean) { soundOn = on; if (master) master.gain.value = on ? 0.3 : 0; }

export function initAudio() {
  if (ctx) return;
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    ctx = new AC() as AudioContext;
    master = ctx.createGain();
    master.gain.value = soundOn ? 0.3 : 0;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

/** iOS は裏に回ると AudioContext を止める。利用者の操作の中で呼んで再開する（MOBILE §6.3） */
export function resumeAudio() { initAudio(); try { if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {}); } catch { /* 無し */ } }

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.5, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol = 0.4, hp = 800) {
  if (!ctx || !master) return;
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}

export type Sfx = 'jump' | 'attack' | 'hurt' | 'major' | 'hp' | 'item' | 'save' | 'dash' | 'hit' | 'break' | 'slam' | 'death' | 'select' | 'deny' | 'boss' | 'heal' | 'door' | 'hook' | 'dye' | 'grain' | 'check' | 'rumble' | 'rip' | 'string' | 'knot' | 'attackUp' | 'pogo';
/** テスト用: 鳴らそうとした効果音の回数（音が出せない環境でも数える。__mv.sfxCount） */
export const sfxCount: Partial<Record<Sfx, number>> = {};
export function sfx(name: Sfx) {
  sfxCount[name] = (sfxCount[name] ?? 0) + 1;
  if (!ctx || !soundOn) return;
  switch (name) {
    case 'jump': tone('square', 220, 440, 0.08, 0.25); break;
    case 'attack': noise(0.05, 0.3, 2000); break;
    // 上切り（CB-1 §3.5.4）: 攻撃の音を半音 3 つ上げる
    case 'attackUp': noise(0.05, 0.3, 2000 * Math.pow(2, 3 / 12)); break;
    // 下突きの跳ね返り: 糸を弾く「ぽん」＝三角波 660→990 Hz 0.06 秒＋短いノイズの擦れ
    case 'pogo': tone('triangle', 660, 990, 0.06, 0.35); noise(0.03, 0.15, 3000); break;
    case 'hurt': tone('sawtooth', 400, 80, 0.25, 0.4); break;
    case 'major': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.25, 0.4, i * 0.1)); break;
    case 'hp': tone('triangle', 440, 440, 0.15, 0.4); tone('triangle', 660, 660, 0.25, 0.4, 0.12); break;
    case 'item': tone('sine', 1320, 1320, 0.4, 0.4); break;
    case 'save': tone('triangle', 330, 660, 0.5, 0.3); break;
    case 'dash': noise(0.12, 0.25, 400); break;
    case 'hit': tone('square', 180, 90, 0.06, 0.3); break;
    case 'break': noise(0.2, 0.5, 200); break;
    case 'slam': noise(0.3, 0.6, 60); tone('sine', 120, 40, 0.3, 0.5); break;
    case 'death': tone('sawtooth', 300, 40, 0.6, 0.4); break;
    case 'select': tone('square', 660, 660, 0.04, 0.2); break;
    case 'deny': tone('square', 140, 120, 0.1, 0.25); break;
    case 'boss': tone('sawtooth', 110, 55, 0.8, 0.4); break;
    case 'heal': tone('sine', 500, 900, 0.3, 0.3); break;
    case 'door': tone('square', 200, 300, 0.15, 0.25); break;
    case 'hook': tone('square', 900, 300, 0.1, 0.2); break;
    case 'dye': tone('triangle', 300, 600, 0.12, 0.3); break;
    case 'grain': tone('sine', 1500, 1800, 0.05, 0.15); break;
    case 'check': tone('triangle', 880, 1175, 0.1, 0.2); break;
    // 導入演出（OPENING §4）: 地鳴り・布が裂ける・弦を引く・結びの音
    case 'rumble': tone('sine', 70, 40, 0.5, 0.5); noise(0.4, 0.25, 80); break;
    case 'rip': noise(0.35, 0.4, 3000); break;
    case 'string': tone('triangle', 880, 1320, 0.3, 0.25); break;
    case 'knot': tone('triangle', 523, 523, 0.12, 0.3); tone('triangle', 784, 784, 0.2, 0.3, 0.1); break;
  }
}
