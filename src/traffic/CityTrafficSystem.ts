import { clamp, moveTowards } from "../simulation/core/MathUtils";
import { CITY_BLOCK_M, CITY_MEDIAN_HALF_M, CITY_ROAD_HALF_M } from "../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../simulation/world/SeededNoise";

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
const DIR_X = [1, 0, -1, 0] as const;
const DIR_Y = [0, 1, 0, -1] as const;
const RIGHT_X = [0, -1, 0, 1] as const;
const RIGHT_Y = [1, 0, -1, 0] as const;
const DIR_ANGLE = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

const STOP_LINE_S = CITY_BLOCK_M - CITY_ROAD_HALF_M;
const STOP_MARGIN_M = 0.5;
const TURN_CUT_M = 3.5;
const TURN_PROBABILITY = 0.3;
const ARC_SEGMENTS = 8;
const ACCEL_MPS2 = 2.2;
const BRAKE_MPS2 = 4.5;
const HEADWAY_S = 1.0;
const STOP_COMFORT_MPS2 = 2.2;
const AMBER_STOP_MPS2 = 3.2;
const ACQUIRE_DISTANCE_M = 28;
const PLAYER_HALF_LENGTH_M = 2.0;
const PLAYER_HALF_WIDTH_M = 1.15;
const MAX_STEP_S = 0.1;
const SPAWN_INTERVAL_S = 0.5;
const SPAWN_BATCH = 3;
const SPAWN_S_MIN = 20;
const SPAWN_S_MAX = 96;
const SPAWN_CLEARANCE_M = 14;

const KIND_FACTOR: Record<TrafficVehicleKind, number> = {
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

interface Leg {
    ax: number;
    ay: number;
    d: number;
    lane: number;
}

interface Plan {
    dNext: number;
    sStartArc: number;
    sEndArc: number;
    points: number[] | null;
    cum: number[] | null;
    length: number;
}

interface ArcState {
    points: number[];
    cum: number[];
    length: number;
    progress: number;
    sEndArc: number;
}

interface Vehicle {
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

function sameLeg(a: Leg, b: Leg): boolean {
    return a.ax === b.ax && a.ay === b.ay && a.d === b.d && a.lane === b.lane;
}

function nodeKey(ax: number, ay: number): string {
    return `${ax / CITY_BLOCK_M},${ay / CITY_BLOCK_M}`;
}

function lanePointX(leg: Leg, s: number): number {
    const d = leg.d;
    return leg.ax + DIR_X[d]! * s + RIGHT_X[d]! * TRAFFIC_LANE_OFFSETS[leg.lane]!;
}

function lanePointY(leg: Leg, s: number): number {
    const d = leg.d;
    return leg.ay + DIR_Y[d]! * s + RIGHT_Y[d]! * TRAFFIC_LANE_OFFSETS[leg.lane]!;
}

function buildArc(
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

function sampleArc(arc: ArcState, distance: number): { x: number; y: number; heading: number } {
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

function pickKind(rng: () => number): TrafficVehicleKind {
    let r = rng();
    for (const [kind, weight] of KIND_WEIGHTS) {
        if (r < weight) return kind;
        r -= weight;
    }
    return "sedan";
}

function pickColor(kind: TrafficVehicleKind, rng: () => number): string {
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

const STRAIGHT_PLAN: Plan = {
    dNext: 0,
    sStartArc: CITY_BLOCK_M,
    sEndArc: 0,
    points: null,
    cum: null,
    length: 0,
};

/**
 * Deterministic traffic simulation on the CityLayout road grid (120 m blocks, 32 m
 * roads, intersections at multiples of CITY_BLOCK_M). Vehicles follow right-hand
 * lanes, keep headway, queue at red lights, turn right at some intersections, yield
 * to the player car, and spawn/despawn in a ring around the player.
 *
 * update(dt, playerPose) is designed for a fixed step (1/60 s); dt is clamped to 0.1 s.
 * The returned state objects are live and updated in place.
 */
export class CityTrafficSystem {
    readonly seed: number;
    readonly maxVehicles: number;
    readonly spawnMinRadius: number;
    readonly spawnRadius: number;
    readonly despawnRadius: number;
    timeS = 0;

    private readonly random: () => number;
    private readonly fleet: Vehicle[] = [];
    private readonly states: TrafficVehicleState[] = [];
    private readonly locks = new Map<string, number>();
    private readonly player: TrafficPlayerPose = { x: 0, y: 0 };
    private nextVehicleId = 1;
    private nextSpawnAt = 0;
    private populated = false;

    constructor(options: CityTrafficOptions = {}) {
        this.seed = options.seed ?? 1101;
        this.maxVehicles = Math.max(1, Math.floor(options.maxVehicles ?? 30));
        this.spawnMinRadius = options.spawnMinRadius ?? 45;
        this.spawnRadius = options.spawnRadius ?? 190;
        this.despawnRadius = options.despawnRadius ?? 240;
        this.random = mulberry32(hashSeed(this.seed, 0x7a11f1c));
    }

    get vehicles(): readonly TrafficVehicleState[] {
        return this.states;
    }

    get count(): number {
        return this.fleet.length;
    }

    update(dt: number, playerPose?: TrafficPlayerPose | null): readonly TrafficVehicleState[] {
        if (!(dt > 0) || !Number.isFinite(dt)) return this.states;
        const step = Math.min(dt, MAX_STEP_S);
        if (playerPose && Number.isFinite(playerPose.x) && Number.isFinite(playerPose.y)) {
            this.player.x = playerPose.x;
            this.player.y = playerPose.y;
        }
        this.timeS += step;
        this.despawnFar();
        this.spawn();
        for (const v of this.fleet) this.planStep(v);
        for (const v of this.fleet) this.advance(v, step);
        return this.states;
    }

    signalAt(ix: number, iy: number): { ew: SignalColor; ns: SignalColor } {
        return trafficSignalState(ix, iy, this.timeS);
    }

    signalsNear(x: number, y: number, radius: number): TrafficSignalState[] {
        const result: TrafficSignalState[] = [];
        const minIx = Math.floor((x - radius) / CITY_BLOCK_M);
        const maxIx = Math.ceil((x + radius) / CITY_BLOCK_M);
        const minIy = Math.floor((y - radius) / CITY_BLOCK_M);
        const maxIy = Math.ceil((y + radius) / CITY_BLOCK_M);
        for (let ix = minIx; ix <= maxIx; ix += 1) {
            for (let iy = minIy; iy <= maxIy; iy += 1) {
                const sx = ix * CITY_BLOCK_M;
                const sy = iy * CITY_BLOCK_M;
                if (Math.hypot(sx - x, sy - y) > radius) continue;
                const signal = trafficSignalState(ix, iy, this.timeS);
                result.push({ ix, iy, x: sx, y: sy, ew: signal.ew, ns: signal.ns });
            }
        }
        result.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
        return result;
    }

    private despawnFar(): void {
        const px = this.player.x;
        const py = this.player.y;
        for (let index = this.fleet.length - 1; index >= 0; index -= 1) {
            const v = this.fleet[index]!;
            const gone =
                Math.hypot(v.x - px, v.y - py) > this.despawnRadius ||
                !Number.isFinite(v.x + v.y + v.heading + v.speed + v.s);
            if (!gone) continue;
            this.releaseLock(v);
            this.fleet.splice(index, 1);
            this.states.splice(index, 1);
        }
    }

    private spawn(): void {
        if (!this.populated) {
            this.populated = true;
            for (let i = 0; i < this.maxVehicles; i += 1) {
                if (!this.trySpawn()) break;
            }
            this.nextSpawnAt = this.timeS + SPAWN_INTERVAL_S;
            return;
        }
        if (this.timeS < this.nextSpawnAt) return;
        this.nextSpawnAt = this.timeS + SPAWN_INTERVAL_S;
        for (let i = 0; i < SPAWN_BATCH && this.fleet.length < this.maxVehicles; i += 1) {
            if (!this.trySpawn()) break;
        }
    }

    private trySpawn(): boolean {
        const rng = this.random;
        const px = this.player.x;
        const py = this.player.y;
        const baseIx = Math.round(px / CITY_BLOCK_M);
        const baseIy = Math.round(py / CITY_BLOCK_M);
        for (let attempt = 0; attempt < 12; attempt += 1) {
            const ix = baseIx + Math.floor(rng() * 5) - 2;
            const iy = baseIy + Math.floor(rng() * 5) - 2;
            const d = Math.floor(rng() * 4);
            const lane = Math.floor(rng() * 4);
            const s = SPAWN_S_MIN + rng() * (SPAWN_S_MAX - SPAWN_S_MIN);
            const leg: Leg = { ax: ix * CITY_BLOCK_M, ay: iy * CITY_BLOCK_M, d, lane };
            const x = lanePointX(leg, s);
            const y = lanePointY(leg, s);
            const distance = Math.hypot(x - px, y - py);
            if (distance < this.spawnMinRadius || distance > this.spawnRadius) continue;
            if (!this.spawnClear(leg, s)) continue;

            const kind = pickKind(rng);
            const size = TRAFFIC_VEHICLE_SIZE[kind];
            const color = pickColor(kind, rng);
            const driverFactor = 0.88 + rng() * 0.18;
            const vmax = TRAFFIC_LANE_SPEEDS_MPS[lane]! * KIND_FACTOR[kind] * driverFactor;
            const id = this.nextVehicleId;
            this.nextVehicleId += 1;
            const state: TrafficVehicleState = {
                id,
                x,
                y,
                heading: DIR_ANGLE[d]!,
                speed: 0,
                kind,
                braking: false,
                color,
            };
            const vehicle: Vehicle = {
                id,
                kind,
                color,
                len: size.length,
                width: size.width,
                vmax,
                leg,
                s,
                speed: vmax * 0.55,
                plan: STRAIGHT_PLAN,
                nextLeg: leg,
                arc: null,
                lockKey: null,
                lockReleaseS: CITY_ROAD_HALF_M + size.length * 0.5,
                x,
                y,
                heading: DIR_ANGLE[d]!,
                braking: false,
                target: 0,
                gap: Infinity,
                state,
            };
            state.speed = vehicle.speed;
            this.fleet.push(vehicle);
            this.states.push(state);
            this.setPlan(vehicle);
            return true;
        }
        return false;
    }

    private spawnClear(leg: Leg, s: number): boolean {
        for (const o of this.fleet) {
            if (sameLeg(o.leg, leg) && Math.abs(o.s - s) < SPAWN_CLEARANCE_M) return false;
            if (
                o.arc &&
                sameLeg(o.nextLeg, leg) &&
                Math.abs(o.arc.sEndArc - s) < SPAWN_CLEARANCE_M
            ) {
                return false;
            }
        }
        return true;
    }

    private stopLineS(v: Vehicle): number {
        return STOP_LINE_S - v.len * 0.5 - STOP_MARGIN_M;
    }

    private releaseLock(v: Vehicle): void {
        if (v.lockKey === null) return;
        if (this.locks.get(v.lockKey) === v.id) this.locks.delete(v.lockKey);
        v.lockKey = null;
    }

    /** Reserves the next intersection for this vehicle when the light and the exit allow it. */
    private tryAcquire(v: Vehicle, stopS: number): boolean {
        const key = nodeKey(v.nextLeg.ax, v.nextLeg.ay);
        const holder = this.locks.get(key);
        if (holder !== undefined && holder !== v.id) return false;
        const signal = trafficSignalState(
            Math.round(v.nextLeg.ax / CITY_BLOCK_M),
            Math.round(v.nextLeg.ay / CITY_BLOCK_M),
            this.timeS,
        );
        const eastWest = v.leg.d === 0 || v.leg.d === 2;
        const color = eastWest ? signal.ew : signal.ns;
        if (color === "red") return false;
        if (color === "amber") {
            const dist = stopS - v.s;
            const stopDistance = (v.speed * v.speed) / (2 * AMBER_STOP_MPS2) + 0.5;
            if (dist > stopDistance) return false;
        }
        // Do not block the box: the exit lane needs room to take this vehicle completely.
        const clearance =
            Math.max(v.plan.sEndArc, CITY_ROAD_HALF_M) + v.len + 2 * TRAFFIC_MIN_GAP_M + 4;
        for (const o of this.fleet) {
            if (o === v) continue;
            if (sameLeg(o.leg, v.nextLeg) && o.s < clearance) return false;
        }
        this.locks.set(key, v.id);
        v.lockKey = key;
        return true;
    }

    private planStep(v: Vehicle): void {
        let gap = this.trafficGap(v);
        const playerGap = this.playerGap(v);
        if (playerGap < gap) gap = playerGap;
        v.gap = gap;

        let target = v.vmax;
        if (gap < Infinity) {
            target = Math.min(target, Math.max(0, (gap - TRAFFIC_MIN_GAP_M) / HEADWAY_S));
        }
        if (!v.arc && v.lockKey === null) {
            const stopS = this.stopLineS(v);
            const dist = stopS - v.s;
            if (dist <= ACQUIRE_DISTANCE_M && dist > -0.05) {
                this.tryAcquire(v, stopS);
            }
            if (v.lockKey === null) {
                if (dist >= 0) {
                    target = Math.min(target, Math.sqrt(2 * STOP_COMFORT_MPS2 * dist));
                } else {
                    target = 0;
                }
            }
        }
        v.target = Math.max(0, target);
        v.braking = v.target <= 0.05 || v.target < v.speed - 0.25;
    }

    /** Bumper gap to the nearest obstacle on the vehicle's own path (not the player). */
    private trafficGap(v: Vehicle): number {
        let gap = Infinity;
        const ownHalf = v.len * 0.5;
        if (v.arc) {
            const remain = v.arc.length - v.arc.progress;
            const next = v.nextLeg;
            const endS = v.arc.sEndArc;
            for (const o of this.fleet) {
                if (o === v || !sameLeg(o.leg, next)) continue;
                const candidate = remain + (o.s - endS) - ownHalf - o.len * 0.5;
                if (candidate < gap) gap = candidate;
            }
            return gap;
        }
        const plan = v.plan;
        const next = v.nextLeg;
        const toExit = plan.sStartArc - v.s + plan.length;
        for (const o of this.fleet) {
            if (o === v) continue;
            const halves = ownHalf + o.len * 0.5;
            if (sameLeg(o.leg, v.leg) && o.s > v.s) {
                const candidate = o.s - v.s - halves;
                if (candidate < gap) gap = candidate;
            }
            if (sameLeg(o.leg, next)) {
                const candidate = toExit + (o.s - plan.sEndArc) - halves;
                if (candidate < gap) gap = candidate;
            }
        }
        return gap;
    }

    private playerGap(v: Vehicle): number {
        const cos = Math.cos(v.heading);
        const sin = Math.sin(v.heading);
        const relX = this.player.x - v.x;
        const relY = this.player.y - v.y;
        const ahead = relX * cos + relY * sin;
        const lateral = -relX * sin + relY * cos;
        if (ahead <= 0 || Math.abs(lateral) > v.width * 0.5 + PLAYER_HALF_WIDTH_M) return Infinity;
        return ahead - v.len * 0.5 - PLAYER_HALF_LENGTH_M;
    }

    private setPlan(v: Vehicle): void {
        const leg = v.leg;
        const off = TRAFFIC_LANE_OFFSETS[leg.lane]!;
        const nextD = this.random() < TURN_PROBABILITY ? (leg.d + 1) & 3 : leg.d;
        const bx = leg.ax + DIR_X[leg.d]! * CITY_BLOCK_M;
        const by = leg.ay + DIR_Y[leg.d]! * CITY_BLOCK_M;
        v.nextLeg = { ax: bx, ay: by, d: nextD, lane: leg.lane };
        if (nextD === leg.d) {
            v.plan = {
                dNext: nextD,
                sStartArc: CITY_BLOCK_M,
                sEndArc: 0,
                points: null,
                cum: null,
                length: 0,
            };
            return;
        }
        // Right turn around the near corner: the incoming and outgoing lane lines meet at
        // C = B + rightIn * off + rightOut * off; the arc is a tangent-continuous quadratic
        // Bezier from C - e * inDir to C + e * outDir.
        const sStartArc = CITY_BLOCK_M - off - TURN_CUT_M;
        const sEndArc = off + TURN_CUT_M;
        const cx = bx + RIGHT_X[leg.d]! * off + RIGHT_X[nextD]! * off;
        const cy = by + RIGHT_Y[leg.d]! * off + RIGHT_Y[nextD]! * off;
        const p0x = leg.ax + DIR_X[leg.d]! * sStartArc + RIGHT_X[leg.d]! * off;
        const p0y = leg.ay + DIR_Y[leg.d]! * sStartArc + RIGHT_Y[leg.d]! * off;
        const p2x = bx + DIR_X[nextD]! * sEndArc + RIGHT_X[nextD]! * off;
        const p2y = by + DIR_Y[nextD]! * sEndArc + RIGHT_Y[nextD]! * off;
        const arc = buildArc(p0x, p0y, cx, cy, p2x, p2y);
        v.plan = {
            dNext: nextD,
            sStartArc,
            sEndArc,
            points: arc.points,
            cum: arc.cum,
            length: arc.length,
        };
    }

    private advance(v: Vehicle, dt: number): void {
        const rate = v.target > v.speed ? ACCEL_MPS2 : BRAKE_MPS2;
        v.speed = moveTowards(v.speed, v.target, rate * dt);
        const free = v.speed * dt;
        let step = free;
        if (v.gap < Infinity) step = Math.min(step, Math.max(0, v.gap - TRAFFIC_MIN_GAP_M));

        if (v.arc) {
            if (step < free) v.speed = step / dt;
            v.arc.progress += step;
            if (v.arc.progress >= v.arc.length) this.finishArc(v);
        } else {
            let limit = v.s + step;
            if (v.lockKey === null) {
                const stopS = this.stopLineS(v);
                if (v.s <= stopS) limit = Math.min(limit, stopS);
            }
            const moved = Math.max(0, limit - v.s);
            if (moved < free) v.speed = moved / dt;
            v.s += moved;

            const plan = v.plan;
            if (v.s >= plan.sStartArc) {
                if (plan.length > 1e-6 && plan.points && plan.cum) {
                    const leftover = v.s - plan.sStartArc;
                    v.s = plan.sStartArc;
                    v.arc = {
                        points: plan.points,
                        cum: plan.cum,
                        length: plan.length,
                        progress: leftover,
                        sEndArc: plan.sEndArc,
                    };
                    if (leftover >= plan.length) this.finishArc(v);
                } else {
                    const leftover = v.s - plan.sStartArc;
                    v.leg = v.nextLeg;
                    v.s = leftover;
                    this.setPlan(v);
                }
            }
        }

        // The lock is released once the vehicle's rear has cleared the intersection box.
        if (
            v.lockKey !== null &&
            v.lockKey === nodeKey(v.leg.ax, v.leg.ay) &&
            v.s >= v.lockReleaseS
        ) {
            this.releaseLock(v);
        }
        this.updatePose(v);
    }

    private finishArc(v: Vehicle): void {
        const arc = v.arc!;
        const leftover = arc.progress - arc.length;
        v.leg = v.nextLeg;
        v.s = arc.sEndArc + Math.max(0, leftover);
        v.arc = null;
        this.setPlan(v);
    }

    private updatePose(v: Vehicle): void {
        if (v.arc) {
            const sample = sampleArc(v.arc, v.arc.progress);
            v.x = sample.x;
            v.y = sample.y;
            v.heading = sample.heading;
        } else {
            v.x = lanePointX(v.leg, v.s);
            v.y = lanePointY(v.leg, v.s);
            v.heading = DIR_ANGLE[v.leg.d]!;
        }
        const state = v.state;
        state.x = v.x;
        state.y = v.y;
        state.heading = v.heading;
        state.speed = v.speed;
        state.braking = v.braking;
    }
}
