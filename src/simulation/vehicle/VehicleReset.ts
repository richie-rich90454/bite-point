import { applyBodyPose, wheelPositions } from "./VehicleTerrain";
import type { ResetOptions, VehicleControls, VehicleSimulation } from "./VehicleSimulation";

export function resetVehicle(
    sim: VehicleSimulation,
    options: ResetOptions,
    defaults: VehicleControls,
): void {
    const x = options.x ?? 0;
    const y = options.y ?? 0;
    const heading = options.heading ?? 0;
    sim.timeS = 0;
    sim.body.reset(x, y, heading);
    sim.road.syncHint(x, y);
    for (const wheel of sim.wheels) wheel.reset();
    sim.steering.reset();
    sim.gearbox.reset(options.gear ?? 0);
    sim.shifter.reset(options.gear ?? 0);
    sim.clutch.reset();
    sim.engine.reset();
    if (options.engineRunning) {
        sim.engine.setAngularVelocity((sim.config.engine.idleRpm * Math.PI) / 30);
        sim.engine.setRunning(true);
    }
    sim.neutralInputOmega =
        options.gear === 0 || options.gear === undefined ? sim.engine.angularVelocity : 0;
    sim.controls = {
        ...defaults,
        clutchPedal: options.clutchPedal ?? 1,
        ignition: options.ignition ?? Boolean(options.engineRunning),
    };
    sim.lastEngineResult = sim.makeEnginePlaceholder();
    sim.lastClutchResult = sim.makeClutchPlaceholder();
    sim.lastEngagement = null;
    sim.launchState = "idle";
    sim.launchClutchPedal = 1;
    sim.autoClutchPedalValue = 1;
    sim.events = [];
    sim.eventCooldowns.clear();
    sim.recorder.clear();
    sim.suspensionPitchRad = 0;
    sim.suspensionRollRad = 0;
    sim.surfaceMu =
        sim.handlingMode === "simulation"
            ? sim.road.surfaceAt(x, y).friction
            : sim.road.surfaceMuAt(x, y);
    const positions = wheelPositions(sim.config, sim.body);
    const heights = positions.map((position) => sim.road.heightAt(position.x, position.y));
    applyBodyPose(sim.body, sim.config, heights);
}
