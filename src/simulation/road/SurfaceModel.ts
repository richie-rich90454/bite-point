export type SurfaceType = "dry-asphalt" | "wet-asphalt" | "gravel" | "snow" | "cobbles" | "grass";

export interface SurfaceGrip {
    type: SurfaceType;
    friction: number;
    lateralGrip: number;
    rollingResistance: number;
}

export interface SurfaceArea {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    surface: SurfaceType;
}

export const SURFACE_GRIPS: Record<SurfaceType, SurfaceGrip> = {
    "dry-asphalt": {
        type: "dry-asphalt",
        friction: 1,
        lateralGrip: 1,
        rollingResistance: 1,
    },
    "wet-asphalt": {
        type: "wet-asphalt",
        friction: 0.75,
        lateralGrip: 0.68,
        rollingResistance: 1.15,
    },
    gravel: {
        type: "gravel",
        friction: 0.62,
        lateralGrip: 0.52,
        rollingResistance: 1.8,
    },
    snow: {
        type: "snow",
        friction: 0.32,
        lateralGrip: 0.3,
        rollingResistance: 3,
    },
    cobbles: {
        type: "cobbles",
        friction: 0.85,
        lateralGrip: 0.8,
        rollingResistance: 1.2,
    },
    grass: {
        type: "grass",
        friction: 0.5,
        lateralGrip: 0.44,
        rollingResistance: 2.4,
    },
};

export function surfaceGrip(type: SurfaceType): SurfaceGrip {
    return SURFACE_GRIPS[type];
}
