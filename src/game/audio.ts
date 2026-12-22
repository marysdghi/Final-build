import { AudioSettings, RadioChannelId } from './types';

interface ChannelScore {
  tempoMs: number;
  wave: OscillatorType;
  overtoneRatio: number;
  notes: number[];
  chords?: number[][];
}

// Original public-domain-style procedural Christmas harmonic progressions
// (includes a gentle original celesta arrangement of Pierpont's 1857 public-domain "Jingle Bells")
const CHANNEL_SCORES: Record<RadioChannelId, ChannelScore> = {
  waltz: {
    tempoMs: 620,
    wave: 'sine',
    overtoneRatio: 2.0,
    notes: [
      587.33, 739.99, 880.0, 739.99, 659.25, 880.0, 783.99, 659.25,
      587.33, 659.25, 739.99, 587.33, 493.88, 587.33, 659.25, 0,
      739.99, 880.0, 987.77, 880.0, 783.99, 659.25, 739.99, 587.33,
      493.88, 739.99, 659.25, 493.88, 587.33, 0, 587.33, 0,
    ],
  },
  jingle_bells: {
    tempoMs: 470,
    wave: 'triangle',
    overtoneRatio: 2.0,
    notes: [
      // Gentle felt-piano & celesta arrangement of "Jingle Bells" (James Lord Pierpont, 1857 — Public Domain)
      // Key of F major — warm, mellow, nostalgic Christmas storybook lilt (Verse echo + Chorus)
      440.0, 440.0, 440.0, 0, 440.0, 440.0, 440.0, 0,
      440.0, 523.25, 349.23, 392.0, 440.0, 0, 0, 0,
      466.16, 466.16, 466.16, 466.16, 466.16, 440.0, 440.0, 440.0,
      440.0, 392.0, 392.0, 440.0, 392.0, 0, 523.25, 0,
      440.0, 440.0, 440.0, 0, 440.0, 440.0, 440.0, 0,
      440.0, 523.25, 349.23, 392.0, 440.0, 0, 0, 0,
      466.16, 466.16, 466.16, 466.16, 466.16, 440.0, 440.0, 440.0,
      523.25, 523.25, 466.16, 392.0, 349.23, 0, 0, 0,
    ],
    chords: [
      [174.61, 220.0, 261.63], // F
      [174.61, 220.0, 261.63], // F
      [174.61, 220.0, 261.63], // F
      [174.61, 220.0, 261.63], // F
      [116.54, 174.61, 233.08], // Bb
      [174.61, 220.0, 261.63], // F
      [130.81, 196.0, 261.63], // C
      [130.81, 196.0, 261.63], // C
      [174.61, 220.0, 261.63], // F
      [174.61, 220.0, 261.63], // F
      [174.61, 220.0, 261.63], // F
      [174.61, 220.0, 261.63], // F
      [116.54, 174.61, 233.08], // Bb
      [174.61, 220.0, 261.63], // F
      [130.81, 196.0, 233.08], // C7
      [174.61, 220.0, 261.63], // F
    ],
  },
  hearth_piano: {
    tempoMs: 940,
    wave: 'triangle',
    overtoneRatio: 1.5,
    notes: [
      261.63, 329.63, 392.0, 493.88, 220.0, 261.63, 329.63, 392.0,
      174.61, 220.0, 261.63, 329.63, 196.0, 246.94, 293.66, 392.0,
    ],
    chords: [
      [130.81, 196.0],
      [110.0, 164.81],
      [87.31, 130.81],
      [98.0, 146.83],
    ],
  },
  sugarplum_jazz: {
    tempoMs: 520,
    wave: 'triangle',
    overtoneRatio: 2.0,
    notes: [
      349.23, 440.0, 523.25, 659.25, 0, 587.33, 523.25, 440.0,
      392.0, 493.88, 587.33, 698.46, 0, 659.25, 587.33, 493.88,
      329.63, 392.0, 493.88, 587.33, 0, 523.25, 440.0, 392.0,
    ],
  },
  dance_swing: {
    tempoMs: 390,
    wave: 'triangle',
    overtoneRatio: 2.0,
    notes: [
      392.0, 493.88, 587.33, 0, 659.25, 587.33, 493.88, 0,
      523.25, 659.25, 783.99, 0, 659.25, 523.25, 440.0, 0,
      392.0, 440.0, 493.88, 587.33, 523.25, 493.88, 440.0, 0,
    ],
    chords: [
      [196.0, 293.66],
      [164.81, 246.94],
      [130.81, 261.63],
      [146.83, 220.0],
      [196.0, 293.66],
      [146.83, 220.0],
    ],
  },
  winter_ambient: {
    tempoMs: 1380,
    wave: 'sine',
    overtoneRatio: 3.0,
    notes: [523.25, 0, 659.25, 783.99, 0, 987.77, 880.0, 0, 739.99, 0, 587.33, 0],
  },
};

export class EvermoreAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private crackleTimer: number | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private settings: AudioSettings = {
    masterVolume: 0.9,
    musicVolume: 0.35,
    ambienceVolume: 0.32,
    sfxVolume: 0.5,
    voiceVolume: 0.85,
    musicEnabled: true,
    ambienceEnabled: true,
    sfxEnabled: true,
    voiceEnabled: true,
    muted: false,
  };
  private started = false;
  private melodyIndex = 0;
  private channel: RadioChannelId = 'jingle_bells';
  private radioPlaying = true;
  private cinemaActive = false;
  private insideHearth = false;
  private fireplaceLit = true;
  private inForest = false;
  private zoneKind: string = 'square';
  private distantBellTimer: number | null = null;
  private lastSpokenText = '';
  private lastSpokenAt = 0;

  public unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared soft pink-tinted noise buffer for wind, fire, steam, skates, paper
      const bufLen = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (last + 0.03 * white) / 1.03;
        last = data[i];
        data[i] *= 2.4;
      }
      this.noiseBuffer = buffer;

      this.applySettings(this.settings);
      this.restartMusicLoop();
      this.startAmbienceBeds();
      this.started = true;
    } catch {
      // gracefully ignore audio restriction
    }
  }

  public applySettings(next: AudioSettings): void {
    this.settings = { ...this.settings, ...next };
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.ambienceGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const muteMult = this.settings.muted ? 0 : 1;
    const master = (this.settings.masterVolume ?? 0.9) * muteMult;
    const musicOn = (this.settings.musicEnabled ?? true) && !this.cinemaActive;
    const ambOn = this.settings.ambienceEnabled ?? true;
    const sfxOn = this.settings.sfxEnabled ?? true;
    this.masterGain.gain.setTargetAtTime(master, now, 0.08);
    this.musicGain.gain.setTargetAtTime(musicOn ? this.settings.musicVolume * 0.25 : 0.0001, now, 0.16);
    this.ambienceGain.gain.setTargetAtTime(ambOn ? this.settings.ambienceVolume * 0.24 : 0.0001, now, 0.22);
    this.sfxGain.gain.setTargetAtTime(sfxOn ? this.settings.sfxVolume * 0.48 : 0.0001, now, 0.08);
    if (this.settings.muted || this.settings.voiceEnabled === false) {
      this.stopDialogue();
    }
  }

  public setCinemaActive(active: boolean): void {
    if (this.cinemaActive === active) return;
    this.cinemaActive = active;
    this.applySettings(this.settings);
  }

  public setChannel(channel: RadioChannelId, play = true): void {
    this.channel = channel;
    this.radioPlaying = play;
    this.melodyIndex = 0;
    if (this.started) this.restartMusicLoop();
  }

  public setRadioPlaying(playing: boolean): void {
    this.radioPlaying = playing;
  }

  public getChannel(): RadioChannelId {
    return this.channel;
  }

  public isRadioPlaying(): boolean {
    return this.radioPlaying;
  }

  public setZoneAtmosphere(zone: { insideHearth: boolean; inForest: boolean; fireplaceLit: boolean; indoors: boolean; zoneName?: string }): void {
    this.insideHearth = zone.insideHearth;
    this.inForest = zone.inForest;
    this.fireplaceLit = zone.fireplaceLit;
    const zn = (zone.zoneName || '').toLowerCase();
    this.zoneKind = zn.includes('cinema')
      ? 'cinema'
      : zn.includes('café') || zn.includes('cafe')
        ? 'cafe'
        : zn.includes('hearth')
          ? 'hearth'
          : zn.includes('workshop')
            ? 'workshop'
            : zn.includes('station')
              ? 'station'
              : zn.includes('pond') || zn.includes('lake')
                ? 'lake'
                : zone.inForest
                  ? 'forest'
                  : 'square';

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.fireGain) {
      const targetFire = zone.insideHearth && zone.fireplaceLit ? 0.56 : 0.008;
      this.fireGain.gain.setTargetAtTime(targetFire, now, 0.35);
    }
    if (this.windGain) {
      const targetWind =
        this.zoneKind === 'cinema'
          ? 0.04
          : zone.indoors
            ? 0.09
            : this.zoneKind === 'lake'
              ? 0.56
              : this.zoneKind === 'forest'
                ? 0.48
                : this.zoneKind === 'station'
                  ? 0.34
                  : 0.28;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.45);
    }
  }

  public setInteriorWarmth(insideHearth: boolean): void {
    this.setZoneAtmosphere({
      insideHearth,
      inForest: this.inForest,
      fireplaceLit: this.fireplaceLit,
      indoors: insideHearth,
    });
  }

  private restartMusicLoop(): void {
    if (this.musicTimer) window.clearInterval(this.musicTimer);
    const score = CHANNEL_SCORES[this.channel];
    this.musicTimer = window.setInterval(() => {
      if (
        !this.ctx ||
        !this.musicGain ||
        this.ctx.state !== 'running' ||
        this.settings.muted ||
        !(this.settings.musicEnabled ?? true) ||
        !this.radioPlaying ||
        this.cinemaActive
      ) return;
      const idx = this.melodyIndex % score.notes.length;
      const freq = score.notes[idx];
      this.melodyIndex++;
      const now = this.ctx.currentTime;

      // Soft sustained warm string-pad chords & gentle bass root
      if (score.chords && idx % 4 === 0) {
        const chord = score.chords[Math.floor(idx / 4) % score.chords.length];
        chord.forEach((cf, cIdx) => {
          if (!this.ctx || !this.musicGain) return;
          const co = this.ctx.createOscillator();
          const cFilt = this.ctx.createBiquadFilter();
          cFilt.type = 'lowpass';
          cFilt.frequency.value = 680;
          const cg = this.ctx.createGain();
          co.type = cIdx === 0 ? 'triangle' : 'sine';
          co.frequency.value = cIdx === 0 ? cf * 0.5 : cf;
          cg.gain.setValueAtTime(0.0001, now);
          cg.gain.linearRampToValueAtTime(cIdx === 0 ? 0.14 : 0.085, now + 0.18);
          cg.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
          co.connect(cFilt);
          cFilt.connect(cg);
          cg.connect(this.musicGain);
          co.start(now);
          co.stop(now + 2.45);
        });
      }

      // Very whispered soft sleigh-bell brush on gentle Jingle Bells downbeats
      if (this.channel === 'jingle_bells' && idx % 4 === 0 && this.noiseBuffer) {
        const bell = this.ctx.createBufferSource();
        bell.buffer = this.noiseBuffer;
        const bFilt = this.ctx.createBiquadFilter();
        bFilt.type = 'bandpass';
        bFilt.frequency.value = 5400;
        bFilt.Q.value = 4.5;
        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.0001, now);
        bg.gain.linearRampToValueAtTime(0.022, now + 0.015);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        bell.connect(bFilt);
        bFilt.connect(bg);
        bg.connect(this.musicGain);
        bell.start(now, Math.random() * 0.8, 0.18);
      }

      if (!freq) return;
      // Soft felt-piano melody voice (warm low-pass filtered triangle + delicate celesta shimmer)
      const osc = this.ctx.createOscillator();
      const feltFilter = this.ctx.createBiquadFilter();
      feltFilter.type = 'lowpass';
      feltFilter.frequency.value = this.channel === 'jingle_bells' ? 1420 : 1850;
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = score.wave;
      osc.frequency.value = freq;
      overtone.type = 'sine';
      overtone.frequency.value = freq * score.overtoneRatio;

      const overGain = this.ctx.createGain();
      overGain.gain.value = this.channel === 'jingle_bells' ? 0.11 : 0.13;

      const decay = this.channel === 'winter_ambient' ? 2.4 : this.channel === 'hearth_piano' ? 1.9 : 1.55;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(this.channel === 'winter_ambient' ? 0.25 : 0.36, now + 0.032);
      env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

      osc.connect(feltFilter);
      feltFilter.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);
      env.connect(this.musicGain);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + decay + 0.06);
      overtone.stop(now + decay + 0.06);
    }, score.tempoMs);
  }

  private startAmbienceBeds(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;

    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.28;
    wind.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.ambienceGain);
    wind.start();
    this.windNode = wind;

    const fire = this.ctx.createBufferSource();
    fire.buffer = this.noiseBuffer;
    fire.loop = true;
    const fireFilter = this.ctx.createBiquadFilter();
    fireFilter.type = 'bandpass';
    fireFilter.frequency.value = 920;
    this.fireGain = this.ctx.createGain();
    this.fireGain.gain.value = 0.01;
    fire.connect(fireFilter);
    fireFilter.connect(this.fireGain);
    this.fireGain.connect(this.ambienceGain);
    fire.start();

    // Occasional soft wood crackle pop when near a lit Hearth fireplace
    this.crackleTimer = window.setInterval(() => {
      if (!this.insideHearth || !this.fireplaceLit || this.settings.muted || !(this.settings.ambienceEnabled ?? true)) return;
      if (Math.random() > 0.52) return;
      this.playNoiseBurst(1800 + Math.random() * 1400, 0.035, 0.06, 'bandpass');
    }, 650);

    // Subtle distant winter chimes outdoors (square / lake / forest) — quiet, cozy, non-repetitive
    this.distantBellTimer = window.setInterval(() => {
      if (this.settings.muted || !(this.settings.ambienceEnabled ?? true) || this.cinemaActive) return;
      if (this.zoneKind === 'cinema' || this.zoneKind === 'hearth' || this.zoneKind === 'cafe') return;
      if (Math.random() > 0.22 || !this.ctx || !this.ambienceGain || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const notes = this.zoneKind === 'station' ? [523.25, 659.25] : [1046.5, 1318.5, 1567.98];
      const f = notes[Math.floor(Math.random() * notes.length)];
      const osc = this.ctx.createOscillator();
      const eg = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      eg.gain.setValueAtTime(0.0001, now);
      eg.gain.linearRampToValueAtTime(0.025, now + 0.04);
      eg.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
      osc.connect(eg);
      eg.connect(this.ambienceGain);
      osc.start(now);
      osc.stop(now + 2.2);
    }, 4800);
  }

  private playNoiseBurst(freq: number, dur: number, gainLevel: number, type: BiquadFilterType = 'bandpass'): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, now);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + Math.min(0.02, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(filt);
    filt.connect(env);
    env.connect(this.sfxGain);
    src.start(now, Math.random() * 1.2, dur + 0.02);
  }

  public playFootstep(surface: 'snow' | 'cobble' | 'wood' | 'ice'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    if (surface === 'snow') {
      this.playNoiseBurst(620 * pitchJitter, 0.11, 0.09, 'lowpass');
      return;
    }
    if (surface === 'ice') {
      this.playNoiseBurst(2600 * pitchJitter, 0.14, 0.055, 'highpass');
      return;
    }

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    if (surface === 'wood') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(84, now + 0.065);
      env.gain.setValueAtTime(0.11, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(220 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.05);
      env.gain.setValueAtTime(0.036, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    }
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playIceSkateScrape(): void {
    this.playNoiseBurst(2900 + Math.random() * 900, 0.22, 0.065, 'bandpass');
  }

  public playFireIgnite(): void {
    this.playNoiseBurst(420, 0.48, 0.18, 'lowpass');
    window.setTimeout(() => this.playNoiseBurst(1600, 0.08, 0.1, 'bandpass'), 110);
  }

  public playToggleSwitch(): void {
    this.playChime(1046.5);
  }

  public playCafeSteam(): void {
    this.playNoiseBurst(2200, 0.55, 0.075, 'highpass');
  }

  public playCupClink(): void {
    this.playChime(1480);
  }

  public playEatCrunch(): void {
    this.playNoiseBurst(1400, 0.12, 0.085, 'bandpass');
    window.setTimeout(() => this.playNoiseBurst(1150, 0.1, 0.07, 'bandpass'), 150);
  }

  public playGiftWrap(step: 'paper' | 'scissors' | 'bow'): void {
    if (step === 'paper') this.playNoiseBurst(1250, 0.26, 0.09, 'bandpass');
    else if (step === 'scissors') {
      this.playNoiseBurst(3400, 0.07, 0.09, 'highpass');
      window.setTimeout(() => this.playNoiseBurst(3600, 0.06, 0.08, 'highpass'), 90);
    } else {
      this.playChime(880);
      window.setTimeout(() => this.playChime(1174.66), 95);
    }
  }

  public playTrainWhistle(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [392.0, 493.88].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.99, now + 0.85);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.11, now + 0.08);
      env.gain.setValueAtTime(0.09, now + 0.62);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.96);
    });
  }

  public playTrainBell(): void {
    this.playChime(932.33);
    window.setTimeout(() => this.playChime(932.33), 290);
  }

  public playTrainDoors(open: boolean): void {
    this.playNoiseBurst(open ? 900 : 680, 0.32, 0.07, 'bandpass');
  }

  public playTrainChug(): void {
    this.playNoiseBurst(260, 0.09, 0.055, 'lowpass');
  }

  public playSquareBell(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [329.63, 659.25, 987.77].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      env.gain.setValueAtTime(0.18 / (idx + 1), now);
      env.gain.exponentialRampToValueAtTime(0.0008, now + 2.2 - idx * 0.35);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 2.3);
    });
  }

  public playSleighBells(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    [1318.5, 1567.98, 1760.0, 1567.98, 1975.5].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = this.ctx.currentTime + i * 0.07;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      env.gain.setValueAtTime(0.06, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  public playCameraSwitch(toFpp: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(toFpp ? 420 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(toFpp ? 640 : 380, now + 0.09);
    env.gain.setValueAtTime(0.12, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playChime(freq = 784): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.16, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  public playGlobeShake(): void {
    this.playSleighBells();
  }

  public playSip(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(480, now + 0.14);
    env.gain.setValueAtTime(0.08, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playDoorToggle(opening: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    const now = this.ctx.currentTime;
    // Wooden latch click
    const latch = this.ctx.createOscillator();
    const lEnv = this.ctx.createGain();
    latch.type = 'square';
    latch.frequency.setValueAtTime(opening ? 340 : 210, now);
    latch.frequency.exponentialRampToValueAtTime(opening ? 180 : 120, now + 0.055);
    lEnv.gain.setValueAtTime(0.075, now);
    lEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    latch.connect(lEnv);
    lEnv.connect(this.sfxGain);
    latch.start(now);
    latch.stop(now + 0.07);
    // Soft hinge wood tone
    const creak = this.ctx.createOscillator();
    const cEnv = this.ctx.createGain();
    creak.type = 'triangle';
    creak.frequency.setValueAtTime(opening ? 148 : 196, now + 0.05);
    creak.frequency.linearRampToValueAtTime(opening ? 204 : 132, now + 0.28);
    cEnv.gain.setValueAtTime(0.001, now + 0.05);
    cEnv.gain.linearRampToValueAtTime(0.045, now + 0.11);
    cEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    creak.connect(cEnv);
    cEnv.connect(this.sfxGain);
    creak.start(now + 0.05);
    creak.stop(now + 0.32);
  }

  public playTablePlace(): void {
    this.playChime(660);
    if (this.ctx && this.sfxGain && this.ctx.state === 'running' && !this.settings.muted) {
      this.playNoiseBurst(1250, 0.045, 0.07, 'bandpass');
    }
  }

  public playSnowPack(): void {
    this.playNoiseBurst(540 + Math.random() * 160, 0.16, 0.11, 'lowpass');
  }

  public playCameraShutter(): void {
    this.playNoiseBurst(3800, 0.045, 0.12, 'highpass');
    window.setTimeout(() => this.playNoiseBurst(1800, 0.06, 0.08, 'bandpass'), 55);
  }

  public playGiftOpen(): void {
    this.playNoiseBurst(1450, 0.22, 0.09, 'bandpass');
    window.setTimeout(() => this.playChime(784), 140);
    window.setTimeout(() => this.playChime(987.77), 240);
    window.setTimeout(() => this.playChime(1174.66), 340);
  }

  public playVendingDispense(): void {
    this.playNoiseBurst(320, 0.24, 0.1, 'lowpass');
    window.setTimeout(() => this.playNoiseBurst(860, 0.12, 0.09, 'bandpass'), 220);
    window.setTimeout(() => this.playChime(1046.5), 340);
  }

  public playRadioTune(): void {
    this.playNoiseBurst(2100, 0.09, 0.045, 'bandpass');
  }

  public playEmoteChime(): void {
    this.playChime(1046.5);
  }

  public playPetReaction(kind: 'dog' | 'cat'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.settings.muted) return;
    if (kind === 'cat') {
      this.playNoiseBurst(145, 0.36, 0.09, 'lowpass');
      window.setTimeout(() => this.playChime(987.77), 160);
    } else {
      this.playChime(784);
      window.setTimeout(() => this.playChime(1046.5), 110);
    }
  }

  public isVoiceSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  public stopDialogue(): void {
    try {
      if (this.isVoiceSupported()) window.speechSynthesis.cancel();
    } catch {
      // ignore unsupported environments
    }
  }

  public speakDialogue(
    speakerId: string,
    text: string,
    profile?: { pitch?: number; rate?: number; preferFemale?: boolean }
  ): { spoken: boolean; reason?: string } {
    const clean = text.trim();
    if (!clean) return { spoken: false, reason: 'empty' };
    if (this.settings.muted || this.settings.voiceEnabled === false) {
      return { spoken: false, reason: 'muted' };
    }
    if (!this.isVoiceSupported()) {
      return { spoken: false, reason: 'unsupported' };
    }
    const nowMs = Date.now();
    const key = `${speakerId}:${clean}`;
    if (key === this.lastSpokenText && nowMs - this.lastSpokenAt < 2500) {
      return { spoken: false, reason: 'duplicate' };
    }
    this.lastSpokenText = key;
    this.lastSpokenAt = nowMs;
    try {
      const synth = window.speechSynthesis;
      synth.cancel(); // prevent overlapping voices
      const utter = new SpeechSynthesisUtterance(clean);
      const master = this.settings.masterVolume ?? 0.9;
      const vVol = this.settings.voiceVolume ?? 0.85;
      utter.volume = Math.max(0, Math.min(1, master * vVol));
      utter.pitch = Math.max(0.5, Math.min(1.8, profile?.pitch ?? 1.0));
      utter.rate = Math.max(0.7, Math.min(1.4, profile?.rate ?? 1.0));
      const voices = synth.getVoices?.() ?? [];
      if (voices.length > 0) {
        const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
        const pool = english.length > 0 ? english : voices;
        if (profile?.preferFemale) {
          const picked = pool.find((v) => /female|samantha|victoria|karen|zira|aria|hazel|serena|moira/i.test(v.name));
          utter.voice = picked ?? pool[0];
        } else {
          const picked = pool.find((v) => /male|daniel|david|george|oliver|arthur|fred|alex|guy/i.test(v.name));
          utter.voice = picked ?? pool[Math.min(1, pool.length - 1)];
        }
      }
      synth.speak(utter);
      return { spoken: true };
    } catch {
      return { spoken: false, reason: 'error' };
    }
  }

  public dispose(): void {
    this.stopDialogue();
    if (this.musicTimer) window.clearInterval(this.musicTimer);
    if (this.crackleTimer) window.clearInterval(this.crackleTimer);
    if (this.distantBellTimer) window.clearInterval(this.distantBellTimer);
    try {
      this.windNode?.stop();
    } catch {
      // ignore
    }
    this.ctx?.close().catch(() => {});
  }
}
