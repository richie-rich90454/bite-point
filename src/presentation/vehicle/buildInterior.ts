import type { Vector3 } from "../babylon";
import type { BodyMaterials } from "./bodyMaterials";
import { createCockpitMaterials } from "./cockpitMaterials";
import { InteriorCenterStack } from "./interiorCenterStack";
import { InteriorDash } from "./interiorDash";
import { InteriorGearPedals } from "./interiorGearPedals";
import { InteriorSeatsSteering } from "./interiorSeatsSteering";
import type { TelemetryScreen } from "./telemetryScreen";
import type { CockpitHandles, VehicleBuildDeps } from "./types";

export function buildCockpitInterior(
    deps: VehicleBuildDeps,
    shared: BodyMaterials,
    telemetry: TelemetryScreen,
    speedoMaxKph: number,
    tachMaxRpm: number,
    leverBase: Vector3,
): CockpitHandles {
    const mats = createCockpitMaterials(
        deps.scene,
        {
            trim: shared.trim,
            interior: shared.interior,
            seatMaterial: shared.seatMaterial,
            carpet: shared.carpet,
            chrome: shared.chrome,
        },
        telemetry,
    );
    const handles: CockpitHandles = {
        tachDialMaterial: null,
        speedDialMaterial: null,
        tachNeedleNode: null,
        speedNeedleNode: null,
        steeringSpinNode: null,
        handbrakePivot: null,
        cockpitLight: null,
        pedalMeshes: [],
    };
    new InteriorDash(
        deps,
        mats,
        handles,
        speedoMaxKph,
        tachMaxRpm,
        deps.config.engine.redlineRpm,
    ).build();
    new InteriorCenterStack(deps, mats).build();
    new InteriorSeatsSteering(deps, mats, handles).build();
    new InteriorGearPedals(deps, mats, handles, leverBase).build();
    return handles;
}
