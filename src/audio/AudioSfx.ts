import { clamp01, rampTo, setAt } from "./AudioUtils";

export type UiSoundKind = "hover" | "click" | "confirm" | "back" | "error";

export interface SimEventLike {
    type: string;
    message?: string;
}

interface ToneOptions {
    type: OscillatorType;
    from: number;
    to?: number;
    duration: number;
    gain: number;
    delay?: number;
    destination?: AudioNode | null;
    filter?: { type: BiquadFilterType; frequency: number; to?: number; q?: number };
}

interface BurstOptions {
    duration: number;
    gain: number;
    delay?: number;
    filterType?: BiquadFilterType;
    frequency?: number;
    frequencyTo?: number;
    q?: number;
    destination?: AudioNode | null;
    playbackRate?: number;
}

export class AudioSfx {
    protected context: AudioContext | null = null;
    protected bus: AudioNode | null = null;
    protected master: AudioNode | null = null;
    protected noiseBuffer: AudioBuffer | null = null;

    attach(
        context: AudioContext,
        bus: AudioNode | null,
        master: AudioNode | null,
        noiseBuffer: AudioBuffer | null,
    ): void {
        this.context = context;
        this.bus = bus;
        this.master = master;
        this.noiseBuffer = noiseBuffer;
    }

    detach(): void {
        this.context = null;
        this.bus = null;
        this.master = null;
        this.noiseBuffer = null;
    }

    playGearClunk(gear: number): void {
        this.burst({
            duration: 0.1,
            gain: 0.12,
            filterType: "lowpass",
            frequency: gear === -1 ? 320 : 480,
        });
        this.tone({
            type: "square",
            from: gear === -1 ? 70 : 90,
            to: 45,
            duration: 0.07,
            gain: 0.05,
        });
    }

    playGearShift(gear: number, quality = 1): void {
        const q = Number.isFinite(quality) ? clamp01(quality) : 1;
        this.playGearClunk(gear);
        this.tone({
            type: "triangle",
            from: 1100 + Math.max(0, gear) * 70,
            to: 680,
            duration: 0.045,
            gain: 0.025 + q * 0.01,
        });
        if (q < 0.55) {
            this.burst({
                duration: 0.16,
                gain: 0.06,
                filterType: "bandpass",
                frequency: 1400,
                q: 3,
            });
        }
    }

    playGearReject(): void {
        this.tone({
            type: "square",
            from: 130,
            to: 100,
            duration: 0.1,
            gain: 0.05,
            filter: { type: "lowpass", frequency: 900, q: 0.9 },
        });
        this.burst({ duration: 0.06, gain: 0.04, filterType: "bandpass", frequency: 650, q: 2 });
    }

    playClutch(pressed: boolean): void {
        if (pressed) {
            this.tone({ type: "triangle", from: 260, to: 160, duration: 0.05, gain: 0.04 });
        } else {
            this.tone({ type: "sine", from: 180, to: 240, duration: 0.05, gain: 0.035 });
        }
    }

    playStarter(): void {
        this.burst({
            duration: 0.22,
            gain: 0.07,
            filterType: "lowpass",
            frequency: 240,
        });
        this.tone({ type: "sawtooth", from: 82, to: 118, duration: 0.2, gain: 0.045 });
    }

    playEngineStart(): void {
        this.tone({ type: "sawtooth", from: 55, to: 135, duration: 0.28, gain: 0.07 });
        this.burst({ duration: 0.16, gain: 0.035, filterType: "bandpass", frequency: 220, q: 1.2 });
    }

    playEngineStop(): void {
        this.tone({ type: "sawtooth", from: 135, to: 38, duration: 0.42, gain: 0.06 });
    }

    playHandbrake(engaged: boolean): void {
        if (engaged) {
            this.tone({ type: "square", from: 220, to: 120, duration: 0.06, gain: 0.05 });
            this.burst({
                duration: 0.07,
                gain: 0.035,
                filterType: "bandpass",
                frequency: 900,
                q: 2.5,
            });
        } else {
            this.tone({ type: "square", from: 140, to: 230, duration: 0.05, gain: 0.04 });
        }
    }

    playAbs(strength = 0.6): void {
        const level = clamp01(strength);
        for (let index = 0; index < 3; index += 1) {
            this.burst({
                duration: 0.06,
                gain: 0.05 * level,
                delay: index * 0.09,
                filterType: "bandpass",
                frequency: 1800,
                q: 1.5,
            });
        }
        this.tone({
            type: "square",
            from: 65,
            to: 55,
            duration: 0.06,
            gain: 0.04 * level,
            filter: { type: "lowpass", frequency: 400, q: 0.7 },
        });
    }

    protected tone(options: ToneOptions): void {
        const context = this.context;
        const destination = options.destination ?? this.bus ?? this.master;
        if (!context || !destination) return;
        const now = context.currentTime + (options.delay ?? 0);
        const oscillator = context.createOscillator();
        oscillator.type = options.type;
        const from = Math.max(1, options.from);
        setAt(oscillator.frequency, from, now);
        if (options.to !== undefined) {
            rampTo(oscillator.frequency, Math.max(1, options.to), now + options.duration, true);
        }
        const gain = context.createGain();
        const peak = Math.max(0.0002, options.gain);
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, peak, now + Math.min(0.012, options.duration * 0.3), false);
        rampTo(gain.gain, 0.0001, now + options.duration, true);
        let node: AudioNode = oscillator;
        if (options.filter) {
            const filter = context.createBiquadFilter();
            filter.type = options.filter.type;
            setAt(filter.frequency, options.filter.frequency, now);
            if (options.filter.to !== undefined) {
                rampTo(filter.frequency, options.filter.to, now + options.duration, true);
            }
            setAt(filter.Q, options.filter.q ?? 0.8, now);
            oscillator.connect(filter);
            node = filter;
        }
        node.connect(gain);
        gain.connect(destination);
        oscillator.start(now);
        oscillator.stop(now + options.duration + 0.03);
    }

    protected burst(options: BurstOptions): void {
        const context = this.context;
        const destination = options.destination ?? this.bus ?? this.master;
        if (!context || !destination || !this.noiseBuffer) return;
        const now = context.currentTime + (options.delay ?? 0);
        const source = context.createBufferSource();
        source.buffer = this.noiseBuffer;
        if (options.playbackRate !== undefined && source.playbackRate) {
            setAt(source.playbackRate, options.playbackRate, now);
        }
        const filter = context.createBiquadFilter();
        filter.type = options.filterType ?? "lowpass";
        setAt(filter.frequency, options.frequency ?? 800, now);
        if (options.frequencyTo !== undefined) {
            rampTo(filter.frequency, options.frequencyTo, now + options.duration, true);
        }
        setAt(filter.Q, options.q ?? 0.8, now);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, now);
        rampTo(
            gain.gain,
            Math.max(0.0002, options.gain),
            now + Math.min(0.02, options.duration * 0.2),
            false,
        );
        rampTo(gain.gain, 0.0001, now + options.duration, true);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(destination);
        source.start(now);
        source.stop(now + options.duration + 0.03);
    }
}
