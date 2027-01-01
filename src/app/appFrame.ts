import type { SimulationClock } from "../simulation/core/SimulationClock";
import type { SimEvent } from "../simulation/vehicle/VehicleSimulation";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import type { UIUpdate } from "../ui/AppUI";
import { renderReplayFrame } from "./replaySession";
import type { SimulatorApplication } from "./SimulatorApplication";

export function runFrame(app: SimulatorApplication): void {
    app.renderedFrames += 1;
    const now = performance.now();
    const delta = Math.min(0.1, Math.max(0, (now - app.lastFrameMs) / 1000));
    app.lastFrameMs = now;

    const modalAtStart = isModal(app);
    if (modalAtStart !== app.previousModal) applyModalState(app, modalAtStart);
    const replayAtStart = app.replay !== null;
    if (replayAtStart !== app.previousReplay) applyReplayState(app, replayAtStart);

    if (canDrive(app)) {
        app.input.update(delta, app.simulation.shifter.grabbed);
    } else {
        app.input.setSuspended(true);
        app.input.update(delta, app.simulation.shifter.grabbed);
        app.input.setSuspended(false);
    }
    const commands = app.input.consumeCommands();
    app.handleCommands(commands);

    const modalNow = isModal(app);
    if (modalNow !== app.previousModal) applyModalState(app, modalNow);
    const replayNow = app.replay !== null;
    if (replayNow !== app.previousReplay) applyReplayState(app, replayNow);

    if (app.replay) {
        renderReplayFrame(app, delta);
        return;
    }

    let renderState: VehicleRenderState;
    let clockStats = app.clock.stats();
    let events: SimEvent[] = [];

    if (app.started && !modalNow) {
        const physicsStart = performance.now();
        const controls = app.input.getControls();
        clockStats = app.clock.advance(delta, (fixedStep) => {
            app.simulation.step(fixedStep, controls);
        });
        const physicsElapsed = performance.now() - physicsStart;
        app.physicsMs =
            app.physicsMs === 0
                ? physicsElapsed
                : app.physicsMs + (physicsElapsed - app.physicsMs) * 0.15;
        if (clockStats.overloaded) reportOverload(app, now);
        else app.overloadSinceMs = 0;
        renderState = app.simulation.getRenderState(clockStats.alpha);
        events = app.simulation.drainEvents();
        app.handleSimEvents(events);
        app.scenarios.update(app.simulation, renderState, events, delta);
        app.instructor.update(app.simulation, renderState, events, delta);
        app.audio.update(renderState, delta);
        app.syncMusicTheme();
        app.handleScenarioStatus();
    } else {
        renderState = app.simulation.getRenderState(app.clock.stats().alpha);
        clockStats = app.clock.stats();
    }

    app.renderer.sync(renderState, app.started && !modalNow ? delta : 0);
    app.renderer.render();
    app.updateUi(renderState, clockStats, events);
    updateAdaptiveQuality(app, now);
}

export function updateAdaptiveQuality(app: SimulatorApplication, nowMs: number): void {
    if (!app.started || isModal(app) || app.replay) {
        app.lowFpsSinceMs = 0;
        app.qualityRecoverySinceMs = 0;
        return;
    }
    const fps = app.renderer.getFps();
    if (fps < 24) {
        app.qualityRecoverySinceMs = 0;
        if (app.lowFpsSinceMs === 0) app.lowFpsSinceMs = nowMs;
        if (nowMs - app.lowFpsSinceMs > 4000 && app.adaptiveLevel < 2) {
            app.adaptiveLevel += 1;
            app.renderer.setAdaptiveLevel(app.adaptiveLevel);
            if (app.adaptiveLevel === 1) {
                app.ui.showToast(
                    "Performance mode enabled: resolution reduced to preserve real-time handling.",
                    "warning",
                );
            }
            app.lowFpsSinceMs = nowMs;
        }
    } else {
        app.lowFpsSinceMs = 0;
        if (fps > 55 && app.adaptiveLevel > 0) {
            if (app.qualityRecoverySinceMs === 0) app.qualityRecoverySinceMs = nowMs;
            if (nowMs - app.qualityRecoverySinceMs > 12000) {
                app.adaptiveLevel -= 1;
                app.renderer.setAdaptiveLevel(app.adaptiveLevel);
                app.qualityRecoverySinceMs = 0;
            }
        } else {
            app.qualityRecoverySinceMs = 0;
        }
    }
}

export function applyModalState(app: SimulatorApplication, open: boolean): void {
    app.previousModal = open;
    if (open) {
        app.input.releaseAllForReset();
        app.clock.reset();
        void app.audio.suspend();
    } else if (app.started) {
        app.clock.reset();
        app.lastFrameMs = performance.now();
        if (!app.replay) void app.audio.resume();
    }
}

export function applyReplayState(app: SimulatorApplication, active: boolean): void {
    app.previousReplay = active;
    if (active) {
        app.input.releaseAllForReset();
        app.clock.reset();
    } else {
        app.clock.reset();
        app.lastFrameMs = performance.now();
        if (!isModal(app)) void app.audio.resume();
    }
}

export function updateUi(
    app: SimulatorApplication,
    renderState: VehicleRenderState,
    clockStats: ReturnType<SimulationClock["stats"]>,
    events: SimEvent[],
): void {
    void events;
    const update: UIUpdate = {
        state: renderState,
        clock: clockStats,
        fps: app.renderer.getFps(),
        physicsMs: app.physicsMs,
        scenario: {
            id: app.scenarios.current.id,
            title: app.scenarios.current.title,
            description: app.scenarios.current.description,
            instructions: app.scenarios.current.instructions,
            status: app.scenarios.status,
            message: app.scenarios.message,
            progress: app.scenarios.progress,
            elapsedS: app.scenarios.stats.elapsedS,
        },
        instructorMessages: app.instructor.messages,
        instructorEnabled: app.instructor.enabled,
        telemetrySamples: app.simulation.recorder.samples(),
        telemetryVisible: app.ui.telemetryOpen,
        replaying: app.replay !== null,
        cameraLabel: app.renderer.cameraModeLabel,
        headlights: app.headlights,
        wipers: app.wipers,
        inputDiagnostics: app.input.getDiagnostics(),
        quickSelectEnabled: app.settingsRepository.current.quickSelectMode,
        rendererMode: `${app.renderer.cameraMode}, ${app.settingsRepository.current.quality}`,
    };
    app.ui.update(update);
}

export function reportOverload(app: SimulatorApplication, nowMs: number): void {
    if (app.overloadSinceMs === 0) app.overloadSinceMs = nowMs;
    if (nowMs - app.overloadSinceMs < 3500) return;
    if (nowMs - app.lastOverloadToastAt < 12000) return;
    app.lastOverloadToastAt = nowMs;
    app.ui.showToast(
        "Simulation overloaded: catch-up is capped. Reduce render scale or close other tabs.",
        "warning",
    );
}

export function isModal(app: SimulatorApplication): boolean {
    return app.ui.startOpen || app.ui.pauseOpen || app.ui.helpOpen;
}

export function canDrive(app: SimulatorApplication): boolean {
    return app.started && !isModal(app) && app.replay === null;
}

export function requestPointerLock(app: SimulatorApplication): void {
    if (!app.canvas.requestPointerLock) return;
    try {
        const result = app.canvas.requestPointerLock() as unknown;
        if (result instanceof Promise) void result.catch(() => undefined);
    } catch {
        // Pointer lock is optional.
    }
}

export function bindBrowserEvents(app: SimulatorApplication): void {
    app.canvas.addEventListener("click", () => {
        if (!app.started || isModal(app)) return;
        void app.audio.start();
        requestPointerLock(app);
    });

    window.addEventListener("mousemove", (event) => {
        if (app.canvas.ownerDocument.pointerLockElement !== app.canvas) return;
        if (app.renderer.cameraMode !== "cockpit") return;
        app.renderer.addLook(event.movementX * 0.0022, event.movementY * 0.0018);
    });

    app.canvas.ownerDocument.addEventListener("pointerlockchange", () => {
        const locked = app.canvas.ownerDocument.pointerLockElement === app.canvas;
        if (
            app.wasPointerLocked &&
            !locked &&
            app.started &&
            !app.ui.startOpen &&
            !app.ui.pauseOpen &&
            !app.ui.helpOpen
        ) {
            app.ui.openPause("drive");
        }
        app.wasPointerLocked = locked;
    });

    app.canvas.ownerDocument.addEventListener("visibilitychange", () => {
        if (app.canvas.ownerDocument.hidden) {
            void app.audio.suspend();
        } else {
            app.lastFrameMs = performance.now();
            app.clock.reset();
        }
    });
}
