export interface MusicContext {
    mapId: string;
    theme?: string;
}

export type PercussionStyle = "soft" | "brush" | "none";

export interface MusicIdentity {
    key: string;
    bpm: number;
    /** Tonic frequency in Hz. */
    root: number;
    scale: number[];
    /** Diatonic scale degrees for the four-chord loop. */
    progression: number[];
    padWave: OscillatorType;
    bassWave: OscillatorType;
    arpWave: OscillatorType;
    padLevel: number;
    bassLevel: number;
    arpLevel: number;
    percLevel: number;
    cutoff: number;
    perc: PercussionStyle;
    density: number;
}

export interface Voice {
    identity: MusicIdentity;
    bus: GainNode;
    padOscs: OscillatorNode[];
    padFilter: BiquadFilterNode;
    padGain: GainNode;
    bassOsc: OscillatorNode;
    bassFilter: BiquadFilterNode;
    bassGain: GainNode;
    arpGain: GainNode;
    arpFilter: BiquadFilterNode;
    percGain: GainNode;
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

// Common four-chord loops written as scale degrees (0 = tonic).
const MAJOR_POP = [0, 4, 5, 3]; // I V vi IV
const MAJOR_CADENCE = [0, 5, 3, 4]; // I vi IV V
const MINOR_ANTHEM = [0, 5, 2, 6]; // i VI III VII
const MINOR_ROAD = [0, 3, 5, 4]; // i iv VI v
const DORIAN_DRIVE = [0, 3, 4, 3];

const makeIdentity = (key: string, data: Omit<MusicIdentity, "key">): MusicIdentity => ({
    key,
    ...data,
});

export const IDENTITIES: Record<string, MusicIdentity> = {
    "city-center": makeIdentity("city-center", {
        bpm: 94,
        root: 110,
        scale: MINOR,
        progression: MINOR_ANTHEM,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.085,
        bassLevel: 0.075,
        arpLevel: 0.05,
        percLevel: 0.1,
        cutoff: 1150,
        perc: "soft",
        density: 0.42,
    }),
    "industrial-district": makeIdentity("industrial-district", {
        bpm: 86,
        root: 98,
        scale: DORIAN,
        progression: DORIAN_DRIVE,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "sine",
        padLevel: 0.08,
        bassLevel: 0.075,
        arpLevel: 0.04,
        percLevel: 0.11,
        cutoff: 900,
        perc: "brush",
        density: 0.35,
    }),
    "coastal-highway": makeIdentity("coastal-highway", {
        bpm: 96,
        root: 130.81,
        scale: MAJOR,
        progression: MAJOR_POP,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.065,
        arpLevel: 0.05,
        percLevel: 0.07,
        cutoff: 1500,
        perc: "none",
        density: 0.45,
    }),
    "alpine-pass": makeIdentity("alpine-pass", {
        bpm: 82,
        root: 116.54,
        scale: MINOR,
        progression: MINOR_ROAD,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "sine",
        padLevel: 0.085,
        bassLevel: 0.065,
        arpLevel: 0.045,
        percLevel: 0.05,
        cutoff: 1200,
        perc: "none",
        density: 0.3,
    }),
    "serpentine-pass": makeIdentity("serpentine-pass", {
        bpm: 100,
        root: 123.47,
        scale: MINOR,
        progression: MINOR_ANTHEM,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.075,
        arpLevel: 0.05,
        percLevel: 0.1,
        cutoff: 1300,
        perc: "soft",
        density: 0.5,
    }),
    summit: makeIdentity("summit", {
        bpm: 76,
        root: 146.83,
        scale: MAJOR,
        progression: MAJOR_CADENCE,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "sine",
        padLevel: 0.09,
        bassLevel: 0.06,
        arpLevel: 0.045,
        percLevel: 0.02,
        cutoff: 1100,
        perc: "none",
        density: 0.28,
    }),
    "forest-run": makeIdentity("forest-run", {
        bpm: 90,
        root: 123.47,
        scale: DORIAN,
        progression: DORIAN_DRIVE,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.085,
        bassLevel: 0.07,
        arpLevel: 0.05,
        percLevel: 0.06,
        cutoff: 1250,
        perc: "brush",
        density: 0.4,
    }),
    "tunnel-run": makeIdentity("tunnel-run", {
        bpm: 92,
        root: 92.5,
        scale: MINOR,
        progression: MINOR_ROAD,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.08,
        arpLevel: 0.04,
        percLevel: 0.11,
        cutoff: 850,
        perc: "soft",
        density: 0.38,
    }),
    "bridge-crossing": makeIdentity("bridge-crossing", {
        bpm: 92,
        root: 174.61,
        scale: MAJOR,
        progression: MAJOR_CADENCE,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.085,
        bassLevel: 0.06,
        arpLevel: 0.05,
        percLevel: 0.06,
        cutoff: 1400,
        perc: "none",
        density: 0.42,
    }),
    "endless-straight": makeIdentity("endless-straight", {
        bpm: 102,
        root: 110,
        scale: MINOR,
        progression: MINOR_ANTHEM,
        padWave: "triangle",
        bassWave: "triangle",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.075,
        arpLevel: 0.05,
        percLevel: 0.11,
        cutoff: 1300,
        perc: "soft",
        density: 0.5,
    }),
    "endless-curves": makeIdentity("endless-curves", {
        bpm: 98,
        root: 138.59,
        scale: MINOR,
        progression: MINOR_ROAD,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.07,
        arpLevel: 0.05,
        percLevel: 0.09,
        cutoff: 1350,
        perc: "soft",
        density: 0.46,
    }),
    "proving-ground": makeIdentity("proving-ground", {
        bpm: 84,
        root: 130.81,
        scale: MAJOR,
        progression: MAJOR_POP,
        padWave: "sine",
        bassWave: "sine",
        arpWave: "sine",
        padLevel: 0.08,
        bassLevel: 0.065,
        arpLevel: 0.045,
        percLevel: 0.05,
        cutoff: 1300,
        perc: "none",
        density: 0.34,
    }),
    "world-tour": makeIdentity("world-tour", {
        bpm: 92,
        root: 146.83,
        scale: MAJOR,
        progression: MAJOR_POP,
        padWave: "triangle",
        bassWave: "sine",
        arpWave: "triangle",
        padLevel: 0.08,
        bassLevel: 0.07,
        arpLevel: 0.05,
        percLevel: 0.08,
        cutoff: 1300,
        perc: "soft",
        density: 0.42,
    }),
};

const THEME_TO_MUSIC: Record<string, string> = {
    city: "city-center",
    industrial: "industrial-district",
    coast: "coastal-highway",
    bridge: "bridge-crossing",
    tunnel: "tunnel-run",
    forest: "forest-run",
    climb: "alpine-pass",
    descent: "alpine-pass",
    summit: "summit",
    esses: "serpentine-pass",
    sweep: "endless-curves",
    straight: "endless-straight",
    tutorial: "proving-ground",
    country: "endless-curves",
    desert: "endless-straight",
};

export function resolveMusicKey(mapId: string, theme?: string): string {
    const id = mapId.trim().toLowerCase();
    const themeKey = theme ? THEME_TO_MUSIC[theme.trim().toLowerCase()] : undefined;
    if (id === "world-tour" && themeKey) return themeKey;
    if (IDENTITIES[id]) return id;
    if (themeKey) return themeKey;
    return "city-center";
}

export const FALLBACK_IDENTITY = IDENTITIES["city-center"]!;

/** Scale degree (may exceed the scale length) mapped to semitones above the tonic. */
export function degreeToSemitones(scale: number[], degree: number): number {
    const octave = Math.floor(degree / scale.length);
    const index = ((degree % scale.length) + scale.length) % scale.length;
    return (scale[index] ?? 0) + octave * 12;
}

export function triad(scale: number[], degree: number): number[] {
    return [
        degreeToSemitones(scale, degree),
        degreeToSemitones(scale, degree + 2),
        degreeToSemitones(scale, degree + 4),
    ];
}

export function semitoneRatio(semitones: number): number {
    return 2 ** (semitones / 12);
}
