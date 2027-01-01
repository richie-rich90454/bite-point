export interface UiElements {
    startOverlay: HTMLElement;
    pauseOverlay: HTMLElement;
    helpOverlay: HTMLElement;
    hud: HTMLElement;
    telemetryPanel: HTMLElement;
    dashboardCanvas: HTMLCanvasElement;
    scenarioTitle: HTMLElement;
    scenarioDescription: HTMLElement;
    scenarioStatus: HTMLElement;
    scenarioMessage: HTMLElement;
    scenarioProgress: HTMLElement;
    scenarioSteps: HTMLElement;
    scenarioElapsed: HTMLElement;
    prompt: HTMLElement;
    warnings: HTMLElement;
    instructorList: HTMLElement;
    cameraLabel: HTMLElement;
    pauseContent: HTMLElement;
    pauseMain: HTMLElement;
    customScrollbar: HTMLElement;
    customScrollbarThumb: HTMLElement;
    scenarioGrid: HTMLElement;
    scenarioScrollbar: HTMLElement;
    scenarioScrollbarThumb: HTMLElement;
    setupSummary: HTMLElement;
    tabs: HTMLElement;
    helpContent: HTMLElement;
    toastStack: HTMLElement;
    telemetryCanvas: HTMLCanvasElement;
    telemetryStats: HTMLElement;
    telemetryReplayButton: HTMLButtonElement;
    statusLights: HTMLElement;
    liveStatus: HTMLElement;
}

export function queryElement<T extends HTMLElement = HTMLElement>(
    root: HTMLElement,
    selector: string,
): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`UI element not found: ${selector}`);
    return element;
}

export function collectElements(root: HTMLElement): UiElements {
    return {
        startOverlay: queryElement(root, ".start-overlay"),
        pauseOverlay: queryElement(root, ".pause-overlay"),
        helpOverlay: queryElement(root, ".help-overlay"),
        hud: queryElement(root, ".hud"),
        telemetryPanel: queryElement(root, ".telemetry-panel"),
        dashboardCanvas: queryElement<HTMLCanvasElement>(root, "#dashboard-canvas"),
        scenarioTitle: queryElement(root, ".scenario-title"),
        scenarioDescription: queryElement(root, ".scenario-description"),
        scenarioStatus: queryElement(root, ".scenario-status"),
        scenarioMessage: queryElement(root, ".scenario-message"),
        scenarioProgress: queryElement(root, ".scenario-progress-fill"),
        scenarioSteps: queryElement(root, ".scenario-steps"),
        scenarioElapsed: queryElement(root, ".scenario-elapsed"),
        prompt: queryElement(root, ".prompt-text"),
        warnings: queryElement(root, ".warning-row"),
        instructorList: queryElement(root, ".instructor-list"),
        cameraLabel: queryElement(root, ".camera-label"),
        pauseContent: queryElement(root, ".pause-content"),
        pauseMain: queryElement(root, ".pause-main"),
        customScrollbar: queryElement(root, "[data-scrollbar]"),
        customScrollbarThumb: queryElement(root, "[data-scrollbar-thumb]"),
        scenarioGrid: queryElement(root, ".scenario-grid"),
        scenarioScrollbar: queryElement(root, "[data-scenario-scrollbar]"),
        scenarioScrollbarThumb: queryElement(root, "[data-scenario-scrollbar-thumb]"),
        setupSummary: queryElement(root, ".setup-summary"),
        tabs: queryElement(root, ".pause-tabs"),
        helpContent: queryElement(root, ".help-content"),
        toastStack: queryElement(root, ".toast-stack"),
        telemetryCanvas: queryElement<HTMLCanvasElement>(root, "#telemetry-canvas"),
        telemetryStats: queryElement(root, ".telemetry-stats"),
        telemetryReplayButton: queryElement<HTMLButtonElement>(root, '[data-ui="replay"]'),
        statusLights: queryElement(root, ".status-lights"),
        liveStatus: queryElement(root, ".live-status"),
    };
}
