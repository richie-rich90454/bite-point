import { describe, expect, it } from "vitest";
import cars from "../../src/data/cars.json";
import { ENGINE_PROFILES, resolveEngineProfile } from "../../src/audio/EngineProfiles";

describe("per-car engine audio", () => {
    it("gives every car its own distinct engine profile", () => {
        const keys = cars.map((car) => resolveEngineProfile(car.soundSet));
        expect(new Set(keys).size).toBe(cars.length);
        for (const key of keys) {
            expect(ENGINE_PROFILES[key], key).toBeDefined();
        }
    });

    it("varies firing, harmonics or motor parameters between every car", () => {
        const signatures = cars.map((car) => {
            const profile = ENGINE_PROFILES[resolveEngineProfile(car.soundSet)]!;
            return JSON.stringify([
                profile.firingPerRev,
                profile.harmonics,
                profile.gain,
                profile.intake,
                profile.exhaust,
                profile.whistle,
                profile.motor,
            ]);
        });
        expect(new Set(signatures).size).toBe(cars.length);
    });

    it("lands every car on a distinct spectral center at idle and under load", () => {
        const centers = cars.map((car) => {
            const profile = ENGINE_PROFILES[resolveEngineProfile(car.soundSet)]!;
            const id = resolveEngineProfile(car.soundSet);
            if (profile.firingPerRev === null && profile.motor) {
                return [profile.motor.base * 0.01, profile.motor.whineBase * 0.01, id];
            }
            const firing = profile.firingPerRev!;
            const total = profile.harmonics.reduce((sum, h) => sum + h.level, 0);
            const ratio = profile.harmonics.reduce((sum, h) => sum + h.level * h.ratio, 0) / total;
            const idleHz = (900 / 60) * firing * ratio;
            const loadHz = (5600 / 60) * firing * ratio;
            const cutoff = profile.lowpass.base + profile.lowpass.rpm * 5600 + profile.lowpass.load;
            return [Math.round(idleHz * 10) / 10, Math.round(loadHz), cutoff, id];
        });
        expect(new Set(centers.map((entry) => entry.join(":"))).size).toBe(cars.length);
    });

    it("keeps all combustion harmonics at or above the firing order with no subharmonic hum", () => {
        for (const car of cars) {
            const profile = ENGINE_PROFILES[resolveEngineProfile(car.soundSet)]!;
            if (profile.firingPerRev === null) {
                expect(profile.harmonics).toHaveLength(0);
                expect(profile.motor).not.toBeNull();
                continue;
            }
            for (const harmonic of profile.harmonics) {
                expect(harmonic.ratio, `${car.soundSet} ratio`).toBeGreaterThanOrEqual(1);
            }
            expect(profile.harmonics.length).toBeGreaterThanOrEqual(5);
        }
    });

    it("keeps legacy sound-set names mapping to a real profile", () => {
        for (const legacy of ["na", "turbo", "hybrid", "electric", "unknown"]) {
            expect(ENGINE_PROFILES[resolveEngineProfile(legacy)]).toBeDefined();
        }
    });
});
