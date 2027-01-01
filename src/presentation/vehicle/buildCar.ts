import type { PBRMaterial, SpotLight, StandardMaterial, Vector3 } from "../babylon";
import { BodyDetails } from "./bodyDetails";
import { createBodyMaterials } from "./bodyMaterials";
import { BodyShell } from "./bodyShell";
import { BodyWheels } from "./bodyWheels";
import { buildCockpitInterior } from "./buildInterior";
import type { TelemetryScreen } from "./telemetryScreen";
import type { CockpitHandles, VehicleBuildDeps, WheelVisual } from "./types";

export interface CarBuildInputs {
    paintMaterial: PBRMaterial;
    glassMaterial: PBRMaterial;
    headlightMaterial: StandardMaterial;
    brakeLightMaterial: StandardMaterial;
    reverseLightMaterial: StandardMaterial;
    wheels: WheelVisual[];
    headlightSpots: SpotLight[];
    leverBase: Vector3;
    speedoMaxKph: number;
    tachMaxRpm: number;
    telemetry: TelemetryScreen;
}

export function buildCar(deps: VehicleBuildDeps, inputs: CarBuildInputs): CockpitHandles {
    const materials = createBodyMaterials(deps.scene);
    new BodyShell(deps, materials, inputs.paintMaterial, inputs.glassMaterial).build();
    new BodyDetails(
        deps,
        materials,
        inputs.paintMaterial,
        inputs.glassMaterial,
        {
            headlight: inputs.headlightMaterial,
            brakeLight: inputs.brakeLightMaterial,
            reverseLight: inputs.reverseLightMaterial,
        },
        inputs.headlightSpots,
    ).build();
    new BodyWheels(deps, materials, inputs.wheels).build();
    return buildCockpitInterior(
        deps,
        materials,
        inputs.telemetry,
        inputs.speedoMaxKph,
        inputs.tachMaxRpm,
        inputs.leverBase,
    );
}
