import "@babylonjs/loaders/glTF/glTFFileLoader";
import "@babylonjs/loaders/glTF/2.0/glTFLoader";
import {
    Color3,
    CreatePlane,
    DynamicTexture,
    ImportMeshAsync,
    PBRMaterial,
    TransformNode,
} from "../babylon";
import type { AbstractMesh, Mesh, Scene, ShadowGenerator } from "../babylon";
import type { CarModelDefinition } from "../CarModels";
import type { CameraMode } from "../CockpitController";
import type { DetailedWheel } from "./types";
import { applyCarAppearance } from "./carAppearance";
import { bodyTintFor, kitFor } from "./carKits";

export interface DetailedCarLoaderDeps {
    scene: Scene;
    carRoot: TransformNode;
    exteriorCabin: TransformNode;
    exteriorMeshes: AbstractMesh[];
    shadows: ShadowGenerator;
    isDisposed: () => boolean;
    getCameraMode: () => CameraMode;
    onLoadFailed: () => void;
}

export class DetailedCarLoader {
    importedCar: TransformNode | null = null;
    importedWheels: Array<DetailedWheel | null> = [];
    readonly importedPaintMaterials: PBRMaterial[] = [];
    private readonly importedTrimPaintMaterials: PBRMaterial[] = [];
    private paintColor: string | null = null;
    private requestedModelId: string | null = null;
    importedModelId: string | null = null;
    usingImportedCar = false;
    carAssetPending = true;
    private carLoadToken = 0;
    private readonly scene: Scene;
    private readonly deps: DetailedCarLoaderDeps;

    constructor(deps: DetailedCarLoaderDeps) {
        this.deps = deps;
        this.scene = deps.scene;
    }

    load(model: CarModelDefinition, paintColor?: string): void {
        const token = ++this.carLoadToken;
        this.paintColor = paintColor ?? model.defaultPaint;
        this.requestedModelId = model.id;
        if (this.importedCar) {
            this.importedCar.dispose(false, false);
            this.importedCar = null;
        }
        this.importedWheels = [];
        this.importedPaintMaterials.length = 0;
        this.importedTrimPaintMaterials.length = 0;
        this.importedModelId = null;
        this.usingImportedCar = false;
        this.carAssetPending = true;
        void ImportMeshAsync(model.url, this.scene)
            .then((result) => {
                if (this.deps.isDisposed() || token !== this.carLoadToken) {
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
                const wheelGround: Array<{ x: number; y: number; z: number; radius: number }> = [];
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
                        const code = wheelMatch[1]!.toLowerCase();
                        const front = code.startsWith("f");
                        const index = code === "fl" ? 0 : code === "fr" ? 1 : code === "rl" ? 2 : 3;
                        wheelEntries[index] = { spin: node, steer: front ? pivot : null, angle: 0 };
                        wheelGround.push({
                            x: groundPosition.x,
                            y: groundPosition.y,
                            z: groundPosition.z,
                            radius: Math.max(extend.y, extend.z),
                        });
                        this.deps.shadows.addShadowCaster(mesh, true);
                        continue;
                    }
                    const materialName = (mesh.material?.name ?? "").toLowerCase();
                    const isGlass = materialName.includes("window_glass");
                    if (!isGlass && mesh.getTotalVertices() > 0) {
                        this.deps.shadows.addShadowCaster(mesh, true);
                    }
                }
                root.parent = this.deps.carRoot;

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
                this.importedTrimPaintMaterials.length = 0;
                const kit = kitFor(model.id);
                for (const material of materials) {
                    const name = material.name.toLowerCase();
                    material.maxSimultaneousLights = 8;
                    if (name.includes(model.paintMaterial.toLowerCase())) {
                        // Tint the authored texture instead of flattening it so panel lines,
                        // badges and texture shading remain visible.
                        material.albedoColor = Color3.White();
                        material.metallic = 0.42;
                        material.roughness = 0.3;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.85;
                        material.clearCoat.roughness = 0.07;
                        material.clearCoat.indexOfRefraction = 1.52;
                        material.environmentIntensity = 1.05;
                        this.importedPaintMaterials.push(material);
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
                        material.albedoColor = Color3.FromHexString(kit.rimColor ?? "#9aa0a6");
                        material.metallic = 0.68;
                        material.roughness = 0.26;
                        material.environmentIntensity = 1.15;
                    } else if (name.includes("_rim")) {
                        material.albedoColor = Color3.FromHexString(kit.rimColor ?? "#b9bec2");
                        material.metallic = 0.95;
                        material.roughness = 0.14;
                        material.environmentIntensity = 1.4;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.55;
                        material.clearCoat.roughness = 0.08;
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
                        material.metallic = 0.55;
                        material.roughness = 0.25;
                        material.clearCoat.isEnabled = true;
                        material.clearCoat.intensity = 0.8;
                        material.clearCoat.roughness = 0.08;
                        material.environmentIntensity = 1.15;
                        this.importedTrimPaintMaterials.push(material);
                    } else if (name.includes("charge_port_ring")) {
                        material.emissiveColor = new Color3(0.12, 0.55, 0.42);
                        material.emissiveIntensity = 1.2;
                        material.roughness = 0.25;
                    }
                }

                this.applyPaintColor(this.paintColor ?? model.defaultPaint);
                const sx = root.scaling.x || 1;
                const sy = root.scaling.y || 1;
                const sz = root.scaling.z || 1;
                applyCarAppearance(
                    this.scene,
                    root,
                    model.id,
                    {
                        minX: (bounds.min.x - root.position.x) / sx,
                        maxX: (bounds.max.x - root.position.x) / sx,
                        minY: (bounds.min.y - root.position.y) / sy,
                        maxY: (bounds.max.y - root.position.y) / sy,
                        minZ: (bounds.min.z - root.position.z) / sz,
                        maxZ: (bounds.max.z - root.position.z) / sz,
                    },
                    wheelGround.map((wheel) => ({
                        x: (wheel.x - root.position.x) / sx,
                        y: (wheel.y - root.position.y) / sy,
                        z: (wheel.z - root.position.z) / sz,
                        radius: wheel.radius,
                    })),
                    this.deps.shadows,
                );
                this.importedWheels = wheelEntries;
                this.importedCar = root;
                this.importedModelId = model.id;
                this.usingImportedCar = true;
                this.carAssetPending = false;
                this.deps.exteriorCabin.setEnabled(false);
                for (const mesh of this.deps.exteriorMeshes) mesh.setEnabled(false);
                root.setEnabled(this.deps.getCameraMode() !== "cockpit");
                this.scene.getEngine().resize();
            })
            .catch((error: unknown) => {
                if (token !== this.carLoadToken) return;
                this.carAssetPending = false;
                this.deps.onLoadFailed();
                console.warn(
                    "Detailed car asset could not be loaded; keeping the procedural fallback.",
                    error,
                );
            });
    }

    applyPaintColor(color: string): void {
        this.paintColor = color;
        const modelId = this.importedModelId ?? this.requestedModelId ?? "";
        const tint = bodyTintFor(modelId, color);
        for (const material of this.importedPaintMaterials) material.albedoColor = tint;
        const trim = Color3.FromHexString(color);
        for (const material of this.importedTrimPaintMaterials) material.albedoColor = trim;
    }
}
