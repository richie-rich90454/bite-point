import { clamp01, disconnectNode, setTarget, stopSource } from "./AudioUtils";

export interface EngineSampleUrls {
    idle?: string;
    load?: string;
    high?: string;
}

export interface EngineAudioOptions {
    samples?: EngineSampleUrls;
    sampleGain?: number;
}

export interface SampleLayer {
    source: AudioBufferSourceNode;
    gain: GainNode;
}

export class EngineSampleLayers {
    private readonly options: EngineSampleUrls;
    private readonly gain: number;
    private layers: Partial<Record<keyof EngineSampleUrls, SampleLayer>> = {};

    constructor(options: EngineAudioOptions = {}) {
        this.options = { ...options.samples };
        const requested = options.sampleGain;
        this.gain =
            typeof requested === "number" && Number.isFinite(requested) ? clamp01(requested) : 0.55;
    }

    async load(
        context: AudioContext,
        output: GainNode | null,
        isCurrent: () => boolean,
    ): Promise<void> {
        const entries = (
            Object.entries(this.options) as [keyof EngineSampleUrls, string | undefined][]
        ).filter(
            (entry): entry is [keyof EngineSampleUrls, string] =>
                typeof entry[1] === "string" && entry[1].length > 0,
        );
        if (entries.length === 0) return;
        if (typeof fetch !== "function" || typeof context.decodeAudioData !== "function") return;
        await Promise.all(
            entries.map(async ([key, url]) => {
                try {
                    const response = await fetch(url);
                    if (!response.ok) return;
                    const data = await response.arrayBuffer();
                    const buffer = await context.decodeAudioData(data);
                    if (!buffer || !isCurrent()) return;
                    this.createLayer(context, output, key, buffer);
                } catch {
                    // Missing or undecodable samples: keep the synthesized engine.
                }
            }),
        );
    }

    update(now: number, running: boolean, level: number, throttle: number, rpm: number): void {
        const sampleLevel = running ? level * this.gain : 0;
        const rpmNorm = clamp01(rpm / 7000);
        const idle = this.layers.idle;
        const load = this.layers.load;
        const high = this.layers.high;
        if (idle) {
            setTarget(idle.gain.gain, clamp01(1 - rpm / 2800) * sampleLevel, now, 0.12);
            setTarget(idle.source.playbackRate, 0.75 + rpmNorm * 0.5, now, 0.1);
        }
        if (load) {
            setTarget(load.gain.gain, clamp01(throttle * (0.3 + rpmNorm)) * sampleLevel, now, 0.1);
            setTarget(load.source.playbackRate, 0.8 + rpmNorm * 0.6, now, 0.1);
        }
        if (high) {
            setTarget(
                high.gain.gain,
                clamp01((rpm - 3200) / 3200 + throttle * 0.2) * sampleLevel,
                now,
                0.1,
            );
            setTarget(high.source.playbackRate, 0.85 + rpmNorm * 0.65, now, 0.1);
        }
    }

    clear(): void {
        for (const layer of Object.values(this.layers)) {
            if (!layer) continue;
            stopSource(layer.source);
            disconnectNode(layer.gain);
        }
        this.layers = {};
    }

    private createLayer(
        context: AudioContext,
        output: GainNode | null,
        key: keyof EngineSampleUrls,
        buffer: AudioBuffer,
    ): void {
        if (!output) return;
        const existing = this.layers[key];
        if (existing) {
            stopSource(existing.source);
            disconnectNode(existing.gain);
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(output);
        source.start();
        this.layers[key] = { source, gain };
    }
}
