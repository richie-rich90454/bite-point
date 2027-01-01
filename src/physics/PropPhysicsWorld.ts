import type { HP_BodyId, HP_ShapeId, HP_WorldId, HavokPhysicsWithBindings } from "@babylonjs/havok";
import { stepFallback, updateSleep } from "./propPhysicsFallback";
import {
    createHavokBody,
    initializeHavok,
    releaseHavokBody,
    releaseHavokWorld,
    syncHavokBodies,
} from "./propHavokBinding";
import {
    DEFAULT_FIXED_STEP,
    DEFAULT_GRAVITY,
    DEFAULT_MAX_BODIES,
    DEFAULT_MAX_SUBSTEPS,
    DEFAULT_SLEEP_DELAY,
    DEFAULT_SLEEP_SPEED,
    finiteQuat,
    finiteVec3,
    nonNegativeOr,
    positiveOr,
    unitOr,
    type BodyRecord,
    type PhysicsBackend,
    type PropBodyOptions,
    type PropHandle,
    type PropPhysicsOptions,
    type PropShapeKind,
    type PropTransform,
    type Vec3,
} from "./propPhysicsTypes";

export type {
    PhysicsBackend,
    PropBodyOptions,
    PropHandle,
    PropPhysicsOptions,
    PropShapeKind,
    PropTransform,
    Quat,
    Vec3,
} from "./propPhysicsTypes";
export { hasWasmSimd } from "./propPhysicsTypes";

// Internal state is readable by the sibling physics modules that run the Havok and
// fallback solvers, so it stays public instead of private.
export class PropPhysicsWorld {
    readonly maxBodies: number;
    readonly fixedTimeStep: number;
    readonly maxSubSteps: number;
    readonly gravity: Vec3;
    readonly groundY: number | null;
    readonly sleepSpeed: number;
    readonly sleepDelayS: number;

    readonly options: PropPhysicsOptions;
    backendValue: PhysicsBackend = "fallback";
    fallbackReasonValue: string | null = null;
    readonly bodies = new Map<number, BodyRecord>();
    nextId = 1;
    accumulator = 0;
    disposed = false;
    havok: HavokPhysicsWithBindings | null = null;
    worldId: HP_WorldId | null = null;
    groundBodyId: HP_BodyId | null = null;
    groundShapeId: HP_ShapeId | null = null;

    private constructor(options: PropPhysicsOptions) {
        this.options = options;
        this.maxBodies = Math.max(1, Math.floor(positiveOr(options.maxBodies, DEFAULT_MAX_BODIES)));
        this.fixedTimeStep = positiveOr(options.fixedTimeStep, DEFAULT_FIXED_STEP);
        this.maxSubSteps = Math.max(
            1,
            Math.floor(positiveOr(options.maxSubSteps, DEFAULT_MAX_SUBSTEPS)),
        );
        this.gravity = finiteVec3(options.gravity, DEFAULT_GRAVITY);
        this.groundY = options.groundY === null ? null : (options.groundY ?? 0);
        this.sleepSpeed = nonNegativeOr(options.sleepSpeed, DEFAULT_SLEEP_SPEED);
        this.sleepDelayS = nonNegativeOr(options.sleepDelayS, DEFAULT_SLEEP_DELAY);
    }

    get backend(): PhysicsBackend {
        return this.backendValue;
    }

    get fallbackReason(): string | null {
        return this.fallbackReasonValue;
    }

    static async create(options: PropPhysicsOptions = {}): Promise<PropPhysicsWorld> {
        const world = new PropPhysicsWorld(options);
        await world.initialize();
        return world;
    }

    get bodyCount(): number {
        return this.bodies.size;
    }

    get isDisposed(): boolean {
        return this.disposed;
    }

    addBox(halfExtents: Vec3, options: PropBodyOptions = {}): PropHandle | null {
        if (
            !halfExtents.every((value) => Number.isFinite(value) && value > 0) ||
            this.disposed ||
            this.bodies.size >= this.maxBodies
        ) {
            return null;
        }
        return this.addBody("box", [halfExtents[0], halfExtents[1], halfExtents[2]], 0, 0, options);
    }

    addSphere(radius: number, options: PropBodyOptions = {}): PropHandle | null {
        if (
            !Number.isFinite(radius) ||
            radius <= 0 ||
            this.disposed ||
            this.bodies.size >= this.maxBodies
        ) {
            return null;
        }
        return this.addBody("sphere", [radius, radius, radius], radius, 0, options);
    }

    addCone(radius: number, height: number, options: PropBodyOptions = {}): PropHandle | null {
        if (
            !Number.isFinite(radius) ||
            radius <= 0 ||
            !Number.isFinite(height) ||
            height <= 0 ||
            this.disposed ||
            this.bodies.size >= this.maxBodies
        ) {
            return null;
        }
        return this.addBody("cone", [radius, height / 2, radius], radius, height, options);
    }

    remove(handle: PropHandle): boolean {
        const record = this.bodies.get(handle.id);
        if (!record) return false;
        this.releaseBody(record);
        this.bodies.delete(handle.id);
        return true;
    }

    wake(handle: PropHandle): void {
        const record = this.bodies.get(handle.id);
        if (!record) return;
        record.sleeping = false;
        record.sleepTimer = 0;
        if (this.backend === "havok" && this.havok && record.bodyId) {
            this.havok.HP_Body_SetActivationControl(
                record.bodyId,
                this.havok.ActivationControl.SIMULATION_CONTROLLED,
            );
            this.havok.HP_Body_SetActivationState(record.bodyId, this.havok.ActivationState.ACTIVE);
        }
    }

    step(dt: number): number {
        if (this.disposed || !Number.isFinite(dt) || dt <= 0) return 0;
        const maxAccumulator = this.fixedTimeStep * this.maxSubSteps;
        this.accumulator = Math.min(this.accumulator + dt, maxAccumulator);
        let steps = 0;
        while (this.accumulator + 1e-9 >= this.fixedTimeStep && steps < this.maxSubSteps) {
            this.fixedStep(this.fixedTimeStep);
            this.accumulator -= this.fixedTimeStep;
            if (this.accumulator < 0) this.accumulator = 0;
            steps += 1;
        }
        return steps;
    }

    sync(): void {
        if (this.disposed) return;
        if (this.backend === "havok") syncHavokBodies(this);
    }

    getTransform(handle: PropHandle): PropTransform | null {
        const record = this.bodies.get(handle.id);
        if (!record) return null;
        return {
            position: [record.position[0], record.position[1], record.position[2]],
            rotation: [
                record.rotation[0],
                record.rotation[1],
                record.rotation[2],
                record.rotation[3],
            ],
        };
    }

    reset(): void {
        if (this.disposed) return;
        for (const record of this.bodies.values()) this.releaseBody(record);
        this.bodies.clear();
        this.nextId = 1;
        this.accumulator = 0;
    }

    dispose(): void {
        if (this.disposed) return;
        for (const record of this.bodies.values()) this.releaseBody(record);
        this.bodies.clear();
        releaseHavokWorld(this);
        this.disposed = true;
        this.accumulator = 0;
    }

    private addBody(
        kind: PropShapeKind,
        halfExtents: Vec3,
        radius: number,
        height: number,
        options: PropBodyOptions,
    ): PropHandle | null {
        const id = this.nextId;
        const handle: PropHandle = { id, kind };
        const record: BodyRecord = {
            handle,
            halfExtents,
            radius,
            height,
            position: finiteVec3(options.position, [0, 0, 0]),
            rotation: finiteQuat(options.rotation, [0, 0, 0, 1]),
            velocity: finiteVec3(options.velocity, [0, 0, 0]),
            angularVelocity: finiteVec3(options.angularVelocity, [0, 0, 0]),
            massKg: positiveOr(options.massKg, 10),
            friction: nonNegativeOr(options.friction, 0.6),
            restitution: unitOr(options.restitution, 0.1),
            collisionGroup: options.collisionGroup ?? 1,
            collisionMask: options.collisionMask ?? 0xffff,
            linearDamping: nonNegativeOr(options.linearDamping, 0.05),
            angularDamping: nonNegativeOr(options.angularDamping, 0.05),
            kinematic: options.kinematic ?? false,
            sleeping: false,
            sleepTimer: 0,
            bodyId: null,
            shapeId: null,
        };
        if (this.backend === "havok" && !createHavokBody(this, record)) return null;
        this.bodies.set(id, record);
        this.nextId += 1;
        return handle;
    }

    private async initialize(): Promise<void> {
        await initializeHavok(this);
    }

    setHavok(): void {
        this.backendValue = "havok";
        this.fallbackReasonValue = null;
    }

    setFallback(reason: string): void {
        this.backendValue = "fallback";
        this.fallbackReasonValue = reason;
    }

    private fixedStep(dt: number): void {
        if (this.backend === "havok") {
            const module = this.havok;
            if (module && this.worldId) {
                module.HP_World_Step(this.worldId, dt);
            }
            syncHavokBodies(this);
        } else {
            stepFallback(this, dt);
        }
        updateSleep(this, dt);
    }

    private releaseBody(record: BodyRecord): void {
        releaseHavokBody(this, record);
    }
}
