import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { clamp01, disconnectNode, rampTo, setAt, setTarget, stopSourceAt } from "./AudioUtils";

export interface MusicContext {
    mapId: string;
    theme?: string;
}

type PercussionStyle = "soft" | "brush" | "none";

interface MusicIdentity {
    key: string;
    bpm: number;
    /** Tonic frequency in Hz. */
    root: number;
    scale: number[];
    /** Diatonic scale degrees for the four-chord loop. */
    progression: number[];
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

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

// Common four-chord loops written as scale degrees (0 = tonic).
const MAJOR_POP = [0, 4, 5, 3]; // I V vi IV
const MAJOR_CADENCE = [0, 5, 3, 4]; // I vi IV V
const MINOR_ANTHEM = [0, 5, 2, 6]; // i VI III VII
const MINOR_ROAD = [0, 3, 5, 4]; // i iv VI v
const DORIAN_DRIVE = [0, 3, 4, 3];

const makeIdentity = (key: string, data: Omit<MusicIdentity, "key">): MusicIdentity => ({
    key,
    ...data,
});

const IDENTITIES: Record<string, MusicIdentity> = {
    "city-center": makeIdentity("city-center", {
        bpm: 94,
        root: 110,
        scale: MINOR,
        progression: MINOR_ANTHEM,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.085,
        bassLevel: 0.075,
        arpLevel: 0.05,
        percLevel: 0.1,
        cutoff: 1150,
        perc: "soft",
        density: 0.42,
    }),
    "industrial-district": makeIdentity("industrial-district", {
        bpm: 86,
        root: 98,
        scale: DORIAN,
        progression: DORIAN_DRIVE,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "sine",
        padLevel: 0.08,
        bassLevel: 0.075,
        arpLevel: 0.04,
        percLevel: 0.11,
        cutoff: 900,
        perc: "brush",
        density: 0.35,
    }),
    "coastal-highway": makeIdentity("coastal-highway", {
        bpm: 96,
        root: 130.81,
        scale: MAJOR,
        progression: MAJOR_POP,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.065,
        arpLevel: 0.05,
        percLevel: 0.07,
        cutoff: 1500,
        perc: "none",
        density: 0.45,
    }),
    "alpine-pass": makeIdentity("alpine-pass", {
        bpm: 82,
        root: 116.54,
        scale: MINOR,
        progression: MINOR_ROAD,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "sine",
        padLevel: 0.085,
        bassLevel: 0.065,
        arpLevel: 0.045,
        percLevel: 0.05,
        cutoff: 1200,
        perc: "none",
        density: 0.3,
    }),
    "serpentine-pass": makeIdentity("serpentine-pass", {
        bpm: 100,
        root: 123.47,
        scale: MINOR,
        progression: MINOR_ANTHEM,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.075,
        arpLevel: 0.05,
        percLevel: 0.1,
        cutoff: 1300,
        perc: "soft",
        density: 0.5,
    }),
    summit: makeIdentity("summit", {
        bpm: 76,
        root: 146.83,
        scale: MAJOR,
        progression: MAJOR_CADENCE,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "sine",
        padLevel: 0.09,
        bassLevel: 0.06,
        arpLevel: 0.045,
        percLevel: 0.02,
        cutoff: 1100,
        perc: "none",
        density: 0.28,
    }),
    "forest-run": makeIdentity("forest-run", {
        bpm: 90,
        root: 123.47,
        scale: DORIAN,
        progression: DORIAN_DRIVE,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.085,
        bassLevel: 0.07,
        arpLevel: 0.05,
        percLevel: 0.06,
        cutoff: 1250,
        perc: "brush",
        density: 0.4,
    }),
    "tunnel-run": makeIdentity("tunnel-run", {
        bpm: 92,
        root: 92.5,
        scale: MINOR,
        progression: MINOR_ROAD,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.08,
        arpLevel: 0.04,
        percLevel: 0.11,
        cutoff: 850,
        perc: "soft",
        density: 0.38,
    }),
    "bridge-crossing": makeIdentity("bridge-crossing", {
        bpm: 92,
        root: 174.61,
        scale: MAJOR,
        progression: MAJOR_CADENCE,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.085,
        bassLevel: 0.06,
        arpLevel: 0.05,
        percLevel: 0.06,
        cutoff: 1400,
        perc: "none",
        density: 0.42,
    }),
    "endless-straight": makeIdentity("endless-straight", {
        bpm: 102,
        root: 110,
        scale: MINOR,
        progression: MINOR_ANTHEM,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.075,
        arpLevel: 0.05,
        percLevel: 0.11,
        cutoff: 1300,
        perc: "soft",
        density: 0.5,
    }),
    "endless-curves": makeIdentity("endless-curves", {
        bpm: 98,
        root: 138.59,
        scale: MINOR,
        progression: MINOR_ROAD,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.07,
        arpLevel: 0.05,
        percLevel: 0.09,
        cutoff: 1350,
        perc: "soft",
        density: 0.46,
    }),
    "proving-ground": makeIdentity("proving-ground", {
        bpm: 84,
        root: 130.81,
        scale: MAJOR,
        progression: MAJOR_POP,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "sine",
        padLevel: 0.08,
        bassLevel: 0.065,
        arpLevel: 0.045,
        percLevel: 0.05,
        cutoff: 1300,
        perc: "none",
        density: 0.34,
    }),
    "world-tour": makeIdentity("world-tour", {
        bpm: 92,
        root: 146.83,
        scale: MAJOR,
        progression: MAJOR_POP,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.07,
        arpLevel: 0.05,
        percLevel: 0.08,
        cutoff: 1300,
        perc: "soft",
        density: 0.42,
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

/** Scale degree (may exceed the scale length) mapped to semitones above the tonic. */
function degreeToSemitones(scale: number[], degree: number): number {
    const octave = Math.floor(degree / scale.length);
    const index = ((degree % scale.length) + scale.length) % scale.length;
    return (scale[index] ?? 0) + octave * 12;
}

function triad(scale: number[], degree: number): number[] {
    return [
        degreeToSemitones(scale, degree),
        degreeToSemitones(scale, degree + 2),
        degreeToSemitones(scale, degree + 4),
    ];
}

function semitoneRatio(semitones: number): number {
    return 2 ** (semitones / 12);
}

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
        output.gain.value = this.enabled ? 0.9 : 0;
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
            setTarget(this.output.gain, enabled ? 0.9 : 0, this.context.currentTime, 0.15);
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
            0.16 + speedNorm * 0.46 + throttle * 0.2 + gearNorm * 0.08 + clamp01(rpm / 7000) * 0.08,
        );
        const now = context.currentTime;
        const id = voice.identity;
        setTarget(voice.padGain.gain, id.padLevel * (0.75 + intensity * 0.35), now, 0.3);
        setTarget(voice.bassGain.gain, id.bassLevel * (0.55 + intensity * 0.45), now, 0.25);
        setTarget(voice.arpGain.gain, id.arpLevel * (0.65 + intensity * 0.35), now, 0.2);
        setTarget(voice.percGain.gain, id.percLevel * intensity ** 1.4, now, 0.25);
        setTarget(voice.padFilter.frequency, id.cutoff * (0.7 + intensity * 0.5), now, 0.25);
        setTarget(voice.bassFilter.frequency, 180 + intensity * 140, now, 0.25);
        setTarget(voice.arpFilter.frequency, id.cutoff * (0.9 + intensity * 0.7), now, 0.25);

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
        this.voice = this.createVoice(IDENTITIES[key] ?? FALLBACK_IDENTITY, this.fadeSeconds);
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
        padFilter.Q.value = 0.5;
        const padGain = context.createGain();
        padGain.gain.value = identity.padLevel * 0.75;
        padFilter.connect(padGain);
        padGain.connect(bus);
        const padOscs: OscillatorNode[] = [];
        const opening = triad(identity.scale, identity.progression[0] ?? 0);
        for (const semitones of opening) {
            const osc = context.createOscillator();
            osc.type = identity.padWave;
            osc.frequency.value = identity.root * 2 * semitoneRatio(semitones);
            osc.connect(padFilter);
            osc.start();
            padOscs.push(osc);
        }

        const bassFilter = context.createBiquadFilter();
        bassFilter.type = "lowpass";
        bassFilter.frequency.value = 240;
        bassFilter.Q.value = 0.5;
        const bassGain = context.createGain();
        bassGain.gain.value = identity.bassLevel * 0.55;
        const bassOsc = context.createOscillator();
        bassOsc.type = identity.bassWave;
        bassOsc.frequency.value = identity.root;
        bassOsc.connect(bassFilter);
        bassFilter.connect(bassGain);
        bassGain.connect(bus);
        bassOsc.start();

        const arpGain = context.createGain();
        arpGain.gain.value = identity.arpLevel * 0.65;
        const arpFilter = context.createBiquadFilter();
        arpFilter.type = "lowpass";
        arpFilter.frequency.value = Math.max(1000, identity.cutoff);
        arpFilter.Q.value = 0.5;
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
        const chordIndex = Math.floor(step / 16) % id.progression.length;
        const chordDegree = id.progression[chordIndex] ?? 0;
        const chord = triad(id.scale, chordDegree);
        const chordStart = step % 16 === 0;

        if (chordStart) {
            for (let index = 0; index < voice.padOscs.length; index += 1) {
                const osc = voice.padOscs[index]!;
                const semitones = chord[index] ?? 0;
                setTarget(osc.frequency, id.root * 2 * semitoneRatio(semitones), now, 0.025);
            }
            setTarget(voice.bassOsc.frequency, id.root * semitoneRatio(chord[0] ?? 0), now, 0.025);
        }

        // Arpeggio walks the current chord in a fixed, consonant pattern.
        const arpPattern = [0, 1, 2, 1, 0, 2, 1, 2];
        const arpStep = step % arpPattern.length;
        const arpActive =
            step % 2 === 0 && this.hash(step, id.bpm) < 0.55 + id.density * 0.35 + intensity * 0.15;
        if (arpActive) {
            const note = chord[arpPattern[arpStep] ?? 0] ?? 0;
            const octave = arpStep === 2 || arpStep === 5 ? 12 : 0;
            this.playArpNote(voice, id.root * 2 * semitoneRatio(note + octave), id, now, intensity);
        }

        if (id.perc === "none" || intensity <= 0.24) return;
        const beat = step % 8;
        if (beat === 0 || (beat === 4 && intensity > 0.45)) {
            this.playKick(voice, now, intensity);
        } else if (id.perc === "soft" && (beat === 2 || beat === 6) && intensity > 0.32) {
            this.playHat(voice, now, intensity * 0.5, "hat");
        } else if (id.perc === "brush" && (beat === 2 || beat === 6) && intensity > 0.3) {
            this.playHat(voice, now, intensity * 0.55, "brush");
        }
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
        rampTo(gain.gain, 0.045 * (0.5 + intensity * 0.5), now + 0.03, false);
        rampTo(gain.gain, 0.0001, now + 0.42, true);
        osc.connect(gain);
        gain.connect(voice.arpGain);
        osc.start(now);
        osc.stop(now + 0.46);
    }

    private playKick(voice: Voice, now: number, intensity: number): void {
        const context = this.context;
        if (!context) return;
        const osc = context.createOscillator();
        osc.type = "sine";
        setAt(osc.frequency, 95, now);
        rampTo(osc.frequency, 52, now + 0.1, true);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, 0.3 * (0.35 + intensity * 0.55), now + 0.01, false);
        rampTo(gain.gain, 0.0001, now + 0.16, true);
        osc.connect(gain);
        gain.connect(voice.percGain);
        osc.start(now);
        osc.stop(now + 0.18);
    }

    private playHat(voice: Voice, now: number, intensity: number, kind: "hat" | "brush"): void {
        const context = this.context;
        if (!context || !this.noiseBuffer) return;
        const source = context.createBufferSource();
        source.buffer = this.noiseBuffer;
        const filter = context.createBiquadFilter();
        if (kind === "brush") {
            filter.type = "lowpass";
            filter.frequency.value = 1100;
            filter.Q.value = 0.5;
        } else {
            filter.type = "highpass";
            filter.frequency.value = 6500;
            filter.Q.value = 0.5;
        }
        const gain = context.createGain();
        const duration = kind === "brush" ? 0.09 : 0.035;
        const peak = (kind === "brush" ? 0.12 : 0.07) * (0.35 + intensity * 0.5);
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, peak, now + 0.006, false);
        rampTo(gain.gain, 0.0001, now + duration, true);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(voice.percGain);
        source.start(now);
        source.stop(now + duration + 0.02);
    }
}
