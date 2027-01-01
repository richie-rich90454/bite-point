import type { VehicleSimulation, SimEvent } from "../simulation/vehicle/VehicleSimulation";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { SCENARIOS } from "./ScenarioDefinitions";

export { SCENARIOS } from "./ScenarioDefinitions";

export interface ScenarioStart {
    x: number;
    y: number;
    heading: number;
    gear: number;
    engineRunning: boolean;
}

export interface ScenarioStats {
    elapsedS: number;
    startX: number;
    startY: number;
    maxSpeedMps: number;
    minX: number;
    minY: number;
    stalled: boolean;
    brakeStartX: number | null;
    reverseDistance: number;
}

export interface ScenarioUpdate {
    sim: VehicleSimulation;
    state: VehicleRenderState;
    events: SimEvent[];
    dt: number;
    stats: ScenarioStats;
}

export type ScenarioStatus = "running" | "success" | "failed";

export interface ScenarioResult {
    status: ScenarioStatus;
    message?: string;
    progress?: number;
}

export interface ScenarioDefinition {
    id: string;
    title: string;
    description: string;
    instructions: string[];
    world: "endless" | "legacy";
    routeMode?: "curved" | "straight";
    start: ScenarioStart;
    update: (context: ScenarioUpdate) => ScenarioResult;
}

export class ScenarioManager {
    current: ScenarioDefinition;
    status: ScenarioStatus = "running";
    message = "";
    progress = 0;
    stats: ScenarioStats;

    constructor(scenarios: ScenarioDefinition[] = SCENARIOS) {
        this.scenarios = scenarios;
        this.current = scenarios[0]!;
        this.stats = this.freshStats(this.current);
    }

    private readonly scenarios: ScenarioDefinition[];
    private startOverride: Partial<ScenarioStart> | undefined;

    get all(): ReadonlyArray<ScenarioDefinition> {
        return this.scenarios;
    }

    start(
        id: string,
        sim: VehicleSimulation,
        startOverride?: Partial<ScenarioStart>,
    ): ScenarioDefinition {
        const scenario = this.scenarios.find((item) => item.id === id) ?? this.scenarios[0]!;
        const start = { ...scenario.start, ...startOverride };
        this.current = scenario;
        this.status = "running";
        this.message = "";
        this.progress = 0;
        this.stats = this.freshStats({ ...scenario, start });
        this.startOverride = startOverride;
        sim.reset({
            x: start.x,
            y: start.y,
            heading: start.heading,
            gear: start.gear,
            engineRunning: start.engineRunning,
            ignition: true,
            clutchPedal: 1,
        });
        return scenario;
    }

    update(
        sim: VehicleSimulation,
        state: VehicleRenderState,
        events: SimEvent[],
        dt: number,
    ): void {
        if (this.status !== "running") return;
        this.stats.elapsedS += dt;
        this.stats.maxSpeedMps = Math.max(this.stats.maxSpeedMps, state.speedMps);
        this.stats.minX = Math.min(this.stats.minX, state.pose.x);
        this.stats.minY = Math.min(this.stats.minY, state.pose.y);
        if (events.some((event) => event.type === "stall")) this.stats.stalled = true;
        const result = this.current.update({
            sim,
            state,
            events,
            dt,
            stats: this.stats,
        });
        if (result.status !== "running") {
            this.status = result.status;
            this.message = result.message ?? "";
            this.progress = result.progress ?? 1;
        } else {
            this.progress = result.progress ?? 0;
            if (result.message) this.message = result.message;
        }
    }

    restart(sim: VehicleSimulation): void {
        this.start(this.current.id, sim, this.startOverride);
    }

    private freshStats(scenario: ScenarioDefinition): ScenarioStats {
        return {
            elapsedS: 0,
            startX: scenario.start.x,
            startY: scenario.start.y,
            maxSpeedMps: 0,
            minX: scenario.start.x,
            minY: scenario.start.y,
            stalled: false,
            brakeStartX: null,
            reverseDistance: 0,
        };
    }
}
