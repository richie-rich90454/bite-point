import { afterEach, describe, expect, it } from "vitest";
import { AdaptiveMusic } from "../../src/audio/AdaptiveMusic";
import { AmbienceEngine } from "../../src/audio/AmbienceEngine";
import { AudioDirector } from "../../src/audio/AudioDirector";
import { MockAudioContext, installMockAudio, renderState, resetAudioMocks } from "./audioMocks";

function mockContext(): MockAudioContext {
    installMockAudio();
    const context = new MockAudioContext();
    context.state = "running";
    return context;
}

afterEach(() => {
    resetAudioMocks();
});

describe("stationary audio hum", () => {
    it("keeps all adaptive music voices silent while the car is stationary", () => {
        const context = mockContext();
        const destination = context.createGain();
        const noise = context.createBuffer(1, 128, context.sampleRate);
        const music = new AdaptiveMusic();
        music.attach(
            context as unknown as AudioContext,
            destination as unknown as AudioNode,
            noise as unknown as AudioBuffer,
        );
        music.setContext({ mapId: "city-center" });
        // Nodes: destination, output, voice bus, pad, bass, arp, percussion.
        const pad = context.gainNodes[3]!;
        const bass = context.gainNodes[4]!;
        const arp = context.gainNodes[5]!;
        const perc = context.gainNodes[6]!;
        expect(pad.gain.value).toBe(0);
        expect(bass.gain.value).toBe(0);
        expect(arp.gain.value).toBe(0);
        expect(perc.gain.value).toBe(0);

        const nodesAtRest = context.stats.oscillators + context.stats.gains;
        for (let frame = 0; frame < 120; frame += 1) {
            music.update(renderState({ speedMps: 0, throttle: 0, rpm: 900 }), 1 / 60);
        }
        expect(context.stats.oscillators + context.stats.gains).toBe(nodesAtRest);
        expect(pad.gain.value).toBe(0);
        expect(bass.gain.value).toBe(0);
        expect(arp.gain.value).toBe(0);
        expect(perc.gain.value).toBe(0);

        music.update(renderState({ speedMps: 30, throttle: 1, rpm: 4200, gear: 3 }), 1 / 60);
        expect(pad.gain.value).toBeGreaterThan(0);
        expect(bass.gain.value).toBeGreaterThan(0);
        expect(arp.gain.value).toBeGreaterThan(0);
        music.dispose();
    });

    it("routes the country and desert themes to their own music and ambience beds", () => {
        const director = new AudioDirector(true, 0.7);
        director.setMusicContext({ mapId: "world-tour", theme: "country" });
        expect(director.currentMusicKey).toBe("endless-curves");
        expect(director.currentAmbienceKey).toBe("hills");
        director.setMusicContext({ mapId: "world-tour", theme: "desert" });
        expect(director.currentMusicKey).toBe("endless-straight");
        expect(director.currentAmbienceKey).toBe("plain");
        director.dispose();
    });

    it("runs ambience as air layers only with no low hum layer or oscillator", () => {
        const context = mockContext();
        const destination = context.createGain();
        const noise = context.createBuffer(1, 128, context.sampleRate);
        const ambience = new AmbienceEngine();
        ambience.attach(
            context as unknown as AudioContext,
            destination as unknown as AudioNode,
            noise as unknown as AudioBuffer,
        );
        ambience.setContext({ mapId: "industrial-district" });
        // Nodes: destination, output, bed, mid, air.
        const bed = context.gainNodes[2]!;
        const mid = context.gainNodes[3]!;
        const air = context.gainNodes[4]!;
        for (let frame = 0; frame < 60; frame += 1) ambience.update(1 / 60);
        expect(bed.gain.value).toBe(0);
        expect(mid.gain.value).toBeGreaterThan(0);
        expect(air.gain.value).toBeGreaterThan(0);
        expect(context.stats.oscillators).toBe(0);
        ambience.dispose();
    });
});
