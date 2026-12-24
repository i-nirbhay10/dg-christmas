import { withBasePath, type StoryChapterId } from '@/config/experience';

/**
 * Real-time Audio & Beat Analysis Engine powered by the user's uploaded Christmas MP3
 * (`/audio/christmas-track.mp3`, 256 kbps CBR 44.1 kHz, 131.422 s, looped seamlessly)
 * routed through Web Audio API `AnalyserNode` for live multi-band FFT energy & onset
 * beat detection.
 *
 * Drives particle glow, aurora waves, moon halo, snowfall swirl, star rays, and
 * beat-snapped chapter transitions with zero per-frame heap allocations.
 */

export const CHRISTMAS_AUDIO_URL = withBasePath('/audio/christmas-track.mp3?v=2');

export interface AudioFeatures {
  bass: number;        // 0..1 smoothed low-end kick energy (20-180 Hz)
  mid: number;         // 0..1 smoothed melodic/chime energy (200-2200 Hz)
  high: number;        // 0..1 smoothed sleigh-bell/hi-hat shimmer (2.5-12 kHz)
  energy: number;      // 0..1 overall track loudness
  beatPulse: number;   // 0..1 sharp musical beat impulse with smooth exponential decay
  isBeatFrame: boolean; // true only on the exact frame a fresh beat onset fires
  beatCount: number;   // total beats detected since playback began
  isPlaying: boolean;
}

export class ChristmasAudioManager {
  private ctx: AudioContext | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private unlocked = false;
  private muted = false;
  private volume = 0.72;

  // Beat detector state
  private avgBass = 0.14;
  private lastBeatSec = -10;
  private clockSec = 0;

  // Zero-allocation reusable output object
  readonly features: AudioFeatures = {
    bass: 0,
    mid: 0,
    high: 0,
    energy: 0,
    beatPulse: 0,
    isBeatFrame: false,
    beatCount: 0,
    isPlaying: false,
  };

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

      const audioEl = new Audio(CHRISTMAS_AUDIO_URL);
      audioEl.loop = true;
      audioEl.preload = 'auto';
      audioEl.crossOrigin = 'anonymous';
      this.audioEl = audioEl;

      const source = ctx.createMediaElementSource(audioEl);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.65;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;

      source.connect(analyser);
      analyser.connect(master);
      master.connect(ctx.destination);

      this.sourceNode = source;
      this.analyser = analyser;
      this.masterGain = master;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.audioEl) {
      this.audioEl.play().catch(() => {});
    }

    this.unlocked = true;
  }

  /** Restarts the uploaded Christmas track smoothly from 0s (used by Replay). */
  restart(): void {
    if (!this.audioEl) return;
    try {
      this.audioEl.currentTime = 0;
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.audioEl.play().catch(() => {});
    } catch {
      // Ignore transient play errors
    }
    this.avgBass = 0.14;
    this.lastBeatSec = this.clockSec;
    this.features.beatPulse = 0.85;
    this.features.isBeatFrame = true;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.06);
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  /**
   * Samples real-time FFT spectrum & adaptive onset beat detection every animation frame.
   * Zero allocations per call.
   */
  sample(dt: number): AudioFeatures {
    this.clockSec += dt;
    const f = this.features;
    f.isBeatFrame = false;

    const playing =
      this.unlocked &&
      this.audioEl !== null &&
      !this.audioEl.paused &&
      !this.audioEl.ended &&
      this.analyser !== null &&
      this.freqBins !== null;

    f.isPlaying = playing;

    if (!playing || !this.analyser || !this.freqBins) {
      const decay = Math.exp(-5.0 * dt);
      f.bass *= decay;
      f.mid *= decay;
      f.high *= decay;
      f.energy *= decay;
      f.beatPulse *= decay;
      return f;
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    const bins = this.freqBins;
    // At 44.1 kHz & fftSize 512, each bin spans ~86.1 Hz
    // Bass kick / sub: bins 0..2 (~0 - 258 Hz)
    const rawBass = (bins[0] * 0.4 + bins[1] * 0.45 + bins[2] * 0.35 + bins[3] * 0.2) / (1.4 * 255);
    // Mid / melody / chimes: bins 4..26 (~344 - 2240 Hz)
    let midSum = 0;
    for (let i = 4; i <= 26; i++) midSum += bins[i];
    const rawMid = midSum / (23 * 255);
    // High / sleigh bells / sparkle: bins 28..140 (~2.4 - 12 kHz)
    let highSum = 0;
    for (let i = 28; i <= 140; i++) highSum += bins[i];
    const rawHigh = highSum / (113 * 255);

    const attackSmooth = (cur: number, target: number, att: number, rel: number) =>
      cur + (target - cur) * (1 - Math.exp(-(target > cur ? att : rel) * dt));

    f.bass = attackSmooth(f.bass, Math.min(1, rawBass * 1.15), 24, 9);
    f.mid = attackSmooth(f.mid, Math.min(1, rawMid * 1.45), 16, 7);
    f.high = attackSmooth(f.high, Math.min(1, rawHigh * 2.1), 20, 8);
    f.energy = Math.min(1, f.bass * 0.48 + f.mid * 0.34 + f.high * 0.18);

    // Track rolling bass baseline over ~0.65s for adaptive tempo-agnostic beat detection
    this.avgBass = this.avgBass + (rawBass - this.avgBass) * (1 - Math.exp(-1.55 * dt));

    const minBeatGap = 0.28; // avoids double-triggering while tracking up to ~214 BPM
    const threshold = Math.max(0.22, this.avgBass * 1.2 + 0.055);
    if (rawBass > threshold && this.clockSec - this.lastBeatSec >= minBeatGap) {
      this.lastBeatSec = this.clockSec;
      const strength = Math.min(1, 0.72 + (rawBass - threshold) * 1.8);
      f.beatPulse = Math.max(f.beatPulse, strength);
      f.isBeatFrame = true;
      f.beatCount++;
    } else {
      f.beatPulse *= Math.exp(-7.2 * dt);
    }

    return f;
  }

  // Optional gentle cues kept as no-ops so the uploaded track plays completely clean & unaltered
  onChapterEnter(_chapter: StoryChapterId): void {}
  tickAmbient(_elapsed: number, _chapter: StoryChapterId): void {}
  playSculptureMorphChime(): void {}
  playGiftOpenSfx(): void {}
  playMagicChime(): void {}

  dispose(): void {
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.src = '';
      } catch {
        // Ignore teardown errors
      }
      this.audioEl = null;
    }
    this.sourceNode?.disconnect();
    this.analyser?.disconnect();
    this.masterGain?.disconnect();
    this.sourceNode = null;
    this.analyser = null;
    this.masterGain = null;
    this.freqBins = null;

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

export const audioManager = new ChristmasAudioManager();
