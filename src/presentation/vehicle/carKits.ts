import { Color3 } from "../babylon";

export interface WingConfig {
    width: number;
    chord: number;
    height: number;
    depth: number;
    color: string;
    supports: number;
    endplates: boolean;
}

export interface CarKit {
    accent: string;
    rimColor?: string;
    wing?: WingConfig;
    splitter?: { depth: number; color: string };
    skirts?: string;
    diffuser?: { fins: number; color: string };
    hoodScoop?: string;
    roofScoop?: string;
    hoodVents?: string;
    lightPod?: boolean;
    lightBars?: "front" | "rear" | "both";
    lightColor?: string;
    stripes?: { color: string; width: number; roof: boolean };
    exhaust?: { count: number; color: string };
    roofRack?: boolean;
    mudFlaps?: boolean;
    antenna?: boolean;
    towHook?: boolean;
    fin?: boolean;
    canards?: boolean;
    flares?: string;
}

export const BASE_BODY_RGB: Record<string, [number, number, number]> = {
    "commuter-hatch": [168, 149, 212],
    "city-sedan": [94, 152, 147],
    "hot-hatch": [140, 204, 178],
    "muscle-coupe": [180, 161, 111],
    "rally-sedan": [141, 169, 200],
    "sports-coupe": [175, 156, 206],
    "track-coupe": [90, 150, 145],
    supercar: [90, 150, 145],
    "gt-coupe": [175, 156, 206],
    hypercar: [144, 176, 208],
    "electric-hypercar": [144, 176, 208],
    "reference-coupe": [90, 150, 145],
};

export const CAR_KITS: Record<string, CarKit> = {
    "commuter-hatch": {
        accent: "#8b98a1",
        rimColor: "#9aa3a8",
        exhaust: { count: 1, color: "#54595e" },
        roofRack: true,
        antenna: true,
        mudFlaps: true,
    },
    "city-sedan": {
        accent: "#39434b",
        rimColor: "#b7bdc0",
        skirts: "#39434b",
        exhaust: { count: 2, color: "#5e6469" },
        antenna: true,
    },
    "hot-hatch": {
        accent: "#202326",
        rimColor: "#2b2f33",
        wing: {
            width: 0.72,
            chord: 0.15,
            height: 0.11,
            depth: 0.18,
            color: "#202326",
            supports: 2,
            endplates: false,
        },
        splitter: { depth: 0.24, color: "#202326" },
        skirts: "#202326",
        exhaust: { count: 2, color: "#5a5f63" },
        hoodVents: "#1a1c1f",
        mudFlaps: true,
    },
    "muscle-coupe": {
        accent: "#d8ccb4",
        rimColor: "#bcc0c4",
        wing: {
            width: 0.78,
            chord: 0.17,
            height: 0.09,
            depth: 0.18,
            color: "#15171a",
            supports: 2,
            endplates: true,
        },
        hoodScoop: "#15171a",
        hoodVents: "#15171a",
        stripes: { color: "#f0eadc", width: 0.16, roof: true },
        exhaust: { count: 2, color: "#74797e" },
    },
    "rally-sedan": {
        accent: "#f0f0ee",
        rimColor: "#d8d4c8",
        wing: {
            width: 0.76,
            chord: 0.22,
            height: 0.22,
            depth: 0.22,
            color: "#f0f0ee",
            supports: 2,
            endplates: true,
        },
        splitter: { depth: 0.22, color: "#1b1d20" },
        skirts: "#1b1d20",
        lightPod: true,
        roofScoop: "#f0f0ee",
        stripes: { color: "#234f8a", width: 0.2, roof: true },
        exhaust: { count: 1, color: "#676c71" },
        mudFlaps: true,
        antenna: true,
        flares: "#1b1d20",
    },
    "sports-coupe": {
        accent: "#1a1d21",
        rimColor: "#22252a",
        wing: {
            width: 0.72,
            chord: 0.17,
            height: 0.15,
            depth: 0.19,
            color: "#1a1d21",
            supports: 2,
            endplates: true,
        },
        splitter: { depth: 0.28, color: "#1a1d21" },
        skirts: "#1a1d21",
        hoodVents: "#15171a",
        exhaust: { count: 2, color: "#54595e" },
    },
    "track-coupe": {
        accent: "#111315",
        rimColor: "#c8a24a",
        wing: {
            width: 0.78,
            chord: 0.24,
            height: 0.22,
            depth: 0.24,
            color: "#111315",
            supports: 2,
            endplates: true,
        },
        splitter: { depth: 0.36, color: "#111315" },
        skirts: "#111315",
        hoodVents: "#0e1012",
        roofScoop: "#111315",
        stripes: { color: "#f2f2f2", width: 0.18, roof: true },
        exhaust: { count: 1, color: "#82878c" },
        towHook: true,
        canards: true,
        flares: "#111315",
    },
    supercar: {
        accent: "#0d0f12",
        rimColor: "#1a1c20",
        wing: {
            width: 0.8,
            chord: 0.22,
            height: 0.2,
            depth: 0.22,
            color: "#0d0f12",
            supports: 2,
            endplates: true,
        },
        splitter: { depth: 0.34, color: "#0d0f12" },
        skirts: "#0d0f12",
        diffuser: { fins: 5, color: "#0d0f12" },
        hoodVents: "#0d0f12",
        roofScoop: "#0d0f12",
        canards: true,
        fin: true,
        exhaust: { count: 4, color: "#8a8c8e" },
        flares: "#0d0f12",
    },
    "gt-coupe": {
        accent: "#d8dde0",
        rimColor: "#c0c4c8",
        wing: {
            width: 0.76,
            chord: 0.2,
            height: 0.14,
            depth: 0.2,
            color: "#23262a",
            supports: 2,
            endplates: true,
        },
        splitter: { depth: 0.26, color: "#1b1d20" },
        skirts: "#1b1d20",
        hoodVents: "#15171a",
        stripes: { color: "#a51d24", width: 0.22, roof: true },
        exhaust: { count: 4, color: "#7b8085" },
    },
    hypercar: {
        accent: "#101418",
        rimColor: "#d0b678",
        wing: {
            width: 0.82,
            chord: 0.26,
            height: 0.24,
            depth: 0.24,
            color: "#101418",
            supports: 2,
            endplates: true,
        },
        splitter: { depth: 0.36, color: "#101418" },
        skirts: "#101418",
        diffuser: { fins: 6, color: "#101418" },
        roofScoop: "#101418",
        lightBars: "rear",
        lightColor: "#ff3b2f",
        canards: true,
        fin: true,
        exhaust: { count: 2, color: "#72767a" },
        flares: "#101418",
    },
    "electric-hypercar": {
        accent: "#1b5e8e",
        rimColor: "#cfd9e2",
        wing: {
            width: 0.72,
            chord: 0.16,
            height: 0.12,
            depth: 0.18,
            color: "#182026",
            supports: 2,
            endplates: false,
        },
        splitter: { depth: 0.28, color: "#182026" },
        skirts: "#182026",
        diffuser: { fins: 4, color: "#182026" },
        lightBars: "both",
        lightColor: "#9ed8ff",
        canards: false,
        exhaust: undefined,
        flares: "#182026",
    },
    "reference-coupe": {
        accent: "#2f8f85",
        rimColor: "#927d55",
        wing: {
            width: 0.72,
            chord: 0.14,
            height: 0.08,
            depth: 0.16,
            color: "#1f6160",
            supports: 2,
            endplates: false,
        },
        splitter: { depth: 0.24, color: "#1a1c1f" },
        skirts: "#1a1c1f",
        hoodVents: "#1a1c1f",
        stripes: { color: "#e8e2d0", width: 0.14, roof: false },
        exhaust: { count: 2, color: "#676c71" },
    },
};

export function kitFor(modelId: string): CarKit {
    return CAR_KITS[modelId] ?? CAR_KITS["reference-coupe"]!;
}

const srgbToLinear = (value: number): number =>
    value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);

/** Divides the requested linear paint by the authored texture's average color. */
export function bodyTintFor(modelId: string, paintColor: string): Color3 {
    const base = BASE_BODY_RGB[modelId] ?? [128, 128, 128];
    const target = Color3.FromHexString(paintColor).toLinearSpace();
    const channel = (value: number, baseByte: number): number => {
        const baseLinear = srgbToLinear(baseByte / 255);
        if (baseLinear <= 0.001) return 1;
        return Math.min(3.4, Math.max(0.02, value / baseLinear));
    };
    return new Color3(
        channel(target.r, base[0]),
        channel(target.g, base[1]),
        channel(target.b, base[2]),
    );
}
