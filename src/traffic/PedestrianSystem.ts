import { moveTowards, wrapAngle } from "../simulation/core/MathUtils";
import { CITY_BLOCK_M, CITY_ROAD_HALF_M, CITY_SIDEWALK_M } from "../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../simulation/world/SeededNoise";
import { trafficSignalState, type TrafficPlayerPose } from "./CityTrafficSystem";

export type PedestrianKind = "adult" | "child" | "senior";
export type PedestrianPhase = "walk" | "wait" | "cross";

export interface PedestrianState {
    id: number;
    x: number;
    y: number;
    heading: number;
    speed: number;
    phase: PedestrianPhase;
    kind: PedestrianKind;
}

export interface PedestrianOptions {
    seed?: number;
    maxPedestrians?: number;
    spawnMinRadius?: number;
    spawnRadius?: number;
    despawnRadius?: number;
}

/** Sidewalk strip center line: CITY_ROAD_HALF_M + half of the 5 m sidewalk. */
export const PEDESTRIAN_SIDEWALK_OFFSET_M = CITY_ROAD_HALF_M + CITY_SIDEWALK_M / 2;

const SIDE_M = CITY_BLOCK_M - PEDESTRIAN_SIDEWALK_OFFSET_M * 2;
const LOOP_M = SIDE_M * 4;
const CROSSING_M = PEDESTRIAN_SIDEWALK_OFFSET_M * 2;
const WALK_BAND_M = 1.5;
const CORNER_CROSS_PROBABILITY = 0.42;
const CROSS_SPEED_FACTOR = 1.25;
const HURRY_FACTOR = 1.55;
const AVOID_RADIUS_M = 4.5;
const AVOID_RELEASE_RADIUS_M = 6.5;
const BIAS_RATE_MPS = 2.2;
const MAX_STEP_S = 0.1;
const SPAWN_INTERVAL_S = 0.4;
const SPAWN_BATCH = 4;
const SPAWN_CLEARANCE_M = 3;

interface LoopPoint {
    x: number;
    y: number;
    nx: number;
    ny: number;
    heading: number;
}

/** Block loop walks the four sidewalk strips around a 120 m block, 18.5 m off the road lines. */
function loopPoint(blockX: number, blockY: number, u: number): LoopPoint {
    const x0 = blockX * CITY_BLOCK_M + PEDESTRIAN_SIDEWALK_OFFSET_M;
    const y0 = blockY * CITY_BLOCK_M + PEDESTRIAN_SIDEWALK_OFFSET_M;
    const sideIndex = Math.floor(u / SIDE_M);
    const side = sideIndex % 4;
    const local = u - sideIndex * SIDE_M;
    if (side === 0) return { x: x0 + local, y: y0, nx: 0, ny: 1, heading: 0 };
    if (side === 1) return { x: x0 + SIDE_M, y: y0 + local, nx: -1, ny: 0, heading: Math.PI / 2 };
    if (side === 2)
        return { x: x0 + SIDE_M - local, y: y0 + SIDE_M, nx: 0, ny: -1, heading: Math.PI };
    return { x: x0, y: y0 + SIDE_M - local, nx: 1, ny: 0, heading: -Math.PI / 2 };
}

function wrapU(u: number): number {
    return ((u % LOOP_M) + LOOP_M) % LOOP_M;
}

interface CrossOption {
    cx: number;
    cy: number;
    tx: number;
    ty: number;
    targetBlockX: number;
    targetBlockY: number;
    targetCorner: number;
    axis: "x" | "y";
}

function cornerCrossings(
    blockX: number,
    blockY: number,
    corner: number,
): [CrossOption, CrossOption] {
    const base = loopPoint(blockX, blockY, corner * SIDE_M);
    const makeOption = (
        tx: number,
        ty: number,
        targetBlockX: number,
        targetBlockY: number,
        axis: "x" | "y",
    ): CrossOption => {
        const tx0 = targetBlockX * CITY_BLOCK_M + PEDESTRIAN_SIDEWALK_OFFSET_M;
        const ty0 = targetBlockY * CITY_BLOCK_M + PEDESTRIAN_SIDEWALK_OFFSET_M;
        let targetCorner: number;
        if (Math.abs(tx - tx0) < 0.01) targetCorner = Math.abs(ty - ty0) < 0.01 ? 0 : 3;
        else targetCorner = Math.abs(ty - ty0) < 0.01 ? 1 : 2;
        return { cx: base.x, cy: base.y, tx, ty, targetBlockX, targetBlockY, targetCorner, axis };
    };
    // Across the north-south road (moving in x).
    const acrossX =
        corner === 0 || corner === 3
            ? makeOption(base.x - CROSSING_M, base.y, blockX - 1, blockY, "x")
            : makeOption(base.x + CROSSING_M, base.y, blockX + 1, blockY, "x");
    // Across the east-west road (moving in y).
    const acrossY =
        corner === 0 || corner === 1
            ? makeOption(base.x, base.y - CROSSING_M, blockX, blockY - 1, "y")
            : makeOption(base.x, base.y + CROSSING_M, blockX, blockY + 1, "y");
    return [acrossX, acrossY];
}

interface Crossing {
    cx: number;
    cy: number;
    tx: number;
    ty: number;
    targetBlockX: number;
    targetBlockY: number;
    targetCorner: number;
    axis: "x" | "y";
    midX: number;
    midY: number;
    progress: number;
}

interface Ped {
    id: number;
    kind: PedestrianKind;
    blockX: number;
    blockY: number;
    u: number;
    dir: 1 | -1;
    speed: number;
    bias: number;
    biasRest: number;
    biasTarget: number;
    waiting: Crossing | null;
    crossing: Crossing | null;
    x: number;
    y: number;
    heading: number;
    phase: PedestrianPhase;
    speedNow: number;
    state: PedestrianState;
}

function walkSignalOn(crossing: Crossing, timeS: number): boolean {
    const ix = Math.round(crossing.midX / CITY_BLOCK_M);
    const iy = Math.round(crossing.midY / CITY_BLOCK_M);
    const signal = trafficSignalState(ix, iy, timeS);
    // Pedestrians cross parallel to the green traffic and only while it is green.
    return crossing.axis === "x" ? signal.ew === "green" : signal.ns === "green";
}

/**
 * Deterministic sidewalk pedestrians: walk the loop around a 120 m block, wait for the
 * walk signal at corners, cross on the marked crosswalks, sidestep the player car and
 * spawn/despawn around the player. Shares the signal clock with CityTrafficSystem
 * (both start at timeS = 0 and are expected to be stepped with the same dt).
 */
export class PedestrianSystem {
    readonly seed: number;
    readonly maxPedestrians: number;
    readonly spawnMinRadius: number;
    readonly spawnRadius: number;
    readonly despawnRadius: number;
    timeS = 0;

    private readonly random: () => number;
    private readonly peds: Ped[] = [];
    private readonly states: PedestrianState[] = [];
    private readonly player: TrafficPlayerPose = { x: 0, y: 0 };
    private nextPedId = 1;
    private nextSpawnAt = 0;
    private populated = false;

    constructor(options: PedestrianOptions = {}) {
        this.seed = options.seed ?? 1101;
        this.maxPedestrians = Math.max(1, Math.floor(options.maxPedestrians ?? 40));
        this.spawnMinRadius = options.spawnMinRadius ?? 28;
        this.spawnRadius = options.spawnRadius ?? 115;
        this.despawnRadius = options.despawnRadius ?? 160;
        this.random = mulberry32(hashSeed(this.seed, 0x9ed3571));
    }

    get pedestrians(): readonly PedestrianState[] {
        return this.states;
    }

    get count(): number {
        return this.peds.length;
    }

    update(dt: number, playerPose?: TrafficPlayerPose | null): readonly PedestrianState[] {
        if (!(dt > 0) || !Number.isFinite(dt)) return this.states;
        const step = Math.min(dt, MAX_STEP_S);
        if (playerPose && Number.isFinite(playerPose.x) && Number.isFinite(playerPose.y)) {
            this.player.x = playerPose.x;
            this.player.y = playerPose.y;
        }
        this.timeS += step;
        this.despawnFar();
        this.spawn();
        for (const p of this.peds) this.stepPed(p, step);
        for (const p of this.peds) {
            const st = p.state;
            st.x = p.x;
            st.y = p.y;
            st.heading = p.heading;
            st.speed = p.speedNow;
            st.phase = p.phase;
        }
        return this.states;
    }

    private despawnFar(): void {
        const px = this.player.x;
        const py = this.player.y;
        for (let index = this.peds.length - 1; index >= 0; index -= 1) {
            const p = this.peds[index]!;
            const gone =
                Math.hypot(p.x - px, p.y - py) > this.despawnRadius ||
                !Number.isFinite(p.x + p.y + p.heading + p.u);
            if (!gone) continue;
            this.peds.splice(index, 1);
            this.states.splice(index, 1);
        }
    }

    private spawn(): void {
        if (!this.populated) {
            this.populated = true;
            for (let i = 0; i < this.maxPedestrians; i += 1) {
                if (!this.trySpawn()) break;
            }
            this.nextSpawnAt = this.timeS + SPAWN_INTERVAL_S;
            return;
        }
        if (this.timeS < this.nextSpawnAt) return;
        this.nextSpawnAt = this.timeS + SPAWN_INTERVAL_S;
        for (let i = 0; i < SPAWN_BATCH && this.peds.length < this.maxPedestrians; i += 1) {
            if (!this.trySpawn()) break;
        }
    }

    private trySpawn(): boolean {
        const rng = this.random;
        const baseX = Math.floor(this.player.x / CITY_BLOCK_M);
        const baseY = Math.floor(this.player.y / CITY_BLOCK_M);
        for (let attempt = 0; attempt < 12; attempt += 1) {
            const blockX = baseX + Math.floor(rng() * 5) - 2;
            const blockY = baseY + Math.floor(rng() * 5) - 2;
            const u = rng() * LOOP_M;
            const dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
            const lp = loopPoint(blockX, blockY, u);
            const distance = Math.hypot(lp.x - this.player.x, lp.y - this.player.y);
            if (distance < this.spawnMinRadius || distance > this.spawnRadius) continue;
            let blocked = false;
            for (const o of this.peds) {
                if (Math.hypot(o.x - lp.x, o.y - lp.y) < SPAWN_CLEARANCE_M) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;

            const kindRoll = rng();
            const kind: PedestrianKind =
                kindRoll < 0.72 ? "adult" : kindRoll < 0.88 ? "senior" : "child";
            const speed =
                kind === "senior"
                    ? 0.85 + rng() * 0.2
                    : kind === "child"
                      ? 1.0 + rng() * 0.25
                      : 1.15 + rng() * 0.35;
            const biasRest = (rng() - 0.5) * 1.0;
            const id = this.nextPedId;
            this.nextPedId += 1;
            const state: PedestrianState = {
                id,
                x: lp.x,
                y: lp.y,
                heading: dir > 0 ? lp.heading : wrapAngle(lp.heading + Math.PI),
                speed,
                phase: "walk",
                kind,
            };
            const ped: Ped = {
                id,
                kind,
                blockX,
                blockY,
                u,
                dir,
                speed,
                bias: 0,
                biasRest,
                biasTarget: biasRest,
                waiting: null,
                crossing: null,
                x: lp.x,
                y: lp.y,
                heading: state.heading,
                phase: "walk",
                speedNow: speed,
                state,
            };
            this.peds.push(ped);
            this.states.push(state);
            return true;
        }
        return false;
    }

    private stepPed(p: Ped, dt: number): void {
        const playerDistance = Math.hypot(p.x - this.player.x, p.y - this.player.y);
        const nearPlayer = playerDistance < AVOID_RADIUS_M;
        if (p.crossing) {
            p.biasTarget = 0;
        } else if (nearPlayer) {
            // Step toward the block interior, away from the road and the player.
            p.biasTarget = WALK_BAND_M;
        } else if (playerDistance > AVOID_RELEASE_RADIUS_M) {
            p.biasTarget = p.biasRest;
        }
        p.bias = moveTowards(p.bias, p.biasTarget, BIAS_RATE_MPS * dt);

        if (!p.crossing && p.waiting && walkSignalOn(p.waiting, this.timeS)) {
            p.crossing = p.waiting;
            p.waiting = null;
            p.crossing.progress = 0;
        }
        if (p.crossing) {
            const c = p.crossing;
            c.progress += p.speed * CROSS_SPEED_FACTOR * (nearPlayer ? HURRY_FACTOR : 1) * dt;
            if (c.progress < CROSSING_M) {
                const t = c.progress / CROSSING_M;
                p.x = c.cx + (c.tx - c.cx) * t;
                p.y = c.cy + (c.ty - c.cy) * t;
                p.heading = Math.atan2(c.ty - c.cy, c.tx - c.cx);
                p.phase = "cross";
                p.speedNow = p.speed * CROSS_SPEED_FACTOR;
                return;
            }
            p.blockX = c.targetBlockX;
            p.blockY = c.targetBlockY;
            p.u = c.targetCorner * SIDE_M;
            p.dir = this.random() < 0.5 ? 1 : -1;
            p.crossing = null;
        }
        if (p.waiting) {
            const target = p.waiting;
            p.heading = Math.atan2(target.ty - target.cy, target.tx - target.cx);
            this.placeOnLoop(p);
            p.heading = Math.atan2(target.ty - target.cy, target.tx - target.cx);
            p.phase = "wait";
            p.speedNow = 0;
            return;
        }

        let distance = p.speed * dt;
        let guard = 0;
        while (distance > 1e-9 && guard < 4 && !p.waiting) {
            guard += 1;
            const nextU =
                p.dir > 0
                    ? (Math.floor(p.u / SIDE_M) + 1) * SIDE_M
                    : (Math.ceil(p.u / SIDE_M - 1e-9) - 1) * SIDE_M;
            const gap = p.dir > 0 ? nextU - p.u : p.u - nextU;
            if (distance < gap) {
                p.u = wrapU(p.u + p.dir * distance);
                distance = 0;
                break;
            }
            distance -= gap;
            p.u = wrapU(nextU);
            const corner = ((Math.round(nextU / SIDE_M) % 4) + 4) % 4;
            this.arriveCorner(p, corner);
        }
        this.placeOnLoop(p);
        p.phase = p.waiting ? "wait" : "walk";
        p.speedNow = p.waiting ? 0 : p.speed;
    }

    private arriveCorner(p: Ped, corner: number): void {
        if (this.random() >= CORNER_CROSS_PROBABILITY) return;
        const options = cornerCrossings(p.blockX, p.blockY, corner);
        const option = options[this.random() < 0.5 ? 0 : 1]!;
        p.waiting = {
            cx: option.cx,
            cy: option.cy,
            tx: option.tx,
            ty: option.ty,
            targetBlockX: option.targetBlockX,
            targetBlockY: option.targetBlockY,
            targetCorner: option.targetCorner,
            axis: option.axis,
            midX: (option.cx + option.tx) / 2,
            midY: (option.cy + option.ty) / 2,
            progress: 0,
        };
    }

    private placeOnLoop(p: Ped): void {
        const lp = loopPoint(p.blockX, p.blockY, p.u);
        p.x = lp.x + lp.nx * p.bias;
        p.y = lp.y + lp.ny * p.bias;
        p.heading = p.dir > 0 ? lp.heading : wrapAngle(lp.heading + Math.PI);
    }
}
