import type { UserSettings } from "../settings/SettingsRepository";

export type SettingKey = Exclude<keyof UserSettings, "version" | "bindings">;

export interface SettingOption {
    value: string;
    label: string;
}

export type SettingControl =
    | {
          key: SettingKey;
          label: string;
          help: string;
          kind: "range";
          min: number;
          max: number;
          step: number;
          unit: string;
          format: (value: number) => string;
      }
    | { key: SettingKey; label: string; help: string; kind: "toggle" }
    | {
          key: SettingKey;
          label: string;
          help: string;
          kind: "select";
          options: ReadonlyArray<SettingOption>;
      };

export type SettingsSectionId =
    | "graphics"
    | "audio"
    | "controls"
    | "driving"
    | "interface"
    | "data";

export interface SettingsSection {
    id: SettingsSectionId;
    title: string;
    controls: ReadonlyArray<SettingControl>;
}

const percent = (value: number): string => `${Math.round(value * 100)}`;

export const SETTINGS_SECTIONS: ReadonlyArray<SettingsSection> = [
    {
        id: "graphics",
        title: "Graphics",
        controls: [
            {
                key: "quality",
                label: "Quality preset",
                help: "Balances shadows, resolution and anti-aliasing. Changing it updates render scale and shadows too.",
                kind: "select",
                options: [
                    { value: "low", label: "Low" },
                    { value: "medium", label: "Medium" },
                    { value: "high", label: "High" },
                ],
            },
            {
                key: "renderScale",
                label: "Render scale",
                help: "Internal resolution multiplier. Lower values improve frame rate on slower GPUs.",
                kind: "range",
                min: 0.5,
                max: 1.5,
                step: 0.05,
                unit: "×",
                format: (value) => value.toFixed(2),
            },
            {
                key: "drawDistance",
                label: "Draw distance",
                help: "How far the scene is rendered before detail fades out.",
                kind: "range",
                min: 0.5,
                max: 2,
                step: 0.05,
                unit: "×",
                format: (value) => value.toFixed(2),
            },
            {
                key: "shadows",
                label: "Shadows",
                help: "Cast shadows from the car and trackside objects.",
                kind: "toggle",
            },
            {
                key: "textureQuality",
                label: "Texture quality",
                help: "Surface detail for asphalt, paint and the cockpit.",
                kind: "select",
                options: [
                    { value: "low", label: "Low" },
                    { value: "medium", label: "Medium" },
                    { value: "high", label: "High" },
                ],
            },
            {
                key: "motionBlur",
                label: "Motion blur",
                help: "Adds speed blur at the frame edges. Off is the clearest option.",
                kind: "toggle",
            },
            {
                key: "bloom",
                label: "Bloom",
                help: "Soft highlight glow around bright surfaces.",
                kind: "toggle",
            },
            {
                key: "fovDegrees",
                label: "Field of view",
                help: "Cockpit camera field of view in degrees.",
                kind: "range",
                min: 45,
                max: 95,
                step: 1,
                unit: "°",
                format: (value) => String(Math.round(value)),
            },
            {
                key: "cameraShake",
                label: "Camera shake",
                help: "Cabin movement from engine vibration and road surface.",
                kind: "range",
                min: 0,
                max: 1,
                step: 0.05,
                unit: "%",
                format: percent,
            },
            {
                key: "showFps",
                label: "Show frame rate",
                help: "Display the live frame rate in the driving HUD.",
                kind: "toggle",
            },
        ],
    },
    {
        id: "audio",
        title: "Audio",
        controls: [
            {
                key: "masterVolume",
                label: "Master volume",
                help: "Overall output level for every channel.",
                kind: "range",
                min: 0,
                max: 1,
                step: 0.05,
                unit: "%",
                format: percent,
            },
            {
                key: "audioEnabled",
                label: "Sound output",
                help: "Mute or unmute the whole simulation.",
                kind: "toggle",
            },
            {
                key: "engineVolume",
                label: "Engine",
                help: "Engine and exhaust level.",
                kind: "range",
                min: 0,
                max: 1,
                step: 0.05,
                unit: "%",
                format: percent,
            },
            {
                key: "tireVolume",
                label: "Tires",
                help: "Road roar and tire scrub level.",
                kind: "range",
                min: 0,
                max: 1,
                step: 0.05,
                unit: "%",
                format: percent,
            },
            {
                key: "windVolume",
                label: "Wind",
                help: "Airflow noise that rises with speed.",
                kind: "range",
                min: 0,
                max: 1,
                step: 0.05,
                unit: "%",
                format: percent,
            },
            {
                key: "uiVolume",
                label: "Interface",
                help: "Clicks, confirmations and instructor cues.",
                kind: "range",
                min: 0,
                max: 1,
                step: 0.05,
                unit: "%",
                format: percent,
            },
            {
                key: "muteOnFocusLoss",
                label: "Mute on focus loss",
                help: "Silence the simulation when the window loses focus.",
                kind: "toggle",
            },
        ],
    },
    {
        id: "controls",
        title: "Controls",
        controls: [
            {
                key: "gamepadEnabled",
                label: "Gamepad and wheel",
                help: "Accept input from connected controllers and racing wheels.",
                kind: "toggle",
            },
            {
                key: "clutchAxis",
                label: "Clutch axis",
                help: "Choose how an analog clutch is read from your wheel or pad.",
                kind: "select",
                options: [
                    { value: "auto", label: "Automatic" },
                    { value: "leftTrigger", label: "Left trigger" },
                    { value: "rightTrigger", label: "Right trigger" },
                    { value: "separate", label: "Separate pedal" },
                ],
            },
            {
                key: "steeringDeadzone",
                label: "Steering deadzone",
                help: "Ignore small steering movements at the center.",
                kind: "range",
                min: 0,
                max: 0.3,
                step: 0.01,
                unit: "%",
                format: percent,
            },
            {
                key: "throttleDeadzone",
                label: "Throttle deadzone",
                help: "Ignore small throttle movements at rest.",
                kind: "range",
                min: 0,
                max: 0.3,
                step: 0.01,
                unit: "%",
                format: percent,
            },
            {
                key: "brakeDeadzone",
                label: "Brake deadzone",
                help: "Ignore small brake movements at rest.",
                kind: "range",
                min: 0,
                max: 0.3,
                step: 0.01,
                unit: "%",
                format: percent,
            },
            {
                key: "quickSelectMode",
                label: "Quick-select gears 1–6",
                help: "Accessibility option. It still obeys clutch and reverse-lockout rules.",
                kind: "toggle",
            },
        ],
    },
    {
        id: "driving",
        title: "Driving",
        controls: [
            {
                key: "units",
                label: "Units",
                help: "Speed and distance units used by the interface.",
                kind: "select",
                options: [
                    { value: "metric", label: "Metric (km/h)" },
                    { value: "imperial", label: "Imperial (mph)" },
                ],
            },
            {
                key: "hudScale",
                label: "HUD scale",
                help: "Size of the driving instruments on screen.",
                kind: "range",
                min: 0.75,
                max: 1.5,
                step: 0.05,
                unit: "×",
                format: (value) => value.toFixed(2),
            },
            {
                key: "handlingMode",
                label: "Handling model",
                help: "Arcade keeps the forgiving grip model. Simulation adds per-wheel load transfer, combined slip and a friction circle.",
                kind: "select",
                options: [
                    { value: "arcade", label: "Arcade" },
                    { value: "simulation", label: "Simulation" },
                ],
            },
            {
                key: "instructorEnabled",
                label: "Driving instructor",
                help: "Show coaching messages while you drive.",
                kind: "toggle",
            },
            {
                key: "absAssist",
                label: "Anti-lock brakes",
                help: "Simulation mode only. Releases brake pressure to stop the wheels locking under hard braking.",
                kind: "toggle",
            },
            {
                key: "tractionControl",
                label: "Traction control",
                help: "Simulation mode only. Trims engine torque when the driven wheels start to spin.",
                kind: "toggle",
            },
            {
                key: "antiStallAssist",
                label: "Extra stall assist",
                help: "Adds a small throttle kick when the engine drops below idle speed.",
                kind: "toggle",
            },
            {
                key: "autoClutch",
                label: "Automatic clutch",
                help: "Handles launches and gear changes without the clutch keys. You can still shift manually.",
                kind: "toggle",
            },
            {
                key: "stabilityAssist",
                label: "Stability assist",
                help: "Damps sideways slides at speed so the car stays predictable.",
                kind: "toggle",
            },
            {
                key: "speedLimiterEnabled",
                label: "Speed limiter",
                help: "Cap top speed at 500 km/h. Off by default so the full range stays open.",
                kind: "toggle",
            },
        ],
    },
    {
        id: "interface",
        title: "Interface",
        controls: [
            {
                key: "colorblindMode",
                label: "Colorblind mode",
                help: "Adjusts status colors for common color-vision deficiencies.",
                kind: "select",
                options: [
                    { value: "none", label: "None" },
                    { value: "protanopia", label: "Protanopia" },
                    { value: "deuteranopia", label: "Deuteranopia" },
                    { value: "tritanopia", label: "Tritanopia" },
                ],
            },
            {
                key: "reducedMotion",
                label: "Reduced motion",
                help: "Remove transitions and decorative animation.",
                kind: "toggle",
            },
            {
                key: "highContrast",
                label: "High contrast",
                help: "Strengthen borders and text contrast.",
                kind: "toggle",
            },
            {
                key: "showDiagnostics",
                label: "Diagnostics chip",
                help: "Show frame rate, physics steps and CPU cost in the HUD.",
                kind: "toggle",
            },
            {
                key: "showTelemetry",
                label: "Telemetry panel",
                help: "Open the live telemetry panel when a session starts.",
                kind: "toggle",
            },
        ],
    },
    { id: "data", title: "Data", controls: [] },
];

export function findSettingControl(key: string): SettingControl | undefined {
    for (const section of SETTINGS_SECTIONS) {
        const control = section.controls.find((item) => item.key === key);
        if (control) return control;
    }
    return undefined;
}
