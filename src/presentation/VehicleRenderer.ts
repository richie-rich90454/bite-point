import "@babylonjs/loaders/glTF/glTFFileLoader";
import "@babylonjs/loaders/glTF/2.0/glTFLoader";
import {
    AbstractEngine,
    AbstractMesh,
    Color3,
    Color4,
    CreateBox,
    CreateCylinder,
    CreateGround,
    CreatePlane,
    CreateRibbon,
    CreateSphere,
    CreateTorus,
    DirectionalLight,
    DynamicTexture,
    HemisphericLight,
    ImportMeshAsync,
    MotionBlurPostProcess,
    Mesh,
    PBRMaterial,
    PointLight,
    Quaternion,
    Scene,
    SpotLight,
    StandardMaterial,
    Texture,
    TransformNode,
    Vector3,
    VertexData,
} from "./babylon";
import type { RenderBackend, RenderEngineBundle } from "./EngineFactory";
import type { VehicleConfig } from "../simulation/config/VehicleConfig";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import type { RoadContactProvider } from "../simulation/road/RoadContactProvider";
import type { WorldGenerator } from "../simulation/world/WorldGenerator";
import type { UserSettings } from "../settings/SettingsRepository";
import { DEFAULT_CAR_MODEL_ID, resolveCarModel, type CarModelDefinition } from "./CarModels";
import { CockpitController, type CameraMode } from "./CockpitController";
import { RenderEffects } from "./RenderEffects";
import { getAtmospherePreset } from "./world/MapAtmosphere";
import { EnvironmentBuilder } from "./EnvironmentBuilder";
import { WorldStreamer } from "./WorldStreamer";
import { CityStreamer } from "./world/CityStreamer";
import { CityTrafficSystem } from "../traffic/CityTrafficSystem";
import { PedestrianSystem } from "../traffic/PedestrianSystem";
import { TrafficRenderer } from "./world/TrafficRenderer";

interface WheelVisual {
    root: TransformNode;
    spin: TransformNode;
    angle: number;
}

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
    private importedCar: TransformNode | null = null;
    private importedWheels: Array<{
        spin: TransformNode;
        steer: TransformNode | null;
        angle: number;
    } | null> = [];
    private readonly importedPaintMaterials: PBRMaterial[] = [];
    private carModelId = DEFAULT_CAR_MODEL_ID;
    private importedModelId: string | null = null;
    private carPaintColor = resolveCarModel(DEFAULT_CAR_MODEL_ID).defaultPaint;
    private carLoadToken = 0;
    private usingImportedCar = false;
    private carAssetPending = true;
    private cockpitLight: PointLight | null = null;
    private readonly cockpitLights: PointLight[] = [];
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
    private readonly pedalMeshes: { mesh: Mesh; baseY: number; baseRotation: number }[] = [];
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
    private cockpitScreenTexture: DynamicTexture | null = null;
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
        const topGear = config.gearRatios[config.gearRatios.length - 1] ?? 1;
        const wheelCircumference = 2 * Math.PI * config.wheelRadiusM;
        const redlineSpeedKph =
            (config.engine.redlineRpm / 60) *
            (wheelCircumference / (topGear * config.finalDriveRatio)) *
            3.6;
        this.speedoMaxKph = Math.max(
            500,
            Math.min(1500, Math.ceil((redlineSpeedKph * 1.15) / 20) * 20),
        );
        this.tachMaxRpm = Math.ceil((config.engine.redlineRpm * 1.15) / 1000) * 1000;
        this.engine = engineBundle.engine;
        this.scene = new Scene(this.engine);
        this.scene.clearColor = Color4.FromHexString("#b6c9d6ff");
        this.scene.ambientColor = new Color3(0.26, 0.28, 0.31);
        this.scene.fogMode = Scene.FOGMODE_EXP2;
        this.scene.fogDensity = 0.00072;
        this.scene.fogColor = new Color3(0.72, 0.79, 0.85);
        const imageProcessing = this.scene.imageProcessingConfiguration;
        imageProcessing.toneMappingEnabled = true;
        imageProcessing.toneMappingType = 1;
        imageProcessing.exposure = 1.04;
        imageProcessing.contrast = 1.14;
        imageProcessing.vignetteEnabled = true;
        imageProcessing.vignetteWeight = 2.1;
        imageProcessing.vignetteStretch = 0.25;
        imageProcessing.vignetteColor = new Color4(0.015, 0.02, 0.03, 1);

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

        this.paintMaterial = this.createPaintMaterial();
        this.glassMaterial = this.createGlassMaterial();
        this.headlightMaterial = new StandardMaterial("headlight-emissive", this.scene);
        this.headlightMaterial.emissiveColor = new Color3(1, 0.9, 0.72);
        this.headlightMaterial.diffuseColor = new Color3(0.1, 0.1, 0.1);
        this.brakeLightMaterial = new StandardMaterial("brake-emissive", this.scene);
        this.brakeLightMaterial.emissiveColor = new Color3(0.5, 0.02, 0.02);
        this.brakeLightMaterial.diffuseColor = new Color3(0.15, 0.01, 0.01);
        this.reverseLightMaterial = new StandardMaterial("reverse-emissive", this.scene);
        this.reverseLightMaterial.emissiveColor = new Color3(0.6, 0.6, 0.55);
        this.reverseLightMaterial.diffuseColor = new Color3(0.1, 0.1, 0.1);

        this.buildCar();
        this.createContactShadow();
        this.environment.sun.excludedMeshes = this.cockpitGroup.getChildMeshes();
        this.loadDetailedCar(resolveCarModel(this.carModelId));
        const cockpitMeshes = new Set(this.cockpitGroup.getChildMeshes());
        for (const mesh of this.carRoot.getChildMeshes()) {
            if (!cockpitMeshes.has(mesh)) this.exteriorMeshes.push(mesh);
        }
        this.leverArm = this.scene.getMeshByName("gear-lever-arm") as Mesh;
        this.leverKnob = this.scene.getMeshByName("gear-knob") as Mesh;
        this.wiperPivot = this.scene.getTransformNodeByName("wiper-pivot") as TransformNode;

        this.cockpit = new CockpitController(this.scene, this.carRoot, this.config);
        this.effects = new RenderEffects(this.scene, this.cockpit.camera, this.renderBackend);
        this.scene.onReadyObservable.addOnce(() => {
            const material = this.scene.getMaterialByName("photographic-sky-material") as {
                reflectionTexture?: Texture | null;
            } | null;
            if (material?.reflectionTexture) {
                material.reflectionTexture.level = this.atmosphereSkyLevel;
            }
        });
        this.applySettings(settings);
        this.setCameraMode("cockpit");
        this.resizeHandler = () => this.engine.resize();
        window.addEventListener("resize", this.resizeHandler);
    }

    get cameraMode(): CameraMode {
        return this.lastCameraMode;
    }

    get cameraModeLabel(): string {
        return this.lastCameraMode === "cockpit"
            ? "Cockpit"
            : this.lastCameraMode === "hood"
              ? "Hood"
              : "Exterior";
    }

    applyMapAtmosphere(mapId: string, theme?: string): void {
        const preset = getAtmospherePreset(mapId, theme);
        this.scene.clearColor = Color4.FromHexString(preset.clearColor);
        this.scene.fogMode = Scene.FOGMODE_EXP2;
        this.scene.fogDensity = preset.fogDensity;
        this.scene.fogColor = Color3.FromHexString(preset.fogColor);
        this.scene.environmentIntensity = preset.environmentIntensity;
        const sun = this.scene.getLightByName("sun") as DirectionalLight | null;
        if (sun) {
            sun.direction.set(...preset.sunDirection);
            sun.diffuse = Color3.FromHexString(preset.sunColor);
            sun.specular = Color3.FromHexString(preset.sunColor);
            sun.intensity = preset.sunIntensity;
        }
        const ambient = this.scene.getLightByName("sky-light") as HemisphericLight | null;
        if (ambient) {
            ambient.diffuse = Color3.FromHexString(preset.ambientColor);
            ambient.groundColor = Color3.FromHexString(preset.ambientGround);
            ambient.intensity = preset.ambientIntensity;
        }
        const imageProcessing = this.scene.imageProcessingConfiguration;
        imageProcessing.exposure = preset.exposure;
        imageProcessing.contrast = preset.contrast;
        imageProcessing.vignetteWeight = preset.vignetteWeight;
        const skyMaterial = this.scene.getMaterialByName("photographic-sky-material") as {
            reflectionTexture?: Texture | null;
        } | null;
        this.atmosphereSkyLevel = preset.skyLevel;
        if (skyMaterial?.reflectionTexture) {
            skyMaterial.reflectionTexture.level = preset.skyLevel;
        }
        this.wetSurface = mapId === "city-center" || mapId === "bridge-crossing";
        this.tuneRoadSurface(this.wetSurface);
    }

    private tuneRoadSurface(wet: boolean): void {
        for (const name of ["city-road-aligned", "endless-asphalt", "training-asphalt"]) {
            const material = this.scene.getMaterialByName(name);
            if (!(material instanceof PBRMaterial)) continue;
            material.roughness = wet ? 0.48 : 0.94;
            material.metallic = wet ? 0.14 : 0.03;
            material.environmentIntensity = wet ? 1.35 : 1.0;
        }
    }

    applySettings(settings: UserSettings): void {
        this.lastSettings = settings;
        const adaptiveScale = this.adaptiveLevel === 0 ? 1 : this.adaptiveLevel === 1 ? 0.82 : 0.65;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        this.engine.setHardwareScalingLevel(
            1 / (pixelRatio * settings.renderScale * adaptiveScale),
        );
        this.scene.shadowsEnabled = settings.shadows && this.adaptiveLevel < 2;
        this.effects?.apply(settings, this.adaptiveLevel);
        this.tuneRoadSurface(this.wetSurface);
        this.cityStreamer.setDetailLevel(settings.quality === "low" ? 0 : 1);
        this.applyMotionBlur(
            settings.motionBlur && settings.quality !== "low" && this.adaptiveLevel < 2,
        );
        const anisotropy =
            settings.textureQuality === "low" ? 2 : settings.textureQuality === "medium" ? 4 : 8;
        for (const texture of this.scene.textures) {
            texture.anisotropicFilteringLevel = anisotropy;
        }
        this.cockpit.setFov(settings.fovDegrees);
        this.cockpit.setShake(settings.cameraShake);
    }

    private applyMotionBlur(enabled: boolean): void {
        if (enabled && !this.motionBlur) {
            this.motionBlur = new MotionBlurPostProcess(
                "speed-motion-blur",
                this.scene,
                1,
                this.cockpit.camera,
            );
            this.motionBlur.motionStrength = 0.35;
            this.motionBlur.motionBlurSamples = 12;
        } else if (!enabled && this.motionBlur) {
            this.motionBlur.dispose();
            this.motionBlur = null;
        }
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

    get worldDiagnostics(): {
        material: string | null;
        albedo: string | null;
        albedoReady: boolean;
        textures: number;
        chunks: number;
        roadMaterial: string | null;
        terrainMaterial: string | null;
        roadVertices: number;
        terrainVertices: number;
    } {
        if (this.worldMode === "city") {
            const material = this.scene.getMaterialByName(
                "city-road-aligned",
            ) as PBRMaterial | null;
            const albedo = material?.albedoTexture ?? null;
            return {
                material: material?.name ?? null,
                albedo: albedo?.name ?? null,
                albedoReady: albedo?.isReady() ?? false,
                textures: this.scene.textures.length,
                chunks: this.cityStreamer.activeChunks,
                roadMaterial: material?.name ?? null,
                terrainMaterial: this.scene.getMaterialByName("city-ground")?.name ?? null,
                roadVertices: 0,
                terrainVertices: 0,
            };
        }
        const material = this.scene.getMaterialByName("endless-asphalt") as PBRMaterial | null;
        const albedo = material?.albedoTexture ?? null;
        const road = this.scene.getMeshByName("endless-road");
        const terrain = this.scene.getMeshByName("endless-terrain");
        return {
            material: material?.name ?? null,
            albedo: albedo?.name ?? null,
            albedoReady: albedo?.isReady() ?? false,
            textures: this.scene.textures.length,
            chunks: this.worldStreamer?.activeChunks ?? 0,
            roadMaterial: road?.material?.name ?? null,
            terrainMaterial: terrain?.material?.name ?? null,
            roadVertices: road?.getTotalVertices() ?? 0,
            terrainVertices: terrain?.getTotalVertices() ?? 0,
        };
    }

    setWorldMode(mode: "legacy" | "endless" | "city"): void {
        this.worldMode = mode;
        this.environment.setLegacyMode(mode === "legacy");
        this.worldStreamer?.setEnabled(mode === "endless");
        this.cityStreamer?.setEnabled(mode === "city");
        this.trafficRenderer?.setEnabled(mode === "city");
        if (mode === "legacy") {
            this.scene.fogColor.set(0.72, 0.8, 0.86);
            this.scene.fogDensity = 0.00085;
        }
    }

    setCitySeed(seed: number): void {
        this.cityStreamer?.setSeed(seed);
        this.resetTraffic(seed);
    }

    private resetTraffic(seed: number): void {
        const low = this.lastSettings.quality === "low";
        const medium = this.lastSettings.quality === "medium";
        this.trafficSystem = new CityTrafficSystem({
            seed,
            maxVehicles: low ? 6 : medium ? 9 : 12,
            spawnMinRadius: 40,
            spawnRadius: low ? 95 : medium ? 120 : 140,
            despawnRadius: low ? 130 : medium ? 155 : 180,
        });
        this.pedestrianSystem = new PedestrianSystem({
            seed: seed ^ 0x5f3759df,
            maxPedestrians: low ? 8 : medium ? 12 : 16,
            spawnMinRadius: 24,
            spawnRadius: low ? 70 : medium ? 90 : 105,
            despawnRadius: low ? 100 : medium ? 120 : 140,
        });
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
        const topGear = config.gearRatios[config.gearRatios.length - 1] ?? 1;
        const wheelCircumference = 2 * Math.PI * config.wheelRadiusM;
        const redlineSpeedKph =
            (config.engine.redlineRpm / 60) *
            (wheelCircumference / (topGear * config.finalDriveRatio)) *
            3.6;
        this.speedoMaxKph = Math.max(
            200,
            Math.min(1500, Math.ceil((redlineSpeedKph * 1.1) / 20) * 20),
        );
        if (this.speedDialMaterial) {
            const previous = this.speedDialMaterial.diffuseTexture;
            const texture = this.createDialTexture(
                "gauge-speed-texture",
                this.speedoMaxKph,
                "km/h",
                0.82,
            );
            this.speedDialMaterial.diffuseTexture = texture;
            this.speedDialMaterial.emissiveTexture = texture;
            if (previous instanceof DynamicTexture && previous !== texture) previous.dispose();
        }
        this.tachMaxRpm = Math.ceil((config.engine.redlineRpm * 1.15) / 1000) * 1000;
        if (this.tachDialMaterial) {
            const previous = this.tachDialMaterial.diffuseTexture;
            const texture = this.createDialTexture(
                "gauge-tach-texture",
                this.tachMaxRpm / 1000,
                "rpm x1000",
                Math.min(0.95, config.engine.redlineRpm / this.tachMaxRpm),
            );
            this.tachDialMaterial.diffuseTexture = texture;
            this.tachDialMaterial.emissiveTexture = texture;
            if (previous instanceof DynamicTexture && previous !== texture) previous.dispose();
        }
    }

    setCarModel(modelId: string, paintColor?: string): void {
        const model = resolveCarModel(modelId);
        const nextPaint = paintColor ?? this.carPaintColor;
        const paintChanged = nextPaint.toLowerCase() !== this.carPaintColor.toLowerCase();
        this.carModelId = model.id;
        this.carPaintColor = nextPaint;
        if (this.usingImportedCar && model.id === this.importedModelId) {
            if (paintChanged) this.applyPaintColor();
            return;
        }
        this.loadDetailedCar(model);
    }

    private applyPaintColor(): void {
        const color = Color3.FromHexString(this.carPaintColor).toLinearSpace();
        for (const material of this.importedPaintMaterials) {
            material.albedoColor = color;
        }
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

        for (let index = 0; index < this.wheels.length; index += 1) {
            const wheel = this.wheels[index]!;
            const wheelState = state.wheels[index]!;
            wheel.root.rotation.y = wheelState.steerAngleRad;
            wheel.angle += wheelState.omega * dt;
            wheel.spin.rotation.x = wheel.angle;
        }
        for (let index = 0; index < this.importedWheels.length; index += 1) {
            const wheel = this.importedWheels[index];
            if (!wheel) continue;
            const wheelState = state.wheels[index]!;
            if (wheel.steer) wheel.steer.rotation.y = wheelState.steerAngleRad;
            wheel.angle += wheelState.omega * dt;
            wheel.spin.rotation.x = wheel.angle;
        }

        if (this.steeringSpinNode) {
            this.steeringSpinNode.rotation.z = -state.steeringWheelAngleRad;
        }
        if (this.tachNeedleNode) {
            const rpmFraction = Math.min(1, state.rpm / this.tachMaxRpm);
            this.tachNeedleNode.rotation.z = 2.4 - rpmFraction * 4.8;
        }
        if (this.speedNeedleNode) {
            const speedFraction = Math.min(1, state.speedKph / this.speedoMaxKph);
            this.speedNeedleNode.rotation.z = 2.4 - speedFraction * 4.8;
        }

        this.updateGearLever(state);
        this.updateHandbrake(state);
        this.updatePedals(state);
        this.updateLights(state);
        this.updateWipers(dt);
        this.screenDrawTimer += dt;
        if (this.screenDrawTimer >= 0.08) {
            this.screenDrawTimer = 0;
            this.drawCockpitScreen(state);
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
        const showExterior = mode !== "cockpit";
        for (const light of this.headlightSpots)
            light.setEnabled(showExterior && this.headlightsOn);
        this.cockpitGroup.setEnabled(!showExterior);
        if (this.cockpitLight) this.cockpitLight.setEnabled(!showExterior);
        for (const light of this.cockpitLights) light.setEnabled(!showExterior);
        if (this.usingImportedCar) {
            this.importedCar?.setEnabled(showExterior);
            this.exteriorCabin.setEnabled(false);
            for (const mesh of this.exteriorMeshes) mesh.setEnabled(false);
            return;
        }
        if (this.carAssetPending) {
            // Keep the procedural model visible while the detailed model streams in.
            this.exteriorCabin.setEnabled(showExterior);
            for (const mesh of this.exteriorMeshes) mesh.setEnabled(showExterior);
            return;
        }
        this.exteriorCabin.setEnabled(showExterior);
        for (const mesh of this.exteriorMeshes) mesh.setEnabled(showExterior);
    }

    private createContactShadow(): void {
        const texture = new DynamicTexture(
            "car-contact-shadow-tex",
            { width: 128, height: 128 },
            this.scene,
            false,
        );
        const context = texture.getContext() as CanvasRenderingContext2D;
        context.fillStyle = "black";
        context.fillRect(0, 0, 128, 128);
        const gradient = context.createRadialGradient(64, 64, 10, 64, 64, 62);
        gradient.addColorStop(0, "rgba(255,255,255,0.95)");
        gradient.addColorStop(0.62, "rgba(255,255,255,0.55)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 128, 128);
        texture.hasAlpha = false;
        texture.getAlphaFromRGB = true;
        texture.update();
        const material = new StandardMaterial("car-contact-shadow-material", this.scene);
        material.diffuseColor = new Color3(0, 0, 0);
        material.specularColor = new Color3(0, 0, 0);
        material.disableLighting = true;
        material.opacityTexture = texture;
        material.opacityTexture.level = 0.85;
        const shadow = CreateGround(
            "car-contact-shadow",
            { width: 2.9, height: 5.8, subdivisions: 1 },
            this.scene,
        );
        shadow.parent = this.carRoot;
        shadow.position.y = 0.035;
        shadow.material = material;
        shadow.isPickable = false;
    }

    private createPaintMaterial(): PBRMaterial {
        const material = new PBRMaterial("paint", this.scene);
        material.albedoColor = Color3.FromHexString("#2e373e");
        material.metallic = 0.78;
        material.roughness = 0.2;
        material.clearCoat.isEnabled = true;
        material.clearCoat.intensity = 1;
        material.clearCoat.roughness = 0.035;
        material.clearCoat.indexOfRefraction = 1.52;
        material.environmentIntensity = 1.2;
        material.backFaceCulling = false;
        return material;
    }

    private createGlassMaterial(): PBRMaterial {
        const material = new PBRMaterial("glass", this.scene);
        material.albedoColor = new Color3(0.009, 0.014, 0.018);
        material.metallic = 0.12;
        material.roughness = 0.03;
        material.alpha = 0.42;
        material.indexOfRefraction = 1.5;
        material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
        material.environmentIntensity = 1.55;
        material.backFaceCulling = false;
        return material;
    }

    private material(name: string, color: string, metallic = 0.1, roughness = 0.7): PBRMaterial {
        const material = new PBRMaterial(name, this.scene);
        material.albedoColor = Color3.FromHexString(color);
        material.metallic = metallic;
        material.roughness = roughness;
        return material;
    }

    private buildCar(): void {
        const trim = this.material("trim", "#202326", 0.18, 0.6);
        const rubber = this.material("rubber", "#0b0c0d", 0.02, 0.92);
        const chrome = this.material("chrome", "#c3c8cc", 1, 0.14);
        const interior = this.material("interior", "#171a1c", 0.04, 0.72);
        const carpet = this.material("carpet", "#0f1113", 0, 0.95);
        const seatMaterial = this.material("seat", "#22262a", 0.02, 0.8);
        const rim = this.material("rim", "#aab0b5", 0.92, 0.18);
        rim.clearCoat.isEnabled = true;
        rim.clearCoat.intensity = 0.6;
        rim.clearCoat.roughness = 0.06;
        // PBR albedo is linear: scale the authored sRGB hexes down to real interior values.
        trim.albedoColor.scaleInPlace(0.24);
        interior.albedoColor.scaleInPlace(0.4);
        carpet.albedoColor.scaleInPlace(0.4);
        seatMaterial.albedoColor.scaleInPlace(0.3);
        rubber.albedoColor.scaleInPlace(0.2);
        seatMaterial.emissiveColor = new Color3(0.01, 0.011, 0.012);
        trim.environmentIntensity = 0.55;
        interior.environmentIntensity = 0.35;
        carpet.environmentIntensity = 0.3;
        seatMaterial.environmentIntensity = 0.45;
        chrome.environmentIntensity = 1.25;
        rim.environmentIntensity = 1.25;
        rubber.environmentIntensity = 0.4;
        for (const material of [trim, chrome, interior, carpet, seatMaterial, rim, rubber]) {
            material.maxSimultaneousLights = 8;
        }

        const halfWidth = this.config.trackM / 2;
        const frontAxle = this.config.wheelbaseM * (1 - this.config.frontWeightBias);
        const rearAxle = -this.config.wheelbaseM * this.config.frontWeightBias;
        const bodyCenterZ = (frontAxle + rearAxle) / 2;
        const wheelRadius = this.config.wheelRadiusM;
        const wheelWidth = 0.24;

        const addBox = (
            name: string,
            width: number,
            height: number,
            depth: number,
            x: number,
            y: number,
            z: number,
            material: PBRMaterial | StandardMaterial,
            parent: TransformNode = this.carRoot,
            shadows = true,
        ): Mesh => {
            const mesh = CreateBox(name, { width, height, depth }, this.scene);
            mesh.position.set(x, y, z);
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            if (shadows) this.environment.shadows.addShadowCaster(mesh, true);
            return mesh;
        };

        const familyFace = this.material("family-face", "#0d0f11", 0.15, 0.55);
        const headlamp = this.material("headlamp-housing", "#11161b", 0.55, 0.2);
        headlamp.clearCoat.isEnabled = true;
        headlamp.clearCoat.intensity = 0.8;
        headlamp.clearCoat.roughness = 0.04;
        const redLens = this.material("red-lens", "#5b0708", 0.2, 0.16);
        redLens.clearCoat.isEnabled = true;
        redLens.clearCoat.intensity = 0.9;
        redLens.clearCoat.roughness = 0.04;
        redLens.emissiveColor = new Color3(0.05, 0.004, 0.004);
        const amberLens = this.material("amber-lens", "#8a3a05", 0.2, 0.22);
        amberLens.clearCoat.isEnabled = true;
        amberLens.clearCoat.intensity = 0.8;
        amberLens.clearCoat.roughness = 0.05;
        amberLens.emissiveColor = new Color3(0.03, 0.012, 0.002);
        const highChrome = this.material("high-chrome", "#d6d9da", 1, 0.12);
        const lowChrome = this.material("low-chrome", "#8d9397", 0.9, 0.28);

        addBox("underbody", 1.56, 0.08, 4.0, 0, 0.28, bodyCenterZ, carpet, this.carRoot, false);

        const bodySections = [
            { z: -2.22, w: 0.52, bottom: 0.44, shoulder: 0.6, top: 0.82, topWidth: 0.39 },
            { z: -2.12, w: 0.55, bottom: 0.42, shoulder: 0.62, top: 0.84, topWidth: 0.41 },
            { z: -2.0, w: 0.69, bottom: 0.34, shoulder: 0.73, top: 0.94, topWidth: 0.54 },
            { z: -1.84, w: 0.78, bottom: 0.3, shoulder: 0.78, top: 0.99, topWidth: 0.62 },
            { z: -1.58, w: 0.84, bottom: 0.28, shoulder: 0.81, top: 1.02, topWidth: 0.67 },
            { z: -1.05, w: 0.855, bottom: 0.28, shoulder: 0.82, top: 1.035, topWidth: 0.7 },
            { z: -0.25, w: 0.86, bottom: 0.28, shoulder: 0.825, top: 1.04, topWidth: 0.71 },
            { z: 0.55, w: 0.855, bottom: 0.28, shoulder: 0.82, top: 1.03, topWidth: 0.7 },
            { z: 1.1, w: 0.84, bottom: 0.29, shoulder: 0.8, top: 1.015, topWidth: 0.67 },
            { z: 1.55, w: 0.8, bottom: 0.32, shoulder: 0.76, top: 0.985, topWidth: 0.61 },
            { z: 1.9, w: 0.72, bottom: 0.36, shoulder: 0.69, top: 0.93, topWidth: 0.53 },
            { z: 2.12, w: 0.58, bottom: 0.43, shoulder: 0.62, top: 0.85, topWidth: 0.43 },
        ];
        const lowerBody = this.createLoft(
            "body-shell",
            bodySections,
            this.paintMaterial,
            this.carRoot,
        );
        lowerBody.receiveShadows = true;

        const greenhouseSections = [
            { z: -1.95, w: 0.56, base: 0.98, roof: 1.02, roofWidth: 0.42 },
            { z: -1.78, w: 0.62, base: 0.99, roof: 1.14, roofWidth: 0.47 },
            { z: -1.55, w: 0.72, base: 1.0, roof: 1.29, roofWidth: 0.5 },
            { z: -1.3, w: 0.78, base: 1.015, roof: 1.4, roofWidth: 0.52 },
            { z: -1.0, w: 0.8, base: 1.025, roof: 1.45, roofWidth: 0.54 },
            { z: -0.4, w: 0.81, base: 1.03, roof: 1.475, roofWidth: 0.55 },
            { z: 0.12, w: 0.8, base: 1.03, roof: 1.465, roofWidth: 0.54 },
            { z: 0.38, w: 0.78, base: 1.025, roof: 1.36, roofWidth: 0.52 },
            { z: 0.56, w: 0.72, base: 1.02, roof: 1.18, roofWidth: 0.48 },
            { z: 0.68, w: 0.64, base: 1.01, roof: 1.03, roofWidth: 0.4 },
        ];
        this.createCabinLoft(
            "greenhouse",
            greenhouseSections,
            this.glassMaterial,
            this.exteriorCabin,
        );
        addBox(
            "roof-skin",
            1.16,
            0.045,
            1.4,
            0,
            1.497,
            -0.38,
            this.paintMaterial,
            this.exteriorCabin,
            false,
        );
        addBox(
            "roof-skin-front",
            0.9,
            0.04,
            0.32,
            0,
            1.49,
            0.18,
            this.paintMaterial,
            this.exteriorCabin,
            false,
        );

        const sideWindowAt = (
            side: number,
            name: string,
            z0: number,
            y0: number,
            z1: number,
            y1: number,
        ): Mesh => {
            return this.createQuad(
                name,
                [
                    [side * 0.816, y0, z0],
                    [side * 0.586, y1, z0],
                    [side * 0.586, y1, z1],
                    [side * 0.816, y0, z1],
                ],
                this.glassMaterial,
                this.exteriorCabin,
                false,
            );
        };
        for (const side of [-1, 1]) {
            sideWindowAt(side, `front-window-${side}`, 0.3, 1.08, -0.18, 1.43);
            sideWindowAt(side, `rear-window-${side}`, -0.28, 1.08, -1.5, 1.38);
            addBox(
                `side-window-panel-front-${side}`,
                0.02,
                0.32,
                0.5,
                side * 0.9,
                1.255,
                0.06,
                this.glassMaterial,
                this.exteriorCabin,
                false,
            );
            addBox(
                `side-window-panel-rear-${side}`,
                0.02,
                0.3,
                1.1,
                side * 0.9,
                1.25,
                -0.82,
                this.glassMaterial,
                this.exteriorCabin,
                false,
            );
            addBox(
                `window-trim-${side}`,
                0.016,
                0.022,
                1.65,
                side * 0.902,
                1.075,
                -0.55,
                highChrome,
                this.exteriorCabin,
                false,
            );
            addBox(
                `window-top-trim-${side}`,
                0.016,
                0.02,
                1.55,
                side * 0.902,
                1.425,
                -0.62,
                highChrome,
                this.exteriorCabin,
                false,
            );
            addBox(
                `b-pillar-outer-${side}`,
                0.045,
                0.4,
                0.065,
                side * 0.716,
                1.28,
                -0.235,
                familyFace,
                this.exteriorCabin,
                false,
            );
            addBox(
                `door-seam-${side}`,
                0.012,
                0.5,
                0.012,
                side * 0.902,
                0.68,
                0.36,
                familyFace,
                this.carRoot,
                false,
            );
            addBox(
                `door-seam-rear-${side}`,
                0.012,
                0.5,
                0.012,
                side * 0.902,
                0.68,
                -0.82,
                familyFace,
                this.carRoot,
                false,
            );
            addBox(
                `door-handle-${side}`,
                0.13,
                0.035,
                0.035,
                side * 0.916,
                0.93,
                0.08,
                highChrome,
                this.carRoot,
                false,
            );
            addBox(
                `door-handle-rear-${side}`,
                0.12,
                0.03,
                0.03,
                side * 0.912,
                0.93,
                -0.86,
                highChrome,
                this.carRoot,
                false,
            );
            addBox(
                `side-skirt-${side}`,
                0.1,
                0.1,
                2.5,
                side * 0.87,
                0.37,
                -0.22,
                familyFace,
                this.carRoot,
                false,
            );
            addBox(
                `beltline-${side}`,
                0.018,
                0.022,
                2.35,
                side * 0.872,
                1.045,
                -0.3,
                highChrome,
                this.carRoot,
                false,
            );
            addBox(
                `mirror-stalk-${side}`,
                0.14,
                0.045,
                0.045,
                side * 0.955,
                1.08,
                0.55,
                trim,
                this.carRoot,
                false,
            );
            addBox(
                `mirror-housing-${side}`,
                0.2,
                0.105,
                0.11,
                side * 1.06,
                1.09,
                0.55,
                this.paintMaterial,
                this.carRoot,
                false,
            );
            addBox(
                `mirror-glass-${side}`,
                0.15,
                0.075,
                0.012,
                side * 1.06,
                1.09,
                0.61,
                chrome,
                this.carRoot,
                false,
            );
            addBox(
                `fender-trim-${side}`,
                0.025,
                0.15,
                0.85,
                side * 0.91,
                0.66,
                frontAxle,
                familyFace,
                this.carRoot,
                false,
            );
            addBox(
                `fender-trim-rear-${side}`,
                0.025,
                0.15,
                0.85,
                side * 0.91,
                0.66,
                rearAxle,
                familyFace,
                this.carRoot,
                false,
            );
        }

        this.createQuad(
            "windshield-glass",
            [
                [-0.63, 1.04, 0.69],
                [0.63, 1.04, 0.69],
                [0.58, 1.455, 0.31],
                [-0.58, 1.455, 0.31],
            ],
            this.glassMaterial,
            this.exteriorCabin,
            false,
        );
        this.createQuad(
            "rear-glass",
            [
                [-0.5, 1.0, -1.96],
                [0.5, 1.0, -1.96],
                [0.5, 1.4, -1.52],
                [-0.5, 1.4, -1.52],
            ],
            this.glassMaterial,
            this.exteriorCabin,
            false,
        );
        for (const side of [-1, 1]) {
            addBox(
                `a-pillar-outer-${side}`,
                0.032,
                0.53,
                0.04,
                side * 0.735,
                1.24,
                0.47,
                familyFace,
                this.exteriorCabin,
                false,
            ).rotation.x = -0.66;
            addBox(
                `c-pillar-outer-${side}`,
                0.05,
                0.44,
                0.16,
                side * 0.7,
                1.23,
                -1.55,
                this.paintMaterial,
                this.exteriorCabin,
                false,
            ).rotation.x = 0.58;
        }
        addBox(
            "shark-fin",
            0.04,
            0.07,
            0.18,
            0,
            1.55,
            -1.31,
            familyFace,
            this.exteriorCabin,
            false,
        );
        addBox(
            "rear-spoiler",
            1.2,
            0.035,
            0.24,
            0,
            1.46,
            -1.52,
            this.paintMaterial,
            this.exteriorCabin,
            false,
        ).rotation.x = 0.1;
        addBox(
            "rear-body-cap",
            1.05,
            0.46,
            0.04,
            0,
            0.58,
            -2.14,
            this.paintMaterial,
            this.carRoot,
            false,
        );
        addBox(
            "front-body-cap",
            1.05,
            0.46,
            0.04,
            0,
            0.58,
            2.12,
            this.paintMaterial,
            this.carRoot,
            false,
        );
        addBox(
            "rear-bulkhead",
            1.16,
            0.42,
            0.04,
            0,
            1.2,
            -1.62,
            interior,
            this.cockpitGroup,
            false,
        );
        addBox("parcel-shelf", 1.2, 0.04, 0.34, 0, 1.18, -1.4, carpet, this.cockpitGroup, false);

        addBox("front-bumper", 1.8, 0.38, 0.2, 0, 0.55, frontAxle + 1.1, this.paintMaterial);
        addBox("rear-bumper", 1.78, 0.4, 0.2, 0, 0.54, -2.2, this.paintMaterial);
        addBox(
            "front-lip",
            1.62,
            0.12,
            0.16,
            0,
            0.34,
            frontAxle + 1.14,
            familyFace,
            this.carRoot,
            false,
        );
        addBox("rear-diffuser", 1.5, 0.14, 0.15, 0, 0.32, -2.27, familyFace, this.carRoot, false);
        addBox(
            "grille",
            0.92,
            0.19,
            0.07,
            0,
            0.74,
            frontAxle + 1.16,
            familyFace,
            this.carRoot,
            false,
        );
        addBox(
            "grille-slat-top",
            0.92,
            0.015,
            0.02,
            0,
            0.8,
            frontAxle + 1.198,
            highChrome,
            this.carRoot,
            false,
        );
        addBox(
            "grille-slat-low",
            0.92,
            0.012,
            0.02,
            0,
            0.7,
            frontAxle + 1.198,
            highChrome,
            this.carRoot,
            false,
        );
        addBox(
            "lower-intake",
            1.02,
            0.13,
            0.08,
            0,
            0.43,
            frontAxle + 1.17,
            familyFace,
            this.carRoot,
            false,
        );
        addBox(
            "front-plate",
            0.44,
            0.11,
            0.025,
            0,
            0.57,
            frontAxle + 1.205,
            chrome,
            this.carRoot,
            false,
        );
        const badge = CreateCylinder(
            "front-badge",
            { diameter: 0.105, height: 0.02, tessellation: 24 },
            this.scene,
        );
        badge.rotation.x = Math.PI / 2;
        badge.position.set(0, 0.74, frontAxle + 1.21);
        badge.material = highChrome;
        badge.parent = this.carRoot;
        badge.isPickable = false;
        const badgeInner = CreateCylinder(
            "front-badge-inner",
            { diameter: 0.065, height: 0.022, tessellation: 20 },
            this.scene,
        );
        badgeInner.rotation.x = Math.PI / 2;
        badgeInner.position.set(0, 0.74, frontAxle + 1.215);
        badgeInner.material = familyFace;
        badgeInner.parent = this.carRoot;
        badgeInner.isPickable = false;

        for (const side of [-1, 1]) {
            addBox(
                `headlamp-${side}`,
                0.48,
                0.17,
                0.1,
                side * 0.55,
                0.9,
                frontAxle + 1.13,
                headlamp,
                this.carRoot,
                false,
            );
            addBox(
                `drl-${side}`,
                0.34,
                0.018,
                0.025,
                side * 0.55,
                0.95,
                frontAxle + 1.19,
                this.headlightMaterial,
                this.carRoot,
                false,
            );
            addBox(
                `headlamp-lens-${side}`,
                0.5,
                0.185,
                0.014,
                side * 0.55,
                0.9,
                frontAxle + 1.188,
                this.glassMaterial,
                this.carRoot,
                false,
            );
            const projector = CreateCylinder(
                `projector-${side}`,
                { diameter: 0.105, height: 0.035, tessellation: 20 },
                this.scene,
            );
            projector.rotation.x = Math.PI / 2;
            projector.position.set(side * 0.55, 0.89, frontAxle + 1.2);
            projector.material = highChrome;
            projector.parent = this.carRoot;
            projector.isPickable = false;
            addBox(
                `fog-${side}`,
                0.12,
                0.06,
                0.03,
                side * 0.63,
                0.43,
                frontAxle + 1.19,
                amberLens,
                this.carRoot,
                false,
            );
            addBox(
                `taillight-${side}`,
                0.49,
                0.18,
                0.055,
                side * 0.55,
                0.92,
                -2.16,
                redLens,
                this.carRoot,
                false,
            );
            addBox(
                `taillight-led-${side}`,
                0.42,
                0.02,
                0.01,
                side * 0.55,
                0.98,
                -2.198,
                this.brakeLightMaterial,
                this.carRoot,
                false,
            );
            addBox(
                `taillight-lens-${side}`,
                0.51,
                0.2,
                0.012,
                side * 0.55,
                0.92,
                -2.192,
                this.glassMaterial,
                this.carRoot,
                false,
            );
            addBox(
                `reverse-light-${side}`,
                0.11,
                0.05,
                0.02,
                side * 0.72,
                0.82,
                -2.19,
                this.reverseLightMaterial,
                this.carRoot,
                false,
            );
            addBox(
                `reflector-${side}`,
                0.1,
                0.045,
                0.02,
                side * 0.65,
                0.5,
                -2.2,
                redLens,
                this.carRoot,
                false,
            );
            addBox(
                `exhaust-${side}`,
                0.09,
                0.09,
                0.16,
                side * 0.34,
                0.3,
                -2.24,
                highChrome,
                this.carRoot,
                false,
            );
        }
        addBox("rear-plate", 0.44, 0.11, 0.02, 0, 0.6, -2.24, chrome, this.carRoot, false);
        const badgeTexture = new DynamicTexture(
            "golf-badge-texture",
            { width: 512, height: 128 },
            this.scene,
            true,
        );
        const badgeContext = badgeTexture.getContext() as unknown as CanvasRenderingContext2D;
        badgeContext.clearRect(0, 0, 512, 128);
        badgeContext.fillStyle = "#c9d0d4";
        badgeContext.font = '700 92px "Noto Sans"';
        badgeContext.textAlign = "center";
        badgeContext.textBaseline = "middle";
        badgeContext.fillText("Golf", 256, 66);
        badgeTexture.update(false);
        badgeTexture.hasAlpha = true;
        const badgeMaterial = new StandardMaterial("golf-badge-material", this.scene);
        badgeMaterial.diffuseTexture = badgeTexture;
        badgeMaterial.emissiveTexture = badgeTexture;
        badgeMaterial.useAlphaFromDiffuseTexture = true;
        badgeMaterial.backFaceCulling = false;
        badgeMaterial.specularColor = Color3.Black();
        const rearBadge = CreatePlane("golf-rear-badge", { width: 0.28, height: 0.07 }, this.scene);
        rearBadge.position.set(0, 0.78, -2.245);
        rearBadge.rotation.y = Math.PI;
        rearBadge.material = badgeMaterial;
        rearBadge.parent = this.carRoot;
        rearBadge.isPickable = false;
        addBox(
            "brake-light-bar",
            0.55,
            0.025,
            0.02,
            0,
            1.42,
            -1.66,
            this.brakeLightMaterial,
            this.exteriorCabin,
            false,
        );

        const headlightLeft = new SpotLight(
            "headlight-spot-left",
            new Vector3(0, 0, 0),
            new Vector3(0, -0.1, 1),
            Math.PI / 6.5,
            4,
            this.scene,
        );
        const headlightRight = new SpotLight(
            "headlight-spot-right",
            new Vector3(0, 0, 0),
            new Vector3(0, -0.1, 1),
            Math.PI / 6.5,
            4,
            this.scene,
        );
        for (const light of [headlightLeft, headlightRight]) {
            light.diffuse = new Color3(1, 0.92, 0.78);
            light.specular = new Color3(1, 0.95, 0.85);
            light.intensity = 0;
            light.range = 55;
            this.headlightSpots.push(light);
        }
        this.headlightSpots[0]!.position.set(-0.58, 0.86, 0);
        this.headlightSpots[1]!.position.set(0.58, 0.86, 0);

        for (let index = 0; index < 4; index += 1) {
            const front = index < 2;
            const left = index % 2 === 0;
            const wheelRoot = new TransformNode(`wheel-root-${index}`, this.scene);
            wheelRoot.parent = this.carRoot;
            wheelRoot.position.set(
                left ? -(halfWidth + 0.085) : halfWidth + 0.085,
                wheelRadius,
                front ? frontAxle : rearAxle,
            );
            const spin = new TransformNode(`wheel-spin-${index}`, this.scene);
            spin.parent = wheelRoot;
            const tire = CreateCylinder(
                `tire-${index}`,
                { diameter: wheelRadius * 2.02, height: wheelWidth, tessellation: 40 },
                this.scene,
            );
            tire.rotation.z = Math.PI / 2;
            tire.material = rubber;
            tire.parent = spin;
            tire.isPickable = false;
            tire.receiveShadows = true;
            this.environment.shadows.addShadowCaster(tire, true);
            const sidewall = CreateTorus(
                `sidewall-${index}`,
                { diameter: wheelRadius * 1.55, thickness: 0.035, tessellation: 32 },
                this.scene,
            );
            sidewall.rotation.z = Math.PI / 2;
            sidewall.material = rubber;
            sidewall.parent = spin;
            sidewall.isPickable = false;
            const rimMesh = CreateCylinder(
                `rim-${index}`,
                { diameter: wheelRadius * 1.3, height: wheelWidth + 0.015, tessellation: 32 },
                this.scene,
            );
            rimMesh.rotation.z = Math.PI / 2;
            rimMesh.material = lowChrome;
            rimMesh.parent = spin;
            rimMesh.isPickable = false;
            const rimFace = CreateCylinder(
                `rim-face-${index}`,
                { diameter: wheelRadius * 1.16, height: wheelWidth + 0.02, tessellation: 32 },
                this.scene,
            );
            rimFace.rotation.z = Math.PI / 2;
            rimFace.material = rim;
            rimFace.parent = spin;
            rimFace.isPickable = false;
            for (let spokeIndex = 0; spokeIndex < 5; spokeIndex += 1) {
                const spoke = CreateBox(
                    `spoke-${index}-${spokeIndex}`,
                    { width: 0.035, height: 0.24, depth: 0.035 },
                    this.scene,
                );
                spoke.position.set(0, 0.12, 0);
                const spokePivot = new TransformNode(
                    `spoke-pivot-${index}-${spokeIndex}`,
                    this.scene,
                );
                spokePivot.parent = spin;
                spokePivot.rotation.x = (spokeIndex / 5) * Math.PI * 2;
                spoke.parent = spokePivot;
                spoke.material = highChrome;
                spoke.isPickable = false;
            }
            const hub = CreateCylinder(
                `hub-${index}`,
                { diameter: 0.12, height: wheelWidth + 0.05, tessellation: 20 },
                this.scene,
            );
            hub.rotation.z = Math.PI / 2;
            hub.material = highChrome;
            hub.parent = spin;
            hub.isPickable = false;
            const disc = CreateCylinder(
                `brake-disc-${index}`,
                { diameter: 0.31, height: 0.025, tessellation: 28 },
                this.scene,
            );
            disc.rotation.z = Math.PI / 2;
            disc.position.set(left ? 0.08 : -0.08, 0, 0);
            disc.material = lowChrome;
            disc.parent = wheelRoot;
            disc.isPickable = false;
            const caliper = CreateBox(
                `caliper-${index}`,
                { width: 0.045, height: 0.11, depth: 0.06 },
                this.scene,
            );
            caliper.position.set(left ? 0.09 : -0.09, 0.11, -0.13);
            caliper.material = redLens;
            caliper.parent = wheelRoot;
            caliper.isPickable = false;
            const side = left ? -1 : 1;
            const axle = front ? frontAxle : rearAxle;
            const arch = CreateTorus(
                `wheel-arch-${index}`,
                { diameter: wheelRadius * 2.28, thickness: 0.042, tessellation: 32 },
                this.scene,
            );
            arch.rotation.z = Math.PI / 2;
            arch.position.set(side * (halfWidth + 0.062), wheelRadius, axle);
            arch.material = familyFace;
            arch.parent = this.carRoot;
            arch.isPickable = false;
            const liner = CreateCylinder(
                `wheel-well-${index}`,
                {
                    diameter: wheelRadius * 2.12,
                    height: wheelWidth + 0.04,
                    tessellation: 28,
                },
                this.scene,
            );
            liner.rotation.z = Math.PI / 2;
            liner.position.set(side * (halfWidth + 0.085 - 0.14), wheelRadius, axle);
            liner.material = carpet;
            liner.parent = this.carRoot;
            liner.isPickable = false;
            this.wheels.push({ root: wheelRoot, spin, angle: 0 });
        }

        this.buildInterior(trim, interior, seatMaterial, carpet, chrome);
    }

    private loadDetailedCar(model: CarModelDefinition): void {
        const token = ++this.carLoadToken;
        if (this.importedCar) {
            this.importedCar.dispose(false, false);
            this.importedCar = null;
        }
        this.importedWheels = [];
        this.importedPaintMaterials.length = 0;
        this.importedModelId = null;
        this.usingImportedCar = false;
        this.carAssetPending = true;
        void ImportMeshAsync(model.url, this.scene)
            .then((result) => {
                if (this.disposed || token !== this.carLoadToken) {
                    result.meshes[0]?.dispose();
                    return;
                }
                const assetRoot = result.meshes[0];
                if (!assetRoot) throw new Error("The car asset has no root mesh.");

                const root = new TransformNode("imported-car", this.scene);
                root.scaling.setAll(model.scale);
                root.position.set(model.offset[0], model.offset[1], model.offset[2]);
                assetRoot.parent = root;
                for (const mesh of result.meshes) mesh.computeWorldMatrix(true);
                const bounds = root.getHierarchyBoundingVectors(true);
                const minY = bounds.min.y;
                if (Number.isFinite(minY) && Math.abs(minY) > 0.004) root.position.y -= minY;

                const wheelEntries: Array<{
                    spin: TransformNode;
                    steer: TransformNode | null;
                    angle: number;
                } | null> = [null, null, null, null];
                const wheelGround: Array<{ x: number; z: number; radius: number }> = [];
                for (const mesh of result.meshes) {
                    mesh.isPickable = false;
                    mesh.receiveShadows = true;
                    const wheelMatch = /wheel_(fl|fr|rl|rr)/i.exec(mesh.name);
                    if (wheelMatch) {
                        const node = mesh as Mesh;
                        node.computeWorldMatrix(true);
                        const groundPosition = node.getAbsolutePosition();
                        const extend = node.getBoundingInfo().boundingBox.extendSize;
                        const originalPosition = node.position.clone();
                        const parent = node.parent ?? assetRoot;
                        const pivot = new TransformNode(
                            `imported-wheel-pivot-${wheelMatch[1]}`,
                            this.scene,
                        );
                        pivot.parent = parent;
                        pivot.position.copyFrom(originalPosition);
                        pivot.rotationQuaternion = null;
                        node.parent = pivot;
                        node.position.setAll(0);
                        node.rotationQuaternion = null;
                        node.rotation.setAll(0);
                        const front = wheelMatch[1]!.toLowerCase().startsWith("f");
                        const index = (front ? 0 : 2) + (originalPosition.x > 0 ? 1 : 0);
                        wheelEntries[index] = { spin: node, steer: front ? pivot : null, angle: 0 };
                        wheelGround.push({
                            x: groundPosition.x,
                            z: groundPosition.z,
                            radius: Math.max(extend.y, extend.z),
                        });
                        this.environment.shadows.addShadowCaster(mesh, true);
                        continue;
                    }
                    const materialName = (mesh.material?.name ?? "").toLowerCase();
                    const isGlass = materialName.includes("window_glass");
                    if (!isGlass && mesh.getTotalVertices() > 0) {
                        this.environment.shadows.addShadowCaster(mesh, true);
                    }
                }
                root.parent = this.carRoot;

                const centerX = (bounds.min.x + bounds.max.x) / 2;
                const centerZ = (bounds.min.z + bounds.max.z) / 2;
                const modelWidth = Math.max(0.6, bounds.max.x - bounds.min.x);
                const modelLength = Math.max(0.6, bounds.max.z - bounds.min.z);
                const shadowTexture = new DynamicTexture(
                    "car-contact-shadow",
                    { width: 512, height: 1024 },
                    this.scene,
                    true,
                );
                const shadowContext = shadowTexture.getContext();
                const shadowW = 512;
                const shadowH = 1024;
                shadowContext.clearRect(0, 0, shadowW, shadowH);
                const left = centerX - (modelWidth * 1.3) / 2;
                const planeWidth = modelWidth * 1.3;
                const planeHeight = modelLength * 1.06;
                const maxZ = centerZ + planeHeight / 2;
                const toCanvas = (x: number, z: number): [number, number] => [
                    ((x - left) / planeWidth) * shadowW,
                    ((maxZ - z) / planeHeight) * shadowH,
                ];
                const bodyShadow = shadowContext.createRadialGradient(
                    shadowW / 2,
                    shadowH / 2,
                    shadowW * 0.04,
                    shadowW / 2,
                    shadowH / 2,
                    shadowW * 0.52,
                );
                bodyShadow.addColorStop(0, "rgba(0,0,0,0.72)");
                bodyShadow.addColorStop(0.55, "rgba(0,0,0,0.5)");
                bodyShadow.addColorStop(0.82, "rgba(0,0,0,0.24)");
                bodyShadow.addColorStop(1, "rgba(0,0,0,0)");
                shadowContext.save();
                shadowContext.translate(shadowW / 2, shadowH / 2);
                shadowContext.scale(1, planeHeight / planeWidth);
                shadowContext.translate(-shadowW / 2, -shadowH / 2);
                shadowContext.fillStyle = bodyShadow;
                shadowContext.fillRect(0, 0, shadowW, shadowH);
                shadowContext.restore();
                for (const wheel of wheelGround) {
                    const [wheelX, wheelY] = toCanvas(wheel.x, wheel.z);
                    const wheelRadius = Math.min(70, (wheel.radius * 2.4 * shadowH) / planeHeight);
                    const wheelShadow = shadowContext.createRadialGradient(
                        wheelX,
                        wheelY,
                        wheelRadius * 0.1,
                        wheelX,
                        wheelY,
                        wheelRadius,
                    );
                    wheelShadow.addColorStop(0, "rgba(0,0,0,0.76)");
                    wheelShadow.addColorStop(0.7, "rgba(0,0,0,0.38)");
                    wheelShadow.addColorStop(1, "rgba(0,0,0,0)");
                    shadowContext.fillStyle = wheelShadow;
                    shadowContext.beginPath();
                    shadowContext.arc(wheelX, wheelY, wheelRadius, 0, Math.PI * 2);
                    shadowContext.fill();
                }
                shadowTexture.update(false);
                shadowTexture.hasAlpha = true;
                const shadowMaterial = new PBRMaterial("car-contact-shadow-material", this.scene);
                shadowMaterial.albedoTexture = shadowTexture;
                shadowMaterial.albedoColor = Color3.White();
                shadowMaterial.useAlphaFromAlbedoTexture = true;
                shadowMaterial.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
                shadowMaterial.unlit = true;
                shadowMaterial.backFaceCulling = false;
                shadowMaterial.disableLighting = true;
                const shadowPlane = CreatePlane(
                    "car-contact-shadow-plane",
                    { width: planeWidth / model.scale, height: planeHeight / model.scale },
                    this.scene,
                );
                shadowPlane.rotation.x = Math.PI / 2;
                shadowPlane.position.set(
                    (centerX - root.position.x) / model.scale,
                    (0.035 - root.position.y) / model.scale,
                    (centerZ - root.position.z) / model.scale,
                );
                shadowPlane.material = shadowMaterial;
                shadowPlane.parent = root;
                shadowPlane.isPickable = false;

                const materials = new Set<PBRMaterial>();
                for (const mesh of result.meshes) {
                    if (mesh.material instanceof PBRMaterial) materials.add(mesh.material);
                }
                this.importedPaintMaterials.length = 0;
                for (const material of materials) {
                    const name = material.name.toLowerCase();
                    material.maxSimultaneousLights = 6;
                    if (name.includes(model.paintMaterial.toLowerCase())) {
                        // Keep the authored Grab3D body texture (panel lines, badges, trim);
                        // it gives the car far more detail than a flat colour override.
                        material.albedoColor = Color3.White();
                        material.metallic = 0.45;
                        material.roughness = 0.32;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.8;
                        material.clearCoat.roughness = 0.08;
                        material.clearCoat.indexOfRefraction = 1.52;
                        material.environmentIntensity = 1.0;
                    } else if (name.includes("window_glass")) {
                        material.albedoColor = new Color3(0.045, 0.06, 0.072);
                        material.metallic = 0.12;
                        material.roughness = 0.035;
                        material.alpha = 0.45;
                        material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
                        material.backFaceCulling = false;
                        material.environmentIntensity = 1.55;
                        material.indexOfRefraction = 1.5;
                    } else if (name.includes("tire")) {
                        material.metallic = 0;
                        material.roughness = 0.95;
                        material.environmentIntensity = 0.4;
                        material.clearCoat.isEnabled = false;
                    } else if (name.includes("hubcap")) {
                        material.albedoColor = new Color3(0.6, 0.62, 0.64);
                        material.metallic = 0.55;
                        material.roughness = 0.3;
                        material.environmentIntensity = 1.1;
                    } else if (name.includes("_rim")) {
                        material.albedoColor = new Color3(0.72, 0.75, 0.78);
                        material.metallic = 0.95;
                        material.roughness = 0.16;
                        material.environmentIntensity = 1.35;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.5;
                        material.clearCoat.roughness = 0.1;
                    } else if (name.includes("trim_charcoal")) {
                        material.albedoColor = new Color3(0.032, 0.034, 0.04);
                        material.metallic = 0.25;
                        material.roughness = 0.42;
                        material.environmentIntensity = 1;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.4;
                        material.clearCoat.roughness = 0.22;
                    } else if (name.includes("trim_white")) {
                        material.albedoColor = new Color3(0.9, 0.89, 0.86);
                        material.metallic = 0.05;
                        material.roughness = 0.32;
                        material.environmentIntensity = 1.1;
                    } else if (
                        name.includes("light") ||
                        name.includes("lamp") ||
                        name.includes("lens")
                    ) {
                        material.metallic = 0.1;
                        material.roughness = 0.12;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 1;
                        material.emissiveColor = new Color3(0.5, 0.48, 0.42);
                        material.emissiveIntensity = 0.6;
                        material.environmentIntensity = 1.3;
                    } else if (name.includes("paint_")) {
                        material.metallic = 0.6;
                        material.roughness = 0.25;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.8;
                        material.clearCoat.roughness = 0.08;
                        material.environmentIntensity = 1.15;
                    } else if (name.includes("charge_port_ring")) {
                        material.emissiveColor = new Color3(0.12, 0.55, 0.42);
                        material.emissiveIntensity = 1.2;
                        material.roughness = 0.25;
                    }
                }

                this.importedWheels = wheelEntries;
                this.importedCar = root;
                this.importedModelId = model.id;
                this.usingImportedCar = true;
                this.carAssetPending = false;
                this.exteriorCabin.setEnabled(false);
                for (const mesh of this.exteriorMeshes) mesh.setEnabled(false);
                root.setEnabled(this.lastCameraMode !== "cockpit");
                this.scene.getEngine().resize();
            })
            .catch((error: unknown) => {
                if (token !== this.carLoadToken) return;
                this.carAssetPending = false;
                this.setCameraMode(this.lastCameraMode);
                console.warn(
                    "Detailed car asset could not be loaded; keeping the procedural fallback.",
                    error,
                );
            });
    }

    private createLoft(
        name: string,
        sections: Array<{
            z: number;
            w: number;
            bottom: number;
            shoulder: number;
            top: number;
            topWidth: number;
        }>,
        material: PBRMaterial,
        parent: TransformNode,
    ): Mesh {
        const paths = sections.map((section) => {
            const { z, w, bottom, shoulder, top, topWidth } = section;
            return [
                new Vector3(-w * 0.94, bottom, z),
                new Vector3(-w, bottom + 0.07, z),
                new Vector3(-w, shoulder, z),
                new Vector3(-topWidth * 1.03, top - 0.02, z),
                new Vector3(-topWidth * 0.55, top, z),
                new Vector3(topWidth * 0.55, top, z),
                new Vector3(topWidth * 1.03, top - 0.02, z),
                new Vector3(w, shoulder, z),
                new Vector3(w, bottom + 0.07, z),
                new Vector3(w * 0.94, bottom, z),
            ];
        });
        const mesh = CreateRibbon(
            name,
            { pathArray: paths, closePath: true, sideOrientation: Mesh.DOUBLESIDE },
            this.scene,
        );
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        this.environment.shadows.addShadowCaster(mesh, true);
        return mesh;
    }

    private createCabinLoft(
        name: string,
        sections: Array<{ z: number; w: number; base: number; roof: number; roofWidth: number }>,
        material: PBRMaterial,
        parent: TransformNode,
    ): Mesh {
        const paths = sections.map((section) => {
            const { z, w, base, roof, roofWidth } = section;
            return [
                new Vector3(-w, base, z),
                new Vector3(-w, roof - 0.12, z),
                new Vector3(-roofWidth, roof, z),
                new Vector3(roofWidth, roof, z),
                new Vector3(w, roof - 0.12, z),
                new Vector3(w, base, z),
            ];
        });
        const mesh = CreateRibbon(
            name,
            { pathArray: paths, closePath: true, sideOrientation: Mesh.DOUBLESIDE },
            this.scene,
        );
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        this.environment.shadows.addShadowCaster(mesh, true);
        return mesh;
    }

    private createQuad(
        name: string,
        points: Array<[number, number, number]>,
        material: PBRMaterial,
        parent: TransformNode,
        shadows = false,
    ): Mesh {
        const mesh = new Mesh(name, this.scene);
        const positions = points.flatMap((point) => point);
        const indices = [0, 1, 2, 0, 2, 3];
        const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
        const normals: number[] = [];
        VertexData.ComputeNormals(positions, indices, normals);
        const vertexData = new VertexData();
        vertexData.positions = positions;
        vertexData.indices = indices;
        vertexData.normals = normals;
        vertexData.uvs = uvs;
        vertexData.applyToMesh(mesh);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        if (shadows) this.environment.shadows.addShadowCaster(mesh, true);
        return mesh;
    }

    private buildInterior(
        trim: PBRMaterial,
        interior: PBRMaterial,
        seatMaterial: PBRMaterial,
        carpet: PBRMaterial,
        chrome: PBRMaterial,
    ): void {
        for (const material of [trim, interior, seatMaterial, carpet, chrome]) {
            material.maxSimultaneousLights = 8;
        }

        const pbr = (
            name: string,
            hex: string,
            metallic: number,
            roughness: number,
            albedoScale = 0.36,
        ): PBRMaterial => {
            const material = new PBRMaterial(name, this.scene);
            const color = Color3.FromHexString(hex);
            color.scaleInPlace(albedoScale);
            material.albedoColor = color;
            material.metallic = metallic;
            material.roughness = roughness;
            material.maxSimultaneousLights = 8;
            return material;
        };

        const leather = pbr("cockpit-leather", "#16181b", 0, 0.8, 0.42);
        leather.environmentIntensity = 0.5;
        leather.clearCoat.isEnabled = true;
        leather.clearCoat.intensity = 0.12;
        leather.clearCoat.roughness = 0.5;
        const softTouch = pbr("cockpit-soft-touch", "#1d1f22", 0, 0.86, 0.4);
        softTouch.environmentIntensity = 0.42;
        const headliner = pbr("cockpit-headliner", "#181a1d", 0, 0.95, 0.36);
        headliner.environmentIntensity = 0.3;
        const satin = pbr("cockpit-satin-aluminium", "#b9bec4", 1, 0.25, 0.74);
        satin.environmentIntensity = 1.15;
        const piano = pbr("cockpit-piano-black", "#0a0b0d", 0.2, 0.08, 1);
        piano.albedoColor = new Color3(0.013, 0.015, 0.018);
        piano.environmentIntensity = 1.5;
        piano.clearCoat.isEnabled = true;
        piano.clearCoat.intensity = 0.9;
        piano.clearCoat.roughness = 0.03;
        const rubber = pbr("cockpit-rubber", "#101113", 0, 0.9, 0.32);
        rubber.environmentIntensity = 0.25;
        const wheelLeather = pbr("cockpit-wheel-leather", "#17191c", 0, 0.68, 0.36);
        wheelLeather.environmentIntensity = 0.45;
        wheelLeather.clearCoat.isEnabled = true;
        wheelLeather.clearCoat.intensity = 0.08;
        wheelLeather.clearCoat.roughness = 0.4;

        // Fine-grain hide texture shared by leather, soft-touch and seats.
        const leatherGrain = new DynamicTexture(
            "cockpit-leather-grain",
            { width: 256, height: 256 },
            this.scene,
            true,
        );
        const grainContext = leatherGrain.getContext() as unknown as CanvasRenderingContext2D;
        grainContext.fillStyle = "#d4d4d4";
        grainContext.fillRect(0, 0, 256, 256);
        let grainSeed = 7331;
        for (let index = 0; index < 7200; index += 1) {
            grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
            const shade = 150 + Math.floor((grainSeed / 4294967296) * 105);
            grainContext.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
            grainContext.fillRect((grainSeed >>> 8) % 256, (grainSeed >>> 16) % 256, 2, 2);
        }
        grainContext.strokeStyle = "rgba(128,128,128,0.14)";
        grainContext.lineWidth = 1;
        for (let crease = 0; crease < 16; crease += 1) {
            grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
            const x = (grainSeed >>> 8) % 256;
            const y = (grainSeed >>> 16) % 256;
            grainContext.beginPath();
            grainContext.moveTo(x, y);
            grainContext.lineTo(x + 16, y + 5);
            grainContext.stroke();
        }
        leatherGrain.update(false);
        leatherGrain.uScale = 5;
        leatherGrain.vScale = 5;
        leatherGrain.wrapU = Texture.WRAP_ADDRESSMODE;
        leatherGrain.wrapV = Texture.WRAP_ADDRESSMODE;
        for (const material of [leather, softTouch, headliner, wheelLeather, seatMaterial]) {
            material.albedoTexture = leatherGrain;
        }
        seatMaterial.metallic = 0;
        seatMaterial.roughness = 0.84;
        seatMaterial.environmentIntensity = 0.45;
        seatMaterial.emissiveColor = Color3.Black();

        // Carbon weave trim.
        const carbonTexture = new DynamicTexture(
            "cockpit-carbon-weave",
            { width: 128, height: 128 },
            this.scene,
            true,
        );
        const carbonContext = carbonTexture.getContext() as unknown as CanvasRenderingContext2D;
        carbonContext.fillStyle = "#1a1d21";
        carbonContext.fillRect(0, 0, 128, 128);
        for (let row = 0; row < 16; row += 1) {
            for (let column = 0; column < 16; column += 1) {
                const light = (row + column) % 4 < 2;
                carbonContext.fillStyle = light ? "rgba(152,160,170,0.35)" : "rgba(42,47,54,0.45)";
                carbonContext.fillRect(column * 8, row * 8, 8, 8);
                carbonContext.fillStyle = light ? "rgba(20,23,27,0.4)" : "rgba(198,205,214,0.16)";
                carbonContext.fillRect(column * 8, row * 8, 8, 3);
            }
        }
        carbonTexture.update(false);
        carbonTexture.wrapU = Texture.WRAP_ADDRESSMODE;
        carbonTexture.wrapV = Texture.WRAP_ADDRESSMODE;
        carbonTexture.uScale = 3;
        carbonTexture.vScale = 3;
        const carbon = pbr("cockpit-carbon", "#1b1e22", 0.05, 0.62, 1);
        carbon.albedoColor = new Color3(0.3, 0.32, 0.34);
        carbon.albedoTexture = carbonTexture;
        carbon.environmentIntensity = 0.25;
        carbon.clearCoat.isEnabled = false;

        // Contrast stitching (solid thread for torus rings, dashed texture for seams).
        const stitchThread = new StandardMaterial("cockpit-stitch-thread", this.scene);
        stitchThread.diffuseColor = Color3.Black();
        stitchThread.specularColor = Color3.Black();
        stitchThread.emissiveColor = new Color3(0.34, 0.3, 0.22);
        stitchThread.disableLighting = true;

        const stitchTexture = new DynamicTexture(
            "cockpit-stitch-texture",
            { width: 256, height: 32 },
            this.scene,
            true,
        );
        const stitchContext = stitchTexture.getContext() as unknown as CanvasRenderingContext2D;
        stitchContext.clearRect(0, 0, 256, 32);
        stitchContext.fillStyle = "#d2bf9a";
        for (let index = 0; index < 256; index += 16) {
            stitchContext.save();
            stitchContext.translate(index + 4, 16);
            stitchContext.rotate(-0.14);
            stitchContext.fillRect(-5, -2.5, 10, 5);
            stitchContext.restore();
        }
        stitchTexture.update(false);
        stitchTexture.hasAlpha = true;
        stitchTexture.wrapU = Texture.WRAP_ADDRESSMODE;
        stitchTexture.wrapV = Texture.WRAP_ADDRESSMODE;
        const stitchStripMaterial = new StandardMaterial("cockpit-stitch-strip", this.scene);
        stitchStripMaterial.diffuseTexture = stitchTexture;
        stitchStripMaterial.emissiveTexture = stitchTexture;
        stitchStripMaterial.diffuseColor = Color3.White();
        stitchStripMaterial.emissiveColor = new Color3(0.42, 0.38, 0.3);
        stitchStripMaterial.specularColor = Color3.Black();
        stitchStripMaterial.useAlphaFromDiffuseTexture = true;
        stitchStripMaterial.backFaceCulling = false;

        const ambientStripMaterial = new StandardMaterial("cockpit-ambient-strip", this.scene);
        ambientStripMaterial.diffuseColor = Color3.Black();
        ambientStripMaterial.specularColor = Color3.Black();
        ambientStripMaterial.emissiveColor = new Color3(0.48, 0.22, 0.08);
        ambientStripMaterial.disableLighting = true;

        const hazardMaterial = new StandardMaterial("cockpit-hazard-button", this.scene);
        hazardMaterial.diffuseColor = Color3.Black();
        hazardMaterial.specularColor = Color3.Black();
        hazardMaterial.emissiveColor = new Color3(0.55, 0.035, 0.02);
        hazardMaterial.disableLighting = true;

        // Infotainment display.
        const screenMaterial = new StandardMaterial("cockpit-display", this.scene);
        const screenTexture = new DynamicTexture(
            "cockpit-display-texture",
            { width: 512, height: 320 },
            this.scene,
            true,
        );
        this.cockpitScreenTexture = screenTexture;
        this.drawCockpitScreen(null);
        screenTexture.hasAlpha = false;
        screenMaterial.diffuseTexture = screenTexture;
        screenMaterial.emissiveTexture = screenTexture;
        screenMaterial.emissiveColor = new Color3(0.72, 0.78, 0.82);
        screenMaterial.diffuseColor = Color3.White();
        screenMaterial.specularColor = new Color3(0.05, 0.06, 0.07);
        screenMaterial.maxSimultaneousLights = 8;
        screenMaterial.backFaceCulling = false;

        const needleMaterial = new StandardMaterial("cockpit-needle", this.scene);
        needleMaterial.diffuseColor = Color3.Black();
        needleMaterial.specularColor = Color3.Black();
        needleMaterial.emissiveColor = new Color3(1, 0.32, 0.14);
        needleMaterial.disableLighting = true;
        const speedNeedleMaterial = new StandardMaterial("cockpit-speed-needle", this.scene);
        speedNeedleMaterial.diffuseColor = Color3.Black();
        speedNeedleMaterial.specularColor = Color3.Black();
        speedNeedleMaterial.emissiveColor = new Color3(1, 0.62, 0.22);
        speedNeedleMaterial.disableLighting = true;

        // Speaker grille pattern.
        const grilleTexture = new DynamicTexture(
            "cockpit-speaker-grille",
            { width: 128, height: 128 },
            this.scene,
            true,
        );
        const grilleContext = grilleTexture.getContext() as unknown as CanvasRenderingContext2D;
        grilleContext.fillStyle = "#0c0e10";
        grilleContext.fillRect(0, 0, 128, 128);
        grilleContext.fillStyle = "#262a2e";
        for (let row = 0; row < 16; row += 1) {
            for (let column = 0; column < 16; column += 1) {
                const offset = row % 2 === 0 ? 0 : 4;
                grilleContext.beginPath();
                grilleContext.arc(4 + column * 8 + offset, 4 + row * 8, 2.2, 0, Math.PI * 2);
                grilleContext.fill();
            }
        }
        grilleTexture.update(false);
        grilleTexture.wrapU = Texture.WRAP_ADDRESSMODE;
        grilleTexture.wrapV = Texture.WRAP_ADDRESSMODE;
        const grilleMaterial = new StandardMaterial("cockpit-speaker-material", this.scene);
        grilleMaterial.diffuseTexture = grilleTexture;
        grilleMaterial.emissiveTexture = grilleTexture;
        grilleMaterial.diffuseColor = Color3.White();
        grilleMaterial.emissiveColor = new Color3(0.32, 0.34, 0.36);
        grilleMaterial.specularColor = Color3.Black();
        grilleMaterial.maxSimultaneousLights = 8;

        const mirrorTexture = new DynamicTexture(
            "cockpit-mirror-texture",
            { width: 128, height: 32 },
            this.scene,
            true,
        );
        const mirrorContext = mirrorTexture.getContext() as unknown as CanvasRenderingContext2D;
        const mirrorGradient = mirrorContext.createLinearGradient(0, 0, 0, 32);
        mirrorGradient.addColorStop(0, "#263441");
        mirrorGradient.addColorStop(0.55, "#3a4a57");
        mirrorGradient.addColorStop(0.62, "#232c33");
        mirrorGradient.addColorStop(1, "#0c1115");
        mirrorContext.fillStyle = mirrorGradient;
        mirrorContext.fillRect(0, 0, 128, 32);
        mirrorTexture.update(false);
        const mirrorMaterial = new StandardMaterial("cockpit-mirror-glass", this.scene);
        mirrorMaterial.diffuseTexture = mirrorTexture;
        mirrorMaterial.emissiveTexture = mirrorTexture;
        mirrorMaterial.diffuseColor = Color3.White();
        mirrorMaterial.specularColor = new Color3(0.55, 0.6, 0.65);
        mirrorMaterial.emissiveColor = new Color3(0.38, 0.42, 0.46);
        mirrorMaterial.backFaceCulling = false;

        const addBox = (
            name: string,
            width: number,
            height: number,
            depth: number,
            x: number,
            y: number,
            z: number,
            material: PBRMaterial | StandardMaterial,
            parent: TransformNode = this.cockpitGroup,
            rotation?: [number, number, number],
        ): Mesh => {
            const mesh = CreateBox(name, { width, height, depth }, this.scene);
            mesh.position.set(x, y, z);
            if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            return mesh;
        };

        const addCylinder = (
            name: string,
            top: number,
            bottom: number,
            height: number,
            tessellation: number,
            x: number,
            y: number,
            z: number,
            material: PBRMaterial | StandardMaterial,
            rotation?: [number, number, number],
            parent: TransformNode = this.cockpitGroup,
        ): Mesh => {
            const mesh = CreateCylinder(
                name,
                {
                    diameterTop: top,
                    diameterBottom: bottom,
                    height,
                    tessellation,
                },
                this.scene,
            );
            mesh.position.set(x, y, z);
            if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            return mesh;
        };

        const addTorus = (
            name: string,
            diameter: number,
            thickness: number,
            tessellation: number,
            x: number,
            y: number,
            z: number,
            material: PBRMaterial | StandardMaterial,
            rotation?: [number, number, number],
            parent: TransformNode = this.cockpitGroup,
        ): Mesh => {
            const mesh = CreateTorus(name, { diameter, thickness, tessellation }, this.scene);
            mesh.position.set(x, y, z);
            if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            return mesh;
        };

        const addSphere = (
            name: string,
            x: number,
            y: number,
            z: number,
            scale: [number, number, number],
            material: PBRMaterial | StandardMaterial,
            parent: TransformNode = this.cockpitGroup,
            rotation?: [number, number, number],
        ): Mesh => {
            const mesh = CreateSphere(name, { diameter: 1, segments: 18 }, this.scene);
            mesh.position.set(x, y, z);
            mesh.scaling.set(scale[0], scale[1], scale[2]);
            if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            return mesh;
        };

        const addStrut = (
            name: string,
            from: Vector3,
            to: Vector3,
            diameter: number,
            material: PBRMaterial | StandardMaterial,
            tessellation = 10,
            parent: TransformNode = this.cockpitGroup,
        ): Mesh => {
            const delta = to.subtract(from);
            const length = Math.max(0.001, delta.length());
            const mesh = CreateCylinder(
                name,
                { diameter, height: length, tessellation },
                this.scene,
            );
            const quaternion = Quaternion.Identity();
            Quaternion.FromUnitVectorsToRef(Vector3.Up(), delta.scale(1 / length), quaternion);
            mesh.rotationQuaternion = quaternion;
            mesh.position.copyFrom(from.add(to).scale(0.5));
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            return mesh;
        };

        const createLineStrip = (
            name: string,
            points: Vector3[],
            side: Vector3,
            material: StandardMaterial,
            repeats = 18,
            parent: TransformNode = this.cockpitGroup,
        ): Mesh => {
            const positions: number[] = [];
            const normals: number[] = [];
            const uvs: number[] = [];
            const indices: number[] = [];
            for (let index = 0; index < points.length; index += 1) {
                const point = points[index]!;
                const left = point.subtract(side);
                const right = point.add(side);
                positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
                const u = (index / (points.length - 1)) * repeats;
                uvs.push(u, 0, u, 1);
                if (index > 0) {
                    const base = (index - 1) * 2;
                    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
                }
            }
            VertexData.ComputeNormals(positions, indices, normals);
            const vertexData = new VertexData();
            vertexData.positions = positions;
            vertexData.indices = indices;
            vertexData.normals = normals;
            vertexData.uvs = uvs;
            const mesh = new Mesh(name, this.scene);
            vertexData.applyToMesh(mesh);
            mesh.material = material;
            mesh.parent = parent;
            mesh.isPickable = false;
            return mesh;
        };

        const wrapDz = (x: number): number => {
            const ax = Math.min(1, Math.abs(x) / 0.7);
            const centre = Math.exp(-(((x - 0.06) / 0.22) ** 2));
            return 0.05 * ax * ax - 0.032 * centre;
        };
        const wrapDy = (x: number): number => {
            const ax = Math.min(1, Math.abs(x) / 0.7);
            return -0.022 * ax * ax;
        };

        const dashSurface = (
            name: string,
            profile: Array<[number, number]>,
            material: PBRMaterial | StandardMaterial,
            columns = 22,
        ): Mesh => {
            const paths: Vector3[][] = [];
            for (let column = 0; column <= columns; column += 1) {
                const x = -0.7 + (1.4 * column) / columns;
                const dz = wrapDz(x);
                const dy = wrapDy(x);
                paths.push(profile.map(([z, y]) => new Vector3(x, y + dy, z + dz)));
            }
            const mesh = CreateRibbon(
                name,
                { pathArray: paths, closePath: false, sideOrientation: Mesh.DOUBLESIDE },
                this.scene,
            );
            mesh.material = material;
            mesh.parent = this.cockpitGroup;
            mesh.isPickable = false;
            return mesh;
        };

        const stripAcross = (
            name: string,
            yLow: number,
            yHigh: number,
            zOffset: number,
            material: PBRMaterial | StandardMaterial,
            x0 = -0.68,
            x1 = 0.68,
            rows = 18,
        ): Mesh => {
            const low: Vector3[] = [];
            const high: Vector3[] = [];
            for (let index = 0; index <= rows; index += 1) {
                const x = x0 + ((x1 - x0) * index) / rows;
                const z = 0.399 + zOffset + wrapDz(x);
                const dy = wrapDy(x);
                low.push(new Vector3(x, yLow + dy, z));
                high.push(new Vector3(x, yHigh + dy, z));
            }
            const mesh = CreateRibbon(
                name,
                { pathArray: [low, high], closePath: false, sideOrientation: Mesh.DOUBLESIDE },
                this.scene,
            );
            mesh.material = material;
            mesh.parent = this.cockpitGroup;
            mesh.isPickable = false;
            return mesh;
        };

        const addVent = (
            name: string,
            x: number,
            y: number,
            z: number,
            width: number,
            height: number,
            parent: TransformNode = this.cockpitGroup,
            rotation?: [number, number, number],
        ): TransformNode => {
            const vent = new TransformNode(name, this.scene);
            vent.parent = parent;
            vent.position.set(x, y, z);
            if (rotation) vent.rotation.set(rotation[0], rotation[1], rotation[2]);
            addBox(`${name}-frame`, width, height, 0.02, 0, 0, 0.008, softTouch, vent);
            addBox(
                `${name}-cavity`,
                width - 0.014,
                height - 0.012,
                0.008,
                0,
                0,
                -0.002,
                piano,
                vent,
            );
            addBox(
                `${name}-slat-a`,
                width - 0.02,
                0.0045,
                0.01,
                0,
                height * 0.15,
                -0.006,
                satin,
                vent,
                [0.25, 0, 0],
            );
            addBox(
                `${name}-slat-b`,
                width - 0.02,
                0.0045,
                0.01,
                0,
                -height * 0.15,
                -0.006,
                satin,
                vent,
                [-0.25, 0, 0],
            );
            addBox(`${name}-tab`, 0.01, height * 0.55, 0.012, 0, 0, -0.008, satin, vent);
            return vent;
        };

        // Cabin floor and console tunnel.
        addBox("cockpit-floor", 1.42, 0.035, 2.4, 0, 0.22, -0.25, carpet);
        addBox("driver-footwell", 0.58, 0.02, 0.72, -0.36, 0.25, 0.44, carpet);
        addBox("passenger-footwell", 0.58, 0.02, 0.72, 0.42, 0.25, 0.44, carpet);
        addBox("front-bulkhead", 1.42, 0.4, 0.06, 0, 0.41, 0.9, carpet);
        addBox("kick-panel-left", 0.05, 0.42, 0.62, -0.7, 0.44, 0.66, carpet);
        addBox("kick-panel-right", 0.05, 0.42, 0.62, 0.7, 0.44, 0.66, carpet);
        addBox("transmission-tunnel", 0.26, 0.18, 1.35, 0.02, 0.36, -0.18, carpet);
        addBox("centre-console", 0.24, 0.2, 0.72, 0.02, 0.52, -0.03, interior);
        addBox("console-armrest", 0.22, 0.05, 0.32, 0.02, 0.652, -0.2, leather);
        addBox("console-stitch-left", 0.006, 0.004, 0.3, -0.074, 0.678, -0.2, stitchThread);
        addBox("console-stitch-right", 0.006, 0.004, 0.3, 0.114, 0.678, -0.2, stitchThread);
        addBox("console-trim", 0.2, 0.012, 0.44, 0.02, 0.63, 0.1, piano);
        addBox("console-carbon", 0.18, 0.004, 0.3, 0.02, 0.641, 0.12, carbon);

        // Hood, cowl and wipers seen through the windshield.
        const hoodPaint = pbr("cockpit-hood-paint", "#232b32", 0.7, 0.3, 1);
        hoodPaint.albedoColor = Color3.FromHexString("#232b32");
        hoodPaint.environmentIntensity = 0.45;
        hoodPaint.clearCoat.isEnabled = true;
        hoodPaint.clearCoat.intensity = 0.22;
        hoodPaint.clearCoat.roughness = 0.28;
        const hoodProfile: Array<[number, number]> = [
            [0.86, 0.922],
            [1.0, 0.93],
            [1.3, 0.938],
            [1.7, 0.935],
            [2.08, 0.91],
            [2.15, 0.88],
        ];
        const hoodPaths: Vector3[][] = [];
        for (let column = 0; column <= 14; column += 1) {
            const x = -0.74 + (1.48 * column) / 14;
            const ax = Math.abs(x) / 0.74;
            const drop = 0.045 * ax * ax;
            hoodPaths.push(
                hoodProfile.map(([z, y]) => new Vector3(x, y - drop, z - 0.035 * ax * ax)),
            );
        }
        const hoodSurface = CreateRibbon(
            "cockpit-hood",
            { pathArray: hoodPaths, closePath: false, sideOrientation: Mesh.DOUBLESIDE },
            this.scene,
        );
        hoodSurface.material = hoodPaint;
        hoodSurface.parent = this.cockpitGroup;
        hoodSurface.isPickable = false;
        addBox("hood-crease-left", 0.012, 0.01, 1.05, -0.4, 0.936, 1.48, softTouch);
        addBox("hood-crease-right", 0.012, 0.01, 1.05, 0.4, 0.936, 1.48, softTouch);
        addBox("windshield-base-trim", 1.3, 0.024, 0.045, 0, 0.905, 0.968, softTouch);
        addBox(
            "wiper-left",
            0.48,
            0.009,
            0.012,
            -0.12,
            0.942,
            1.0,
            trim,
            this.cockpitGroup,
            [0, 0.08, 0.05],
        );
        addBox(
            "wiper-right",
            0.42,
            0.009,
            0.012,
            0.24,
            0.94,
            0.99,
            trim,
            this.cockpitGroup,
            [0, -0.06, 0.04],
        );
        const wiperPivotNode = new TransformNode("wiper-pivot", this.scene);
        wiperPivotNode.parent = this.cockpitGroup;
        wiperPivotNode.position.set(-0.36, 0.94, 0.98);

        // Sculpted dashboard: wrap-around top pad, trimmed belt and soft-touch knee bolster.
        const dashUpper: Array<[number, number]> = [
            [0.402, 0.842],
            [0.404, 0.874],
            [0.432, 0.904],
            [0.487, 0.923],
            [0.563, 0.935],
            [0.665, 0.942],
            [0.775, 0.947],
            [0.868, 0.945],
            [0.924, 0.934],
            [0.952, 0.912],
            [0.958, 0.882],
        ];
        const dashLower: Array<[number, number]> = [
            [0.402, 0.57],
            [0.398, 0.65],
            [0.396, 0.73],
            [0.399, 0.79],
            [0.402, 0.825],
            [0.402, 0.842],
        ];
        dashSurface("dashboard-top", dashUpper, leather);
        dashSurface("dashboard-lower", dashLower, softTouch);
        dashSurface(
            "defrost-vent",
            [
                [0.825, 0.95],
                [0.885, 0.947],
            ],
            rubber,
        );
        stripAcross("dashboard-trim-strip", 0.812, 0.842, -0.006, satin);
        stripAcross("dash-ambient-strip", 0.8035, 0.8095, -0.012, ambientStripMaterial);
        stripAcross("dash-carbon-inlay", 0.7, 0.796, -0.008, carbon, 0.2, 0.63);
        stripAcross("dash-inlay-border-top", 0.796, 0.803, -0.01, satin, 0.2, 0.63);
        stripAcross("dash-inlay-border-bottom", 0.693, 0.7, -0.01, satin, 0.2, 0.63);

        const stitchTopPoints: Vector3[] = [];
        for (let index = 0; index <= 26; index += 1) {
            const x = -0.66 + (1.32 * index) / 26;
            stitchTopPoints.push(new Vector3(x, 0.921 + 0.002 + wrapDy(x), 0.492 + wrapDz(x)));
        }
        createLineStrip(
            "dash-stitch-top",
            stitchTopPoints,
            new Vector3(0, 0, 0.007),
            stitchStripMaterial,
            34,
        );
        const stitchBrowPoints: Vector3[] = [];
        for (let index = 0; index <= 26; index += 1) {
            const x = -0.66 + (1.32 * index) / 26;
            stitchBrowPoints.push(new Vector3(x, 0.876 + wrapDy(x), 0.397 + wrapDz(x) - 0.009));
        }
        createLineStrip(
            "dash-stitch-brow",
            stitchBrowPoints,
            new Vector3(0, 0.005, 0),
            stitchStripMaterial,
            34,
        );

        // Glovebox seam and handle on the passenger side.
        const gloveboxPoints: Vector3[] = [];
        for (let index = 0; index <= 10; index += 1) {
            const x = 0.21 + (0.4 * index) / 10;
            gloveboxPoints.push(new Vector3(x, 0.762 + wrapDy(x), 0.396 + wrapDz(x) - 0.006));
        }
        createLineStrip(
            "glovebox-seam",
            gloveboxPoints,
            new Vector3(0, 0.003, 0),
            stitchStripMaterial,
            10,
        );
        addBox(
            "glovebox-handle",
            0.11,
            0.018,
            0.018,
            0.41,
            0.792 + wrapDy(0.41),
            0.39 + wrapDz(0.41) - 0.004,
            satin,
        );

        // Instrument binnacle arch with recessed analogue dials.
        const binnacleProfile: Array<[number, number]> = [
            [0.75, 0.95],
            [0.72, 1.01],
            [0.685, 1.05],
            [0.645, 1.08],
            [0.6, 1.09],
            [0.562, 1.064],
        ];
        const binnaclePaths: Vector3[][] = [];
        for (let column = 0; column <= 12; column += 1) {
            const x = -0.545 + (0.37 * column) / 12;
            const t = (x + 0.36) / 0.185;
            const drop = -0.024 * t * t;
            binnaclePaths.push(
                binnacleProfile.map(([z, y]) => new Vector3(x, y + drop, z + 0.012 * t * t)),
            );
        }
        const binnacleHood = CreateRibbon(
            "binnacle-hood",
            { pathArray: binnaclePaths, closePath: false, sideOrientation: Mesh.DOUBLESIDE },
            this.scene,
        );
        binnacleHood.material = leather;
        binnacleHood.parent = this.cockpitGroup;
        binnacleHood.isPickable = false;
        const binnacleStitch: Vector3[] = [];
        for (let index = 0; index <= 10; index += 1) {
            const x = -0.5 + (0.28 * index) / 10;
            const t = (x + 0.36) / 0.185;
            binnacleStitch.push(new Vector3(x, 1.093 - 0.024 * t * t, 0.618 + 0.012 * t * t));
        }
        createLineStrip(
            "binnacle-stitch",
            binnacleStitch,
            new Vector3(0, 0, 0.005),
            stitchStripMaterial,
            12,
        );

        const gaugeTilt = new TransformNode("gauge-tilt", this.scene);
        gaugeTilt.parent = this.cockpitGroup;
        gaugeTilt.position.set(-0.36, 1.006, 0.63);
        gaugeTilt.rotation.x = 0.12;
        addBox("gauge-backing", 0.376, 0.17, 0.02, 0, -0.01, 0.032, piano, gaugeTilt);
        addBox("gauge-brow-trim", 0.392, 0.007, 0.012, 0, 0.082, 0.012, satin, gaugeTilt);
        const tachMaterial = this.createDialMaterial(
            "gauge-tach",
            this.createDialTexture(
                "gauge-tach-texture",
                this.tachMaxRpm / 1000,
                "rpm x1000",
                Math.min(0.95, this.config.engine.redlineRpm / this.tachMaxRpm),
            ),
        );
        this.tachDialMaterial = tachMaterial;
        const speedMaterial = this.createDialMaterial(
            "gauge-speed",
            this.createDialTexture("gauge-speed-texture", this.speedoMaxKph, "km/h", 0.82),
        );
        this.speedDialMaterial = speedMaterial;
        const dials: Array<{
            name: string;
            offset: number;
            face: StandardMaterial;
            needle: StandardMaterial;
        }> = [
            { name: "tach", offset: -0.09, face: tachMaterial, needle: needleMaterial },
            { name: "speed", offset: 0.09, face: speedMaterial, needle: speedNeedleMaterial },
        ];
        for (const dial of dials) {
            addTorus(
                `gauge-bezel-${dial.name}`,
                0.16,
                0.012,
                28,
                dial.offset,
                0,
                0.006,
                satin,
                [Math.PI / 2, 0, 0],
                gaugeTilt,
            );
            const face = this.createPanel(
                `gauge-face-${dial.name}`,
                0.148,
                0.148,
                dial.face,
                gaugeTilt,
            );
            face.position.set(dial.offset, 0, 0.004);
            const needlePivot = new TransformNode(`gauge-needle-${dial.name}`, this.scene);
            needlePivot.parent = gaugeTilt;
            needlePivot.position.set(dial.offset, 0, -0.006);
            needlePivot.rotation.z = 2.4;
            const needle = CreateBox(
                `gauge-needle-mesh-${dial.name}`,
                { width: 0.006, height: 0.06, depth: 0.003 },
                this.scene,
            );
            needle.position.y = 0.028;
            needle.material = dial.needle;
            needle.parent = needlePivot;
            needle.isPickable = false;
            if (dial.name === "tach") this.tachNeedleNode = needlePivot;
            else this.speedNeedleNode = needlePivot;
        }

        // Centre stack: piano fascia, display, vents, climate dials and switches.
        const stack = new TransformNode("centre-stack", this.scene);
        stack.parent = this.cockpitGroup;
        stack.position.set(0.055, 0.78, 0.325);
        stack.rotation.x = 0.12;
        addBox(
            "centre-stack-housing",
            0.3,
            0.34,
            0.2,
            0.055,
            0.76,
            0.45,
            softTouch,
            this.cockpitGroup,
            [0.12, 0, 0],
        );
        addBox("infotainment-bezel", 0.3, 0.345, 0.026, 0, 0.005, 0.014, piano, stack);
        addBox("infotainment-frame", 0.25, 0.158, 0.006, 0, 0.063, 0.003, satin, stack);
        const infoScreen = this.createPanel(
            "infotainment-screen",
            0.234,
            0.14,
            screenMaterial,
            stack,
        );
        infoScreen.position.set(0, 0.063, -0.006);
        addVent("centre-vent-left", -0.061, 0.146, -0.004, 0.112, 0.04, stack);
        addVent("centre-vent-right", 0.061, 0.146, -0.004, 0.112, 0.04, stack);
        for (const [index, x] of [-0.062, 0.062].entries()) {
            addCylinder(
                `climate-dial-${index}`,
                0.046,
                0.05,
                0.022,
                22,
                x,
                -0.072,
                -0.004,
                satin,
                [Math.PI / 2, 0, 0],
                stack,
            );
            addTorus(
                `climate-dial-ring-${index}`,
                0.054,
                0.005,
                22,
                x,
                -0.072,
                0.004,
                piano,
                [Math.PI / 2, 0, 0],
                stack,
            );
            addBox(
                `climate-dial-marker-${index}`,
                0.004,
                0.014,
                0.004,
                x,
                -0.062,
                -0.016,
                stitchThread,
                stack,
            );
        }
        addCylinder(
            "climate-dial-volume",
            0.028,
            0.028,
            0.018,
            20,
            0.0,
            -0.072,
            -0.006,
            satin,
            [Math.PI / 2, 0, 0],
            stack,
        );
        addBox("hazard-bezel", 0.06, 0.03, 0.008, 0, -0.136, -0.001, satin, stack);
        addBox("hazard-button", 0.048, 0.02, 0.01, 0, -0.136, -0.006, hazardMaterial, stack);
        addCylinder(
            "start-button-ring",
            0.036,
            0.036,
            0.012,
            20,
            0.096,
            -0.136,
            -0.004,
            satin,
            [Math.PI / 2, 0, 0],
            stack,
        );
        addCylinder(
            "start-button",
            0.022,
            0.022,
            0.014,
            18,
            0.096,
            -0.136,
            -0.008,
            piano,
            [Math.PI / 2, 0, 0],
            stack,
        );
        addBox(
            "centre-stack-stitch",
            0.26,
            0.004,
            0.006,
            0,
            -0.166,
            -0.002,
            stitchStripMaterial,
            stack,
        );

        addVent(
            "dash-vent-left",
            -0.6,
            0.876,
            0.452,
            0.115,
            0.048,
            this.cockpitGroup,
            [0.12, -0.18, 0],
        );
        addVent(
            "dash-vent-passenger",
            0.415,
            0.876,
            0.442,
            0.125,
            0.048,
            this.cockpitGroup,
            [0.12, 0.12, 0],
        );

        // Header, slim pillars, visors and mirror.
        addBox("headliner", 1.24, 0.018, 1.36, 0, 1.456, -0.34, headliner);
        addBox("windshield-header", 1.2, 0.03, 0.07, 0, 1.432, 0.31, headliner);
        for (const side of [-1, 1]) {
            addStrut(
                `windshield-pillar-${side}`,
                new Vector3(side * 0.652, 1.005, 0.7),
                new Vector3(side * 0.605, 1.425, 0.325),
                0.04,
                softTouch,
                10,
            );
            addBox(`sun-visor-${side}`, 0.37, 0.012, 0.1, side * 0.34, 1.437, 0.255, headliner);
            addBox(`sun-visor-hinge-${side}`, 0.03, 0.02, 0.03, side * 0.545, 1.425, 0.3, satin);
            addBox(`window-sill-${side}`, 0.05, 0.035, 1.3, side * 0.685, 1.0, -0.15, softTouch);
            addCylinder(
                `window-sill-roll-${side}`,
                0.056,
                0.056,
                1.32,
                12,
                side * 0.682,
                1.002,
                -0.15,
                softTouch,
                [Math.PI / 2, 0, 0],
            );
            addBox(`b-pillar-trim-${side}`, 0.05, 0.42, 0.07, side * 0.672, 1.19, -0.7, softTouch);
        }
        const mirror = new TransformNode("rear-view-mirror", this.scene);
        mirror.parent = this.cockpitGroup;
        mirror.position.set(-0.24, 1.365, 0.4);
        mirror.rotation.set(-0.18, 0.06, 0);
        addBox("rear-view-mirror-housing", 0.15, 0.042, 0.02, 0, 0, 0, piano, mirror);
        const mirrorGlass = this.createPanel(
            "rear-view-mirror-glass",
            0.13,
            0.03,
            mirrorMaterial,
            mirror,
        );
        mirrorGlass.position.set(0, 0, -0.0115);
        addBox(
            "rear-view-stem",
            0.012,
            0.07,
            0.012,
            0,
            0.05,
            0.03,
            softTouch,
            mirror,
            [0.55, 0, 0],
        );

        // Door panels with armrests, handles, speakers and ambient line.
        for (const side of [-1, 1]) {
            addBox(`door-card-${side}`, 0.04, 0.68, 1.2, side * 0.706, 0.6, -0.18, leather);
            addBox(
                `door-card-upper-${side}`,
                0.046,
                0.11,
                1.22,
                side * 0.703,
                0.955,
                -0.18,
                softTouch,
            );
            addBox(`door-card-insert-${side}`, 0.02, 0.24, 0.9, side * 0.69, 0.74, -0.2, softTouch);
            addCylinder(
                `door-armrest-${side}`,
                0.07,
                0.07,
                0.54,
                16,
                side * 0.636,
                0.8,
                -0.22,
                softTouch,
                [Math.PI / 2, 0, 0],
            );
            addBox(`door-handle-pocket-${side}`, 0.024, 0.05, 0.17, side * 0.684, 0.9, 0.14, piano);
            addBox(`door-handle-${side}`, 0.018, 0.018, 0.13, side * 0.671, 0.908, 0.14, satin);
            addTorus(
                `door-speaker-ring-${side}`,
                0.158,
                0.012,
                24,
                side * 0.682,
                0.585,
                -0.28,
                satin,
                [0, 0, Math.PI / 2],
            );
            addCylinder(
                `door-speaker-${side}`,
                0.142,
                0.142,
                0.012,
                24,
                side * 0.692,
                0.585,
                -0.28,
                grilleMaterial,
                [0, 0, Math.PI / 2],
            );
            addBox(
                `door-ambient-${side}`,
                0.008,
                0.006,
                1.05,
                side * 0.683,
                0.872,
                -0.16,
                ambientStripMaterial,
            );
            addBox(`door-trim-${side}`, 0.01, 0.012, 1.06, side * 0.686, 0.86, -0.16, satin);
            addBox(`door-top-trim-${side}`, 0.012, 0.008, 1.24, side * 0.674, 0.992, -0.15, satin);
            addBox(
                `door-top-stitch-${side}`,
                0.006,
                0.005,
                1.22,
                side * 0.681,
                0.94,
                -0.18,
                stitchThread,
            );
            addBox(
                `door-stitch-${side}`,
                0.006,
                0.005,
                1.08,
                side * 0.683,
                0.918,
                -0.18,
                stitchThread,
            );
        }

        // Front seats with sculpted cushions, bolsters, headrests and plaid inserts.
        const plaidTexture = new DynamicTexture(
            "golf-plaid",
            { width: 256, height: 256 },
            this.scene,
            true,
        );
        const plaidContext = plaidTexture.getContext();
        plaidContext.fillStyle = "#101113";
        plaidContext.fillRect(0, 0, 256, 256);
        for (let index = 0; index < 8; index += 1) {
            plaidContext.fillStyle =
                index % 2 === 0 ? "rgba(125, 22, 28, 0.55)" : "rgba(196, 190, 175, 0.18)";
            plaidContext.fillRect(index * 32, 0, 8, 256);
            plaidContext.fillRect(0, index * 32, 256, 6);
        }
        plaidTexture.update(false);
        plaidTexture.wrapU = Texture.WRAP_ADDRESSMODE;
        plaidTexture.wrapV = Texture.WRAP_ADDRESSMODE;
        plaidTexture.uScale = 2.2;
        plaidTexture.vScale = 2.2;
        const plaidMaterial = new PBRMaterial("golf-plaid-material", this.scene);
        plaidMaterial.albedoTexture = plaidTexture;
        plaidMaterial.metallic = 0;
        plaidMaterial.roughness = 0.92;
        plaidMaterial.environmentIntensity = 0.9;
        plaidMaterial.maxSimultaneousLights = 8;
        for (const [label, x] of [
            ["driver", -0.36],
            ["passenger", 0.42],
        ] as Array<[string, number]>) {
            const seatBase = new TransformNode(`${label}-seat-base-node`, this.scene);
            seatBase.parent = this.cockpitGroup;
            seatBase.position.set(x, 0.47, -0.34);
            addSphere(
                `${label}-seat-cushion`,
                0,
                0.02,
                0,
                [0.49, 0.15, 0.52],
                seatMaterial,
                seatBase,
            );
            for (const side of [-1, 1]) {
                addCylinder(
                    `${label}-seat-cushion-bolster-${side}`,
                    0.1,
                    0.09,
                    0.44,
                    14,
                    side * 0.225,
                    0.045,
                    0.02,
                    seatMaterial,
                    [Math.PI / 2, 0, 0],
                    seatBase,
                );
            }
            addBox(
                `${label}-seat-plaid-cushion`,
                0.3,
                0.012,
                0.34,
                0,
                0.066,
                -0.02,
                plaidMaterial,
                seatBase,
            );
            addBox(`${label}-seat-rail-left`, 0.04, 0.04, 0.46, -0.2, 0.02, 0, satin, seatBase);
            addBox(`${label}-seat-rail-right`, 0.04, 0.04, 0.46, 0.2, 0.02, 0, satin, seatBase);

            const seatBack = new TransformNode(`${label}-seat-back-node`, this.scene);
            seatBack.parent = this.cockpitGroup;
            seatBack.position.set(x, 0.78, -0.68);
            seatBack.rotation.x = -0.14;
            addBox(`${label}-seat-back-core`, 0.4, 0.54, 0.1, 0, 0, 0, seatMaterial, seatBack);
            for (const side of [-1, 1]) {
                addCylinder(
                    `${label}-seat-back-bolster-${side}`,
                    0.105,
                    0.095,
                    0.56,
                    14,
                    side * 0.215,
                    0.0,
                    0.01,
                    seatMaterial,
                    undefined,
                    seatBack,
                );
            }
            addBox(
                `${label}-seat-plaid-panel`,
                0.3,
                0.42,
                0.014,
                0,
                0,
                0.052,
                plaidMaterial,
                seatBack,
            );
            addBox(
                `${label}-seat-stitch-left`,
                0.006,
                0.42,
                0.012,
                -0.162,
                0,
                0.058,
                stitchThread,
                seatBack,
            );
            addBox(
                `${label}-seat-stitch-right`,
                0.006,
                0.42,
                0.012,
                0.162,
                0,
                0.058,
                stitchThread,
                seatBack,
            );
            addSphere(
                `${label}-headrest`,
                0,
                0.36,
                -0.015,
                [0.27, 0.2, 0.12],
                seatMaterial,
                seatBack,
            );
            addBox(
                `${label}-headrest-plaid`,
                0.15,
                0.12,
                0.008,
                0,
                0.36,
                0.046,
                plaidMaterial,
                seatBack,
            );
            for (const side of [-1, 1]) {
                addCylinder(
                    `${label}-headrest-post-${side}`,
                    0.014,
                    0.014,
                    0.1,
                    10,
                    side * 0.07,
                    0.255,
                    -0.02,
                    satin,
                    undefined,
                    seatBack,
                );
            }
            addBox(
                `${label}-seatbelt`,
                0.045,
                0.52,
                0.012,
                x + 0.15,
                0.82,
                -0.72,
                softTouch,
                this.cockpitGroup,
                [-0.14, 0, 0.07],
            );
        }

        // Rear bench silhouette behind the front seats.
        addBox("rear-bench", 1.06, 0.14, 0.48, 0.03, 0.5, -1.08, seatMaterial);
        addBox(
            "rear-bench-back",
            1.02,
            0.44,
            0.12,
            0.03,
            0.78,
            -1.35,
            seatMaterial,
            this.cockpitGroup,
            [0.16, 0, 0],
        );
        for (const side of [-1, 1]) {
            addSphere(
                "rear-headrest",
                0.03 + side * 0.27,
                1.04,
                -1.33,
                [0.25, 0.19, 0.11],
                seatMaterial,
            );
        }

        // Steering wheel: thick stitched rim, three spokes, hub, buttons, column and stalks.
        const wheelPivot = new TransformNode("steering-pivot", this.scene);
        wheelPivot.parent = this.cockpitGroup;
        wheelPivot.position.set(-0.36, 0.875, 0.36);
        wheelPivot.rotation.x = -0.34;
        const steeringSpin = new TransformNode("steering-spin", this.scene);
        steeringSpin.parent = wheelPivot;
        this.steeringSpinNode = steeringSpin;
        addTorus(
            "steering-wheel",
            0.37,
            0.046,
            44,
            0,
            0,
            0,
            wheelLeather,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        addTorus(
            "steering-rim-stitch",
            0.388,
            0.004,
            44,
            0,
            0,
            -0.0215,
            stitchThread,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        for (const angle of [0.02, Math.PI - 0.02, Math.PI * 1.5]) {
            addBox(
                "steering-spoke",
                0.036,
                0.135,
                0.02,
                Math.cos(angle) * 0.105,
                Math.sin(angle) * 0.105,
                -0.006,
                softTouch,
                steeringSpin,
                [0, 0, angle - Math.PI / 2],
            );
            addBox(
                "steering-spoke-trim",
                0.018,
                0.1,
                0.006,
                Math.cos(angle) * 0.1,
                Math.sin(angle) * 0.1,
                -0.019,
                satin,
                steeringSpin,
                [0, 0, angle - Math.PI / 2],
            );
        }
        addCylinder(
            "steering-hub",
            0.12,
            0.12,
            0.04,
            28,
            0,
            0,
            0,
            wheelLeather,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        addCylinder(
            "steering-hub-face",
            0.092,
            0.092,
            0.012,
            28,
            0,
            0,
            -0.024,
            piano,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        addTorus(
            "steering-badge-ring",
            0.05,
            0.006,
            24,
            0,
            0,
            -0.031,
            chrome,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        addCylinder(
            "steering-badge",
            0.04,
            0.04,
            0.006,
            24,
            0,
            0,
            -0.033,
            satin,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        for (const side of [-1, 1]) {
            for (const vertical of [-1, 1]) {
                addBox(
                    "steering-button",
                    0.026,
                    0.011,
                    0.008,
                    side * 0.074,
                    vertical * 0.013,
                    -0.018,
                    piano,
                    steeringSpin,
                );
            }
        }
        addCylinder("steering-column", 0.05, 0.05, 0.26, 14, -0.36, 0.878, 0.5, softTouch, [
            Math.PI / 2,
            0,
            0,
        ]);
        addCylinder("steering-shroud", 0.075, 0.115, 0.24, 18, -0.36, 0.878, 0.5, softTouch, [
            Math.PI / 2,
            0,
            0,
        ]);
        addBox("stalk-left", 0.14, 0.016, 0.018, -0.48, 0.888, 0.44, softTouch);
        addBox("stalk-left-cap", 0.022, 0.028, 0.028, -0.555, 0.888, 0.44, satin);
        addBox("stalk-right", 0.12, 0.016, 0.018, -0.24, 0.852, 0.44, softTouch);
        addBox("stalk-right-cap", 0.022, 0.028, 0.028, -0.185, 0.852, 0.44, satin);

        // Gear lever, boot, stitched knob with shift pattern.
        addCylinder(
            "gear-boot-ring",
            0.135,
            0.135,
            0.012,
            24,
            this.leverBase.x,
            this.leverBase.y - 0.1,
            this.leverBase.z,
            satin,
        );
        const leverBoot = CreateCylinder(
            "gear-boot",
            { diameterTop: 0.056, diameterBottom: 0.15, height: 0.11, tessellation: 18 },
            this.scene,
        );
        leverBoot.position.set(this.leverBase.x, this.leverBase.y - 0.045, this.leverBase.z);
        leverBoot.material = leather;
        leverBoot.parent = this.cockpitGroup;
        const arm = CreateCylinder(
            "gear-lever-arm",
            { diameter: 0.022, height: 1, tessellation: 12 },
            this.scene,
        );
        arm.material = satin;
        arm.parent = this.cockpitGroup;
        arm.isPickable = false;
        const knob = CreateSphere("gear-knob", { diameter: 0.07, segments: 20 }, this.scene);
        knob.material = leather;
        knob.parent = this.cockpitGroup;
        knob.isPickable = false;
        const knobCollar = CreateCylinder(
            "gear-knob-collar",
            { diameterTop: 0.038, diameterBottom: 0.032, height: 0.035, tessellation: 16 },
            this.scene,
        );
        knobCollar.position.y = -0.035;
        knobCollar.material = satin;
        knobCollar.parent = knob;
        knobCollar.isPickable = false;
        const shiftPatternTexture = new DynamicTexture(
            "gear-shift-pattern-texture",
            { width: 128, height: 128 },
            this.scene,
            true,
        );
        const shiftContext =
            shiftPatternTexture.getContext() as unknown as CanvasRenderingContext2D;
        shiftContext.fillStyle = "#101214";
        shiftContext.fillRect(0, 0, 128, 128);
        shiftContext.strokeStyle = "#c9b690";
        shiftContext.fillStyle = "#c9b690";
        shiftContext.lineWidth = 5;
        shiftContext.beginPath();
        shiftContext.moveTo(28, 34);
        shiftContext.lineTo(28, 96);
        shiftContext.moveTo(64, 34);
        shiftContext.lineTo(64, 96);
        shiftContext.moveTo(100, 34);
        shiftContext.lineTo(100, 96);
        shiftContext.moveTo(28, 65);
        shiftContext.lineTo(100, 65);
        shiftContext.stroke();
        shiftContext.font = '700 20px "Noto Sans"';
        shiftContext.textAlign = "center";
        shiftContext.textBaseline = "middle";
        shiftContext.fillText("1", 28, 22);
        shiftContext.fillText("3", 64, 22);
        shiftContext.fillText("5", 100, 22);
        shiftContext.fillText("2", 28, 108);
        shiftContext.fillText("4", 64, 108);
        shiftContext.fillText("6", 100, 108);
        shiftPatternTexture.update(false);
        const shiftPatternMaterial = new StandardMaterial("gear-shift-pattern", this.scene);
        shiftPatternMaterial.diffuseTexture = shiftPatternTexture;
        shiftPatternMaterial.emissiveTexture = shiftPatternTexture;
        shiftPatternMaterial.emissiveColor = new Color3(0.4, 0.37, 0.31);
        shiftPatternMaterial.specularColor = Color3.Black();
        shiftPatternMaterial.backFaceCulling = false;
        const shiftPattern = CreatePlane(
            "gear-shift-pattern-cap",
            { width: 0.038, height: 0.038 },
            this.scene,
        );
        shiftPattern.rotation.x = -Math.PI / 2;
        shiftPattern.position.y = 0.0355;
        shiftPattern.material = shiftPatternMaterial;
        shiftPattern.parent = knob;
        shiftPattern.isPickable = false;

        const handbrakePivot = new TransformNode("handbrake-pivot", this.scene);
        handbrakePivot.parent = this.cockpitGroup;
        handbrakePivot.position.set(0.25, 0.5, 0.04);
        handbrakePivot.rotation.x = -0.18;
        this.handbrakePivot = handbrakePivot;
        const handbrakeBoot = CreateCylinder(
            "handbrake-boot",
            { diameterTop: 0.03, diameterBottom: 0.09, height: 0.07, tessellation: 16 },
            this.scene,
        );
        handbrakeBoot.position.y = 0.02;
        handbrakeBoot.material = leather;
        handbrakeBoot.parent = handbrakePivot;
        handbrakeBoot.isPickable = false;
        const handbrakeShaft = CreateCylinder(
            "handbrake-shaft",
            { diameter: 0.016, height: 0.18, tessellation: 12 },
            this.scene,
        );
        handbrakeShaft.position.y = 0.11;
        handbrakeShaft.material = satin;
        handbrakeShaft.parent = handbrakePivot;
        handbrakeShaft.isPickable = false;
        const handbrakeGrip = CreateCylinder(
            "handbrake-grip",
            { diameterTop: 0.026, diameterBottom: 0.034, height: 0.11, tessellation: 18 },
            this.scene,
        );
        handbrakeGrip.position.y = 0.215;
        handbrakeGrip.material = leather;
        handbrakeGrip.parent = handbrakePivot;
        handbrakeGrip.isPickable = false;
        const handbrakeButton = CreateCylinder(
            "handbrake-button",
            { diameter: 0.014, height: 0.022, tessellation: 12 },
            this.scene,
        );
        handbrakeButton.position.set(0, 0.272, 0.006);
        handbrakeButton.material = chrome;
        handbrakeButton.parent = handbrakePivot;
        handbrakeButton.isPickable = false;

        // Pedals (kept at the original mount points so travel animation still reads).
        const pedalPositions: Array<[string, number]> = [
            ["clutch", -0.55],
            ["brake", -0.44],
            ["throttle", -0.33],
        ];
        for (const [name, x] of pedalPositions) {
            const pedal = CreateBox(
                `pedal-${name}`,
                { width: 0.078, height: 0.135, depth: 0.026 },
                this.scene,
            );
            pedal.position.set(x, 0.29, 0.42);
            pedal.rotation.x = -0.35;
            pedal.material = satin;
            pedal.parent = this.cockpitGroup;
            pedal.isPickable = false;
            for (const offset of [-0.036, 0, 0.036]) {
                const grip = CreateBox(
                    `pedal-grip-${name}`,
                    { width: 0.062, height: 0.009, depth: 0.009 },
                    this.scene,
                );
                grip.position.set(0, offset, 0.015);
                grip.material = rubber;
                grip.parent = pedal;
                grip.isPickable = false;
            }
            this.pedalMeshes.push({ mesh: pedal, baseY: 0.29, baseRotation: -0.35 });
        }
        const deadPedal = CreateBox(
            "dead-pedal",
            { width: 0.1, height: 0.17, depth: 0.024 },
            this.scene,
        );
        deadPedal.position.set(-0.65, 0.31, 0.44);
        deadPedal.rotation.x = -0.35;
        deadPedal.rotation.z = 0.12;
        deadPedal.material = satin;
        deadPedal.parent = this.cockpitGroup;
        deadPedal.isPickable = false;
        for (const offset of [-0.045, 0, 0.045]) {
            const grip = CreateBox(
                "dead-pedal-grip",
                { width: 0.08, height: 0.009, depth: 0.009 },
                this.scene,
            );
            grip.position.set(0, offset, 0.014);
            grip.material = rubber;
            grip.parent = deadPedal;
            grip.isPickable = false;
        }

        // Warm cabin fill so the sculpted surfaces read without the sun (excluded from cockpit).
        const cabinLamp = new PointLight(
            "cockpit-ambient",
            new Vector3(-0.16, 1.12, 0.1),
            this.scene,
        );
        cabinLamp.parent = this.cockpitGroup;
        cabinLamp.diffuse = new Color3(1, 0.86, 0.7);
        cabinLamp.specular = new Color3(1, 0.84, 0.66);
        cabinLamp.intensity = 0.85;
        cabinLamp.range = 3.2;
        this.cockpitLight = cabinLamp;

        const cockpitFill = new DirectionalLight(
            "cockpit-fill",
            new Vector3(0.25, -0.9, 0.3),
            this.scene,
        );
        cockpitFill.diffuse = new Color3(1, 0.94, 0.86);
        cockpitFill.specular = new Color3(0.5, 0.47, 0.42);
        cockpitFill.intensity = 1.4;
        cockpitFill.includedOnlyMeshes = this.cockpitGroup.getChildMeshes();
    }

    private drawCockpitScreen(state: VehicleRenderState | null): void {
        const texture = this.cockpitScreenTexture;
        if (!texture) return;
        const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
        const W = 512;
        const H = 320;
        const fps = (value: number, fallback = 0): number =>
            Number.isFinite(value) ? value : fallback;
        const clamp = (value: number): number => Math.max(0, Math.min(1, value));
        const rounded = (x: number, y: number, w: number, h: number, r: number): void => {
            const radius = Math.min(r, w / 2, h / 2);
            ctx.beginPath();
            ctx.moveTo(x + radius, y);
            ctx.arcTo(x + w, y, x + w, y + h, radius);
            ctx.arcTo(x + w, y + h, x, y + h, radius);
            ctx.arcTo(x, y + h, x, y, radius);
            ctx.arcTo(x, y, x + w, y, radius);
            ctx.closePath();
        };
        const fillRound = (
            x: number,
            y: number,
            w: number,
            h: number,
            r: number,
            fill: string,
            stroke?: string,
        ): void => {
            rounded(x, y, w, h, r);
            ctx.fillStyle = fill;
            ctx.fill();
            if (stroke) {
                ctx.strokeStyle = stroke;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        };

        const background = ctx.createLinearGradient(0, 0, 0, H);
        background.addColorStop(0, "#0c1822");
        background.addColorStop(1, "#04090d");
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = "rgba(95, 170, 205, 0.12)";
        ctx.fillRect(0, 0, W, 40);
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = "left";
        ctx.fillStyle = "#e8b04b";
        ctx.font = '700 23px "Noto Sans"';
        ctx.fillText("BITE POINT", 20, 28);

        // Header status badges, right aligned.
        const badges: Array<[string, string, string]> = [];
        if (state?.launchControlActive) badges.push(["Launch", "#ffe4b0", "#3a2910"]);
        if (state?.handbrake) badges.push(["Handbrake", "#ffd6cd", "#3d1c18"]);
        if (state?.wheelLocked) badges.push(["Wheel lock", "#ffd6cd", "#3d1c18"]);
        if (state?.engineRunning ?? false) badges.push(["Engine on", "#b9e8c4", "#12301f"]);
        else badges.push(["Engine off", "#ddc4be", "#351b17"]);
        let badgeRight = W - 14;
        ctx.font = '600 15px "Noto Sans"';
        for (const [label, color, background] of badges) {
            const width = Math.ceil(ctx.measureText(label).width) + 14;
            badgeRight -= width;
            fillRound(badgeRight, 9, width, 24, 5, background);
            ctx.fillStyle = color;
            ctx.textAlign = "left";
            ctx.fillText(label, badgeRight + 7, 26);
            badgeRight -= 4;
        }

        const speed = state ? Math.max(0, fps(state.speedKph)) : 0;
        const gear = state?.gearLabel ?? "N";
        const rpm = state ? Math.max(0, fps(state.rpm)) : 0;
        const redline = this.config.engine.redlineRpm;
        const rpmScale = Math.max(1000, Math.ceil((redline * 1.1) / 1000) * 1000);
        const rpmFraction = clamp(rpm / rpmScale);
        const redlineFraction = clamp(redline / rpmScale);

        // Speed.
        ctx.textAlign = "left";
        ctx.fillStyle = "#9fb4c0";
        ctx.font = '600 15px "Noto Sans"';
        ctx.fillText("SPEED", 24, 64);
        const speedText = Math.round(speed).toString();
        ctx.fillStyle = "#f4f8fa";
        ctx.font = '700 86px "Noto Sans"';
        ctx.fillText(speedText, 22, 136);
        const speedWidth = ctx.measureText(speedText).width;
        ctx.fillStyle = "#a8bcc8";
        ctx.font = '600 20px "Noto Sans"';
        ctx.fillText("km/h", 22 + speedWidth + 10, 133);

        // Gear.
        fillRound(356, 50, 132, 92, 10, "#0a141c", "#c58a3c");
        ctx.textAlign = "center";
        ctx.fillStyle = "#9bb0bc";
        ctx.font = '600 15px "Noto Sans"';
        ctx.fillText("GEAR", 422, 72);
        ctx.fillStyle = "#e8b04b";
        ctx.font = '700 58px "Noto Sans"';
        ctx.fillText(gear, 422, 126);
        ctx.textAlign = "left";

        // RPM bar.
        ctx.fillStyle = "#9fb4c0";
        ctx.font = '600 15px "Noto Sans"';
        ctx.fillText("RPM", 24, 158);
        ctx.textAlign = "right";
        ctx.fillStyle = "#dce7ee";
        ctx.font = '600 17px "Noto Sans"';
        ctx.fillText(`${Math.round(rpm)} rpm`, W - 24, 158);
        ctx.textAlign = "left";
        fillRound(24, 165, W - 48, 13, 6, "#16242f");
        fillRound(
            24 + (W - 48) * redlineFraction,
            165,
            (W - 48) * (1 - redlineFraction),
            13,
            6,
            "rgba(196, 74, 52, 0.35)",
        );
        const rpmColor =
            rpm > redline * 0.92 ? "#ff856e" : rpm > redline * 0.75 ? "#f0b64c" : "#5fc0df";
        if (rpmFraction > 0) {
            fillRound(24, 165, Math.max(6, (W - 48) * rpmFraction), 13, 6, rpmColor);
        }

        // Pedal bars.
        const pedalRows: Array<[string, number, string]> = [];
        const clutchMode = state?.clutchMode ? ` ${state.clutchMode}` : "";
        pedalRows.push([
            `Clutch${clutchMode}`,
            state ? clamp(fps(state.clutchPedal)) : 0,
            "#6fb1ff",
        ]);
        pedalRows.push(["Throttle", state ? clamp(fps(state.throttle)) : 0, "#79d68a"]);
        pedalRows.push(["Brake", state ? clamp(fps(state.brake)) : 0, "#ff7f70"]);
        let pedalY = 188;
        for (const [label, value, color] of pedalRows) {
            ctx.fillStyle = "#a9bcc7";
            ctx.font = '600 14px "Noto Sans"';
            ctx.fillText(label, 24, pedalY + 12);
            fillRound(132, pedalY + 1, 270, 13, 6, "#16242f");
            if (value > 0.005) {
                fillRound(132, pedalY + 1, Math.max(6, 270 * value), 13, 6, color);
            }
            ctx.textAlign = "right";
            ctx.fillStyle = value > 0.005 ? "#eef5f8" : "#6f8592";
            ctx.font = '600 16px "Noto Sans"';
            ctx.fillText(`${Math.round(value * 100)}%`, W - 24, pedalY + 13);
            ctx.textAlign = "left";
            pedalY += 26;
        }

        // Footer statistics.
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(24, 272, W - 48, 1);
        const steering = state?.steeringInput ?? 0;
        const steeringText =
            Math.abs(steering) < 0.02
                ? "Centre"
                : `${steering < 0 ? "Left" : "Right"} ${Math.round(Math.abs(steering) * 100)}%`;
        const stats: Array<[string, string]> = [
            ["Torque", `${Math.round(fps(state?.engineTorqueNm ?? 0))} Nm`],
            ["Clutch temp", `${Math.round(fps(state?.clutchTemperatureC ?? 0))} °C`],
            ["Steering", steeringText],
            ["Grip", `${fps(state?.sessionSurfaceMu ?? 1, 1).toFixed(2)}`],
        ];
        const columnWidth = (W - 48) / stats.length;
        for (let index = 0; index < stats.length; index += 1) {
            const x = 24 + index * columnWidth;
            ctx.fillStyle = "#8fa6b3";
            ctx.font = '600 11px "Noto Sans"';
            ctx.fillText(stats[index]![0], x, 287);
            ctx.fillStyle = "#eef5f8";
            ctx.font = '600 16px "Noto Sans"';
            ctx.fillText(stats[index]![1], x, 307);
        }

        texture.update(false);
    }

    private createPanel(
        name: string,
        width: number,
        height: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = new Mesh(name, this.scene);
        const halfWidth = width / 2;
        const halfHeight = height / 2;
        const positions = [
            -halfWidth,
            halfHeight,
            0,
            halfWidth,
            halfHeight,
            0,
            halfWidth,
            -halfHeight,
            0,
            -halfWidth,
            -halfHeight,
            0,
        ];
        const indices = [0, 1, 2, 0, 2, 3];
        const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
        const normals: number[] = [];
        VertexData.ComputeNormals(positions, indices, normals);
        const vertexData = new VertexData();
        vertexData.positions = positions;
        vertexData.indices = indices;
        vertexData.normals = normals;
        vertexData.uvs = uvs;
        vertexData.applyToMesh(mesh);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    private createDialMaterial(name: string, texture: DynamicTexture): StandardMaterial {
        const material = new StandardMaterial(name, this.scene);
        material.diffuseTexture = texture;
        material.emissiveTexture = texture;
        material.diffuseColor = Color3.White();
        material.emissiveColor = new Color3(0.85, 0.88, 0.9);
        material.specularColor = Color3.Black();
        material.useAlphaFromDiffuseTexture = true;
        material.backFaceCulling = false;
        return material;
    }

    private createDialTexture(
        name: string,
        maxValue: number,
        label: string,
        redlineFraction: number,
    ): DynamicTexture {
        const size = 256;
        const texture = new DynamicTexture(name, { width: size, height: size }, this.scene, true);
        const context = texture.getContext();
        const textContext = context as unknown as CanvasRenderingContext2D;
        textContext.textAlign = "center";
        textContext.textBaseline = "middle";
        const cx = size / 2;
        const cy = size / 2;
        const radius = size / 2 - 5;
        context.clearRect(0, 0, size, size);
        const face = context.createRadialGradient(cx, cy - 34, 10, cx, cy, radius);
        face.addColorStop(0, "#3a4147");
        face.addColorStop(0.68, "#1b1f23");
        face.addColorStop(1, "#080a0c");
        context.beginPath();
        context.arc(cx, cy, radius, 0, Math.PI * 2);
        context.fillStyle = face;
        context.fill();
        context.lineWidth = 5;
        context.strokeStyle = "#8f969d";
        context.beginPath();
        context.arc(cx, cy, radius - 2, 0, Math.PI * 2);
        context.stroke();

        const pointAt = (fraction: number, r: number): [number, number] => {
            const angle = Math.PI / 2 + 2.4 - 4.8 * fraction;
            return [cx + Math.cos(angle) * r, cy - Math.sin(angle) * r];
        };
        const majorCount = 6;
        const minorPerMajor = 5;
        const tickCount = majorCount * minorPerMajor;
        for (let index = 0; index <= tickCount; index += 1) {
            const fraction = index / tickCount;
            const major = index % minorPerMajor === 0;
            const inner = pointAt(fraction, radius - (major ? 28 : 20));
            const outer = pointAt(fraction, radius - 9);
            context.beginPath();
            context.moveTo(inner[0], inner[1]);
            context.lineTo(outer[0], outer[1]);
            context.lineWidth = major ? 4 : 2;
            context.strokeStyle = major ? "#e2e5e7" : "#889097";
            context.stroke();
        }
        for (let major = 0; major <= majorCount; major += 1) {
            const fraction = major / majorCount;
            const [x, y] = pointAt(fraction, radius - 48);
            context.fillStyle = "#e8ebed";
            context.font = '600 25px "Noto Sans"';
            context.fillText(String(Math.round(maxValue * fraction)), x, y);
        }
        context.beginPath();
        for (let step = 0; step <= 20; step += 1) {
            const fraction = redlineFraction + (1 - redlineFraction) * (step / 20);
            const [x, y] = pointAt(fraction, radius - 12);
            if (step === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
        }
        context.lineWidth = 7;
        context.strokeStyle = "#c8331d";
        context.stroke();
        context.fillStyle = "#8d959c";
        context.font = '500 16px "Noto Sans"';
        context.fillText(label, cx, cy + 54);
        context.fillStyle = "#0b0d0f";
        context.beginPath();
        context.arc(cx, cy, 12, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "#9aa1a8";
        context.lineWidth = 3;
        context.stroke();
        texture.update(false);
        texture.hasAlpha = true;
        return texture;
    }

    private updateGearLever(state: VehicleRenderState): void {
        if (!this.leverArm || !this.leverKnob) return;
        const gateOffset = (state.shifterGate - 1) * 0.085;
        const slotOffset = state.shifterSlot * -0.085;
        const direction = new Vector3(gateOffset + 0.03, 0.36, slotOffset - 0.08).normalize();
        const length = 0.34;
        const quaternion = Quaternion.Identity();
        Quaternion.FromUnitVectorsToRef(Vector3.Up(), direction, quaternion);
        this.leverArm.rotationQuaternion = quaternion;
        this.leverArm.position.set(
            this.leverBase.x + direction.x * (length / 2),
            this.leverBase.y + direction.y * (length / 2),
            this.leverBase.z + direction.z * (length / 2),
        );
        this.leverArm.scaling.y = length;
        this.leverKnob.position.set(
            this.leverBase.x + direction.x * length,
            this.leverBase.y + direction.y * length,
            this.leverBase.z + direction.z * length,
        );
    }

    private updateHandbrake(state: VehicleRenderState): void {
        if (!this.handbrakePivot) return;
        this.handbrakePivot.rotation.x = -0.18 - (state.handbrake ? 1 : 0) * 0.42;
    }

    private updatePedals(state: VehicleRenderState): void {
        const values = [state.clutchPedal, state.brake, state.throttle];
        for (let index = 0; index < this.pedalMeshes.length; index += 1) {
            const pedal = this.pedalMeshes[index]!;
            const value = values[index] ?? 0;
            pedal.mesh.position.y = pedal.baseY - value * 0.045;
            pedal.mesh.rotation.x = pedal.baseRotation + value * 0.38;
        }
    }

    private updateLights(state: VehicleRenderState): void {
        const forward = Vector3.TransformNormal(
            new Vector3(0, 0, 1),
            this.carRoot.getWorldMatrix(),
        ).normalize();
        for (let index = 0; index < this.headlightSpots.length; index += 1) {
            const light = this.headlightSpots[index]!;
            const local = new Vector3(
                index === 0 ? -0.58 : 0.58,
                0.86,
                this.config.wheelbaseM * (1 - this.config.frontWeightBias) + 1.15,
            );
            const world = Vector3.TransformCoordinates(local, this.carRoot.getWorldMatrix());
            light.position.copyFrom(world);
            light.direction.copyFrom(forward.add(new Vector3(0, -0.1, 0)).normalize());
            const on = this.headlightsOn && this.lastCameraMode !== "cockpit";
            light.setEnabled(on);
            light.intensity = on ? 90 : 0;
        }
        this.headlightMaterial.emissiveColor = this.headlightsOn
            ? new Color3(1, 0.94, 0.8)
            : new Color3(0.25, 0.25, 0.22);
        this.brakeLightMaterial.emissiveColor =
            state.brake > 0.08 ? new Color3(1, 0.05, 0.03) : new Color3(0.35, 0.015, 0.015);
        this.reverseLightMaterial.emissiveColor =
            state.gear === -1 ? new Color3(1, 1, 0.9) : new Color3(0.18, 0.18, 0.16);
    }

    private updateWipers(dt: number): void {
        if (!this.wiperPivot) return;
        if (this.wipersMode === 0) {
            this.wiperTime = 0;
            this.wiperPivot.rotation.z += (0 - this.wiperPivot.rotation.z) * Math.min(1, dt * 8);
            return;
        }
        const period = this.wipersMode === 1 ? 1.35 : 0.85;
        this.wiperTime += dt;
        const phase = (this.wiperTime % period) / period;
        const sweep = Math.sin(phase * Math.PI * 2);
        this.wiperPivot.rotation.z = -0.65 + sweep * 0.95;
    }
}
