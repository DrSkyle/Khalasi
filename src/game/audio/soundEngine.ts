import type { DriverState, GameSettings, GameSignal } from '../types';

export class MicrobusSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private settings: GameSettings | null = null;
  private unlocked = false;
  private fmTimer: number | null = null;
  private fmStep = 0;

  public unlock(settings: GameSettings): void {
    this.settings = settings;
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.applySettings(settings);
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.sfxGain = ctx.createGain();
      this.radioGain = ctx.createGain();
      this.sfxGain.connect(this.masterGain);
      this.radioGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Subtle low-passed microbus diesel idle hum (completely silent until playing)
      const engineOsc = ctx.createOscillator();
      const engineFilter = ctx.createBiquadFilter();
      const engineGain = ctx.createGain();
      engineOsc.type = 'triangle';
      engineOsc.frequency.value = 46;
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 140;
      engineGain.gain.value = 0.0001;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(this.sfxGain);
      engineOsc.start();
      this.engineOsc = engineOsc;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      this.unlocked = true;
      this.applySettings(settings);
    } catch {
      // Audio unavailable
    }
  }

  /** Smoothly modulate subtle diesel engine idle/cruise hum based on vehicle speed & state */
  public updateEngineHum(
    busSpeed: number,
    driverState: DriverState,
    active: boolean
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.settings?.muted) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const prepBoost = driverState === 'PREPARING_TO_DEPART' ? 8 : 0;
    const targetFreq = 45 + busSpeed * 42 + prepBoost;
    const targetCutoff = 125 + busSpeed * 120;
    const targetGain =
      driverState === 'BRAKING'
        ? 0.024
        : driverState === 'ACCELERATING'
          ? 0.032
          : 0.014 + busSpeed * 0.014;
    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.12);
    this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.12);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.12);
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const m = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, now, 0.03);
    this.sfxGain?.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
    this.radioGain?.gain.setTargetAtTime(settings.radioVolume * 0.25, now, 0.05);
  }

  /** Cozy built-in Nepali folk pentatonic bus-radio groove (only plays when user turns FM ON) */
  public setBuiltInRadioPlaying(playing: boolean): void {
    if (!playing) {
      if (this.fmTimer !== null) {
        window.clearInterval(this.fmTimer);
        this.fmTimer = null;
      }
      return;
    }
    if (this.fmTimer !== null) return;
    // Nepali folk pentatonic scale (C D E G A) warm plucked sarangi/madal vibe
    const melody = [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66];
    this.fmTimer = window.setInterval(() => {
      if (!this.ctx || !this.radioGain || this.settings?.muted) return;
      const now = this.ctx.currentTime;
      const freq = melody[this.fmStep % melody.length];
      this.fmStep += 1;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 0.45);
    }, 480);
  }

  public handleSignal(sig: GameSignal): void {
    if (!this.ctx || !this.unlocked || this.settings?.muted) return;
    switch (sig.type) {
      case 'coin_clink':
        this.playCoinClink();
        break;
      case 'note_rustle':
        this.playNoteRustle();
        break;
      case 'help_chime':
        this.playWarmChord([440, 554.37, 659.25]);
        break;
      case 'seat_move':
        this.playWarmChord([392, 493.88, 587.33]);
        break;
      case 'call_rider':
        this.playSoftCall();
        break;
      case 'roof_slap':
        this.playRoofSlap();
        break;
      case 'door_open':
        this.playDoorSlide(true);
        break;
      case 'door_close':
        this.playDoorSlide(false);
        break;
      case 'stop_bell':
        this.playStopChime();
        break;
      case 'caught_lying':
        this.playCaughtBuzz();
        break;
      case 'engine_engage':
        this.playEngineEngage();
        break;
      case 'engine_accel':
        this.playEngineAccel();
        break;
      case 'engine_brake':
        this.playEngineBrake();
        break;
      case 'driver_ack':
        this.playDriverAck();
        break;
      case 'level_up':
      case 'month_passed':
        this.playWarmChord([523.25, 659.25, 783.99, 1046.5]);
        break;
      case 'bus_horn':
        this.playBusHorn();
        break;
      case 'event_chime':
        this.playWarmChord([523.25, 659.25]);
        break;
      case 'garage_wrench':
        this.playGarageWrench();
        break;
      case 'achievement_unlock':
        this.playWarmChord([587.33, 739.99, 880, 1174.66]);
        break;
      default:
        break;
    }
  }

  private playBusHorn(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    // Authentic dual-tone Kathmandu microbus horn (honk-honk)
    [0, 0.2].forEach((offset, idx) => {
      const dur = idx === 0 ? 0.14 : 0.24;
      [330, 415].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.06, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(gain);
        gain.connect(sfx);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
    });
  }

  private playGarageWrench(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    [520, 740, 620].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      gain.gain.setValueAtTime(0.001, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.065 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.09);
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.1);
    });
  }

  private playCoinClink(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      gain.gain.setValueAtTime(0.001, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.04 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.16);
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.18);
    });
  }

  private playNoteRustle(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private playRoofSlap(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    [0, 0.12].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195, now + offset);
      osc.frequency.exponentialRampToValueAtTime(62, now + offset + 0.08);
      gain.gain.setValueAtTime(0.24, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.095);
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(now + offset);
      osc.stop(now + offset + 0.1);
    });
  }

  private playStopChime(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740, now);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  private playSoftCall(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.1);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private playDoorSlide(open: boolean): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 130 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 210 : 105, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  private playWarmChord(freqs: number[]): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const start = now + i * 0.045;
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  private playCaughtBuzz(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.22);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playEngineEngage(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.32);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  private playEngineAccel(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.42);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  private playEngineBrake(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.34);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  private playDriverAck(): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(sfx);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public dispose(): void {
    this.setBuiltInRadioPlaying(false);
    try {
      this.engineOsc?.stop();
    } catch {
      // ignore
    }
    this.engineOsc = null;
    this.engineFilter = null;
    this.engineGain = null;
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
