import type { ScenarioDefinition } from "../scenarios/ScenarioManager";
import { ACTION_LABELS, INPUT_ACTIONS, formatKeyCode } from "../input/bindings";
import type { AppUICallbacks } from "./types";
import {
    controlsTabTemplate,
    diagnosticsTabTemplate,
    driveTabTemplate,
    inputTabTemplate,
    lessonCardTemplate,
    lessonsTabTemplate,
} from "./tabTemplates";

export interface PauseTabsContext {
    pauseContent: HTMLElement;
    scenarios: ReadonlyArray<ScenarioDefinition>;
    callbacks: AppUICallbacks;
    getLastScenarioId(): string;
    closePause(): void;
    openHelp(): void;
    showStart(): void;
    setScenarioSelection(id: string): void;
}

export function populateBindingList(
    list: HTMLElement,
    status: HTMLElement | null,
    callbacks: Pick<AppUICallbacks, "getBindingLabel" | "onRebind">,
    onBound: () => void,
): void {
    list.innerHTML = "";
    for (const action of INPUT_ACTIONS) {
        const row = document.createElement("div");
        row.className = "binding-row";
        row.innerHTML = `<span>${ACTION_LABELS[action]}</span><button type="button" class="key-chip"></button>`;
        const button = row.querySelector("button")!;
        button.textContent = callbacks.getBindingLabel(action);
        button.addEventListener("click", async () => {
            button.textContent = "Press a key…";
            button.classList.add("capturing");
            const result = await callbacks.onRebind(action);
            button.classList.remove("capturing");
            if (result.ok && result.code) {
                if (status)
                    status.textContent = `${ACTION_LABELS[action]} bound to ${formatKeyCode(result.code)}.`;
                onBound();
            } else if (result.error) {
                if (status) {
                    status.textContent = result.error;
                    status.classList.add("error");
                }
                button.textContent = callbacks.getBindingLabel(action);
            }
        });
        list.append(row);
    }
}

export function renderDriveTab(ctx: PauseTabsContext): void {
    ctx.pauseContent.innerHTML = driveTabTemplate((action) =>
        ctx.callbacks.getBindingLabel(action),
    );
    const scenario = ctx.scenarios.find((item) => item.id === ctx.getLastScenarioId());
    if (scenario) {
        ctx.pauseContent.querySelector(".pause-scenario-title")!.textContent = scenario.title;
        ctx.pauseContent.querySelector(".pause-scenario-description")!.textContent =
            scenario.description;
    }
    ctx.pauseContent
        .querySelector('[data-ui="resume"]')
        ?.addEventListener("click", () => ctx.closePause());
    ctx.pauseContent.querySelector('[data-ui="restart"]')?.addEventListener("click", () => {
        ctx.closePause();
        ctx.callbacks.onRestart();
    });
    ctx.pauseContent.querySelector('[data-ui="recovery"]')?.addEventListener("click", () => {
        ctx.closePause();
        ctx.callbacks.onRecovery();
    });
    ctx.pauseContent.querySelector('[data-ui="garage"]')?.addEventListener("click", () => {
        ctx.closePause();
        ctx.showStart();
    });
    ctx.pauseContent
        .querySelector('[data-ui="camera"]')
        ?.addEventListener("click", () => ctx.callbacks.onCamera());
    ctx.pauseContent
        .querySelector('[data-ui="help"]')
        ?.addEventListener("click", () => ctx.openHelp());
}

export function renderLessonsTab(ctx: PauseTabsContext): void {
    ctx.pauseContent.innerHTML = lessonsTabTemplate();
    const list = ctx.pauseContent.querySelector(".lesson-list")!;
    for (const scenario of ctx.scenarios) {
        const card = document.createElement("div");
        card.className = "lesson-card";
        card.innerHTML = lessonCardTemplate();
        card.querySelector(".lesson-title")!.textContent = scenario.title;
        card.querySelector(".lesson-description")!.textContent = scenario.description;
        card.querySelector("button")!.addEventListener("click", () => {
            ctx.closePause();
            ctx.setScenarioSelection(scenario.id);
            ctx.callbacks.onScenario(scenario.id);
        });
        list.append(card);
    }
}

export function renderControlsTab(ctx: PauseTabsContext): void {
    ctx.pauseContent.innerHTML = controlsTabTemplate();
    const list = ctx.pauseContent.querySelector<HTMLElement>(".binding-list")!;
    const status = ctx.pauseContent.querySelector<HTMLElement>(".rebind-status");
    populateBindingList(list, status, ctx.callbacks, () => renderControlsTab(ctx));
    ctx.pauseContent.querySelector('[data-ui="reset-bindings"]')?.addEventListener("click", () => {
        ctx.callbacks.onResetBindings();
        renderControlsTab(ctx);
    });
}

export function renderInputTab(ctx: PauseTabsContext): void {
    ctx.pauseContent.innerHTML = inputTabTemplate();
}

export function renderDiagnosticsTab(ctx: PauseTabsContext): void {
    ctx.pauseContent.innerHTML = diagnosticsTabTemplate();
}
