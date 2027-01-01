import { queryElement } from "./elements";
import type { AppUICallbacks, PauseTab, SetupTab, TouchAction } from "./types";

export interface StaticEventsContext {
    root: HTMLElement;
    callbacks: AppUICallbacks;
    startOverlay: HTMLElement;
    pauseOverlay: HTMLElement;
    helpOverlay: HTMLElement;
    tabs: HTMLElement;
    telemetryReplayButton: HTMLButtonElement;
    openPause(tab: PauseTab): void;
    closePause(): void;
    openHelp(): void;
    closeHelp(): void;
    setTelemetryVisible(visible: boolean): void;
    onTabChange(tab: PauseTab): void;
    onSetupTabChange(tab: SetupTab): void;
    getSelectedScenario(): string;
}

export function bindStaticEvents(ctx: StaticEventsContext): void {
    queryElement(ctx.root, '[data-ui="pause"]').addEventListener("click", () =>
        ctx.openPause("drive"),
    );
    queryElement(ctx.root, '[data-ui="close-telemetry"]').addEventListener("click", () =>
        ctx.setTelemetryVisible(false),
    );
    queryElement(ctx.root, '[data-ui="export"]').addEventListener("click", () =>
        ctx.callbacks.onExportTelemetry(),
    );
    ctx.telemetryReplayButton.addEventListener("click", () => {
        if (ctx.telemetryReplayButton.textContent === "Stop replay") ctx.callbacks.onStopReplay();
        else ctx.callbacks.onReplay();
    });
    queryElement(ctx.root, '[data-ui="close-help"]').addEventListener("click", () =>
        ctx.closeHelp(),
    );
    queryElement(ctx.root, '[data-ui="help-start"]').addEventListener("click", () =>
        ctx.openHelp(),
    );
    ctx.startOverlay.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;
        if (target.closest('[data-ui="start"]')) {
            ctx.callbacks.onStart(ctx.getSelectedScenario());
        }
    });
    queryElement(ctx.root, ".setup-tabs").addEventListener("click", (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-setup-tab]");
        if (!button) return;
        ctx.onSetupTabChange(button.dataset.setupTab as SetupTab);
    });
    const holdActions = new Set<TouchAction>(["throttle", "brake", "steerLeft", "steerRight"]);
    for (const button of ctx.root.querySelectorAll<HTMLButtonElement>("[data-touch]")) {
        const action = button.dataset.touch as TouchAction;
        const release = (): void => {
            if (!holdActions.has(action)) return;
            button.classList.remove("active");
            ctx.callbacks.onTouch(action, false);
        };
        button.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            try {
                button.setPointerCapture?.(event.pointerId);
            } catch {
                // Synthetic pointer events have no active pointer to capture.
            }
            button.classList.add("active");
            ctx.callbacks.onTouch(action, true);
        });
        button.addEventListener("pointerup", release);
        button.addEventListener("pointercancel", release);
        button.addEventListener("pointerleave", release);
        button.addEventListener("contextmenu", (event) => event.preventDefault());
    }
    ctx.pauseOverlay.addEventListener("click", (event) => {
        if ((event.target as HTMLElement).classList.contains("pause-overlay")) ctx.closePause();
    });
    ctx.helpOverlay.addEventListener("click", (event) => {
        if ((event.target as HTMLElement).classList.contains("help-overlay")) ctx.closeHelp();
    });
    ctx.tabs.addEventListener("click", (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-tab]");
        if (!button) return;
        ctx.onTabChange(button.dataset.tab as PauseTab);
    });
    bindCollapsible(ctx.root, '[data-ui="toggle-lesson"]', ".scenario-card", "lesson details");
    bindCollapsible(
        ctx.root,
        '[data-ui="toggle-instructor"]',
        ".instructor-panel",
        "instructor messages",
    );
}

function bindCollapsible(
    root: HTMLElement,
    buttonSelector: string,
    panelSelector: string,
    label: string,
): void {
    const button = queryElement<HTMLButtonElement>(root, buttonSelector);
    const panel = queryElement(root, panelSelector);
    button.addEventListener("click", () => {
        const collapsed = panel.classList.toggle("collapsed");
        button.setAttribute("aria-expanded", String(!collapsed));
        button.setAttribute("aria-label", `${collapsed ? "Expand" : "Collapse"} ${label}`);
        button.textContent = collapsed ? "More" : "Less";
    });
}
