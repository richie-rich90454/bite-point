import { createNoiseBuffer, disconnectNode, safeClose, setTarget, stopSource } from "./AudioUtils";

export type SpaceKind = "exterior" | "cockpit" | "tunnel";

export interface NoiseLayer {
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
}

export class AudioGraph {
    context: AudioContext | null = null;
    master: GainNode | null = null;
    vehicleBus: GainNode | null = null;
    cabinFilter: BiquadFilterNode | null = null;
    noiseBuffer: AudioBuffer | null = null;
    wind: NoiseLayer | null = null;
    road: NoiseLayer | null = null;
    tire: NoiseLayer | null = null;
    scrub: NoiseLayer | null = null;
    squealOsc: OscillatorNode | null = null;
    squealFilter: BiquadFilterNode | null = null;
    squealGain: GainNode | null = null;
    starterOsc: OscillatorNode | null = null;
    starterGain: GainNode | null = null;
    private reverbSend: GainNode | null = null;
    private reverbWet: GainNode | null = null;
    private convolver: ConvolverNode | null = null;
    private impulses: Partial<Record<SpaceKind, AudioBuffer>> = {};

    build(context: AudioContext, enabled: boolean, volume: number): void {
        this.context = context;
        const master = context.createGain();
        master.gain.value = enabled ? volume : 0;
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
    }

    applySpace(space: SpaceKind): void {
        const context = this.context;
        if (!context) return;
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

    dispose(): void {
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
        this.impulses = {};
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
}
