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

const combustion = (
    firingPerRev: number,
    harmonics: HarmonicSpec[],
    idle: number,
    load: number,
    base: number,
    max: number,
): Profile => ({
    usesStarter: true,
    firingPerRev,
    harmonics,
    gain: { idle, load },
    lowpass: { base, rpm: 0.35, load: 1500, max },
    intake: { frequency: 760, q: 1.4, idle: 0.002, load: 0.05, rpm: 0.1 },
    exhaust: { frequency: 150, q: 0.85, idle: 0.005, load: 0.06 },
    whistle: null,
    motor: null,
});

export const ENGINE_PROFILES: Record<string, Profile> = {
    na: combustion(
        2,
        [
            h(0.5, 0.26, "sine"),
            h(1, 0.48, "sawtooth"),
            h(2, 0.22, "triangle"),
            h(3, 0.12, "sine"),
            h(4, 0.06, "triangle"),
            h(6, 0.035, "sine"),
        ],
        0.04,
        0.32,
        360,
        6200,
    ),
    turbo: combustion(
        2,
        [
            h(0.5, 0.16, "sine"),
            h(1, 0.31, "triangle"),
            h(2, 0.17, "sawtooth"),
            h(3, 0.09, "sine"),
            h(3.5, 0.075, "sine"),
            h(5, 0.04, "triangle"),
        ],
        0.035,
        0.28,
        480,
        7200,
    ),
    hybrid: {
        ...combustion(
            1.5,
            [
                h(0.5, 0.2, "sine"),
                h(1, 0.28, "triangle"),
                h(2, 0.15, "sawtooth"),
                h(3, 0.06, "sine"),
                h(4, 0.035, "triangle"),
                h(6, 0.02, "sine"),
            ],
            0.025,
            0.19,
            460,
            5000,
        ),
        motor: {
            base: 210,
            speed: 24,
            load: 0.03,
            level: 0.045,
            harmonic: 2.03,
            whineBase: 900,
            whineSpeed: 55,
            whineLoad: 0.012,
            whineLevel: 0.018,
        },
    },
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
            base: 260,
            speed: 34,
            load: 0.065,
            level: 0.12,
            harmonic: 2.02,
            whineBase: 1500,
            whineSpeed: 85,
            whineLoad: 0.03,
            whineLevel: 0.05,
        },
    },
    // One distinct voice per car in the roster.
    "commuter-inline-four": combustion(
        2,
        [
            h(0.5, 0.18, "sine"),
            h(1, 0.3, "triangle"),
            h(2, 0.18, "sine"),
            h(3, 0.08, "triangle"),
            h(4, 0.04, "sine"),
        ],
        0.03,
        0.2,
        340,
        4800,
    ),
    "sedan-inline-four": {
        ...combustion(
            2,
            [
                h(0.5, 0.24, "sine"),
                h(1, 0.36, "triangle"),
                h(2, 0.14, "sine"),
                h(3, 0.05, "square"),
            ],
            0.028,
            0.22,
            420,
            5200,
        ),
        exhaust: { frequency: 150, q: 0.9, idle: 0.006, load: 0.075 },
    },
    "hot-hatch-turbo-four": {
        ...combustion(
            2,
            [
                h(0.5, 0.14, "sine"),
                h(1, 0.3, "sawtooth"),
                h(1.5, 0.12, "triangle"),
                h(2, 0.2, "sawtooth"),
                h(3, 0.12, "sine"),
                h(4, 0.05, "triangle"),
            ],
            0.038,
            0.3,
            520,
            7000,
        ),
        intake: { frequency: 900, q: 2.2, idle: 0.002, load: 0.08, rpm: 0.13 },
        whistle: { base: 1300, rpm: 0.52, span: 2800, load: 0.1, minRpm: 1500 },
    },
    "muscle-cross-plane-v8": {
        ...combustion(
            4,
            [
                h(0.25, 0.22, "sine"),
                h(0.5, 0.3, "triangle"),
                h(1, 0.38, "sine"),
                h(1.5, 0.2, "sawtooth"),
                h(2, 0.16, "triangle"),
                h(3, 0.06, "sine"),
            ],
            0.05,
            0.4,
            280,
            5400,
        ),
        exhaust: { frequency: 105, q: 0.75, idle: 0.007, load: 0.13 },
    },
    "rally-turbo-four": {
        ...combustion(
            2,
            [
                h(0.5, 0.12, "sine"),
                h(1, 0.28, "square"),
                h(1.25, 0.14, "sawtooth"),
                h(2, 0.22, "sawtooth"),
                h(3, 0.12, "triangle"),
                h(4.5, 0.08, "sine"),
            ],
            0.036,
            0.34,
            560,
            6900,
        ),
        exhaust: { frequency: 190, q: 0.9, idle: 0.006, load: 0.12 },
        whistle: { base: 1150, rpm: 0.42, span: 3400, load: 0.12, minRpm: 1300 },
    },
    "sports-turbo-six": {
        ...combustion(
            3,
            [
                h(0.5, 0.15, "sine"),
                h(1, 0.32, "triangle"),
                h(1.5, 0.15, "sine"),
                h(2, 0.2, "sawtooth"),
                h(3, 0.09, "triangle"),
                h(4.5, 0.045, "sine"),
            ],
            0.034,
            0.3,
            520,
            7600,
        ),
        intake: { frequency: 980, q: 2, idle: 0.002, load: 0.07, rpm: 0.12 },
        whistle: { base: 1750, rpm: 0.58, span: 2100, load: 0.075, minRpm: 1800 },
    },
    "track-high-rev-six": {
        ...combustion(
            3,
            [
                h(0.5, 0.1, "sine"),
                h(1, 0.24, "sawtooth"),
                h(1.5, 0.16, "triangle"),
                h(2.5, 0.16, "sawtooth"),
                h(3, 0.14, "triangle"),
                h(5, 0.1, "sine"),
            ],
            0.032,
            0.32,
            640,
            8800,
        ),
        intake: { frequency: 1120, q: 2.4, idle: 0.002, load: 0.1, rpm: 0.15 },
        exhaust: { frequency: 210, q: 1, idle: 0.005, load: 0.085 },
    },
    "supercar-flat-plane-v8": {
        ...combustion(
            4,
            [
                h(1, 0.22, "sawtooth"),
                h(1.5, 0.14, "triangle"),
                h(2, 0.22, "sawtooth"),
                h(3, 0.16, "triangle"),
                h(4, 0.12, "sine"),
                h(6, 0.08, "triangle"),
            ],
            0.04,
            0.36,
            760,
            9200,
        ),
        intake: { frequency: 1200, q: 2.6, idle: 0.002, load: 0.095, rpm: 0.16 },
        whistle: { base: 2200, rpm: 0.7, span: 2300, load: 0.06, minRpm: 2200 },
    },
    "gt-v10": {
        ...combustion(
            5,
            [
                h(0.5, 0.1, "sine"),
                h(1, 0.2, "sawtooth"),
                h(1.5, 0.16, "triangle"),
                h(2, 0.18, "sawtooth"),
                h(3, 0.14, "triangle"),
                h(5, 0.1, "sine"),
            ],
            0.038,
            0.35,
            800,
            9400,
        ),
        intake: { frequency: 1280, q: 2.7, idle: 0.002, load: 0.1, rpm: 0.17 },
        exhaust: { frequency: 240, q: 1, idle: 0.005, load: 0.08 },
    },
    "hybrid-v8": {
        ...combustion(
            4,
            [
                h(0.5, 0.16, "sine"),
                h(1, 0.28, "triangle"),
                h(1.5, 0.14, "sawtooth"),
                h(2, 0.16, "triangle"),
                h(3, 0.08, "sine"),
                h(4, 0.05, "triangle"),
            ],
            0.028,
            0.25,
            480,
            6800,
        ),
        motor: {
            base: 230,
            speed: 28,
            load: 0.05,
            level: 0.07,
            harmonic: 2.01,
            whineBase: 1100,
            whineSpeed: 68,
            whineLoad: 0.02,
            whineLevel: 0.03,
        },
    },
    "performance-turbo-six": {
        ...combustion(
            3,
            [
                h(0.5, 0.14, "sine"),
                h(1, 0.34, "triangle"),
                h(1.5, 0.13, "sawtooth"),
                h(2.5, 0.17, "sawtooth"),
                h(3.5, 0.09, "triangle"),
                h(5, 0.055, "sine"),
            ],
            0.035,
            0.3,
            540,
            8400,
        ),
        intake: { frequency: 1040, q: 2.2, idle: 0.002, load: 0.08, rpm: 0.14 },
        whistle: { base: 1650, rpm: 0.62, span: 2200, load: 0.085, minRpm: 1700 },
    },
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
