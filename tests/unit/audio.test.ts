import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioDirector } from "../../src/audio/AudioDirector";
import { EngineAudio } from "../../src/audio/EngineAudio";
import type {
    VehicleRenderState,
    WheelRenderState,
} from "../../src/simulation/vehicle/VehicleTypes";

class MockParam {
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

class MockNode {
    connected: unknown[] = [];

    connect(destination: unknown): unknown {
        this.connected.push(destination);
        return destination;
    }

    disconnect(): void {
        this.connected = [];
    }
}

class MockGain extends MockNode {
    gain = new MockParam(1);
}

class MockOscillator extends MockNode {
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

class MockFilter extends MockNode {
    type: BiquadFilterType = "lowpass";
    frequency = new MockParam(350);
    Q = new MockParam(1);
    gain = new MockParam(0);
    detune = new MockParam(0);
}

class MockBufferSource extends MockNode {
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

class MockCompressor extends MockNode {
    threshold = new MockParam(-24);
    knee = new MockParam(30);
    ratio = new MockParam(12);
    attack = new MockParam(0.003);
    release = new MockParam(0.25);
}

class MockConvolver extends MockNode {
    buffer: MockBuffer | null = null;
    normalize = true;
}

class MockBuffer {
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

class MockAudioContext {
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

function installMockAudio(): void {
    MockAudioContext.instances = [];
    vi.stubGlobal("window", { AudioContext: MockAudioContext });
}

function totalNodes(context: MockAudioContext): number {
    return (
        context.stats.oscillators +
        context.stats.gains +
        context.stats.filters +
        context.stats.bufferSources
    );
}

function flushMicrotasks(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

const MAP_IDS = [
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

const EXPECTED_AMBIENCE: Record<(typeof MAP_IDS)[number], string> = {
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

const SIM_EVENT_TYPES = [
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

const UI_KINDS = ["hover", "click", "confirm", "back", "error"] as const;

const wheel = (slipRatio: number): WheelRenderState => ({
    omega: 0,
    steerAngleRad: 0,
    normalLoadN: 3500,
    slipRatio,
    compressionM: 0,
    longitudinalForceN: slipRatio * 2000,
});

const renderState = (overrides: Partial<VehicleRenderState> = {}): VehicleRenderState =>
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

afterEach(() => {
    vi.unstubAllGlobals();
    MockAudioContext.instances = [];
});

describe("EngineAudio", () => {
    it("constructs and switches sound sets without an AudioContext", () => {
        const engine = new EngineAudio();
        expect(engine.activeSoundSet).toBe("na");
        expect(engine.usesStarter).toBe(true);

        for (const soundSet of ["na", "turbo", "hybrid", "electric", "unknown"]) {
            expect(() => engine.setSoundSet(soundSet)).not.toThrow();
        }

        engine.setSoundSet("electric");
        expect(engine.activeSoundSet).toBe("electric");
        expect(engine.usesStarter).toBe(false);

        expect(() => engine.update(renderState(), 0.8, 1 / 60)).not.toThrow();
        expect(() => engine.dispose()).not.toThrow();
    });

    it("runs synthesis for every sound set with a mocked context", () => {
        const context = new MockAudioContext();
        const engine = new EngineAudio("electric");
        const destination = new MockGain();
        const noise = context.createBuffer(1, 128, context.sampleRate);
        expect(() =>
            engine.attach(
                context as unknown as AudioContext,
                destination as unknown as AudioNode,
                noise as unknown as AudioBuffer,
            ),
        ).not.toThrow();

        for (const soundSet of ["na", "turbo", "hybrid", "electric"]) {
            engine.setSoundSet(soundSet);
            engine.update(renderState({ throttle: 0.9, rpm: 5200, speedMps: 33 }), 1 / 60);
            engine.update(
                renderState({ throttle: 0, rpm: 900, speedMps: 0, fuelCut: true }),
                1 / 60,
            );
        }

        expect(context.stats.oscillators).toBeGreaterThan(0);
        expect(() => engine.dispose()).not.toThrow();
    });

    it("tolerates rejected sample fetches", async () => {
        const fetchMock = vi.fn(() => Promise.reject(new Error("offline")));
        vi.stubGlobal("fetch", fetchMock);
        const context = new MockAudioContext();
        const engine = new EngineAudio("na", {
            samples: { idle: "missing-idle.wav", load: "missing-load.wav" },
            sampleGain: 2,
        });
        engine.attach(
            context as unknown as AudioContext,
            new MockGain() as unknown as AudioNode,
            context.createBuffer(1, 128, context.sampleRate) as unknown as AudioBuffer,
        );
        await flushMicrotasks();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(() =>
            engine.update(renderState({ throttle: 0.8, rpm: 4200, speedMps: 28 }), 1 / 60),
        ).not.toThrow();
        expect(() => engine.dispose()).not.toThrow();
    });

    it("blends optional sample layers when fetch and decode succeed", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() =>
                Promise.resolve({
                    ok: true,
                    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
                }),
            ),
        );
        const context = new MockAudioContext();
        const engine = new EngineAudio("na", { samples: { idle: "idle.wav" } });
        engine.attach(
            context as unknown as AudioContext,
            new MockGain() as unknown as AudioNode,
            context.createBuffer(1, 128, context.sampleRate) as unknown as AudioBuffer,
        );
        await flushMicrotasks();
        expect(context.stats.decodeCalls).toBeGreaterThan(0);
        expect(() =>
            engine.update(renderState({ throttle: 0.6, rpm: 3000, speedMps: 25 }), 1 / 60),
        ).not.toThrow();
        engine.dispose();
    });
});

describe("AudioDirector", () => {
    it("stays safe in an environment without Web Audio", async () => {
        const director = new AudioDirector(true, 0.7);
        director.setMix({ engineVolume: 0.8, tireVolume: 0.6, windVolume: 0.5 });
        director.setEnabled(false);
        director.setEnabled(true);
        director.setVolume(0.5);
        director.setSoundSet("turbo");
        director.setCabin(true);
        director.update(renderState(), 1 / 60);
        director.setCabin(false);
        director.playGearClunk(2);
        director.playStall();
        director.suspend();
        director.resume();
        expect(director.running).toBe(false);

        await expect(director.start()).resolves.toBeUndefined();
        expect(director.running).toBe(false);

        director.dispose();
    });

    it("no-ops music, ambience and SFX without Web Audio", () => {
        const director = new AudioDirector(true, 0.7);
        for (const mapId of MAP_IDS) {
            director.setMusicContext({ mapId });
            expect(director.currentMusicKey).toBe(mapId);
            expect(director.currentAmbienceKey).toBe(EXPECTED_AMBIENCE[mapId]);
        }
        expect(() => {
            for (const type of SIM_EVENT_TYPES) {
                director.handleSimEvent({ type }, { gear: 2, quality: 0.5 });
            }
            director.playGearClunk(2);
            director.playGearShift(3, 0.3);
            director.playGearReject();
            director.playClutch(true);
            director.playStarter();
            director.playEngineStart();
            director.playEngineStop();
            director.playHandbrake(true);
            director.playAbs(0.7);
            director.playTyreScrub(0.6, 0.4);
            director.playImpact(0.8);
            director.playHorn(0.25);
            director.playLimiterHit();
            director.playStall();
            for (const kind of UI_KINDS) director.playUi(kind);
        }).not.toThrow();
        director.dispose();
    });

    it("starts, resumes and clamps volumes with a mocked AudioContext", async () => {
        installMockAudio();
        const director = new AudioDirector(true, 0.7);
        await director.start();
        const context = MockAudioContext.instances[0]!;
        expect(director.running).toBe(true);
        expect(context.stats.resumeCalls).toBeGreaterThan(0);
        expect(director.masterVolume).toBeCloseTo(0.7);

        director.setVolume(2);
        expect(director.masterVolume).toBe(1);
        director.setVolume(-3);
        expect(director.masterVolume).toBe(0);
        director.setVolume(0.4);
        expect(director.masterVolume).toBe(0.4);
        const master = context.gainNodes[0]!;
        expect(master.gain.value).toBeCloseTo(0.4);

        director.setVolume(Number.NaN);
        expect(director.masterVolume).toBe(0.4);

        director.setMix({ engineVolume: 2, tireVolume: -1, windVolume: 0.5 });
        expect(director.mix).toEqual({ engineVolume: 1, tireVolume: 0, windVolume: 0.5 });

        director.setEnabled(false);
        expect(master.gain.value).toBe(0);
        director.setEnabled(true);
        expect(master.gain.value).toBeCloseTo(0.4);

        await director.suspend();
        expect(director.running).toBe(false);
        await director.unlock();
        expect(director.running).toBe(true);
        await director.start();
        expect(director.running).toBe(true);

        director.dispose();
        expect(context.state).toBe("closed");
    });

    it("switches adaptive music and ambience per map and theme, and mutes when disabled", async () => {
        installMockAudio();
        const director = new AudioDirector(true, 0.8);
        await director.start();
        const context = MockAudioContext.instances[0]!;

        for (const mapId of MAP_IDS) {
            director.setMusicContext({ mapId });
            expect(director.currentMusicKey).toBe(mapId);
            expect(director.currentAmbienceKey).toBe(EXPECTED_AMBIENCE[mapId]);
            director.update(
                renderState({ speedMps: 42, throttle: 0.9, rpm: 5200, gear: 4 }),
                1 / 60,
            );
        }

        director.setMusicContext({ mapId: "world-tour", theme: "forest" });
        expect(director.currentMusicKey).toBe("forest-run");
        expect(director.currentAmbienceKey).toBe("forest");
        director.setMusicContext({ mapId: "world-tour", theme: "tunnel" });
        expect(director.currentMusicKey).toBe("tunnel-run");
        expect(director.currentAmbienceKey).toBe("tunnel");
        expect(director.space).toBe("tunnel");

        const before = totalNodes(context);
        for (let index = 0; index < 240; index += 1) {
            director.update(
                renderState({ speedMps: 50, throttle: 1, rpm: 6000, gear: 5 }),
                1 / 60,
            );
        }
        expect(totalNodes(context)).toBeGreaterThan(before);

        director.setEnabled(false);
        const disabledBaseline = totalNodes(context);
        for (let index = 0; index < 120; index += 1) {
            director.update(
                renderState({ speedMps: 50, throttle: 1, rpm: 6000, gear: 5 }),
                1 / 60,
            );
        }
        expect(totalNodes(context)).toBe(disabledBaseline);

        director.dispose();
    });

    it("changes cockpit, exterior and tunnel spaces", async () => {
        installMockAudio();
        const director = new AudioDirector(true, 0.7);
        await director.start();
        const context = MockAudioContext.instances[0]!;
        expect(context.stats.convolvers).toBeGreaterThan(0);

        director.setSpace("tunnel");
        expect(director.space).toBe("tunnel");
        director.setSpace("cockpit");
        expect(director.space).toBe("cockpit");
        director.setSpace("exterior");
        expect(director.space).toBe("exterior");

        director.setMusicContext({ mapId: "tunnel-run" });
        director.setSpace(null);
        expect(director.space).toBe("tunnel");
        director.setCabin(true);
        expect(director.space).toBe("cockpit");
        director.setCabin(false);
        expect(director.space).toBe("tunnel");
        director.dispose();
    });

    it("plays vehicle, UI and simulation-event SFX with a mocked context", async () => {
        installMockAudio();
        const director = new AudioDirector(true, 0.7);
        await director.start();
        const context = MockAudioContext.instances[0]!;

        const before = totalNodes(context);
        director.playGearClunk(2);
        director.playGearShift(3, 0.3);
        director.playGearReject();
        director.playClutch(true);
        director.playClutch(false);
        director.playStarter();
        director.playEngineStart();
        director.playEngineStop();
        director.playHandbrake(true);
        director.playHandbrake(false);
        director.playAbs(0.7);
        director.playTyreScrub(0.8, 1.1);
        director.playTyreScrub(0.6, 0.4);
        director.playImpact(0.8);
        director.playHorn(0.25);
        director.playLimiterHit();
        director.playStall();
        for (const kind of UI_KINDS) director.playUi(kind);
        expect(totalNodes(context)).toBeGreaterThan(before);

        const beforeEvents = totalNodes(context);
        for (const type of SIM_EVENT_TYPES) {
            director.handleSimEvent({ type }, { gear: 2, quality: 0.5 });
        }
        expect(totalNodes(context)).toBeGreaterThan(beforeEvents);

        expect(() => {
            director.update(
                renderState({
                    speedMps: 20,
                    throttle: 0.7,
                    gear: 2,
                    handbrake: true,
                    clutchPedal: 1,
                    brake: 1,
                    wheelLocked: true,
                    wheels: [wheel(0.85), wheel(0.7), wheel(0.2), wheel(0.2)],
                }),
                1 / 60,
            );
            director.update(
                renderState({
                    speedMps: 5,
                    throttle: 0,
                    gear: 2,
                    handbrake: false,
                    clutchPedal: 0,
                    brake: 0.2,
                    wheelLocked: false,
                    wheels: [],
                }),
                1 / 60,
            );
        }).not.toThrow();

        director.dispose();
    });

    it("uses optional engine samples and tolerates fetch failures", async () => {
        installMockAudio();
        const rejecting = vi.fn(() => Promise.reject(new Error("no network")));
        vi.stubGlobal("fetch", rejecting);
        const failing = new AudioDirector(true, 0.7, {
            engineSamples: { idle: "idle.wav", load: "load.wav" },
        });
        await failing.start();
        await flushMicrotasks();
        expect(rejecting).toHaveBeenCalledTimes(2);
        expect(() =>
            failing.update(renderState({ throttle: 0.8, rpm: 4000, speedMps: 30 }), 1 / 60),
        ).not.toThrow();
        failing.dispose();

        const resolving = vi.fn(() =>
            Promise.resolve({
                ok: true,
                arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
            }),
        );
        vi.stubGlobal("fetch", resolving);
        const loaded = new AudioDirector(true, 0.7, { engineSamples: { idle: "idle.wav" } });
        await loaded.start();
        await flushMicrotasks();
        expect(resolving).toHaveBeenCalled();
        const context = MockAudioContext.instances[MockAudioContext.instances.length - 1]!;
        expect(context.stats.decodeCalls).toBeGreaterThan(0);
        loaded.update(renderState({ throttle: 0.6, rpm: 3000, speedMps: 25 }), 1 / 60);
        loaded.dispose();
    });
});
