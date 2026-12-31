import { describe, expect, it } from "vitest";
import maps from "../../src/data/maps.json";
import { getAtmospherePreset } from "../../src/presentation/world/MapAtmosphere";

describe("per-map atmosphere", () => {
    it("gives every map a complete finite preset", () => {
        for (const map of maps) {
            const preset = getAtmospherePreset(map.id, map.themeSequence[0]);
            expect(preset.fogDensity, map.id).toBeGreaterThan(0);
            expect(preset.sunIntensity, map.id).toBeGreaterThan(0);
            expect(preset.environmentIntensity, map.id).toBeGreaterThan(0);
            expect(Number.isFinite(preset.exposure), map.id).toBe(true);
            expect(
                preset.sunDirection.every((value) => Number.isFinite(value)),
                map.id,
            ).toBe(true);
        }
    });

    it("gives distinct atmosphere to distinct maps", () => {
        const city = getAtmospherePreset("city-center");
        const coast = getAtmospherePreset("coastal-highway");
        const tunnel = getAtmospherePreset("tunnel-run");
        expect(city.fogColor).not.toBe(coast.fogColor);
        expect(tunnel.sunIntensity).toBeLessThan(city.sunIntensity);
        expect(tunnel.fogDensity).toBeGreaterThan(coast.fogDensity);
    });

    it("falls back by theme for maps without a direct preset", () => {
        const preset = getAtmospherePreset("unknown-map", "tunnel");
        expect(preset.fogDensity).toBe(getAtmospherePreset("tunnel-run").fogDensity);
    });
});
