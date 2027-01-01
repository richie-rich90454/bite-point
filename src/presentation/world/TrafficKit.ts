import { CreateBox, CreateCylinder } from "../babylon";
import type { Mesh, Scene, StandardMaterial, TransformNode } from "../babylon";
import type { TrafficVehicleKind } from "../../traffic/CityTrafficSystem";
import type { PedestrianKind } from "../../traffic/PedestrianSystem";
import type { TrafficMaterials } from "./TrafficMaterials";

export const VEHICLE_CULL_M = 260;
export const PED_CULL_M = 200;
export const ROAD_Y = 0.04;
export const SIDEWALK_Y = 0.07;
export const PED_BASE_HEIGHT_M = 1.56;
export const PED_HEIGHT: Record<PedestrianKind, number> = { adult: 1.75, senior: 1.6, child: 1.15 };
export const PED_BOB_SPEED = 2.6;

export interface VehicleRig {
    kind: TrafficVehicleKind;
    color: string;
    root: TransformNode;
    painted: Mesh[];
    brake: Mesh;
    braking: boolean;
}

export interface PedRig {
    root: TransformNode;
    body: Mesh;
    legLeft: TransformNode;
    legRight: TransformNode;
    shirtMeshes: Mesh[];
    skinMeshes: Mesh[];
    trouserMeshes: Mesh[];
    hairMeshes: Mesh[];
    phase: number;
    kind: PedestrianKind;
}

export class TrafficKit {
    constructor(
        readonly scene: Scene,
        readonly root: TransformNode,
        readonly materials: TrafficMaterials,
    ) {}

    box(
        name: string,
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateBox(name, { width: w, height: h, depth: d }, this.scene);
        mesh.position.set(x, y, z);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    wheel(
        name: string,
        radius: number,
        x: number,
        y: number,
        z: number,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            { diameter: radius * 2, height: 0.22, tessellation: 10 },
            this.scene,
        );
        mesh.position.set(x, y, z);
        mesh.rotation.z = Math.PI / 2;
        mesh.material = this.materials.rubber;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    rim(
        name: string,
        radius: number,
        x: number,
        y: number,
        z: number,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            { diameter: radius * 2, height: 0.045, tessellation: 8 },
            this.scene,
        );
        mesh.position.set(x + (x >= 0 ? 1 : -1) * 0.112, y, z);
        mesh.rotation.z = Math.PI / 2;
        mesh.material = this.materials.rimMaterial;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    frustum(
        name: string,
        bottomWidth: number,
        bottomLength: number,
        topRatio: number,
        height: number,
        x: number,
        y: number,
        z: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            { diameterBottom: 1, diameterTop: topRatio, height: 1, tessellation: 4 },
            this.scene,
        );
        mesh.scaling.set(bottomWidth * Math.SQRT2, height, bottomLength * Math.SQRT2);
        mesh.rotation.y = Math.PI / 4;
        mesh.position.set(x, y, z);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    cylinder(
        name: string,
        topDiameter: number,
        bottomDiameter: number,
        height: number,
        tessellation: number,
        x: number,
        y: number,
        z: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            {
                diameterTop: topDiameter,
                diameterBottom: bottomDiameter,
                height,
                tessellation,
            },
            this.scene,
        );
        mesh.position.set(x, y, z);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }
}
