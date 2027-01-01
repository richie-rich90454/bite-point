import { Mesh, PBRMaterial, Scene, TransformNode, VertexData } from "../babylon";
import { mulberry32, hashSeed } from "../../simulation/world/SeededNoise";
import type { WorldGenerator } from "../../simulation/world/WorldGenerator";
import type { RoadSample } from "../../simulation/world/WorldTypes";
import type { WorldMaterials } from "./WorldMaterials";

export interface Vec3 {
    x: number;
    y: number;
    z: number;
}

const WATER_LEVELS = new WeakMap<WorldGenerator, number>();
const CITY_BLOCK_LENGTH_M = 160;
export const CITY_CROSS_HALF_M = 7.2;
export const CITY_AVENUE_OFFSET_M = 30;
export const CITY_AVENUE_HALF_M = 4.2;

export function waterLevelFor(world: WorldGenerator): number {
    const cached = WATER_LEVELS.get(world);
    if (cached !== undefined) return cached;
    let minimum = Number.POSITIVE_INFINITY;
    for (let s = -2000; s <= 20_000; s += 500) {
        minimum = Math.min(minimum, world.sample(s).elevationM);
    }
    const level = minimum - 8;
    WATER_LEVELS.set(world, level);
    return level;
}

export class ThemeKit {
    serial = 0;

    constructor(
        readonly scene: Scene,
        readonly world: WorldGenerator,
        readonly materials: WorldMaterials,
        readonly root: TransformNode,
        readonly index: number,
        readonly startS: number,
        readonly lengthM: number,
        readonly random: () => number,
    ) {}

    distanceToCrossStreet(s: number): number {
        const cross = (Math.floor(s / CITY_BLOCK_LENGTH_M) + 0.5) * CITY_BLOCK_LENGTH_M;
        return Math.abs(s - cross);
    }

    lateralColumns(distances: number[], side: number): number[] {
        const laterals = distances.map((distance) => side * distance);
        return side < 0 ? laterals.slice().sort((a, b) => a - b) : laterals;
    }

    footprint(
        s: number,
        frontage: number,
        side: number,
        inner: number,
        depth: number,
    ): { base: number; bottom: number } {
        let base = Number.NEGATIVE_INFINITY;
        let bottom = Number.POSITIVE_INFINITY;
        for (const along of [-frontage * 0.5, frontage * 0.5]) {
            for (const across of [0, depth]) {
                const height = this.world.sampleAt(s + along, side * (inner + across)).heightM;
                base = Math.max(base, height);
                bottom = Math.min(bottom, height);
            }
        }
        return { base: base + 0.05, bottom };
    }

    isTheme(s: number, ...themes: string[]): boolean {
        return themes.includes(this.world.sample(s).segment.theme);
    }

    slots(spacing: number, margin: number): number[] {
        const first = Math.ceil((this.startS + margin) / spacing) * spacing;
        const out: number[] = [];
        for (let s = first; s <= this.startS + this.lengthM - margin; s += spacing) out.push(s);
        return out;
    }

    slotRandom(s: number, salt: number): () => number {
        return mulberry32(hashSeed(this.world.seed, Math.round(s), salt));
    }

    point(road: RoadSample, lateral: number, height: number): Vec3 {
        return {
            x: road.y + road.normalY * lateral,
            y: height,
            z: road.x + road.normalX * lateral,
        };
    }

    addBox(
        key: string,
        material: PBRMaterial,
        s: number,
        lateral: number,
        width: number,
        height: number,
        length: number,
        bottom: number,
        rotationOffset = 0,
    ): void {
        this.place(
            this.materials.boxSource(key, material),
            s,
            lateral,
            bottom + height * 0.5,
            width,
            height,
            length,
            rotationOffset,
        );
    }

    addCylinder(
        key: string,
        material: PBRMaterial,
        s: number,
        lateral: number,
        diameter: number,
        height: number,
        bottom: number,
        tessellation = 8,
    ): void {
        this.place(
            this.materials.cylinderSource(key, material, tessellation),
            s,
            lateral,
            bottom + height * 0.5,
            diameter,
            height,
            diameter,
            0,
        );
    }

    place(
        source: Mesh,
        s: number,
        lateral: number,
        y: number,
        scaleX: number,
        scaleY: number,
        scaleZ: number,
        rotation: number,
        rotationX = 0,
    ): void {
        const road = this.world.sample(s);
        const mesh = source.createInstance(`${source.name}-${this.index}-${this.serial++}`);
        mesh.position.set(road.y + road.normalY * lateral, y, road.x + road.normalX * lateral);
        mesh.scaling.set(scaleX, scaleY, scaleZ);
        mesh.rotation.y = road.heading + rotation;
        mesh.rotation.x = rotationX;
        mesh.isPickable = false;
        mesh.parent = this.root;
    }

    surface(name: string, rows: Vec3[][], material: PBRMaterial, uvScale: number): void {
        if (rows.length < 2) return;
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        for (const row of rows) {
            for (const vertex of row) {
                positions.push(vertex.x, vertex.y, vertex.z);
                uvs.push(vertex.z * uvScale, vertex.x * uvScale);
            }
        }
        const columns = rows[0]?.length ?? 0;
        for (let row = 0; row < rows.length - 1; row += 1) {
            for (let column = 0; column < columns - 1; column += 1) {
                const a = row * columns + column;
                const b = a + 1;
                const c = a + columns;
                const d = c + 1;
                indices.push(a, b, c, b, d, c);
            }
        }
        const normals: number[] = [];
        VertexData.ComputeNormals(positions, indices, normals);
        const data = new VertexData();
        data.positions = positions;
        data.uvs = uvs;
        data.indices = indices;
        data.normals = normals;
        const mesh = new Mesh(`${name}-${this.index}`, this.scene);
        data.applyToMesh(mesh, false);
        mesh.material = material;
        mesh.receiveShadows = true;
        mesh.isPickable = false;
        mesh.parent = this.root;
    }

    addWater(laterals: number[], level: number): void {
        this.addWaterBand(laterals, level, this.materials.water, 1 / 20, "water");
    }

    addWaterBand(
        laterals: number[],
        level: number,
        material: PBRMaterial,
        uvScale: number,
        name: string,
    ): void {
        const rows: Vec3[][] = [];
        for (let s = this.startS; s <= this.startS + this.lengthM + 0.001; s += 20) {
            const road = this.world.sample(s);
            rows.push(laterals.map((lateral) => this.point(road, lateral, level)));
        }
        this.surface(name, rows, material, uvScale);
    }
}
