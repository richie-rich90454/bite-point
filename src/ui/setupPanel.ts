import type { ScenarioDefinition } from "../scenarios/ScenarioManager";
import { CARS, getCar } from "../data/CarCatalog";
import { MAPS, getMap } from "../data/MapCatalog";
import { measureZeroToHundred } from "../simulation/measure/ZeroToHundred";
import type { CarDefinition } from "../data/CarTypes";
import type { MapDefinition } from "../data/MapTypes";
import { queryElement } from "./elements";
import type { AppUICallbacks, SetupTab } from "./types";

export interface CarStats {
    zeroToHundred: number;
    powerHp: number;
    torqueNm: number;
}

export interface SetupState {
    tab: SetupTab;
    selectedScenario: string;
    selectedCarId: string;
    selectedMapId: string;
}

export interface SetupContext {
    root: HTMLElement;
    scenarios: ReadonlyArray<ScenarioDefinition>;
    callbacks: AppUICallbacks;
    setupSummary: HTMLElement;
    state: SetupState;
    statsCache: Map<string, CarStats>;
    updateScenarioScrollbar(): void;
}

export function renderSetup(ctx: SetupContext): void {
    const container = queryElement(ctx.root, ".scenario-grid");
    container.innerHTML = "";
    ctx.root.querySelectorAll<HTMLElement>("[data-setup-tab]").forEach((tab) => {
        tab.classList.toggle("active", tab.dataset.setupTab === ctx.state.tab);
    });
    if (ctx.state.tab === "car") renderCarOptions(ctx, container);
    else renderDriveOptions(ctx, container);
    updateSetupSummary(ctx);
    requestAnimationFrame(() => ctx.updateScenarioScrollbar());
}

export function selectScenario(ctx: SetupContext, id: string): void {
    ctx.state.selectedScenario = id;
    ctx.root.querySelectorAll<HTMLElement>("[data-scenario-card]").forEach((card) => {
        card.classList.toggle("selected", card.dataset.scenarioCard === id);
    });
}

function renderDriveOptions(ctx: SetupContext, container: HTMLElement): void {
    const map = getMap(ctx.state.selectedMapId) ?? MAPS[0]!;
    const compatible = ctx.scenarios.filter((scenario) => scenario.world === map.kind);
    if (!compatible.some((scenario) => scenario.id === ctx.state.selectedScenario)) {
        ctx.state.selectedScenario = compatible[0]!.id;
    }

    const appendLabel = (text: string): void => {
        const label = document.createElement("div");
        label.className = "setup-group-label";
        label.textContent = text;
        container.append(label);
    };

    appendLabel("Endless roads");
    for (const option of MAPS.filter((candidate) => candidate.kind === "endless")) {
        appendMapOption(ctx, container, option);
    }
    appendLabel("Practice lot");
    for (const option of MAPS.filter((candidate) => candidate.kind === "legacy")) {
        appendMapOption(ctx, container, option);
    }
    appendLabel(`Session: ${map.name}`);
    for (const scenario of compatible) {
        const button = document.createElement("button");
        button.className = "scenario-option";
        button.dataset.scenarioCard = scenario.id;
        button.innerHTML = `<span class="scenario-option-title"></span><span class="scenario-option-description"></span>`;
        button.querySelector(".scenario-option-title")!.textContent = scenario.title;
        button.querySelector(".scenario-option-description")!.textContent = scenario.description;
        button.addEventListener("click", () => {
            selectScenario(ctx, scenario.id);
            updateSetupSummary(ctx);
        });
        container.append(button);
    }
    selectScenario(ctx, ctx.state.selectedScenario);
}

function appendMapOption(ctx: SetupContext, container: HTMLElement, map: MapDefinition): void {
    const button = document.createElement("button");
    button.className = "scenario-option map-option";
    button.dataset.mapCard = map.id;
    if (map.id === ctx.state.selectedMapId) button.classList.add("selected");
    const title = document.createElement("span");
    title.className = "scenario-option-title";
    title.textContent = map.name;
    const description = document.createElement("span");
    description.className = "scenario-option-description";
    description.textContent = map.description;
    const meta = document.createElement("span");
    meta.className = "map-kind";
    meta.textContent =
        map.layout === "grid"
            ? "Open city grid"
            : map.kind === "legacy"
              ? "Practice lot"
              : map.id === "serpentine-pass" || map.id === "alpine-pass" || map.id === "summit"
                ? "Mountain pass"
                : map.routeMode === "straight"
                  ? "Endless straight"
                  : "Endless road";
    button.append(title, description, meta);
    button.addEventListener("click", () => {
        ctx.state.selectedMapId = map.id;
        ctx.callbacks.onMapSelect(map.id);
        const scenarios = ctx.scenarios.filter((scenario) => scenario.world === map.kind);
        if (!scenarios.some((scenario) => scenario.id === ctx.state.selectedScenario)) {
            ctx.state.selectedScenario = scenarios[0]!.id;
        }
        renderSetup(ctx);
    });
    container.append(button);
}

function renderCarOptions(ctx: SetupContext, container: HTMLElement): void {
    for (const car of CARS) {
        const stats = carStats(ctx, car);
        const button = document.createElement("button");
        button.className = "scenario-option car-option";
        button.dataset.carCard = car.id;
        if (car.id === ctx.state.selectedCarId) button.classList.add("selected");
        const tier = document.createElement("span");
        tier.className = "car-tier";
        tier.textContent = `T${car.tier}`;
        const title = document.createElement("span");
        title.className = "scenario-option-title";
        title.textContent = car.name;
        const description = document.createElement("span");
        description.className = "scenario-option-description";
        description.textContent = `${car.engineType}, ${car.drivetrain}, ${stats.zeroToHundred.toFixed(2)} s, ${stats.powerHp} hp, ${stats.torqueNm} Nm`;
        const metrics = document.createElement("span");
        metrics.className = "car-metrics";
        const finiteTime = Number.isFinite(stats.zeroToHundred);
        const rows: Array<[string, number, string]> = [
            ["Power", Math.min(1, stats.powerHp / 1400), `${stats.powerHp} hp`],
            ["Torque", Math.min(1, stats.torqueNm / 1400), `${stats.torqueNm} Nm`],
            [
                "0-100",
                finiteTime ? Math.max(0.05, 1 - stats.zeroToHundred / 12) : 0,
                finiteTime ? `${stats.zeroToHundred.toFixed(1)} s` : "n/a",
            ],
        ];
        for (const [label, value, readout] of rows) {
            const metric = document.createElement("span");
            metric.className = "car-metric";
            metric.innerHTML = `<span>${label}<b>${readout}</b></span><i style="--value:${Math.round(value * 100)}%"></i>`;
            metrics.append(metric);
        }
        button.append(tier, title, description, metrics);
        button.addEventListener("click", () => {
            ctx.state.selectedCarId = car.id;
            ctx.callbacks.onCarSelect(car.id);
            renderSetup(ctx);
        });
        container.append(button);
    }
}

function carStats(ctx: SetupContext, car: CarDefinition): CarStats {
    const cached = ctx.statsCache.get(car.id);
    if (cached) return cached;
    const result = measureZeroToHundred(car.config);
    let peakKw = 0;
    let peakTorque = 0;
    for (const [rpm, torque] of car.config.engine.torqueCurve) {
        peakKw = Math.max(peakKw, (torque * rpm) / 9549);
        peakTorque = Math.max(peakTorque, torque);
    }
    const stats = {
        zeroToHundred: result.reached ? result.timeS : Number.POSITIVE_INFINITY,
        powerHp: Math.round(peakKw * 1.34102),
        torqueNm: Math.round(peakTorque),
    };
    ctx.statsCache.set(car.id, stats);
    return stats;
}

function updateSetupSummary(ctx: SetupContext): void {
    const car = getCar(ctx.state.selectedCarId) ?? CARS[0];
    const map = getMap(ctx.state.selectedMapId) ?? MAPS[0];
    const scenario = ctx.scenarios.find((item) => item.id === ctx.state.selectedScenario);
    const stats = car ? carStats(ctx, car) : null;
    ctx.setupSummary.textContent =
        car && map && stats
            ? `T${car.tier} ${car.name}, ${map.name}, ${scenario?.title ?? "Free drive"}`
            : "";
}
