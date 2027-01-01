import type { UserSettings } from "../settings/SettingsRepository";
import type { ScenarioDefinition } from "../scenarios/ScenarioManager";
import {
    DashboardPresenter,
    type DashboardPresenterOptions,
} from "../presentation/DashboardPresenter";
import { ACTION_LABELS, INPUT_ACTIONS } from "../input/bindings";
import { DEFAULT_CAR_ID, getCar } from "../data/CarCatalog";
import { DEFAULT_MAP_ID, getMap } from "../data/MapCatalog";
import { appTemplate } from "./appTemplate";
import { collectElements, queryElement, type UiElements } from "./elements";
import {
    renderHud,
    renderInstructor,
    renderPauseDynamic,
    renderScenario,
    renderTelemetry,
    type HudContext,
    type InstructorRefs,
    type ScenarioRefs,
    type TelemetryRefs,
} from "./hudRenderer";
import { helpTemplate } from "./tabTemplates";
import {
    renderControlsTab,
    renderDiagnosticsTab,
    renderDriveTab,
    renderInputTab,
    renderLessonsTab,
    type PauseTabsContext,
} from "./pauseTabs";
import { bindScrollbar, type ScrollbarBinding } from "./scrollbars";
import { renderSetup, selectScenario, type SetupContext, type SetupState } from "./setupPanel";
import { renderSettingsTab, type SettingsNotice, type SettingsTabContext } from "./settingsTab";
import { bindStaticEvents } from "./staticEvents";
import type { AppUICallbacks, PauseTab, UIUpdate } from "./types";

export type { AppUICallbacks, PauseTab, TouchAction, UIScenarioInfo, UIUpdate } from "./types";

const TAB_LABELS: Record<PauseTab, string> = {
    drive: "Drive",
    lessons: "Lessons",
    controls: "Controls",
    settings: "Settings",
    input: "Input test",
    diagnostics: "Diagnostics",
};

export class AppUI {
    startOpen = true;
    pauseOpen = false;
    helpOpen = false;
    telemetryOpen = false;
    private activeTab: PauseTab = "drive";
    private readonly setup: SetupState;
    private readonly dashboard: DashboardPresenter;
    private maxRpm = 9000;
    private readonly callbacks: AppUICallbacks;
    private settings: UserSettings;
    private readonly scenarios: ReadonlyArray<ScenarioDefinition>;
    private lastScenarioId = "";
    private lastInstructorSignature = "";
    private readonly telemetryState = { lastDraw: 0 };
    private readonly notice: SettingsNotice = { text: "", error: false };
    private readonly el: UiElements;
    private readonly scenarioRefs: ScenarioRefs;
    private readonly instructorRefs: InstructorRefs;
    private readonly telemetryRefs: TelemetryRefs;
    private readonly hudContext: HudContext;
    private readonly setupContext: SetupContext;
    private readonly pauseTabsContext: PauseTabsContext;
    private readonly settingsTabContext: SettingsTabContext;
    private readonly pauseScrollbar: ScrollbarBinding;
    private readonly scenarioScrollbar: ScrollbarBinding;

    constructor(
        root: HTMLElement,
        scenarios: ReadonlyArray<ScenarioDefinition>,
        settings: UserSettings,
        callbacks: AppUICallbacks,
    ) {
        this.scenarios = scenarios;
        this.settings = settings;
        this.callbacks = callbacks;
        this.setup = {
            tab: "car",
            selectedScenario: "endless",
            selectedCarId: getCar(settings.selectedCarId)?.id ?? DEFAULT_CAR_ID,
            selectedMapId: getMap(settings.selectedMapId)?.id ?? DEFAULT_MAP_ID,
        };
        root.innerHTML = appTemplate();
        const touchCapable =
            (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) ||
            (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0);
        root.classList.toggle("touch-capable", touchCapable);
        this.el = collectElements(root);
        this.dashboard = new DashboardPresenter(this.el.dashboardCanvas, {
            units: settings.units,
        });
        this.scenarioRefs = {
            title: this.el.scenarioTitle,
            description: this.el.scenarioDescription,
            status: this.el.scenarioStatus,
            message: this.el.scenarioMessage,
            progress: this.el.scenarioProgress,
            steps: this.el.scenarioSteps,
            elapsed: this.el.scenarioElapsed,
        };
        this.instructorRefs = {
            panel: queryElement(root, ".instructor-panel"),
            list: this.el.instructorList,
        };
        this.telemetryRefs = {
            canvas: this.el.telemetryCanvas,
            stats: this.el.telemetryStats,
            replayButton: this.el.telemetryReplayButton,
            speedValue: (kph) => this.speedValue(kph),
            getSpeedUnit: () => this.speedUnit,
            getMaxRpm: () => this.maxRpm,
        };
        this.hudContext = {
            root,
            hud: this.el.hud,
            cameraLabel: this.el.cameraLabel,
            statusLights: this.el.statusLights,
            warnings: this.el.warnings,
            prompt: this.el.prompt,
            liveStatus: this.el.liveStatus,
            speedValue: (kph) => this.speedValue(kph),
            getSpeedUnit: () => this.speedUnit,
            getBindingLabel: (action) => this.callbacks.getBindingLabel(action),
        };
        this.pauseScrollbar = bindScrollbar({
            track: this.el.customScrollbar,
            thumb: this.el.customScrollbarThumb,
            target: this.el.pauseMain,
            isOverlayHidden: () => Boolean(this.el.pauseOverlay.hidden),
        });
        this.scenarioScrollbar = bindScrollbar({
            track: this.el.scenarioScrollbar,
            thumb: this.el.scenarioScrollbarThumb,
            target: this.el.scenarioGrid,
            isOverlayHidden: () => Boolean(this.el.startOverlay.hidden),
        });
        this.setupContext = {
            root,
            scenarios,
            callbacks,
            setupSummary: this.el.setupSummary,
            state: this.setup,
            statsCache: new Map(),
            updateScenarioScrollbar: () => this.scenarioScrollbar.update(),
        };
        this.pauseTabsContext = {
            pauseContent: this.el.pauseContent,
            scenarios,
            callbacks,
            getLastScenarioId: () => this.lastScenarioId,
            closePause: () => this.closePause(),
            openHelp: () => this.openHelp(),
            showStart: () => this.showStart(),
            setScenarioSelection: (id) => this.setScenarioSelection(id),
        };
        this.settingsTabContext = {
            pauseContent: this.el.pauseContent,
            callbacks,
            getSettings: () => this.settings,
            notice: this.notice,
            setTelemetryVisible: (visible, notify) => this.setTelemetryVisible(visible, notify),
        };

        bindStaticEvents({
            root,
            callbacks,
            startOverlay: this.el.startOverlay,
            pauseOverlay: this.el.pauseOverlay,
            helpOverlay: this.el.helpOverlay,
            tabs: this.el.tabs,
            telemetryReplayButton: this.el.telemetryReplayButton,
            openPause: (tab) => this.openPause(tab),
            closePause: () => this.closePause(),
            openHelp: () => this.openHelp(),
            closeHelp: () => this.closeHelp(),
            setTelemetryVisible: (visible) => this.setTelemetryVisible(visible),
            onTabChange: (tab) => {
                this.activeTab = tab;
                this.renderPauseTab();
            },
            onSetupTabChange: (tab) => {
                this.setup.tab = tab;
                this.renderSetup();
            },
            getSelectedScenario: () => this.setup.selectedScenario,
        });
        this.renderSetup();
        this.renderHelp();
        this.setTelemetryVisible(settings.showTelemetry, false);
        this.updateSettings(settings);
    }

    updateSettings(settings: UserSettings): void {
        const previousCar = this.setup.selectedCarId;
        const previousMap = this.setup.selectedMapId;
        this.settings = settings;
        if (getCar(settings.selectedCarId)) this.setup.selectedCarId = settings.selectedCarId;
        if (getMap(settings.selectedMapId)) this.setup.selectedMapId = settings.selectedMapId;
        this.dashboard.setUnits(settings.units);
        this.applyInterfacePreferences();
        if (
            (previousCar !== this.setup.selectedCarId ||
                previousMap !== this.setup.selectedMapId) &&
            this.startOpen
        ) {
            this.renderSetup();
        }
        if (this.pauseOpen && this.activeTab === "settings") this.renderPauseTab();
    }

    private get speedUnit(): string {
        return this.settings.units === "imperial" ? "mph" : "km/h";
    }

    private speedValue(kph: number): number {
        return this.settings.units === "imperial" ? kph * 0.621371 : kph;
    }

    private applyInterfacePreferences(): void {
        const root = document.documentElement;
        root.dataset.reducedMotion = String(this.settings.reducedMotion);
        root.dataset.highContrast = String(this.settings.highContrast);
        root.dataset.colorblind = this.settings.colorblindMode;
        root.style.setProperty("--hud-scale", String(this.settings.hudScale));
    }

    setDashboardLimits(options: DashboardPresenterOptions): void {
        if (options.maxRpm) this.maxRpm = options.maxRpm;
        this.dashboard.setLimits(options);
    }

    setScenarioSelection(id: string): void {
        selectScenario(this.setupContext, id);
    }

    get selected(): string {
        return this.setup.selectedScenario;
    }

    setMapSelection(id: string): void {
        if (!getMap(id)) return;
        this.setup.selectedMapId = id;
        this.renderSetup();
    }

    showStart(): void {
        this.startOpen = true;
        this.el.startOverlay.hidden = false;
        this.el.hud.classList.add("hud-hidden");
        document.exitPointerLock?.();
        requestAnimationFrame(() => this.scenarioScrollbar.update());
    }

    hideStart(): void {
        this.startOpen = false;
        this.el.startOverlay.hidden = true;
        this.el.hud.classList.remove("hud-hidden");
        (document.activeElement as HTMLElement | null)?.blur();
    }

    openPause(tab: PauseTab = "drive"): void {
        if (this.startOpen) return;
        this.closeHelp();
        this.activeTab = tab;
        this.pauseOpen = true;
        this.el.pauseOverlay.hidden = false;
        this.el.hud.classList.add("hud-dimmed");
        this.renderPauseTab();
        document.exitPointerLock?.();
        (document.activeElement as HTMLElement | null)?.blur();
    }

    closePause(): void {
        this.pauseOpen = false;
        this.el.pauseOverlay.hidden = true;
        this.el.hud.classList.remove("hud-dimmed");
        (document.activeElement as HTMLElement | null)?.blur();
    }

    togglePause(): void {
        if (this.startOpen) return;
        if (this.pauseOpen) this.closePause();
        else this.openPause("drive");
    }

    openHelp(): void {
        this.closePause();
        this.helpOpen = true;
        this.el.helpOverlay.hidden = false;
        this.el.hud.classList.add("hud-dimmed");
        this.renderHelp();
        document.exitPointerLock?.();
    }

    closeHelp(): void {
        this.helpOpen = false;
        this.el.helpOverlay.hidden = true;
        if (!this.pauseOpen) this.el.hud.classList.remove("hud-dimmed");
    }

    toggleHelp(): void {
        if (this.helpOpen) this.closeHelp();
        else this.openHelp();
    }

    setTelemetryVisible(visible: boolean, notify = true): void {
        this.telemetryOpen = visible;
        this.el.telemetryPanel.hidden = !visible;
        if (notify) this.callbacks.onSettings({ showTelemetry: visible });
    }

    toggleTelemetry(): void {
        this.setTelemetryVisible(!this.telemetryOpen);
    }

    handleEscape(): void {
        if (this.helpOpen) {
            this.closeHelp();
            return;
        }
        if (this.startOpen) return;
        this.togglePause();
    }

    showToast(message: string, kind: "info" | "warning" | "success" = "info"): void {
        for (const existing of this.el.toastStack.querySelectorAll(".toast")) {
            if (existing.textContent === message) existing.remove();
        }
        const toast = document.createElement("div");
        toast.className = `toast toast-${kind}`;
        toast.textContent = message;
        this.el.toastStack.append(toast);
        while (this.el.toastStack.childElementCount > 3)
            this.el.toastStack.firstElementChild?.remove();
        window.setTimeout(() => toast.remove(), 2600);
    }

    update(data: UIUpdate): void {
        if (!this.startOpen) {
            if (data.cameraLabel !== "Exterior")
                this.dashboard.draw(data.state, data.state.shifterGrabbed);
            this.lastScenarioId = renderScenario(
                data.scenario,
                this.scenarioRefs,
                this.lastScenarioId,
            );
            renderHud(data, this.hudContext, this.settings, this.maxRpm);
            this.lastInstructorSignature = renderInstructor(
                data,
                this.instructorRefs,
                this.lastInstructorSignature,
            );
            if (this.telemetryOpen) renderTelemetry(data, this.telemetryRefs, this.telemetryState);
            if (this.pauseOpen) renderPauseDynamic(data, this.el.pauseContent, this.activeTab);
        }
        this.el.telemetryReplayButton.textContent = data.replaying
            ? "Stop replay"
            : "Replay last 20 s";
    }

    private renderSetup(): void {
        renderSetup(this.setupContext);
    }

    private renderPauseTab(): void {
        if (!this.pauseOpen) return;
        this.el.tabs.innerHTML = (Object.keys(TAB_LABELS) as PauseTab[])
            .map(
                (tab) =>
                    `<button class="pause-tab ${tab === this.activeTab ? "active" : ""}" data-tab="${tab}">${TAB_LABELS[tab]}</button>`,
            )
            .join("");

        if (this.activeTab === "drive") renderDriveTab(this.pauseTabsContext);
        else if (this.activeTab === "lessons") renderLessonsTab(this.pauseTabsContext);
        else if (this.activeTab === "controls") renderControlsTab(this.pauseTabsContext);
        else if (this.activeTab === "settings") renderSettingsTab(this.settingsTabContext);
        else if (this.activeTab === "input") renderInputTab(this.pauseTabsContext);
        else renderDiagnosticsTab(this.pauseTabsContext);
        requestAnimationFrame(() => this.pauseScrollbar.update());
    }

    private renderHelp(): void {
        const bindings = INPUT_ACTIONS.map(
            (action) =>
                `<li><span>${ACTION_LABELS[action]}</span><b>${this.callbacks.getBindingLabel(action)}</b></li>`,
        ).join("");
        this.el.helpContent.innerHTML = helpTemplate(bindings);
    }
}
