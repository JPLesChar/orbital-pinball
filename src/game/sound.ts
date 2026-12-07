// Centralized SoundManager: procedural 90s sci-fi arcade & mechanical pinball
// sound synthesizer using the Web Audio API (zero external audio files).

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private unlocked: boolean = false;

  // Plunger spring coil step tracker
  private lastChargeCoilStep: number = -1;

  private lastWallSoundTime: number = 0;
  private lastBallSoundTime: number = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('orbital_vanguard_muted');
      if (saved === 'true') this.muted = true;
    } catch {
      // Ignore storage failures
    }

    if (typeof window !== 'undefined') {
      const handleFirstGesture = () => {
        this.unlock();
        if (this.unlocked) {
          window.removeEventListener('pointerdown', handleFirstGesture);
          window.removeEventListener('keydown', handleFirstGesture);
          window.removeEventListener('touchstart', handleFirstGesture);
        }
      };
      window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
      window.addEventListener('keydown', handleFirstGesture, { passive: true });
      window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    }
  }

  public unlock(): void {
    const audio = this.initAudioNodes();
    if (!audio) return;
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().then(() => {
        this.unlocked = true;
      }).catch(() => {});
    } else {
      this.unlocked = true;
    }
  }

  private initAudioNodes(): { ctx: AudioContext; out: AudioNode } | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (!this.noiseBuffer) {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.6);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    if (!this.compressor || !this.masterGain) {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.9;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.08;

      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.masterGain = master;
      this.compressor = compressor;
    }

    return { ctx: this.ctx, out: this.masterGain };
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted) return null;
    const audio = this.initAudioNodes();
    if (!audio) return null;
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
    return audio;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopPlungerCharge();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.015);
    }
    try {
      localStorage.setItem('orbital_vanguard_muted', String(muted));
    } catch {
      // Ignore storage failures
    }
  }

  public toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainVal: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(time);
    src.stop(time + duration + 0.01);
  }

  // 1. Plunger / Ball Launch: Dry, tight mechanical spring compression ticks & release
  private playSpringCoilTick(step: number): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Dry metal spring coil notch click (very short, damped)
    this.playNoiseBurst(ctx, out, now, 0.009, 'bandpass', 1350 + step * 150, 1.1, 0.085);

    const tick = ctx.createOscillator();
    const g = ctx.createGain();
    tick.type = 'triangle';
    const f = 210 + step * 32;
    tick.frequency.setValueAtTime(f, now);
    tick.frequency.exponentialRampToValueAtTime(f * 0.58, now + 0.018);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    tick.connect(g);
    g.connect(out);
    tick.start(now);
    tick.stop(now + 0.024);
  }

  public startPlungerCharge(): void {
    this.lastChargeCoilStep = 0;
    this.playSpringCoilTick(0);
  }

  public updatePlungerCharge(pull: number): void {
    if (this.muted) return;
    const clamped = Math.max(0, Math.min(1, pull));
    const step = Math.floor(clamped * 7);
    if (step > this.lastChargeCoilStep) {
      this.lastChargeCoilStep = step;
      this.playSpringCoilTick(step);
    }
  }

  public stopPlungerCharge(): void {
    this.lastChargeCoilStep = -1;
  }

  public playLaunch(power: number): void {
    this.stopPlungerCharge();
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const p = Math.max(0.25, Math.min(1, power));

    // 1. Dry rubber plunger tip striking steel ball (tight low-mid punch)
    const impact = ctx.createOscillator();
    const impactG = ctx.createGain();
    impact.type = 'triangle';
    impact.frequency.setValueAtTime(215 + p * 45, now);
    impact.frequency.exponentialRampToValueAtTime(52, now + 0.044);
    impactG.gain.setValueAtTime(0.36, now);
    impactG.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
    impact.connect(impactG);
    impactG.connect(out);
    impact.start(now);
    impact.stop(now + 0.056);

    // 2. Dry metal plunger washer & housing snap
    this.playNoiseBurst(ctx, out, now, 0.015, 'bandpass', 1650, 1.0, 0.28);

    // 3. Tightly damped coil spring recoil snap (no wet synth sweep)
    const spring = ctx.createOscillator();
    const springFilter = ctx.createBiquadFilter();
    const springG = ctx.createGain();
    spring.type = 'sawtooth';
    spring.frequency.setValueAtTime(320 + p * 85, now + 0.004);
    spring.frequency.exponentialRampToValueAtTime(125, now + 0.064);
    springFilter.type = 'lowpass';
    springFilter.Q.value = 0.8;
    springFilter.frequency.setValueAtTime(920, now + 0.004);
    springFilter.frequency.exponentialRampToValueAtTime(320, now + 0.064);
    springG.gain.setValueAtTime(0.14, now + 0.004);
    springG.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    spring.connect(springFilter);
    springFilter.connect(springG);
    springG.connect(out);
    spring.start(now + 0.004);
    spring.stop(now + 0.072);

    // 4. Brief dry ball roll leaving shooter rail
    this.playNoiseBurst(ctx, out, now + 0.012, 0.055, 'lowpass', 1100, 0.7, 0.075 * p);
  }

  // 2. Flippers: Sharp, snappy mechanical solenoid 'clack'
  public playFlipper(up: boolean): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    if (up) {
      // Sharp solenoid clack transient
      this.playNoiseBurst(ctx, out, now, 0.014, 'bandpass', 2500, 1.5, 0.26);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.042);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.055);
    } else {
      // Lighter return clack
      this.playNoiseBurst(ctx, out, now, 0.011, 'bandpass', 1100, 1.6, 0.1);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.032);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.04);
    }
  }

  // 3. Pop Bumpers: Tight, punchy electromagnetic solenoid pop with subtle pitch variation
  public playBumper(level: number = 1): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const pitchJitter = 0.96 + Math.random() * 0.08;
    const baseFreq = (155 + (level - 1) * 18) * pitchJitter;

    // Sharp plastic bumper cap & solenoid striker snap (0-12ms)
    this.playNoiseBurst(ctx, out, now, 0.012, 'bandpass', 2400, 1.8, 0.28);

    // Tight electromagnetic coil impulse (fast downward clamp, no loose upward boing)
    const coil = ctx.createOscillator();
    const coilFilter = ctx.createBiquadFilter();
    const coilGain = ctx.createGain();

    coil.type = 'sawtooth';
    coil.frequency.setValueAtTime(baseFreq * 1.9, now);
    coil.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, now + 0.038);

    coilFilter.type = 'bandpass';
    coilFilter.Q.value = 2.4;
    coilFilter.frequency.setValueAtTime(1150, now);
    coilFilter.frequency.exponentialRampToValueAtTime(260, now + 0.045);

    coilGain.gain.setValueAtTime(0.28, now);
    coilGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    coil.connect(coilFilter);
    coilFilter.connect(coilGain);
    coilGain.connect(out);
    coil.start(now);
    coil.stop(now + 0.052);

    // Dense magnetic core thump (punchy 40ms chest kick)
    const kick = ctx.createOscillator();
    const kickG = ctx.createGain();
    kick.type = 'triangle';
    kick.frequency.setValueAtTime(250 * pitchJitter, now);
    kick.frequency.exponentialRampToValueAtTime(56, now + 0.032);
    kickG.gain.setValueAtTime(0.36, now);
    kickG.gain.exponentialRampToValueAtTime(0.001, now + 0.044);
    kick.connect(kickG);
    kickG.connect(out);
    kick.start(now);
    kick.stop(now + 0.048);
  }

  // 4. Slingshots: Fast, high-energy laser/plasma 'zaps'
  public playSlingshot(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'square';
    osc.frequency.setValueAtTime(1620, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.075);

    osc2.frequency.setValueAtTime(1660, now);
    osc2.frequency.exponentialRampToValueAtTime(225, now + 0.075);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.value = 2.0;

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.09);
    osc2.stop(now + 0.09);

    // Snappy plasma transient
    this.playNoiseBurst(ctx, out, now, 0.015, 'highpass', 2400, 1.2, 0.16);
  }

  // 5. Rollover Lanes & Targets: Ascending arpeggiated computer 'blips' and digital chimes
  public playTarget(
    index: number = 0,
    kind: 'drop' | 'standup' | 'fuel' | 'rollover' = 'standup',
    setCompleted: boolean = false
  ): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    if (kind === 'drop') {
      // Crisp drop-target mechanical clack + digital blip
      this.playNoiseBurst(ctx, out, now, 0.014, 'bandpass', 2100, 1.4, 0.18);
    }

    if (setCompleted) {
      // Ascending high-pitch arpeggiated digital chime for completing a target/lane set
      const arpNotes = [587.33, 739.99, 880, 1174.66, 1479.98];
      arpNotes.forEach((freq, i) => {
        const t = now + i * 0.048;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, t);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 3200;
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(filter);
        filter.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.12);
      });
      return;
    }

    // Crisp 2-step ascending computer arpeggio blip scaled by target/lane index
    const roots = [523.25, 587.33, 659.25, 783.99, 880];
    const root = roots[index % roots.length];
    const notes = kind === 'fuel' ? [root, root * 1.25, root * 1.5] : [root, root * 1.5];

    notes.forEach((freq, i) => {
      const t = now + i * 0.036;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2800;

      g.gain.setValueAtTime(0.095, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  public playDropBankReset(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.07);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.085);
    this.playNoiseBurst(ctx, out, now, 0.02, 'bandpass', 1500, 1.3, 0.18);
  }

  // 6. Ramps & Orbitals: Sweeping sci-fi 'whoosh' / warp-speed Doppler effect
  public playOrbitalWhoosh(speed: number = 600): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const scale = Math.min(1.25, Math.max(0.8, speed / 750));

    // Filtered noise Doppler sweep
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 3.5;
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(2500 * scale, now + 0.16);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.44);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.46);
    }

    // Doppler synth carrier sweep
    const osc = ctx.createOscillator();
    const oscG = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(590 * scale, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.42);
    oscG.gain.setValueAtTime(0.001, now);
    oscG.gain.linearRampToValueAtTime(0.11, now + 0.13);
    oscG.gain.exponentialRampToValueAtTime(0.001, now + 0.43);
    osc.connect(oscG);
    oscG.connect(out);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  public playSpinner(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    this.playNoiseBurst(ctx, out, now, 0.008, 'bandpass', 2800, 2.0, 0.09);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250 + Math.random() * 200, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.018);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  public playWallImpact(speed: number, isMetal: boolean): void {
    if (speed < 130) return;
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    if (now - this.lastWallSoundTime < 0.045) return;
    this.lastWallSoundTime = now;

    const intensity = Math.min(1, (speed - 130) / 850);
    if (intensity < 0.05) return;

    if (isMetal) {
      const ping = ctx.createOscillator();
      const g = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(2400 + Math.random() * 220, now);
      g.gain.setValueAtTime(0.045 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
      ping.connect(g);
      g.connect(out);
      ping.start(now);
      ping.stop(now + 0.028);
    } else {
      const thock = ctx.createOscillator();
      const g = ctx.createGain();
      thock.type = 'sine';
      thock.frequency.setValueAtTime(195, now);
      thock.frequency.exponentialRampToValueAtTime(78, now + 0.022);
      g.gain.setValueAtTime(0.08 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      thock.connect(g);
      g.connect(out);
      thock.start(now);
      thock.stop(now + 0.03);
    }
  }

  public playBallCollision(speed: number): void {
    if (speed < 85) return;
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    if (now - this.lastBallSoundTime < 0.045) return;
    this.lastBallSoundTime = now;

    const intensity = Math.min(1, speed / 700);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3100, now);
    g.gain.setValueAtTime(0.075 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  public playSaucerCapture(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Sci-fi lock beam + computer arpeggio
    const freqs = [440, 554.37, 659.25, 880];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playSaucerKick(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.1);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
    this.playNoiseBurst(ctx, out, now, 0.018, 'bandpass', 1700, 1.4, 0.18);
  }

  // 7. Ball Drain: Dry, low descending power-down tone
  public playDrain(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Subtle dry trough thud at drain entry
    this.playNoiseBurst(ctx, out, now, 0.018, 'lowpass', 650, 0.8, 0.14);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(165, now);
    osc1.frequency.exponentialRampToValueAtTime(36, now + 0.34);
    osc2.frequency.setValueAtTime(110, now);
    osc2.frequency.exponentialRampToValueAtTime(28, now + 0.34);

    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(580, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.34);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.38);
    osc2.stop(now + 0.38);
  }

  // 8. Mission Complete / Extra Ball: Celebratory 90s MIDI-style sci-fi fanfare
  public playMissionComplete(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // 90s MIDI poly-brass style fanfare melody + bass root
    const melody = [
      { freq: 523.25, t: 0, dur: 0.11 },
      { freq: 659.25, t: 0.1, dur: 0.11 },
      { freq: 783.99, t: 0.2, dur: 0.11 },
      { freq: 1046.5, t: 0.31, dur: 0.34 },
    ];

    melody.forEach((n) => {
      const start = now + n.t;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(n.freq, start);
      o2.frequency.setValueAtTime(n.freq * 1.004, start); // Classic MIDI chorus detune

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, start);
      filter.frequency.exponentialRampToValueAtTime(1400, start + n.dur);

      g.gain.setValueAtTime(0.1, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + n.dur);

      o1.connect(filter);
      o2.connect(filter);
      filter.connect(g);
      g.connect(out);
      o1.start(start);
      o2.start(start);
      o1.stop(start + n.dur + 0.01);
      o2.stop(start + n.dur + 0.01);
    });

    // Punchy MIDI synth bass root C3
    const bass = ctx.createOscillator();
    const bassG = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(130.81, now);
    bassG.gain.setValueAtTime(0.18, now);
    bassG.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    bass.connect(bassG);
    bassG.connect(out);
    bass.start(now);
    bass.stop(now + 0.56);
  }

  public playExtraBall(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Mechanical cabinet knocker + ascending 90s sci-fi extra-ball fanfare
    this.playNoiseBurst(ctx, out, now, 0.025, 'bandpass', 1200, 1.3, 0.28);
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((freq, i) => {
      const t = now + 0.03 + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  public playFanfare(): void {
    this.playMissionComplete();
  }

  public playSkillShot(): void {
    this.playMissionComplete();
  }

  public playCombo(comboCount: number): void {
    const step = Math.min(comboCount, 4);
    this.playTarget(step, 'rollover', comboCount >= 4);
  }

  public playOverdrive(): void {
    this.playMissionComplete();
  }

  public playTilt(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.setValueAtTime(82, now + 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.38);
  }
}

export const soundManager = new SoundManager();
export const soundEngine = soundManager;
