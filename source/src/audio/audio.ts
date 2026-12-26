// All the sound, made live in Web Audio (nothing recorded, so nothing to download): a small chamber band for the
// music (pipe organ, strings, pizzicato, celesta, harpsichord, timpani, the college's great bell) playing short
// looping pieces scheduled a moment ahead, plus the sound effects: footsteps on gravel, stone and boards, the car,
// doors, rooks, the menu tick and three-bell chime shared with the other arcade games, and talking "blips" pitched
// for each character while their lines type out.

import { SR } from './palaxdsp';

// Recorded sounds made in ElevenLabs (26 Dec 2026, 0.9.1): every effect, the footsteps, the car, two ambience beds and
// the title hymn. Each is a small mp3 inlined in the page. Until they are decoded (a moment after the first tap) the
// synthesised versions below stand in, so nothing is ever silent. The other music pieces are still played live
// until their recordings are made.
const SAMPLE_URLS = import.meta.glob('../../assets/sound/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** level of each recorded effect against the old mix (the files are all peak-normalised) */
const GAIN: Record<string, number> = {
  tick: 0.35, chime: 0.4, door: 0.75, carDoor: 0.45, bell: 0.45, caw: 0.35, whoosh: 0.3, sting: 0.45, thud: 0.5, shutter: 0.4,
  grab: 0.45, boot: 0.45, clockTick: 0.35, pop: 0.2, splash: 0.6, punch: 0.6, creak: 0.45, alarm: 0.45, miss: 0.35, scribble: 0.35,
};
/** recorded music: the track it replaces and its level */
// recorded pieces: the hymn from ElevenLabs, the rest made in ChatGPT (26 Dec); all loudness-matched in sound_prep.py
const MUSIC_FILES: Partial<Record<string, { file: string; gain: number }>> = {
  title: { file: 'music_title', gain: 1.4 }, wonder: { file: 'music_wonder', gain: 1.4 }, tour: { file: 'music_tour', gain: 1.4 },
  office: { file: 'music_office', gain: 1.4 }, bully: { file: 'music_bully', gain: 1.4 }, calm: { file: 'music_calm', gain: 1.4 },
};
import { menuTick, menuChime, CHIME_LEVEL } from './chimes';

export type Track = 'none' | 'title' | 'wonder' | 'tour' | 'office' | 'bully' | 'calm';
type Inst = 'organ' | 'strings' | 'pizz' | 'celesta' | 'harpsi' | 'bass' | 'timp' | 'horn';
type N = [beat: number, midi: number, dur: number, inst: Inst, vel?: number];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ------------------------------------------------------------------------------------------------ the pieces
function chord(beat: number, notes: number[], dur: number, inst: Inst, vel = 0.5): N[] { return notes.map(m => [beat, m, dur, inst, vel] as N); }

function titleHymn(): { bpm: number; len: number; notes: N[] } {
  // "Semper Supra", the college hymn, in D: organ chords under a celesta tune
  const notes: N[] = [];
  const mel: [number, number, number][] = [[0, 66, 1], [1, 67, 1], [2, 69, 2], [4, 71, 1], [5, 69, 1], [6, 67, 1], [7, 66, 1], [8, 64, 1], [9, 66, 1], [10, 67, 2], [12, 66, 4],
    [16, 69, 1], [17, 71, 1], [18, 73, 1], [19, 74, 1], [20, 76, 1], [21, 74, 1], [22, 73, 1], [23, 71, 1], [24, 69, 1], [25, 71, 1], [26, 67, 1], [27, 64, 1], [28, 62, 4]];
  for (const [b, m, d] of mel) notes.push([b, m + 12, d * 0.95, 'celesta', 0.42], [b, m, d * 0.95, 'horn', 0.16]);
  const prog: number[][] = [[50, 57, 62, 66], [43, 55, 59, 62], [45, 57, 61, 64], [50, 57, 62, 66], [42, 54, 57, 61], [43, 55, 59, 62], [45, 57, 61, 64], [50, 57, 62, 66]];
  prog.forEach((c, i) => notes.push(...chord(i * 4, c, 3.9, 'organ', 0.32), [i * 4, c[0] - 12, 3.9, 'bass', 0.4]));
  return { bpm: 76, len: 32, notes };
}

function wonder(): { bpm: number; len: number; notes: N[] } {
  // the look up at the school: strings swelling, high bells tumbling down
  const notes: N[] = [];
  const prog: number[][] = [[50, 62, 66, 69, 74], [47, 59, 62, 66, 71], [43, 59, 62, 67, 74], [45, 57, 61, 64, 69]];
  prog.forEach((c, i) => { notes.push(...chord(i * 4, c, 4.2, 'strings', 0.36), [i * 4, c[0] - 12, 4, 'bass', 0.35]); });
  const arp = [86, 81, 78, 74, 81, 78, 74, 69];
  for (let i = 0; i < 16; i++) notes.push([i, arp[i % 8] - (i >= 8 ? 2 : 0), 1.5, 'celesta', 0.3 - (i % 4) * 0.04]);
  notes.push([0, 74, 8, 'horn', 0.22], [8, 78, 4, 'horn', 0.2], [12, 76, 4, 'horn', 0.2]);
  return { bpm: 64, len: 16, notes };
}

function tour(): { bpm: number; len: number; notes: N[] } {
  // the whirlwind tour: a hurrying pizzicato march in G, bassoon-ish bass bouncing underneath
  const notes: N[] = [];
  const bass = [43, 50, 47, 50, 45, 52, 48, 52, 43, 50, 47, 50, 50, 45, 50, 43];
  bass.forEach((m, i) => notes.push([i, m, 0.4, 'bass', 0.5]));
  const mel = [67, 71, 74, 71, 72, 69, 66, 69, 67, 71, 74, 79, 78, 74, 72, 66];
  mel.forEach((m, i) => { notes.push([i, m, 0.3, 'pizz', 0.55], [i + 0.5, m + (i % 2 ? -3 : 4), 0.25, 'pizz', 0.35]); });
  for (let i = 0; i < 16; i += 4) notes.push([i, 31, 0.5, 'timp', 0.35]);
  return { bpm: 152, len: 16, notes };
}

function office(): { bpm: number; len: number; notes: N[] } {
  // the Headmaster's study: a self-satisfied little minuet on the harpsichord, in 3
  const notes: N[] = [];
  const alberti = (b: number, r: number, t: number, f: number) => { notes.push([b, r, 0.3, 'harpsi', 0.3], [b + 1, f, 0.3, 'harpsi', 0.24], [b + 2, t, 0.3, 'harpsi', 0.24]); };
  const prog: [number, number, number][] = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48], [48, 52, 55], [41, 45, 50], [43, 47, 50], [48, 52, 55]];
  prog.forEach((c, i) => alberti(i * 3, c[0], c[1], c[2]));
  const mel: [number, number, number][] = [[0, 72, 1], [1, 74, 0.5], [1.5, 76, 0.5], [2, 77, 1], [3, 79, 2], [5, 74, 1], [6, 76, 1], [7, 72, 1], [8, 69, 1], [9, 77, 2], [11, 76, 1],
    [12, 79, 1], [13, 77, 0.5], [13.5, 76, 0.5], [14, 74, 1], [15, 72, 1.5], [16.5, 74, 0.5], [17, 77, 1], [18, 74, 1], [19, 71, 1], [20, 74, 1], [21, 72, 3]];
  for (const [b, m, d] of mel) notes.push([b, m, d * 0.9, 'harpsi', 0.42]);
  return { bpm: 112, len: 24, notes };
}

function bully(): { bpm: number; len: number; notes: N[] } {
  // when the teachers leave: a low string ostinato in D minor, a slow creeping line above, timpani
  const notes: N[] = [];
  const ost = [38, 38, 39, 38, 38, 41, 38, 39];
  for (let i = 0; i < 32; i++) notes.push([i * 0.5, ost[i % 8], 0.4, 'strings', 0.4]);
  notes.push([0, 62, 4, 'strings', 0.22], [4, 61, 4, 'strings', 0.22], [8, 63, 4, 'strings', 0.24], [12, 62, 4, 'strings', 0.24]);
  notes.push([0, 74, 8, 'horn', 0.1], [8, 75, 8, 'horn', 0.12]);
  for (let i = 0; i < 16; i += 4) notes.push([i, 26, 0.8, 'timp', 0.5], [i + 3.5, 26, 0.3, 'timp', 0.25]);
  return { bpm: 96, len: 16, notes };
}

function calm(): { bpm: number; len: number; notes: N[] } {
  // the end card: the hymn again, quiet, on strings and celesta
  const h = titleHymn();
  return { bpm: 66, len: 32, notes: h.notes.map(n => [n[0], n[1], n[2], n[3] === 'organ' ? 'strings' : n[3] === 'horn' ? 'strings' : n[3], (n[4] ?? 0.4) * 0.7] as N) };
}

const PIECES: Record<Exclude<Track, 'none'>, () => { bpm: number; len: number; notes: N[] }> = { title: titleHymn, wonder, tour, office, bully, calm };

// ------------------------------------------------------------------------------------------------ the engine
export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private verb!: ConvolverNode;
  private verbSend!: GainNode;
  private noiseBuf!: AudioBuffer;
  private bufs: Record<string, AudioBuffer> = {};
  private track: Track = 'none';
  private piece: { bpm: number; len: number; notes: N[] } | null = null;
  private pieceGain: GainNode | null = null;
  private startAt = 0;
  private nextIdx = 0;
  private loopN = 0;
  private timer = 0;
  private engine: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode; n: AudioBufferSourceNode; ng: GainNode } | null = null;
  musicVol = 0.7; sfxVol = 0.9;
  /** decoded recordings, by file name (tick, step_gravel0, music_title...) */
  private samples: Record<string, AudioBuffer> = {};
  private musicSrc: AudioBufferSourceNode | null = null;
  private carS: { e: AudioBufferSourceNode; eg: GainNode; t: AudioBufferSourceNode; tg: GainNode } | null = null;
  private amb: { kind: string; src: AudioBufferSourceNode; g: GainNode } | null = null;
  private ambWant = 'none';
  private lastStep: Record<string, number> = {};

  /** Start sound on the first gesture (browsers insist). */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    // cut the sub-bass small speakers can't play anyway (on an iPad it only comes out as a hum)
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80; hp.Q.value = 0.7;
    this.master.connect(hp).connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicVol * 0.55; this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(this.master);
    // a big stone room reverb, made from decaying noise
    this.verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 3.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 200 ? i / 200 : 1); }
    this.verb.buffer = ir;
    this.verbSend = ctx.createGain(); this.verbSend.gain.value = 0.32;
    this.verbSend.connect(this.verb).connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    { const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const toBuf = (b: Float32Array) => { const ab = ctx.createBuffer(1, b.length, SR); ab.copyToChannel(b as Float32Array<ArrayBuffer>, 0); return ab; };
    this.bufs.tick = toBuf(menuTick()); this.bufs.chime = toBuf(menuChime());
    this.timer = window.setInterval(() => this.schedule(), 40);
    this.loadSamples();
    if (this.track !== 'none') { const t = this.track; this.track = 'none'; this.music(t); }
  }

  /** Decode the recordings. Each one takes over from its synthesised stand-in as soon as it is ready. */
  private loadSamples(): void {
    const ctx = this.ctx!;
    for (const [path, url] of Object.entries(SAMPLE_URLS)) {
      const name = path.slice(path.lastIndexOf('/') + 1, -4);
      fetch(url).then(r => r.arrayBuffer()).then(ab => new Promise<AudioBuffer>((ok, bad) => ctx.decodeAudioData(ab, ok, bad))).then(buf => {
        this.samples[name] = buf;
        // a recorded piece arriving for the track already playing: cross over to it
        if (name.startsWith('music_') && MUSIC_FILES[this.track]?.file === name) this.music(this.track, 1.5, true);
        if (name === 'amb_' + this.ambWant) { const w = this.ambWant; this.ambWant = ''; this.ambience(w as 'day'); }
      }).catch(() => { /* keep the synthesised version */ });
    }
  }

  /** A quiet bed of background sound under everything: the grounds by day, the old building's halls, wind and owls at night, or none. */
  ambience(kind: 'none' | 'day' | 'hall' | 'night'): void {
    if (kind === this.ambWant) return;
    this.ambWant = kind;
    const ctx = this.ctx; if (!ctx) return;
    const now = ctx.currentTime;
    if (this.amb) { const a = this.amb; a.g.gain.cancelScheduledValues(now); a.g.gain.setValueAtTime(a.g.gain.value, now); a.g.gain.linearRampToValueAtTime(0, now + 1.5); setTimeout(() => { try { a.src.stop(); } catch { /* done */ } a.g.disconnect(); }, 2000); this.amb = null; }
    const buf = this.samples['amb_' + kind]; if (!buf) return;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(kind === 'day' ? 0.14 : kind === 'night' ? 0.07 : 0.1, now + 2);
    src.connect(g).connect(this.sfxBus); src.start(now, Math.random() * buf.duration);
    this.amb = { kind, src, g };
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music; this.sfxVol = sfx;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(music * 0.55, this.ctx.currentTime, 0.1);
    this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.1);
  }

  // ---------------------------------------------------------------------------------------------- music
  music(t: Track, fade = 1.2, force = false): void {
    if (t === this.track && !force) return;
    this.track = t;
    const ctx = this.ctx; if (!ctx) return;
    const now = ctx.currentTime;
    if (this.pieceGain) { const g = this.pieceGain, src = this.musicSrc; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + fade); setTimeout(() => { g.disconnect(); try { src?.stop(); } catch { /* done */ } }, fade * 1000 + 3000); }
    this.pieceGain = null; this.piece = null; this.musicSrc = null;
    if (t === 'none') return;
    // a recorded piece, if this track has one and it is decoded
    const rec = MUSIC_FILES[t], buf = rec && this.samples[rec.file];
    if (rec && buf) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(rec.gain, now + Math.min(fade, 1.5));
      g.connect(this.musicBus);
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(g); src.start(now + 0.05);
      this.pieceGain = g; this.musicSrc = src;
      return;
    }
    this.piece = PIECES[t]();
    this.piece.notes.sort((a, b) => a[0] - b[0]);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + Math.min(fade, 0.8));
    g.connect(this.musicBus); g.connect(this.verbSend);
    this.pieceGain = g;
    this.startAt = now + 0.1; this.nextIdx = 0; this.loopN = 0;
  }

  private schedule(): void {
    const ctx = this.ctx, p = this.piece, g = this.pieceGain; if (!ctx || !p || !g) return;
    const spb = 60 / p.bpm, ahead = ctx.currentTime + 0.25;
    for (let guard = 0; guard < 200; guard++) {
      if (this.nextIdx >= p.notes.length) { this.nextIdx = 0; this.loopN++; }
      const n = p.notes[this.nextIdx];
      const at = this.startAt + (this.loopN * p.len + n[0]) * spb;
      if (at > ahead) break;
      if (at >= ctx.currentTime - 0.05) this.note(g, Math.max(at, ctx.currentTime), n[1], n[2] * spb, n[3], n[4] ?? 0.5);
      this.nextIdx++;
    }
  }

  private note(out: AudioNode, at: number, midi: number, dur: number, inst: Inst, vel: number): void {
    const ctx = this.ctx!; const f = mtof(midi);
    const env = ctx.createGain(); env.connect(out);
    const osc = (type: OscillatorType, freq: number, gain = 1, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; const gg = ctx.createGain(); gg.gain.value = gain; o.connect(gg).connect(env); o.start(at); o.stop(at + dur + 2.5); return o; };
    const g = env.gain;
    switch (inst) {
      case 'organ': {
        osc('sine', f, 0.6); osc('sine', f * 2, 0.3); osc('sine', f * 3, 0.12); osc('sine', f * 4, 0.08);
        g.setValueAtTime(0, at); g.linearRampToValueAtTime(vel * 0.25, at + 0.06); g.setValueAtTime(vel * 0.25, at + dur); g.linearRampToValueAtTime(0, at + dur + 0.25);
        break;
      }
      case 'strings': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(4000, f * 5); lp.connect(env);
        for (const d of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const vib = ctx.createOscillator(); vib.frequency.value = 5.2; const vg = ctx.createGain(); vg.gain.value = 4; vib.connect(vg).connect(o.detune); o.connect(lp); o.start(at); vib.start(at); o.stop(at + dur + 1.5); vib.stop(at + dur + 1.5); }
        const a = Math.min(0.35, dur * 0.4);
        g.setValueAtTime(0, at); g.linearRampToValueAtTime(vel * 0.12, at + a); g.setValueAtTime(vel * 0.12, at + dur); g.linearRampToValueAtTime(0, at + dur + 0.6);
        break;
      }
      case 'horn': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 3; lp.connect(env);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(at); o.stop(at + dur + 1);
        g.setValueAtTime(0, at); g.linearRampToValueAtTime(vel * 0.2, at + 0.12); g.setValueAtTime(vel * 0.2, at + dur); g.linearRampToValueAtTime(0, at + dur + 0.4);
        break;
      }
      case 'pizz': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 4; lp.connect(env);
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(lp); o.start(at); o.stop(at + 0.6);
        const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f; const g2 = ctx.createGain(); g2.gain.value = 0.2; o2.connect(g2).connect(lp); o2.start(at); o2.stop(at + 0.6);
        g.setValueAtTime(vel * 0.5, at); g.exponentialRampToValueAtTime(0.001, at + 0.28);
        break;
      }
      case 'celesta': {
        osc('sine', f, 0.7); osc('sine', f * 4, 0.12); osc('sine', f * 2.01, 0.15);
        g.setValueAtTime(0, at); g.linearRampToValueAtTime(vel * 0.35, at + 0.004); g.exponentialRampToValueAtTime(0.001, at + 1.4);
        break;
      }
      case 'harpsi': {
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 250; hp.connect(env);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hp); o.start(at); o.stop(at + 1.2);
        const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2).connect(hp); o2.start(at); o2.stop(at + 1.2);
        g.setValueAtTime(vel * 0.22, at); g.exponentialRampToValueAtTime(0.001, at + 0.9);
        break;
      }
      case 'bass': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(env);
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(lp); o.start(at); o.stop(at + dur + 0.5);
        g.setValueAtTime(0, at); g.linearRampToValueAtTime(vel * 0.5, at + 0.02); g.setValueAtTime(vel * 0.45, at + dur * 0.8); g.linearRampToValueAtTime(0, at + dur + 0.1);
        break;
      }
      case 'timp': {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.5, at); o.frequency.exponentialRampToValueAtTime(f, at + 0.08); o.connect(env); o.start(at); o.stop(at + 1.5);
        const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; const ng = ctx.createGain(); ng.gain.value = 0.4; n.connect(lp).connect(ng).connect(env); n.start(at); n.stop(at + 0.2);
        g.setValueAtTime(vel * 0.8, at); g.exponentialRampToValueAtTime(0.001, at + 1.2);
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- effects
  private noiseHit(at: number, dur: number, type: BiquadFilterType, freq: number, q: number, vol: number, out: AudioNode = this.sfxBus): void {
    const ctx = this.ctx!; const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    n.connect(f).connect(g).connect(out); n.start(at, Math.random()); n.stop(at + dur + 0.05);
  }

  /** One sung note (the class chanting along): a soft vowel-ish tone at the given pitch. */
  tone(freq: number, dur = 0.3, vol = 0.25): void {
    const ctx = this.ctx; if (!ctx || !this.sfxBus) return;
    const at = ctx.currentTime;
    for (const [mul, a] of [[1, 1], [2, 0.35], [3, 0.12]] as [number, number][]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq * mul;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * a * 0.5, at + 0.03); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
      o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + dur + 0.02);
    }
  }
  play(name: 'tick' | 'chime' | 'door' | 'carDoor' | 'bell' | 'caw' | 'whoosh' | 'sting' | 'thud' | 'shutter' | 'grab' | 'boot' | 'clockTick' | 'pop' | 'splash' | 'punch' | 'creak' | 'alarm' | 'miss' | 'scribble', vol = 1): void {
    const ctx = this.ctx; if (!ctx) return;
    const at = ctx.currentTime + 0.005;
    const src = (buf: AudioBuffer, v: number) => { const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); g.gain.value = v; s.connect(g).connect(this.sfxBus); s.start(at); };
    const rec = this.samples[name];
    if (rec) {   // the recording, a touch different in pitch each time so repeats don't sound copied
      const s = ctx.createBufferSource(); s.buffer = rec;
      if (name !== 'tick' && name !== 'chime') s.playbackRate.value = 0.96 + Math.random() * 0.08;
      const g = ctx.createGain(); g.gain.value = (GAIN[name] ?? 0.5) * vol; s.connect(g).connect(this.sfxBus); s.start(at);
      return;
    }
    switch (name) {
      case 'tick': src(this.bufs.tick, CHIME_LEVEL.tick * 2 * vol); break;
      case 'chime': src(this.bufs.chime, CHIME_LEVEL.chime * 2.4 * vol); break;
      case 'door': { // a heavy oak door: low thump and a short creak
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(90, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.25); const g = ctx.createGain(); g.gain.setValueAtTime(0.7 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.4); o.connect(g).connect(this.sfxBus); g.connect(this.verbSend); o.start(at); o.stop(at + 0.5);
        const c = ctx.createOscillator(); c.type = 'sawtooth'; c.frequency.setValueAtTime(320, at - 0.4 > 0 ? at : at); c.frequency.linearRampToValueAtTime(260, at + 0.35); const cg = ctx.createGain(); cg.gain.setValueAtTime(0, at); cg.gain.linearRampToValueAtTime(0.05 * vol, at + 0.05); cg.gain.linearRampToValueAtTime(0, at + 0.35); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6; c.connect(bp).connect(cg).connect(this.sfxBus); c.start(at); c.stop(at + 0.4);
        break;
      }
      case 'carDoor': { this.noiseHit(at, 0.12, 'lowpass', 900, 1, 0.6 * vol); const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(60, at + 0.12); const g = ctx.createGain(); g.gain.setValueAtTime(0.5 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.18); o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 0.2); break; }
      case 'bell': { // the great bell in the tower
        const ratios = [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166];
        const amps = [0.12, 0.7, 0.35, 0.3, 0.4, 0.15, 0.12, 0.1, 0.06];
        const base = 147;
        ratios.forEach((r, i) => { const o = ctx.createOscillator(); o.frequency.value = base * r; const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amps[i] * 0.3 * vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, at + 5 / (1 + i * 0.4)); o.connect(g); g.connect(this.sfxBus); g.connect(this.verbSend); o.start(at); o.stop(at + 5.5); });
        break;
      }
      case 'caw': { // a rook
        for (let k = 0; k < 2; k++) { const t0 = at + k * 0.28; const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(620, t0); o.frequency.linearRampToValueAtTime(480, t0 + 0.18); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 3; const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.12 * vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2); o.connect(bp).connect(g).connect(this.sfxBus); g.connect(this.verbSend); o.start(t0); o.stop(t0 + 0.25); }
        break;
      }
      case 'whoosh': { const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(300, at); f.frequency.exponentialRampToValueAtTime(2400, at + 0.25); f.frequency.exponentialRampToValueAtTime(600, at + 0.5); const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.25 * vol, at + 0.2); g.gain.linearRampToValueAtTime(0, at + 0.5); n.connect(f).connect(g).connect(this.sfxBus); n.start(at); n.stop(at + 0.6); break; }
      case 'sting': { // the mask drops: a low brass stab and a timpani hit
        for (const m of [38, 44, 50]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1800, at); lp.frequency.exponentialRampToValueAtTime(300, at + 1.2); const g = ctx.createGain(); g.gain.setValueAtTime(0.18 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 1.6); o.connect(lp).connect(g); g.connect(this.sfxBus); g.connect(this.verbSend); o.start(at); o.stop(at + 1.8); }
        this.noiseHit(at, 0.6, 'lowpass', 200, 1, 0.8 * vol);
        break;
      }
      case 'thud': { this.noiseHit(at, 0.2, 'lowpass', 400, 1, 0.9 * vol); const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, at); o.frequency.exponentialRampToValueAtTime(40, at + 0.2); const g = ctx.createGain(); g.gain.setValueAtTime(0.8 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.3); o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 0.3); break; }
      case 'shutter': { this.noiseHit(at, 0.03, 'highpass', 3000, 1, 0.4 * vol); this.noiseHit(at + 0.07, 0.04, 'highpass', 2500, 1, 0.3 * vol); break; }
      case 'grab': { this.noiseHit(at, 0.18, 'bandpass', 1200, 0.8, 0.5 * vol); break; }
      case 'boot': { this.noiseHit(at, 0.3, 'lowpass', 600, 0.8, 0.5 * vol); break; }
      case 'clockTick': { this.noiseHit(at, 0.02, 'bandpass', 3500, 4, 0.25 * vol); break; }
      case 'splash': { this.noiseHit(at, 0.6, 'lowpass', 2200, 0.7, 0.9 * vol); this.noiseHit(at + 0.05, 0.4, 'bandpass', 900, 0.8, 0.6 * vol); break; }
      case 'punch': { this.noiseHit(at, 0.08, 'lowpass', 1400, 1, 0.9 * vol); const o = ctx.createOscillator(); o.frequency.setValueAtTime(160, at); o.frequency.exponentialRampToValueAtTime(50, at + 0.12); const g = ctx.createGain(); g.gain.setValueAtTime(0.7 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.16); o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 0.17); break; }
      case 'creak': { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(180, at); o.frequency.linearRampToValueAtTime(260, at + 0.5); o.frequency.linearRampToValueAtTime(150, at + 1.1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6; const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.08 * vol, at + 0.1); g.gain.linearRampToValueAtTime(0, at + 1.15); o.connect(f).connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 1.2); break; }
      case 'alarm': { for (let i = 0; i < 10; i++) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1250; const g = ctx.createGain(); const t0 = at + i * 0.12; g.gain.setValueAtTime(0.05 * vol, t0); g.gain.setValueAtTime(0, t0 + 0.07); o.connect(g).connect(this.sfxBus); o.start(t0); o.stop(t0 + 0.08); } break; }
      case 'miss': { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(220, at); o.frequency.exponentialRampToValueAtTime(140, at + 0.18); const g = ctx.createGain(); g.gain.setValueAtTime(0.12 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.22); o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 0.23); break; }
      case 'scribble': { this.noiseHit(at, 0.12, 'bandpass', 4200, 2, 0.18 * vol); this.noiseHit(at + 0.13, 0.1, 'bandpass', 3600, 2, 0.14 * vol); break; }
      case 'pop': { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(500, at); o.frequency.exponentialRampToValueAtTime(1200, at + 0.08); const g = ctx.createGain(); g.gain.setValueAtTime(0.2 * vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.15); o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 0.16); break; }
    }
  }

  /** A footstep on a surface; foot 0/1 alternates the pitch a little. */
  step(surface: 'gravel' | 'stone' | 'wood', foot: number, vol = 1): void {
    const ctx = this.ctx; if (!ctx) return;
    const at = ctx.currentTime + 0.003;
    // recorded steps: one of six, never the same one twice running
    if (this.samples[`step_${surface}0`]) {
      let k = Math.floor(Math.random() * 6); if (k === this.lastStep[surface]) k = (k + 1 + Math.floor(Math.random() * 5)) % 6;
      this.lastStep[surface] = k;
      const buf = this.samples[`step_${surface}${k}`] ?? this.samples[`step_${surface}0`];
      const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 0.94 + Math.random() * 0.12 - foot * 0.03;
      const g = ctx.createGain(); g.gain.value = (surface === 'gravel' ? 0.5 : surface === 'stone' ? 0.55 : 0.3) * vol;
      s.connect(g).connect(this.sfxBus);
      if (surface === 'stone') { const r = ctx.createGain(); r.gain.value = 0.35; g.connect(r).connect(this.verbSend); }
      s.start(at);
      return;
    }
    if (surface === 'gravel') { this.noiseHit(at, 0.12, 'bandpass', 2200 + foot * 300, 0.7, 0.32 * vol); this.noiseHit(at + 0.03, 0.08, 'highpass', 4000, 1, 0.12 * vol); }
    else if (surface === 'stone') { this.noiseHit(at, 0.05, 'bandpass', 1800 + foot * 200, 2, 0.35 * vol, this.sfxBus); this.noiseHit(at, 0.05, 'bandpass', 1800, 2, 0.12 * vol, this.verbSend); }
    else { this.noiseHit(at, 0.07, 'bandpass', 700 + foot * 80, 2, 0.4 * vol); }
  }

  /** A talking blip for dialogue: each voice has its own pitch and timbre. */
  blip(voice: { pitch: number; wave: OscillatorType; spread: number }, vol = 1): void {
    const ctx = this.ctx; if (!ctx) return;
    const at = ctx.currentTime + 0.002;
    const f = voice.pitch * Math.pow(2, (Math.random() - 0.5) * voice.spread);
    const o = ctx.createOscillator(); o.type = voice.wave; o.frequency.setValueAtTime(f, at); o.frequency.linearRampToValueAtTime(f * 0.92, at + 0.06);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.09 * vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
    o.connect(lp).connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 0.09);
  }

  /** true while the engine voices exist */
  get carRunning(): boolean { return !!this.engine || !!this.carS; }
  /** The family car's engine and the crunch of its tyres; speed in m/s, 0 stops it. */
  car(speed: number, vol = 1): void {
    const ctx = this.ctx; if (!ctx) return;
    // the recorded engine and tyres on gravel, pitched and faded with the speed
    if ((this.samples.engine && this.samples.tyres && !this.engine) || this.carS) {
      if (!this.carS && speed > 0.01) {
        const loop = (b: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const g = ctx.createGain(); g.gain.value = 0; s.connect(g).connect(this.sfxBus); s.start(ctx.currentTime, Math.random() * b.duration); return [s, g] as const; };
        const [e, eg] = loop(this.samples.engine), [t, tg] = loop(this.samples.tyres);
        this.carS = { e, eg, t, tg };
      }
      const c = this.carS; if (!c) return;
      const now = ctx.currentTime;
      c.e.playbackRate.setTargetAtTime(Math.min(1.35, 0.82 + speed * 0.035), now, 0.3);
      c.t.playbackRate.setTargetAtTime(Math.min(1.3, 0.75 + speed * 0.05), now, 0.3);
      c.eg.gain.setTargetAtTime(speed > 0.01 ? 0.32 * vol : 0, now, 0.4);
      c.tg.gain.setTargetAtTime(Math.min(1, speed / 6) * 0.38 * vol, now, 0.3);
      if (speed <= 0.01 && vol === 0) { const cc = c; setTimeout(() => { try { cc.e.stop(); cc.t.stop(); } catch { /* done */ } }, 1500); this.carS = null; }
      return;
    }
    if (!this.engine && speed > 0.01) {
      // a soft, distant purr rather than a buzz: small speakers (iPad) turned the old low sawtooth into a loud hum
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 70;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 140;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
      const g = ctx.createGain(); g.gain.value = 0;
      const g2 = ctx.createGain(); g2.gain.value = 0.35;
      o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(this.sfxBus);
      // tyres on gravel carry most of the sense of the car
      const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1400; nf.Q.value = 0.8; const ng = ctx.createGain(); ng.gain.value = 0; n.connect(nf).connect(ng).connect(this.sfxBus);
      o.start(); o2.start(); n.start();
      this.engine = { o, o2, g, f, n, ng };
    }
    const e = this.engine; if (!e) return;
    const now = ctx.currentTime;
    e.o.frequency.setTargetAtTime(66 + speed * 5, now, 0.3); e.o2.frequency.setTargetAtTime(132 + speed * 10, now, 0.3);
    e.f.frequency.setTargetAtTime(320 + speed * 30, now, 0.3);
    e.g.gain.setTargetAtTime(speed > 0.01 ? 0.022 * vol : 0, now, 0.4);
    e.ng.gain.setTargetAtTime(Math.min(1, speed / 6) * 0.035 * vol, now, 0.3);
    if (speed <= 0.01 && vol === 0) { const en = e; setTimeout(() => { try { en.o.stop(); en.o2.stop(); en.n.stop(); } catch { /* done */ } }, 1500); this.engine = null; }
  }
}

export const audio = new Audio();

// test hook (read-only use by the test scripts)
(globalThis as unknown as { __audio?: Audio }).__audio = audio;
