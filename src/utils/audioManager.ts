import type { StoryChapterId } from '@/config/experience';

/**
 * Procedural Web Audio API Winter Holiday Sound Engine with a continuous
 * looping "Christmas Jingle" background soundtrack (public-domain "Jingle Bells",
 * 1857 — arranged as a soft, sparkling winter music-box celesta, warm string/harp
 * pad harmony, gentle sleigh-bell rhythm, and subtle snowfall ambience).
 *
 * Uses precise AudioContext lookahead scheduling so playback stays rock-steady
 * alongside 60 FPS WebGL rendering. Respects browser autoplay strictly (starts
 * only after user gesture) and cleans up all timers/nodes on dispose().
 */

const NOTE_FREQ: Record<string, number> = {
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
  Fs6: 1479.98,
  G6: 1567.98,
};

interface MelodyNote {
  beat: number; // position in beats (16 beats = 4 bars, 32 beats = 8 bars)
  note: string;
  len: number; // duration in beats
  gain?: number;
}

interface PadChord {
  beat: number;
  notes: string[];
  len: number;
}

// Gentle 16-measure G Major music-box loop of the classic "Jingle Bells" chorus
// with a soft 2-beat sparkling turnaround so it loops seamlessly forever.
const BPM = 104;
const SECONDS_PER_BEAT = 60 / BPM;
const LOOP_BEATS = 32;

const JINGLE_MELODY: readonly MelodyNote[] = [
  // Bar 1: Jin-gle bells
  { beat: 0, note: 'B4', len: 0.9 },
  { beat: 1, note: 'B4', len: 0.9 },
  { beat: 2, note: 'B4', len: 1.85 },
  // Bar 2: Jin-gle bells
  { beat: 4, note: 'B4', len: 0.9 },
  { beat: 5, note: 'B4', len: 0.9 },
  { beat: 6, note: 'B4', len: 1.85 },
  // Bar 3: Jin-gle all the
  { beat: 8, note: 'B4', len: 0.9 },
  { beat: 9, note: 'D5', len: 0.9 },
  { beat: 10, note: 'G4', len: 1.35 },
  { beat: 11.5, note: 'A4', len: 0.45 },
  // Bar 4: way!
  { beat: 12, note: 'B4', len: 3.4 },

  // Bar 5: Oh what fun it
  { beat: 16, note: 'C5', len: 0.9 },
  { beat: 17, note: 'C5', len: 0.9 },
  { beat: 18, note: 'C5', len: 1.35 },
  { beat: 19.5, note: 'C5', len: 0.45 },
  // Bar 6: is to ride in a
  { beat: 20, note: 'C5', len: 0.9 },
  { beat: 21, note: 'B4', len: 0.9 },
  { beat: 22, note: 'B4', len: 0.9 },
  { beat: 23, note: 'B4', len: 0.45 },
  { beat: 23.5, note: 'B4', len: 0.45 },
  // Bar 7 (A ending): one-horse o-pen
  { beat: 24, note: 'B4', len: 0.9 },
  { beat: 25, note: 'A4', len: 0.9 },
  { beat: 26, note: 'A4', len: 0.9 },
  { beat: 27, note: 'B4', len: 0.9 },
  // Bar 8: sleigh! Hey! (soft sparkle bridge into second half)
  { beat: 28, note: 'A4', len: 1.85 },
  { beat: 30, note: 'D5', len: 1.6 },
];

const JINGLE_MELODY_SECOND: readonly MelodyNote[] = [
  // Bar 9-12: repeat phrase
  { beat: 0, note: 'B4', len: 0.9 },
  { beat: 1, note: 'B4', len: 0.9 },
  { beat: 2, note: 'B4', len: 1.85 },
  { beat: 4, note: 'B4', len: 0.9 },
  { beat: 5, note: 'B4', len: 0.9 },
  { beat: 6, note: 'B4', len: 1.85 },
  { beat: 8, note: 'B4', len: 0.9 },
  { beat: 9, note: 'D5', len: 0.9 },
  { beat: 10, note: 'G4', len: 1.35 },
  { beat: 11.5, note: 'A4', len: 0.45 },
  { beat: 12, note: 'B4', len: 3.4 },

  // Bar 13-16: resolved ending!
  { beat: 16, note: 'C5', len: 0.9 },
  { beat: 17, note: 'C5', len: 0.9 },
  { beat: 18, note: 'C5', len: 1.35 },
  { beat: 19.5, note: 'C5', len: 0.45 },
  { beat: 20, note: 'C5', len: 0.9 },
  { beat: 21, note: 'B4', len: 0.9 },
  { beat: 22, note: 'B4', len: 0.9 },
  { beat: 23, note: 'B4', len: 0.45 },
  { beat: 23.5, note: 'B4', len: 0.45 },
  { beat: 24, note: 'D5', len: 0.9 },
  { beat: 25, note: 'D5', len: 0.9 },
  { beat: 26, note: 'C5', len: 0.9 },
  { beat: 27, note: 'A4', len: 0.9 },
  { beat: 28, note: 'G4', len: 3.6, gain: 0.14 },
];

const JINGLE_CHORDS: readonly PadChord[] = [
  { beat: 0, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 4, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 8, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 12, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 16, notes: ['C3', 'E3', 'G3'], len: 4 },
  { beat: 20, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 24, notes: ['A3', 'D4', 'Fs4'], len: 4 },
  { beat: 28, notes: ['D3', 'Fs3', 'A3'], len: 4 },
];

const JINGLE_CHORDS_SECOND: readonly PadChord[] = [
  { beat: 0, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 4, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 8, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 12, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 16, notes: ['C3', 'E3', 'G3'], len: 4 },
  { beat: 20, notes: ['G3', 'B3', 'D4'], len: 4 },
  { beat: 24, notes: ['D3', 'Fs3', 'C4'], len: 4 },
  { beat: 28, notes: ['G3', 'B3', 'D4'], len: 4 },
];

export class ChristmasAudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private windGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private loopOrigin = 0;
  private nextHalf = 0; // 0 = first 8 bars, 1 = second 8 bars (resolved ending)
  private nextBeat = 0;

  private unlocked = false;
  private muted = false;
  private volume = 0.65;
  private motifStep = 0;

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  /** Must be called inside a user gesture handler (e.g., ENTER button click). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.25;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      compressor.connect(master);
      master.connect(ctx.destination);
      this.masterGain = master;

      const musicBus = ctx.createGain();
      musicBus.gain.value = 0.72; // gentle background music balance
      musicBus.connect(compressor);
      this.musicGain = musicBus;

      const reverb = ctx.createConvolver();
      reverb.buffer = this.createImpulseResponse(ctx, 2.8, 2.2);
      const reverbMix = ctx.createGain();
      reverbMix.gain.value = 0.5;
      reverb.connect(reverbMix);
      reverbMix.connect(compressor);
      this.reverbNode = reverb;

      this.startSnowAmbience(ctx, master);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.unlocked = true;
    this.startJingleLoop();
  }

  private createImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buffer;
  }

  private startSnowAmbience(ctx: AudioContext, dest: AudioNode): void {
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 4;
    const noiseBuf = ctx.createBuffer(1, len, sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.022 * white) / 1.022;
      lastOut = data[i];
    }

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    filter.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.value = 0.032;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();

    this.windSource = src;
    this.windGain = gain;
  }

  private startJingleLoop(): void {
    if (!this.ctx || this.schedulerTimer) return;
    this.loopOrigin = this.ctx.currentTime + 0.15;
    this.nextHalf = 0;
    this.nextBeat = 0;

    // Lookahead scheduler keeps the Christmas Jingle rock-steady alongside WebGL frames
    this.schedulerTimer = setInterval(() => this.scheduleAhead(), 120);
    this.scheduleAhead();
  }

  private scheduleAhead(): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode || !this.unlocked) return;
    const horizon = this.ctx.currentTime + 0.45;

    while (this.loopOrigin + this.nextBeat * SECONDS_PER_BEAT < horizon) {
      const beatStart = this.loopOrigin + this.nextBeat * SECONDS_PER_BEAT;
      const melody = this.nextHalf === 0 ? JINGLE_MELODY : JINGLE_MELODY_SECOND;
      const chords = this.nextHalf === 0 ? JINGLE_CHORDS : JINGLE_CHORDS_SECOND;

      // Schedule melody notes occurring on this 0.5-beat grid slot
      for (const m of melody) {
        if (Math.abs(m.beat - this.nextBeat) < 0.01) {
          const baseFreq = NOTE_FREQ[m.note];
          if (baseFreq) {
            const dur = m.len * SECONDS_PER_BEAT;
            // Warm music-box celesta voice
            this.playCelesta(baseFreq, beatStart, dur * 1.18, m.gain ?? 0.12);
            // Soft sparkling octave bell harmonic above
            this.playCelesta(baseFreq * 2.0, beatStart, dur * 0.9, (m.gain ?? 0.12) * 0.28);
          }
        }
      }

      // Schedule soft sustained winter pad harmony every bar
      for (const c of chords) {
        if (Math.abs(c.beat - this.nextBeat) < 0.01) {
          const dur = c.len * SECONDS_PER_BEAT;
          const perVoice = 0.068 / c.notes.length;
          for (const n of c.notes) {
            const f = NOTE_FREQ[n];
            if (f) this.playPadVoice(f, beatStart, dur, perVoice);
          }
          // Gentle bass pluck root note on beat 1 of each bar
          const bassFreq = NOTE_FREQ[c.notes[0]];
          if (bassFreq) {
            this.playCelesta(bassFreq * 0.5, beatStart, dur * 0.85, 0.075);
          }
        }
      }

      // Subtle rhythmic sleigh-bell pulse on every whole beat
      if (Math.abs(this.nextBeat - Math.round(this.nextBeat)) < 0.01) {
        const beatIdx = Math.round(this.nextBeat);
        const accent = beatIdx % 4 === 0 ? 0.055 : beatIdx % 2 === 0 ? 0.04 : 0.026;
        this.playSleighBell(beatStart, accent);
      }

      this.nextBeat += 0.5;
      if (this.nextBeat >= LOOP_BEATS) {
        this.nextBeat = 0;
        this.loopOrigin += LOOP_BEATS * SECONDS_PER_BEAT;
        this.nextHalf = this.nextHalf === 0 ? 1 : 0;
      }
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
    }
  }

  /** Subtle harmonious bell accent when the visual story enters a new chapter. */
  onChapterEnter(chapter: StoryChapterId): void {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const noteMap: Record<StoryChapterId, string> = {
      opening: 'G5',
      tree: 'D5',
      reindeer: 'B5',
      santa: 'C6',
      waves: 'D6',
      greeting: 'G5',
    };
    const freq = NOTE_FREQ[noteMap[chapter]] ?? NOTE_FREQ.G5;
    this.playBell(freq, now, 2.8, 0.065);
  }

  /** No-op kept for seamless integration with SceneManager's animation loop. */
  tickAmbient(_elapsed: number, _chapter: StoryChapterId): void {
    // Background Christmas Jingle now plays continuously via the AudioContext scheduler.
  }

  playSculptureMorphChime(): void {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6];
    const base = notes[this.motifStep % notes.length];
    this.motifStep++;
    this.playBell(base, now, 2.0, 0.055);
  }

  playGiftOpenSfx(): void {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const sparkle = [NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6, NOTE_FREQ.G6];
    sparkle.forEach((f, i) => {
      this.playCelesta(f, now + i * 0.05, 0.9, 0.075);
    });
  }

  playMagicChime(): void {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playBell(NOTE_FREQ.D5, now, 1.9, 0.065);
    this.playBell(NOTE_FREQ.G5, now + 0.09, 2.1, 0.065);
    this.playBell(NOTE_FREQ.B5, now + 0.18, 2.4, 0.055);
  }

  private playPadVoice(freq: number, start: number, dur: number, gainAmt: number): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, start);
    filter.frequency.linearRampToValueAtTime(780, start + dur * 0.4);
    filter.frequency.linearRampToValueAtTime(380, start + dur);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gainAmt, start + 0.35);
    env.gain.setValueAtTime(gainAmt * 0.85, start + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0005, start + dur + 0.25);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.musicGain);
    env.connect(this.reverbNode);

    osc.start(start);
    osc.stop(start + dur + 0.3);
  }

  private playCelesta(freq: number, start: number, dur: number, gainAmt: number): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode) return;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, start);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.22, start);
    overGain.gain.exponentialRampToValueAtTime(0.001, start + dur * 0.42);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gainAmt, start + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0006, start + dur);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.musicGain);
    env.connect(this.reverbNode);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + dur + 0.05);
    overtone.stop(start + dur + 0.05);
  }

  private playBell(freq: number, start: number, dur: number, gainAmt: number): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode) return;
    const ratios = [1, 2.0, 2.76];
    ratios.forEach((ratio, idx) => {
      if (!this.ctx || !this.musicGain || !this.reverbNode) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratio, start);
      const partialGain = gainAmt / (idx * 1.6 + 1);
      const pDur = dur / (idx * 0.55 + 1);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(partialGain, start + 0.016);
      env.gain.exponentialRampToValueAtTime(0.0005, start + pDur);

      osc.connect(env);
      env.connect(this.musicGain);
      env.connect(this.reverbNode);
      osc.start(start);
      osc.stop(start + pDur + 0.05);
    });
  }

  private playSleighBell(start: number, gainAmt: number): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode) return;
    const freqs = [3340, 4620, 6120, 7480];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.musicGain || !this.reverbNode) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f + Math.random() * 120, start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(gainAmt * (0.28 - idx * 0.04), start + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0004, start + 0.14 + idx * 0.02);

      osc.connect(env);
      env.connect(this.musicGain);
      env.connect(this.reverbNode);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  dispose(): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    try {
      this.windSource?.stop();
    } catch {
      // Already stopped
    }
    this.windGain?.disconnect();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

export const audioManager = new ChristmasAudioManager();
