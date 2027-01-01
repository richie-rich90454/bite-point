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

    it("keeps legacy sound-set names mapping to a real profile", () => {
        for (const legacy of ["na", "turbo", "hybrid", "electric", "unknown"]) {
            expect(ENGINE_PROFILES[resolveEngineProfile(legacy)]).toBeDefined();
        }
    });
});
