import { CITY_BLOCK_M, CITY_ROAD_HALF_M } from "../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../simulation/world/SeededNoise";
import {
    ACQUIRE_DISTANCE_M,
    buildArc,
    DIR_ANGLE,
    DIR_X,
    DIR_Y,
    HEADWAY_S,
    KIND_FACTOR,
    lanePointX,
    lanePointY,
    MAX_STEP_S,
    nodeKey,
    pickColor,
    pickKind,
    PLAYER_HALF_LENGTH_M,
    PLAYER_HALF_WIDTH_M,
    RIGHT_X,
    RIGHT_Y,
    sameLeg,
    SPAWN_BATCH,
    SPAWN_CLEARANCE_M,
    SPAWN_INTERVAL_S,
    SPAWN_S_MAX,
    SPAWN_S_MIN,
    STRAIGHT_PLAN,
    STOP_COMFORT_MPS2,
    STOP_LINE_S,
    STOP_MARGIN_M,
    TRAFFIC_LANE_OFFSETS,
    TRAFFIC_LANE_SPEEDS_MPS,
    TRAFFIC_MIN_GAP_M,
    TRAFFIC_VEHICLE_SIZE,
    trafficSignalState,
    TURN_CUT_M,
    TURN_PROBABILITY,
    type CityTrafficOptions,
    type Leg,
    type SignalColor,
    type TrafficPlayerPose,
    type TrafficSignalState,
    type TrafficVehicleState,
    type Vehicle,
    AMBER_STOP_MPS2,
} from "./trafficModel";
import { advanceVehicle } from "./trafficMotion";

export type {
    CityTrafficOptions,
    SignalColor,
    TrafficPlayerPose,
    TrafficSignalState,
    TrafficVehicleKind,
    TrafficVehicleState,
} from "./trafficModel";
export {
    TRAFFIC_LANE_OFFSETS,
    TRAFFIC_LANE_SPEEDS_MPS,
    TRAFFIC_LANE_WIDTH_M,
    TRAFFIC_MIN_GAP_M,
    TRAFFIC_SIGNAL_CYCLE_S,
    TRAFFIC_VEHICLE_SIZE,
    trafficSignalState,
} from "./trafficModel";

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

    readonly random: () => number;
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
        for (const v of this.fleet) advanceVehicle(this, v, step);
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

    stopLineS(v: Vehicle): number {
        return STOP_LINE_S - v.len * 0.5 - STOP_MARGIN_M;
    }

    releaseLock(v: Vehicle): void {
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

    setPlan(v: Vehicle): void {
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
}
