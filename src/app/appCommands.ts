import type { InputService } from "../input/InputService";
import type { SimEvent } from "../simulation/vehicle/VehicleSimulation";
import type { TouchAction } from "../ui/AppUI";
import type { SimulatorApplication } from "./SimulatorApplication";

export function handleCommands(
    app: SimulatorApplication,
    commands: ReturnType<InputService["consumeCommands"]>,
): void {
    for (const command of commands) {
        if (command.type === "pause") {
            if (app.replay) {
                app.stopReplay(false);
                app.ui.openPause("drive");
            } else if (app.simulation.shifter.grabbed) {
                app.simulation.cancelShifter();
                app.ui.showToast("Lever released without engaging a gear.", "info");
            } else {
                app.ui.handleEscape();
            }
            continue;
        }
        if (command.type === "help") {
            app.ui.toggleHelp();
            continue;
        }
        if (command.type === "telemetry") {
            app.ui.setTelemetryVisible(!app.ui.telemetryOpen);
            continue;
        }
        if (command.type === "instructor") {
            app.instructor.toggle();
            app.settingsRepository.save({ instructorEnabled: app.instructor.enabled });
            app.ui.updateSettings(app.settingsRepository.current);
            app.ui.showToast(
                app.instructor.enabled ? "Instructor enabled." : "Instructor disabled.",
                "info",
            );
            continue;
        }
        if (command.type === "camera") {
            if (app.started) {
                app.cycleCamera();
            }
            continue;
        }
        if (command.type === "recenter") {
            app.renderer.recenterView();
            continue;
        }
        if (command.type === "headlights") {
            app.headlights = !app.headlights;
            app.renderer.setHeadlights(app.headlights);
            app.ui.showToast(app.headlights ? "Headlights on." : "Headlights off.", "info");
            continue;
        }
        if (command.type === "wipers") {
            app.wipers = (app.wipers + 1) % 3;
            app.renderer.setWipers(app.wipers);
            app.ui.showToast(
                `Wipers: ${app.wipers === 0 ? "off" : app.wipers === 1 ? "intermittent" : "fast"}.`,
                "info",
            );
            continue;
        }
        if (command.type === "recovery") {
            if (app.canDrive()) app.recoverVehicle();
            continue;
        }
        if (!app.canDrive()) continue;
        if (command.type === "shifter-toggle") app.simulation.toggleShifter();
        else if (command.type === "shifter-move") app.simulation.moveShifter(command.direction);
        else if (command.type === "neutral") app.simulation.requestNeutral();
        else if (command.type === "reverse") app.simulation.requestReverse();
        else if (command.type === "quick-gear") app.simulation.selectGearDirect(command.gear);
    }
}

export function syncMusicTheme(app: SimulatorApplication): void {
    if (app.selectedMap.id !== "world-tour") return;
    const distance = app.renderer.worldStreamer?.distanceAlongRoad;
    if (distance === undefined) return;
    const theme = app.world.sample(distance).segment.theme;
    if (theme === app.lastMusicTheme) return;
    app.lastMusicTheme = theme;
    app.audio.setMusicContext({ mapId: "world-tour", theme });
}

export function handleSimEvents(app: SimulatorApplication, events: SimEvent[]): void {
    for (const event of events) {
        app.audio.handleSimEvent(event, { gear: app.simulation.gear, quality: 1 });
    }
}

export function handleScenarioStatus(app: SimulatorApplication): void {
    const status = app.scenarios.status;
    if (status === app.lastScenarioStatus) return;
    app.lastScenarioStatus = status;
    if (status === "success") {
        app.ui.showToast(app.scenarios.message || "Objective complete.", "success");
    } else if (status === "failed") {
        app.ui.showToast(
            app.scenarios.message || "Objective failed. Restart from the pause menu.",
            "warning",
        );
    }
}

export function handleSafetyStop(app: SimulatorApplication, message: string): void {
    app.ui.showToast(message, "warning");
    if (!app.started || app.ui.startOpen) return;
    if (!app.ui.pauseOpen && !app.ui.helpOpen) app.ui.openPause("drive");
    app.clock.reset();
    void app.audio.suspend();
}

export function cycleCamera(app: SimulatorApplication): void {
    app.renderer.cycleCamera();
    app.syncCabinAudio();
}

export function handleTouch(app: SimulatorApplication, action: TouchAction, active: boolean): void {
    switch (action) {
        case "throttle":
            app.input.setVirtualThrottle(active ? 1 : 0);
            return;
        case "brake":
            app.input.setVirtualBrake(active ? 1 : 0);
            return;
        case "steerLeft":
            app.touchSteerLeft = active;
            updateTouchSteering(app);
            return;
        case "steerRight":
            app.touchSteerRight = active;
            updateTouchSteering(app);
            return;
        case "clutchIn":
            if (active) app.input.setVirtualClutch(1);
            return;
        case "clutchOut":
            if (active) app.input.setVirtualClutch(0);
            return;
        case "shiftUp":
            if (active) touchShift(app, 1);
            return;
        case "shiftDown":
            if (active) touchShift(app, -1);
            return;
        case "handbrake":
            if (!active) return;
            app.touchHandbrake = !app.touchHandbrake;
            app.input.setVirtualHandbrake(app.touchHandbrake);
            app.ui.showToast(
                app.touchHandbrake ? "Handbrake applied." : "Handbrake released.",
                "info",
            );
            return;
        case "engine":
            if (!active) return;
            app.input.setIgnition(true);
            app.input.setVirtualStarter(true);
            window.setTimeout(() => app.input.setVirtualStarter(false), 1400);
            return;
        case "camera":
            if (active) app.cycleCamera();
            return;
        default:
            return;
    }
}

export function updateTouchSteering(app: SimulatorApplication): void {
    const steering = (app.touchSteerRight ? 1 : 0) - (app.touchSteerLeft ? 1 : 0);
    app.input.setVirtualSteering(steering);
}

export function touchShift(app: SimulatorApplication, direction: number): void {
    const current = app.simulation.gearbox.gear;
    const target = current === 0 ? (direction > 0 ? 1 : -1) : current + direction;
    if (target < -1 || target > 6) return;
    app.input.setVirtualClutch(1);
    window.setTimeout(() => {
        app.simulation.selectGearDirect(target);
        app.input.setVirtualClutch(0);
    }, 420);
}

export function syncCabinAudio(app: SimulatorApplication): void {
    app.audio.setCabin(app.renderer.cameraMode === "cockpit");
}

export function exportTelemetry(app: SimulatorApplication): void {
    const json = app.simulation.recorder.exportJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bite-point-telemetry-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    app.ui.showToast("Telemetry exported as JSON.", "success");
}
