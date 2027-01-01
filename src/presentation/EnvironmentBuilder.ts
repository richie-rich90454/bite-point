import {
    BackgroundMaterial,
    CascadedShadowGenerator,
    Color3,
    CreateBox,
    CreateGround,
    CreateSphere,
    DirectionalLight,
    DynamicTexture,
    EquiRectangularCubeTexture,
    HemisphericLight,
    HDRCubeTexture,
    Mesh,
    Scene,
    ShadowGenerator,
    SpotLight,
    StandardMaterial,
    Texture,
    TransformNode,
    Vector3,
    VertexBuffer,
    VertexData,
} from "./babylon";
import photographicSkyUrl from "../assets/proving-sky.hdr?url";
import { createRoadMaterial } from "./RoadMaterial";
import { ProvingGround } from "./ProvingGround";
import type { RoadContactProvider } from "../simulation/road/RoadContactProvider";
import {
    buildEnvironmentMarkings,
    buildEnvironmentShoulders,
    buildEnvironmentWetPad,
} from "./world/EnvironmentMarkings";
import { buildEnvironmentProps } from "./world/EnvironmentProps";
import { buildEnvironmentSignage } from "./world/EnvironmentSignage";

export class EnvironmentBuilder {
    readonly sky: Mesh;
    readonly ground: Mesh;
    readonly sun: DirectionalLight;
    readonly shadows: ShadowGenerator;
    readonly legacyRoot: TransformNode;

    constructor(
        private readonly scene: Scene,
        private readonly road: RoadContactProvider,
    ) {
        this.legacyRoot = new TransformNode("legacy-environment", scene);
        this.sky = this.createSky();
        this.sun = this.createLights();
        this.createEnvironmentTexture();
        this.shadows = CascadedShadowGenerator.IsSupported
            ? new CascadedShadowGenerator(2048, this.sun)
            : new ShadowGenerator(2048, this.sun);
        if (this.shadows instanceof CascadedShadowGenerator) {
            this.shadows.numCascades = 3;
            this.shadows.shadowMaxZ = 180;
            this.shadows.stabilizeCascades = true;
            this.shadows.cascadeBlendPercentage = 0.12;
            this.shadows.lambda = 0.75;
        }
        this.shadows.usePercentageCloserFiltering = true;
        this.shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH;
        this.shadows.bias = 0.0004;
        this.shadows.normalBias = 0.025;
        this.shadows.blurKernel = 24;
        this.shadows.darkness = 0.25;
        const before = new Set(this.scene.meshes);
        this.ground = this.createTerrain();
        buildEnvironmentShoulders(scene);
        buildEnvironmentMarkings(scene, this.road);
        buildEnvironmentProps(scene, this.road, this.shadows);
        buildEnvironmentWetPad(scene);
        buildEnvironmentSignage(scene);
        new ProvingGround(this.scene, this.shadows);
        for (const mesh of this.scene.meshes) {
            if (!before.has(mesh) && mesh.name !== "photographic-sky") {
                mesh.parent = this.legacyRoot;
            }
        }
        this.loadPhotographicSky();
    }

    setLegacyMode(legacy: boolean): void {
        this.legacyRoot.setEnabled(legacy);
    }

    private loadPhotographicSky(): void {
        const environment = new HDRCubeTexture(
            photographicSkyUrl,
            this.scene,
            512,
            false,
            true,
            false,
            true,
            () => {
                if (this.scene.isDisposed) return;
                const previous = this.scene.environmentTexture;
                this.scene.environmentTexture = environment;
                this.scene.environmentIntensity = 0.82;
                previous?.dispose();
                const skyTexture = environment.clone();
                skyTexture.coordinatesMode = Texture.SKYBOX_MODE;
                const material = new BackgroundMaterial("photographic-sky-material", this.scene);
                material.reflectionTexture = skyTexture;
                material.backFaceCulling = false;
                material.disableDepthWrite = true;
                const sky = CreateBox("photographic-sky", { size: 16000 }, this.scene);
                sky.infiniteDistance = true;
                sky.isPickable = false;
                sky.applyFog = false;
                sky.material = material;
                this.sky.setEnabled(false);
            },
            () => {
                /* Keep the locally generated fallback if HDR decoding is unavailable. */
            },
        );
    }

    addShadowCaster(mesh: Mesh): void {
        this.shadows.addShadowCaster(mesh, true);
    }

    private createSky(): Mesh {
        const texture = new DynamicTexture(
            "sky-gradient",
            { width: 2048, height: 1024 },
            this.scene,
            false,
        );
        const context = texture.getContext();
        const gradient = context.createLinearGradient(0, 0, 0, 1024);
        gradient.addColorStop(0, "#2d5f89");
        gradient.addColorStop(0.42, "#7ba8c6");
        gradient.addColorStop(0.62, "#d3e1e6");
        gradient.addColorStop(0.72, "#b9c6c8");
        gradient.addColorStop(1, "#8e9491");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 2048, 1024);
        let seed = 918273;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let cloud = 0; cloud < 90; cloud += 1) {
            const cx = random() * 2048;
            const cy = 140 + random() * 340;
            const rx = 100 + random() * 260;
            const ry = 20 + random() * 48;
            context.save();
            context.translate(cx, cy);
            context.scale(1, ry / rx);
            const cloudGradient = context.createRadialGradient(0, 0, 0, 0, 0, rx);
            cloudGradient.addColorStop(0, `rgba(255,255,255,${0.16 + random() * 0.22})`);
            cloudGradient.addColorStop(0.55, "rgba(255,255,255,0.1)");
            cloudGradient.addColorStop(1, "rgba(255,255,255,0)");
            context.fillStyle = cloudGradient;
            context.beginPath();
            context.arc(0, 0, rx, 0, Math.PI * 2);
            context.fill();
            context.restore();
        }
        const sunGradient = context.createRadialGradient(1520, 240, 0, 1520, 240, 170);
        sunGradient.addColorStop(0, "rgba(255,244,214,0.95)");
        sunGradient.addColorStop(0.18, "rgba(255,236,186,0.55)");
        sunGradient.addColorStop(1, "rgba(255,235,190,0)");
        context.fillStyle = sunGradient;
        context.beginPath();
        context.arc(1520, 240, 170, 0, Math.PI * 2);
        context.fill();
        texture.update(false);

        const material = new StandardMaterial("sky-material", this.scene);
        material.backFaceCulling = false;
        material.disableLighting = true;
        material.disableDepthWrite = true;
        material.emissiveTexture = texture;
        material.diffuseColor = Color3.Black();
        material.specularColor = Color3.Black();

        const sky = CreateSphere(
            "sky",
            { diameter: 24000, segments: 32, sideOrientation: Mesh.BACKSIDE },
            this.scene,
        );
        sky.material = material;
        sky.infiniteDistance = true;
        sky.isPickable = false;
        sky.applyFog = false;
        return sky;
    }

    private createEnvironmentTexture(): void {
        const canvas = document.createElement("canvas");
        canvas.width = 2048;
        canvas.height = 1024;
        const context = canvas.getContext("2d");
        if (!context) return;
        const gradient = context.createLinearGradient(0, 0, 0, 1024);
        gradient.addColorStop(0, "#47789f");
        gradient.addColorStop(0.42, "#9fc2d4");
        gradient.addColorStop(0.55, "#e3eceb");
        gradient.addColorStop(0.58, "#c5c9c0");
        gradient.addColorStop(1, "#4b4d45");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 2048, 1024);
        const sun = context.createRadialGradient(1520, 240, 0, 1520, 240, 140);
        sun.addColorStop(0, "rgba(255,250,230,1)");
        sun.addColorStop(0.18, "rgba(255,242,201,0.9)");
        sun.addColorStop(1, "rgba(255,240,200,0)");
        context.fillStyle = sun;
        context.fillRect(0, 0, 2048, 1024);
        context.fillStyle = "rgba(255,255,255,0.22)";
        for (let index = 0; index < 34; index += 1) {
            const x = ((index * 311) % 2048) + 20;
            const y = 160 + ((index * 97) % 220);
            context.beginPath();
            context.ellipse(x, y, 90 + (index % 4) * 36, 16 + (index % 3) * 7, 0, 0, Math.PI * 2);
            context.fill();
        }
        try {
            const texture = new EquiRectangularCubeTexture(
                canvas.toDataURL("image/png"),
                this.scene,
                512,
                true,
                true,
            );
            texture.name = "procedural-environment";
            this.scene.environmentTexture = texture;
            this.scene.environmentIntensity = 0.95;
        } catch {
            // Direct sunlight and hemispheric light remain available if environment generation fails.
        }
    }

    private createTerrain(): Mesh {
        const size = 190;
        const subdivisions = 96;
        const ground = CreateGround(
            "training-ground",
            { width: size, height: size, subdivisions, updatable: true },
            this.scene,
        );
        const positions = ground.getVerticesData(VertexBuffer.PositionKind);
        const indices = ground.getIndices();
        if (!positions || !indices) throw new Error("Ground geometry could not be built.");
        for (let i = 0; i < positions.length; i += 3) {
            const babylonX = positions[i]!;
            const babylonZ = positions[i + 2]!;
            const simX = babylonZ;
            const simY = babylonX;
            positions[i + 1] = this.road.heightAt(simX, simY);
        }
        const normals = new Float32Array(positions.length);
        VertexData.ComputeNormals(positions, indices, normals);
        ground.setVerticesData(VertexBuffer.PositionKind, positions, true);
        ground.setVerticesData(VertexBuffer.NormalKind, normals, true);
        ground.refreshBoundingInfo();
        ground.receiveShadows = true;

        ground.material = createRoadMaterial(this.scene, "training-asphalt", size, size);
        return ground;
    }

    private createLights(): DirectionalLight {
        const ambient = new HemisphericLight("sky-light", new Vector3(0.2, 1, 0.1), this.scene);
        ambient.intensity = 0.42;
        ambient.diffuse = new Color3(0.8, 0.88, 1);
        ambient.groundColor = new Color3(0.24, 0.22, 0.18);

        const sun = new DirectionalLight("sun", new Vector3(-0.45, -0.85, 0.28), this.scene);
        sun.position = new Vector3(60, 95, -40);
        sun.intensity = 2.25;
        sun.diffuse = new Color3(1, 0.93, 0.82);
        sun.specular = new Color3(1, 0.97, 0.9);
        const fill = new DirectionalLight("rim-fill", new Vector3(0.24, -0.5, 0.84), this.scene);
        fill.intensity = 0.26;
        fill.diffuse = new Color3(1, 0.79, 0.6);
        fill.specular = new Color3(1, 0.82, 0.64);
        const backlight = new DirectionalLight(
            "cool-backlight",
            new Vector3(0.5, -0.32, -0.72),
            this.scene,
        );
        backlight.intensity = 0.16;
        backlight.diffuse = new Color3(0.62, 0.76, 1);
        backlight.specular = new Color3(0.7, 0.82, 1);
        return sun;
    }

    addHeadlightSpotlights(headlights: Array<SpotLight>): void {
        for (const light of headlights) {
            light.intensity = 0;
            light.range = 45;
            light.angle = Math.PI / 7;
            light.exponent = 3;
        }
    }
}
