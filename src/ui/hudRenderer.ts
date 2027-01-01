import { ACTION_LABELS, formatKeyCode, type InputAction } from "../input/bindings";
import type { UserSettings } from "../settings/SettingsRepository";
import type { TelemetrySample } from "../simulation/telemetry/TelemetryRecorder";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { queryElement } from "./elements";
import type { PauseTab, UIScenarioInfo, UIUpdate } from "./types";

export interface HudContext {
    root: HTMLElement;
    hud: HTMLElement;
    cameraLabel: HTMLElement;
    statusLights: HTMLElement;
    warnings: HTMLElement;
    prompt: HTMLElement;
    liveStatus: HTMLElement;
    speedValue(kph: number): number;
    getSpeedUnit(): string;
    getBindingLabel: (action: InputAction) => string;
}

export interface ScenarioRefs {
    title: HTMLElement;
    description: HTMLElement;
    status: HTMLElement;
    message: HTMLElement;
    progress: HTMLElement;
    steps: HTMLElement;
    elapsed: HTMLElement;
}

export interface InstructorRefs {
    panel: HTMLElement;
    list: HTMLElement;
}

export interface TelemetryRefs {
    canvas: HTMLCanvasElement;
    stats: HTMLElement;
    replayButton: HTMLButtonElement;
    speedValue(kph: number): number;
    getSpeedUnit(): string;
    getMaxRpm(): number;
}

export function sentenceCase(value: string): string {
    return value.length > 0 ? value[0]!.toUpperCase() + value.slice(1) : value;
}

export function formatTime(seconds: number): string {
    const whole = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(whole / 60);
    const remainder = whole % 60;
    return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export function renderScenario(
    info: UIScenarioInfo,
    refs: ScenarioRefs,
    lastScenarioId: string,
): string {
    if (info.id !== lastScenarioId) {
        lastScenarioId = info.id;
        refs.title.textContent = info.title;
        refs.description.textContent = info.description;
        refs.steps.innerHTML = "";
        for (const instruction of info.instructions) {
            const item = document.createElement("li");
            item.textContent = instruction;
            refs.steps.append(item);
        }
    }
    refs.status.textContent = sentenceCase(info.status);
    refs.status.className = `scenario-status status-${info.status}`;
    refs.message.textContent = info.message || "Objective in progress.";
    refs.progress.style.width = `${Math.round(Math.min(1, Math.max(0, info.progress)) * 100)}%`;
    refs.elapsed.textContent = formatTime(info.elapsedS);
    return lastScenarioId;
}

export function renderHud(
    data: UIUpdate,
    ctx: HudContext,
    settings: UserSettings,
    maxRpm: number,
): void {
    const state = data.state;
    ctx.cameraLabel.textContent = `${data.cameraLabel}, ${data.headlights ? "lights on" : "lights off"}, wipers ${data.wipers}`;
    ctx.hud.classList.toggle("view-exterior", data.cameraLabel !== "Cockpit");
    const lights: Array<[string, boolean, string]> = [
        ["Ign", state.ignition, state.ignition ? "on" : "off"],
        ["Oil", state.engineRunning, state.engineRunning ? "ok" : "warn"],
        ["Brake", state.handbrake, state.handbrake ? "warn" : "off"],
        ["Launch", state.launchControlActive ?? false, state.launchControlActive ? "on" : "off"],
        ["Hot", state.clutchTemperatureC > 300, state.clutchTemperatureC > 300 ? "warn" : "off"],
        ["Fuel", state.fuelCut, state.fuelCut ? "warn" : "off"],
    ];
    ctx.statusLights.innerHTML = lights
        .map(
            ([label, active, cls]) =>
                `<span class="light light-${active ? cls : "off"}"><i></i>${label}</span>`,
        )
        .join("");

    const warnings: string[] = [];
    if (!state.engineRunning && !state.cranking) warnings.push("Engine off");
    if (state.cranking) warnings.push("Cranking");
    if (state.fuelCut) warnings.push("Redline");
    if (state.clutchTemperatureC > 320) warnings.push("Clutch hot");
    if (state.wheelLocked) warnings.push("Wheel lock");
    if (state.clutchMode === "slipping" && state.clutchEngagement > 0.6 && state.speedMps < 1.5)
        warnings.push("Bite point");
    if (state.slopeForward > 0.02 && state.pose.vx < -0.2) warnings.push("Rolling back");
    if (state.gear === 0 && state.speedMps > 0.5) warnings.push("Neutral");
    if (state.handbrake) warnings.push("Handbrake");
    if (settings.speedLimiterEnabled && state.speedKph > 498) warnings.push("Speed limiter");
    ctx.warnings.textContent = warnings.join(", ");
    ctx.warnings.classList.toggle("visible", warnings.length > 0);

    ctx.prompt.textContent = promptFor(state, ctx.getBindingLabel, maxRpm);
    const instruments = queryElement(ctx.root, ".exterior-instruments");
    instruments.classList.toggle(
        "shift-ready",
        state.rpm > 5700 && state.gear > 0 && state.gear < 6,
    );
    queryElement(ctx.root, "[data-exterior-speed]").textContent = ctx
        .speedValue(state.speedKph)
        .toFixed(0);
    queryElement(ctx.root, "[data-exterior-unit]").textContent = ctx.getSpeedUnit();
    queryElement(ctx.root, "[data-exterior-gear]").textContent = state.gearLabel;
    queryElement(ctx.root, "[data-exterior-rpm]").textContent = `${state.rpm.toFixed(0)} rpm`;
    queryElement(ctx.root, "[data-exterior-revs]").style.transform = `scaleX(${Math.max(
        0,
        Math.min(1, state.rpm / maxRpm),
    )})`;
    ctx.liveStatus.dataset.state = `${state.gearLabel}, ${ctx.speedValue(state.speedKph).toFixed(0)} ${ctx.getSpeedUnit()}, ${state.engineRunning ? "running" : "engine off"}`;
    const fps = Number.isFinite(data.fps) ? data.fps : 0;
    const fpsElement = ctx.root.querySelector<HTMLElement>('[data-diag="fps"]');
    const stepElement = ctx.root.querySelector<HTMLElement>('[data-diag="step"]');
    const cpuElement = ctx.root.querySelector<HTMLElement>('[data-diag="cpu"]');
    if (fpsElement) {
        fpsElement.hidden = !settings.showFps;
        fpsElement.textContent = `${fps.toFixed(0)} FPS`;
    }
    if (stepElement) stepElement.textContent = `${data.clock.stepsLastFrame} steps`;
    if (cpuElement) cpuElement.textContent = `${data.physicsMs.toFixed(2)} ms`;
    const diagChip = ctx.root.querySelector<HTMLElement>("[data-diagnostics]");
    if (diagChip) diagChip.hidden = !settings.showDiagnostics && !settings.showFps;
}

export function renderInstructor(
    data: UIUpdate,
    refs: InstructorRefs,
    lastSignature: string,
): string {
    refs.panel.hidden = !data.instructorEnabled || data.instructorMessages.length === 0;
    const signature = data.instructorMessages
        .map((message) => `${message.text}-${message.kind}`)
        .join("|");
    if (signature === lastSignature) return lastSignature;
    refs.list.innerHTML = "";
    for (const message of data.instructorMessages.slice(-3)) {
        const item = document.createElement("div");
        item.className = `instructor-message message-${message.kind}`;
        item.textContent = message.text;
        refs.list.append(item);
    }
    return signature;
}

export function renderTelemetry(
    data: UIUpdate,
    refs: TelemetryRefs,
    state: { lastDraw: number },
): void {
    const now = performance.now();
    if (now - state.lastDraw < 90) return;
    state.lastDraw = now;
    const samples = data.telemetrySamples.slice(-400);
    const canvas = refs.canvas;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (
        canvas.width !== Math.round(rect.width * dpr) ||
        canvas.height !== Math.round(rect.height * dpr)
    ) {
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    context.fillStyle = "rgba(255,255,255,0.02)";
    context.fillRect(0, 0, rect.width, rect.height);
    context.strokeStyle = "rgba(255,255,255,0.06)";
    context.lineWidth = 1;
    for (let line = 0; line <= 4; line += 1) {
        const y = (rect.height / 4) * line;
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(rect.width, y);
        context.stroke();
    }
    if (samples.length > 1) {
        const maxSpeed = Math.max(...samples.map((sample) => sample.speedMps * 3.6), 40);
        const maxSlip = Math.max(
            ...samples.map((sample) => Math.abs(sample.clutchSlipRadPerSec)),
            20,
        );
        const drawLine = (
            value: (sample: TelemetrySample) => number,
            color: string,
            width: number,
        ): void => {
            context.beginPath();
            samples.forEach((sample, index) => {
                const x = (index / (samples.length - 1)) * rect.width;
                const y =
                    rect.height - Math.max(0, Math.min(1, value(sample))) * (rect.height - 8) - 4;
                if (index === 0) context.moveTo(x, y);
                else context.lineTo(x, y);
            });
            context.strokeStyle = color;
            context.lineWidth = width;
            context.stroke();
        };
        drawLine((sample) => (sample.speedMps * 3.6) / maxSpeed, "#e8e6df", 1.6);
        drawLine((sample) => sample.engineRpm / refs.getMaxRpm(), "#e8b04b", 1.6);
        drawLine((sample) => Math.abs(sample.clutchSlipRadPerSec) / maxSlip, "#e05b4b", 1.2);
    }
    const latest = samples[samples.length - 1];
    if (latest) {
        const surface = latest.surfaceMu < 0.8 ? "wet" : "dry";
        refs.stats.innerHTML = `
        <div><span>Speed</span><b>${refs.speedValue(latest.speedMps * 3.6).toFixed(0)} ${refs.getSpeedUnit()}</b></div>
        <div><span>RPM</span><b>${latest.engineRpm.toFixed(0)}</b></div>
        <div><span>Gear</span><b>${latest.gear === -1 ? "R" : latest.gear === 0 ? "N" : latest.gear}</b></div>
        <div><span>Clutch</span><b>${latest.clutchTempC.toFixed(0)} °C</b></div>
        <div><span>Slip</span><b>${Math.abs(latest.clutchSlipRadPerSec).toFixed(0)} rad/s</b></div>
        <div><span>Surface</span><b>${surface}</b></div>
      `;
    }
    refs.replayButton.textContent = data.replaying ? "Stop replay" : "Replay last 20 s";
}

export function renderPauseDynamic(
    data: UIUpdate,
    pauseContent: HTMLElement,
    activeTab: PauseTab,
): void {
    if (activeTab === "input") {
        const heldKeys = pauseContent.querySelector(".held-keys");
        const heldActions = pauseContent.querySelector(".held-actions");
        const gamepad = pauseContent.querySelector(".gamepad-info");
        if (heldKeys) {
            heldKeys.textContent =
                data.inputDiagnostics.pressedCodes.length > 0
                    ? data.inputDiagnostics.pressedCodes
                          .map((code) => formatKeyCode(code))
                          .join(", ")
                    : "None";
        }
        if (heldActions) {
            heldActions.textContent =
                data.inputDiagnostics.heldActions.length > 0
                    ? data.inputDiagnostics.heldActions
                          .map((action) => ACTION_LABELS[action])
                          .join(", ")
                    : "None";
            if (data.inputDiagnostics.pressedCodes.length > 5) {
                heldActions.textContent += ". Many keys held, rollover may limit detection.";
            }
        }
        if (gamepad) {
            const pad = data.inputDiagnostics.gamepad;
            gamepad.textContent = pad.connected
                ? `${pad.id}${pad.isWheel ? " (wheel mode)" : ""}, steer ${pad.steerAxis.toFixed(2)}, throttle ${pad.throttleAxis.toFixed(2)}, brake ${pad.brakeAxis.toFixed(2)}`
                : "No controller detected.";
        }
    }
    if (activeTab === "diagnostics") {
        const grid = pauseContent.querySelector(".diagnostics-grid");
        if (grid) {
            const entries: Array<[string, string]> = [
                ["Frame rate", `${data.fps.toFixed(1)} FPS`],
                ["Physics step", "4.00 ms fixed (250 Hz)"],
                ["Physics cost / frame", `${data.physicsMs.toFixed(2)} ms`],
                ["Steps last frame", String(data.clock.stepsLastFrame)],
                ["Interpolation alpha", data.clock.alpha.toFixed(2)],
                ["Overload", data.clock.overloaded ? "Yes, catch-up capped" : "No"],
                ["Dropped time", `${data.clock.droppedTimeS.toFixed(3)} s`],
                ["Solver mode", data.state.clutchMode],
                ["Clutch capacity", `${data.state.clutchCapacityNm.toFixed(0)} Nm`],
                ["Clutch temp", `${data.state.clutchTemperatureC.toFixed(0)} °C`],
                [
                    "Wheel loads",
                    data.state.wheels
                        .map((wheel) => `${(wheel.normalLoadN / 1000).toFixed(1)}k`)
                        .join(" / ") + " N",
                ],
                ["Surface mu", data.state.sessionSurfaceMu.toFixed(2)],
                ["Slope", `${(Math.tan(data.state.slopeForward) * 100).toFixed(1)}%`],
                ["Camera", data.cameraLabel],
                ["Renderer", data.rendererMode],
            ];
            grid.innerHTML = entries
                .map(([label, value]) => `<div><span>${label}</span><b>${value}</b></div>`)
                .join("");
        }
    }
}

export function promptFor(
    state: VehicleRenderState,
    getBindingLabel: (action: InputAction) => string,
    maxRpm: number,
): string {
    const key = (action: InputAction): string => getBindingLabel(action);
    const launchPhase = state.launchControlPhase ?? "idle";
    if (launchPhase === "holding")
        return "Launch control armed. Keep the throttle down and release the brake to launch.";
    if (launchPhase === "releasing")
        return "Launching. Keep the throttle down while the clutch engages.";
    if (launchPhase === "launched")
        return "Launched. Keep the clutch engaged and shift at the redline.";
    if (
        state.engineRunning &&
        state.gear > 0 &&
        state.gear < 6 &&
        state.rpm > maxRpm * 0.9 &&
        state.clutchPedal < 0.2
    ) {
        return `Shift up: lift ${key("accelerator")}, depress ${key("clutchDepress")}, select ${state.gear + 1}, then release ${key("clutchRelease")}.`;
    }
    if (
        state.engineRunning &&
        state.gear > 1 &&
        state.rpm < 1400 &&
        state.throttle > 0.4 &&
        state.clutchPedal < 0.2
    ) {
        return "Engine is labouring. Depress the clutch and select a lower gear before accelerating.";
    }
    if (!state.ignition)
        return "Press I to switch on the ignition, then hold K to start the engine.";
    if (!state.engineRunning && !state.cranking)
        return "Hold K to crank the starter. Keep the clutch depressed with Z.";
    if (state.shifterGrabbed)
        return "Arrow keys move the lever, Enter releases and engages, Esc cancels.";
    if (state.gear === 0 && state.engineRunning)
        return "Enter grabs the lever. Arrows move through the gate; press Enter again to engage.";
    if (state.gear > 0 && state.speedMps < 0.2 && state.clutchPedal > 0.45)
        return "Find the bite point: release X slowly until the car creeps, then add a little W.";
    if (state.clutchMode === "slipping")
        return "Clutch is slipping. Hold the bite point briefly, then release X fully as the car moves.";
    if (state.slopeForward > 0.02 && state.pose.vx < -0.1)
        return "Rolling back. More clutch bite or hold the brake. Gravity is doing its job.";
    if (state.gear === 0 && state.speedMps > 0.5)
        return "Neutral while rolling. Select a gear or brake to a stop.";
    return "Z clutch, X release, Space handbrake, C camera, Tab telemetry, F1 help.";
}
