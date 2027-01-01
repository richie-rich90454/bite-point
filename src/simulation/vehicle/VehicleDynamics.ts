import { clamp, GRAVITY } from "../core/MathUtils";
import type { ClutchResult } from "../clutch/ClutchModel";
import type { VehicleSimulation } from "./VehicleSimulation";
import type { WheelPoint } from "./VehicleTerrain";

export interface AxleLoadSummary {
    frontAxleLoad: number;
    rearAxleLoad: number;
    weight: number;
}

export function computeAxleLoads(sim: VehicleSimulation): AxleLoadSummary {
    const config = sim.config;
    const cosSlope =
        1 /
        Math.sqrt(1 + sim.slopeForward * sim.slopeForward + sim.slopeLateral * sim.slopeLateral);
    const weight = config.massKg * GRAVITY * cosSlope;
    const staticFront = weight * config.frontWeightBias;
    const staticRear = weight * (1 - config.frontWeightBias);
    const longAccel = clamp(sim.body.lastLongitudinalAcceleration, -14, 14);
    const latAccel = clamp(sim.body.lastLateralAcceleration, -14, 14);
    const longTransfer = (config.massKg * longAccel * config.cgHeightM) / config.wheelbaseM;
    const dynamicPressure = 0.5 * config.aero.airDensity * sim.body.state.vx * sim.body.state.vx;
    const downforceN = dynamicPressure * (config.aero.downforceCoefficient ?? 0);
    const frontLiftN = dynamicPressure * (config.aero.frontLiftCoefficient ?? 0);
    const rearLiftN = dynamicPressure * (config.aero.rearLiftCoefficient ?? 0);
    // Downforce loads the axles; a positive lift coefficient unloads them.
    const frontAxleLoad = Math.max(0, staticFront - longTransfer + downforceN * 0.45 - frontLiftN);
    const rearAxleLoad = Math.max(0, staticRear + longTransfer + downforceN * 0.55 - rearLiftN);
    const lateralTransfer = (config.massKg * latAccel * config.cgHeightM) / config.trackM;
    const frontLateralTransfer = lateralTransfer * 0.55;
    const rearLateralTransfer = lateralTransfer * 0.45;
    sim.wheelLoads = [
        Math.max(0, frontAxleLoad / 2 + frontLateralTransfer),
        Math.max(0, frontAxleLoad / 2 - frontLateralTransfer),
        Math.max(0, rearAxleLoad / 2 + rearLateralTransfer),
        Math.max(0, rearAxleLoad / 2 - rearLateralTransfer),
    ];
    sim.wheelCompressions = [
        sim.suspensionFront.compressionForLoad(sim.wheelLoads[0]),
        sim.suspensionFront.compressionForLoad(sim.wheelLoads[1]),
        sim.suspensionRear.compressionForLoad(sim.wheelLoads[2]),
        sim.suspensionRear.compressionForLoad(sim.wheelLoads[3]),
    ];
    if (sim.handlingMode === "simulation") {
        const staticFrontLoad = (config.massKg * GRAVITY * config.frontWeightBias) / 2;
        const staticRearLoad = (config.massKg * GRAVITY * (1 - config.frontWeightBias)) / 2;
        const frontDeflection =
            (sim.wheelCompressions[0] + sim.wheelCompressions[1]) / 2 -
            sim.suspensionFront.compressionForLoad(staticFrontLoad);
        const rearDeflection =
            (sim.wheelCompressions[2] + sim.wheelCompressions[3]) / 2 -
            sim.suspensionRear.compressionForLoad(staticRearLoad);
        const leftDeflection = (sim.wheelCompressions[0] + sim.wheelCompressions[2]) / 2;
        const rightDeflection = (sim.wheelCompressions[1] + sim.wheelCompressions[3]) / 2;
        sim.suspensionPitchRad = clamp(
            Math.atan2(-(frontDeflection - rearDeflection), config.wheelbaseM),
            -0.12,
            0.12,
        );
        sim.suspensionRollRad = clamp(
            Math.atan2(-(leftDeflection - rightDeflection), config.trackM),
            -0.12,
            0.12,
        );
    } else {
        sim.suspensionPitchRad = 0;
        sim.suspensionRollRad = 0;
    }
    return { frontAxleLoad, rearAxleLoad, weight };
}

export function drivenWheelIndices(drivetrain: string): number[] {
    if (drivetrain === "FWD") return [0, 1];
    if (drivetrain === "RWD") return [2, 3];
    return [0, 1, 2, 3];
}

export function computeDriveTorques(
    sim: VehicleSimulation,
    clutchResult: ClutchResult,
    ratio: number,
): readonly number[] {
    let drivenSlip = 0;
    for (const index of drivenWheelIndices(sim.driveline.drivetrain)) {
        drivenSlip = Math.max(drivenSlip, Math.abs(sim.wheels[index]!.slipRatio));
    }
    const tractionScale =
        sim.handlingMode === "simulation"
            ? sim.assists.tractionControl
                ? clamp(1 - (drivenSlip - 0.1) * 4, 0.15, 1)
                : 1
            : sim.stabilityAssist
              ? clamp(1 - (drivenSlip - 0.08) * 4, 0.25, 1)
              : 1;
    const totalDriveTorque =
        sim.driveline.totalWheelDriveTorque(
            clutchResult.mode === "locked" && sim.gearbox.gear !== 0
                ? sim.lastEngineResult.torqueNm
                : clutchResult.torqueNm,
            ratio,
            sim.gearbox.torqueFactor,
        ) * tractionScale;
    const axleTorque = sim.driveline.driveTorqueByAxle(totalDriveTorque);
    const [frontLeftDrive, frontRightDrive] = sim.driveline.frontDifferential.distribute(
        axleTorque.frontNm,
    );
    const [rearLeftDrive, rearRightDrive] = sim.driveline.rearDifferential.distribute(
        axleTorque.rearNm,
    );
    return [frontLeftDrive, frontRightDrive, rearLeftDrive, rearRightDrive];
}

export function sampleWheelSurfaces(
    sim: VehicleSimulation,
    positions: readonly WheelPoint[],
): { mu: number[]; lateralMu: number[] } {
    if (sim.handlingMode === "simulation") {
        const grips = positions.map((position) => sim.road.surfaceAt(position.x, position.y));
        return {
            mu: grips.map((grip) => grip.friction),
            lateralMu: grips.map((grip) => grip.lateralGrip),
        };
    }
    const mu = positions.map((position) => sim.road.surfaceMuAt(position.x, position.y));
    return { mu, lateralMu: mu };
}
