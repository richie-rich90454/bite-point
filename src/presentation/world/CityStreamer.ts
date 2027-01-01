import { Color3, PBRMaterial, Scene, TransformNode } from "../babylon";
import type { ShadowGenerator } from "../babylon";
import { createRoadMaterial } from "../RoadMaterial";
import { applyTextureSet, TEXTURE_SETS } from "./TextureSets";
import { WorldMaterials } from "./WorldMaterials";
import { CITY_BLOCK_M, cityBlock } from "../../simulation/world/CityLayout";
import { CityKit } from "./CityKit";
import { CityBuildingsBuilder } from "./CityStreamBuildings";
import { CityStreetsBuilder } from "./CityStreets";

const FOG_COLOR: [number, number, number] = [0.67, 0.7, 0.73];

interface CityChunk {
    root: TransformNode;
}

export class CityStreamer {
    readonly root: TransformNode;
    private readonly chunks = new Map<string, CityChunk>();
    private readonly materials: WorldMaterials;
    private readonly ownsMaterials: boolean;
    private readonly roadAligned: PBRMaterial;
    private readonly roadCross: PBRMaterial;
    private readonly ground: PBRMaterial;
    private readonly plazaMaterial: PBRMaterial;
    private readonly kit: CityKit;
    private readonly streets: CityStreetsBuilder;
    private readonly buildings: CityBuildingsBuilder;
    private seed = 1101;
    private detail = 2;
    private initialized = false;
    private lastX = 0;
    private lastY = 0;

    constructor(
        private readonly scene: Scene,
        private readonly shadows: ShadowGenerator,
        materials?: WorldMaterials,
    ) {
        this.root = new TransformNode("city-world", scene);
        this.materials = materials ?? new WorldMaterials(scene);
        this.ownsMaterials = !materials;
        this.roadAligned = createRoadMaterial(scene, "city-road-aligned", 120, 32);
        this.roadCross = createRoadMaterial(scene, "city-road-cross", 32, 120);
        this.ground = new PBRMaterial("city-ground", scene);
        applyTextureSet(this.ground, scene, TEXTURE_SETS.concrete ?? TEXTURE_SETS.gravel!, 12, 12);
        this.ground.albedoColor = new Color3(0.52, 0.51, 0.48);
        this.ground.roughness = 0.96;
        this.ground.metallic = 0;
        this.plazaMaterial = new PBRMaterial("city-plaza", scene);
        applyTextureSet(this.plazaMaterial, scene, TEXTURE_SETS.concrete!, 6, 6);
        this.plazaMaterial.albedoColor = new Color3(0.61, 0.59, 0.54);
        this.plazaMaterial.roughness = 0.93;
        this.plazaMaterial.metallic = 0;
        this.kit = new CityKit(
            scene,
            this.materials,
            this.roadAligned,
            this.roadCross,
            this.seed,
            this.detail,
        );
        this.kit.buildFacades();
        this.streets = new CityStreetsBuilder(this.kit);
        this.buildings = new CityBuildingsBuilder(this.kit);
        this.setEnabled(false);
    }

    get activeChunks(): number {
        return this.chunks.size;
    }

    setSeed(seed: number): void {
        if (seed === this.seed) return;
        this.seed = seed;
        this.clear();
    }

    setEnabled(enabled: boolean): void {
        this.root.setEnabled(enabled);
        if (!enabled) this.clear();
        else this.initialized = false;
    }

    /** 0 = low, 1 = medium, 2 = high. Detail changes rebuild chunks lazily. */
    setDetailLevel(level: number): void {
        const clamped = Math.max(0, Math.min(2, Math.round(level)));
        if (clamped === this.detail) return;
        this.detail = clamped;
        this.clear();
    }

    update(x: number, y: number, _drawDistanceM: number): void {
        if (!this.root.isEnabled()) return;
        // 3x3 chunks keeps draw calls bounded; the fog closes the horizon.
        const radius = 1;
        const cx = Math.floor(x / CITY_BLOCK_M);
        const cy = Math.floor(y / CITY_BLOCK_M);
        const moved = Math.abs(x - this.lastX) > 8 || Math.abs(y - this.lastY) > 8;
        if (!this.initialized || moved) {
            this.lastX = x;
            this.lastY = y;
            const missing: Array<[number, number, number]> = [];
            for (let gx = cx - radius; gx <= cx + radius; gx += 1) {
                for (let gy = cy - radius; gy <= cy + radius; gy += 1) {
                    const key = `${gx},${gy}`;
                    if (!this.chunks.has(key)) {
                        missing.push([gx, gy, (gx - cx) ** 2 + (gy - cy) ** 2]);
                    }
                }
            }
            missing.sort((a, b) => a[2] - b[2]);
            // Build a few chunks per frame so the first frame never blocks input.
            const budget = Math.min(missing.length, this.initialized ? 2 : 3);
            const deadline = performance.now() + (this.initialized ? 4 : 8);
            let built = 0;
            for (let index = 0; index < budget; index += 1) {
                if (built > 0 && performance.now() > deadline) break;
                const [gx, gy] = missing[index]!;
                this.buildChunk(gx, gy);
                built += 1;
            }
            for (const [key, chunk] of this.chunks) {
                const [gx, gy] = key.split(",").map(Number) as [number, number];
                if (Math.abs(gx - cx) > radius + 1 || Math.abs(gy - cy) > radius + 1) {
                    chunk.root.dispose(false, false);
                    this.chunks.delete(key);
                }
            }
            this.initialized = built >= missing.length;
        }
        this.scene.fogColor.set(FOG_COLOR[0], FOG_COLOR[1], FOG_COLOR[2]);
        this.scene.fogDensity = 0.0021;
    }

    dispose(): void {
        this.clear();
        this.roadAligned.dispose();
        this.roadCross.dispose();
        this.ground.dispose();
        this.plazaMaterial.dispose();
        this.kit.disposeFacades();
        if (this.ownsMaterials) this.materials.dispose();
        this.root.dispose();
    }

    private clear(): void {
        for (const chunk of this.chunks.values()) chunk.root.dispose(false, false);
        this.chunks.clear();
        this.initialized = false;
    }

    private buildChunk(gx: number, gy: number): void {
        this.kit.seed = this.seed;
        this.kit.detail = this.detail;
        const root = new TransformNode(`city-chunk-${gx}-${gy}`, this.scene);
        root.parent = this.root;
        const x0 = gx * CITY_BLOCK_M;
        const y0 = gy * CITY_BLOCK_M;
        const block = cityBlock(this.seed, gx, gy);

        this.kit.plane(
            root,
            "city-ground",
            CITY_BLOCK_M,
            CITY_BLOCK_M,
            x0 + 60,
            y0 + 60,
            0,
            this.ground,
        );

        if (block.plaza) {
            this.kit.plane(root, "city-plaza", 76, 76, x0 + 60, y0 + 60, 0.02, this.plazaMaterial);
        }

        this.streets.buildStreet(root, x0, y0);
        this.streets.buildSidewalks(root, x0, y0);
        this.streets.buildMedian(root, x0, y0);
        this.streets.buildMarkings(root, x0, y0);
        this.streets.buildCrosswalks(root, x0, y0);
        if (this.detail >= 1) this.streets.buildRoadWear(root, x0, y0, gx, gy);
        this.buildings.buildBuildings(root, block.buildings);
        if (this.detail >= 1) this.buildings.buildProps(root, x0, y0, block.plaza, gx, gy);
        this.chunks.set(`${gx},${gy}`, { root });
    }
}
