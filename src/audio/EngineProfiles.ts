export interface HarmonicSpec {
    ratio: number;
    level: number;
    type: OscillatorType;
}

export interface MotorSpec {
    base: number;
    speed: number;
    load: number;
    level: number;
    harmonic: number;
    whineBase: number;
    whineSpeed: number;
    whineLoad: number;
    whineLevel: number;
}

export interface Profile {
    usesStarter: boolean;
    /** Firing events per revolution. Null means no combustion engine (electric). */
    firingPerRev: number | null;
    harmonics: HarmonicSpec[];
    gain: { idle: number; load: number };
    lowpass: { base: number; rpm: number; load: number; max: number };
    intake: { frequency: number; q: number; idle: number; load: number; rpm: number } | null;
    exhaust: { frequency: number; q: number; idle: number; load: number } | null;
    whistle: { base: number; rpm: number; span: number; load: number; minRpm: number } | null;
    motor: MotorSpec | null;
}

const h = (ratio: number, level: number, type: OscillatorType): HarmonicSpec => ({
    ratio,
    level,
    type,
});

interface CombustionOptions {
    lowpassRpm?: number;
    lowpassLoad?: number;
    intake?: { frequency: number; q: number; idle: number; load: number; rpm: number } | null;
    exhaust?: { frequency: number; q: number; idle: number; load: number } | null;
    whistle?: { base: number; rpm: number; span: number; load: number; minRpm: number } | null;
    motor?: MotorSpec | null;
}

const combustion = (
    firingPerRev: number,
    harmonics: HarmonicSpec[],
    idle: number,
    load: number,
    base: number,
    max: number,
    options: CombustionOptions = {},
): Profile => ({
    usesStarter: true,
    firingPerRev,
    harmonics,
    gain: { idle, load },
    lowpass: {
        base,
        rpm: options.lowpassRpm ?? 0.55,
        load: options.lowpassLoad ?? 1700,
        max,
    },
    intake: options.intake ?? {
        frequency: 560,
        q: 1.3,
        idle: 0.0008,
        load: 0.055,
        rpm: 0.13,
    },
    exhaust: options.exhaust ?? { frequency: 260, q: 1.1, idle: 0.001, load: 0.06 },
    whistle: options.whistle ?? null,
    motor: options.motor ?? null,
});

export const ENGINE_PROFILES: Record<string, Profile> = {
    na: combustion(
        2,
        [
            h(1, 0.42, "sawtooth"),
            h(2, 0.26, "triangle"),
            h(3, 0.15, "sawtooth"),
            h(4, 0.09, "sine"),
            h(5, 0.06, "triangle"),
            h(6, 0.035, "sawtooth"),
        ],
        0.045,
        0.26,
        420,
        6200,
    ),
    turbo: combustion(
        2,
        [
            h(1, 0.38, "sawtooth"),
            h(2, 0.24, "sawtooth"),
            h(3, 0.16, "triangle"),
            h(4, 0.1, "sawtooth"),
            h(5, 0.06, "sine"),
            h(6, 0.04, "triangle"),
        ],
        0.04,
        0.26,
        520,
        7800,
        {
            whistle: { base: 1600, rpm: 0.62, span: 2400, load: 0.085, minRpm: 1700 },
        },
    ),
    hybrid: combustion(
        4,
        [
            h(1, 0.36, "triangle"),
            h(2, 0.24, "sawtooth"),
            h(3, 0.16, "sine"),
            h(4, 0.1, "triangle"),
            h(5, 0.06, "sawtooth"),
            h(6, 0.04, "sine"),
        ],
        0.03,
        0.2,
        460,
        6800,
        {
            motor: {
                base: 225,
                speed: 27,
                load: 0.045,
                level: 0.065,
                harmonic: 2.02,
                whineBase: 1050,
                whineSpeed: 64,
                whineLoad: 0.018,
                whineLevel: 0.028,
            },
        },
    ),
    electric: {
        usesStarter: false,
        firingPerRev: null,
        harmonics: [],
        gain: { idle: 0, load: 0 },
        lowpass: { base: 900, rpm: 0, load: 0, max: 9000 },
        intake: null,
        exhaust: null,
        whistle: null,
        motor: {
            base: 240,
            speed: 31,
            load: 0.055,
            level: 0.105,
            harmonic: 2.03,
            whineBase: 1350,
            whineSpeed: 78,
            whineLoad: 0.026,
            whineLevel: 0.046,
        },
    },
    "commuter-inline-four": combustion(
        2,
        [
            h(1, 0.42, "triangle"),
            h(2, 0.28, "sine"),
            h(3, 0.14, "triangle"),
            h(4, 0.1, "sine"),
            h(5, 0.04, "sawtooth"),
            h(6, 0.03, "sine"),
        ],
        0.032,
        0.16,
        360,
        4800,
    ),
    "sedan-inline-four": combustion(
        2,
        [
            h(1, 0.38, "sawtooth"),
            h(2, 0.26, "triangle"),
            h(3, 0.16, "sine"),
            h(4, 0.1, "sawtooth"),
            h(5, 0.05, "triangle"),
            h(6, 0.03, "sine"),
        ],
        0.03,
        0.18,
        420,
        5400,
    ),
    "hot-hatch-turbo-four": combustion(
        2,
        [
            h(1, 0.4, "sawtooth"),
            h(2, 0.24, "triangle"),
            h(3, 0.18, "sawtooth"),
            h(4, 0.1, "square"),
            h(5, 0.07, "triangle"),
            h(6, 0.05, "sine"),
        ],
        0.04,
        0.24,
        560,
        7400,
        {
            whistle: { base: 1500, rpm: 0.58, span: 2600, load: 0.1, minRpm: 1600 },
        },
    ),
    "rally-turbo-four": combustion(
        2,
        [
            h(1, 0.34, "square"),
            h(2, 0.3, "sawtooth"),
            h(3, 0.18, "sawtooth"),
            h(4, 0.1, "triangle"),
            h(5, 0.05, "square"),
            h(6, 0.04, "sawtooth"),
        ],
        0.04,
        0.26,
        540,
        7600,
        {
            exhaust: { frequency: 320, q: 1.2, idle: 0.001, load: 0.085 },
            whistle: { base: 1150, rpm: 0.48, span: 3000, load: 0.12, minRpm: 1400 },
        },
    ),
    "muscle-cross-plane-v8": combustion(
        4,
        [
            h(1, 0.42, "sawtooth"),
            h(2, 0.3, "triangle"),
            h(3, 0.14, "sawtooth"),
            h(4, 0.12, "sine"),
            h(5, 0.06, "triangle"),
            h(6, 0.04, "sawtooth"),
        ],
        0.05,
        0.3,
        320,
        5600,
        {
            exhaust: { frequency: 230, q: 0.9, idle: 0.001, load: 0.1 },
        },
    ),
    "sports-turbo-six": combustion(
        3,
        [
            h(1, 0.4, "sawtooth"),
            h(2, 0.26, "triangle"),
            h(3, 0.18, "sawtooth"),
            h(4, 0.1, "sine"),
            h(5, 0.07, "triangle"),
            h(6, 0.05, "sawtooth"),
        ],
        0.036,
        0.22,
        520,
        7600,
        {
            intake: { frequency: 860, q: 1.9, idle: 0.0008, load: 0.07, rpm: 0.14 },
            whistle: { base: 1750, rpm: 0.6, span: 2200, load: 0.08, minRpm: 1800 },
        },
    ),
    "track-high-rev-six": combustion(
        3,
        [
            h(1, 0.38, "sawtooth"),
            h(2, 0.24, "sawtooth"),
            h(3, 0.18, "triangle"),
            h(4, 0.12, "sawtooth"),
            h(5, 0.07, "triangle"),
            h(6, 0.05, "sine"),
        ],
        0.034,
        0.24,
        620,
        8600,
        {
            intake: { frequency: 1020, q: 2.2, idle: 0.0008, load: 0.085, rpm: 0.16 },
        },
    ),
    "supercar-flat-plane-v8": combustion(
        4,
        [
            h(1, 0.36, "sawtooth"),
            h(2, 0.26, "triangle"),
            h(3, 0.2, "sawtooth"),
            h(4, 0.1, "triangle"),
            h(5, 0.08, "sawtooth"),
            h(8, 0.06, "sine"),
        ],
        0.04,
        0.26,
        680,
        9200,
        {
            exhaust: { frequency: 340, q: 1.2, idle: 0.001, load: 0.08 },
            whistle: { base: 2150, rpm: 0.72, span: 2200, load: 0.06, minRpm: 2200 },
        },
    ),
    "gt-v10": combustion(
        5,
        [
            h(1, 0.36, "sawtooth"),
            h(2, 0.24, "sawtooth"),
            h(3, 0.18, "triangle"),
            h(4, 0.12, "sawtooth"),
            h(5, 0.08, "triangle"),
            h(6, 0.06, "square"),
        ],
        0.04,
        0.26,
        640,
        9800,
        {
            intake: { frequency: 1080, q: 2.4, idle: 0.0008, load: 0.09, rpm: 0.18 },
            exhaust: { frequency: 380, q: 1.3, idle: 0.001, load: 0.085 },
        },
    ),
    "hybrid-v8": combustion(
        4,
        [
            h(1, 0.36, "triangle"),
            h(2, 0.24, "sawtooth"),
            h(3, 0.18, "sine"),
            h(4, 0.1, "triangle"),
            h(5, 0.06, "sawtooth"),
            h(6, 0.04, "sine"),
        ],
        0.03,
        0.2,
        460,
        6800,
        {
            motor: {
                base: 230,
                speed: 29,
                load: 0.05,
                level: 0.075,
                harmonic: 2.01,
                whineBase: 1100,
                whineSpeed: 68,
                whineLoad: 0.022,
                whineLevel: 0.032,
            },
        },
    ),
    "performance-turbo-six": combustion(
        3,
        [
            h(1, 0.4, "sawtooth"),
            h(2, 0.24, "triangle"),
            h(3, 0.18, "sawtooth"),
            h(4, 0.1, "sawtooth"),
            h(5, 0.07, "triangle"),
            h(6, 0.05, "square"),
        ],
        0.036,
        0.24,
        560,
        8200,
        {
            intake: { frequency: 960, q: 2, idle: 0.0008, load: 0.075, rpm: 0.15 },
            whistle: { base: 1650, rpm: 0.64, span: 2200, load: 0.085, minRpm: 1700 },
        },
    ),
};

export const ENGINE_PROFILE_ALIASES: Record<string, string> = {
    commuter: "commuter-inline-four",
    sedan: "sedan-inline-four",
    hatch: "hot-hatch-turbo-four",
    muscle: "muscle-cross-plane-v8",
    rally: "rally-turbo-four",
    sports: "sports-turbo-six",
    track: "track-high-rev-six",
    supercar: "supercar-flat-plane-v8",
    gt: "gt-v10",
    hypercar: "hybrid-v8",
    electric: "electric",
    performance: "performance-turbo-six",
};

export function resolveEngineProfile(soundSet: string): string {
    const key = soundSet.trim().toLowerCase();
    if (ENGINE_PROFILES[key]) return key;
    if (key === "ev" || key.includes("electric")) return "electric";
    if (key.includes("hybrid")) return "hybrid";
    if (key.includes("turbo") || key.includes("performance")) return "performance-turbo-six";
    for (const [alias, target] of Object.entries(ENGINE_PROFILE_ALIASES)) {
        if (key.includes(alias)) return target;
    }
    return "na";
}
