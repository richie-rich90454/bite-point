export type HandlingMode = "arcade" | "simulation";

export interface DrivingAssists {
    abs: boolean;
    tractionControl: boolean;
    stabilityControl: boolean;
    autoClutch: boolean;
}

export interface DrivingMode {
    handlingMode: HandlingMode;
    assists: DrivingAssists;
}

export const DEFAULT_DRIVING_ASSISTS: Readonly<DrivingAssists> = {
    abs: false,
    tractionControl: false,
    stabilityControl: true,
    autoClutch: false,
};

export const DEFAULT_DRIVING_MODE: Readonly<DrivingMode> = {
    handlingMode: "arcade",
    assists: DEFAULT_DRIVING_ASSISTS,
};

export function createDrivingAssists(overrides: Partial<DrivingAssists> = {}): DrivingAssists {
    return { ...DEFAULT_DRIVING_ASSISTS, ...overrides };
}

export function createDrivingMode(
    handlingMode: HandlingMode = DEFAULT_DRIVING_MODE.handlingMode,
    assists: Partial<DrivingAssists> = {},
): DrivingMode {
    return { handlingMode, assists: createDrivingAssists(assists) };
}
