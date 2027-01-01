import { vi } from "vitest";
import type {
    VehicleRenderState,
    WheelRenderState,
} from "../../src/simulation/vehicle/VehicleTypes";

export class MockParam {
    value: number;

    constructor(value = 0) {
        this.value = value;
    }

    setValueAtTime(value: number, _time?: number): void {
        this.value = value;
    }

    exponentialRampToValueAtTime(value: number, _time?: number): void {
        this.value = Math.max(0.0001, value);
    }

    linearRampToValueAtTime(value: number, _time?: number): void {
        this.value = value;
    }

    setTargetAtTime(value: number, _time?: number, _constant?: number): void {
        this.value = value;
    }

    cancelScheduledValues(_time?: number): void {
        // No-op in the mock.
    }
}

export class MockNode {
    connected: unknown[] = [];

    connect(destination: unknown): unknown {
        this.connected.push(destination);
        return destination;
    }

    disconnect(): void {
        this.connected = [];
    }
}

export class MockGain extends MockNode {
    gain = new MockParam(1);
}

export class MockOscillator extends MockNode {
    type: OscillatorType = "sine";
    frequency = new MockParam(440);
    detune = new MockParam(0);
    onended: (() => void) | null = null;

    start(_when?: number): void {
        // Started.
    }

    stop(_when?: number): void {
        // Stopped.
    }
}

export class MockFilter extends MockNode {
    type: BiquadFilterType = "lowpass";
    frequency = new MockParam(350);
    Q = new MockParam(1);
    gain = new MockParam(0);
    detune = new MockParam(0);
}

export class MockBufferSource extends MockNode {
    buffer: MockBuffer | null = null;
    loop = false;
    playbackRate = new MockParam(1);
    detune = new MockParam(0);

    start(_when?: number): void {
        // Started.
    }

    stop(_when?: number): void {
        // Stopped.
    }
}

export class MockCompressor extends MockNode {
    threshold = new MockParam(-24);
    knee = new MockParam(30);
    ratio = new MockParam(12);
    attack = new MockParam(0.003);
    release = new MockParam(0.25);
}

export class MockConvolver extends MockNode {
    buffer: MockBuffer | null = null;
    normalize = true;
}

export class MockBuffer {
    readonly length: number;
    readonly sampleRate: number;
    readonly duration: number;
    private readonly channels: Float32Array[];

    constructor(channelCount: number, length: number, sampleRate: number) {
        this.length = length;
        this.sampleRate = sampleRate;
        this.duration = length / sampleRate;
        this.channels = Array.from(
            { length: Math.max(1, channelCount) },
            () => new Float32Array(length),
        );
    }

    get numberOfChannels(): number {
        return this.channels.length;
    }

    getChannelData(channel: number): Float32Array {
        const index = Math.max(0, Math.min(this.channels.length - 1, channel));
        return this.channels[index]!;
    }
}

export class MockAudioContext {
    static instances: MockAudioContext[] = [];
    readonly sampleRate = 8000;
    currentTime = 0;
    state: AudioContextState = "suspended";
    destination = new MockNode();
    gainNodes: MockGain[] = [];
    stats = {
        oscillators: 0,
        gains: 0,
        filters: 0,
        bufferSources: 0,
        buffers: 0,
        convolvers: 0,
        compressors: 0,
        resumeCalls: 0,
        suspendCalls: 0,
        closeCalls: 0,
        decodeCalls: 0,
    };

    constructor() {
        MockAudioContext.instances.push(this);
    }

    createGain(): MockGain {
        this.stats.gains += 1;
        const node = new MockGain();
        this.gainNodes.push(node);
        return node;
    }

    createOscillator(): MockOscillator {
        this.stats.oscillators += 1;
        return new MockOscillator();
    }

    createBiquadFilter(): MockFilter {
        this.stats.filters += 1;
        return new MockFilter();
    }

    createBufferSource(): MockBufferSource {
        this.stats.bufferSources += 1;
        return new MockBufferSource();
    }

    createDynamicsCompressor(): MockCompressor {
        this.stats.compressors += 1;
        return new MockCompressor();
    }

    createConvolver(): MockConvolver {
        this.stats.convolvers += 1;
        return new MockConvolver();
    }

    createBuffer(channelCount: number, length: number, sampleRate: number): MockBuffer {
        this.stats.buffers += 1;
        return new MockBuffer(channelCount, length, sampleRate);
    }

    decodeAudioData(_data: ArrayBuffer): Promise<MockBuffer> {
        this.stats.decodeCalls += 1;
        return Promise.resolve(new MockBuffer(1, 64, this.sampleRate));
    }

    resume(): Promise<void> {
        this.stats.resumeCalls += 1;
        this.state = "running";
        return Promise.resolve();
    }

    suspend(): Promise<void> {
        this.stats.suspendCalls += 1;
        this.state = "suspended";
        return Promise.resolve();
    }

    close(): Promise<void> {
        this.stats.closeCalls += 1;
        this.state = "closed";
        return Promise.resolve();
    }
}

export function installMockAudio(): void {
    MockAudioContext.instances = [];
    vi.stubGlobal("window", { AudioContext: MockAudioContext });
}

export function resetAudioMocks(): void {
    vi.unstubAllGlobals();
    MockAudioContext.instances = [];
}

export function totalNodes(context: MockAudioContext): number {
    return (
        context.stats.oscillators +
        context.stats.gains +
        context.stats.filters +
        context.stats.bufferSources
    );
}

export function flushMicrotasks(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

export const MAP_IDS = [
    "city-center",
    "industrial-district",
    "coastal-highway",
    "alpine-pass",
    "serpentine-pass",
    "summit",
    "forest-run",
    "tunnel-run",
    "bridge-crossing",
    "endless-straight",
    "endless-curves",
    "proving-ground",
    "world-tour",
] as const;

export const EXPECTED_AMBIENCE: Record<(typeof MAP_IDS)[number], string> = {
    "city-center": "city",
    "industrial-district": "industrial",
    "coastal-highway": "coast",
    "alpine-pass": "mountain",
    "serpentine-pass": "mountain",
    summit: "summit",
    "forest-run": "forest",
    "tunnel-run": "tunnel",
    "bridge-crossing": "bridge",
    "endless-straight": "plain",
    "endless-curves": "hills",
    "proving-ground": "lot",
    "world-tour": "plain",
};

export const SIM_EVENT_TYPES = [
    "stall",
    "engine-start",
    "engine-stop",
    "gear-engaged",
    "gear-rejected",
    "reverse-blocked",
    "redline",
    "clutch-overheat",
    "wheel-lock",
    "shift-hint",
    "barrier",
] as const;

export const UI_KINDS = ["hover", "click", "confirm", "back", "error"] as const;

export const wheel = (slipRatio: number): WheelRenderState => ({
    omega: 0,
    steerAngleRad: 0,
    normalLoadN: 3500,
    slipRatio,
    compressionM: 0,
    longitudinalForceN: slipRatio * 2000,
});

export const renderState = (overrides: Partial<VehicleRenderState> = {}): VehicleRenderState =>
    ({
        rpm: 900,
        throttle: 0.5,
        speedMps: 12,
        engineRunning: true,
        cranking: false,
        sessionSurfaceMu: 1,
        gear: 2,
        clutchPedal: 0,
        handbrake: false,
        brake: 0,
        wheelLocked: false,
        fuelCut: false,
        wheels: [],
        ...overrides,
    }) as VehicleRenderState;
