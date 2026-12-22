// Procedural Web Audio API soundscape & indie game SFX synthesizer

import type { ArchetypeTag } from './config/monsters.config';
import { readPreference, savePreference } from './preferences';

const SOUND_PREF_STORAGE_KEY = 'skp_echoes_hud_sound_enabled';
const VOLUME_PREF_STORAGE_KEY = 'skp_echoes_audio_volumes_v1';

export type AudioChannel = 'bgm' | 'sfx';
export type AudioVolumes = Record<AudioChannel, number>;

/** At these levels the mix sounds as it did before volumes could be changed. */
const DEFAULT_VOLUMES: AudioVolumes = { bgm: 0.65, sfx: 0.85 };

const ARCHETYPE_TONE: Record<ArchetypeTag, readonly [number, number]> = {
  heavy: [165, 220],
  mobility: [440, 660],
  scan: [523.25, 783.99],
};

function loadVolumes(): AudioVolumes {
  const saved = readPreference(VOLUME_PREF_STORAGE_KEY) as Partial<AudioVolumes> | null;
  return {
    bgm: clampVolume(saved?.bgm ?? DEFAULT_VOLUMES.bgm),
    sfx: clampVolume(saved?.sfx ?? DEFAULT_VOLUMES.sfx),
  };
}

function clampVolume(level: number): number {
  return Number.isFinite(level) ? Math.round(Math.max(0, Math.min(1, level)) * 100) / 100 : 0.8;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private channelGains: Record<AudioChannel, GainNode> | null = null;
  private ambientRunning = false;
  private ambientTimer: number | null = null;
  private bossMode = false;
  private lastDenyTime = -10;
  public muted = readPreference(SOUND_PREF_STORAGE_KEY) === false;
  private volumes = loadVolumes();

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.5;
      this.masterGain.connect(this.ctx.destination);
      this.channelGains = { bgm: this.ctx.createGain(), sfx: this.ctx.createGain() };
      this.channelGains.bgm.connect(this.masterGain);
      this.channelGains.sfx.connect(this.masterGain);
      this.applyVolumes();

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.22;
      this.ambientGain.connect(this.channelGains.bgm);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.ambientRunning) {
      this.startAmbient();
    }
  }

  /** Stops the audio thread while the page is hidden; phones would keep playing it in the background. */
  public setPageHidden(hidden: boolean): void {
    if (!this.ctx) return;
    void (hidden ? this.ctx.suspend() : this.ctx.resume());
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    savePreference(SOUND_PREF_STORAGE_KEY, !this.muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  public getVolume(channel: AudioChannel): number {
    return this.volumes[channel];
  }

  public setVolume(channel: AudioChannel, level: number): void {
    this.volumes[channel] = clampVolume(level);
    this.applyVolumes();
    savePreference(VOLUME_PREF_STORAGE_KEY, this.volumes);
  }

  public resetVolumes(): void {
    this.setVolume('bgm', DEFAULT_VOLUMES.bgm);
    this.setVolume('sfx', DEFAULT_VOLUMES.sfx);
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.channelGains) return;
    for (const channel of ['bgm', 'sfx'] as const) {
      const gain = this.volumes[channel] / DEFAULT_VOLUMES[channel];
      this.channelGains[channel].gain.setTargetAtTime(gain, this.ctx.currentTime, 0.015);
    }
  }

  public playArchetypeSwitch(archetype: ArchetypeTag): void {
    const [from, to] = ARCHETYPE_TONE[archetype];
    this.playSweep(archetype === 'heavy' ? 'triangle' : 'sine', from, to, 0.085, 0.18, 0.13);
  }

  public playArchetypeDenied(): void {
    const now = this.ctx?.currentTime ?? 0;
    if (now - this.lastDenyTime < 0.12) return;
    this.lastDenyTime = now;
    this.playSweep('sawtooth', 210, 135, 0.09, 0.11, 0.11);
  }

  public playHazardDodged(): void {
    this.playSweep('triangle', 660, 990, 0.075, 0.17, 0.12);
    this.playSweep('sine', 1174.66, 1174.66, 0.01, 0.13, 0.115, 0.065);
  }

  public playParry(): void {
    this.playSweep('triangle', 1480, 2217, 0.05, 0.2, 0.18);
    this.playSweep('square', 520, 260, 0.06, 0.08, 0.09);
  }

  private playSweep(
    type: OscillatorType,
    from: number,
    to: number,
    sweep: number,
    peak: number,
    length: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + sweep);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(gain);
    gain.connect(this.channelGains.sfx);
    osc.start(now);
    osc.stop(now + length + 0.01);
  }

  public setBossMode(active: boolean): void {
    this.bossMode = active;
  }

  private startAmbient(): void {
    if (!this.ctx || !this.ambientGain) return;
    this.ambientRunning = true;

    // Soft nocturnal drone (two detuned low sine/triangle oscillators)
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.connect(this.ambientGain);

    for (const freq of [65.41, 98.0, 130.81]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.value = freq < 80 ? 0.18 : 0.08;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
    }

    // Periodic melancholy glass/bell chimes in D minor pentatonic
    const scale = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46];
    const bossScale = [146.83, 174.61, 207.65, 220.0, 293.66, 311.13];

    const scheduleNote = () => {
      if (!this.ctx || !this.ambientGain) return;
      if (!this.muted && this.ctx.state === 'running') {
        const pool = this.bossMode ? bossScale : scale;
        const freq = pool[Math.floor(Math.random() * pool.length)];
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = this.bossMode ? 'triangle' : 'sine';
        osc2.type = 'sine';
        osc.frequency.value = freq;
        osc2.frequency.value = freq * 2.003;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(this.bossMode ? 0.14 : 0.09, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (this.bossMode ? 1.8 : 3.2));
        osc.connect(g);
        osc2.connect(g);
        g.connect(this.ambientGain);
        osc.start(t);
        osc2.start(t);
        osc.stop(t + 3.4);
        osc2.stop(t + 3.4);
      }
      this.ambientTimer = window.setTimeout(scheduleNote, this.bossMode ? 900 + Math.random() * 900 : 1800 + Math.random() * 2400);
    };
    scheduleNote();
  }

  private playNoiseBurst(duration: number, filterFreq: number, q: number, volume: number, type: BiquadFilterType = 'bandpass'): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.35), t + duration);
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.channelGains.sfx);
    src.start(t);
  }

  public playJump(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.12);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playLand(): void {
    this.playNoiseBurst(0.07, 220, 1.2, 0.14, 'lowpass');
  }

  public playStep(): void {
    this.playNoiseBurst(0.035, 360 + Math.random() * 140, 1.8, 0.055, 'bandpass');
  }

  public playSlash(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    this.playNoiseBurst(0.14, 1750, 1.6, 0.25, 'bandpass');
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.11);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playHit(heavy = false): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    this.playNoiseBurst(heavy ? 0.16 : 0.09, heavy ? 520 : 980, 1.2, heavy ? 0.34 : 0.22, 'lowpass');
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 170 : 280, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + (heavy ? 0.18 : 0.1));
    g.gain.setValueAtTime(heavy ? 0.25 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.19 : 0.11));
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playPulse(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    for (const [freq, vol] of [[392, 0.18], [587.33, 0.14], [783.99, 0.11], [1174.66, 0.07]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, t + 0.65);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.72);
      osc.connect(g);
      g.connect(this.channelGains.sfx);
      osc.start(t);
      osc.stop(t + 0.75);
    }
    this.playNoiseBurst(0.22, 1200, 0.8, 0.16, 'bandpass');
  }

  public playDash(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    this.playNoiseBurst(0.18, 2200, 2.2, 0.24, 'bandpass');
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(840, t + 0.12);
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playHurt(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.24);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.26);
    this.playNoiseBurst(0.15, 420, 1.0, 0.22, 'lowpass');
  }

  public playShrine(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.channelGains) return;
      const t = this.ctx.currentTime + i * 0.08;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.9);
      osc.connect(g);
      g.connect(this.channelGains.sfx);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  public playTelegraph(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.16);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  public playBossSlam(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.42);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.46);
    this.playNoiseBurst(0.32, 300, 0.9, 0.32, 'lowpass');
  }

  public playUI(): void {
    if (!this.ctx || !this.channelGains || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.08);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.channelGains.sfx);
    osc.start(t);
    osc.stop(t + 0.2);
  }
}
