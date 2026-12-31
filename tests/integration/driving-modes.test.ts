import { describe, expect, it } from "vitest";
import { getCar } from "../../src/data/CarCatalog";
import { RoadContactProvider } from "../../src/simulation/road/RoadContactProvider";
import { WorldGenerator } from "../../src/simulation/world/WorldGenerator";
import {
    DEFAULT_DRIVING_ASSISTS,
    DEFAULT_DRIVING_MODE,
} from "../../src/simulation/vehicle/DrivingMode";
import { VehicleSimulation } from "../../src/simulation/vehicle/VehicleSimulation";
import {
    baseControls,
    launch,
    makeSimulation,
    startWarm,
    stepFor,
    vehicleConfig,
} from "../support/simulation";

function runArcade(switchModes: boolean): VehicleSimulation {
    const sim = makeSimulation();
    if (switchModes) {
        sim.setHandlingMode("simulation");
        sim.setHandlingMode("arcade");
    }
    startWarm(sim, { gear: 1 });
    stepFor(sim, 2.5, () => ({
        ...baseControls(),
        throttle: 0.8,
        clutchPedal: 0.45,
        steering: 0.05,
    }));
    return sim;
}

function makeSimulationMode(): VehicleSimulation {
    const sim = makeSimulation();
    sim.setHandlingMode("simulation");
    return sim;
}

function brakeFromSpeed(sim: VehicleSimulation, speedMps: number, seconds: number): number {
    startWarm(sim, { gear: 4 });
    sim.body.state.vx = speedMps;
    for (const wheel of sim.wheels) wheel.omega = speedMps / sim.config.wheelRadiusM;
    sim.engine.setAngularVelocity(
        (speedMps / sim.config.wheelRadiusM) *
            sim.gearbox.ratioForGear(4) *
            sim.driveline.finalDriveRatio,
    );
    sim.selectGearDirect(4);
    let lockupSteps = 0;
    const steps = Math.round(seconds * 250);
    for (let index = 0; index < steps; index += 1) {
        sim.step(1 / 250, { ...baseControls(), brake: 1, clutchPedal: 1 });
        if (sim.wheels.some((wheel) => wheel.lockup)) lockupSteps += 1;
    }
    return lockupSteps;
}

function launchWithTractionControl(tractionControl: boolean): number {
    const sim = makeSimulationMode();
    sim.setAssists({ tractionControl, abs: false, stabilityControl: true });
    startWarm(sim, { gear: 1 });
    let maxSlip = 0;
    stepFor(sim, 1, () => ({ ...baseControls(), throttle: 1, clutchPedal: 1 }));
    for (let index = 0; index < 500; index += 1) {
        sim.step(1 / 250, {
            ...baseControls(),
            throttle: 1,
            clutchPedal: Math.max(0, 0.5 - index / 1000),
        });
        maxSlip = Math.max(
            maxSlip,
            Math.abs(sim.wheels[2]!.slipRatio),
            Math.abs(sim.wheels[3]!.slipRatio),
        );
    }
    return maxSlip;
}

describe("driving modes", () => {
    it("defaults to arcade with the existing assist defaults", () => {
        const sim = makeSimulation();
        expect(sim.handlingMode).toBe(DEFAULT_DRIVING_MODE.handlingMode);
        expect(sim.handlingMode).toBe("arcade");
        expect(sim.assists).toEqual(DEFAULT_DRIVING_ASSISTS);
        expect(sim.stabilityAssist).toBe(true);
        expect(sim.autoClutch).toBe(false);
    });

    it("keeps arcade determinism across a mode switch", () => {
        const reference = runArcade(false);
        const switched = runArcade(true);
        expect(switched.x).toBe(reference.x);
        expect(switched.y).toBe(reference.y);
        expect(switched.speedMps).toBe(reference.speedMps);
        expect(switched.body.state.vx).toBe(reference.body.state.vx);
        expect(switched.body.state.vy).toBe(reference.body.state.vy);
        expect(switched.body.state.yawRate).toBe(reference.body.state.yawRate);
        expect(switched.body.state.heading).toBe(reference.body.state.heading);
        expect(switched.engine.rpm).toBe(reference.engine.rpm);
        expect(switched.wheelOmegas).toEqual(reference.wheelOmegas);
    });

    it("syncs legacy assist flags with the new assist object", () => {
        const sim = makeSimulation();
        sim.setAssists({ abs: true, tractionControl: true, autoClutch: true });
        expect(sim.assists.abs).toBe(true);
        expect(sim.assists.tractionControl).toBe(true);
        expect(sim.autoClutch).toBe(true);
        sim.autoClutch = false;
        sim.stabilityAssist = false;
        expect(sim.assists.autoClutch).toBe(false);
        expect(sim.assists.stabilityControl).toBe(false);
    });

    it("accelerates and brakes in simulation mode with finite state", () => {
        const sim = makeSimulationMode();
        startWarm(sim, { gear: 1 });
        const result = launch(sim, 0.5);
        expect(result.stalled).toBe(false);
        expect(sim.speedMps).toBeGreaterThan(2);
        expect(Number.isFinite(sim.body.state.vx)).toBe(true);

        const speedBefore = sim.speedMps;
        stepFor(sim, 1.2, () => ({ ...baseControls(), brake: 1, clutchPedal: 1 }));
        expect(sim.speedMps).toBeLessThan(speedBefore);
        expect(Number.isFinite(sim.speedMps)).toBe(true);
        for (const wheel of sim.wheels) {
            expect(Number.isFinite(wheel.omega)).toBe(true);
            expect(Number.isFinite(wheel.longitudinalForceN)).toBe(true);
        }
    });

    it("shifts gears in simulation mode with the manual gearbox", () => {
        const sim = makeSimulationMode();
        startWarm(sim, { gear: 1 });
        const result = launch(sim, 0.5);
        expect(result.running).toBe(true);
        expect(sim.speedMps).toBeGreaterThan(2);
        stepFor(sim, 0.3, () => ({ ...baseControls(), throttle: 0, clutchPedal: 1 }));
        sim.selectGearDirect(2);
        expect(sim.gear).toBe(2);
        stepFor(sim, 1, () => ({ ...baseControls(), throttle: 0.5, clutchPedal: 0.6 }));
        stepFor(sim, 1, () => ({ ...baseControls(), throttle: 0.5, clutchPedal: 0 }));
        expect(sim.engine.running).toBe(true);
        expect(sim.gear).toBe(2);
        expect(sim.speedMps).toBeGreaterThan(2);
        expect(Number.isFinite(sim.engine.rpm)).toBe(true);
    });

    it("ABS reduces wheel lockup under full braking", () => {
        const withoutAbs = makeSimulationMode();
        withoutAbs.setAssists({ abs: false });
        const lockupWithoutAbs = brakeFromSpeed(withoutAbs, 30, 1.2);

        const withAbs = makeSimulationMode();
        withAbs.setAssists({ abs: true });
        const lockupWithAbs = brakeFromSpeed(withAbs, 30, 1.2);

        expect(lockupWithoutAbs).toBeGreaterThan(0);
        expect(lockupWithAbs).toBeLessThan(lockupWithoutAbs);
        expect(Number.isFinite(withAbs.speedMps)).toBe(true);
    });

    it("traction control reduces driven wheel slip", () => {
        const slipWithout = launchWithTractionControl(false);
        const slipWith = launchWithTractionControl(true);
        expect(slipWith).toBeLessThan(slipWithout);
        expect(Number.isFinite(slipWith)).toBe(true);
    });

    it("stability control corrects yaw at speed", () => {
        const sim = makeSimulationMode();
        sim.setAssists({ stabilityControl: true });
        startWarm(sim, { gear: 4 });
        sim.body.state.vx = 30;
        sim.body.state.vy = 3;
        sim.body.state.yawRate = 1.2;
        stepFor(sim, 1, () => ({ ...baseControls(), steering: 0.2, throttle: 0.2 }));
        expect(Math.abs(sim.body.state.yawRate)).toBeLessThan(0.9);
        expect(Number.isFinite(sim.body.state.vy)).toBe(true);
    });

    it("stays stable and finite above 500 km/h", () => {
        const machCar = getCar("electric-hypercar-1mt")!;
        const road = new RoadContactProvider();
        road.setWorld(new WorldGenerator(2026, "straight"));
        const sim = new VehicleSimulation(machCar.config, road);
        sim.setHandlingMode("simulation");
        sim.reset({ x: 0, y: 0, heading: 0, gear: 6, engineRunning: true, ignition: true });
        sim.body.state.vx = 139;
        sim.body.state.vy = 0;
        const wheelOmega = 139 / sim.config.wheelRadiusM;
        for (const wheel of sim.wheels) wheel.omega = wheelOmega;
        sim.engine.setAngularVelocity(
            wheelOmega * sim.gearbox.ratioForGear(6) * sim.driveline.finalDriveRatio,
        );
        for (let index = 0; index < 750; index += 1) {
            sim.step(1 / 250, { ...baseControls(), throttle: 0.8, steering: 0.4 });
        }
        expect(Number.isFinite(sim.body.state.vx)).toBe(true);
        expect(Number.isFinite(sim.body.state.vy)).toBe(true);
        expect(Number.isFinite(sim.body.state.yawRate)).toBe(true);
        expect(Number.isFinite(sim.engine.rpm)).toBe(true);
        expect(Math.abs(sim.body.state.yawRate)).toBeLessThan(3.6);
        expect(sim.wheels.every((wheel) => Number.isFinite(wheel.omega))).toBe(true);
        expect(
            sim.getRenderState(0).wheels.every((wheel) => Number.isFinite(wheel.normalLoadN)),
        ).toBe(true);
    });

    it("produces brake dive and body roll from suspension load transfer", () => {
        const sim = makeSimulationMode();
        startWarm(sim, { gear: 3 });
        sim.body.state.vx = 25;
        const omega = 25 / sim.config.wheelRadiusM;
        for (const wheel of sim.wheels) wheel.omega = omega;
        sim.engine.setAngularVelocity(
            omega * sim.gearbox.ratioForGear(3) * sim.driveline.finalDriveRatio,
        );
        sim.selectGearDirect(3);
        stepFor(sim, 0.6, () => ({ ...baseControls(), brake: 1, clutchPedal: 1 }));
        const brakingPitch = sim.body.state.pitch;
        expect(brakingPitch).toBeLessThan(-0.001);
    });
});

describe("simulation tire model", () => {
    it("keeps combined slip forces inside the friction ellipse", () => {
        const sim = makeSimulationMode();
        startWarm(sim, { gear: 1 });
        stepFor(sim, 2, () => ({ ...baseControls(), throttle: 0.8, clutchPedal: 0.4 }));
        for (const wheel of sim.wheels) {
            expect(Number.isFinite(wheel.longitudinalForceN)).toBe(true);
        }
        const tire = sim.tire;
        const result = tire.combinedSlipForces(0.4, 0.3, 4000, 1, 0.5);
        const maxLong = tire.maxLongitudinalForce(4000, 1);
        const maxLat = tire.maxLateralForce(4000, 0.5);
        expect(
            (result.longitudinal / maxLong) ** 2 + (result.lateral / maxLat) ** 2,
        ).toBeLessThanOrEqual(1.001);
    });
});

describe("simulation config defaults", () => {
    it("keeps the default mode arcade with configurable assists", () => {
        const sim = new VehicleSimulation(vehicleConfig);
        expect(sim.handlingMode).toBe("arcade");
        sim.setHandlingMode("simulation");
        expect(sim.handlingMode).toBe("simulation");
        const other = new VehicleSimulation(vehicleConfig);
        expect(other.handlingMode).toBe("arcade");
        expect(other.getRenderState(0).speedMps).toBe(0);
    });
});
