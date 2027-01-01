import { getCar } from "../data/CarCatalog";
import { DEFAULT_MAP_ID, getMap } from "../data/MapCatalog";
import type { MapDefinition } from "../data/MapTypes";
import type { InputAction } from "../input/bindings";
import type { RebindResult } from "../input/InputService";
import type { SurfaceType } from "../simulation/road/SurfaceModel";
import { VehicleSimulation } from "../simulation/vehicle/VehicleSimulation";
import type { UserSettings } from "../settings/SettingsRepository";
import { WorldGenerator } from "../simulation/world/WorldGenerator";
import type { SimulatorApplication } from "./SimulatorApplication";

export const MAP_SURFACES: Record<string, SurfaceType> = {
    "city-center": "wet-asphalt",
    "industrial-district": "wet-asphalt",
    "alpine-pass": "snow",
    summit: "snow",
    "forest-run": "wet-asphalt",
    "serpentine-pass": "dry-asphalt",
    "coastal-highway": "dry-asphalt",
    "bridge-crossing": "dry-asphalt",
    "tunnel-run": "dry-asphalt",
    "endless-straight": "dry-asphalt",
    "endless-curves": "dry-asphalt",
    "proving-ground": "dry-asphalt",
};

export function startScenario(app: SimulatorApplication, id: string): void {
    void app.audio.start();
    const definition = app.scenarios.all.find((item) => item.id === id) ?? app.scenarios.all[0]!;
    const endless = definition.world === "endless";
    if (endless && app.selectedMap.kind !== "endless") {
        app.selectedMap = getMap(DEFAULT_MAP_ID)!;
        rebuildWorlds(app);
        app.settingsRepository.save({ selectedMapId: app.selectedMap.id });
        app.ui.setMapSelection(app.selectedMap.id);
    }
    const grid = endless && app.selectedMap.layout === "grid";
    const world =
        endless && !grid
            ? definition.routeMode === "straight"
                ? app.worldStraight
                : app.world
            : null;
    if (grid) {
        app.road.setCityGrid(app.selectedMap.seed);
        app.renderer.setWorld(null);
        app.renderer.setCitySeed(app.selectedMap.seed);
        app.renderer.setWorldMode("city");
    } else {
        app.road.setCityGrid(null);
        app.road.setWorld(world);
        app.renderer.setWorld(world);
        app.renderer.setWorldMode(endless ? "endless" : "legacy");
    }
    const startSample = grid
        ? app.selectedMap.start
        : world
          ? rightHandStart(world.sample(500))
          : null;
    const scenario = app.scenarios.start(
        id,
        app.simulation,
        startSample
            ? { x: startSample.x, y: startSample.y, heading: startSample.heading }
            : undefined,
    );
    app.started = true;
    app.replay = null;
    app.input.releaseAllForReset();
    app.input.setIgnition(true);
    app.input.setHandbrake(false);
    app.touchSteerLeft = false;
    app.touchSteerRight = false;
    app.touchHandbrake = false;
    app.ui.setScenarioSelection(scenario.id);
    app.ui.hideStart();
    app.ui.closePause();
    app.ui.closeHelp();
    app.instructor.clear();
    app.instructor.enabled = app.settingsRepository.current.instructorEnabled;
    app.clock.reset();
    app.lastFrameMs = performance.now();
    app.lastScenarioStatus = "running";
    app.headlights = false;
    app.wipers = 0;
    app.renderer.setHeadlights(false);
    app.renderer.setWipers(0);
    app.renderer.focusCockpit();
    app.syncCabinAudio();
    app.ui.showToast(`${scenario.title}: ${scenario.description}`, "info");
}

export function applyDashboardLimits(app: SimulatorApplication): void {
    const topGear = app.config.gearRatios[app.config.gearRatios.length - 1] ?? 1;
    const wheelCircumference = 2 * Math.PI * app.config.wheelRadiusM;
    const redlineSpeedKph =
        (app.config.engine.redlineRpm / 60) *
        (wheelCircumference / (topGear * app.config.finalDriveRatio)) *
        3.6;
    app.ui.setDashboardLimits({
        maxRpm: app.config.engine.redlineRpm,
        speedometerMaxKph: Math.max(
            200,
            Math.min(1500, Math.ceil((redlineSpeedKph * 1.1) / 20) * 20),
        ),
    });
}

export function selectCar(app: SimulatorApplication, carId: string): void {
    const car = getCar(carId);
    if (!car || car.id === app.selectedCar.id) return;
    app.selectedCar = car;
    app.config = car.config;
    app.simulation = new VehicleSimulation(app.config, app.road);
    app.settingsRepository.save({ selectedCarId: car.id });
    const driving = app.started && !app.ui.startOpen;
    app.renderer.setConfig(app.config);
    app.renderer.setCarModel(car.modelId, car.paintColor);
    const endless = app.selectedMap.kind === "endless";
    const grid = app.selectedMap.layout === "grid";
    app.renderer.setWorld(endless && !grid ? app.world : null);
    app.renderer.setWorldMode(grid ? "city" : endless ? "endless" : "legacy");
    app.renderer.applySettings(app.settingsRepository.current);
    app.renderer.setDrawDistance(app.settingsRepository.current.drawDistance * 1400);
    app.input.setClutchZone(car.config.clutch.bitePoint, car.config.clutch.engagementWidth);
    app.audio.setSoundSet(car.soundSet);
    app.instructor.redlineRpm = app.config.engine.redlineRpm;
    applyDashboardLimits(app);
    app.applySettings(app.settingsRepository.current);
    app.ui.updateSettings(app.settingsRepository.current);
    app.ui.showToast(`${car.name} selected.`, "success");
    if (driving) {
        app.startScenario(app.scenarios.current.id);
    } else {
        const preview = previewStartFor(app, app.selectedMap);
        app.simulation.reset({
            x: preview.x,
            y: preview.y,
            heading: preview.heading,
            gear: 1,
            engineRunning: true,
            ignition: true,
            clutchPedal: 1,
        });
        app.renderer.showcaseCamera();
        app.syncCabinAudio();
        app.renderer.sync(app.simulation.getRenderState(0), 0);
    }
}

export function rebuildWorlds(app: SimulatorApplication): void {
    app.world = new WorldGenerator(
        app.selectedMap.seed,
        app.selectedMap.routeMode,
        app.selectedMap.themeSequence,
        app.selectedMap.id,
    );
    app.worldStraight = new WorldGenerator(
        app.selectedMap.seed,
        "straight",
        app.selectedMap.themeSequence,
        app.selectedMap.id,
    );
}

export function rightHandStart(sample: {
    x: number;
    y: number;
    normalX: number;
    normalY: number;
    heading: number;
}): { x: number; y: number; heading: number } {
    const lateral = -6.95;
    return {
        x: sample.x + sample.normalX * lateral,
        y: sample.y + sample.normalY * lateral,
        heading: sample.heading,
    };
}

export function previewStartFor(
    app: SimulatorApplication,
    map: MapDefinition,
): { x: number; y: number; heading: number } {
    if (map.layout === "grid") return map.start;
    if (map.kind === "endless") return rightHandStart(app.world.sample(500));
    return map.start;
}

export function selectMap(app: SimulatorApplication, mapId: string): void {
    const map = getMap(mapId);
    if (!map || map.id === app.selectedMap.id) return;
    app.selectedMap = map;
    rebuildWorlds(app);
    const endless = map.kind === "endless";
    const grid = map.layout === "grid";
    app.road.setCityGrid(grid ? map.seed : null);
    app.road.setWorld(endless && !grid ? app.world : null);
    app.renderer.setWorld(endless && !grid ? app.world : null);
    app.renderer.setCitySeed(map.seed);
    app.renderer.setWorldMode(grid ? "city" : endless ? "endless" : "legacy");
    app.renderer.applyMapAtmosphere(map.id);
    app.audio.setMusicContext({ mapId: map.id });
    app.lastMusicTheme = "";
    app.road.setSurfaceOverride(MAP_SURFACES[map.id] ?? "dry-asphalt");
    app.renderer.applySettings(app.settingsRepository.current);
    app.settingsRepository.save({ selectedMapId: map.id });
    app.ui.updateSettings(app.settingsRepository.current);
    app.ui.showToast(`${map.name} selected.`, "success");
    const compatible = app.scenarios.current.world === map.kind;
    if (app.started && !app.ui.startOpen && compatible) {
        app.startScenario(app.scenarios.current.id);
    } else {
        const preview = previewStartFor(app, map);
        app.simulation.reset({
            x: preview.x,
            y: preview.y,
            heading: preview.heading,
            gear: 1,
            engineRunning: true,
            ignition: true,
            clutchPedal: 1,
        });
        app.renderer.sync(app.simulation.getRenderState(0), 0);
    }
}

export function resume(app: SimulatorApplication): void {
    app.ui.closePause();
    app.ui.closeHelp();
    app.clock.reset();
    app.lastFrameMs = performance.now();
    void app.audio.resume();
}

export function recoverVehicle(app: SimulatorApplication): void {
    if (!app.started) return;
    if (app.simulation.speedMps > 1.5) {
        app.ui.showToast("Recovery only works when the car is stopped. Brake first.", "warning");
        return;
    }
    app.startScenario(app.scenarios.current.id);
    app.ui.showToast("Vehicle recovered to the start of the session.", "success");
}

export function updateSettings(app: SimulatorApplication, partial: Partial<UserSettings>): void {
    const merged: Partial<UserSettings> = { ...partial };
    if (partial.quality) {
        if (partial.quality === "low") {
            merged.shadows = false;
            merged.renderScale = 0.75;
            merged.drawDistance = 0.7;
            merged.textureQuality = "low";
            merged.motionBlur = false;
            merged.bloom = false;
        } else if (partial.quality === "medium") {
            merged.shadows = true;
            merged.renderScale = 0.95;
            merged.drawDistance = 1;
            merged.textureQuality = "medium";
            merged.motionBlur = false;
            merged.bloom = true;
        } else {
            merged.shadows = true;
            merged.renderScale = 1.1;
            merged.drawDistance = 1.4;
            merged.textureQuality = "high";
            merged.motionBlur = true;
            merged.bloom = true;
        }
    }
    const saved = app.settingsRepository.save(merged);
    app.applySettings(saved);
    app.ui.updateSettings(saved);
}

export function applySettings(app: SimulatorApplication, settings: UserSettings): void {
    app.renderer.applySettings(settings);
    app.renderer.setDrawDistance(settings.drawDistance * 1400);
    app.simulation.speedLimitKph = settings.speedLimiterEnabled
        ? app.config.aero.maxSpeedKph
        : null;
    app.simulation.engine.antiStallAssist = settings.antiStallAssist;
    app.simulation.autoClutch = settings.autoClutch;
    app.simulation.stabilityAssist = settings.stabilityAssist;
    app.simulation.handlingMode = settings.handlingMode;
    app.simulation.assists.abs = settings.absAssist;
    app.simulation.assists.tractionControl = settings.tractionControl;
    app.simulation.assists.stabilityControl = settings.stabilityAssist;
    app.simulation.assists.autoClutch = settings.autoClutch;
    app.audio.setVolume(settings.masterVolume);
    app.audio.setEnabled(settings.audioEnabled);
    app.audio.setMix(settings);
    app.input.applySettings(settings);
    app.instructor.enabled = settings.instructorEnabled;
}

export async function rebind(
    app: SimulatorApplication,
    action: InputAction,
): Promise<RebindResult> {
    const result = await app.input.rebind(action);
    if (result.ok) {
        app.settingsRepository.save({ bindings: app.input.bindingsSnapshot });
        app.ui.updateSettings(app.settingsRepository.current);
    }
    return result;
}
