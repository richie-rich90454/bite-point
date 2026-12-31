import type { MusicContext } from "./AdaptiveMusic";
import {
    disconnectNode,
    rampTo,
    setAt,
    setTarget,
    stopSource,
} from "./AudioUtils";

interface LayerPreset {
    frequency: number;
    q: number;
    gain: number;
    swellRate: number;
    swellDepth: number;
}

interface DronePreset {
    frequency: number;
    type: OscillatorType;
    gain: number;
    swellRate: number;
    swellDepth: number;
}

interface ChirpPreset {
    kind: "bird" | "gull";
    minInterval: number;
    maxInterval: number;
    gain: number;
    base: number;
    span: number;
}

interface AmbiencePreset {
    key: string;
    bed: LayerPreset;
    mid: LayerPreset;
    air: LayerPreset;
    drone: DronePreset | null;
    chirp: ChirpPreset | null;
}

interface Layer {
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
}

interface Drone {
    osc: OscillatorNode;
    gain: GainNode;
}

const layer = (
    frequency: number,
    q: number,
    gain: number,
    swellRate: number,
    swellDepth: number,
): LayerPreset => ({ frequency, q, gain, swellRate, swellDepth });

const drone = (
    frequency: number,
    type: OscillatorType,
    gain: number,
    swellRate: number,
    swellDepth: number,
): DronePreset => ({ frequency, type, gain, swellRate, swellDepth });

const chirp = (
    kind: "bird" | "gull",
    minInterval: number,
    maxInterval: number,
    gain: number,
    base: number,
    span: number,
): ChirpPreset => ({ kind, minInterval, maxInterval, gain, base, span });

const AMBIENCE_PRESETS: Record<string, AmbiencePreset> = {
    city: {
        key: "city",
        bed: layer(110, 0.7, 0.075, 0.03, 0.25),
        mid: layer(420, 0.7, 0.055, 0.09, 0.55),
        air: layer(3500, 0.7, 0.012, 0.05, 0.3),
        drone: drone(55, "sine", 0.05, 0.02, 0.2),
        chirp: null,
    },
    industrial: {
        key: "industrial",
        bed: layer(80, 0.8, 0.085, 0.04, 0.3),
        mid: layer(260, 2.2, 0.06, 0.07, 0.35),
        air: layer(4200, 0.7, 0.018, 0.04, 0.2),
        drone: drone(44, "triangle", 0.06, 0.035, 0.25),
        chirp: null,
    },
    coast: {
        key: "coast",
        bed: layer(200, 0.6, 0.06, 0.12, 0.5),
        mid: layer(600, 0.8, 0.06, 0.12, 0.85),
        air: layer(3000, 0.7, 0.04, 0.12, 0.8),
        drone: drone(65, "sine", 0.015, 0.08, 0.3),
        chirp: chirp("gull", 6, 14, 0.018, 1500, 450),
    },
    mountain: {
        key: "mountain",
        bed: layer(140, 0.7, 0.08, 0.06, 0.35),
        mid: layer(700, 1.4, 0.04, 0.05, 0.4),
        air: layer(2500, 0.7, 0.045, 0.11, 0.65),
        drone: drone(58, "sine", 0.015, 0.04, 0.3),
        chirp: chirp("bird", 7, 15, 0.006, 2600, 600),
    },
    summit: {
        key: "summit",
        bed: layer(180, 0.7, 0.09, 0.08, 0.4),
        mid: layer(900, 1.2, 0.05, 0.07, 0.45),
        air: layer(2200, 0.7, 0.065, 0.16, 0.75),
        drone: drone(72, "sine", 0.012, 0.05, 0.3),
        chirp: null,
    },
    forest: {
        key: "forest",
        bed: layer(120, 0.7, 0.04, 0.04, 0.25),
        mid: layer(1000, 0.9, 0.03, 0.04, 0.35),
        air: layer(5000, 0.7, 0.02, 0.05, 0.3),
        drone: null,
        chirp: chirp("bird", 1.8, 5.2, 0.02, 2400, 700),
    },
    tunnel: {
        key: "tunnel",
        bed: layer(70, 0.8, 0.09, 0.03, 0.2),
        mid: layer(300, 2.8, 0.06, 0.03, 0.25),
        air: layer(1800, 0.7, 0.015, 0.04, 0.2),
        drone: drone(46, "sine", 0.035, 0.02, 0.2),
        chirp: null,
    },
    bridge: {
        key: "bridge",
        bed: layer(160, 0.7, 0.075, 0.14, 0.5),
        mid: layer(520, 1.1, 0.05, 0.14, 0.5),
        air: layer(2600, 0.7, 0.05, 0.15, 0.6),
        drone: drone(62, "sine", 0.02, 0.06, 0.3),
        chirp: chirp("gull", 9, 18, 0.01, 1400, 380),
    },
    plain: {
        key: "plain",
        bed: layer(150, 0.7, 0.055, 0.05, 0.3),
        mid: layer(500, 0.6, 0.02, 0.04, 0.3),
        air: layer(3800, 0.7, 0.015, 0.05, 0.25),
        drone: drone(60, "sine", 0.008, 0.03, 0.2),
        chirp: chirp("bird", 4, 11, 0.01, 2500, 600),
    },
    hills: {
        key: "hills",
        bed: layer(160, 0.7, 0.06, 0.06, 0.3),
        mid: layer(600, 0.8, 0.025, 0.05, 0.35),
        air: layer(3500, 0.7, 0.022, 0.08, 0.35),
        drone: drone(55, "sine", 0.008, 0.04, 0.25),
        chirp: chirp("bird", 5, 12, 0.009, 2300, 650),
    },
    lot: {
        key: "lot",
        bed: layer(100, 0.7, 0.04, 0.04, 0.2),
        mid: layer(350, 0.8, 0.018, 0.03, 0.25),
        air: layer(4500, 0.7, 0.008, 0.04, 0.2),
        drone: drone(50, "sine", 0.015, 0.03, 0.2),
        chirp: chirp("bird", 9, 16, 0.008, 2600, 500),
    },
};

const FALLBACK_PRESET = AMBIENCE_PRESETS.plain!;

const MAP_AMBIENCE: Record<string, string> = {
    "city-center": "city",
    "industrial-district": "industrial",
    "coastal-highway": "coast",
    "alpine-pass": "mountain",
    "serpentine-pass": "mountain",
    "summit": "summit",
    "forest-run": "forest",
    "tunnel-run": "tunnel",
    "bridge-crossing": "bridge",
    "endless-straight": "plain",
    "endless-curves": "hills",
    "proving-ground": "lot",
    "world-tour": "plain",
};

const THEME_AMBIENCE: Record<string, string> = {
    city: "city",
    industrial: "industrial",
    coast: "coast",
    bridge: "bridge",
    tunnel: "tunnel",
    forest: "forest",
    climb: "mountain",
    descent: "mountain",
    summit: "summit",
    esses: "hills",
    sweep: "hills",
    straight: "plain",
    tutorial: "lot",
};

export function resolveAmbienceKey(mapId: string, theme?: string): string {
    const id = mapId.trim().toLowerCase();
    const themeKey = theme ? THEME_AMBIENCE[theme.trim().toLowerCase()] : undefined;
    if (id === "world-tour" && themeKey) return themeKey;
    const mapKey = MAP_AMBIENCE[id];
    if (mapKey) return mapKey;
    if (themeKey) return themeKey;
    return "plain";
}

export class AmbienceEngine {
    private context: AudioContext | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private output: GainNode | null = null;
    private layers: { bed: Layer; mid: Layer; air: Layer } | null = null;
    private drone: Drone | null = null;
    private preset: AmbiencePreset | null = null;
    private key: string | null = null;
    private enabled = true;
    private time = 0;
    private chirpTimer = 0;
    private seed = 1;

    get currentKey(): string | null {
        return this.key;
    }

    attach(context: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer): void {
        this.dispose();
        this.context = context;
        this.noiseBuffer = noiseBuffer;
        const output = context.createGain();
        output.gain.value = this.enabled ? 1 : 0;
        output.connect(destination);
        this.output = output;
        this.layers = {
            bed: this.createLayer(context, "lowpass", 120, 0.7),
            mid: this.createLayer(context, "bandpass", 500, 0.9),
            air: this.createLayer(context, "highpass", 3000, 0.7),
        };
        const osc = context.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 55;
        const gain = context.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(output);
        osc.start();
        this.drone = { osc, gain };
        this.time = 0;
        if (this.key) this.applyPreset(this.key, 0.1);
    }

    setContext(context: MusicContext): void {
        const key = resolveAmbienceKey(context.mapId, context.theme);
        if (key === this.key && this.preset) return;
        this.key = key;
        if (this.context && this.output) this.applyPreset(key, 1.1);
    }

    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        if (this.output && this.context) {
            setTarget(this.output.gain, enabled ? 1 : 0, this.context.currentTime, 0.15);
        }
    }

    update(dt: number): void {
        const context = this.context;
        const preset = this.preset;
        const layers = this.layers;
        if (!context || !preset || !layers || !this.enabled) return;
        if (context.state !== "running") return;
        const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
        this.time += step;
        const now = context.currentTime;
        this.applySwell(layers.bed, preset.bed, 0, now);
        this.applySwell(layers.mid, preset.mid, 1.7, now);
        this.applySwell(layers.air, preset.air, 3.1, now);
        if (this.drone) {
            if (preset.drone) {
                const mod =
                    1 +
                    preset.drone.swellDepth *
                        Math.sin(this.time * Math.PI * 2 * preset.drone.swellRate + 0.6);
                setTarget(this.drone.gain.gain, Math.max(0, preset.drone.gain * mod), now, 0.5);
            } else {
                setTarget(this.drone.gain.gain, 0, now, 0.5);
            }
        }
        if (preset.chirp) {
            this.chirpTimer -= step;
            if (this.chirpTimer <= 0) {
                const c = preset.chirp;
                this.chirpTimer = c.minInterval + this.random() * (c.maxInterval - c.minInterval);
                this.playChirp(c, now);
            }
        }
    }

    dispose(): void {
        if (this.layers) {
            stopSource(this.layers.bed.source);
            stopSource(this.layers.mid.source);
            stopSource(this.layers.air.source);
        }
        stopSource(this.drone?.osc);
        disconnectNode(this.output);
        this.context = null;
        this.noiseBuffer = null;
        this.output = null;
        this.layers = null;
        this.drone = null;
        this.preset = null;
    }

    private applyPreset(key: string, fade: number): void {
        const preset = AMBIENCE_PRESETS[key] ?? FALLBACK_PRESET;
        this.preset = preset;
        this.resetSeed(key);
        this.time = 0;
        this.chirpTimer = preset.chirp ? preset.chirp.minInterval : 0;
        const now = this.context?.currentTime ?? 0;
        const fadeTime = Math.max(0.05, fade);
        if (this.layers) {
            this.setLayer(this.layers.bed, preset.bed, now, fadeTime);
            this.setLayer(this.layers.mid, preset.mid, now, fadeTime);
            this.setLayer(this.layers.air, preset.air, now, fadeTime);
        }
        if (this.drone) {
            if (preset.drone) {
                this.drone.osc.type = preset.drone.type;
                setTarget(this.drone.osc.frequency, preset.drone.frequency, now, fadeTime);
                setTarget(this.drone.gain.gain, preset.drone.gain, now, fadeTime);
            } else {
                setTarget(this.drone.gain.gain, 0, now, fadeTime);
            }
        }
    }

    private setLayer(layer: Layer, spec: LayerPreset, now: number, fade: number): void {
        setTarget(layer.filter.frequency, spec.frequency, now, fade);
        setTarget(layer.filter.Q, spec.q, now, fade);
        setTarget(layer.gain.gain, spec.gain, now, fade);
    }

    private applySwell(layer: Layer, spec: LayerPreset, phaseOffset: number, now: number): void {
        const mod =
            1 + spec.swellDepth * Math.sin(this.time * Math.PI * 2 * spec.swellRate + phaseOffset);
        setTarget(layer.gain.gain, Math.max(0, spec.gain * mod), now, 0.5);
    }

    private createLayer(
        context: AudioContext,
        type: BiquadFilterType,
        frequency: number,
        q: number,
    ): Layer {
        const source = context.createBufferSource();
        source.buffer = this.noiseBuffer;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.output!);
        source.start();
        return { source, filter, gain };
    }

    private playChirp(preset: ChirpPreset, now: number): void {
        if (preset.kind === "gull") {
            const start = now + this.random() * 0.05;
            const from = preset.base + (this.random() - 0.5) * preset.span;
            const to = Math.max(120, from - preset.span * (0.5 + this.random() * 0.4));
            this.chirpTone("sine", from, to, start, 0.32 + this.random() * 0.12, preset.gain);
            return;
        }
        const notes = 2 + Math.floor(this.random() * 3);
        for (let index = 0; index < notes; index += 1) {
            const delay = index * (0.07 + this.random() * 0.05);
            const from = preset.base + (this.random() - 0.5) * preset.span;
            const to = from + preset.span * (0.35 + this.random() * 0.5);
            this.chirpTone(
                "sine",
                from,
                to,
                now + delay,
                0.05 + this.random() * 0.05,
                preset.gain,
            );
        }
    }

    private chirpTone(
        type: OscillatorType,
        from: number,
        to: number,
        start: number,
        duration: number,
        gainValue: number,
    ): void {
        const context = this.context;
        if (!context || !this.output) return;
        const osc = context.createOscillator();
        osc.type = type;
        setAt(osc.frequency, Math.max(40, from), start);
        rampTo(osc.frequency, Math.max(40, to), start + duration, true);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, start);
        rampTo(gain.gain, Math.max(0.0002, gainValue), start + duration * 0.25, false);
        rampTo(gain.gain, 0.0001, start + duration, true);
        osc.connect(gain);
        gain.connect(this.output);
        osc.start(start);
        osc.stop(start + duration + 0.02);
    }

    private random(): number {
        this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
        return this.seed / 4294967296;
    }

    private resetSeed(key: string): void {
        let hash = 2166136261;
        for (let index = 0; index < key.length; index += 1) {
            hash ^= key.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        this.seed = hash >>> 0 || 1;
    }
}
