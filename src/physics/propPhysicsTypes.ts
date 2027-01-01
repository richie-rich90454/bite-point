import type { HP_BodyId, HP_ShapeId } from "@babylonjs/havok";

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
export type PhysicsBackend = "havok" | "fallback";
export type PropShapeKind = "box" | "sphere" | "cone";

export interface PropBodyOptions {
    position?: Vec3;
    rotation?: Quat;
    velocity?: Vec3;
    angularVelocity?: Vec3;
    massKg?: number;
    friction?: number;
    restitution?: number;
    collisionGroup?: number;
    collisionMask?: number;
    linearDamping?: number;
    angularDamping?: number;
    kinematic?: boolean;
}

export interface PropPhysicsOptions {
    maxBodies?: number;
    fixedTimeStep?: number;
    maxSubSteps?: number;
    gravity?: Vec3;
    groundY?: number | null;
    sleepSpeed?: number;
    sleepDelayS?: number;
    initTimeoutMs?: number;
    wasmBinary?: ArrayBuffer | Uint8Array;
    forceFallback?: boolean;
}

export interface PropHandle {
    readonly id: number;
    readonly kind: PropShapeKind;
}

export interface PropTransform {
    position: Vec3;
    rotation: Quat;
}

export interface BodyRecord {
    handle: PropHandle;
    halfExtents: Vec3;
    radius: number;
    height: number;
    position: Vec3;
    rotation: Quat;
    velocity: Vec3;
    angularVelocity: Vec3;
    massKg: number;
    friction: number;
    restitution: number;
    collisionGroup: number;
    collisionMask: number;
    linearDamping: number;
    angularDamping: number;
    kinematic: boolean;
    sleeping: boolean;
    sleepTimer: number;
    bodyId: HP_BodyId | null;
    shapeId: HP_ShapeId | null;
}

const SIMD_PROBE = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253,
    15, 253, 98, 11,
]);

export const DEFAULT_GRAVITY: Vec3 = [0, -9.81, 0];
export const DEFAULT_MAX_BODIES = 128;
export const DEFAULT_FIXED_STEP = 1 / 60;
export const DEFAULT_MAX_SUBSTEPS = 4;
export const DEFAULT_SLEEP_SPEED = 0.08;
export const DEFAULT_SLEEP_DELAY = 0.5;
export const DEFAULT_INIT_TIMEOUT_MS = 4000;

export function hasWasmSimd(): boolean {
    try {
        return (
            typeof WebAssembly !== "undefined" &&
            typeof WebAssembly.validate === "function" &&
            WebAssembly.validate(SIMD_PROBE)
        );
    } catch {
        return false;
    }
}

export function finiteVec3(value: Vec3 | undefined, fallback: Vec3): Vec3 {
    if (!value) return [fallback[0], fallback[1], fallback[2]];
    return [
        Number.isFinite(value[0]) ? value[0] : fallback[0],
        Number.isFinite(value[1]) ? value[1] : fallback[1],
        Number.isFinite(value[2]) ? value[2] : fallback[2],
    ];
}

export function finiteQuat(value: Quat | undefined, fallback: Quat): Quat {
    if (!value) return [fallback[0], fallback[1], fallback[2], fallback[3]];
    return [
        Number.isFinite(value[0]) ? value[0] : fallback[0],
        Number.isFinite(value[1]) ? value[1] : fallback[1],
        Number.isFinite(value[2]) ? value[2] : fallback[2],
        Number.isFinite(value[3]) ? value[3] : fallback[3],
    ];
}

export function positiveOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function nonNegativeOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function unitOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value)
        ? Math.min(1, Math.max(0, value))
        : fallback;
}
