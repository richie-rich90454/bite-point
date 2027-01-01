import type { InputAction } from "../input/bindings";
import type { SettingControl, SettingsSection } from "./settingsSchema";

export function driveTabTemplate(binding: (action: InputAction) => string): string {
    return `
      <div class="content-heading">
        <div>
          <div class="panel-label">Session</div>
          <h3>Ready when you are</h3>
        </div>
        <button class="button primary" data-ui="resume">Resume driving</button>
      </div>
      <div class="pause-grid">
        <div class="pause-card">
          <div class="panel-label">Current session</div>
          <div class="pause-scenario-title"></div>
          <div class="pause-scenario-description"></div>
          <div class="button-row">
            <button class="button secondary" data-ui="restart">Restart session</button>
            <button class="button ghost" data-ui="recovery">Recover vehicle</button>
            <button class="button ghost" data-ui="garage">Change car or map</button>
          </div>
        </div>
        <div class="pause-card">
          <div class="panel-label">Cheat sheet</div>
          <ul class="shortcut-list">
            <li><span>Clutch</span><b>${binding("clutchDepress")} / ${binding("clutchRelease")}</b></li>
            <li><span>Gear lever</span><b>${binding("grabLever")} + arrows</b></li>
            <li><span>Handbrake</span><b>${binding("handbrake")}</b></li>
            <li><span>Camera</span><b>${binding("camera")}</b></li>
            <li><span>Telemetry</span><b>${binding("telemetry")}</b></li>
          </ul>
        </div>
      </div>
      <div class="button-row top-gap">
        <button class="button secondary" data-ui="camera">Cycle camera</button>
        <button class="button ghost" data-ui="help">Open driver's handbook</button>
      </div>
    `;
}

export function lessonsTabTemplate(): string {
    return `
      <div class="content-heading">
        <div>
          <div class="panel-label">Training program</div>
          <h3>Choose a lesson</h3>
        </div>
      </div>
      <div class="lesson-list"></div>
    `;
}

export function lessonCardTemplate(): string {
    return `
        <div>
          <div class="lesson-title"></div>
          <div class="lesson-description"></div>
        </div>
        <button class="button secondary">Start</button>
      `;
}

export function controlsTabTemplate(): string {
    return `
      <div class="content-heading">
        <div>
          <div class="panel-label">Keyboard</div>
          <h3>Bindings</h3>
          <p class="muted">Default bindings use physical key codes, so WASD stays in the same place on every layout. Click a binding to replace it.</p>
        </div>
        <button class="button ghost" data-ui="reset-bindings">Reset defaults</button>
      </div>
      <div class="binding-list"></div>
      <div class="rebind-status"></div>
      <p class="fine-print">Escape cancels a rebind. Duplicate bindings are rejected so two actions cannot fight over one key.</p>
    `;
}

export function inputTabTemplate(): string {
    return `
      <div class="content-heading">
        <div>
          <div class="panel-label">Input tester</div>
          <h3>Every key, live</h3>
          <p class="muted">Press keys to verify your keyboard. If several keys held at once disappear, your keyboard's rollover limit is the cause.</p>
        </div>
      </div>
      <div class="input-live-grid">
        <div class="pause-card">
          <div class="panel-label">Held keys</div>
          <div class="held-keys">None</div>
          <div class="panel-label top-gap">Held actions</div>
          <div class="held-actions">None</div>
        </div>
        <div class="pause-card">
          <div class="panel-label">Gamepad / wheel</div>
          <div class="gamepad-info">No controller detected.</div>
        </div>
      </div>
      <p class="fine-print">Keyboard bindings use physical key codes. Axis calibration includes a deadzone and response curves for analog hardware.</p>
    `;
}

export function diagnosticsTabTemplate(): string {
    return `
      <div class="content-heading">
        <div>
          <div class="panel-label">Diagnostics</div>
          <h3>Measured, not guessed</h3>
        </div>
      </div>
      <div class="diagnostics-grid"></div>
    `;
}

export function helpTemplate(bindings: string): string {
    return `
      <div class="help-columns">
        <div>
          <div class="panel-label">Driving controls</div>
          <ul class="shortcut-list">${bindings}</ul>
        </div>
        <div>
          <div class="panel-label">The H-pattern</div>
          <div class="h-pattern-help">
            <div><b>1</b><span>left, forward</span><b>2</b><span>left, rear</span></div>
            <div><b>3</b><span>center, forward</span><b>4</b><span>center, rear</span></div>
            <div><b>5</b><span>right, forward</span><b>6</b><span>right, rear</span></div>
          </div>
          <ol class="help-steps">
            <li>Press Enter to grab the lever. The HUD highlights it.</li>
            <li>Use one arrow key per segment. Neutral is the horizontal corridor.</li>
            <li>Press Enter to release and attempt engagement.</li>
            <li>The synchronizer and reverse lockout decide whether the gear engages.</li>
          </ol>
          <div class="panel-label">Moving off</div>
          <p class="help-copy">Press Z to depress the clutch, select first, then release X slowly. At the bite point the car begins to creep. Add a little throttle, hold the bite, then release fully. Too fast a release stalls the engine; too much throttle while slipping heats the clutch.</p>
          <div class="panel-label">Hill start</div>
          <p class="help-copy">Hold the foot brake or handbrake. Bring the clutch to its bite point until you feel the drivetrain load, then release the brake and add throttle. The simulation has no hidden anti-rollback assist: gravity is real.</p>
          <p class="fine-print">Window focus loss releases the throttle and brake, depresses the clutch and applies the handbrake. The simulation pauses when the tab is hidden.</p>
        </div>
      </div>
    `;
}

export function settingsTabTemplate(nav: string, body: string): string {
    return `
      <div class="content-heading">
        <div>
          <div class="panel-label">Preferences</div>
          <h3>Settings</h3>
          <p class="muted">Changes save as you make them. Each section can be reset on its own.</p>
        </div>
      </div>
      <nav class="settings-nav" aria-label="Settings sections">${nav}</nav>
      <div class="settings-grid">${body}</div>
      <p class="settings-status" data-settings-status role="status" aria-live="polite"></p>
    `;
}

export function settingsSectionTemplate(
    section: SettingsSection,
    body: string,
    reset: string,
): string {
    return `<fieldset class="settings-section" id="settings-${section.id}">
      <legend>${section.title}</legend>
      ${reset}
      <div class="settings-section-body">${body}</div>
    </fieldset>`;
}

export function settingsResetTemplate(section: SettingsSection): string {
    return `<div class="section-toolbar"><button type="button" class="button ghost button-small" data-reset-section="${section.id}" aria-label="Reset ${section.title.toLowerCase()} settings">Reset section</button></div>`;
}

export function settingRowTemplate(control: SettingControl, value: unknown): string {
    const id = `setting-${control.key}`;
    const helpId = `${id}-help`;
    if (control.kind === "range") {
        const numeric = typeof value === "number" ? value : control.min;
        return `<div class="setting-row">
        <div class="setting-copy">
          <label for="${id}">${control.label}</label>
          <p class="setting-help" id="${helpId}">${control.help}</p>
        </div>
        <div class="setting-control">
          <input id="${id}" type="range" min="${control.min}" max="${control.max}" step="${control.step}" value="${numeric}" data-setting="${control.key}" aria-describedby="${helpId}">
          <span class="setting-value"><b>${control.format(numeric)}</b> <span class="setting-unit">${control.unit}</span></span>
        </div>
      </div>`;
    }
    if (control.kind === "toggle") {
        return `<div class="setting-row">
        <div class="setting-copy">
          <label for="${id}">${control.label}</label>
          <p class="setting-help" id="${helpId}">${control.help}</p>
        </div>
        <div class="setting-control setting-control-toggle">
          <input id="${id}" type="checkbox" ${value === true ? "checked" : ""} data-setting="${control.key}" aria-describedby="${helpId}">
        </div>
      </div>`;
    }
    const current = String(value ?? "");
    const options = control.options
        .map(
            (option) =>
                `<option value="${option.value}" ${option.value === current ? "selected" : ""}>${option.label}</option>`,
        )
        .join("");
    return `<div class="setting-row">
        <div class="setting-copy">
          <label for="${id}">${control.label}</label>
          <p class="setting-help" id="${helpId}">${control.help}</p>
        </div>
        <div class="setting-control">
          <select id="${id}" data-setting="${control.key}" aria-describedby="${helpId}">${options}</select>
        </div>
      </div>`;
}

export function settingsBindingsTemplate(): string {
    return `<div class="settings-subsection settings-bindings">
      <h4 class="settings-subtitle">Keyboard bindings</h4>
      <p class="setting-help" id="settings-bindings-help">Default bindings use physical key codes, so WASD stays in the same place on every layout. Activate a binding to replace it.</p>
      <div class="binding-list" aria-describedby="settings-bindings-help"></div>
      <div class="rebind-status" role="status" aria-live="polite"></div>
      <div class="button-row">
        <button type="button" class="button ghost button-small" data-ui="reset-bindings">Reset bindings</button>
      </div>
    </div>`;
}

export function settingsDataTemplate(): string {
    return `<div class="settings-subsection">
      <h4 class="settings-subtitle">Configuration file</h4>
      <p class="setting-help">Export your settings as JSON, import a saved file, or return every section to its defaults.</p>
      <div class="button-row">
        <button type="button" class="button secondary" data-ui="export-settings">Export settings</button>
        <button type="button" class="button secondary" data-ui="import-settings">Import settings</button>
        <button type="button" class="button ghost" data-ui="reset-all">Reset all</button>
      </div>
      <input type="file" accept="application/json,.json" hidden data-settings-import>
    </div>`;
}
