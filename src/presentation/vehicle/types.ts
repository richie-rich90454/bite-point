import type { Scene, ShadowGenerator } from "../babylon";
import type { Mesh, PointLight, StandardMaterial, TransformNode } from "../babylon";
import type { VehicleConfig } from "../../simulation/config/VehicleConfig";

export interface WheelVisual {
    root: TransformNode;
    spin: TransformNode;
    angle: number;
}

export interface DetailedWheel {
    spin: TransformNode;
    steer: TransformNode | null;
    angle: number;
}

export interface PedalVisual {
    mesh: Mesh;
    baseY: number;
    baseRotation: number;
}

export interface CockpitHandles {
    tachDialMaterial: StandardMaterial | null;
    speedDialMaterial: StandardMaterial | null;
    tachNeedleNode: TransformNode | null;
    speedNeedleNode: TransformNode | null;
    steeringSpinNode: TransformNode | null;
    handbrakePivot: TransformNode | null;
    cockpitLight: PointLight | null;
    pedalMeshes: PedalVisual[];
}

export interface VehicleBuildDeps {
    scene: Scene;
    config: VehicleConfig;
    carRoot: TransformNode;
    exteriorCabin: TransformNode;
    cockpitGroup: TransformNode;
    shadows: ShadowGenerator;
}
