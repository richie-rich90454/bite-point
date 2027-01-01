import {
    Color3,
    CreateBox,
    CreateCylinder,
    CreateSphere,
    Mesh,
    PBRMaterial,
    Scene,
} from "../babylon";
import { createRoadMaterial } from "../RoadMaterial";
import { applyTextureSet, TEXTURE_SETS } from "./TextureSets";

const TERRAIN_SETS: Record<string, string> = {
    proving: "grass",
    coast: "grass",
    alpine: "rock",
    mountain: "rock",
    forest: "grass",
    industrial: "concrete",
    tunnel: "concrete",
    bridge: "concrete",
    city: "concrete",
    summit: "rock",
    country: "grass",
    desert: "gravel",
};

const TERRAIN_TINTS: Record<string, string> = {
    proving: "#9aa07a",
    coast: "#9ca47c",
    alpine: "#8d8c84",
    mountain: "#8b877e",
    forest: "#7d8f70",
    industrial: "#9a968c",
    tunnel: "#8e8b82",
    bridge: "#969184",
    city: "#9a968a",
    summit: "#a8a59a",
    country: "#8ea070",
    desert: "#cbb894",
};

export class WorldMaterials {
    readonly road: PBRMaterial;
    readonly rail: PBRMaterial;
    readonly markings: PBRMaterial;
    readonly shoulder: PBRMaterial;
    readonly curb: PBRMaterial;
    readonly sidewalk: PBRMaterial;
    readonly wallA: PBRMaterial;
    readonly wallB: PBRMaterial;
    readonly wallC: PBRMaterial;
    readonly tunnelShell: PBRMaterial;
    readonly roof: PBRMaterial;
    readonly foundation: PBRMaterial;
    readonly window: PBRMaterial;
    readonly signage: PBRMaterial;
    readonly water: PBRMaterial;
    readonly sand: PBRMaterial;
    readonly snow: PBRMaterial;
    readonly grassTuft: PBRMaterial;
    readonly tunnelLamp: PBRMaterial;
    readonly warehouse: PBRMaterial;
    readonly containerA: PBRMaterial;
    readonly containerB: PBRMaterial;
    readonly containerC: PBRMaterial;
    readonly fence: PBRMaterial;
    readonly storefrontGlass: PBRMaterial;
    readonly awning: PBRMaterial;
    readonly signLit: PBRMaterial;
    readonly carBodyA: PBRMaterial;
    readonly carBodyB: PBRMaterial;
    readonly carBodyC: PBRMaterial;
    readonly tank: PBRMaterial;
    readonly pipe: PBRMaterial;
    readonly hazard: PBRMaterial;
    readonly signalRed: PBRMaterial;
    readonly signalAmber: PBRMaterial;
    readonly signalGreen: PBRMaterial;
    readonly palmFrond: PBRMaterial;
    readonly pine: PBRMaterial;
    readonly foam: PBRMaterial;
    readonly shallowWater: PBRMaterial;
    readonly litWindow: PBRMaterial;
    readonly wetPatch: PBRMaterial;
    readonly rockMaterial: PBRMaterial;
    readonly canopyMaterial: PBRMaterial;
    readonly canopyDarkMaterial: PBRMaterial;
    readonly canopyLightMaterial: PBRMaterial;
    readonly trunkMaterial: PBRMaterial;
    readonly treeTrunk: Mesh;
    readonly treeCanopy: Mesh;
    readonly treeCanopyDark: Mesh;
    readonly treeCanopyLight: Mesh;
    readonly rock: Mesh;
    private readonly terrainMaterials = new Map<string, PBRMaterial>();
    private readonly ownedMaterials: PBRMaterial[] = [];
    private readonly sourceMeshes = new Map<string, Mesh>();

    constructor(private readonly scene: Scene) {
        this.road = createRoadMaterial(scene, "endless-asphalt", 3, 3);

        this.rail = this.pbr("endless-rail");
        this.rail.albedoColor = new Color3(0.62, 0.65, 0.67);
        this.rail.metallic = 0.75;
        this.rail.roughness = 0.34;
        this.rail.backFaceCulling = false;
        applyTextureSet(this.rail, scene, TEXTURE_SETS.metal!, 2, 2);
        this.rail.albedoColor = new Color3(0.78, 0.8, 0.82);

        this.markings = this.pbr("endless-markings");
        this.markings.albedoColor = new Color3(0.73, 0.7, 0.6);
        this.markings.emissiveColor = new Color3(0.025, 0.025, 0.02);
        this.markings.roughness = 0.84;
        this.markings.metallic = 0;

        this.shoulder = this.pbr("endless-shoulder");
        applyTextureSet(this.shoulder, scene, TEXTURE_SETS.gravel!, 1, 1);
        this.shoulder.albedoColor = new Color3(0.54, 0.5, 0.44);
        this.shoulder.roughness = 1;

        this.curb = this.concrete("endless-curb", "#a8a297", 0.9);
        this.sidewalk = this.concrete("endless-sidewalk", "#8f8a80", 0.94);
        this.sidewalk.backFaceCulling = false;
        this.wallA = this.concrete("endless-wall-a", "#b2a48f", 0.88);
        this.wallB = this.concrete("endless-wall-b", "#8d8479", 0.9);
        this.wallB.backFaceCulling = false;
        this.wallC = this.concrete("endless-wall-c", "#76818b", 0.86);
        this.tunnelShell = this.concrete("endless-tunnel-shell", "#7b7871", 0.93);
        this.tunnelShell.backFaceCulling = false;
        this.foundation = this.concrete("endless-foundation", "#615d56", 0.96);
        this.foundation.backFaceCulling = false;
        this.warehouse = this.metal("endless-warehouse", "#8b949b", 0.58);
        this.containerA = this.metal("endless-container-a", "#7c3a2f", 0.64);
        this.containerB = this.metal("endless-container-b", "#2f5268", 0.64);
        this.containerC = this.metal("endless-container-c", "#3b5a41", 0.64);
        this.fence = this.metal("endless-fence", "#5f656a", 0.52);

        this.storefrontGlass = this.pbr("endless-storefront-glass");
        this.storefrontGlass.albedoColor = new Color3(0.03, 0.05, 0.07);
        this.storefrontGlass.emissiveColor = new Color3(0.012, 0.022, 0.03);
        this.storefrontGlass.roughness = 0.1;
        this.storefrontGlass.metallic = 0.62;

        this.awning = this.pbr("endless-awning");
        this.awning.albedoColor = new Color3(0.33, 0.11, 0.12);
        this.awning.roughness = 0.9;

        this.signLit = this.pbr("endless-sign-lit");
        this.signLit.albedoColor = new Color3(0.83, 0.78, 0.64);
        this.signLit.emissiveColor = new Color3(0.6, 0.48, 0.26);
        this.signLit.roughness = 0.48;

        this.carBodyA = this.metal("endless-car-a", "#a9adaf", 0.36);
        this.carBodyB = this.metal("endless-car-b", "#2a465f", 0.36);
        this.carBodyC = this.metal("endless-car-c", "#6d312c", 0.36);

        this.tank = this.metal("endless-tank", "#b8bdbf", 0.48);
        this.pipe = this.metal("endless-pipe", "#7c6c57", 0.58);

        this.hazard = this.pbr("endless-hazard");
        this.hazard.albedoColor = new Color3(0.79, 0.6, 0.15);
        this.hazard.emissiveColor = new Color3(0.18, 0.11, 0.015);
        this.hazard.roughness = 0.62;

        this.signalRed = this.pbr("endless-signal-red");
        this.signalRed.albedoColor = new Color3(0.9, 0.2, 0.2);
        this.signalRed.emissiveColor = new Color3(0.82, 0.08, 0.06);
        this.signalRed.roughness = 0.4;

        this.signalAmber = this.pbr("endless-signal-amber");
        this.signalAmber.albedoColor = new Color3(0.95, 0.64, 0.16);
        this.signalAmber.emissiveColor = new Color3(0.85, 0.46, 0.06);
        this.signalAmber.roughness = 0.4;

        this.signalGreen = this.pbr("endless-signal-green");
        this.signalGreen.albedoColor = new Color3(0.32, 0.85, 0.42);
        this.signalGreen.emissiveColor = new Color3(0.16, 0.72, 0.26);
        this.signalGreen.roughness = 0.4;

        this.foam = this.pbr("endless-foam");
        this.foam.albedoColor = new Color3(0.82, 0.88, 0.9);
        this.foam.emissiveColor = new Color3(0.05, 0.07, 0.08);
        this.foam.roughness = 0.85;

        this.shallowWater = this.pbr("endless-shallow-water");
        this.shallowWater.albedoColor = new Color3(0.1, 0.34, 0.39);
        this.shallowWater.emissiveColor = new Color3(0.015, 0.06, 0.07);
        this.shallowWater.roughness = 0.14;
        this.shallowWater.metallic = 0.2;
        this.shallowWater.backFaceCulling = false;

        this.litWindow = this.pbr("endless-lit-window");
        this.litWindow.albedoColor = new Color3(1, 0.84, 0.55);
        this.litWindow.emissiveColor = new Color3(0.92, 0.7, 0.36);
        this.litWindow.roughness = 0.3;

        this.wetPatch = this.pbr("endless-wet-patch");
        applyTextureSet(this.wetPatch, scene, TEXTURE_SETS.asphalt!, 1, 1);
        this.wetPatch.albedoColor = new Color3(0.36, 0.38, 0.4);
        this.wetPatch.roughness = 0.42;
        this.wetPatch.metallic = 0.05;

        this.roof = this.pbr("endless-roof");
        this.roof.albedoColor = new Color3(0.12, 0.125, 0.13);
        this.roof.roughness = 0.92;
        this.roof.metallic = 0.12;
        // Sawtooth roofs are generated as one-sided surfaces; keep both faces lit.
        this.roof.backFaceCulling = false;

        this.window = this.pbr("endless-window");
        this.window.albedoColor = new Color3(0.06, 0.09, 0.12);
        this.window.emissiveColor = new Color3(0.035, 0.05, 0.07);
        this.window.roughness = 0.14;
        this.window.metallic = 0.5;

        this.signage = this.pbr("endless-signage");
        this.signage.albedoColor = new Color3(0.82, 0.61, 0.28);
        this.signage.emissiveColor = new Color3(0.44, 0.29, 0.1);
        this.signage.roughness = 0.55;

        this.tunnelLamp = this.pbr("endless-tunnel-lamp");
        this.tunnelLamp.albedoColor = new Color3(1, 0.93, 0.72);
        this.tunnelLamp.emissiveColor = new Color3(0.95, 0.8, 0.48);
        this.tunnelLamp.roughness = 0.4;

        this.water = this.pbr("endless-water");
        this.water.albedoColor = new Color3(0.07, 0.22, 0.3);
        this.water.emissiveColor = new Color3(0.01, 0.04, 0.06);
        this.water.roughness = 0.1;
        this.water.metallic = 0.25;
        this.water.backFaceCulling = false;

        this.snow = this.pbr("endless-snow");
        this.snow.albedoColor = new Color3(0.91, 0.94, 0.96);
        this.snow.roughness = 0.85;
        this.snow.metallic = 0;

        this.grassTuft = this.pbr("endless-grass-tuft");
        this.grassTuft.albedoColor = new Color3(0.22, 0.3, 0.16);
        this.grassTuft.roughness = 1;

        this.palmFrond = this.pbr("endless-palm-frond");
        this.palmFrond.albedoColor = new Color3(0.22, 0.35, 0.2);
        this.palmFrond.roughness = 1;

        this.pine = this.pbr("endless-pine");
        this.pine.albedoColor = new Color3(0.11, 0.19, 0.12);
        this.pine.roughness = 1;

        this.sand = this.pbr("endless-sand");
        applyTextureSet(this.sand, scene, TEXTURE_SETS.gravel!, 1, 1);
        this.sand.albedoColor = new Color3(0.82, 0.74, 0.55);
        this.sand.roughness = 1;
        this.sand.backFaceCulling = false;

        this.trunkMaterial = this.pbr("endless-trunk");
        applyTextureSet(this.trunkMaterial, scene, TEXTURE_SETS.concrete!, 1, 2, {
            bumpLevel: 0.9,
        });
        this.trunkMaterial.albedoColor = new Color3(0.26, 0.21, 0.15);
        this.trunkMaterial.roughness = 1;
        this.trunkMaterial.metallic = 0;

        this.canopyMaterial = this.leafMaterial("endless-canopy", new Color3(0.3, 0.38, 0.2));
        this.canopyDarkMaterial = this.leafMaterial(
            "endless-canopy-dark",
            new Color3(0.18, 0.25, 0.13),
        );
        this.canopyLightMaterial = this.leafMaterial(
            "endless-canopy-light",
            new Color3(0.44, 0.44, 0.22),
        );

        this.rockMaterial = this.pbr("endless-rock");
        applyTextureSet(this.rockMaterial, scene, TEXTURE_SETS.rock!, 1, 1);
        this.rockMaterial.albedoColor = new Color3(0.72, 0.7, 0.66);
        this.rockMaterial.roughness = 0.94;

        this.treeTrunk = CreateCylinder(
            "endless-tree-trunk",
            { diameterTop: 0.13, diameterBottom: 0.3, height: 5, tessellation: 6 },
            scene,
        );
        this.treeTrunk.material = this.trunkMaterial;
        this.treeTrunk.isVisible = false;
        this.treeTrunk.isPickable = false;

        this.treeCanopy = CreateSphere("endless-tree-canopy", { diameter: 1, segments: 5 }, scene);
        this.treeCanopy.material = this.canopyMaterial;
        this.treeCanopy.isVisible = false;
        this.treeCanopy.isPickable = false;
        this.treeCanopyDark = CreateSphere(
            "endless-tree-canopy-dark",
            { diameter: 1, segments: 5 },
            scene,
        );
        this.treeCanopyDark.material = this.canopyDarkMaterial;
        this.treeCanopyDark.isVisible = false;
        this.treeCanopyDark.isPickable = false;
        this.treeCanopyLight = CreateSphere(
            "endless-tree-canopy-light",
            { diameter: 1, segments: 5 },
            scene,
        );
        this.treeCanopyLight.material = this.canopyLightMaterial;
        this.treeCanopyLight.isVisible = false;
        this.treeCanopyLight.isPickable = false;

        this.rock = CreateSphere("endless-rock-source", { diameter: 1.6, segments: 5 }, scene);
        this.rock.material = this.rockMaterial;
        this.rock.isVisible = false;
        this.rock.isPickable = false;
    }

    terrain(theme: string): PBRMaterial {
        const cached = this.terrainMaterials.get(theme);
        if (cached) return cached;
        const set = TEXTURE_SETS[TERRAIN_SETS[theme] ?? "grass"] ?? TEXTURE_SETS.grass!;
        const tint = TERRAIN_TINTS[theme] ?? TERRAIN_TINTS.coast!;
        const material = new PBRMaterial(`terrain-${theme}`, this.scene);
        applyTextureSet(material, this.scene, set, 1, 1);
        material.albedoColor = Color3.FromHexString(tint);
        material.roughness = 0.98;
        material.metallic = 0;
        this.terrainMaterials.set(theme, material);
        return material;
    }

    /** Shared invisible source mesh; callers attach instances to their own chunk roots. */
    boxSource(key: string, material: PBRMaterial): Mesh {
        const cached = this.sourceMeshes.get(key);
        if (cached) return cached;
        const mesh = CreateBox(`src-${key}`, { size: 1 }, this.scene);
        mesh.material = material;
        mesh.isVisible = false;
        mesh.isPickable = false;
        this.sourceMeshes.set(key, mesh);
        return mesh;
    }

    cylinderSource(key: string, material: PBRMaterial, tessellation = 8): Mesh {
        const cached = this.sourceMeshes.get(key);
        if (cached) return cached;
        const mesh = CreateCylinder(
            `src-${key}`,
            { diameter: 1, height: 1, tessellation },
            this.scene,
        );
        mesh.material = material;
        mesh.isVisible = false;
        mesh.isPickable = false;
        this.sourceMeshes.set(key, mesh);
        return mesh;
    }

    coneSource(key: string, material: PBRMaterial, tessellation = 7): Mesh {
        const cached = this.sourceMeshes.get(key);
        if (cached) return cached;
        const mesh = CreateCylinder(
            `src-${key}`,
            { diameterTop: 0, diameterBottom: 1, height: 1, tessellation },
            this.scene,
        );
        mesh.material = material;
        mesh.isVisible = false;
        mesh.isPickable = false;
        this.sourceMeshes.set(key, mesh);
        return mesh;
    }

    dispose(): void {
        for (const material of this.terrainMaterials.values()) material.dispose();
        for (const material of this.ownedMaterials) material.dispose();
        for (const mesh of this.sourceMeshes.values()) mesh.dispose();
        this.road.dispose();
        this.treeTrunk.dispose();
        this.treeCanopy.dispose();
        this.treeCanopyDark.dispose();
        this.treeCanopyLight.dispose();
        this.rock.dispose();
    }

    private pbr(name: string): PBRMaterial {
        const material = new PBRMaterial(name, this.scene);
        this.ownedMaterials.push(material);
        return material;
    }

    private leafMaterial(name: string, tint: Color3): PBRMaterial {
        const material = this.pbr(name);
        applyTextureSet(material, this.scene, TEXTURE_SETS.grass!, 2, 2, { bumpLevel: 0.55 });
        material.albedoColor = tint;
        material.roughness = 1;
        material.metallic = 0;
        return material;
    }

    private concrete(name: string, tint: string, roughness: number): PBRMaterial {
        const material = this.pbr(name);
        applyTextureSet(material, this.scene, TEXTURE_SETS.concrete!, 1, 1);
        material.albedoColor = Color3.FromHexString(tint);
        material.roughness = roughness;
        material.metallic = 0.05;
        return material;
    }

    private metal(name: string, tint: string, roughness: number): PBRMaterial {
        const material = this.pbr(name);
        applyTextureSet(material, this.scene, TEXTURE_SETS.metal!, 1, 1);
        material.albedoColor = Color3.FromHexString(tint);
        material.roughness = roughness;
        material.metallic = 0.45;
        return material;
    }
}
