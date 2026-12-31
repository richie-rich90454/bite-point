import {
    Color3,
    CreateGround,
    DynamicTexture,
    Mesh,
    PBRMaterial,
    Scene,
    Texture,
    TransformNode,
} from "../babylon";
import type { ShadowGenerator } from "../babylon";
import { createRoadMaterial } from "../RoadMaterial";
import { applyTextureSet, TEXTURE_SETS } from "./TextureSets";
import { WorldMaterials } from "./WorldMaterials";
import {
    CITY_BLOCK_M,
    CITY_MEDIAN_HALF_M,
    CITY_ROAD_HALF_M,
    CITY_SIDEWALK_M,
    cityBlock,
    type CityBuilding,
} from "../../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../../simulation/world/SeededNoise";

const LANE_WIDTH_M = (CITY_ROAD_HALF_M - CITY_MEDIAN_HALF_M) / 4;
const FOG_COLOR: [number, number, number] = [0.67, 0.7, 0.73];

interface CityChunk {
    root: TransformNode;
}

interface FacadeFrame {
    axis: "x" | "y";
    out: number;
    faceX: number;
    faceY: number;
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
    private readonly facades: PBRMaterial[][] = [];
    private readonly facadesUpper: PBRMaterial[][] = [];
    private seed = 1101;
    private detail = 2;
    private initialized = false;
    private lastX = 0;
    private lastY = 0;
    private serial = 0;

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
        this.buildFacades();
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
        for (const row of this.facades) for (const material of row) material.dispose();
        for (const row of this.facadesUpper) for (const material of row) material.dispose();
        if (this.ownsMaterials) this.materials.dispose();
        this.root.dispose();
    }

    private clear(): void {
        for (const chunk of this.chunks.values()) chunk.root.dispose(false, false);
        this.chunks.clear();
        this.initialized = false;
    }

    private buildChunk(gx: number, gy: number): void {
        const root = new TransformNode(`city-chunk-${gx}-${gy}`, this.scene);
        root.parent = this.root;
        const x0 = gx * CITY_BLOCK_M;
        const y0 = gy * CITY_BLOCK_M;
        const block = cityBlock(this.seed, gx, gy);

        this.plane(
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
            this.plane(root, "city-plaza", 76, 76, x0 + 60, y0 + 60, 0.02, this.plazaMaterial);
        }

        this.buildStreet(root, x0, y0);
        this.buildSidewalks(root, x0, y0);
        this.buildMedian(root, x0, y0);
        this.buildMarkings(root, x0, y0);
        this.buildCrosswalks(root, x0, y0);
        if (this.detail >= 1) this.buildRoadWear(root, x0, y0, gx, gy);
        this.buildBuildings(root, block.buildings);
        if (this.detail >= 1) this.buildProps(root, x0, y0, block.plaza, gx, gy);
        this.chunks.set(`${gx},${gy}`, { root });
    }

    private plane(
        root: TransformNode,
        name: string,
        width: number,
        depth: number,
        cityX: number,
        cityY: number,
        height: number,
        material: PBRMaterial,
    ): Mesh {
        const mesh = CreateGround(name, { width, height: depth }, this.scene);
        mesh.position.set(cityY, height, cityX);
        mesh.material = material;
        mesh.parent = root;
        mesh.receiveShadows = true;
        mesh.isPickable = false;
        return mesh;
    }

    private buildStreet(root: TransformNode, x0: number, y0: number): void {
        const width = CITY_ROAD_HALF_M * 2;
        this.plane(root, "city-road-ns", CITY_BLOCK_M, width, x0, y0 + 60, 0.03, this.roadAligned);
        this.plane(root, "city-road-ew", width, CITY_BLOCK_M, x0 + 60, y0, 0.035, this.roadCross);
    }

    private buildSidewalks(root: TransformNode, x0: number, y0: number): void {
        const offset = CITY_ROAD_HALF_M + CITY_SIDEWALK_M / 2;
        for (const side of [-1, 1]) {
            this.plane(
                root,
                "city-sidewalk-ns",
                CITY_BLOCK_M,
                CITY_SIDEWALK_M,
                x0 + side * offset,
                y0 + 60,
                0.06,
                this.materials.sidewalk,
            );
            this.plane(
                root,
                "city-sidewalk-ew",
                CITY_SIDEWALK_M,
                CITY_BLOCK_M,
                x0 + 60,
                y0 + side * offset,
                0.06,
                this.materials.sidewalk,
            );
        }
        for (const side of [-1, 1]) {
            this.box(
                root,
                "city-curb",
                this.materials.curb,
                x0 + side * CITY_ROAD_HALF_M,
                y0 + 60,
                0.09,
                0.24,
                0.32,
                CITY_BLOCK_M,
            );
            this.box(
                root,
                "city-curb",
                this.materials.curb,
                x0 + 60,
                y0 + side * CITY_ROAD_HALF_M,
                0.09,
                CITY_BLOCK_M,
                0.24,
                0.32,
                undefined,
                this.materials.curb,
            );
        }
    }

    private buildMedian(root: TransformNode, x0: number, y0: number): void {
        const width = CITY_MEDIAN_HALF_M * 2;
        this.box(
            root,
            "city-median",
            this.materials.curb,
            x0,
            y0 + 60,
            0.11,
            width,
            0.22,
            CITY_BLOCK_M,
        );
        this.box(
            root,
            "city-median",
            this.materials.curb,
            x0 + 60,
            y0,
            0.11,
            CITY_BLOCK_M,
            0.22,
            width,
        );
        const random = mulberry32(
            hashSeed(hashSeed(this.seed, Math.round(x0), Math.round(y0)), 0x3ed1),
        );
        for (const along of [24, 60, 96]) {
            this.tree(root, x0, y0 + along, 0.72 + random() * 0.16, random);
            this.tree(root, x0 + along, y0, 0.72 + random() * 0.16, random);
        }
        for (let along = 10; along < CITY_BLOCK_M - 8; along += 14) {
            if (random() < 0.35) continue;
            const lateral = (random() - 0.5) * 1.6;
            this.box(
                root,
                "city-median-shrub",
                this.materials.grassTuft,
                x0 + lateral,
                y0 + along,
                0.38,
                0.7,
                0.45,
                1.6,
            );
            this.box(
                root,
                "city-median-shrub",
                this.materials.grassTuft,
                x0 + along,
                y0 + lateral,
                0.38,
                1.6,
                0.45,
                0.7,
            );
        }
    }

    private buildMarkings(root: TransformNode, x0: number, y0: number): void {
        const laneOffsets = [
            CITY_MEDIAN_HALF_M + LANE_WIDTH_M,
            CITY_MEDIAN_HALF_M + LANE_WIDTH_M * 2,
            CITY_MEDIAN_HALF_M + LANE_WIDTH_M * 3,
        ];
        const mark = this.materials.markings;
        for (const side of [-1, 1]) {
            for (const offset of laneOffsets) {
                const lateral = side * offset;
                for (let along = 4; along < CITY_BLOCK_M; along += 9) {
                    this.box(
                        root,
                        "city-dash",
                        mark,
                        x0 + lateral,
                        y0 + along,
                        0.075,
                        0.14,
                        0.02,
                        3.2,
                    );
                    this.box(
                        root,
                        "city-dash",
                        mark,
                        x0 + along,
                        y0 + lateral,
                        0.075,
                        3.2,
                        0.02,
                        0.14,
                    );
                }
            }
            this.box(
                root,
                "city-edge",
                mark,
                x0 + side * (CITY_ROAD_HALF_M - 0.35),
                y0 + 60,
                0.075,
                0.16,
                0.02,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
            );
            this.box(
                root,
                "city-edge",
                mark,
                x0 + 60,
                y0 + side * (CITY_ROAD_HALF_M - 0.35),
                0.075,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
                0.02,
                0.16,
            );
            this.box(
                root,
                "city-median-edge",
                mark,
                x0 + side * (CITY_MEDIAN_HALF_M + 0.2),
                y0 + 60,
                0.085,
                0.14,
                0.02,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
            );
            this.box(
                root,
                "city-median-edge",
                mark,
                x0 + 60,
                y0 + side * (CITY_MEDIAN_HALF_M + 0.2),
                0.085,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
                0.02,
                0.14,
            );
        }
        for (const arm of [-1, 1] as const) {
            for (const lane of [0.5, 1.5]) {
                const laneCenter = CITY_MEDIAN_HALF_M + LANE_WIDTH_M * lane;
                this.laneArrow(
                    root,
                    mark,
                    x0 + arm * laneCenter,
                    y0 + arm * (CITY_ROAD_HALF_M + 8.4),
                    arm,
                );
                this.laneArrow(
                    root,
                    mark,
                    x0 + arm * (CITY_ROAD_HALF_M + 8.4),
                    y0 - arm * laneCenter,
                    arm,
                    (-arm * Math.PI) / 2,
                );
            }
            for (const side of [-1, 1] as const) {
                const stopY = y0 + arm * (CITY_ROAD_HALF_M + 4.6);
                const stopX = x0 + arm * (CITY_ROAD_HALF_M + 4.6);
                const span = CITY_ROAD_HALF_M - CITY_MEDIAN_HALF_M - 0.4;
                const center = CITY_MEDIAN_HALF_M + span * 0.5 + 0.2;
                this.box(
                    root,
                    "city-stop-line",
                    mark,
                    x0 + side * center,
                    stopY,
                    0.088,
                    span,
                    0.025,
                    0.42,
                );
                this.box(
                    root,
                    "city-stop-line",
                    mark,
                    stopX,
                    y0 + side * center,
                    0.088,
                    0.42,
                    0.025,
                    span,
                );
            }
        }
    }

    private laneArrow(
        root: TransformNode,
        material: PBRMaterial,
        x: number,
        y: number,
        direction: number,
        rotation = 0,
    ): void {
        const rotate = (dx: number, dy: number): [number, number] => {
            const cos = Math.cos(rotation);
            const sin = Math.sin(rotation);
            return [dx * cos - dy * sin, dx * sin + dy * cos];
        };
        const [ax, ay] = rotate(0, direction * 0.35);
        this.box(root, "city-arrow", material, x + ax, y + ay, 0.087, 0.26, 0.02, 2.1, rotation);
        for (const lean of [-1, 1]) {
            const [hx, hy] = rotate(lean * 0.24, direction * 1.35);
            this.box(
                root,
                "city-arrow-head",
                material,
                x + hx,
                y + hy,
                0.087,
                0.24,
                0.02,
                0.95,
                rotation + lean * 0.62,
            );
        }
    }

    private buildCrosswalks(root: TransformNode, x0: number, y0: number): void {
        const mark = this.materials.markings;
        const stripe = 0.65;
        const gap = 0.7;
        const count = Math.floor((CITY_ROAD_HALF_M * 2 - stripe) / (stripe + gap));
        for (const arm of [-1, 1]) {
            for (let index = 0; index < count; index += 1) {
                const offset = -CITY_ROAD_HALF_M + stripe + index * (stripe + gap);
                this.box(
                    root,
                    "city-crosswalk",
                    mark,
                    x0 + offset,
                    y0 + arm * (CITY_ROAD_HALF_M + 2.2),
                    0.08,
                    stripe,
                    0.02,
                    3,
                );
                this.box(
                    root,
                    "city-crosswalk",
                    mark,
                    x0 + arm * (CITY_ROAD_HALF_M + 2.2),
                    y0 + offset,
                    0.08,
                    3,
                    0.02,
                    stripe,
                );
            }
        }
    }

    private buildRoadWear(
        root: TransformNode,
        x0: number,
        y0: number,
        gx: number,
        gy: number,
    ): void {
        const random = mulberry32(hashSeed(hashSeed(this.seed, gx, gy), 0x7a11));
        for (let patch = 0; patch < 4; patch += 1) {
            const alongX = random() < 0.5;
            const across = (random() - 0.5) * (CITY_ROAD_HALF_M * 1.5);
            const along = 20 + random() * (CITY_BLOCK_M - 40);
            const length = 2.5 + random() * 4.5;
            const width = 1.4 + random() * 1.8;
            this.box(
                root,
                "city-road-patch",
                this.materials.wetPatch,
                x0 + (alongX ? across : along),
                y0 + (alongX ? along : across),
                0.046,
                alongX ? width : length,
                0.012,
                alongX ? length : width,
                (random() - 0.5) * 0.25,
            );
        }
        for (let manhole = 0; manhole < 2; manhole += 1) {
            const alongX = manhole === 0;
            const across = (random() - 0.5) * (CITY_ROAD_HALF_M * 1.2);
            const along = 20 + random() * (CITY_BLOCK_M - 40);
            this.place(
                root,
                this.materials.cylinderSource("city-manhole", this.materials.roof, 12),
                x0 + (alongX ? across : along),
                y0 + (alongX ? along : across),
                0.052,
                0.95,
                0.03,
                0.95,
            );
        }
        for (const side of [-1, 1] as const) {
            for (const along of [18, 46, 78, 102]) {
                if (random() < 0.35) continue;
                this.box(
                    root,
                    "city-drain",
                    this.materials.roof,
                    x0 + side * (CITY_ROAD_HALF_M - 0.55),
                    y0 + along,
                    0.048,
                    0.7,
                    0.02,
                    0.35,
                );
                this.box(
                    root,
                    "city-drain",
                    this.materials.roof,
                    x0 + along,
                    y0 + side * (CITY_ROAD_HALF_M - 0.55),
                    0.048,
                    0.35,
                    0.02,
                    0.7,
                );
            }
        }
    }

    private buildBuildings(root: TransformNode, buildings: CityBuilding[]): void {
        for (const building of buildings) {
            const random = mulberry32(
                hashSeed(
                    hashSeed(this.seed, Math.round(building.x * 10), Math.round(building.y * 10)),
                    0xb1d,
                ),
            );
            const tall = building.height >= 45;
            const wall = this.facadeSource(building.style, tall);
            const towerWall = this.facadeUpperSource(building.style, tall);
            const frame = this.facadeFrame(building);
            const length = frame.axis === "x" ? building.width : building.depth;
            const tiered = building.height > 22 && random() < 0.62;
            const podiumHeight = tiered
                ? building.height * (0.26 + random() * 0.24)
                : building.height;

            const lower = wall.createInstance(`city-building-${building.x}-${building.y}`);
            lower.position.set(building.y, podiumHeight * 0.5, building.x);
            lower.scaling.set(building.depth, podiumHeight, building.width);
            lower.parent = root;
            lower.isPickable = false;

            let roofY = podiumHeight;
            let roofWidth = building.width;
            let roofDepth = building.depth;
            if (tiered) {
                const cap = this.materials
                    .boxSource("city-podium-cap", this.materials.curb)
                    .createInstance(`city-podium-cap-${building.x}-${building.y}`);
                cap.position.set(building.y, podiumHeight + 0.12, building.x);
                cap.scaling.set(building.depth + 0.55, 0.24, building.width + 0.55);
                cap.parent = root;
                cap.isPickable = false;
                const upperWidth = building.width * (0.7 + random() * 0.16);
                const upperDepth = building.depth * (0.7 + random() * 0.16);
                const upperHeight = building.height - podiumHeight - 0.24;
                const upper = towerWall.createInstance(
                    `city-building-upper-${building.x}-${building.y}`,
                );
                upper.position.set(building.y, podiumHeight + 0.24 + upperHeight * 0.5, building.x);
                upper.scaling.set(upperDepth, upperHeight, upperWidth);
                upper.parent = root;
                upper.isPickable = false;
                roofY = podiumHeight + 0.24 + upperHeight;
                roofWidth = upperWidth;
                roofDepth = upperDepth;
            }

            const roof = this.materials
                .boxSource("city-roof", this.materials.roof)
                .createInstance(`city-roof-${building.x}-${building.y}`);
            roof.position.set(building.y, roofY + 0.16, building.x);
            roof.scaling.set(roofDepth + 0.6, 0.32, roofWidth + 0.6);
            roof.parent = root;
            roof.isPickable = false;
            const roofTop = roofY + 0.32;

            if (this.detail >= 1)
                for (const sign of [-1, 1]) {
                    this.box(
                        root,
                        "city-parapet",
                        this.materials.curb,
                        building.x,
                        building.y + sign * roofDepth * 0.5,
                        roofTop + 0.16,
                        roofWidth + 0.6,
                        0.36,
                        0.24,
                    );
                    this.box(
                        root,
                        "city-parapet",
                        this.materials.curb,
                        building.x + sign * roofWidth * 0.5,
                        building.y,
                        roofTop + 0.16,
                        0.24,
                        0.36,
                        roofDepth + 0.6,
                    );
                }

            const unitX = building.x + (random() - 0.5) * roofWidth * 0.45;
            const unitY = building.y + (random() - 0.5) * roofDepth * 0.45;
            if (this.detail >= 2 && (building.rooftop || random() < 0.35)) {
                this.box(
                    root,
                    "city-roof-unit",
                    this.materials.foundation,
                    unitX,
                    unitY,
                    roofTop + 0.85,
                    roofDepth * 0.28,
                    1.7,
                    roofWidth * 0.26,
                );
                this.box(
                    root,
                    "city-roof-vent",
                    this.materials.fence,
                    unitX,
                    unitY,
                    roofTop + 1.85,
                    roofDepth * 0.16,
                    0.3,
                    roofWidth * 0.14,
                );
            }
            if (this.detail >= 2 && random() < 0.55) {
                const acX = building.x + (random() - 0.5) * roofWidth * 0.5;
                const acY = building.y + (random() - 0.5) * roofDepth * 0.5;
                this.box(
                    root,
                    "city-roof-ac",
                    this.materials.warehouse,
                    acX,
                    acY,
                    roofTop + 0.55,
                    1.6,
                    1.1,
                    1.2,
                );
            }
            if (this.detail >= 2 && random() < 0.42) {
                const tankX = building.x + (random() - 0.5) * roofWidth * 0.4;
                const tankY = building.y + (random() - 0.5) * roofDepth * 0.4;
                this.box(
                    root,
                    "city-tank-stand",
                    this.materials.fence,
                    tankX,
                    tankY,
                    roofTop + 0.3,
                    1.7,
                    0.6,
                    1.7,
                );
                this.place(
                    root,
                    this.materials.cylinderSource("city-tank", this.materials.tank, 10),
                    tankX,
                    tankY,
                    roofTop + 0.6 + 1.2,
                    1.9,
                    2.4,
                    1.9,
                );
                this.place(
                    root,
                    this.materials.coneSource("city-tank-cone", this.materials.tank, 10),
                    tankX,
                    tankY,
                    roofTop + 0.6 + 2.4 + 0.36,
                    2.0,
                    0.72,
                    2.0,
                );
            }
            if (this.detail >= 2 && (building.height >= 30 || random() < 0.3)) {
                const antennaX = building.x + (random() - 0.5) * roofWidth * 0.5;
                const antennaY = building.y + (random() - 0.5) * roofDepth * 0.5;
                const antennaHeight = 3 + random() * 4.5;
                this.place(
                    root,
                    this.materials.cylinderSource("city-antenna", this.materials.fence, 6),
                    antennaX,
                    antennaY,
                    roofTop + antennaHeight * 0.5,
                    0.12,
                    antennaHeight,
                    0.12,
                );
                this.box(
                    root,
                    "city-antenna-beacon",
                    this.materials.signalRed,
                    antennaX,
                    antennaY,
                    roofTop + antennaHeight + 0.12,
                    0.22,
                    0.22,
                    0.22,
                );
            }

            if (this.detail >= 2)
                this.facadeBox(
                    root,
                    "city-storefront",
                    this.materials.storefrontGlass,
                    frame,
                    0.11,
                    1.5,
                    0.16,
                    2.7,
                    length * 0.62,
                    -length * 0.09,
                );
            if (this.detail >= 2)
                this.facadeBox(
                    root,
                    "city-door",
                    this.materials.roof,
                    frame,
                    0.13,
                    1.3,
                    0.2,
                    2.5,
                    1.4,
                    length * 0.29,
                );
            if (this.detail >= 2)
                this.facadeBox(
                    root,
                    "city-awning",
                    this.materials.awning,
                    frame,
                    0.86,
                    3.05,
                    1.5,
                    0.22,
                    length * 0.78,
                );
            if (this.detail >= 2)
                this.facadeBox(
                    root,
                    "city-sign-band",
                    this.materials.signLit,
                    frame,
                    0.14,
                    3.48,
                    0.18,
                    0.44,
                    Math.min(4.8, length * 0.3),
                    length * 0.12,
                );
            if (this.detail >= 2)
                this.facadeBox(
                    root,
                    "city-shop-glow",
                    this.materials.litWindow,
                    frame,
                    0.1,
                    2.8,
                    0.12,
                    0.12,
                    length * 0.68,
                    -length * 0.04,
                );
            if (this.detail >= 2) {
                const bladeAlong = length * 0.34;
                const bladeX =
                    frame.axis === "x" ? frame.faceX + bladeAlong : frame.faceX + frame.out * 0.62;
                const bladeY =
                    frame.axis === "x" ? frame.faceY + frame.out * 0.62 : frame.faceY + bladeAlong;
                this.box(
                    root,
                    "city-blade-sign",
                    this.materials.signage,
                    bladeX,
                    bladeY,
                    4.2,
                    frame.axis === "x" ? 0.14 : 0.72,
                    0.62,
                    frame.axis === "x" ? 0.72 : 0.14,
                );
            }
        }
    }

    private facadeFrame(building: CityBuilding): FacadeFrame {
        const toWest = building.x - CITY_ROAD_HALF_M - CITY_SIDEWALK_M;
        const toEast = CITY_BLOCK_M - CITY_ROAD_HALF_M - CITY_SIDEWALK_M - building.x;
        const toSouth = building.y - CITY_ROAD_HALF_M - CITY_SIDEWALK_M;
        const toNorth = CITY_BLOCK_M - CITY_ROAD_HALF_M - CITY_SIDEWALK_M - building.y;
        const minimum = Math.min(toWest, toEast, toSouth, toNorth);
        if (minimum === toSouth) {
            return {
                axis: "x",
                out: -1,
                faceX: building.x,
                faceY: building.y - building.depth * 0.5,
            };
        }
        if (minimum === toNorth) {
            return {
                axis: "x",
                out: 1,
                faceX: building.x,
                faceY: building.y + building.depth * 0.5,
            };
        }
        if (minimum === toWest) {
            return {
                axis: "y",
                out: -1,
                faceX: building.x - building.width * 0.5,
                faceY: building.y,
            };
        }
        return {
            axis: "y",
            out: 1,
            faceX: building.x + building.width * 0.5,
            faceY: building.y,
        };
    }

    private facadeBox(
        root: TransformNode,
        key: string,
        material: PBRMaterial,
        frame: FacadeFrame,
        offsetOut: number,
        centerY: number,
        thickness: number,
        height: number,
        length: number,
        alongOffset = 0,
    ): void {
        const cityX =
            frame.axis === "x" ? frame.faceX + alongOffset : frame.faceX + frame.out * offsetOut;
        const cityY =
            frame.axis === "x" ? frame.faceY + frame.out * offsetOut : frame.faceY + alongOffset;
        this.box(
            root,
            key,
            material,
            cityX,
            cityY,
            centerY,
            frame.axis === "x" ? length : thickness,
            height,
            frame.axis === "x" ? thickness : length,
        );
    }

    private buildProps(
        root: TransformNode,
        x0: number,
        y0: number,
        plaza: boolean,
        gx: number,
        gy: number,
    ): void {
        const random = mulberry32(hashSeed(hashSeed(this.seed, gx, gy), 0x9f13));
        for (const side of [-1, 1]) {
            for (const along of [30, 80]) {
                const treeX = x0 + side * (CITY_ROAD_HALF_M + 3.3);
                const treeY = y0 + along + (random() - 0.5) * 4;
                this.box(
                    root,
                    "city-planter",
                    this.materials.curb,
                    treeX,
                    treeY,
                    0.2,
                    1.15,
                    0.28,
                    1.15,
                );
                this.tree(root, treeX, treeY, 0.88 + random() * 0.26, random);
            }
            for (const along of [30, 80]) {
                const treeX = x0 + along + (random() - 0.5) * 4;
                const treeY = y0 + side * (CITY_ROAD_HALF_M + 3.3);
                this.box(
                    root,
                    "city-planter",
                    this.materials.curb,
                    treeX,
                    treeY,
                    0.2,
                    1.15,
                    0.28,
                    1.15,
                );
                this.tree(root, treeX, treeY, 0.82 + random() * 0.24, random);
            }
        }
        if (!plaza) {
            for (const side of [-1, 1]) {
                for (const along of [20]) {
                    this.streetlight(
                        root,
                        x0 + side * (CITY_ROAD_HALF_M + 2.2),
                        y0 + along,
                        -side,
                        0,
                    );
                    this.streetlight(
                        root,
                        x0 + along,
                        y0 + side * (CITY_ROAD_HALF_M + 2.2),
                        0,
                        -side,
                    );
                }
            }
            const carSlots = [[x0 + CITY_ROAD_HALF_M - 1.7, y0 + 32, Math.PI / 2]] as const;
            for (let index = 0; index < carSlots.length; index += 1) {
                const slot = carSlots[index]!;
                if (index > 0 && random() < 0.45) continue;
                this.parkedCar(root, slot[0], slot[1], slot[2], random);
            }
        }
        const state = Math.floor(random() * 3);
        const corner = CITY_ROAD_HALF_M + 1.4;
        if (random() < 0.85) {
            this.trafficSignal(root, x0 + corner, y0 + corner, state, Math.PI);
        }
        if (random() < 0.65) {
            this.trafficSignal(root, x0 - corner, y0 - corner, (state + 1) % 3, 0);
        }
        if (plaza && this.detail >= 2) this.buildPlaza(root, x0, y0);
    }

    private buildPlaza(root: TransformNode, x0: number, y0: number): void {
        const cx = x0 + 60;
        const cy = y0 + 60;
        this.place(
            root,
            this.materials.cylinderSource("city-fountain-basin", this.materials.curb, 16),
            cx,
            cy,
            0.26,
            7.4,
            0.52,
            7.4,
        );
        this.place(
            root,
            this.materials.cylinderSource("city-fountain-water", this.materials.shallowWater, 16),
            cx,
            cy,
            0.55,
            6.4,
            0.12,
            6.4,
        );
        this.place(
            root,
            this.materials.cylinderSource("city-fountain-column", this.materials.curb, 10),
            cx,
            cy,
            1.5,
            1.1,
            2.4,
            1.1,
        );
        this.place(
            root,
            this.materials.cylinderSource("city-fountain-bowl", this.materials.curb, 12),
            cx,
            cy,
            2.85,
            3.0,
            0.32,
            3.0,
        );
        for (const side of [-1, 1]) {
            this.bench(root, cx + side * 9, cy, Math.PI / 2, side * 0.26, 0);
            this.bench(root, cx, cy + side * 9, 0, 0, side * 0.26);
            for (const along of [-6, 0, 6]) {
                this.streetlight(root, cx + side * 26, cy + along, -side, 0);
            }
            this.tree(
                root,
                cx + side * 26,
                cy + side * 22,
                1.15,
                mulberry32(hashSeed(this.seed, side, 3)),
            );
        }
        this.place(
            root,
            this.materials.cylinderSource("city-plaza-lamp", this.materials.tunnelLamp, 8),
            cx,
            cy,
            4.2,
            0.8,
            0.7,
            0.8,
        );
    }

    private sidewalkFurniture(
        root: TransformNode,
        x0: number,
        y0: number,
        random: () => number,
    ): void {
        for (const side of [-1, 1] as const) {
            const inner = x0 + side * (CITY_ROAD_HALF_M + 4.35);
            const curbside = x0 + side * (CITY_ROAD_HALF_M + 1.2);
            for (const along of [38, 78]) {
                if (random() < 0.35) continue;
                this.bench(root, inner, y0 + along, Math.PI / 2, side * 0.26, 0);
                this.place(
                    root,
                    this.materials.cylinderSource("city-bin", this.materials.containerC, 8),
                    inner,
                    y0 + along + 2.4,
                    0.48,
                    0.56,
                    0.96,
                    0.56,
                );
            }
            if (random() < 0.75) {
                this.place(
                    root,
                    this.materials.cylinderSource("city-hydrant", this.materials.signalRed, 8),
                    curbside,
                    y0 + 55,
                    0.36,
                    0.3,
                    0.72,
                    0.3,
                );
                this.box(
                    root,
                    "city-hydrant-cap",
                    this.materials.signalRed,
                    curbside,
                    y0 + 55,
                    0.76,
                    0.36,
                    0.12,
                    0.36,
                );
            }
            if (random() < 0.65) {
                const rackY = y0 + 47;
                const rackX = x0 + side * (CITY_ROAD_HALF_M + 3.95);
                for (let hoop = -1; hoop <= 1; hoop += 1) {
                    const baseY = rackY + hoop * 0.82;
                    this.box(
                        root,
                        "city-bike-rack",
                        this.materials.fence,
                        rackX,
                        baseY,
                        0.75,
                        0.86,
                        0.07,
                        0.07,
                    );
                    for (const leg of [-1, 1]) {
                        this.box(
                            root,
                            "city-bike-rack-leg",
                            this.materials.fence,
                            rackX + leg * 0.39,
                            baseY,
                            0.4,
                            0.07,
                            0.8,
                            0.07,
                        );
                    }
                }
            }
            if (random() < 0.4) {
                const shelterX = x0 + side * (CITY_ROAD_HALF_M + 2.9);
                const shelterY = y0 + 64;
                for (const dx of [-0.85, 0.85]) {
                    for (const dy of [-1.9, 1.9]) {
                        this.box(
                            root,
                            "city-shelter-post",
                            this.materials.fence,
                            shelterX + dx,
                            shelterY + dy,
                            1.35,
                            0.1,
                            2.7,
                            0.1,
                        );
                    }
                }
                this.box(
                    root,
                    "city-shelter-roof",
                    this.materials.roof,
                    shelterX,
                    shelterY,
                    2.74,
                    2.2,
                    0.14,
                    4.3,
                );
                this.box(
                    root,
                    "city-shelter-glass",
                    this.materials.storefrontGlass,
                    shelterX + side * 0.9,
                    shelterY,
                    1.45,
                    0.08,
                    2.2,
                    3.7,
                );
                this.box(
                    root,
                    "city-shelter-ad",
                    this.materials.signLit,
                    shelterX,
                    shelterY + 1.95,
                    1.55,
                    0.95,
                    1.5,
                    0.14,
                );
                this.box(
                    root,
                    "city-shelter-seat",
                    this.materials.warehouse,
                    shelterX,
                    shelterY,
                    0.48,
                    0.5,
                    0.12,
                    2.6,
                );
            }
        }
        for (const side of [-1, 1] as const) {
            this.place(
                root,
                this.materials.cylinderSource("city-bin", this.materials.containerC, 8),
                x0 + 30,
                y0 + side * (CITY_ROAD_HALF_M + 4.3),
                0.48,
                0.56,
                0.96,
                0.56,
            );
            this.place(
                root,
                this.materials.cylinderSource("city-hydrant", this.materials.signalRed, 8),
                x0 + 90,
                y0 + side * (CITY_ROAD_HALF_M + 1.2),
                0.36,
                0.3,
                0.72,
                0.3,
            );
            if (random() < 0.5) {
                this.bench(root, x0 + 52, y0 + side * (CITY_ROAD_HALF_M + 4.35), 0, 0, side * 0.26);
            }
        }
    }

    private bench(
        root: TransformNode,
        x: number,
        y: number,
        rotation: number,
        backX: number,
        backY: number,
    ): void {
        this.box(
            root,
            "city-bench",
            this.materials.warehouse,
            x,
            y,
            0.48,
            1.8,
            0.12,
            0.56,
            rotation,
        );
        for (const end of [-0.65, 0.65]) {
            this.box(
                root,
                "city-bench-leg",
                this.materials.fence,
                x + Math.cos(rotation) * end,
                y + Math.sin(rotation) * end,
                0.24,
                0.12,
                0.48,
                0.46,
                rotation,
            );
        }
        this.box(
            root,
            "city-bench-back",
            this.materials.warehouse,
            x + backX,
            y + backY,
            0.8,
            1.8,
            0.52,
            0.1,
            rotation,
        );
    }

    private tree(
        root: TransformNode,
        x: number,
        y: number,
        scale: number,
        random: () => number,
    ): void {
        const total = (4.8 + random() * 1.5) * scale;
        const trunkHeight = total * (0.34 + random() * 0.06);
        const canopyHeight = total - trunkHeight * 0.55;
        const canopyWidth = (1.9 + random() * 0.7) * scale;
        const trunkGirth = (0.62 + random() * 0.22) * scale;
        this.place(
            root,
            this.materials.treeTrunk,
            x,
            y,
            trunkHeight * 0.5,
            trunkGirth,
            trunkHeight / 5,
            trunkGirth,
            random() * Math.PI * 2,
        );
        if (this.detail >= 1) {
            for (let branch = 0; branch < 2; branch += 1) {
                const yaw = random() * Math.PI * 2;
                const tilt = 0.55 + random() * 0.35;
                const length = canopyHeight * (0.3 + random() * 0.12);
                const reach = Math.sin(tilt) * length * 0.5;
                this.place(
                    root,
                    this.materials.treeTrunk,
                    x - Math.sin(yaw) * reach,
                    y + Math.cos(yaw) * reach,
                    trunkHeight * 0.92 + Math.cos(tilt) * length * 0.5,
                    0.2,
                    length / 5,
                    0.2,
                    yaw,
                    0,
                    -tilt,
                );
            }
        }
        const lobes = [
            {
                material: this.materials.treeCanopy,
                angle: 0,
                reach: 0,
                up: 0.44,
                size: 1,
                lift: 0.5,
            },
            {
                material: this.materials.treeCanopyDark,
                angle: random() * Math.PI * 2,
                reach: 0.36,
                up: 0.34,
                size: 0.68,
                lift: 0,
            },
            {
                material: this.materials.treeCanopyLight,
                angle: 0,
                reach: 0.32,
                up: 0.38,
                size: 0.64,
                lift: 0,
            },
        ];
        for (let index = 0; index < lobes.length; index += 1) {
            const lobe = lobes[index]!;
            const angle =
                index === 2 ? lobes[1]!.angle + Math.PI + (random() - 0.5) * 0.8 : lobe.angle;
            const reach = lobe.reach * canopyWidth;
            const size = canopyWidth * lobe.size * (0.88 + random() * 0.24);
            const height = canopyHeight * (0.62 + lobe.lift * 0.16) * lobe.size;
            this.place(
                root,
                lobe.material,
                x + Math.cos(angle) * reach,
                y + Math.sin(angle) * reach,
                trunkHeight + canopyHeight * lobe.up,
                size,
                height,
                size * (0.85 + random() * 0.25),
                random() * Math.PI * 2,
            );
        }
    }

    private streetlight(
        root: TransformNode,
        x: number,
        y: number,
        armX: number,
        armY: number,
    ): void {
        this.place(
            root,
            this.materials.cylinderSource("city-light-post", this.materials.fence, 8),
            x,
            y,
            3.7,
            0.17,
            7.4,
            0.17,
        );
        this.box(root, "city-light-base", this.materials.curb, x, y, 0.3, 0.42, 0.6, 0.42);
        this.box(
            root,
            "city-light-arm",
            this.materials.fence,
            x + armX * 0.95,
            y + armY * 0.95,
            6.95,
            armX !== 0 ? 1.9 : 0.12,
            0.12,
            armY !== 0 ? 1.9 : 0.12,
        );
        this.box(
            root,
            "city-light-head",
            this.materials.tunnelLamp,
            x + armX * 1.8,
            y + armY * 1.8,
            6.88,
            armX !== 0 ? 0.62 : 0.34,
            0.16,
            armY !== 0 ? 0.62 : 0.34,
        );
    }

    private parkedCar(
        root: TransformNode,
        x: number,
        y: number,
        heading: number,
        random: () => number,
    ): void {
        const bodies = [this.materials.carBodyA, this.materials.carBodyB, this.materials.carBodyC];
        const body = bodies[Math.floor(random() * bodies.length)]!;
        const van = random() < 0.28;
        const length = van ? 5.0 : 4.3;
        const bodyHeight = van ? 0.95 : 0.6;
        const bodyCenter = van ? 0.78 : 0.62;
        const cabinHeight = van ? 0.62 : 0.5;
        const cabinCenter = van ? 1.52 : 1.12;
        const cabinLength = van ? 3.1 : 2.2;
        const cabinOffset = van ? -0.55 : -0.2;
        const wheelRadius = 0.34;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const part = (
            key: string,
            material: PBRMaterial,
            along: number,
            across: number,
            height: number,
            widthX: number,
            heightY: number,
            widthY: number,
        ): void => {
            this.box(
                root,
                key,
                material,
                x + cos * along - sin * across,
                y + sin * along + cos * across,
                height,
                widthX,
                heightY,
                widthY,
                heading,
            );
        };
        for (const along of [-length * 0.31, length * 0.31]) {
            for (const across of [-0.78, 0.78]) {
                part(
                    "city-car-wheel",
                    this.materials.roof,
                    along,
                    across,
                    wheelRadius,
                    0.62,
                    0.56,
                    0.14,
                );
            }
        }
        part("city-car-body", body, 0, 0, bodyCenter, length, bodyHeight, 1.82);
        part(
            "city-car-cabin",
            this.materials.storefrontGlass,
            cabinOffset,
            0,
            cabinCenter,
            cabinLength,
            cabinHeight,
            1.6,
        );
        part(
            "city-car-roof",
            body,
            cabinOffset,
            0,
            cabinCenter + cabinHeight * 0.5 + 0.04,
            cabinLength * 0.92,
            0.1,
            1.5,
        );
        part(
            "city-car-headlight",
            this.materials.tunnelLamp,
            length * 0.49,
            0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.12,
            0.16,
            0.3,
        );
        part(
            "city-car-headlight",
            this.materials.tunnelLamp,
            length * 0.49,
            -0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.12,
            0.16,
            0.3,
        );
        part(
            "city-car-taillight",
            this.materials.signalRed,
            -length * 0.49,
            0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.1,
            0.14,
            0.28,
        );
        part(
            "city-car-taillight",
            this.materials.signalRed,
            -length * 0.49,
            -0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.1,
            0.14,
            0.28,
        );
    }

    private trafficSignal(
        root: TransformNode,
        x: number,
        y: number,
        state: number,
        heading = 0,
    ): void {
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const at = (along: number, across: number): [number, number] => [
            x + cos * along - sin * across,
            y + sin * along + cos * across,
        ];
        const [postX, postY] = at(0, 0);
        this.place(
            root,
            this.materials.cylinderSource("city-signal-post", this.materials.fence, 8),
            postX,
            postY,
            3.05,
            0.19,
            6.1,
            0.19,
        );
        this.box(root, "city-signal-base", this.materials.curb, postX, postY, 0.25, 0.4, 0.5, 0.4);
        const [armX, armY] = at(2.15, 0);
        this.box(
            root,
            "city-signal-arm",
            this.materials.fence,
            armX,
            armY,
            5.72,
            4.3,
            0.13,
            0.13,
            heading,
        );
        const [boxX, boxY] = at(4.05, 0);
        this.box(
            root,
            "city-signal-housing",
            this.materials.roof,
            boxX,
            boxY,
            5.2,
            0.42,
            1.22,
            0.5,
            heading,
        );
        const lamps: Array<[number, PBRMaterial]> = [
            [5.62, this.materials.signalRed],
            [5.2, this.materials.signalAmber],
            [4.78, this.materials.signalGreen],
        ];
        for (let index = 0; index < lamps.length; index += 1) {
            const [lampY, material] = lamps[index]!;
            const lit = index === state;
            const along = lit ? 4.25 : 4.22;
            const [sx, sy] = at(along, 0.16);
            const [sx2, sy2] = at(along, -0.16);
            this.box(
                root,
                "city-signal-lamp",
                lit ? material : this.materials.roof,
                sx,
                sy,
                lampY,
                0.07,
                0.28,
                0.25,
                heading,
            );
            this.box(
                root,
                "city-signal-lamp",
                lit ? material : this.materials.roof,
                sx2,
                sy2,
                lampY,
                0.07,
                0.28,
                0.25,
                heading,
            );
        }
        const [pedX, pedY] = at(0.26, 0);
        this.box(
            root,
            "city-ped-signal",
            this.materials.roof,
            pedX,
            pedY,
            2.65,
            0.16,
            0.42,
            0.32,
            heading,
        );
        const [pedLitX, pedLitY] = at(0.35, 0);
        this.box(
            root,
            "city-ped-lamp",
            state === 2 ? this.materials.signalGreen : this.materials.signalRed,
            pedLitX,
            pedLitY,
            2.65,
            0.06,
            0.28,
            0.22,
            heading,
        );
    }

    private box(
        root: TransformNode,
        key: string,
        material: PBRMaterial,
        cityX: number,
        cityY: number,
        height: number,
        widthX: number,
        heightY: number,
        widthY: number,
        rotation = 0,
        override?: PBRMaterial,
    ): void {
        const mesh = this.materials
            .boxSource(key, override ?? material)
            .createInstance(`${key}-${this.serial++}`);
        mesh.position.set(cityY, height, cityX);
        mesh.scaling.set(widthY, heightY, widthX);
        mesh.rotation.y = rotation;
        mesh.parent = root;
        mesh.isPickable = false;
    }

    private place(
        root: TransformNode,
        source: Mesh,
        x: number,
        y: number,
        height: number,
        scaleX: number,
        scaleY: number,
        scaleZ: number,
        rotationY = 0,
        rotationX = 0,
        rotationZ = 0,
    ): void {
        const mesh = source.createInstance(`${source.name}-${this.serial++}`);
        mesh.position.set(y, height, x);
        mesh.scaling.set(scaleX, scaleY, scaleZ);
        mesh.rotation.set(rotationX, rotationY, rotationZ);
        mesh.parent = root;
        mesh.isPickable = false;
    }

    private buildFacades(): void {
        for (let style = 0; style < 4; style += 1) {
            const row: PBRMaterial[] = [];
            const upperRow: PBRMaterial[] = [];
            for (const tall of [false, true]) {
                row.push(this.facadeMaterial(style, tall, true));
                upperRow.push(this.facadeMaterial(style, tall, false));
            }
            this.facades.push(row);
            this.facadesUpper.push(upperRow);
        }
    }

    private facadeSource(style: number, tall: boolean): Mesh {
        return this.materials.boxSource(
            `city-facade-${style}-${tall ? "tall" : "low"}`,
            this.facades[style]![tall ? 1 : 0]!,
        );
    }

    private facadeUpperSource(style: number, tall: boolean): Mesh {
        return this.materials.boxSource(
            `city-facade-upper-${style}-${tall ? "tall" : "low"}`,
            this.facadesUpper[style]![tall ? 1 : 0]!,
        );
    }

    private facadeMaterial(style: number, tall: boolean, groundFloor: boolean): PBRMaterial {
        const palettes = [
            {
                kind: "brick",
                wall: "#74473c",
                mortar: "#55352e",
                band: "#633d34",
                trim: "#bfae96",
                frame: "#2b2521",
                glass: "#1a2630",
                sky: "#41576a",
                lit: "#efc47e",
                signs: ["#7a3d30", "#3e5946", "#a8844a"],
            },
            {
                kind: "stone",
                wall: "#b2a791",
                mortar: "#978d79",
                band: "#9b907b",
                trim: "#d3c8b2",
                frame: "#3a342b",
                glass: "#1e2d37",
                sky: "#486073",
                lit: "#ffd48c",
                signs: ["#4d6a58", "#8a4a3a", "#3f5668"],
            },
            {
                kind: "slate",
                wall: "#4b5c69",
                mortar: "#3a4853",
                band: "#3c4b57",
                trim: "#8b98a1",
                frame: "#1b2329",
                glass: "#15212b",
                sky: "#3a5063",
                lit: "#ffd08a",
                signs: ["#a8743a", "#38604f", "#7d3f36"],
            },
            {
                kind: "concrete",
                wall: "#59585b",
                mortar: "#47464a",
                band: "#47464a",
                trim: "#807f84",
                frame: "#1f2124",
                glass: "#18232c",
                sky: "#3a4d5f",
                lit: "#f4c67a",
                signs: ["#8b5a3c", "#3e5a63", "#6f3c38"],
            },
        ];
        const palette = palettes[style]!;
        const columns = tall ? 9 : 7;
        const rows = tall ? 18 : 8;
        const width = groundFloor ? 512 : 256;
        const height = groundFloor ? 1024 : 512;
        const random = mulberry32(
            hashSeed(0x0facade, style, (tall ? 1 : 0) * 2 + (groundFloor ? 1 : 0)),
        );
        const texture = new DynamicTexture(
            groundFloor ? `city-facade-${style}-${tall}` : `city-facade-upper-${style}-${tall}`,
            { width, height },
            this.scene,
            true,
        );
        const context = texture.getContext() as unknown as CanvasRenderingContext2D;

        context.fillStyle = palette.wall;
        context.fillRect(0, 0, width, height);
        // Wall grain: brick courses, stone blocks or poured concrete panels.
        if (palette.kind === "brick") {
            const brickH = Math.max(8, Math.round(height / 82));
            const brickW = Math.round(brickH * 2.4);
            for (let row = 0, y = 0; y < height; y += brickH, row += 1) {
                const offset = row % 2 === 0 ? 0 : brickW / 2;
                for (let x = -brickW; x < width; x += brickW) {
                    const shade = random();
                    context.fillStyle =
                        shade < 0.5
                            ? `rgba(0,0,0,${0.03 + random() * 0.09})`
                            : `rgba(255,232,210,${0.02 + random() * 0.055})`;
                    context.fillRect(x + offset + 1, y + 1, brickW - 2, brickH - 2);
                }
                context.fillStyle = palette.mortar;
                context.globalAlpha = 0.42;
                context.fillRect(0, y, width, 1);
                context.globalAlpha = 1;
                for (let x = -brickW; x < width; x += brickW) {
                    context.fillStyle = palette.mortar;
                    context.globalAlpha = 0.3;
                    context.fillRect(x + offset, y, 1, brickH);
                }
                context.globalAlpha = 1;
            }
        } else {
            const panelRows = Math.max(6, Math.round(height / 96));
            const panelH = height / panelRows;
            for (let y = 0; y < height; y += panelH) {
                context.fillStyle = "rgba(0,0,0,0.14)";
                context.fillRect(0, y, width, 1.5);
                context.fillStyle = "rgba(255,255,255,0.06)";
                context.fillRect(0, y + 1.5, width, 1);
            }
            const panelColumns = 5;
            for (let x = 0; x < width; x += width / panelColumns) {
                context.fillStyle = "rgba(0,0,0,0.08)";
                context.fillRect(x, 0, 1.5, height);
            }
            for (let stain = 0; stain < 26; stain += 1) {
                const x = random() * width;
                const y = random() * height * 0.7;
                const streak = 20 + random() * height * 0.25;
                const gradient = context.createLinearGradient(x, y, x, y + streak);
                const dark = random() < 0.6;
                gradient.addColorStop(0, dark ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.06)");
                gradient.addColorStop(1, "rgba(0,0,0,0)");
                context.fillStyle = gradient;
                context.fillRect(x, y, 2 + random() * 7, streak);
            }
        }
        for (let blotch = 0; blotch < 20; blotch += 1) {
            context.fillStyle =
                random() < 0.5
                    ? `rgba(0,0,0,${0.025 + random() * 0.04})`
                    : `rgba(255,240,220,${0.02 + random() * 0.03})`;
            const bw = 30 + random() * width * 0.4;
            const bh = 16 + random() * height * 0.12;
            context.fillRect(random() * width - bw * 0.5, random() * height, bw, bh);
        }

        const groundHeight = groundFloor ? Math.round(height * (tall ? 0.11 : 0.13)) : 0;
        const corniceHeight = Math.round(height * 0.042);
        context.fillStyle = palette.trim;
        context.fillRect(0, 0, width, corniceHeight);
        context.fillStyle = "rgba(255,255,255,0.16)";
        context.fillRect(0, 0, width, Math.max(1, corniceHeight * 0.12));
        context.fillStyle = "rgba(0,0,0,0.28)";
        context.fillRect(
            0,
            corniceHeight - Math.max(2, corniceHeight * 0.16),
            width,
            Math.max(2, corniceHeight * 0.16),
        );
        const dentil = Math.max(8, Math.round(width / 28));
        for (let x = 2; x < width; x += dentil) {
            context.fillStyle = "rgba(0,0,0,0.14)";
            context.fillRect(x, corniceHeight * 0.45, dentil * 0.4, corniceHeight * 0.35);
        }
        // Ambient occlusion band under the cornice.
        const corniceShade = context.createLinearGradient(
            0,
            corniceHeight,
            0,
            corniceHeight + height * 0.075,
        );
        corniceShade.addColorStop(0, "rgba(0,0,0,0.34)");
        corniceShade.addColorStop(0.5, "rgba(0,0,0,0.12)");
        corniceShade.addColorStop(1, "rgba(0,0,0,0)");
        context.fillStyle = corniceShade;
        context.fillRect(0, corniceHeight, width, height * 0.075);

        const floorsTop = corniceHeight;
        const floorsHeight = height - corniceHeight - groundHeight;
        const rowHeight = floorsHeight / rows;
        const marginX = Math.round(width * 0.045);
        const cellWidth = (width - marginX * 2) / columns;
        const windowWidth = cellWidth * 0.56;
        for (let column = 0; column <= columns; column += 1) {
            const edgeX = marginX + column * cellWidth;
            context.fillStyle = "rgba(0,0,0,0.1)";
            context.fillRect(edgeX - 1.5, floorsTop, 3, floorsHeight);
            context.fillStyle = "rgba(255,255,255,0.05)";
            context.fillRect(edgeX + 1.5, floorsTop, 1, floorsHeight);
        }
        for (const edge of [0, width - marginX * 0.7]) {
            context.fillStyle = palette.band;
            context.fillRect(edge, floorsTop, marginX * 0.7, floorsHeight);
            context.fillStyle = "rgba(0,0,0,0.22)";
            context.fillRect(edge + marginX * 0.7 - 2, floorsTop, 2, floorsHeight);
            context.fillStyle = "rgba(255,255,255,0.06)";
            context.fillRect(edge + 1, floorsTop, 1, floorsHeight);
        }

        for (let row = 0; row < rows; row += 1) {
            const rowY = floorsTop + row * rowHeight;
            context.fillStyle = palette.band;
            context.globalAlpha = 0.55;
            context.fillRect(0, rowY, width, rowHeight * 0.16);
            context.globalAlpha = 1;
            context.fillStyle = "rgba(0,0,0,0.22)";
            context.fillRect(0, rowY + rowHeight * 0.16, width, 2);
            context.fillStyle = "rgba(255,255,255,0.07)";
            context.fillRect(0, rowY + rowHeight * 0.16 + 2, width, 1);
            for (let column = 0; column < columns; column += 1) {
                const x = marginX + column * cellWidth + (cellWidth - windowWidth) * 0.5;
                const y = rowY + rowHeight * 0.28;
                const windowHeight = rowHeight * 0.48;
                const lit = random() < 0.15;
                const blind = !lit && random() < 0.24;
                const open = random();
                // Lintel and recessed frame.
                context.fillStyle = palette.trim;
                context.globalAlpha = 0.5;
                context.fillRect(x - 3, y - 4, windowWidth + 6, 3);
                context.globalAlpha = 1;
                context.fillStyle = palette.frame;
                context.fillRect(x - 2, y - 1, windowWidth + 4, windowHeight + 3);
                // Glass with upper sky reflection and lower interior darkness.
                const glass = context.createLinearGradient(x, y, x, y + windowHeight);
                if (lit) {
                    glass.addColorStop(0, palette.lit);
                    glass.addColorStop(1, "#b07f43");
                } else {
                    glass.addColorStop(0, palette.sky);
                    glass.addColorStop(0.45, palette.glass);
                    glass.addColorStop(1, "#0d141a");
                }
                context.fillStyle = glass;
                context.globalAlpha = lit ? 0.78 + random() * 0.2 : 0.82 + random() * 0.18;
                context.fillRect(x, y, windowWidth, windowHeight);
                context.globalAlpha = 1;
                if (blind) {
                    context.fillStyle = "rgba(218,214,200,0.32)";
                    context.fillRect(x, y, windowWidth, windowHeight * (0.3 + open * 0.45));
                    context.fillStyle = "rgba(0,0,0,0.12)";
                    for (let slat = y + 2; slat < y + windowHeight * 0.6; slat += 3) {
                        context.fillRect(x, slat, windowWidth, 1);
                    }
                }
                if (lit && random() < 0.5) {
                    context.fillStyle = "rgba(42,30,18,0.38)";
                    context.fillRect(
                        x + windowWidth * (open < 0.5 ? 0 : 0.55),
                        y + windowHeight * 0.4,
                        windowWidth * 0.42,
                        windowHeight * 0.6,
                    );
                }
                // Mullions: centre stile and a transom across the upper third.
                context.fillStyle = palette.frame;
                context.fillRect(x + windowWidth * 0.5 - 1, y, 2, windowHeight);
                context.fillRect(x, y + windowHeight * 0.38, windowWidth, 2);
                context.fillStyle = "rgba(255,255,255,0.1)";
                context.fillRect(x + 1, y + 1, windowWidth * 0.28, 1.5);
                // Top recess shadow inside the opening.
                context.fillStyle = "rgba(0,0,0,0.3)";
                context.fillRect(x, y, windowWidth, Math.max(2, windowHeight * 0.12));
                // Stone sill with a cast shadow below it.
                context.fillStyle = "rgba(0,0,0,0.34)";
                context.fillRect(x - 2, y + windowHeight + 5, windowWidth + 4, 2);
                context.fillStyle = palette.trim;
                context.globalAlpha = 0.85;
                context.fillRect(
                    x - 3,
                    y + windowHeight + 2,
                    windowWidth + 6,
                    Math.max(2, rowHeight * 0.05),
                );
                context.globalAlpha = 1;
                if (!lit && random() < 0.06) {
                    context.fillStyle = "rgba(150,154,156,0.7)";
                    context.fillRect(
                        x + windowWidth * 0.18,
                        y + windowHeight + 3,
                        windowWidth * 0.3,
                        windowHeight * 0.16,
                    );
                    context.fillStyle = "rgba(0,0,0,0.35)";
                    context.fillRect(
                        x + windowWidth * 0.18,
                        y + windowHeight + 3,
                        windowWidth * 0.3,
                        1.5,
                    );
                }
            }
        }

        if (groundFloor) {
            const groundY = height - groundHeight;
            context.fillStyle = "#23282b";
            context.fillRect(0, groundY, width, groundHeight);
            context.fillStyle = palette.trim;
            context.globalAlpha = 0.35;
            context.fillRect(0, groundY, width, 3);
            context.globalAlpha = 1;
            const fasciaHeight = groundHeight * 0.24;
            context.fillStyle = "#2c3134";
            context.fillRect(0, groundY, width, fasciaHeight);
            context.fillStyle = "#16191b";
            context.fillRect(
                0,
                height - Math.max(6, groundHeight * 0.08),
                width,
                Math.max(6, groundHeight * 0.08),
            );
            const shops = Math.max(3, Math.round(width / 118));
            const shopWidth = width / shops;
            for (let shop = 0; shop < shops; shop += 1) {
                const sx = shop * shopWidth;
                context.fillStyle = "rgba(0,0,0,0.38)";
                context.fillRect(sx - 2, groundY, 4, groundHeight);
                const signColor = palette.signs[shop % palette.signs.length]!;
                const signWidth = shopWidth * 0.54;
                const signX = sx + shopWidth * 0.11;
                context.fillStyle = signColor;
                context.fillRect(
                    signX,
                    groundY + fasciaHeight * 0.24,
                    signWidth,
                    fasciaHeight * 0.48,
                );
                context.fillStyle = "rgba(255,246,226,0.72)";
                context.fillRect(
                    signX + signWidth * 0.1,
                    groundY + fasciaHeight * 0.38,
                    signWidth * 0.26,
                    fasciaHeight * 0.18,
                );
                for (let glyph = 0; glyph < 3; glyph += 1) {
                    context.fillRect(
                        signX + signWidth * (0.44 + glyph * 0.15),
                        groundY + fasciaHeight * 0.34,
                        signWidth * 0.1,
                        fasciaHeight * 0.26,
                    );
                }
                const glassX = sx + shopWidth * 0.1;
                const glassW = shopWidth * 0.8;
                const glassY = groundY + fasciaHeight + 4;
                const glassH = groundHeight - fasciaHeight - Math.max(14, groundHeight * 0.16);
                const shopGlass = context.createLinearGradient(
                    glassX,
                    glassY,
                    glassX,
                    glassY + glassH,
                );
                if (random() < 0.55) {
                    shopGlass.addColorStop(0, "#e7bd74");
                    shopGlass.addColorStop(0.55, "#a9793f");
                    shopGlass.addColorStop(1, "#3a2e20");
                } else {
                    shopGlass.addColorStop(0, "#3d505e");
                    shopGlass.addColorStop(0.5, "#1c2933");
                    shopGlass.addColorStop(1, "#0e151b");
                }
                context.fillStyle = "#10171c";
                context.fillRect(glassX - 3, glassY - 3, glassW + 6, glassH + 6);
                context.fillStyle = shopGlass;
                context.fillRect(glassX, glassY, glassW, glassH);
                context.fillStyle = "rgba(0,0,0,0.38)";
                context.fillRect(glassX, glassY, glassW, Math.max(2, glassH * 0.08));
                const panes = 3;
                for (let pane = 1; pane < panes; pane += 1) {
                    context.fillStyle = "#10171c";
                    context.fillRect(glassX + (glassW / panes) * pane - 1.5, glassY, 3, glassH);
                }
                context.fillRect(glassX, glassY + glassH * 0.62, glassW, 2.5);
                context.fillStyle = "rgba(255,255,255,0.1)";
                context.beginPath();
                context.moveTo(glassX + glassW * 0.1, glassY);
                context.lineTo(glassX + glassW * 0.3, glassY);
                context.lineTo(glassX + glassW * 0.06, glassY + glassH);
                context.lineTo(glassX, glassY + glassH);
                context.closePath();
                context.fill();
                if (shop % 2 === 1) {
                    const doorWidth = glassW * 0.24;
                    const doorX = glassX + glassW * 0.64;
                    context.fillStyle = "#0c1114";
                    context.fillRect(doorX, glassY + glassH * 0.16, doorWidth, glassH * 0.84);
                    context.fillStyle = "rgba(200,190,170,0.5)";
                    context.fillRect(
                        doorX + doorWidth * 0.18,
                        glassY + glassH * 0.55,
                        2,
                        glassH * 0.16,
                    );
                }
            }
        }

        texture.update(false);
        texture.wrapU = Texture.CLAMP_ADDRESSMODE;
        texture.wrapV = Texture.CLAMP_ADDRESSMODE;
        // Box UVs put canvas row 0 at the bottom of the mesh, so flip V to keep
        // the cornice at the roof line and the storefronts at street level.
        texture.vScale = -1;
        texture.vOffset = 1;
        texture.anisotropicFilteringLevel = 8;
        const material = new PBRMaterial(
            `city-facade-mat-${style}-${tall}${groundFloor ? "" : "-upper"}`,
            this.scene,
        );
        material.albedoTexture = texture;
        material.emissiveTexture = texture;
        material.emissiveColor = new Color3(
            groundFloor ? 0.11 : 0.08,
            groundFloor ? 0.1 : 0.075,
            0.09,
        );
        material.roughness = 0.86;
        material.metallic = 0.02;
        return material;
    }
}
