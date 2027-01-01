import { clamp } from "../simulation/core/MathUtils";
import { CITY_BLOCK_M, CITY_MEDIAN_HALF_M, CITY_ROAD_HALF_M } from "../simulation/world/CityLayout";

export type TrafficVehicleKind = "sedan" | "van" | "taxi" | "truck";
export type SignalColor = "green" | "amber" | "red";

export interface TrafficVehicleState {
    id: number;
    x: number;
    y: number;
    heading: number;
    speed: number;
    kind: TrafficVehicleKind;
    braking: boolean;
    color: string;
}

export interface TrafficSignalState {
    ix: number;
    iy: number;
    x: number;
    y: number;
    ew: SignalColor;
    ns: SignalColor;
}

export interface TrafficPlayerPose {
    x: number;
    y: number;
    heading?: number;
}

export interface CityTrafficOptions {
    seed?: number;
    maxVehicles?: number;
    spawnMinRadius?: number;
    spawnRadius?: number;
    despawnRadius?: number;
}

// Lanes sit between the 3.2 m median and the 16 m road edge: four 3.6 m lanes per
// direction, matching the lane dashes drawn by CityStreamer.
export const TRAFFIC_LANE_WIDTH_M = (CITY_ROAD_HALF_M - CITY_MEDIAN_HALF_M) / 4;
export const TRAFFIC_LANE_OFFSETS: readonly number[] = [0, 1, 2, 3].map(
    (lane) => CITY_MEDIAN_HALF_M + TRAFFIC_LANE_WIDTH_M * (lane + 0.5),
);
// Inner lane is fastest, curb lane slowest.
export const TRAFFIC_LANE_SPEEDS_MPS: readonly number[] = [13.4, 12.2, 10.8, 9.3];
export const TRAFFIC_MIN_GAP_M = 2.4;
export const TRAFFIC_SIGNAL_CYCLE_S = 24;

export const TRAFFIC_VEHICLE_SIZE: Record<
    TrafficVehicleKind,
    { length: number; width: number; height: number }
> = {
    sedan: { length: 4.5, width: 1.82, height: 1.45 },
    van: { length: 5.4, width: 2.0, height: 2.15 },
    taxi: { length: 4.6, width: 1.84, height: 1.52 },
    truck: { length: 7.6, width: 2.4, height: 3.05 },
};

/** Deterministic two-phase signal plan: EW green 0-9, amber 9-11, all-red 11-12,
 * NS green 12-21, amber 21-23, all-red 23-24. Intersections are phase-offset. */
export function trafficSignalState(
    ix: number,
    iy: number,
    timeS: number,
): { ew: SignalColor; ns: SignalColor } {
    const offset =
        (((ix * 7 + iy * 11) % TRAFFIC_SIGNAL_CYCLE_S) + TRAFFIC_SIGNAL_CYCLE_S) %
        TRAFFIC_SIGNAL_CYCLE_S;
    const t =
        (((timeS + offset) % TRAFFIC_SIGNAL_CYCLE_S) + TRAFFIC_SIGNAL_CYCLE_S) %
        TRAFFIC_SIGNAL_CYCLE_S;
    if (t < 9) return { ew: "green", ns: "red" };
    if (t < 11) return { ew: "amber", ns: "red" };
    if (t < 12) return { ew: "red", ns: "red" };
    if (t < 21) return { ew: "red", ns: "green" };
    if (t < 23) return { ew: "red", ns: "amber" };
    return { ew: "red", ns: "red" };
}

// Direction index -> unit vector and right-hand side vector of that direction.
// Heading h follows forward = (cos h, sin h); the right side is (-sin h, cos h),
// so right-hand traffic keeps to RIGHT_* for its direction.
export const DIR_X = [1, 0, -1, 0] as const;
export const DIR_Y = [0, 1, 0, -1] as const;
export const RIGHT_X = [0, -1, 0, 1] as const;
export const RIGHT_Y = [1, 0, -1, 0] as const;
export const DIR_ANGLE = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

export const STOP_LINE_S = CITY_BLOCK_M - CITY_ROAD_HALF_M;
export const STOP_MARGIN_M = 0.5;
export const TURN_CUT_M = 3.5;
export const TURN_PROBABILITY = 0.3;
export const ARC_SEGMENTS = 8;
export const ACCEL_MPS2 = 2.2;
export const BRAKE_MPS2 = 4.5;
export const HEADWAY_S = 1.0;
export const STOP_COMFORT_MPS2 = 2.2;
export const AMBER_STOP_MPS2 = 3.2;
export const ACQUIRE_DISTANCE_M = 28;
export const PLAYER_HALF_LENGTH_M = 2.0;
export const PLAYER_HALF_WIDTH_M = 1.15;
export const MAX_STEP_S = 0.1;
export const SPAWN_INTERVAL_S = 0.5;
export const SPAWN_BATCH = 3;
export const SPAWN_S_MIN = 20;
export const SPAWN_S_MAX = 96;
export const SPAWN_CLEARANCE_M = 14;

export const KIND_FACTOR: Record<TrafficVehicleKind, number> = {
    sedan: 1,
    taxi: 1.04,
    van: 0.92,
    truck: 0.78,
};
const KIND_WEIGHTS: ReadonlyArray<readonly [TrafficVehicleKind, number]> = [
    ["sedan", 0.56],
    ["van", 0.16],
    ["taxi", 0.14],
    ["truck", 0.14],
];
const SEDAN_COLORS = [
    "#8b9096",
    "#2b3440",
    "#5a2420",
    "#1f3b52",
    "#45564a",
    "#a9a395",
    "#26282b",
    "#6c7078",
];
const TAXI_COLORS = ["#c2a03a", "#b8962f"];
const VAN_COLORS = ["#b7b3a8", "#4c5a66", "#7c7f83"];
const TRUCK_COLORS = ["#9aa0a4", "#5e6468", "#7a3d2a"];

export interface Leg {
    ax: number;
    ay: number;
    d: number;
    lane: number;
}

export interface Plan {
    dNext: number;
    sStartArc: number;
    sEndArc: number;
    points: number[] | null;
    cum: number[] | null;
    length: number;
}

export interface ArcState {
    points: number[];
    cum: number[];
    length: number;
    progress: number;
    sEndArc: number;
}

export interface Vehicle {
    id: number;
    kind: TrafficVehicleKind;
    color: string;
    len: number;
    width: number;
    vmax: number;
    leg: Leg;
    s: number;
    speed: number;
    plan: Plan;
    nextLeg: Leg;
    arc: ArcState | null;
    lockKey: string | null;
    lockReleaseS: number;
    x: number;
    y: number;
    heading: number;
    braking: boolean;
    target: number;
    gap: number;
    state: TrafficVehicleState;
}

export function sameLeg(a: Leg, b: Leg): boolean {
    return a.ax === b.ax && a.ay === b.ay && a.d === b.d && a.lane === b.lane;
}

export function nodeKey(ax: number, ay: number): string {
    return `${ax / CITY_BLOCK_M},${ay / CITY_BLOCK_M}`;
}

export function lanePointX(leg: Leg, s: number): number {
    const d = leg.d;
    return leg.ax + DIR_X[d]! * s + RIGHT_X[d]! * TRAFFIC_LANE_OFFSETS[leg.lane]!;
}

export function lanePointY(leg: Leg, s: number): number {
    const d = leg.d;
    return leg.ay + DIR_Y[d]! * s + RIGHT_Y[d]! * TRAFFIC_LANE_OFFSETS[leg.lane]!;
}

export function buildArc(
    p0x: number,
    p0y: number,
    p1x: number,
    p1y: number,
    p2x: number,
    p2y: number,
): { points: number[]; cum: number[]; length: number } {
    const points: number[] = [];
    const cum: number[] = [0];
    for (let i = 0; i <= ARC_SEGMENTS; i += 1) {
        const t = i / ARC_SEGMENTS;
        const a = (1 - t) * (1 - t);
        const b = 2 * t * (1 - t);
        const c = t * t;
        const x = a * p0x + b * p1x + c * p2x;
        const y = a * p0y + b * p1y + c * p2y;
        points.push(x, y);
        if (i > 0) {
            cum.push(
                cum[i - 1]! + Math.hypot(x - points[(i - 1) * 2]!, y - points[(i - 1) * 2 + 1]!),
            );
        }
    }
    return { points, cum, length: cum[ARC_SEGMENTS]! };
}

export function sampleArc(
    arc: ArcState,
    distance: number,
): { x: number; y: number; heading: number } {
    const clamped = clamp(distance, 0, arc.length);
    let index = 0;
    while (index < ARC_SEGMENTS - 1 && arc.cum[index + 1]! <= clamped) index += 1;
    const start = arc.cum[index]!;
    const end = arc.cum[index + 1]!;
    const t = end > start ? (clamped - start) / (end - start) : 0;
    const ax = arc.points[index * 2]!;
    const ay = arc.points[index * 2 + 1]!;
    const bx = arc.points[index * 2 + 2]!;
    const by = arc.points[index * 2 + 3]!;
    return {
        x: ax + (bx - ax) * t,
        y: ay + (by - ay) * t,
        heading: Math.atan2(by - ay, bx - ax),
    };
}

export function pickKind(rng: () => number): TrafficVehicleKind {
    let r = rng();
    for (const [kind, weight] of KIND_WEIGHTS) {
        if (r < weight) return kind;
        r -= weight;
    }
    return "sedan";
}

export function pickColor(kind: TrafficVehicleKind, rng: () => number): string {
    const palette =
        kind === "taxi"
            ? TAXI_COLORS
            : kind === "van"
              ? VAN_COLORS
              : kind === "truck"
                ? TRUCK_COLORS
                : SEDAN_COLORS;
    return palette[Math.floor(rng() * palette.length) % palette.length]!;
}

export const STRAIGHT_PLAN: Plan = {
    dNext: 0,
    sStartArc: CITY_BLOCK_M,
    sEndArc: 0,
    points: null,
    cum: null,
    length: 0,
};
