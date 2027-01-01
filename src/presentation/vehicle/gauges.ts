import { DynamicTexture } from "../babylon";
import type { Scene, StandardMaterial } from "../babylon";
import type { VehicleConfig } from "../../simulation/config/VehicleConfig";
import { createDialTexture } from "./meshHelpers";

export function redlineSpeedKph(config: VehicleConfig): number {
    const topGear = config.gearRatios[config.gearRatios.length - 1] ?? 1;
    const wheelCircumference = 2 * Math.PI * config.wheelRadiusM;
    return (
        (config.engine.redlineRpm / 60) *
        (wheelCircumference / (topGear * config.finalDriveRatio)) *
        3.6
    );
}

export function computeSpeedoMaxKph(
    config: VehicleConfig,
    margin: number,
    minimum: number,
): number {
    return Math.max(
        minimum,
        Math.min(1500, Math.ceil((redlineSpeedKph(config) * margin) / 20) * 20),
    );
}

export function computeTachMaxRpm(config: VehicleConfig): number {
    return Math.ceil((config.engine.redlineRpm * 1.15) / 1000) * 1000;
}

export interface GaugeDialMaterials {
    speed: StandardMaterial | null;
    tach: StandardMaterial | null;
}

export function updateGaugeDials(
    scene: Scene,
    dials: GaugeDialMaterials,
    config: VehicleConfig,
    speedoMaxKph: number,
    tachMaxRpm: number,
): void {
    if (dials.speed) {
        const previous = dials.speed.diffuseTexture;
        const texture = createDialTexture(scene, "gauge-speed-texture", speedoMaxKph, "km/h", 0.82);
        dials.speed.diffuseTexture = texture;
        dials.speed.emissiveTexture = texture;
        if (previous instanceof DynamicTexture && previous !== texture) previous.dispose();
    }
    if (dials.tach) {
        const previous = dials.tach.diffuseTexture;
        const texture = createDialTexture(
            scene,
            "gauge-tach-texture",
            tachMaxRpm / 1000,
            "rpm x1000",
            Math.min(0.95, config.engine.redlineRpm / tachMaxRpm),
        );
        dials.tach.diffuseTexture = texture;
        dials.tach.emissiveTexture = texture;
        if (previous instanceof DynamicTexture && previous !== texture) previous.dispose();
    }
}
