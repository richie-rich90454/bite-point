import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioDirector } from "../../src/audio/AudioDirector";
import {
    EXPECTED_AMBIENCE,
    MAP_IDS,
    MockAudioContext,
    SIM_EVENT_TYPES,
    UI_KINDS,
    flushMicrotasks,
    installMockAudio,
    renderState,
    resetAudioMocks,
    totalNodes,
    wheel,
} from "./audioMocks";

afterEach(() => {
    resetAudioMocks();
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
            director.playTireScrub(0.6, 0.4);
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
            director.update(renderState({ speedMps: 50, throttle: 1, rpm: 6000, gear: 5 }), 1 / 60);
        }
        expect(totalNodes(context)).toBeGreaterThan(before);

        director.setEnabled(false);
        const disabledBaseline = totalNodes(context);
        for (let index = 0; index < 120; index += 1) {
            director.update(renderState({ speedMps: 50, throttle: 1, rpm: 6000, gear: 5 }), 1 / 60);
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
        director.playTireScrub(0.8, 1.1);
        director.playTireScrub(0.6, 0.4);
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
