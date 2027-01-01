import { Color3, Scene, StandardMaterial, TransformNode, Quaternion, Vector3 } from "./babylon";
import type {
    AbstractEngine,
    AbstractMesh,
    Mesh,
    MotionBlurPostProcess,
    PBRMaterial,
    PointLight,
    SpotLight,
} from "./babylon";
import type { RenderBackend, RenderEngineBundle } from "./EngineFactory";
import type { VehicleConfig } from "../simulation/config/VehicleConfig";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import type { RoadContactProvider } from "../simulation/road/RoadContactProvider";
import type { WorldGenerator } from "../simulation/world/WorldGenerator";
import type { UserSettings } from "../settings/SettingsRepository";
import { DEFAULT_CAR_MODEL_ID, resolveCarModel } from "./CarModels";
import { CockpitController, type CameraMode } from "./CockpitController";
import { RenderEffects } from "./RenderEffects";
import { EnvironmentBuilder } from "./EnvironmentBuilder";
import { WorldStreamer } from "./WorldStreamer";
import { CityStreamer } from "./world/CityStreamer";
import type { CityTrafficSystem } from "../traffic/CityTrafficSystem";
import type { PedestrianSystem } from "../traffic/PedestrianSystem";
import { TrafficRenderer } from "./world/TrafficRenderer";
import { applySceneAtmosphere, tuneRoadSurface } from "./vehicle/atmosphere";
import { createGlassMaterial, createPaintMaterial } from "./vehicle/bodyMaterials";
import { applyCameraVisibility } from "./vehicle/cameraVisibility";
import { buildCar } from "./vehicle/buildCar";
import { cameraModeLabel } from "./vehicle/cameraLabels";
import { createContactShadow } from "./vehicle/contactShadow";
import { computeSpeedoMaxKph, computeTachMaxRpm, updateGaugeDials } from "./vehicle/gauges";
import { DetailedCarLoader } from "./vehicle/importedCar";
import { applyRenderSettings } from "./vehicle/renderSettings";
import { configureVehicleScene } from "./vehicle/sceneSetup";
import {
    updateGauges,
    updateGearLever,
    updateHandbrake,
    updateLights,
    updatePedals,
    updateWheelPose,
    updateWipers,
} from "./vehicle/rigUpdates";
import { TelemetryScreen } from "./vehicle/telemetryScreen";
import { createTrafficSystems } from "./vehicle/traffic";
import type { PedalVisual, VehicleBuildDeps, WheelVisual } from "./vehicle/types";
import { applyWorldMode } from "./vehicle/worldMode";
import { computeWorldDiagnostics, type WorldDiagnostics } from "./vehicle/worldDiagnostics";

export class VehicleRenderer {
    readonly engine: AbstractEngine;
    readonly scene: Scene;
    readonly environment: EnvironmentBuilder;
    readonly cockpit: CockpitController;
    readonly worldStreamer: WorldStreamer | null;
    readonly cityStreamer: CityStreamer;
    private trafficSystem: CityTrafficSystem | null = null;
    private pedestrianSystem: PedestrianSystem | null = null;
    private trafficRenderer: TrafficRenderer | null = null;
    private worldMode: "legacy" | "endless" | "city" = "legacy";
    private drawDistanceM = 1400;
    private speedoMaxKph: number;
    private adaptiveLevel = 0;
    private lastSettings: UserSettings;
    private effects: RenderEffects | null = null;
    private motionBlur: MotionBlurPostProcess | null = null;
    private readonly carRoot: TransformNode;
    private readonly exteriorCabin: TransformNode;
    private readonly cockpitGroup: TransformNode;
    private readonly exteriorMeshes: AbstractMesh[] = [];
    private readonly wheels: WheelVisual[] = [];
    private readonly detailedCar: DetailedCarLoader;
    private carModelId = DEFAULT_CAR_MODEL_ID;
    private carPaintColor = resolveCarModel(DEFAULT_CAR_MODEL_ID).defaultPaint;
    private cockpitLight: PointLight | null = null;
    private steeringSpinNode: TransformNode | null = null;
    private tachNeedleNode: TransformNode | null = null;
    private speedNeedleNode: TransformNode | null = null;
    private speedDialMaterial: StandardMaterial | null = null;
    private tachDialMaterial: StandardMaterial | null = null;
    private tachMaxRpm = 8000;
    private readonly leverArm: Mesh;
    private readonly leverKnob: Mesh;
    private readonly leverBase = new Vector3(0.03, 0.48, -0.08);
    private handbrakePivot: TransformNode | null = null;
    private readonly pedalMeshes: PedalVisual[] = [];
    private readonly headlightSpots: SpotLight[] = [];
    private readonly headlightMaterial: StandardMaterial;
    private readonly brakeLightMaterial: StandardMaterial;
    private readonly reverseLightMaterial: StandardMaterial;
    private readonly wiperPivot: TransformNode;
    private readonly paintMaterial: PBRMaterial;
    private readonly glassMaterial: PBRMaterial;
    private wiperTime = 0;
    private headlightsOn = false;
    private wipersMode = 0;
    private disposed = false;
    private readonly resizeHandler: () => void;
    private lastCameraMode: CameraMode = "cockpit";
    private readonly telemetry: TelemetryScreen;
    private screenDrawTimer = 1;
    private wetSurface = false;
    private atmosphereSkyLevel = 1;
    readonly renderBackend: RenderBackend;

    constructor(
        private readonly canvas: HTMLCanvasElement,
        private config: VehicleConfig,
        road: RoadContactProvider,
        settings: UserSettings,
        world: WorldGenerator | undefined,
        engineBundle: RenderEngineBundle,
    ) {
        this.lastSettings = settings;
        this.renderBackend = engineBundle.backend;
        this.speedoMaxKph = computeSpeedoMaxKph(config, 1.15, 500);
        this.tachMaxRpm = computeTachMaxRpm(config);
        this.engine = engineBundle.engine;
        this.scene = new Scene(this.engine);
        configureVehicleScene(this.scene, () => this.atmosphereSkyLevel);

        this.environment = new EnvironmentBuilder(this.scene, road);
        this.worldStreamer = world
            ? new WorldStreamer(this.scene, world, this.environment.shadows)
            : null;
        this.cityStreamer = new CityStreamer(
            this.scene,
            this.environment.shadows,
            this.worldStreamer?.sharedMaterials,
        );
        this.trafficRenderer = new TrafficRenderer(this.scene);
        this.resetTraffic(1101);
        this.setWorldMode("legacy");
        this.carRoot = new TransformNode("car-root", this.scene);
        this.exteriorCabin = new TransformNode("exterior-cabin", this.scene);
        this.exteriorCabin.parent = this.carRoot;
        this.cockpitGroup = new TransformNode("cockpit-interior", this.scene);
        this.cockpitGroup.parent = this.carRoot;

        this.paintMaterial = createPaintMaterial(this.scene);
        this.glassMaterial = createGlassMaterial(this.scene);
        this.headlightMaterial = new StandardMaterial("headlight-emissive", this.scene);
        this.headlightMaterial.emissiveColor = new Color3(1, 0.9, 0.72);
        this.headlightMaterial.diffuseColor = new Color3(0.1, 0.1, 0.1);
        this.brakeLightMaterial = new StandardMaterial("brake-emissive", this.scene);
        this.brakeLightMaterial.emissiveColor = new Color3(0.5, 0.02, 0.02);
        this.brakeLightMaterial.diffuseColor = new Color3(0.15, 0.01, 0.01);
        this.reverseLightMaterial = new StandardMaterial("reverse-emissive", this.scene);
        this.reverseLightMaterial.emissiveColor = new Color3(0.6, 0.6, 0.55);
        this.reverseLightMaterial.diffuseColor = new Color3(0.1, 0.1, 0.1);

        this.telemetry = new TelemetryScreen(this.scene, config.engine.redlineRpm);
        const buildDeps: VehicleBuildDeps = {
            scene: this.scene,
            config: this.config,
            carRoot: this.carRoot,
            exteriorCabin: this.exteriorCabin,
            cockpitGroup: this.cockpitGroup,
            shadows: this.environment.shadows,
        };
        const cockpitBuild = buildCar(buildDeps, {
            paintMaterial: this.paintMaterial,
            glassMaterial: this.glassMaterial,
            headlightMaterial: this.headlightMaterial,
            brakeLightMaterial: this.brakeLightMaterial,
            reverseLightMaterial: this.reverseLightMaterial,
            wheels: this.wheels,
            headlightSpots: this.headlightSpots,
            leverBase: this.leverBase,
            speedoMaxKph: this.speedoMaxKph,
            tachMaxRpm: this.tachMaxRpm,
            telemetry: this.telemetry,
        });
        this.tachDialMaterial = cockpitBuild.tachDialMaterial;
        this.speedDialMaterial = cockpitBuild.speedDialMaterial;
        this.tachNeedleNode = cockpitBuild.tachNeedleNode;
        this.speedNeedleNode = cockpitBuild.speedNeedleNode;
        this.steeringSpinNode = cockpitBuild.steeringSpinNode;
        this.handbrakePivot = cockpitBuild.handbrakePivot;
        this.cockpitLight = cockpitBuild.cockpitLight;
        this.pedalMeshes.push(...cockpitBuild.pedalMeshes);
        createContactShadow(this.scene, this.carRoot);
        this.environment.sun.excludedMeshes = this.cockpitGroup.getChildMeshes();
        this.detailedCar = new DetailedCarLoader({
            scene: this.scene,
            carRoot: this.carRoot,
            exteriorCabin: this.exteriorCabin,
            exteriorMeshes: this.exteriorMeshes,
            shadows: this.environment.shadows,
            isDisposed: () => this.disposed,
            getCameraMode: () => this.lastCameraMode,
            onLoadFailed: () => this.setCameraMode(this.lastCameraMode),
        });
        this.detailedCar.load(resolveCarModel(this.carModelId), this.carPaintColor);
        const cockpitMeshes = new Set(this.cockpitGroup.getChildMeshes());
        for (const mesh of this.carRoot.getChildMeshes()) {
            if (!cockpitMeshes.has(mesh)) this.exteriorMeshes.push(mesh);
        }
        this.leverArm = this.scene.getMeshByName("gear-lever-arm") as Mesh;
        this.leverKnob = this.scene.getMeshByName("gear-knob") as Mesh;
        this.wiperPivot = this.scene.getTransformNodeByName("wiper-pivot") as TransformNode;

        this.cockpit = new CockpitController(this.scene, this.carRoot, this.config);
        this.effects = new RenderEffects(this.scene, this.cockpit.camera, this.renderBackend);
        this.applySettings(settings);
        this.setCameraMode("cockpit");
        this.resizeHandler = () => this.engine.resize();
        window.addEventListener("resize", this.resizeHandler);
    }

    get cameraMode(): CameraMode {
        return this.lastCameraMode;
    }

    get cameraModeLabel(): string {
        return cameraModeLabel(this.lastCameraMode);
    }

    applyMapAtmosphere(mapId: string, theme?: string): void {
        const { skyLevel, wet } = applySceneAtmosphere(this.scene, mapId, theme);
        this.atmosphereSkyLevel = skyLevel;
        this.wetSurface = wet;
        tuneRoadSurface(this.scene, wet);
    }

    applySettings(settings: UserSettings): void {
        this.lastSettings = settings;
        this.motionBlur = applyRenderSettings(
            {
                engine: this.engine,
                scene: this.scene,
                effects: this.effects,
                motionBlur: this.motionBlur,
                cityStreamer: this.cityStreamer,
                cockpit: this.cockpit,
                adaptiveLevel: this.adaptiveLevel,
                wetSurface: this.wetSurface,
            },
            settings,
        );
    }

    setAdaptiveLevel(level: number): void {
        const clamped = Math.max(0, Math.min(2, level));
        if (clamped === this.adaptiveLevel) return;
        this.adaptiveLevel = clamped;
        this.applySettings(this.lastSettings);
    }

    get adaptiveQualityLevel(): number {
        return this.adaptiveLevel;
    }

    get activeWorldMode(): "legacy" | "endless" | "city" {
        return this.worldMode;
    }

    get activeChunks(): number {
        return this.worldMode === "city"
            ? this.cityStreamer.activeChunks
            : (this.worldStreamer?.activeChunks ?? 0);
    }

    get worldDiagnostics(): WorldDiagnostics {
        return computeWorldDiagnostics(
            this.scene,
            this.worldMode,
            this.cityStreamer,
            this.worldStreamer,
        );
    }

    setWorldMode(mode: "legacy" | "endless" | "city"): void {
        this.worldMode = mode;
        applyWorldMode(
            this.environment,
            this.worldStreamer,
            this.cityStreamer,
            this.trafficRenderer,
            this.scene,
            mode,
        );
    }

    setCitySeed(seed: number): void {
        this.cityStreamer?.setSeed(seed);
        this.resetTraffic(seed);
    }

    private resetTraffic(seed: number): void {
        const systems = createTrafficSystems(seed, this.lastSettings.quality);
        this.trafficSystem = systems.trafficSystem;
        this.pedestrianSystem = systems.pedestrianSystem;
    }

    setDrawDistance(distanceM: number): void {
        this.drawDistanceM = Math.max(500, Math.min(3000, distanceM));
    }

    setWorld(world: WorldGenerator | null): void {
        this.worldStreamer?.setWorld(world);
    }

    cycleCamera(): CameraMode {
        const mode = this.cockpit.cycle();
        this.setCameraMode(mode);
        return mode;
    }

    showcaseCamera(): CameraMode {
        this.cockpit.setMode("exterior");
        this.setCameraMode("exterior");
        this.cockpit.setShowcase(true);
        return "exterior";
    }

    focusCockpit(): CameraMode {
        this.cockpit.setMode("cockpit");
        this.setCameraMode("cockpit");
        return "cockpit";
    }

    recenterView(): void {
        this.cockpit.recenter();
    }

    addLook(deltaYaw: number, deltaPitch: number): void {
        this.cockpit.addLook(deltaYaw, deltaPitch);
    }

    setHeadlights(on: boolean): void {
        this.headlightsOn = on;
    }

    get headlights(): boolean {
        return this.headlightsOn;
    }

    get carModel(): string {
        return this.carModelId;
    }

    get speedometerMaxKph(): number {
        return this.speedoMaxKph;
    }

    setConfig(config: VehicleConfig): void {
        this.config = config;
        this.speedoMaxKph = computeSpeedoMaxKph(config, 1.1, 200);
        this.tachMaxRpm = computeTachMaxRpm(config);
        updateGaugeDials(
            this.scene,
            { speed: this.speedDialMaterial, tach: this.tachDialMaterial },
            config,
            this.speedoMaxKph,
            this.tachMaxRpm,
        );
    }

    setCarModel(modelId: string, paintColor?: string): void {
        const model = resolveCarModel(modelId);
        const nextPaint = paintColor ?? this.carPaintColor;
        const paintChanged = nextPaint.toLowerCase() !== this.carPaintColor.toLowerCase();
        this.carModelId = model.id;
        this.carPaintColor = nextPaint;
        if (this.detailedCar.usingImportedCar && model.id === this.detailedCar.importedModelId) {
            if (paintChanged) this.detailedCar.applyPaintColor(this.carPaintColor);
            return;
        }
        this.detailedCar.load(model, this.carPaintColor);
    }

    setWipers(mode: number): void {
        this.wipersMode = ((mode % 3) + 3) % 3;
    }

    get wipers(): number {
        return this.wipersMode;
    }

    sync(state: VehicleRenderState, dt: number): void {
        const pose = state.pose;
        this.carRoot.position.set(pose.y, pose.z + 0.015, pose.x);
        this.carRoot.rotationQuaternion = Quaternion.RotationYawPitchRoll(
            pose.heading,
            -pose.pitch,
            -pose.roll,
        );
        this.carRoot.computeWorldMatrix(true);
        if (this.worldMode === "city") {
            this.cityStreamer.update(pose.x, pose.y, Math.min(this.drawDistanceM, 640));
            const playerPose = { x: pose.x, y: pose.y };
            const trafficDt = Math.min(Math.max(dt, 0), 0.1);
            const vehicles = this.trafficSystem?.update(trafficDt, playerPose) ?? [];
            const pedestrians = this.pedestrianSystem?.update(trafficDt, playerPose) ?? [];
            this.trafficRenderer?.update(vehicles, pedestrians, playerPose, trafficDt);
        } else {
            this.worldStreamer?.update(
                { x: pose.x, y: pose.y },
                state.speedMps,
                this.worldMode === "endless" ? this.drawDistanceM : 0,
            );
        }

        updateWheelPose(this.wheels, this.detailedCar.importedWheels, state, dt);
        updateGauges(
            this.steeringSpinNode,
            this.tachNeedleNode,
            this.speedNeedleNode,
            this.tachMaxRpm,
            this.speedoMaxKph,
            state,
        );
        updateGearLever(this.leverArm, this.leverKnob, this.leverBase, state);
        updateHandbrake(this.handbrakePivot, state);
        updatePedals(this.pedalMeshes, state);
        updateLights(
            this.carRoot,
            this.config,
            this.headlightSpots,
            this.headlightsOn,
            this.lastCameraMode,
            this.headlightMaterial,
            this.brakeLightMaterial,
            this.reverseLightMaterial,
            state,
        );
        this.wiperTime = updateWipers(this.wiperPivot, this.wipersMode, this.wiperTime, dt);
        this.screenDrawTimer += dt;
        if (this.screenDrawTimer >= 0.08) {
            this.screenDrawTimer = 0;
            this.telemetry.draw(state, this.config.engine.redlineRpm);
        }

        this.cockpit.update(state, dt);
        const mode = this.cockpit.mode;
        if (mode !== this.lastCameraMode) this.setCameraMode(mode);
    }

    render(): void {
        this.scene.render();
    }

    getFps(): number {
        return this.engine.getFps();
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        window.removeEventListener("resize", this.resizeHandler);
        this.worldStreamer?.dispose();
        this.cityStreamer?.dispose();
        this.trafficRenderer?.dispose();
        this.effects?.dispose();
        this.effects = null;
        this.cockpit.dispose();
        this.scene.dispose();
        this.engine.dispose();
    }

    private setCameraMode(mode: CameraMode): void {
        this.lastCameraMode = mode;
        applyCameraVisibility(
            this.detailedCar,
            this.cockpitGroup,
            this.cockpitLight,
            this.exteriorCabin,
            this.exteriorMeshes,
            this.headlightSpots,
            this.headlightsOn,
            mode,
        );
    }
}
