import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import {
    clamp01,
    disconnectNode,
    rampTo,
    setAt,
    setTarget,
    stopSourceAt,
} from "./AudioUtils";

export interface MusicContext {
    mapId: string;
    theme?: string;
}

type PercussionStyle = "kick" | "metal" | "brush" | "none";

interface MusicIdentity {
    key: string;
    bpm: number;
    root: number;
    scale: number[];
    padWave: OscillatorType;
    bassWave: OscillatorType;
    arpWave: OscillatorType;
    padLevel: number;
    bassLevel: number;
    arpLevel: number;
    percLevel: number;
    cutoff: number;
    perc: PercussionStyle;
    density: number;
}

interface Voice {
    identity: MusicIdentity;
    bus: GainNode;
    padOscs: OscillatorNode[];
    padFilter: BiquadFilterNode;
    padGain: GainNode;
    bassOsc: OscillatorNode;
    bassFilter: BiquadFilterNode;
    bassGain: GainNode;
    arpGain: GainNode;
    arpFilter: BiquadFilterNode;
    percGain: GainNode;
}

const makeIdentity = (key: string, data: Omit<MusicIdentity, "key">): MusicIdentity => ({
    key,
    ...data,
});

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];

const IDENTITIES: Record<string, MusicIdentity> = {
    "city-center": makeIdentity("city-center", {
        bpm: 112,
        root: 110,
        scale: MINOR,
        padWave: "sawtooth",
        bassWave: "square",
        arpWave: "sawtooth",
        padLevel: 0.16,
        bassLevel: 0.14,
        arpLevel: 0.09,
        percLevel: 0.16,
        cutoff: 1500,
        perc: "kick",
        density: 0.7,
    }),
    "industrial-district": makeIdentity("industrial-district", {
        bpm: 96,
        root: 98,
        scale: PHRYGIAN,
        padWave: "square",
        bassWave: "sawtooth",
        arpWave: "square",
        padLevel: 0.14,
        bassLevel: 0.16,
        arpLevel: 0.08,
        percLevel: 0.15,
        cutoff: 900,
        perc: "metal",
        density: 0.55,
    }),
    "coastal-highway": makeIdentity("coastal-highway", {
        bpm: 100,
        root: 130.81,
        scale: MAJOR,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.17,
        bassLevel: 0.13,
        arpLevel: 0.1,
        percLevel: 0.1,
        cutoff: 2200,
        perc: "brush",
        density: 0.5,
    }),
    "alpine-pass": makeIdentity("alpine-pass", {
        bpm: 88,
        root: 116.54,
        scale: MINOR,
        padWave: "sine",
        bassWave: "triangle",
        arpWave: "sine",
        padLevel: 0.18,
        bassLevel: 0.12,
        arpLevel: 0.09,
        percLevel: 0.08,
        cutoff: 1600,
        perc: "brush",
        density: 0.4,
    }),
    "serpentine-pass": makeIdentity("serpentine-pass", {
        bpm: 124,
        root: 164.81,
        scale: MINOR,
        padWave: "sawtooth",
        bassWave: "sawtooth",
        arpWave: "sawtooth",
        padLevel: 0.14,
        bassLevel: 0.15,
        arpLevel: 0.11,
        percLevel: 0.16,
        cutoff: 1900,
        perc: "kick",
        density: 0.8,
    }),
    summit: makeIdentity("summit", {
        bpm: 76,
        root: 146.83,
        scale: LYDIAN,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.2,
        bassLevel: 0.1,
        arpLevel: 0.1,
        percLevel: 0.02,
        cutoff: 1400,
        perc: "none",
        density: 0.25,
    }),
    "forest-run": makeIdentity("forest-run", {
        bpm: 104,
        root: 123.47,
        scale: DORIAN,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.16,
        bassLevel: 0.13,
        arpLevel: 0.11,
        percLevel: 0.1,
        cutoff: 2000,
        perc: "brush",
        density: 0.6,
    }),
    "tunnel-run": makeIdentity("tunnel-run", {
        bpm: 118,
        root: 92.5,
        scale: PHRYGIAN,
        padWave: "sawtooth",
        bassWave: "sawtooth",
        arpWave: "square",
        padLevel: 0.15,
        bassLevel: 0.16,
        arpLevel: 0.08,
        percLevel: 0.17,
        cutoff: 800,
        perc: "kick",
        density: 0.75,
    }),
    "bridge-crossing": makeIdentity("bridge-crossing", {
        bpm: 110,
        root: 174.61,
        scale: MAJOR,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.17,
        bassLevel: 0.12,
        arpLevel: 0.1,
        percLevel: 0.1,
        cutoff: 2400,
        perc: "kick",
        density: 0.55,
    }),
    "endless-straight": makeIdentity("endless-straight", {
        bpm: 128,
        root: 110,
        scale: MINOR,
        padWave: "sawtooth",
        bassWave: "square",
        arpWave: "sawtooth",
        padLevel: 0.14,
        bassLevel: 0.16,
        arpLevel: 0.11,
        percLevel: 0.17,
        cutoff: 1800,
        perc: "kick",
        density: 0.9,
    }),
    "endless-curves": makeIdentity("endless-curves", {
        bpm: 120,
        root: 138.59,
        scale: MINOR,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "sawtooth",
        padLevel: 0.15,
        bassLevel: 0.14,
        arpLevel: 0.11,
        percLevel: 0.14,
        cutoff: 2100,
        perc: "kick",
        density: 0.75,
    }),
    "proving-ground": makeIdentity("proving-ground", {
        bpm: 90,
        root: 196,
        scale: MIXOLYDIAN,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.16,
        bassLevel: 0.12,
        arpLevel: 0.1,
        percLevel: 0.09,
        cutoff: 2000,
        perc: "brush",
        density: 0.45,
    }),
    "world-tour": makeIdentity("world-tour", {
        bpm: 108,
        root: 146.83,
        scale: MAJOR,
        padWave: "sawtooth",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.16,
        bassLevel: 0.13,
        arpLevel: 0.1,
        percLevel: 0.13,
        cutoff: 1900,
        perc: "kick",
        density: 0.65,
    }),
};

const THEME_TO_MUSIC: Record<string, string> = {
    city: "city-center",
    industrial: "industrial-district",
    coast: "coastal-highway",
    bridge: "bridge-crossing",
    tunnel: "tunnel-run",
    forest: "forest-run",
    climb: "alpine-pass",
    descent: "alpine-pass",
    summit: "summit",
    esses: "serpentine-pass",
    sweep: "endless-curves",
    straight: "endless-straight",
    tutorial: "proving-ground",
};

export function resolveMusicKey(mapId: string, theme?: string): string {
    const id = mapId.trim().toLowerCase();
    const themeKey = theme ? THEME_TO_MUSIC[theme.trim().toLowerCase()] : undefined;
    if (id === "world-tour" && themeKey) return themeKey;
    if (IDENTITIES[id]) return id;
    if (themeKey) return themeKey;
    return "city-center";
}

const FALLBACK_IDENTITY = IDENTITIES["city-center"]!;

export class AdaptiveMusic {
    private context: AudioContext | null = null;
    private destination: AudioNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private output: GainNode | null = null;
    private voice: Voice | null = null;
    private key: string | null = null;
    private enabled = true;
    private stepClock = 0;
    private stepIndex = 0;
    private readonly fadeSeconds = 0.8;

    get currentKey(): string | null {
        return this.key;
    }

    attach(context: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer): void {
        this.disposeVoice();
        disconnectNode(this.output);
        this.context = context;
        this.destination = destination;
        this.noiseBuffer = noiseBuffer;
        const output = context.createGain();
        output.gain.value = this.enabled ? 1 : 0;
        output.connect(destination);
        this.output = output;
        this.stepClock = 0;
        this.stepIndex = 0;
        if (this.key) {
            this.voice = this.createVoice(IDENTITIES[this.key] ?? FALLBACK_IDENTITY, 0.6);
        }
    }

    setContext(context: MusicContext): void {
        const key = resolveMusicKey(context.mapId, context.theme);
        if (key === this.key) return;
        this.key = key;
        if (!this.context || !this.output) return;
        this.switchVoice(key);
    }

    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        if (this.output && this.context) {
            setTarget(this.output.gain, enabled ? 1 : 0, this.context.currentTime, 0.15);
        }
    }

    update(state: VehicleRenderState, dt: number): void {
        const context = this.context;
        const voice = this.voice;
        if (!context || !voice || !this.enabled) return;
        if (context.state !== "running") return;
        const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
        const speed = Number.isFinite(state.speedMps) ? Math.max(0, state.speedMps) : 0;
        const rpm = Number.isFinite(state.rpm) ? Math.max(0, state.rpm) : 0;
        const throttle = clamp01(state.throttle);
        const gear = Number.isFinite(state.gear) ? Math.min(6, Math.abs(state.gear)) : 1;
        const speedNorm = clamp01(speed / 55);
        const gearNorm = clamp01(gear / 6);
        const intensity = clamp01(
            0.18 +
                speedNorm * 0.5 +
                throttle * 0.22 +
                gearNorm * 0.1 +
                clamp01(rpm / 7000) * 0.08,
        );
        const now = context.currentTime;
        const id = voice.identity;
        setTarget(voice.padGain.gain, id.padLevel * (0.55 + intensity * 0.45), now, 0.25);
        setTarget(voice.bassGain.gain, id.bassLevel * (0.35 + intensity * 0.75), now, 0.2);
        setTarget(voice.arpGain.gain, id.arpLevel * intensity ** 1.3 * 0.9, now, 0.2);
        setTarget(voice.percGain.gain, id.percLevel * intensity ** 1.5, now, 0.2);
        setTarget(voice.padFilter.frequency, id.cutoff * (0.55 + intensity * 0.9), now, 0.2);
        setTarget(voice.bassFilter.frequency, 180 + intensity * 520, now, 0.2);
        setTarget(voice.arpFilter.frequency, id.cutoff * (0.8 + intensity * 1.1), now, 0.2);

        const stepDuration = 60 / id.bpm / 2;
        this.stepClock += step / stepDuration;
        let guard = 0;
        while (this.stepClock >= 1 && guard < 8) {
            this.stepClock -= 1;
            this.stepIndex += 1;
            guard += 1;
            this.triggerStep(voice, intensity, now);
        }
        if (guard === 8) this.stepClock = 0;
    }

    dispose(): void {
        this.disposeVoice();
        disconnectNode(this.output);
        this.context = null;
        this.destination = null;
        this.noiseBuffer = null;
        this.output = null;
    }

    private switchVoice(key: string): void {
        const now = this.context?.currentTime ?? 0;
        const old = this.voice;
        this.voice = null;
        if (old) {
            setTarget(old.bus.gain, 0, now, this.fadeSeconds / 3);
            this.stopVoice(old, now + this.fadeSeconds);
            const last = old.padOscs[old.padOscs.length - 1];
            if (last) {
                try {
                    last.onended = () => disconnectNode(old.bus);
                } catch {
                    // onended is optional on some implementations.
                }
            }
        }
        this.stepClock = 0;
        this.stepIndex = 0;
        this.voice = this.createVoice(
            IDENTITIES[key] ?? FALLBACK_IDENTITY,
            this.fadeSeconds,
        );
    }

    private createVoice(identity: MusicIdentity, fadeIn: number): Voice | null {
        const context = this.context;
        if (!context || !this.output) return null;
        const now = context.currentTime;
        const bus = context.createGain();
        setAt(bus.gain, fadeIn > 0 ? 0.0001 : 1, now);
        if (fadeIn > 0) rampTo(bus.gain, 1, now + fadeIn, false);
        bus.connect(this.output);

        const padFilter = context.createBiquadFilter();
        padFilter.type = "lowpass";
        padFilter.frequency.value = identity.cutoff;
        padFilter.Q.value = 0.7;
        const padGain = context.createGain();
        padGain.gain.value = identity.padLevel * 0.6;
        padFilter.connect(padGain);
        padGain.connect(bus);
        const padOscs: OscillatorNode[] = [];
        const chord = [1, 1.5, 2];
        for (let index = 0; index < chord.length; index += 1) {
            const osc = context.createOscillator();
            osc.type = identity.padWave;
            osc.frequency.value = identity.root * (chord[index] ?? 1);
            if (osc.detune) osc.detune.value = (index - 1) * 5;
            osc.connect(padFilter);
            osc.start();
            padOscs.push(osc);
        }

        const bassFilter = context.createBiquadFilter();
        bassFilter.type = "lowpass";
        bassFilter.frequency.value = 320;
        bassFilter.Q.value = 0.9;
        const bassGain = context.createGain();
        bassGain.gain.value = identity.bassLevel * 0.5;
        const bassOsc = context.createOscillator();
        bassOsc.type = identity.bassWave;
        bassOsc.frequency.value = identity.root / 2;
        bassOsc.connect(bassFilter);
        bassFilter.connect(bassGain);
        bassGain.connect(bus);
        bassOsc.start();

        const arpGain = context.createGain();
        arpGain.gain.value = 0;
        const arpFilter = context.createBiquadFilter();
        arpFilter.type = "lowpass";
        arpFilter.frequency.value = Math.max(1200, identity.cutoff);
        arpFilter.Q.value = 0.8;
        arpGain.connect(arpFilter);
        arpFilter.connect(bus);

        const percGain = context.createGain();
        percGain.gain.value = 0;
        percGain.connect(bus);

        return {
            identity,
            bus,
            padOscs,
            padFilter,
            padGain,
            bassOsc,
            bassFilter,
            bassGain,
            arpGain,
            arpFilter,
            percGain,
        };
    }

    private disposeVoice(): void {
        const voice = this.voice;
        this.voice = null;
        if (!voice) return;
        this.stopVoice(voice);
        disconnectNode(voice.bus);
    }

    private stopVoice(voice: Voice, when?: number): void {
        const stop = (osc: OscillatorNode): void => {
            if (when !== undefined) stopSourceAt(osc, when);
            else {
                try {
                    osc.stop();
                } catch {
                    // Already stopped.
                }
            }
        };
        for (const osc of voice.padOscs) stop(osc);
        stop(voice.bassOsc);
    }

    private triggerStep(voice: Voice, intensity: number, now: number): void {
        const id = voice.identity;
        const step = this.stepIndex;
        const bassDegree = this.degreeFor(id, step);
        setTarget(voice.bassOsc.frequency, (id.root / 2) * 2 ** (bassDegree / 12), now, 0.05);

        if (step % 16 === 0) {
            const chordDegree = this.degreeFor(id, Math.floor(step / 16) + 3);
            const chord = [0, 7, 12];
            for (let index = 0; index < voice.padOscs.length; index += 1) {
                const osc = voice.padOscs[index]!;
                const interval = chord[index] ?? 0;
                setTarget(
                    osc.frequency,
                    id.root * 2 ** ((chordDegree + interval) / 12),
                    now,
                    0.6,
                );
            }
        }

        const arpHit =
            intensity > 0.16 && this.hash(step, id.bpm) < id.density * (0.35 + intensity * 0.65);
        if (arpHit) {
            const degree = this.degreeFor(id, step * 3 + 1);
            this.playArpNote(voice, id.root * 2 * 2 ** (degree / 12), id, now, intensity);
        }

        if (id.perc !== "none" && intensity > 0.22) {
            if (step % 4 === 0) this.playKick(voice, now, intensity);
            else if (step % 2 === 1 && intensity > 0.35) {
                this.playHat(voice, now, intensity, id.perc === "metal" ? "metal" : "hat");
            }
            if (id.perc === "metal" && step % 8 === 4) {
                this.playHat(voice, now, intensity, "metal");
            } else if (id.perc === "brush" && step % 8 === 2) {
                this.playHat(voice, now, intensity * 0.7, "brush");
            }
        }
    }

    private degreeFor(identity: MusicIdentity, seed: number): number {
        const scale = identity.scale;
        const index = Math.floor(this.hash(seed, identity.bpm) * scale.length) % scale.length;
        const base = scale[index] ?? 0;
        return this.hash(seed + 19, identity.cutoff) < 0.16 ? base + 12 : base;
    }

    private hash(a: number, b: number): number {
        let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0;
        x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
        return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
    }

    private playArpNote(
        voice: Voice,
        frequency: number,
        identity: MusicIdentity,
        now: number,
        intensity: number,
    ): void {
        const context = this.context;
        if (!context) return;
        const osc = context.createOscillator();
        osc.type = identity.arpWave;
        setAt(osc.frequency, frequency, now);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, 0.12 * (0.45 + intensity * 0.55), now + 0.015, false);
        rampTo(gain.gain, 0.0001, now + 0.22, true);
        osc.connect(gain);
        gain.connect(voice.arpGain);
        osc.start(now);
        osc.stop(now + 0.24);
    }

    private playKick(voice: Voice, now: number, intensity: number): void {
        const context = this.context;
        if (!context) return;
        const osc = context.createOscillator();
        osc.type = "sine";
        setAt(osc.frequency, 130, now);
        rampTo(osc.frequency, 44, now + 0.12, true);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, 0.55 * (0.4 + intensity * 0.6), now + 0.006, false);
        rampTo(gain.gain, 0.0001, now + 0.17, true);
        osc.connect(gain);
        gain.connect(voice.percGain);
        osc.start(now);
        osc.stop(now + 0.19);
    }

    private playHat(
        voice: Voice,
        now: number,
        intensity: number,
        kind: "hat" | "metal" | "brush",
    ): void {
        const context = this.context;
        if (!context || !this.noiseBuffer) return;
        const source = context.createBufferSource();
        source.buffer = this.noiseBuffer;
        const filter = context.createBiquadFilter();
        if (kind === "metal") {
            filter.type = "bandpass";
            filter.frequency.value = 2400;
            filter.Q.value = 7;
        } else if (kind === "brush") {
            filter.type = "lowpass";
            filter.frequency.value = 1400;
            filter.Q.value = 0.7;
        } else {
            filter.type = "highpass";
            filter.frequency.value = 6000;
            filter.Q.value = 0.7;
        }
        const gain = context.createGain();
        const duration = kind === "brush" ? 0.1 : kind === "metal" ? 0.12 : 0.045;
        const peak = (kind === "brush" ? 0.18 : 0.22) * (0.35 + intensity * 0.65);
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, peak, now + 0.004, false);
        rampTo(gain.gain, 0.0001, now + duration, true);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(voice.percGain);
        source.start(now);
        source.stop(now + duration + 0.02);
    }
}
