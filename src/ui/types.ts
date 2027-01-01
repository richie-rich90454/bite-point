import type { InputAction } from "../input/bindings";
import type { InputDiagnostics, RebindResult } from "../input/InputService";
import type { UserSettings } from "../settings/SettingsRepository";
import type { ScenarioStatus } from "../scenarios/ScenarioManager";
import type { ClockStats } from "../simulation/core/SimulationClock";
import type { TelemetrySample } from "../simulation/telemetry/TelemetryRecorder";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import type { InstructorMessage } from "../instructor/DrivingInstructor";

export interface UIScenarioInfo {
    id: string;
    title: string;
    description: string;
    instructions: string[];
    status: ScenarioStatus;
    message: string;
    progress: number;
    elapsedS: number;
}

export interface UIUpdate {
    state: VehicleRenderState;
    clock: ClockStats;
    fps: number;
    physicsMs: number;
    scenario: UIScenarioInfo;
    instructorMessages: InstructorMessage[];
    instructorEnabled: boolean;
    telemetrySamples: TelemetrySample[];
    telemetryVisible: boolean;
    replaying: boolean;
    cameraLabel: string;
    headlights: boolean;
    wipers: number;
    inputDiagnostics: InputDiagnostics;
    quickSelectEnabled: boolean;
    rendererMode: string;
}

export type TouchAction =
    | "throttle"
    | "brake"
    | "steerLeft"
    | "steerRight"
    | "clutchIn"
    | "clutchOut"
    | "shiftUp"
    | "shiftDown"
    | "handbrake"
    | "engine"
    | "camera";

export interface AppUICallbacks {
    onStart: (scenarioId: string) => void;
    onResume: () => void;
    onRestart: () => void;
    onScenario: (scenarioId: string) => void;
    onCarSelect: (carId: string) => void;
    onMapSelect: (mapId: string) => void;
    onRecovery: () => void;
    onTouch: (action: TouchAction, active: boolean) => void;
    onSettings: (settings: Partial<UserSettings>) => void;
    onRebind: (action: InputAction) => Promise<RebindResult>;
    onResetBindings: () => void;
    onExportTelemetry: () => void;
    onReplay: () => void;
    onStopReplay: () => void;
    onCamera: () => void;
    onHelp: () => void;
    getBindingLabel: (action: InputAction) => string;
}

export type PauseTab = "drive" | "lessons" | "controls" | "settings" | "input" | "diagnostics";
export type SetupTab = "car" | "drive";
