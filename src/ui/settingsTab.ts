import {
    DEFAULT_SETTINGS,
    exportSettings,
    importSettings,
    type UserSettings,
} from "../settings/SettingsRepository";
import {
    SETTINGS_SECTIONS,
    findSettingControl,
    type SettingKey,
    type SettingsSection,
} from "./settingsSchema";
import {
    settingRowTemplate,
    settingsBindingsTemplate,
    settingsDataTemplate,
    settingsResetTemplate,
    settingsSectionTemplate,
    settingsTabTemplate,
} from "./tabTemplates";
import { populateBindingList } from "./pauseTabs";
import type { AppUICallbacks } from "./types";

export interface SettingsNotice {
    text: string;
    error: boolean;
}

export interface SettingsTabContext {
    pauseContent: HTMLElement;
    callbacks: AppUICallbacks;
    getSettings(): UserSettings;
    notice: SettingsNotice;
    setTelemetryVisible(visible: boolean, notify?: boolean): void;
}

export function renderSettingsTab(ctx: SettingsTabContext): void {
    const nav = SETTINGS_SECTIONS.map(
        (section) =>
            `<button type="button" class="settings-nav-button" data-section-target="${section.id}">${section.title}</button>`,
    ).join("");
    const body = SETTINGS_SECTIONS.map((section) =>
        renderSettingsSection(section, ctx.getSettings()),
    ).join("");
    ctx.pauseContent.innerHTML = settingsTabTemplate(nav, body);
    bindSettingsEvents(ctx);
    renderSettingsNotice(ctx);
}

function renderSettingsSection(section: SettingsSection, settings: UserSettings): string {
    const controls = section.controls
        .map((control) => settingRowTemplate(control, settings[control.key]))
        .join("");
    const reset = section.id === "data" ? "" : settingsResetTemplate(section);
    const bindings = section.id === "controls" ? settingsBindingsTemplate() : "";
    const data = section.id === "data" ? settingsDataTemplate() : "";
    return settingsSectionTemplate(section, `${controls}${bindings}${data}`, reset);
}

function bindSettingsEvents(ctx: SettingsTabContext): void {
    const content = ctx.pauseContent;
    content
        .querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-setting]")
        .forEach((input) => {
            const key = input.dataset.setting as SettingKey;
            const control = findSettingControl(key);
            if (input instanceof HTMLInputElement && input.type === "range") {
                const display = input.parentElement?.querySelector<HTMLElement>(".setting-value b");
                input.addEventListener("input", () => {
                    if (display && control?.kind === "range")
                        display.textContent = control.format(Number(input.value));
                });
            }
            input.addEventListener("change", () => {
                const value: unknown =
                    input instanceof HTMLInputElement && input.type === "checkbox"
                        ? input.checked
                        : input instanceof HTMLInputElement && input.type === "range"
                          ? Number(input.value)
                          : input.value;
                ctx.callbacks.onSettings({ [key]: value } as Partial<UserSettings>);
                if (key === "showTelemetry") ctx.setTelemetryVisible(Boolean(value), false);
            });
        });

    content.querySelectorAll<HTMLButtonElement>("[data-section-target]").forEach((button) => {
        button.addEventListener("click", () => {
            const target = document.getElementById(`settings-${button.dataset.sectionTarget}`);
            target?.scrollIntoView({
                block: "start",
                behavior: ctx.getSettings().reducedMotion ? "auto" : "smooth",
            });
            content
                .querySelectorAll("[data-section-target]")
                .forEach((item) => item.removeAttribute("aria-current"));
            button.setAttribute("aria-current", "true");
        });
    });

    content.querySelectorAll<HTMLButtonElement>("[data-reset-section]").forEach((button) => {
        button.addEventListener("click", () => {
            const section = SETTINGS_SECTIONS.find(
                (item) => item.id === button.dataset.resetSection,
            );
            if (!section) return;
            ctx.notice.text = `${section.title} reset to defaults.`;
            ctx.notice.error = false;
            if (section.id === "controls") ctx.callbacks.onResetBindings();
            if (section.controls.length > 0) {
                const partial: Record<string, unknown> = {};
                for (const control of section.controls)
                    partial[control.key] = DEFAULT_SETTINGS[control.key];
                applySettingsDefaults(ctx, partial as Partial<UserSettings>);
            }
            renderSettingsNotice(ctx);
        });
    });

    const bindingList = content.querySelector<HTMLElement>(".settings-bindings .binding-list");
    const bindingStatus = content.querySelector<HTMLElement>(".settings-bindings .rebind-status");
    if (bindingList)
        populateBindingList(bindingList, bindingStatus, ctx.callbacks, () =>
            renderSettingsTab(ctx),
        );

    content.querySelector('[data-ui="reset-bindings"]')?.addEventListener("click", () => {
        ctx.callbacks.onResetBindings();
        renderSettingsTab(ctx);
    });
    content
        .querySelector('[data-ui="export-settings"]')
        ?.addEventListener("click", () => exportSettingsFile(ctx));
    content
        .querySelector('[data-ui="import-settings"]')
        ?.addEventListener("click", () =>
            content.querySelector<HTMLInputElement>("[data-settings-import]")?.click(),
        );
    content
        .querySelector<HTMLInputElement>("[data-settings-import]")
        ?.addEventListener("change", (event) => importSettingsFile(ctx, event));
    content.querySelector('[data-ui="reset-all"]')?.addEventListener("click", () => {
        ctx.notice.text = "All settings reset to defaults.";
        ctx.notice.error = false;
        applySettingsDefaults(ctx, { ...DEFAULT_SETTINGS } as Partial<UserSettings>);
        renderSettingsNotice(ctx);
    });
}

function applySettingsDefaults(ctx: SettingsTabContext, partial: Partial<UserSettings>): void {
    const rest = { ...partial };
    if (rest.quality !== undefined) {
        ctx.callbacks.onSettings({ quality: rest.quality });
        delete rest.quality;
    }
    ctx.callbacks.onSettings(rest);
}

function exportSettingsFile(ctx: SettingsTabContext): void {
    const blob = new Blob([exportSettings(ctx.getSettings())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "bite-point-settings.json";
    anchor.click();
    URL.revokeObjectURL(url);
    ctx.notice.text = "Settings exported.";
    ctx.notice.error = false;
    renderSettingsNotice(ctx);
}

function importSettingsFile(ctx: SettingsTabContext, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    void file.text().then((text) => {
        try {
            const imported = importSettings(text);
            ctx.notice.text = "Settings imported.";
            ctx.notice.error = false;
            ctx.callbacks.onSettings(imported);
        } catch {
            ctx.notice.text = "That file is not a valid settings export.";
            ctx.notice.error = true;
            renderSettingsNotice(ctx);
        } finally {
            input.value = "";
        }
    });
}

function renderSettingsNotice(ctx: SettingsTabContext): void {
    const element = ctx.pauseContent.querySelector<HTMLElement>("[data-settings-status]");
    if (!element) return;
    element.textContent = ctx.notice.text;
    element.classList.toggle("error", ctx.notice.error);
}
