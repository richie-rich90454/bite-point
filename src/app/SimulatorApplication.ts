import type { InputAction } from "../input/bindings";
import type { RebindResult } from "../input/InputService";
import type { UserSettings } from "../settings/SettingsRepository";
import type { SimEvent } from "../simulation/vehicle/VehicleSimulation";
import { VehicleSimulation } from "../simulation/vehicle/VehicleSimulation";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { type VehicleConfig } from "../simulation/config/VehicleConfig";
import { RoadContactProvider } from "../simulation/road/RoadContactProvider";
import { WorldGenerator } from "../simulation/world/WorldGenerator";
import { SimulationClock } from "../simulation/core/SimulationClock";
import { VehicleRenderer } from "../presentation/VehicleRenderer";
import type { RenderEngineBundle } from "../presentation/EngineFactory";
import { InputService } from "../input/InputService";
import { DrivingInstructor } from "../instructor/DrivingInstructor";
import { ScenarioManager } from "../scenarios/ScenarioManager";
import { SettingsRepository } from "../settings/SettingsRepository";
import { AudioDirector } from "../audio/AudioDirector";
import { AppUI, type AppUICallbacks, type TouchAction } from "../ui/AppUI";
import { CARS, DEFAULT_CAR_ID, getCar } from "../data/CarCatalog";
import { DEFAULT_MAP_ID, getMap } from "../data/MapCatalog";
import type { CarDefinition } from "../data/CarTypes";
import type { MapDefinition } from "../data/MapTypes";
import {
    cycleCamera,
    exportTelemetry,
    handleCommands,
    handleSafetyStop,
    handleScenarioStatus,
    handleSimEvents,
    handleTouch,
    syncCabinAudio,
    syncMusicTheme,
} from "./appCommands";
import { bindBrowserEvents, canDrive, runFrame, updateUi } from "./appFrame";
import {
    applyDashboardLimits,
    applySettings,
    MAP_SURFACES,
    previewStartFor,
    recoverVehicle,
    rebind,
    resume,
    selectCar,
    selectMap,
    startScenario,
    updateSettings,
} from "./appSession";
import { createDebugApi } from "./debugApi";
import { type ReplaySession, startReplay, stopReplay } from "./replaySession";

// Internal state is readable by the sibling app modules that drive the frame loop,
// sessions and input commands, so it stays public instead of private.
export class SimulatorApplication {
    config: VehicleConfig;
    readonly settingsRepository: SettingsRepository;
    readonly road: RoadContactProvider;
    world: WorldGenerator;
    worldStraight: WorldGenerator;
    simulation: VehicleSimulation;
    selectedCar: CarDefinition;
    selectedMap: MapDefinition;
    readonly clock = new SimulationClock(1 / 250, 120);
    readonly input: InputService;
    readonly instructor: DrivingInstructor;
    readonly scenarios: ScenarioManager;
    renderer: VehicleRenderer;
    readonly audio: AudioDirector;
    readonly ui: AppUI;
    readonly canvas: HTMLCanvasElement;
    started = false;
    renderedFrames = 0;
    lastFrameMs = 0;
    physicsMs = 0;
    previousModal = false;
    previousReplay = false;
    replay: ReplaySession | null = null;
    lastScenarioStatus = "";
    lastMusicTheme = "";
    lastOverloadToastAt = 0;
    overloadSinceMs = 0;
    lowFpsSinceMs = 0;
    qualityRecoverySinceMs = 0;
    adaptiveLevel = 0;
    wasPointerLocked = false;
    headlights = false;
    wipers = 0;
    touchSteerLeft = false;
    touchSteerRight = false;
    touchHandbrake = false;

    constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement, engineBundle: RenderEngineBundle) {
        this.canvas = canvas;
        this.settingsRepository = new SettingsRepository();
        const settings = this.settingsRepository.current;
        this.selectedCar = getCar(settings.selectedCarId) ?? getCar(DEFAULT_CAR_ID) ?? CARS[0]!;
        this.selectedMap = getMap(settings.selectedMapId) ?? getMap(DEFAULT_MAP_ID)!;
        this.config = this.selectedCar.config;
        this.world = new WorldGenerator(
            this.selectedMap.seed,
            this.selectedMap.routeMode,
            this.selectedMap.themeSequence,
            this.selectedMap.id,
        );
        this.worldStraight = new WorldGenerator(
            this.selectedMap.seed,
            "straight",
            this.selectedMap.themeSequence,
            this.selectedMap.id,
        );
        this.road = new RoadContactProvider();
        this.simulation = new VehicleSimulation(this.config, this.road);
        this.instructor = new DrivingInstructor(settings.instructorEnabled);
        this.instructor.redlineRpm = this.config.engine.redlineRpm;
        this.scenarios = new ScenarioManager();
        this.input = new InputService(window, settings, {
            onBindingsChanged: (bindings) => {
                this.settingsRepository.save({ bindings });
            },
            onSafetyStop: (message) => this.handleSafetyStop(message),
            onMessage: (message) => this.ui.showToast(message, "info"),
        });
        this.input.setClutchZone(this.config.clutch.bitePoint, this.config.clutch.engagementWidth);
        this.renderer = new VehicleRenderer(
            canvas,
            this.config,
            this.road,
            settings,
            this.world,
            engineBundle,
        );
        (
            this.renderer as VehicleRenderer & {
                setCarModel?: (modelId: string, paintColor?: string) => void;
            }
        ).setCarModel?.(this.selectedCar.modelId, this.selectedCar.paintColor);
        this.audio = new AudioDirector(settings.audioEnabled, settings.masterVolume);
        this.audio.setSoundSet(this.selectedCar.soundSet);
        this.audio.setMusicContext({ mapId: this.selectedMap.id });
        uiRoot.addEventListener("click", (event) => {
            const target = event.target as HTMLElement | null;
            const button = target?.closest("button");
            if (button && !button.matches("[data-touch]")) this.audio.playUi("click");
        });

        const callbacks: AppUICallbacks = {
            onStart: (scenarioId) => this.startScenario(scenarioId),
            onResume: () => this.resume(),
            onRestart: () => this.startScenario(this.scenarios.current.id),
            onScenario: (scenarioId) => this.startScenario(scenarioId),
            onCarSelect: (carId) => this.selectCar(carId),
            onMapSelect: (mapId) => this.selectMap(mapId),
            onRecovery: () => this.recoverVehicle(),
            onTouch: (action, active) => this.handleTouch(action, active),
            onSettings: (partial) => this.updateSettings(partial),
            onRebind: (action) => this.rebind(action),
            onResetBindings: () => {
                this.input.resetBindings();
                this.settingsRepository.save({ bindings: this.input.bindingsSnapshot });
                this.ui.updateSettings(this.settingsRepository.current);
            },
            onExportTelemetry: () => this.exportTelemetry(),
            onReplay: () => this.startReplay(),
            onStopReplay: () => this.stopReplay(true),
            onCamera: () => this.cycleCamera(),
            onHelp: () => this.ui.toggleHelp(),
            getBindingLabel: (action) => this.input.formatBinding(action),
        };
        this.ui = new AppUI(uiRoot, this.scenarios.all, settings, callbacks);
        this.applyDashboardLimits();

        this.road.setWorld(
            this.selectedMap.kind === "endless" && this.selectedMap.layout === "route"
                ? this.world
                : null,
        );
        if (this.selectedMap.layout === "grid") {
            this.road.setCityGrid(this.selectedMap.seed);
            this.renderer.setCitySeed(this.selectedMap.seed);
            this.renderer.setWorld(null);
            this.renderer.setWorldMode("city");
        } else {
            this.road.setCityGrid(null);
            this.renderer.setWorldMode(this.selectedMap.kind === "endless" ? "endless" : "legacy");
        }
        this.renderer.applyMapAtmosphere(this.selectedMap.id);
        this.road.setSurfaceOverride(MAP_SURFACES[this.selectedMap.id] ?? "dry-asphalt");
        const previewStart = this.previewStartFor(this.selectedMap);
        const initialScenario = this.selectedMap.kind === "endless" ? "endless" : "free-drive";
        this.scenarios.start(initialScenario, this.simulation, {
            x: previewStart.x,
            y: previewStart.y,
            heading: previewStart.heading,
        });
        this.ui.setScenarioSelection(initialScenario);
        this.input.setIgnition(true);
        this.applySettings(settings);
        this.renderer.showcaseCamera();
        this.syncCabinAudio();
        this.bindBrowserEvents();
        this.ui.showStart();
        window.bitePoint = createDebugApi(this);
    }

    start(): void {
        this.lastFrameMs = performance.now();
        this.renderer.engine.runRenderLoop(() => this.frame());
    }

    private frame(): void {
        runFrame(this);
    }

    private bindBrowserEvents(): void {
        bindBrowserEvents(this);
    }

    applyDashboardLimits(): void {
        applyDashboardLimits(this);
    }

    previewStartFor(map: MapDefinition): { x: number; y: number; heading: number } {
        return previewStartFor(this, map);
    }

    startScenario(id: string): void {
        startScenario(this, id);
    }

    selectCar(carId: string): void {
        selectCar(this, carId);
    }

    selectMap(mapId: string): void {
        selectMap(this, mapId);
    }

    resume(): void {
        resume(this);
    }

    recoverVehicle(): void {
        recoverVehicle(this);
    }

    updateSettings(partial: Partial<UserSettings>): void {
        updateSettings(this, partial);
    }

    applySettings(settings: UserSettings): void {
        applySettings(this, settings);
    }

    rebind(action: InputAction): Promise<RebindResult> {
        return rebind(this, action);
    }

    handleCommands(commands: ReturnType<InputService["consumeCommands"]>): void {
        handleCommands(this, commands);
    }

    syncMusicTheme(): void {
        syncMusicTheme(this);
    }

    handleSimEvents(events: SimEvent[]): void {
        handleSimEvents(this, events);
    }

    handleScenarioStatus(): void {
        handleScenarioStatus(this);
    }

    handleSafetyStop(message: string): void {
        handleSafetyStop(this, message);
    }

    cycleCamera(): void {
        cycleCamera(this);
    }

    handleTouch(action: TouchAction, active: boolean): void {
        handleTouch(this, action, active);
    }

    syncCabinAudio(): void {
        syncCabinAudio(this);
    }

    exportTelemetry(): void {
        exportTelemetry(this);
    }

    startReplay(): void {
        startReplay(this);
    }

    stopReplay(shouldResume: boolean): void {
        stopReplay(this, shouldResume);
    }

    updateUi(
        renderState: VehicleRenderState,
        clockStats: ReturnType<SimulationClock["stats"]>,
        events: SimEvent[],
    ): void {
        updateUi(this, renderState, clockStats, events);
    }

    canDrive(): boolean {
        return canDrive(this);
    }
}
