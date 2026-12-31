import { describe, expect, it } from "vitest";
import { RoadContactProvider } from "../../src/simulation/road/RoadContactProvider";
import { SURFACE_GRIPS, type SurfaceType } from "../../src/simulation/road/SurfaceModel";
import { WorldGenerator } from "../../src/simulation/world/WorldGenerator";
import { VehicleSimulation } from "../../src/simulation/vehicle/VehicleSimulation";
import { baseControls, startWarm, stepFor, vehicleConfig } from "../support/simulation";

const ORDERED_SURFACES: SurfaceType[] = [
    "dry-asphalt",
    "wet-asphalt",
    "gravel",
    "snow",
    "cobbles",
    "grass",
];

describe("surface friction model", () => {
    it("orders lateral grip dry > wet > gravel > snow", () => {
        const dry = SURFACE_GRIPS["dry-asphalt"].lateralGrip;
        const wet = SURFACE_GRIPS["wet-asphalt"].lateralGrip;
        const gravel = SURFACE_GRIPS.gravel.lateralGrip;
        const snow = SURFACE_GRIPS.snow.lateralGrip;
        expect(dry).toBeGreaterThan(wet);
        expect(wet).toBeGreaterThan(gravel);
        expect(gravel).toBeGreaterThan(snow);
        expect(SURFACE_GRIPS.cobbles.lateralGrip).toBeGreaterThan(gravel);
        expect(SURFACE_GRIPS.grass.lateralGrip).toBeGreaterThan(snow);
    });

    it("exposes per-position grip through explicit overrides", () => {
        const road = new RoadContactProvider();
        for (const surface of ORDERED_SURFACES) {
            road.setSurfaceOverride(surface);
            expect(road.surfaceTypeAt(12, 34)).toBe(surface);
            expect(road.surfaceAt(12, 34).lateralGrip).toBe(SURFACE_GRIPS[surface].lateralGrip);
            expect(road.surfaceFrictionAt(12, 34)).toBe(SURFACE_GRIPS[surface].friction);
            expect(road.surfaceLateralGripAt(12, 34)).toBe(SURFACE_GRIPS[surface].lateralGrip);
        }
        road.setSurfaceOverride(null);
        road.setSurfaceAreas([
            { xMin: 0, xMax: 10, yMin: 0, yMax: 10, surface: "snow" },
            { xMin: 20, xMax: 30, yMin: 0, yMax: 10, surface: "cobbles" },
        ]);
        expect(road.surfaceTypeAt(5, 5)).toBe("snow");
        expect(road.surfaceTypeAt(25, 5)).toBe("cobbles");
        expect(road.surfaceTypeAt(15, 5)).toBe("dry-asphalt");
        road.resetSurface();
        expect(road.surfaceTypeAt(5, 5)).toBe("dry-asphalt");
    });

    it("keeps legacy mu values and reports legacy wet and off-road surfaces", () => {
        const road = new RoadContactProvider();
        expect(road.surfaceMuAt(0, 0)).toBe(1);
        expect(road.surfaceTypeAt(0, 0)).toBe("dry-asphalt");
        expect(road.surfaceTypeAt(0, 30)).toBe("wet-asphalt");
        expect(road.surfaceMuAt(800, -110)).toBe(1);
        expect(road.surfaceTypeAt(800, -130)).toBe("gravel");
    });

    it("reports dry and wet asphalt for cities and routes with overrides", () => {
        const cityRoad = new RoadContactProvider();
        cityRoad.setCityGrid(2026);
        expect(cityRoad.surfaceTypeAt(0, 0)).toBe("dry-asphalt");
        cityRoad.setSurfaceOverride("wet-asphalt");
        expect(cityRoad.surfaceTypeAt(0, 0)).toBe("wet-asphalt");
        expect(cityRoad.surfaceMuAt(0, 0)).toBe(SURFACE_GRIPS["wet-asphalt"].friction);

        const routeRoad = new RoadContactProvider();
        routeRoad.setWorld(new WorldGenerator(2026, "straight"));
        expect(routeRoad.surfaceTypeAt(0, 0)).toBe("dry-asphalt");
        expect(routeRoad.surfaceTypeAt(0, 40)).toBe("grass");
        routeRoad.setSurfaceOverride("wet-asphalt");
        expect(routeRoad.surfaceTypeAt(0, 0)).toBe("wet-asphalt");
    });

    it("uses surface friction for simulation mode tire forces", () => {
        const dryRoad = new RoadContactProvider();
        const snowRoad = new RoadContactProvider();
        snowRoad.setSurfaceOverride("snow");

        const drySim = new VehicleSimulation(vehicleConfig, dryRoad);
        const snowSim = new VehicleSimulation(vehicleConfig, snowRoad);
        drySim.setHandlingMode("simulation");
        snowSim.setHandlingMode("simulation");
        startWarm(drySim, { gear: 1 });
        startWarm(snowSim, { gear: 1 });
        drySim.autoClutch = true;
        snowSim.autoClutch = true;
        stepFor(drySim, 2, () => ({ ...baseControls(), throttle: 1 }));
        stepFor(snowSim, 2, () => ({ ...baseControls(), throttle: 1 }));

        expect(drySim.getRenderState(0).sessionSurfaceMu).toBe(
            SURFACE_GRIPS["dry-asphalt"].friction,
        );
        expect(snowSim.getRenderState(0).sessionSurfaceMu).toBe(SURFACE_GRIPS.snow.friction);
        expect(drySim.speedMps).toBeGreaterThan(snowSim.speedMps);
        expect(Number.isFinite(snowSim.speedMps)).toBe(true);
    });
});
