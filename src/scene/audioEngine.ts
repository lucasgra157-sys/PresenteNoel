export type ArenaMode = 'santa' | 'monkey' | 'rabbit' | 'elf';

export class SantaAudioEngine {
  private ac: AudioContext | null = null;
  private mix: GainNode | null = null;
  private adest: MediaStreamAudioDestinationNode | null = null;
  private enabled = false;
  private mode: ArenaMode = 'santa';
  private lastStep = -1;
  private introCuePlayed = false;
  private endCuePlayed = false;
  private lastEvent = -1;

  // Festive holiday melody ("Jingle Bells" joyful loop across 32 eighth-note steps)
  private readonly santaMelody: Record<number, [number, number]> = (() => {
    const out: Record<number, [number, number]> = {};
    let cursor = 0;
    const phrase: Array<[number, number]> = [
      [76, 1],
      [76, 1],
      [76, 2],
      [76, 1],
      [76, 1],
      [76, 2],
      [76, 1],
      [79, 1],
      [72, 1],
      [74, 1],
      [76, 4],
      [77, 1],
      [77, 1],
      [77, 1],
      [77, 1],
      [77, 1],
      [76, 1],
      [76, 1],
      [76, 1],
      [76, 1],
      [74, 1],
      [74, 1],
      [76, 1],
      [74, 2],
      [79, 2],
    ];
    for (const [midi, len] of phrase) {
      if (midi > 0) out[cursor] = [midi, len];
      cursor += len;
    }
    return out;
  })();

  // Playful tropical marimba melody loop for Monkey & Tree arena (32 steps)
  private readonly monkeyMelody: Record<number, [number, number]> = (() => {
    const out: Record<number, [number, number]> = {};
    let cursor = 0;
    const phrase: Array<[number, number]> = [
      [72, 2],
      [76, 2],
      [79, 2],
      [76, 2],
      [81, 2],
      [79, 2],
      [76, 4],
      [74, 2],
      [77, 2],
      [81, 2],
      [79, 2],
      [76, 2],
      [74, 2],
      [72, 4],
    ];
    for (const [midi, len] of phrase) {
      if (midi > 0) out[cursor] = [midi, len];
      cursor += len;
    }
    return out;
  })();

  // Bouncy spring garden melody loop for Rabbit & Carrots arena (32 steps)
  private readonly rabbitMelody: Record<number, [number, number]> = (() => {
    const out: Record<number, [number, number]> = {};
    let cursor = 0;
    const phrase: Array<[number, number]> = [
      [79, 1],
      [81, 1],
      [84, 2],
      [79, 1],
      [81, 1],
      [84, 2],
      [86, 2],
      [84, 2],
      [81, 2],
      [79, 2],
      [77, 1],
      [79, 1],
      [81, 2],
      [76, 2],
      [79, 2],
      [74, 2],
      [76, 2],
      [72, 4],
    ];
    for (const [midi, len] of phrase) {
      if (midi > 0) out[cursor] = [midi, len];
      cursor += len;
    }
    return out;
  })();

  // Enchanted celesta library melody loop for Wise Elf & Bookshelf arena (32 steps)
  private readonly elfMelody: Record<number, [number, number]> = (() => {
    const out: Record<number, [number, number]> = {};
    let cursor = 0;
    const phrase: Array<[number, number]> = [
      [76, 1],
      [79, 1],
      [83, 2],
      [88, 2],
      [86, 2],
      [83, 2],
      [79, 2],
      [81, 2],
      [84, 2],
      [79, 1],
      [83, 1],
      [86, 2],
      [84, 2],
      [83, 2],
      [81, 2],
      [79, 2],
      [76, 4],
    ];
    for (const [midi, len] of phrase) {
      if (midi > 0) out[cursor] = [midi, len];
      cursor += len;
    }
    return out;
  })();

  public setMode(mode: ArenaMode): void {
    this.mode = mode;
    this.resetCues();
  }

  public init(): void {
    if (this.ac) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    this.ac = new AudioCtx();
    this.adest = this.ac.createMediaStreamDestination();
    this.mix = this.ac.createGain();
    this.mix.gain.value = 0.65;
    this.mix.connect(this.ac.destination);
    this.mix.connect(this.adest);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): boolean {
    this.init();
    this.enabled = next;
    if (this.ac && this.ac.state === 'suspended' && next) {
      void this.ac.resume();
    }
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public getAudioTracks(): MediaStreamTrack[] {
    if (!this.adest) return [];
    return this.adest.stream.getAudioTracks();
  }

  public resetCues(): void {
    this.lastStep = -1;
    this.introCuePlayed = false;
    this.endCuePlayed = false;
    this.lastEvent = -1;
  }

  private beep(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.14,
    startOffset = 0,
  ): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const now = a.currentTime + startOffset;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.mix);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  private note(
    midi: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.12,
  ): void {
    this.beep(440 * Math.pow(2, (midi - 69) / 12), dur, type, vol);
  }

  private sleighBell(vol = 0.06): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const now = a.currentTime;
    const freqs = [2637, 3520, 4186];
    for (const f of freqs) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol / freqs.length, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.mix);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }

  private elfWrapCue(pitch = 680, vol = 0.16): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const now = a.currentTime;
    for (let k = 0; k < 2; k++) {
      const t = now + k * 0.09;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch * (k === 0 ? 1 : 1.25), t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, t + 0.075);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(gain);
      gain.connect(this.mix);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  private monkeyChatter(vol = 0.16): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const now = a.currentTime;
    const chirps: Array<[number, number, number, number]> = [
      [0.0, 0.1, 480, 740],
      [0.12, 0.1, 520, 810],
      [0.24, 0.12, 680, 960],
      [0.39, 0.14, 720, 560],
    ];
    for (const [offset, dur, f0, f1] of chirps) {
      const t = now + offset;
      const osc = a.createOscillator();
      const bp = a.createBiquadFilter();
      const gain = a.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 1.6;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(this.mix);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }
  }

  private rabbitHopCue(vol = 0.16): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const now = a.currentTime;
    const hops: Array<[number, number, number, number]> = [
      [0.0, 0.09, 420, 740],
      [0.12, 0.09, 490, 860],
      [0.24, 0.13, 560, 1020],
    ];
    for (const [offset, dur, f0, f1] of hops) {
      const t = now + offset;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.mix);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  private elfSparkleCue(vol = 0.14): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const mix = this.mix;
    const now = a.currentTime;
    const chimes = [784, 987.77, 1174.66, 1567.98];
    chimes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain);
      gain.connect(mix);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  private hoHoHo(): void {
    if (!this.ac || !this.mix || !this.enabled) return;
    const a = this.ac;
    const now = a.currentTime;
    const bursts: Array<[number, number, number, number]> = [
      [0.0, 0.18, 210, 170],
      [0.24, 0.18, 235, 185],
      [0.48, 0.34, 260, 165],
    ];
    for (const [offset, dur, fStart, fEnd] of bursts) {
      const t = now + offset;
      const osc = a.createOscillator();
      const filter = a.createBiquadFilter();
      const gain = a.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, t);
      osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, t);
      filter.Q.value = 2.2;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.mix);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }
    this.beep(784, 0.22, 'sine', 0.12, 0.0);
    this.beep(988, 0.22, 'sine', 0.12, 0.24);
    this.beep(1046.5, 0.36, 'sine', 0.14, 0.48);
  }

  public tick(
    t: number,
    introDur: number,
    cycleDur: number,
    count: number,
    activeIndex: number,
    phase: number,
  ): void {
    if (!this.ac || !this.enabled) return;

    const step = Math.floor(t / 0.24);
    if (step !== this.lastStep) {
      this.lastStep = step;
      const k = step % 32;
      const activeMelody =
        this.mode === 'santa'
          ? this.santaMelody
          : this.mode === 'monkey'
            ? this.monkeyMelody
            : this.mode === 'rabbit'
              ? this.rabbitMelody
              : this.elfMelody;
      const m = activeMelody[k];
      if (m) {
        if (this.mode === 'santa') {
          this.note(m[0], m[1] * 0.21, 'triangle', 0.12);
          this.note(m[0] + 12, m[1] * 0.14, 'sine', 0.045);
        } else if (this.mode === 'monkey') {
          this.note(m[0], m[1] * 0.18, 'sine', 0.14);
          this.note(m[0] + 12, 0.08, 'triangle', 0.05);
        } else if (this.mode === 'rabbit') {
          this.note(m[0], m[1] * 0.16, 'triangle', 0.13);
          this.note(m[0] + 12, 0.09, 'sine', 0.055);
        } else {
          this.note(m[0], m[1] * 0.22, 'sine', 0.13);
          this.note(m[0] + 12, 0.12, 'triangle', 0.055);
        }
      }
      if (k % 8 === 0) this.note(48, 0.42, 'sine', 0.18);
      if (k % 8 === 4) this.note(55, 0.34, 'sine', 0.14);
      if (this.mode === 'santa' && k % 2 === 1) this.sleighBell(0.055);
    }

    if (t < 0.35) {
      if (!this.introCuePlayed) {
        this.introCuePlayed = true;
        if (this.mode === 'santa') {
          this.hoHoHo();
        } else if (this.mode === 'monkey') {
          this.monkeyChatter(0.16);
        } else if (this.mode === 'rabbit') {
          this.rabbitHopCue(0.16);
        } else {
          this.elfSparkleCue(0.15);
        }
      }
    } else {
      this.introCuePlayed = false;
    }

    const totalLaunchEnd = introDur + count * cycleDur;
    if (t >= totalLaunchEnd && t < totalLaunchEnd + 0.35) {
      if (!this.endCuePlayed) {
        this.endCuePlayed = true;
        if (this.mode === 'santa') {
          this.hoHoHo();
        } else if (this.mode === 'monkey') {
          this.monkeyChatter(0.2);
        } else if (this.mode === 'rabbit') {
          this.rabbitHopCue(0.2);
        } else {
          this.elfSparkleCue(0.18);
        }
      }
    } else if (t < totalLaunchEnd) {
      this.endCuePlayed = false;
    }

    if (t >= introDur && t < totalLaunchEnd && phase >= 0) {
      const stage = phase >= 2.2 ? 2 : phase >= 1.3 ? 1 : 0;
      const evt = activeIndex * 10 + stage;
      if (evt !== this.lastEvent) {
        this.lastEvent = evt;
        if (stage === 1) {
          this.beep(480, 0.18, 'triangle', 0.13);
        } else if (stage === 2) {
          if (this.mode === 'santa') {
            this.beep(660 + activeIndex * 24, 0.24, 'sine', 0.17);
            this.elfWrapCue(620 + (activeIndex % 5) * 65, 0.15);
            this.sleighBell(0.09);
          } else if (this.mode === 'monkey') {
            this.beep(580 + activeIndex * 22, 0.2, 'sine', 0.16);
            this.elfWrapCue(760 + (activeIndex % 4) * 70, 0.15);
          } else if (this.mode === 'rabbit') {
            this.beep(620 + activeIndex * 24, 0.2, 'triangle', 0.16);
            this.elfWrapCue(820 + (activeIndex % 4) * 65, 0.14);
          } else {
            this.beep(698 + activeIndex * 22, 0.24, 'sine', 0.15);
            this.elfSparkleCue(0.09);
          }
        }
      }
    }
  }

  public dispose(): void {
    if (this.ac) {
      void this.ac.close().catch(() => {});
      this.ac = null;
      this.mix = null;
      this.adest = null;
    }
  }
}
