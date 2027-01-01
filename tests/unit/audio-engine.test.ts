import { afterEach, describe, expect, it, vi } from "vitest";
import { EngineAudio } from "../../src/audio/EngineAudio";
import {
    MockAudioContext,
    MockGain,
    flushMicrotasks,
    renderState,
    resetAudioMocks,
} from "./audioMocks";

afterEach(() => {
    resetAudioMocks();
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
