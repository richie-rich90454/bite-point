export interface AtmospherePreset {
    clearColor: string;
    fogColor: string;
    fogDensity: number;
    skyLevel: number;
    sunDirection: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    ambientColor: string;
    ambientGround: string;
    ambientIntensity: number;
    environmentIntensity: number;
    exposure: number;
    contrast: number;
    vignetteWeight: number;
}

const DEFAULT_ATMOSPHERE: AtmospherePreset = {
    clearColor: "#b6c9d6",
    fogColor: "#b8c5cf",
    fogDensity: 0.00072,
    skyLevel: 1,
    sunDirection: [-0.45, -0.85, 0.28],
    sunColor: "#fff0d2",
    sunIntensity: 2.25,
    ambientColor: "#ccdff5",
    ambientGround: "#3d382e",
    ambientIntensity: 0.42,
    environmentIntensity: 1.15,
    exposure: 1.04,
    contrast: 1.16,
    vignetteWeight: 2.1,
};

const PRESETS: Record<string, Partial<AtmospherePreset>> = {
    "city-center": {
        clearColor: "#26374d",
        fogColor: "#3d4c61",
        fogDensity: 0.0011,
        skyLevel: 0.55,
        sunDirection: [-0.78, -0.42, 0.46],
        sunColor: "#ffb070",
        sunIntensity: 2.1,
        ambientColor: "#8aa4cc",
        ambientGround: "#2a2420",
        ambientIntensity: 0.52,
        environmentIntensity: 1.05,
        exposure: 1.08,
        contrast: 1.2,
        vignetteWeight: 2.4,
    },
    "industrial-district": {
        clearColor: "#8b9298",
        fogColor: "#9aa1a6",
        fogDensity: 0.0016,
        skyLevel: 0.8,
        sunDirection: [-0.3, -0.82, 0.48],
        sunColor: "#d7dde2",
        sunIntensity: 1.55,
        ambientColor: "#b6c0ca",
        ambientGround: "#3a3a38",
        ambientIntensity: 0.55,
        environmentIntensity: 1.1,
        exposure: 0.98,
        contrast: 1.1,
    },
    "coastal-highway": {
        clearColor: "#f0c8a0",
        fogColor: "#e8c9a8",
        fogDensity: 0.00055,
        skyLevel: 1.1,
        sunDirection: [-0.86, -0.32, 0.38],
        sunColor: "#ffb36b",
        sunIntensity: 2.7,
        ambientColor: "#ffd9c0",
        ambientGround: "#4a3a2c",
        ambientIntensity: 0.5,
        environmentIntensity: 1.2,
        exposure: 1.06,
        contrast: 1.14,
        vignetteWeight: 1.9,
    },
    "alpine-pass": {
        clearColor: "#a9c8e0",
        fogColor: "#c8dbe8",
        fogDensity: 0.00062,
        skyLevel: 1.05,
        sunDirection: [-0.4, -0.78, 0.48],
        sunColor: "#fff4e2",
        sunIntensity: 2.6,
        ambientColor: "#c4dcf5",
        ambientGround: "#4a4c44",
        ambientIntensity: 0.46,
        environmentIntensity: 1.25,
    },
    "serpentine-pass": {
        clearColor: "#8fb7d8",
        fogColor: "#b8d0e2",
        fogDensity: 0.00085,
        skyLevel: 1,
        sunDirection: [-0.5, -0.66, 0.56],
        sunColor: "#ffe9c9",
        sunIntensity: 2.55,
        ambientColor: "#b8d2ee",
        ambientGround: "#40423c",
        ambientIntensity: 0.46,
        environmentIntensity: 1.2,
        exposure: 1.02,
        contrast: 1.16,
    },
    summit: {
        clearColor: "#7ea6cc",
        fogColor: "#b4cde0",
        fogDensity: 0.00095,
        skyLevel: 0.95,
        sunDirection: [-0.42, -0.6, 0.68],
        sunColor: "#fff0d8",
        sunIntensity: 2.45,
        ambientColor: "#b0c9e6",
        ambientGround: "#52565a",
        ambientIntensity: 0.5,
        environmentIntensity: 1.2,
        exposure: 1.02,
    },
    "forest-run": {
        clearColor: "#6f8577",
        fogColor: "#8fa394",
        fogDensity: 0.0021,
        skyLevel: 0.7,
        sunDirection: [-0.32, -0.74, 0.58],
        sunColor: "#e8edc8",
        sunIntensity: 1.8,
        ambientColor: "#b6c8b0",
        ambientGround: "#2b2f24",
        ambientIntensity: 0.5,
        environmentIntensity: 1.05,
        exposure: 1,
        contrast: 1.1,
    },
    "tunnel-run": {
        clearColor: "#1b1c1d",
        fogColor: "#24221e",
        fogDensity: 0.0042,
        skyLevel: 0.2,
        sunDirection: [-0.4, -0.8, 0.45],
        sunColor: "#ffd7a0",
        sunIntensity: 0.62,
        ambientColor: "#9c8c74",
        ambientGround: "#181614",
        ambientIntensity: 0.52,
        environmentIntensity: 0.78,
        exposure: 1.14,
        contrast: 1.14,
    },
    "bridge-crossing": {
        clearColor: "#e8a988",
        fogColor: "#dfb09a",
        fogDensity: 0.0007,
        skyLevel: 1,
        sunDirection: [-0.9, -0.24, 0.36],
        sunColor: "#ff9e64",
        sunIntensity: 2.65,
        ambientColor: "#f3c4b0",
        ambientGround: "#37333a",
        ambientIntensity: 0.48,
        environmentIntensity: 1.15,
        exposure: 1.05,
        contrast: 1.15,
    },
    "endless-straight": {
        clearColor: "#e5d2b8",
        fogColor: "#e1d0b8",
        fogDensity: 0.00062,
        skyLevel: 1.05,
        sunDirection: [-0.62, -0.5, 0.6],
        sunColor: "#ffe0b0",
        sunIntensity: 2.5,
        ambientColor: "#e8d9c4",
        ambientGround: "#5a4a38",
        ambientIntensity: 0.46,
        environmentIntensity: 1.15,
        exposure: 1.02,
        contrast: 1.12,
    },
    "endless-curves": {
        clearColor: "#bccfdd",
        fogColor: "#c6d5de",
        fogDensity: 0.0008,
        skyLevel: 1,
        sunDirection: [-0.38, -0.74, 0.55],
        sunColor: "#fff2dd",
        sunIntensity: 2.35,
        ambientColor: "#c9dcf0",
        ambientGround: "#3f4034",
        ambientIntensity: 0.45,
        environmentIntensity: 1.15,
    },
    "proving-ground": DEFAULT_ATMOSPHERE,
    "world-tour": DEFAULT_ATMOSPHERE,
};

const THEME_FALLBACKS: Record<string, string> = {
    city: "city-center",
    industrial: "industrial-district",
    coast: "coastal-highway",
    alpine: "alpine-pass",
    climb: "serpentine-pass",
    descent: "serpentine-pass",
    esses: "endless-curves",
    sweep: "endless-curves",
    summit: "summit",
    forest: "forest-run",
    tunnel: "tunnel-run",
    bridge: "bridge-crossing",
    straight: "endless-straight",
    tutorial: "proving-ground",
    country: "endless-curves",
    desert: "endless-straight",
};

export function getAtmospherePreset(mapId: string, theme?: string): AtmospherePreset {
    const direct = PRESETS[mapId];
    if (direct) return { ...DEFAULT_ATMOSPHERE, ...direct };
    if (theme) {
        const mapped = THEME_FALLBACKS[theme];
        if (mapped && PRESETS[mapped]) return { ...DEFAULT_ATMOSPHERE, ...PRESETS[mapped] };
    }
    return { ...DEFAULT_ATMOSPHERE };
}
