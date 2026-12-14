export class SantaAudioEngine {
  private ac: AudioContext | null = null;
  private mix: GainNode | null = null;
  private adest: MediaStreamAudioDestinationNode | null = null;
  private enabled = false;
  private lastStep = -1;
  private hoStartPlayed = false;
  private hoEndPlayed = false;
  private lastEvent = -1;

  // Festive holiday melody ("Jingle Bells" joyful loop across 32 eighth-note steps)
  private readonly melody: Record<number, [number, number]> = (() => {
    const out: Record<number, [number, number]> = {};
    let cursor = 0;
    const phrase: Array<[number, number]> = [
      // E5 E5 E5 | E5 E5 E5 | E5 G5 C5 D5 | E5 - -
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
      // F5 F5 F5 F5 | F5 E5 E5 E5 | E5 D5 D5 E5 | D5 G5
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
    this.hoStartPlayed = false;
    this.hoEndPlayed = false;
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
    // Bright bell accent alongside Santa's laugh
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
      const m = this.melody[k];
      if (m) {
        this.note(m[0], m[1] * 0.21, 'triangle', 0.12);
        this.note(m[0] + 12, m[1] * 0.14, 'sine', 0.045);
      }
      if (k % 8 === 0) this.note(48, 0.42, 'sine', 0.18);
      if (k % 8 === 4) this.note(55, 0.34, 'sine', 0.14);
      if (k % 2 === 1) this.sleighBell(0.055);
    }

    if (t < 0.35) {
      if (!this.hoStartPlayed) {
        this.hoStartPlayed = true;
        this.hoHoHo();
      }
    } else {
      this.hoStartPlayed = false;
    }

    const totalLaunchEnd = introDur + count * cycleDur;
    if (t >= totalLaunchEnd && t < totalLaunchEnd + 0.35) {
      if (!this.hoEndPlayed) {
        this.hoEndPlayed = true;
        this.hoHoHo();
      }
    } else if (t < totalLaunchEnd) {
      this.hoEndPlayed = false;
    }

    if (t >= introDur && t < totalLaunchEnd && phase >= 0) {
      const stage = phase >= 2.2 ? 2 : phase >= 1.3 ? 1 : 0;
      const evt = activeIndex * 10 + stage;
      if (evt !== this.lastEvent) {
        this.lastEvent = evt;
        if (stage === 1) {
          this.beep(480, 0.18, 'triangle', 0.13);
        } else if (stage === 2) {
          this.beep(660 + activeIndex * 24, 0.24, 'sine', 0.17);
          this.elfWrapCue(620 + (activeIndex % 5) * 65, 0.15);
          this.sleighBell(0.09);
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
