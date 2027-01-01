import {
    CreateBox,
    Mesh,
    PBRMaterial,
    Scene,
    ShadowGenerator,
    StandardMaterial,
    TransformNode,
} from "../babylon";
import type { VehicleConfig } from "../../simulation/config/VehicleConfig";
import {
    createCabinLoft,
    createLoft,
    createQuad,
    type CabinLoftSection,
    type LoftSection,
} from "./meshHelpers";
import type { VehicleBuildDeps } from "./types";

export interface BodyGeometry {
    halfWidth: number;
    frontAxle: number;
    rearAxle: number;
    bodyCenterZ: number;
    wheelRadius: number;
    wheelWidth: number;
}

export function computeBodyGeometry(config: VehicleConfig): BodyGeometry {
    const halfWidth = config.trackM / 2;
    const frontAxle = config.wheelbaseM * (1 - config.frontWeightBias);
    const rearAxle = -config.wheelbaseM * config.frontWeightBias;
    const bodyCenterZ = (frontAxle + rearAxle) / 2;
    const wheelRadius = config.wheelRadiusM;
    const wheelWidth = 0.24;
    return { halfWidth, frontAxle, rearAxle, bodyCenterZ, wheelRadius, wheelWidth };
}

export class BodySection {
    protected readonly scene: Scene;
    protected readonly config: VehicleConfig;
    protected readonly carRoot: TransformNode;
    protected readonly exteriorCabin: TransformNode;
    protected readonly cockpitGroup: TransformNode;
    protected readonly shadows: ShadowGenerator;
    protected readonly geometry: BodyGeometry;

    constructor(deps: VehicleBuildDeps) {
        this.scene = deps.scene;
        this.config = deps.config;
        this.carRoot = deps.carRoot;
        this.exteriorCabin = deps.exteriorCabin;
        this.cockpitGroup = deps.cockpitGroup;
        this.shadows = deps.shadows;
        this.geometry = computeBodyGeometry(deps.config);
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
        castShadows = true,
    ): Mesh {
        const mesh = CreateBox(name, { width, height, depth }, this.scene);
        mesh.position.set(x, y, z);
        mesh.material = material;
        mesh.parent = parent ?? this.carRoot;
        mesh.isPickable = false;
        if (castShadows) this.shadows.addShadowCaster(mesh, true);
        return mesh;
    }

    protected createLoft(
        name: string,
        sections: LoftSection[],
        material: PBRMaterial,
        parent: TransformNode,
    ): Mesh {
        return createLoft(this.scene, this.shadows, name, sections, material, parent);
    }

    protected createCabinLoft(
        name: string,
        sections: CabinLoftSection[],
        material: PBRMaterial,
        parent: TransformNode,
    ): Mesh {
        return createCabinLoft(this.scene, this.shadows, name, sections, material, parent);
    }

    protected createQuad(
        name: string,
        points: Array<[number, number, number]>,
        material: PBRMaterial,
        parent: TransformNode,
        castShadows = false,
    ): Mesh {
        return createQuad(this.scene, this.shadows, name, points, material, parent, castShadows);
    }
}
