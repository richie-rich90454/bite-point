import { clamp } from "../core/MathUtils";
import type { VehicleSimulation } from "./VehicleSimulation";

export function moveAutoClutch(sim: VehicleSimulation, target: number, dt: number): number {
    const current = sim.autoClutchPedalValue;
    const rate = target > current ? 7 : 2.6;
    const maxStep = rate * dt;
    sim.autoClutchPedalValue = current + clamp(target - current, -maxStep, maxStep);
    return sim.autoClutchPedalValue;
}

export function autoClutchPedal(sim: VehicleSimulation, dt: number): number {
    const open = (): number => moveAutoClutch(sim, 1, dt);
    if (sim.shifter.grabbed || sim.gearbox.gear === 0 || sim.gearbox.torqueFactor < 0.99) {
        return open();
    }
    if (!sim.engine.running) return open();
    const speed = Math.abs(sim.body.state.vx);
    const throttle = sim.controls.throttle;
    const brake = sim.controls.brake + (sim.controls.handbrake ? 1 : 0);
    const bite = sim.config.clutch.bitePoint;
    const width = sim.config.clutch.engagementWidth;
    if (speed < 0.35 && brake > 0.05) return open();

    const rpm = sim.engine.rpm;
    const idle = sim.config.engine.idleRpm;
    if (rpm < idle * 0.78) return open();
    if (throttle < 0.04 && speed < 4) {
        // Creep engagement: enough bite to move at idle without stalling.
        let target = (bite + width * 0.3) * clamp(1 - speed / 4, 0, 1);
        if (rpm < idle * 0.9) target = Math.min(1, target + 0.08);
        return moveAutoClutch(sim, clamp(target, 0, 1), dt);
    }

    const targetRpm = idle + 350 + throttle * 2200;
    const launchPedal = clamp(bite + width * (0.32 - 0.27 * throttle), bite, 1);
    const closeWindow = 6 + throttle * 4;
    const closing = clamp(1 - speed / closeWindow, 0, 1);
    let target = clamp(launchPedal * closing, 0, 1);
    if (rpm < idle * 0.9) target = Math.min(1, target + 0.12);
    else if (rpm > targetRpm + 450) target = Math.min(1, target + 0.08);
    return moveAutoClutch(sim, clamp(target, 0, 1), dt);
}

export function applyLaunchControl(
    sim: VehicleSimulation,
    dt: number,
    playerThrottle: number,
): void {
    if (!sim.launchControl) {
        sim.launchState = "idle";
        return;
    }
    const speed = Math.abs(sim.body.state.vx);
    const inGear = sim.gearbox.gear > 0 && sim.gearbox.torqueFactor > 0.5;

    if (sim.launchState === "idle") {
        if (
            inGear &&
            sim.engine.running &&
            speed < 1.2 &&
            sim.controls.brake > 0.35 &&
            playerThrottle > 0.35
        ) {
            sim.launchState = "holding";
            sim.launchClutchPedal = 1;
        }
        return;
    }

    if (sim.launchState === "holding") {
        if (!inGear || !sim.engine.running || playerThrottle < 0.15) {
            sim.launchState = "idle";
            sim.launchClutchPedal = 1;
            return;
        }
        // Clutch fully open so the engine revs freely to the launch RPM.
        sim.launchClutchPedal = 1;
        sim.controls.clutchPedal = 1;
        const error = sim.launchRpm - sim.engine.rpm;
        sim.controls.throttle = clamp(0.5 + error / 900, 0, 1);
        // Releasing the brake starts the launch; the clutch stays open until then.
        if (sim.controls.brake <= 0.25) sim.launchState = "releasing";
        return;
    }

    if (sim.launchState === "releasing") {
        sim.launchClutchPedal = Math.max(0, sim.launchClutchPedal - dt / 0.45);
        sim.controls.clutchPedal = sim.launchClutchPedal;
        // Feed the engine through the clutch so the launch does not bog or stall.
        sim.controls.throttle = Math.max(playerThrottle, 0.5);
        if (sim.launchClutchPedal <= 0) {
            sim.launchState = "launched";
            sim.controls.clutchPedal = 0;
        }
        return;
    }

    // Launched: keep the clutch fully engaged until the driver grabs the lever,
    // selects neutral, stops, or the drivetrain stops making torque.
    if (
        sim.gearbox.gear <= 0 ||
        sim.shifter.grabbed ||
        !inGear ||
        (speed < 0.6 && sim.controls.brake > 0.2)
    ) {
        sim.launchState = "idle";
        return;
    }
    sim.controls.clutchPedal = 0;
}
