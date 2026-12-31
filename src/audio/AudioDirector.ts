import { EngineAudio, type EngineSampleUrls } from "./EngineAudio";
import { AdaptiveMusic, type MusicContext } from "./AdaptiveMusic";
import { AmbienceEngine, resolveAmbienceKey } from "./AmbienceEngine";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import {
    clamp01,
    createNoiseBuffer,
    disconnectNode,
    getAudioContextConstructor,
    rampTo,
    safeClose,
    safeResume,
    safeSuspend,
    setAt,
    setTarget,
    stopSource,
} from "./AudioUtils";

export type UiSoundKind = "hover" | "click" | "confirm" | "back" | "error";
export type SpaceKind = "exterior" | "cockpit" | "tunnel";

export interface AudioDirectorOptions {
    engineSamples?: EngineSampleUrls;
}

export interface SimEventLike {
    type: string;
    message?: string;
}

interface NoiseLayer {
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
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

export class AudioDirector {
    private context: AudioContext | null = null;
    private master: GainNode | null = null;
    private vehicleBus: GainNode | null = null;
    private cabinFilter: BiquadFilterNode | null = null;
    private reverbSend: GainNode | null = null;
    private reverbWet: GainNode | null = null;
    private convolver: ConvolverNode | null = null;
    private impulses: Partial<Record<SpaceKind, AudioBuffer>> = {};
    private readonly engineAudio: EngineAudio;
    private readonly music = new AdaptiveMusic();
    private readonly ambience = new AmbienceEngine();
    private wind: NoiseLayer | null = null;
    private road: NoiseLayer | null = null;
    private tire: NoiseLayer | null = null;
    private scrub: NoiseLayer | null = null;
    private squealOsc: OscillatorNode | null = null;
    private squealFilter: BiquadFilterNode | null = null;
    private squealGain: GainNode | null = null;
    private starterGain: GainNode | null = null;
    private starterOsc: OscillatorNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private enabled: boolean;
    private volume: number;
    private engineLevel = 0.8;
    private tireLevel = 0.6;
    private windLevel = 0.5;
    private initialized = false;
    private cabin = false;
    private manualSpace: SpaceKind | null = null;
    private autoSpace: SpaceKind = "exterior";
    private musicContext: MusicContext | null = null;
    private lastHandbrake = false;
    private lastClutchPedal = 0;
    private absCooldown = 0;
    private time = 0;

    constructor(enabled = true, volume = 0.7, options: AudioDirectorOptions = {}) {
        this.enabled = Boolean(enabled);
        this.volume = clamp01(volume);
        this.engineAudio = new EngineAudio("na", { samples: options.engineSamples });
    }

    async start(): Promise<void> {
        if (this.initialized) {
            await this.unlock();
            return;
        }
        const AudioContextClass = getAudioContextConstructor();
        if (!AudioContextClass) return;
        let context: AudioContext;
        try {
            context = new AudioContextClass();
        } catch {
            return;
        }
        this.context = context;
        try {
            this.buildGraph(context);
        } catch {
            this.cleanupContext();
            return;
        }
        this.initialized = true;
        await this.unlock();
        this.applySpace();
    }

    async unlock(): Promise<void> {
        await safeResume(this.context);
    }

    setEnabled(enabled: boolean): void {
        this.enabled = Boolean(enabled);
        if (this.master && this.context) {
            setTarget(
                this.master.gain,
                this.enabled ? this.volume : 0,
                this.context.currentTime,
                0.08,
            );
        }
        this.music.setEnabled(this.enabled);
        this.ambience.setEnabled(this.enabled);
    }

    setVolume(volume: number): void {
        if (!Number.isFinite(volume)) return;
        this.volume = clamp01(volume);
        if (this.master && this.context && this.enabled) {
            setTarget(this.master.gain, this.volume, this.context.currentTime, 0.08);
        }
    }

    get masterVolume(): number {
        return this.volume;
    }

    setMix(mix: { engineVolume: number; tireVolume: number; windVolume: number }): void {
        this.engineLevel = Number.isFinite(mix.engineVolume)
            ? clamp01(mix.engineVolume)
            : this.engineLevel;
        this.tireLevel = Number.isFinite(mix.tireVolume) ? clamp01(mix.tireVolume) : this.tireLevel;
        this.windLevel = Number.isFinite(mix.windVolume) ? clamp01(mix.windVolume) : this.windLevel;
    }

    get mix(): { engineVolume: number; tireVolume: number; windVolume: number } {
        return {
            engineVolume: this.engineLevel,
            tireVolume: this.tireLevel,
            windVolume: this.windLevel,
        };
    }

    setSoundSet(soundSet: string): void {
        this.engineAudio.setSoundSet(soundSet);
    }

    setMusicContext(context: MusicContext): void {
        const next: MusicContext = { mapId: context.mapId, theme: context.theme };
        this.musicContext = next;
        const ambience = resolveAmbienceKey(next.mapId, next.theme);
        this.autoSpace = ambience === "tunnel" ? "tunnel" : "exterior";
        this.music.setContext(next);
        this.ambience.setContext(next);
        this.applySpace();
    }

    get currentMusicKey(): string | null {
        return this.music.currentKey;
    }

    get currentAmbienceKey(): string | null {
        return this.ambience.currentKey;
    }

    setSpace(space: SpaceKind | null): void {
        this.manualSpace = space;
        this.applySpace();
    }

    get space(): SpaceKind {
        return this.effectiveSpace();
    }

    setCabin(enabled: boolean): void {
        this.cabin = Boolean(enabled);
        this.applySpace();
    }

    update(state: VehicleRenderState, dt: number): void {
        if (!this.context) return;
        const context = this.context;
        const now = context.currentTime;
        const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
        const speed = Number.isFinite(state.speedMps) ? Math.max(0, state.speedMps) : 0;
        const throttle = clamp01(state.throttle);
        const rpm = Number.isFinite(state.rpm) ? Math.max(0, state.rpm) : 0;
        const surfaceMu = Number.isFinite(state.sessionSurfaceMu) ? state.sessionSurfaceMu : 1;
        const space = this.effectiveSpace();
        const spaceScale = space === "cockpit" ? 0.45 : space === "tunnel" ? 0.8 : 1;
        this.time += step;

        this.engineAudio.update(state, this.engineLevel, step);

        if (this.wind) {
            const gust = 1 + 0.1 * Math.sin(this.time * 1.7) * clamp01(speed / 30);
            const windGain =
                Math.min(0.14, (speed / 42) ** 2 * 0.14) * this.windLevel * spaceScale * gust;
            setTarget(this.wind.gain.gain, windGain, now, 0.2);
            setTarget(
                this.wind.filter.frequency,
                300 + speed * 26 + (space === "tunnel" ? -80 : 0),
                now,
                0.25,
            );
            setTarget(this.wind.filter.Q, 0.7 + clamp01(speed / 50) * 0.5, now, 0.2);
        }
        if (this.road) {
            const roadGain =
                clamp01(speed / 60) * 0.055 * this.tireLevel * (0.5 + spaceScale * 0.5);
            setTarget(this.road.gain.gain, roadGain, now, 0.2);
            setTarget(this.road.filter.frequency, 100 + speed * 5, now, 0.2);
        }
        if (this.tire) {
            const surfaceFactor = surfaceMu < 0.8 ? 1.7 : 1;
            const tireGain =
                Math.min(0.1, (speed / 32) * 0.1) * surfaceFactor * this.tireLevel * spaceScale;
            setTarget(this.tire.gain.gain, tireGain, now, 0.15);
            setTarget(
                this.tire.filter.frequency,
                surfaceMu < 0.6 ? 600 + speed * 28 : 1200 + speed * 50,
                now,
                0.15,
            );
            setTarget(this.tire.filter.Q, 1.1 + clamp01(speed / 45) * 0.6, now, 0.15);
        }

        let slip = 0;
        if (Array.isArray(state.wheels)) {
            for (const wheel of state.wheels) {
                const ratio =
                    wheel && Number.isFinite(wheel.slipRatio) ? Math.abs(wheel.slipRatio) : 0;
                if (ratio > slip) slip = ratio;
            }
        }
        if (state.wheelLocked) slip = Math.max(slip, 0.7);
        const slipDrive = clamp01((slip - 0.12) / 0.6) * clamp01(speed / 8);
        const surfaceSqueal = clamp01((surfaceMu - 0.45) / 0.55);
        if (this.scrub) {
            const scrubGain =
                slipDrive *
                this.tireLevel *
                (0.55 + spaceScale * 0.45) *
                (surfaceMu < 0.6 ? 0.11 : 0.07);
            setTarget(this.scrub.gain.gain, scrubGain, now, 0.08);
            setTarget(
                this.scrub.filter.frequency,
                surfaceMu < 0.6 ? 420 + speed * 12 : 700 + speed * 22,
                now,
                0.1,
            );
            setTarget(this.scrub.filter.Q, 1.8 + surfaceSqueal * 1.8, now, 0.1);
        }
        if (this.squealOsc && this.squealFilter && this.squealGain) {
            const squealGain = slipDrive * surfaceSqueal * this.tireLevel * 0.05 * spaceScale;
            setTarget(this.squealGain.gain, squealGain, now, 0.08);
            setTarget(
                this.squealOsc.frequency,
                700 + speed * 18 + slip * 380 + throttle * 60,
                now,
                0.08,
            );
            setTarget(this.squealFilter.frequency, 900 + speed * 22 + slip * 500, now, 0.08);
        }

        const handbrake = Boolean(state.handbrake);
        if (handbrake !== this.lastHandbrake) {
            this.lastHandbrake = handbrake;
            this.playHandbrake(handbrake);
        }
        const clutchPedal = Number.isFinite(state.clutchPedal) ? clamp01(state.clutchPedal) : 0;
        if (this.lastClutchPedal <= 0.65 && clutchPedal > 0.65) this.playClutch(true);
        else if (this.lastClutchPedal > 0.65 && clutchPedal <= 0.65) this.playClutch(false);
        this.lastClutchPedal = clutchPedal;

        this.absCooldown = Math.max(0, this.absCooldown - step);
        if (
            state.wheelLocked &&
            clamp01(state.brake) > 0.55 &&
            speed > 2 &&
            this.absCooldown <= 0
        ) {
            this.absCooldown = 0.24;
            this.playAbs(0.6);
        }

        if (this.starterGain) {
            const starter = Boolean(state.cranking) && this.engineAudio.usesStarter;
            setTarget(this.starterGain.gain, starter ? 0.055 : 0, now, 0.05);
        }
        if (this.starterOsc) {
            const wobble = 70 + (rpm % 120) * 0.25;
            setTarget(this.starterOsc.frequency, wobble, now, 0.05);
        }

        this.music.update(state, step);
        this.ambience.update(step);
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

    playTyreScrub(intensity = 0.6, surfaceMu = 1): void {
        const level = clamp01(intensity);
        const mu = Number.isFinite(surfaceMu) ? surfaceMu : 1;
        const rough = mu < 0.6;
        this.burst({
            duration: 0.18,
            gain: 0.08 * level,
            filterType: "bandpass",
            frequency: rough ? 500 : 1400,
            frequencyTo: rough ? 700 : 2100,
            q: 2.2,
        });
        if (!rough) {
            this.tone({
                type: "sawtooth",
                from: 1100,
                to: 1500,
                duration: 0.16,
                gain: 0.035 * level,
                filter: { type: "bandpass", frequency: 1300, q: 5 },
            });
        }
    }

    playImpact(strength = 0.6): void {
        const level = clamp01(strength);
        this.tone({ type: "sine", from: 110, to: 40, duration: 0.25, gain: 0.16 * level });
        this.burst({
            duration: 0.22,
            gain: 0.12 * level,
            filterType: "lowpass",
            frequency: 900,
            frequencyTo: 200,
        });
    }

    playHorn(seconds = 0.35): void {
        const duration = Math.max(0.05, Math.min(2, Number.isFinite(seconds) ? seconds : 0.35));
        this.tone({
            type: "sawtooth",
            from: 420,
            duration,
            gain: 0.055,
            filter: { type: "lowpass", frequency: 1800, q: 1.2 },
        });
        this.tone({
            type: "square",
            from: 528,
            duration,
            gain: 0.04,
            filter: { type: "lowpass", frequency: 1700, q: 1.2 },
        });
    }

    playLimiterHit(): void {
        this.tone({
            type: "square",
            from: 170,
            to: 150,
            duration: 0.09,
            gain: 0.05,
            filter: { type: "lowpass", frequency: 900, q: 0.8 },
        });
        this.burst({ duration: 0.05, gain: 0.04, filterType: "bandpass", frequency: 1200, q: 2 });
    }

    playStall(): void {
        this.tone({
            type: "sawtooth",
            from: 58,
            to: 24,
            duration: 0.4,
            gain: 0.1,
            filter: { type: "lowpass", frequency: 500, q: 0.8 },
        });
    }

    playUi(kind: UiSoundKind): void {
        switch (kind) {
            case "hover":
                this.tone({
                    type: "sine",
                    from: 920,
                    to: 980,
                    duration: 0.035,
                    gain: 0.025,
                    destination: this.master,
                });
                break;
            case "click":
                this.tone({
                    type: "triangle",
                    from: 680,
                    to: 480,
                    duration: 0.055,
                    gain: 0.05,
                    destination: this.master,
                });
                break;
            case "confirm":
                this.tone({
                    type: "sine",
                    from: 660,
                    duration: 0.09,
                    gain: 0.05,
                    destination: this.master,
                });
                this.tone({
                    type: "sine",
                    from: 990,
                    duration: 0.11,
                    gain: 0.05,
                    delay: 0.085,
                    destination: this.master,
                });
                break;
            case "back":
                this.tone({
                    type: "triangle",
                    from: 520,
                    to: 340,
                    duration: 0.09,
                    gain: 0.045,
                    destination: this.master,
                });
                break;
            case "error":
                this.tone({
                    type: "square",
                    from: 190,
                    to: 150,
                    duration: 0.16,
                    gain: 0.05,
                    destination: this.master,
                    filter: { type: "lowpass", frequency: 800, q: 0.8 },
                });
                break;
            default:
                break;
        }
    }

    handleSimEvent(event: SimEventLike, options: { gear?: number; quality?: number } = {}): void {
        switch (event.type) {
            case "stall":
                this.playStall();
                break;
            case "engine-start":
                this.playEngineStart();
                break;
            case "engine-stop":
                this.playEngineStop();
                break;
            case "gear-engaged":
                this.playGearShift(options.gear ?? 1, options.quality ?? 1);
                break;
            case "gear-rejected":
            case "reverse-blocked":
                this.playGearReject();
                break;
            case "redline":
                this.playLimiterHit();
                break;
            case "clutch-overheat":
                this.playUi("error");
                break;
            case "wheel-lock":
                this.playAbs(0.8);
                break;
            case "shift-hint":
                this.playUi("hover");
                break;
            case "barrier":
                this.playImpact(0.7);
                break;
            default:
                break;
        }
    }

    suspend(): Promise<void> {
        return safeSuspend(this.context);
    }

    resume(): Promise<void> {
        return safeResume(this.context);
    }

    get running(): boolean {
        return this.context?.state === "running";
    }

    dispose(): void {
        this.cleanupContext();
        this.impulses = {};
        this.noiseBuffer = null;
        this.manualSpace = null;
        this.autoSpace = "exterior";
        this.cabin = false;
        this.lastHandbrake = false;
        this.lastClutchPedal = 0;
        this.absCooldown = 0;
        this.time = 0;
        this.initialized = false;
    }

    private effectiveSpace(): SpaceKind {
        if (this.manualSpace) return this.manualSpace;
        if (this.cabin) return "cockpit";
        return this.autoSpace;
    }

    private applySpace(): void {
        const context = this.context;
        if (!context) return;
        const space = this.effectiveSpace();
        const now = context.currentTime;
        const cutoff = space === "cockpit" ? 2400 : space === "tunnel" ? 12000 : 18000;
        if (this.cabinFilter) setTarget(this.cabinFilter.frequency, cutoff, now, 0.08);
        const send = space === "cockpit" ? 0.04 : space === "tunnel" ? 0.55 : 0.12;
        if (this.reverbSend) setTarget(this.reverbSend.gain, send, now, 0.12);
        if (this.convolver) {
            const impulse = this.impulses[space];
            if (impulse) {
                try {
                    this.convolver.buffer = impulse;
                } catch {
                    // Some implementations reject late buffer swaps; keep the previous space.
                }
            }
        }
    }

    private buildGraph(context: AudioContext): void {
        const master = context.createGain();
        master.gain.value = this.enabled ? this.volume : 0;
        master.connect(context.destination);
        this.master = master;

        const cabinFilter = context.createBiquadFilter();
        cabinFilter.type = "lowpass";
        cabinFilter.frequency.value = 18000;
        cabinFilter.Q.value = 0.7;
        cabinFilter.connect(master);
        this.cabinFilter = cabinFilter;

        const vehicleBus = context.createGain();
        vehicleBus.gain.value = 1;
        vehicleBus.connect(cabinFilter);
        this.vehicleBus = vehicleBus;

        this.noiseBuffer = createNoiseBuffer(context);
        this.engineAudio.attach(context, vehicleBus, this.noiseBuffer);

        this.wind = this.createNoiseLayer(context, vehicleBus, "lowpass", 400, 0.7, 0);
        this.road = this.createNoiseLayer(context, vehicleBus, "lowpass", 140, 0.6, 0);
        this.tire = this.createNoiseLayer(context, vehicleBus, "bandpass", 1500, 1.1, 0);
        this.scrub = this.createNoiseLayer(context, vehicleBus, "bandpass", 900, 2, 0);

        this.squealOsc = context.createOscillator();
        this.squealOsc.type = "sawtooth";
        this.squealOsc.frequency.value = 1200;
        this.squealFilter = context.createBiquadFilter();
        this.squealFilter.type = "bandpass";
        this.squealFilter.frequency.value = 1200;
        this.squealFilter.Q.value = 6;
        this.squealGain = context.createGain();
        this.squealGain.gain.value = 0;
        this.squealOsc.connect(this.squealFilter);
        this.squealFilter.connect(this.squealGain);
        this.squealGain.connect(vehicleBus);
        this.squealOsc.start();

        this.starterOsc = context.createOscillator();
        this.starterOsc.type = "sawtooth";
        this.starterOsc.frequency.value = 88;
        this.starterGain = context.createGain();
        this.starterGain.gain.value = 0;
        this.starterOsc.connect(this.starterGain);
        this.starterGain.connect(vehicleBus);
        this.starterOsc.start();

        this.setupReverb(context, vehicleBus, master);
        this.music.setEnabled(this.enabled);
        this.ambience.setEnabled(this.enabled);
        this.music.attach(context, master, this.noiseBuffer);
        this.ambience.attach(context, master, this.noiseBuffer);
        this.time = 0;
        this.applySpace();
    }

    private setupReverb(context: AudioContext, bus: GainNode, master: GainNode): void {
        if (
            typeof context.createConvolver !== "function" ||
            typeof context.createBuffer !== "function"
        ) {
            return;
        }
        try {
            const send = context.createGain();
            send.gain.value = 0;
            const convolver = context.createConvolver();
            const wet = context.createGain();
            wet.gain.value = 0.5;
            send.connect(convolver);
            convolver.connect(wet);
            wet.connect(master);
            bus.connect(send);
            this.reverbSend = send;
            this.convolver = convolver;
            this.reverbWet = wet;
            this.impulses = {
                exterior: this.createImpulse(context, 1.1, 2.2),
                cockpit: this.createImpulse(context, 0.3, 4.5),
                tunnel: this.createImpulse(context, 2.6, 1.3),
            };
            const exterior = this.impulses.exterior;
            if (exterior) convolver.buffer = exterior;
        } catch {
            this.reverbSend = null;
            this.reverbWet = null;
            this.convolver = null;
            this.impulses = {};
        }
    }

    private createImpulse(context: AudioContext, seconds: number, decay: number): AudioBuffer {
        const sampleRate = context.sampleRate > 0 ? context.sampleRate : 44100;
        const length = Math.max(1, Math.floor(sampleRate * seconds));
        const buffer = context.createBuffer(2, length, sampleRate);
        const channels = Math.min(2, Math.max(1, buffer.numberOfChannels || 1));
        let seed = 2463534242;
        for (let channel = 0; channel < channels; channel += 1) {
            const data = buffer.getChannelData(channel);
            for (let index = 0; index < data.length; index += 1) {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                const t = index / length;
                data[index] = ((seed / 4294967296) * 2 - 1) * Math.pow(1 - t, decay);
            }
        }
        return buffer;
    }

    private cleanupContext(): void {
        this.music.dispose();
        this.ambience.dispose();
        this.engineAudio.dispose();
        stopSource(this.starterOsc);
        stopSource(this.squealOsc);
        for (const layer of [this.wind, this.road, this.tire, this.scrub]) {
            if (!layer) continue;
            stopSource(layer.source);
            disconnectNode(layer.gain);
        }
        disconnectNode(this.reverbSend);
        disconnectNode(this.convolver);
        disconnectNode(this.vehicleBus);
        disconnectNode(this.cabinFilter);
        disconnectNode(this.master);
        safeClose(this.context);
        this.starterOsc = null;
        this.starterGain = null;
        this.squealOsc = null;
        this.squealFilter = null;
        this.squealGain = null;
        this.wind = null;
        this.road = null;
        this.tire = null;
        this.scrub = null;
        this.reverbSend = null;
        this.reverbWet = null;
        this.convolver = null;
        this.vehicleBus = null;
        this.cabinFilter = null;
        this.master = null;
        this.context = null;
        this.noiseBuffer = null;
        this.initialized = false;
    }

    private createNoiseLayer(
        context: AudioContext,
        destination: AudioNode,
        filterType: BiquadFilterType,
        frequency: number,
        q: number,
        gainValue: number,
    ): NoiseLayer | null {
        if (!this.noiseBuffer) return null;
        const source = context.createBufferSource();
        source.buffer = this.noiseBuffer;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        const gain = context.createGain();
        gain.gain.value = gainValue;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(destination);
        source.start();
        return { source, filter, gain };
    }

    private tone(options: ToneOptions): void {
        const context = this.context;
        const destination = options.destination ?? this.vehicleBus ?? this.master;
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

    private burst(options: BurstOptions): void {
        const context = this.context;
        const destination = options.destination ?? this.vehicleBus ?? this.master;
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
