import { clamp, clamp01, moveTowards } from "../core/MathUtils";
import { autoClutchPedal, applyLaunchControl } from "./VehicleClutchControl";
import { computeAxleLoads, computeDriveTorques, sampleWheelSurfaces } from "./VehicleDynamics";
import { buildTelemetrySample } from "./VehicleRenderState";
import {
    applyBodyPose,
    resolveBarrier,
    resolveCityCollision,
    sampleSlopes,
    wheelPositions,
} from "./VehicleTerrain";
import { resolveTireForces } from "./VehicleTireForces";
import type { VehicleControls, VehicleSimulation } from "./VehicleSimulation";

export function stepVehicle(sim: VehicleSimulation, dt: number, controls: VehicleControls): void {
    if (!(dt > 0)) return;
    sim.controls = {
        throttle: clamp01(controls.throttle),
        brake: clamp01(controls.brake),
        clutchPedal: clamp01(controls.clutchPedal),
        steering: clamp(controls.steering, -1, 1),
        handbrake: controls.handbrake,
        ignition: controls.ignition,
        starter: controls.starter,
    };
    sim.body.capturePrevious();
    sim.timeS += dt;

    sim.shifter.update(dt);
    sim.gearbox.update(dt);
    const playerThrottle = sim.controls.throttle;
    if (sim.autoClutch) sim.controls.clutchPedal = autoClutchPedal(sim, dt);
    applyLaunchControl(sim, dt, playerThrottle);
    sim.steering.update(dt, sim.controls.steering, sim.body.state.vx);
    sim.surfaceMu =
        sim.handlingMode === "simulation"
            ? sim.road.surfaceAt(sim.body.state.x, sim.body.state.y).friction
            : sim.road.surfaceMuAt(sim.body.state.x, sim.body.state.y);

    const wheelPos = wheelPositions(sim.config, sim.body);
    const heights = wheelPos.map((position) => sim.road.heightAt(position.x, position.y));
    const { slopeForward, slopeLateral } = sampleSlopes(heights, sim.config);
    sim.slopeForward = slopeForward;
    sim.slopeLateral = slopeLateral;

    const outputOmega = sim.outputShaftOmega();
    const ratio = sim.gearbox.ratio;
    let inputOmega: number;
    if (sim.gearbox.gear !== 0) {
        inputOmega = outputOmega * ratio;
    } else {
        const engagement = sim.clutch.engagementForPedal(sim.controls.clutchPedal);
        if (engagement > 0.5) {
            sim.neutralInputOmega +=
                (sim.engine.angularVelocity - sim.neutralInputOmega) * Math.min(1, 24 * dt);
        } else {
            sim.neutralInputOmega *= Math.exp(-2.2 * dt);
        }
        inputOmega = sim.neutralInputOmega;
    }

    const reflectedInertia =
        sim.gearbox.gear !== 0
            ? sim.driveline.reflectedInertiaKgM2(
                  ratio,
                  sim.config.massKg,
                  sim.config.wheelRadiusM,
                  sim.config.wheelInertiaKgM2,
                  sim.driveline.drivenWheelCount,
              )
            : 0.05;
    const clutchResult = sim.clutch.computeTorque(
        sim.controls.clutchPedal,
        sim.engine.angularVelocity,
        inputOmega,
        dt,
        sim.config.engine.inertiaKgM2,
        reflectedInertia,
    );
    sim.lastClutchResult = clutchResult;
    const engineResult = sim.engine.update(
        {
            throttle: sim.controls.throttle,
            ignition: sim.controls.ignition,
            starter: sim.controls.starter,
        },
        clutchResult.torqueNm,
        dt,
    );
    const wasRunning = sim.lastEngineResult.running;
    sim.lastEngineResult = engineResult;
    if (engineResult.running && !wasRunning) {
        sim.pushEvent("engine-start", "Engine started.", 0);
    }
    if (engineResult.stalledThisStep) {
        sim.pushEvent("stall", "Engine stalled. Press the clutch, then hold K to restart.", 0);
    }
    if (!engineResult.running && wasRunning && !engineResult.stalledThisStep) {
        sim.pushEvent("engine-stop", "Engine stopped.", 0.5);
    }

    const speedMagnitude = Math.abs(sim.body.state.vx);
    const loads = computeAxleLoads(sim);
    const driveTorques = computeDriveTorques(sim, clutchResult, ratio);
    const yawRate = sim.body.state.yawRate;
    const halfTrack = sim.config.trackM / 2;
    const frontBrake = sim.brakes.torqueForWheel(
        sim.controls.brake,
        sim.controls.handbrake,
        "front",
    );
    const rearBrake = sim.brakes.torqueForWheel(sim.controls.brake, sim.controls.handbrake, "rear");
    const surfaces = sampleWheelSurfaces(sim, wheelPos);
    const wheelSpeeds = [
        sim.body.state.vx - yawRate * -halfTrack,
        sim.body.state.vx - yawRate * halfTrack,
        sim.body.state.vx - yawRate * -halfTrack,
        sim.body.state.vx - yawRate * halfTrack,
    ];

    const absActive = sim.handlingMode === "simulation" && sim.assists.abs;
    const wheelResults = sim.wheels.map((wheel, index) =>
        wheel.update({
            dt,
            driveTorqueNm: driveTorques[index]!,
            brakeTorqueNm: index < 2 ? frontBrake : rearBrake,
            normalLoadN: sim.wheelLoads[index]!,
            forwardSpeedMps: wheelSpeeds[index]!,
            surfaceMu: surfaces.mu[index]!,
            wheelRadiusM: sim.config.wheelRadiusM,
            wheelInertiaKgM2: sim.config.wheelInertiaKgM2,
            abs: absActive,
        }),
    );

    const steerAngle = sim.steering.angleRad;
    const forces = resolveTireForces(sim, {
        wheelResults,
        wheelLoads: sim.wheelLoads,
        wheelSurfaceMu: surfaces.mu,
        wheelSurfaceLateralMu: surfaces.lateralMu,
        steerAngle,
        speedMagnitude,
        frontAxleLoad: loads.frontAxleLoad,
        rearAxleLoad: loads.rearAxleLoad,
        yawRate,
        halfTrack,
    });
    const dragN =
        0.5 *
        sim.config.aero.airDensity *
        sim.config.aero.dragAreaCdA *
        sim.body.state.vx *
        speedMagnitude;
    const rollingResistanceN =
        speedMagnitude > 0.05
            ? Math.sign(sim.body.state.vx) *
              sim.config.tires.rollingResistance *
              loads.weight *
              sim.road.rollingResistanceScaleAt(sim.body.state.x, sim.body.state.y)
            : 0;

    sim.body.step(dt, {
        longitudinalN: forces.longitudinalN,
        lateralN: forces.lateralN,
        yawMomentNm: forces.yawMomentNm,
        dragN,
        rollingResistanceN,
        slopeForward,
        slopeLateral,
        steerAngleRad: steerAngle,
    });
    if (sim.stabilityAssist) {
        const stabilitySpeed = Math.abs(sim.body.state.vx);
        const maxYawRate = clamp(15 / Math.max(5, stabilitySpeed), 0.03, 3.2);
        if (Math.abs(sim.body.state.yawRate) > maxYawRate) {
            sim.body.state.yawRate = moveTowards(
                sim.body.state.yawRate,
                Math.sign(sim.body.state.yawRate) * maxYawRate,
                24 * dt,
            );
        }
        const maxLateralSpeed = clamp(0.4 + stabilitySpeed * 0.12, 1, 8);
        if (Math.abs(sim.body.state.vy) > maxLateralSpeed) {
            sim.body.state.vy = moveTowards(
                sim.body.state.vy,
                Math.sign(sim.body.state.vy) * maxLateralSpeed,
                16 * dt,
            );
        }
    }
    // No default top-speed clamp: maximum road speed emerges from engine power,
    // aerodynamic drag, gearing, rolling resistance and the rev limiter. The
    // optional limiter exists only for players who explicitly enable it.
    if (sim.speedLimitKph !== null) {
        const limitMps = sim.speedLimitKph / 3.6;
        if (sim.body.state.vx > limitMps) sim.body.state.vx = limitMps;
    }
    // reverseMaxSpeedMps is the engagement lockout threshold, not a driving
    // speed limiter. Reverse road speed follows its ratio and the engine limit.

    resolveBarrier(sim);
    if (sim.road.cityMode) resolveCityCollision(sim);

    const pose = wheelPositions(sim.config, sim.body);
    const finalHeights = pose.map((position) => sim.road.heightAt(position.x, position.y));
    applyBodyPose(sim.body, sim.config, finalHeights);
    if (sim.handlingMode === "simulation") {
        sim.body.state.pitch = clamp(sim.body.state.pitch + sim.suspensionPitchRad, -0.36, 0.36);
        sim.body.state.roll = clamp(sim.body.state.roll + sim.suspensionRollRad, -0.36, 0.36);
    }

    const newInputOmega =
        sim.gearbox.gear !== 0 ? sim.outputShaftOmega() * ratio : sim.neutralInputOmega;
    if (
        clutchResult.mode === "locked" &&
        sim.gearbox.gear !== 0 &&
        sim.gearbox.torqueFactor > 0.5
    ) {
        sim.engine.setAngularVelocity(Math.max(0, newInputOmega));
    }

    if (sim.engine.rpm > sim.config.engine.redlineRpm - 80) {
        sim.pushEvent("redline", "Rev limiter active.", 2);
    }
    if (clutchResult.temperatureC > 320) {
        sim.pushEvent("clutch-overheat", "Clutch is overheating. Let it cool and slip less.", 4);
    }
    if (sim.wheels.some((wheel) => wheel.lockup)) {
        sim.pushEvent("wheel-lock", "A wheel is locked. Ease the brake to keep steering.", 3);
    }

    sim.recorder.update(dt, () => buildTelemetrySample(sim));
}
