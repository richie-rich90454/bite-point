import {
    CreateBox,
    CreateCylinder,
    CreateRibbon,
    CreateSphere,
    CreateTorus,
    DynamicTexture,
    Mesh,
    PBRMaterial,
    Quaternion,
    StandardMaterial,
    TransformNode,
    Vector3,
    VertexData,
} from "../babylon";
import type { Scene } from "../babylon";
import type { CockpitMaterials } from "./cockpitMaterials";
import { createDialMaterial, createDialTexture, createPanel } from "./meshHelpers";
import type { VehicleBuildDeps } from "./types";

export class CockpitSection {
    protected readonly scene: Scene;
    protected readonly cockpitGroup: TransformNode;
    protected readonly mats: CockpitMaterials;

    constructor(deps: VehicleBuildDeps, mats: CockpitMaterials) {
        this.scene = deps.scene;
        this.cockpitGroup = deps.cockpitGroup;
        this.mats = mats;
    }

    protected addBox(
        name: string,
        width: number,
        height: number,
        depth: number,
        x: number,
        y: number,
        z: number,
        material: PBRMaterial | StandardMaterial,
        parent?: TransformNode,
        rotation?: [number, number, number],
    ): Mesh {
        const mesh = CreateBox(name, { width, height, depth }, this.scene);
        mesh.position.set(x, y, z);
        if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
        mesh.material = material;
        mesh.parent = parent ?? this.cockpitGroup;
        mesh.isPickable = false;
        return mesh;
    }

    protected addCylinder(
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
        parent?: TransformNode,
    ): Mesh {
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
        mesh.parent = parent ?? this.cockpitGroup;
        mesh.isPickable = false;
        return mesh;
    }

    protected addTorus(
        name: string,
        diameter: number,
        thickness: number,
        tessellation: number,
        x: number,
        y: number,
        z: number,
        material: PBRMaterial | StandardMaterial,
        rotation?: [number, number, number],
        parent?: TransformNode,
    ): Mesh {
        const mesh = CreateTorus(name, { diameter, thickness, tessellation }, this.scene);
        mesh.position.set(x, y, z);
        if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
        mesh.material = material;
        mesh.parent = parent ?? this.cockpitGroup;
        mesh.isPickable = false;
        return mesh;
    }

    protected addSphere(
        name: string,
        x: number,
        y: number,
        z: number,
        scale: [number, number, number],
        material: PBRMaterial | StandardMaterial,
        parent?: TransformNode,
        rotation?: [number, number, number],
    ): Mesh {
        const mesh = CreateSphere(name, { diameter: 1, segments: 18 }, this.scene);
        mesh.position.set(x, y, z);
        mesh.scaling.set(scale[0], scale[1], scale[2]);
        if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
        mesh.material = material;
        mesh.parent = parent ?? this.cockpitGroup;
        mesh.isPickable = false;
        return mesh;
    }

    protected addStrut(
        name: string,
        from: Vector3,
        to: Vector3,
        diameter: number,
        material: PBRMaterial | StandardMaterial,
        tessellation = 10,
        parent?: TransformNode,
    ): Mesh {
        const delta = to.subtract(from);
        const length = Math.max(0.001, delta.length());
        const mesh = CreateCylinder(name, { diameter, height: length, tessellation }, this.scene);
        const quaternion = Quaternion.Identity();
        Quaternion.FromUnitVectorsToRef(Vector3.Up(), delta.scale(1 / length), quaternion);
        mesh.rotationQuaternion = quaternion;
        mesh.position.copyFrom(from.add(to).scale(0.5));
        mesh.material = material;
        mesh.parent = parent ?? this.cockpitGroup;
        mesh.isPickable = false;
        return mesh;
    }

    protected createLineStrip(
        name: string,
        points: Vector3[],
        side: Vector3,
        material: StandardMaterial,
        repeats = 18,
        parent?: TransformNode,
    ): Mesh {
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
        mesh.parent = parent ?? this.cockpitGroup;
        mesh.isPickable = false;
        return mesh;
    }

    protected wrapDz(x: number): number {
        const ax = Math.min(1, Math.abs(x) / 0.7);
        const center = Math.exp(-(((x - 0.06) / 0.22) ** 2));
        return 0.05 * ax * ax - 0.032 * center;
    }

    protected wrapDy(x: number): number {
        const ax = Math.min(1, Math.abs(x) / 0.7);
        return -0.022 * ax * ax;
    }

    protected dashSurface(
        name: string,
        profile: Array<[number, number]>,
        material: PBRMaterial | StandardMaterial,
        columns = 22,
    ): Mesh {
        const paths: Vector3[][] = [];
        for (let column = 0; column <= columns; column += 1) {
            const x = -0.7 + (1.4 * column) / columns;
            const dz = this.wrapDz(x);
            const dy = this.wrapDy(x);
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
    }

    protected stripAcross(
        name: string,
        yLow: number,
        yHigh: number,
        zOffset: number,
        material: PBRMaterial | StandardMaterial,
        x0 = -0.68,
        x1 = 0.68,
        rows = 18,
    ): Mesh {
        const low: Vector3[] = [];
        const high: Vector3[] = [];
        for (let index = 0; index <= rows; index += 1) {
            const x = x0 + ((x1 - x0) * index) / rows;
            const z = 0.399 + zOffset + this.wrapDz(x);
            const dy = this.wrapDy(x);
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
    }

    protected addVent(
        name: string,
        x: number,
        y: number,
        z: number,
        width: number,
        height: number,
        parent?: TransformNode,
        rotation?: [number, number, number],
    ): TransformNode {
        const { softTouch, piano, satin } = this.mats;
        const vent = new TransformNode(name, this.scene);
        vent.parent = parent ?? this.cockpitGroup;
        vent.position.set(x, y, z);
        if (rotation) vent.rotation.set(rotation[0], rotation[1], rotation[2]);
        this.addBox(`${name}-frame`, width, height, 0.02, 0, 0, 0.008, softTouch, vent);
        this.addBox(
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
        this.addBox(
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
        this.addBox(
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
        this.addBox(`${name}-tab`, 0.01, height * 0.55, 0.012, 0, 0, -0.008, satin, vent);
        return vent;
    }

    protected createPanel(
        name: string,
        width: number,
        height: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        return createPanel(this.scene, name, width, height, material, parent);
    }

    protected createDialMaterial(name: string, texture: DynamicTexture): StandardMaterial {
        return createDialMaterial(this.scene, name, texture);
    }

    protected createDialTexture(
        name: string,
        maxValue: number,
        label: string,
        redlineFraction: number,
    ): DynamicTexture {
        return createDialTexture(this.scene, name, maxValue, label, redlineFraction);
    }
}
