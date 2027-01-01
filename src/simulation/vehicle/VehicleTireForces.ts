import { clamp } from "../core/MathUtils";
import type { WheelUpdateResult } from "./WheelModel";
import type { VehicleSimulation } from "./VehicleSimulation";

export interface TireForceInput {
    wheelResults: readonly WheelUpdateResult[];
    wheelLoads: readonly [number, number, number, number];
    wheelSurfaceMu: readonly number[];
    wheelSurfaceLateralMu: readonly number[];
    steerAngle: number;
    speedMagnitude: number;
    frontAxleLoad: number;
    rearAxleLoad: number;
    yawRate: number;
    halfTrack: number;
}

export interface TireForceResult {
    longitudinalN: number;
    lateralN: number;
    yawMomentNm: number;
}

function simulationTireForces(sim: VehicleSimulation, input: TireForceInput): TireForceResult {
    const config = sim.config;
    const { wheelResults, wheelLoads, wheelSurfaceMu, wheelSurfaceLateralMu } = input;
    const { steerAngle, speedMagnitude, yawRate, halfTrack } = input;
    const vxSafe = Math.max(speedMagnitude, 1);
    const effectiveSteer = sim.body.state.vx >= 0 ? steerAngle : -steerAngle;
    const a = config.wheelbaseM * (1 - config.frontWeightBias);
    const b = config.wheelbaseM * config.frontWeightBias;
    const lowSpeedGrip = clamp(speedMagnitude / 1.2, 0, 1);
    const wheelLongOffsets = [a, a, -b, -b];
    const wheelLatOffsets = [-halfTrack, halfTrack, -halfTrack, halfTrack];
    let totalLongitudinal = 0;
    let totalLateral = 0;
    let totalYaw = 0;
    for (let index = 0; index < 4; index += 1) {
        const result = wheelResults[index]!;
        const load = wheelLoads[index]!;
        const steer = index < 2 ? effectiveSteer : 0;
        const alpha =
            Math.atan2(sim.body.state.vy + yawRate * wheelLongOffsets[index]!, vxSafe) - steer;
        const lateralRaw =
            -sim.tire.lateralForce(alpha, load, wheelSurfaceLateralMu[index]!) * lowSpeedGrip;
        const combined = sim.tire.combinedForces(
            result.longitudinalForceN,
            lateralRaw,
            load,
            wheelSurfaceMu[index]!,
            wheelSurfaceLateralMu[index]!,
        );
        const cosSteer = Math.cos(steer);
        const sinSteer = Math.sin(steer);
        const bodyLongitudinal = combined.longitudinal * cosSteer - combined.lateral * sinSteer;
        const bodyLateral = combined.longitudinal * sinSteer + combined.lateral * cosSteer;
        totalLongitudinal += bodyLongitudinal;
        totalLateral += bodyLateral;
        totalYaw +=
            wheelLongOffsets[index]! * bodyLateral - wheelLatOffsets[index]! * bodyLongitudinal;
    }
    if (sim.assists.stabilityControl) {
        const slipAngle = Math.atan2(sim.body.state.vy, vxSafe);
        const slide = clamp((Math.abs(slipAngle) - 0.035) * 4, 0, 1);
        const kinematicYaw = (sim.body.state.vx / config.wheelbaseM) * Math.tan(steerAngle);
        const yawTargetError = sim.body.state.yawRate - kinematicYaw;
        const yawHold = clamp(speedMagnitude / 16, 0, 1);
        totalLateral += -sim.body.state.vy * config.massKg * 3.5 * slide;
        totalYaw +=
            -sim.body.state.yawRate * config.massKg * 2 * slide -
            clamp(yawTargetError, -1.2, 1.2) * config.massKg * 0.9 * yawHold;
    }
    return { longitudinalN: totalLongitudinal, lateralN: totalLateral, yawMomentNm: totalYaw };
}

function arcadeTireForces(sim: VehicleSimulation, input: TireForceInput): TireForceResult {
    const config = sim.config;
    const { wheelResults, wheelSurfaceMu } = input;
    const { steerAngle, speedMagnitude, yawRate, frontAxleLoad, rearAxleLoad } = input;
    const frontLongitudinal =
        wheelResults[0]!.longitudinalForceN + wheelResults[1]!.longitudinalForceN;
    const rearLongitudinal =
        wheelResults[2]!.longitudinalForceN + wheelResults[3]!.longitudinalForceN;
    const vxSafe = Math.max(speedMagnitude, 1);
    const effectiveSteer = sim.body.state.vx >= 0 ? steerAngle : -steerAngle;
    const a = config.wheelbaseM * (1 - config.frontWeightBias);
    const b = config.wheelbaseM * config.frontWeightBias;
    const alphaFront = Math.atan2(sim.body.state.vy + yawRate * a, vxSafe) - effectiveSteer;
    const alphaRear = Math.atan2(sim.body.state.vy - yawRate * b, vxSafe);
    const muFront = (wheelSurfaceMu[0]! + wheelSurfaceMu[1]!) / 2;
    const muRear = (wheelSurfaceMu[2]! + wheelSurfaceMu[3]!) / 2;
    const lowSpeedGrip = clamp(speedMagnitude / 1.2, 0, 1);
    const frontLateralRaw =
        -sim.tire.lateralForce(alphaFront, frontAxleLoad, muFront) * lowSpeedGrip;
    const rearLateralRaw = -sim.tire.lateralForce(alphaRear, rearAxleLoad, muRear) * lowSpeedGrip;
    const combinedFront = sim.tire.combinedForces(
        frontLongitudinal,
        frontLateralRaw,
        frontAxleLoad,
        muFront,
    );
    const combinedRear = sim.tire.combinedForces(
        rearLongitudinal,
        rearLateralRaw,
        rearAxleLoad,
        muRear,
    );

    const slipAngle = Math.atan2(sim.body.state.vy, Math.max(speedMagnitude, 1));
    const slide = clamp((Math.abs(slipAngle) - 0.035) * 4, 0, 1);
    const kinematicYaw = (sim.body.state.vx / config.wheelbaseM) * Math.tan(steerAngle);
    const yawTargetError = sim.body.state.yawRate - kinematicYaw;
    const yawHold = clamp(speedMagnitude / 16, 0, 1);
    const stabilityLateralN = sim.stabilityAssist
        ? -sim.body.state.vy * config.massKg * 3.8 * slide
        : 0;
    const stabilityYawNm = sim.stabilityAssist
        ? -sim.body.state.yawRate * config.massKg * 2 * slide -
          clamp(yawTargetError, -1.2, 1.2) * config.massKg * 0.9 * yawHold
        : 0;
    const yawMomentArcade =
        a * combinedFront.lateral * Math.cos(effectiveSteer) -
        b * combinedRear.lateral +
        stabilityYawNm;
    return {
        longitudinalN: combinedFront.longitudinal + combinedRear.longitudinal,
        lateralN: combinedFront.lateral + combinedRear.lateral + stabilityLateralN,
        yawMomentNm: yawMomentArcade,
    };
}

export function resolveTireForces(sim: VehicleSimulation, input: TireForceInput): TireForceResult {
    return sim.handlingMode === "simulation"
        ? simulationTireForces(sim, input)
        : arcadeTireForces(sim, input);
}
