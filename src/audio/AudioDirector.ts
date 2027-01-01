import { EngineAudio, type EngineSampleUrls } from "./EngineAudio";
import { AdaptiveMusic, type MusicContext } from "./AdaptiveMusic";
import { AmbienceEngine, resolveAmbienceKey } from "./AmbienceEngine";
import { AudioGraph, type SpaceKind } from "./AudioGraph";
import { AudioUiSfx } from "./AudioUiSfx";
import type { SimEventLike, UiSoundKind } from "./AudioSfx";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import {
    clamp01,
    getAudioContextConstructor,
    safeResume,
    safeSuspend,
    setTarget,
} from "./AudioUtils";

export type { SpaceKind } from "./AudioGraph";
export type { SimEventLike, UiSoundKind } from "./AudioSfx";

export interface AudioDirectorOptions {
    engineSamples?: EngineSampleUrls;
}

export class AudioDirector {
    private readonly graph = new AudioGraph();
    private readonly sfx = new AudioUiSfx();
    private readonly engineAudio: EngineAudio;
    private readonly music = new AdaptiveMusic();
    private readonly ambience = new AmbienceEngine();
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
        await safeResume(this.graph.context);
    }

    setEnabled(enabled: boolean): void {
        this.enabled = Boolean(enabled);
        const { master, context } = this.graph;
        if (master && context) {
            setTarget(master.gain, this.enabled ? this.volume : 0, context.currentTime, 0.08);
        }
        this.music.setEnabled(this.enabled);
        this.ambience.setEnabled(this.enabled);
    }

    setVolume(volume: number): void {
        if (!Number.isFinite(volume)) return;
        this.volume = clamp01(volume);
        const { master, context } = this.graph;
        if (master && context && this.enabled) {
            setTarget(master.gain, this.volume, context.currentTime, 0.08);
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
        const graph = this.graph;
        const context = graph.context;
        if (!context) return;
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

        if (graph.wind) {
            const gust = 1 + 0.1 * Math.sin(this.time * 1.7) * clamp01(speed / 30);
            const windGain =
                Math.min(0.14, (speed / 42) ** 2 * 0.14) * this.windLevel * spaceScale * gust;
            setTarget(graph.wind.gain.gain, windGain, now, 0.2);
            setTarget(
                graph.wind.filter.frequency,
                300 + speed * 26 + (space === "tunnel" ? -80 : 0),
                now,
                0.25,
            );
            setTarget(graph.wind.filter.Q, 0.7 + clamp01(speed / 50) * 0.5, now, 0.2);
        }
        if (graph.road) {
            const roadGain =
                clamp01(speed / 60) * 0.055 * this.tireLevel * (0.5 + spaceScale * 0.5);
            setTarget(graph.road.gain.gain, roadGain, now, 0.2);
            setTarget(graph.road.filter.frequency, 100 + speed * 5, now, 0.2);
        }
        if (graph.tire) {
            const surfaceFactor = surfaceMu < 0.8 ? 1.7 : 1;
            const tireGain =
                Math.min(0.1, (speed / 32) * 0.1) * surfaceFactor * this.tireLevel * spaceScale;
            setTarget(graph.tire.gain.gain, tireGain, now, 0.15);
            setTarget(
                graph.tire.filter.frequency,
                surfaceMu < 0.6 ? 600 + speed * 28 : 1200 + speed * 50,
                now,
                0.15,
            );
            setTarget(graph.tire.filter.Q, 1.1 + clamp01(speed / 45) * 0.6, now, 0.15);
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
        if (graph.scrub) {
            const scrubGain =
                slipDrive *
                this.tireLevel *
                (0.55 + spaceScale * 0.45) *
                (surfaceMu < 0.6 ? 0.11 : 0.07);
            setTarget(graph.scrub.gain.gain, scrubGain, now, 0.08);
            setTarget(
                graph.scrub.filter.frequency,
                surfaceMu < 0.6 ? 420 + speed * 12 : 700 + speed * 22,
                now,
                0.1,
            );
            setTarget(graph.scrub.filter.Q, 1.8 + surfaceSqueal * 1.8, now, 0.1);
        }
        if (graph.squealOsc && graph.squealFilter && graph.squealGain) {
            const squealGain = slipDrive * surfaceSqueal * this.tireLevel * 0.05 * spaceScale;
            setTarget(graph.squealGain.gain, squealGain, now, 0.08);
            setTarget(
                graph.squealOsc.frequency,
                700 + speed * 18 + slip * 380 + throttle * 60,
                now,
                0.08,
            );
            setTarget(graph.squealFilter.frequency, 900 + speed * 22 + slip * 500, now, 0.08);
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

        if (graph.starterGain) {
            const starter = Boolean(state.cranking) && this.engineAudio.usesStarter;
            setTarget(graph.starterGain.gain, starter ? 0.055 : 0, now, 0.05);
        }
        if (graph.starterOsc) {
            const wobble = 70 + (rpm % 120) * 0.25;
            setTarget(graph.starterOsc.frequency, wobble, now, 0.05);
        }

        this.music.update(state, step);
        this.ambience.update(step);
    }

    playGearClunk(gear: number): void {
        this.sfx.playGearClunk(gear);
    }

    playGearShift(gear: number, quality = 1): void {
        this.sfx.playGearShift(gear, quality);
    }

    playGearReject(): void {
        this.sfx.playGearReject();
    }

    playClutch(pressed: boolean): void {
        this.sfx.playClutch(pressed);
    }

    playStarter(): void {
        this.sfx.playStarter();
    }

    playEngineStart(): void {
        this.sfx.playEngineStart();
    }

    playEngineStop(): void {
        this.sfx.playEngineStop();
    }

    playHandbrake(engaged: boolean): void {
        this.sfx.playHandbrake(engaged);
    }

    playAbs(strength = 0.6): void {
        this.sfx.playAbs(strength);
    }

    playTireScrub(intensity = 0.6, surfaceMu = 1): void {
        this.sfx.playTireScrub(intensity, surfaceMu);
    }

    playImpact(strength = 0.6): void {
        this.sfx.playImpact(strength);
    }

    playHorn(seconds = 0.35): void {
        this.sfx.playHorn(seconds);
    }

    playLimiterHit(): void {
        this.sfx.playLimiterHit();
    }

    playStall(): void {
        this.sfx.playStall();
    }

    playUi(kind: UiSoundKind): void {
        this.sfx.playUi(kind);
    }

    handleSimEvent(event: SimEventLike, options: { gear?: number; quality?: number } = {}): void {
        this.sfx.handleSimEvent(event, options);
    }

    suspend(): Promise<void> {
        return safeSuspend(this.graph.context);
    }

    resume(): Promise<void> {
        return safeResume(this.graph.context);
    }

    get running(): boolean {
        return this.graph.context?.state === "running";
    }

    dispose(): void {
        this.cleanupContext();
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
        this.graph.applySpace(this.effectiveSpace());
    }

    private buildGraph(context: AudioContext): void {
        this.graph.build(context, this.enabled, this.volume);
        const { vehicleBus, master, noiseBuffer } = this.graph;
        if (!vehicleBus || !master || !noiseBuffer) return;
        this.engineAudio.attach(context, vehicleBus, noiseBuffer);
        this.music.setEnabled(this.enabled);
        this.ambience.setEnabled(this.enabled);
        this.music.attach(context, master, noiseBuffer);
        this.ambience.attach(context, master, noiseBuffer);
        this.sfx.attach(context, vehicleBus, master, noiseBuffer);
        this.time = 0;
        this.applySpace();
    }

    private cleanupContext(): void {
        this.music.dispose();
        this.ambience.dispose();
        this.engineAudio.dispose();
        this.sfx.detach();
        this.graph.dispose();
        this.initialized = false;
    }
}
