import type { HP_BodyId, HP_ShapeId, HP_WorldId, HavokPhysicsWithBindings } from "@babylonjs/havok";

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

interface BodyRecord {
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

const DEFAULT_GRAVITY: Vec3 = [0, -9.81, 0];
const DEFAULT_MAX_BODIES = 128;
const DEFAULT_FIXED_STEP = 1 / 60;
const DEFAULT_MAX_SUBSTEPS = 4;
const DEFAULT_SLEEP_SPEED = 0.08;
const DEFAULT_SLEEP_DELAY = 0.5;
const DEFAULT_INIT_TIMEOUT_MS = 4000;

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

function finiteVec3(value: Vec3 | undefined, fallback: Vec3): Vec3 {
    if (!value) return [fallback[0], fallback[1], fallback[2]];
    return [
        Number.isFinite(value[0]) ? value[0] : fallback[0],
        Number.isFinite(value[1]) ? value[1] : fallback[1],
        Number.isFinite(value[2]) ? value[2] : fallback[2],
    ];
}

function finiteQuat(value: Quat | undefined, fallback: Quat): Quat {
    if (!value) return [fallback[0], fallback[1], fallback[2], fallback[3]];
    return [
        Number.isFinite(value[0]) ? value[0] : fallback[0],
        Number.isFinite(value[1]) ? value[1] : fallback[1],
        Number.isFinite(value[2]) ? value[2] : fallback[2],
        Number.isFinite(value[3]) ? value[3] : fallback[3],
    ];
}

function positiveOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function nonNegativeOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function unitOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value)
        ? Math.min(1, Math.max(0, value))
        : fallback;
}

export class PropPhysicsWorld {
    readonly maxBodies: number;
    readonly fixedTimeStep: number;
    readonly maxSubSteps: number;
    readonly gravity: Vec3;
    readonly groundY: number | null;
    readonly sleepSpeed: number;
    readonly sleepDelayS: number;

    private readonly options: PropPhysicsOptions;
    private backendValue: PhysicsBackend = "fallback";
    private fallbackReasonValue: string | null = null;
    private readonly bodies = new Map<number, BodyRecord>();
    private nextId = 1;
    private accumulator = 0;
    private disposed = false;
    private havok: HavokPhysicsWithBindings | null = null;
    private worldId: HP_WorldId | null = null;
    private groundBodyId: HP_BodyId | null = null;
    private groundShapeId: HP_ShapeId | null = null;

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
        if (this.backend === "havok") this.syncHavok();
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
        this.releaseHavok();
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
        if (this.backend === "havok" && !this.createHavokBody(record)) return null;
        this.bodies.set(id, record);
        this.nextId += 1;
        return handle;
    }

    private async initialize(): Promise<void> {
        if (this.options.forceFallback) {
            this.setFallback("Havok disabled by options");
            return;
        }
        if (!hasWasmSimd()) {
            this.setFallback("WASM SIMD unavailable");
            return;
        }
        try {
            const module = await this.loadHavok();
            if (!module) {
                this.setFallback("Havok module failed to load");
                return;
            }
            const worldResult = module.HP_World_Create();
            if (worldResult[0] !== module.Result.RESULT_OK) {
                this.setFallback("Havok world creation failed");
                return;
            }
            this.havok = module;
            this.worldId = worldResult[1];
            module.HP_World_SetGravity(this.worldId, this.gravity);
            module.HP_World_SetIdealStepTime(this.worldId, this.fixedTimeStep);
            module.HP_World_SetSpeedLimit(this.worldId, 200, 60);
            if (this.groundY !== null && !this.createHavokGround()) {
                this.releaseHavok();
                this.setFallback("Havok ground creation failed");
                return;
            }
            this.setHavok();
        } catch (error) {
            this.releaseHavok();
            this.setFallback(
                error instanceof Error ? error.message : "Havok initialization failed",
            );
        }
    }

    private setHavok(): void {
        this.backendValue = "havok";
        this.fallbackReasonValue = null;
    }

    private setFallback(reason: string): void {
        this.backendValue = "fallback";
        this.fallbackReasonValue = reason;
    }

    private async loadHavok(): Promise<HavokPhysicsWithBindings | null> {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const timeout = new Promise<null>((resolve) => {
            timer = setTimeout(
                () => resolve(null),
                positiveOr(this.options.initTimeoutMs, DEFAULT_INIT_TIMEOUT_MS),
            );
        });
        const load = (async () => {
            const imported = await import("@babylonjs/havok");
            const factory = imported.default;
            if (this.options.wasmBinary !== undefined) {
                return factory({ wasmBinary: this.options.wasmBinary as ArrayBuffer });
            }
            return factory();
        })().catch(() => null);
        try {
            return await Promise.race([load, timeout]);
        } finally {
            if (timer !== null) clearTimeout(timer);
        }
    }

    private createHavokGround(): boolean {
        const module = this.havok;
        const worldId = this.worldId;
        if (!module || !worldId || this.groundY === null) return false;
        const shapeResult = module.HP_Shape_CreateBox([0, 0, 0], [0, 0, 0, 1], [2000, 1, 2000]);
        if (shapeResult[0] !== module.Result.RESULT_OK) return false;
        const shapeId = shapeResult[1];
        this.setHavokMaterial(shapeId, 0.8, 0.1);
        module.HP_Shape_SetFilterInfo(shapeId, [1, 0xffffffff]);
        const bodyResult = module.HP_Body_Create();
        if (bodyResult[0] !== module.Result.RESULT_OK) {
            module.HP_Shape_Release(shapeId);
            return false;
        }
        const bodyId = bodyResult[1];
        module.HP_Body_SetShape(bodyId, shapeId);
        module.HP_Body_SetMotionType(bodyId, module.MotionType.STATIC);
        module.HP_Body_SetQTransform(bodyId, [
            [0, this.groundY - 0.5, 0],
            [0, 0, 0, 1],
        ]);
        const addResult = module.HP_World_AddBody(worldId, bodyId, false);
        if (addResult !== module.Result.RESULT_OK) {
            module.HP_Body_Release(bodyId);
            module.HP_Shape_Release(shapeId);
            return false;
        }
        this.groundBodyId = bodyId;
        this.groundShapeId = shapeId;
        return true;
    }

    private createHavokBody(record: BodyRecord): boolean {
        const module = this.havok;
        const worldId = this.worldId;
        if (!module || !worldId) return false;
        const shapeId = this.createHavokShape(record);
        if (!shapeId) return false;
        this.setHavokMaterial(shapeId, record.friction, record.restitution);
        module.HP_Shape_SetFilterInfo(shapeId, [record.collisionGroup, record.collisionMask]);
        const bodyResult = module.HP_Body_Create();
        if (bodyResult[0] !== module.Result.RESULT_OK) {
            module.HP_Shape_Release(shapeId);
            return false;
        }
        const bodyId = bodyResult[1];
        module.HP_Body_SetShape(bodyId, shapeId);
        module.HP_Body_SetMotionType(
            bodyId,
            record.kinematic ? module.MotionType.KINEMATIC : module.MotionType.DYNAMIC,
        );
        if (!record.kinematic) {
            const volume =
                record.handle.kind === "box"
                    ? 8 * record.halfExtents[0] * record.halfExtents[1] * record.halfExtents[2]
                    : record.handle.kind === "sphere"
                      ? (4 / 3) * Math.PI * record.radius ** 3
                      : (1 / 3) * Math.PI * record.radius ** 2 * record.height;
            module.HP_Shape_SetDensity(shapeId, record.massKg / Math.max(volume, 1e-6));
            const massResult = module.HP_Shape_BuildMassProperties(shapeId);
            if (massResult[0] === module.Result.RESULT_OK) {
                module.HP_Body_SetMassProperties(bodyId, massResult[1]);
            }
        }
        module.HP_Body_SetLinearDamping(bodyId, record.linearDamping);
        module.HP_Body_SetAngularDamping(bodyId, record.angularDamping);
        module.HP_Body_SetQTransform(bodyId, [record.position, record.rotation]);
        module.HP_Body_SetLinearVelocity(bodyId, record.velocity);
        module.HP_Body_SetAngularVelocity(bodyId, record.angularVelocity);
        const addResult = module.HP_World_AddBody(worldId, bodyId, false);
        if (addResult !== module.Result.RESULT_OK) {
            module.HP_Body_Release(bodyId);
            module.HP_Shape_Release(shapeId);
            return false;
        }
        record.bodyId = bodyId;
        record.shapeId = shapeId;
        return true;
    }

    private createHavokShape(record: BodyRecord): HP_ShapeId | null {
        const module = this.havok;
        if (!module) return null;
        if (record.handle.kind === "box") {
            const result = module.HP_Shape_CreateBox(
                [0, 0, 0],
                [0, 0, 0, 1],
                [record.halfExtents[0] * 2, record.halfExtents[1] * 2, record.halfExtents[2] * 2],
            );
            return result[0] === module.Result.RESULT_OK ? result[1] : null;
        }
        if (record.handle.kind === "sphere") {
            const result = module.HP_Shape_CreateSphere([0, 0, 0], record.radius);
            return result[0] === module.Result.RESULT_OK ? result[1] : null;
        }
        const cone = this.createHavokConeShape(record.radius, record.height);
        if (cone) return cone;
        const cylinder = module.HP_Shape_CreateCylinder(
            [0, -record.height / 2, 0],
            [0, record.height / 2, 0],
            record.radius,
        );
        return cylinder[0] === module.Result.RESULT_OK ? cylinder[1] : null;
    }

    private createHavokConeShape(radius: number, height: number): HP_ShapeId | null {
        const module = this.havok;
        if (!module) return null;
        const segments = 8;
        const count = segments + 1;
        const points = new Float32Array(count * 3);
        for (let index = 0; index < segments; index += 1) {
            const angle = (Math.PI * 2 * index) / segments;
            points[index * 3] = Math.cos(angle) * radius;
            points[index * 3 + 1] = -height / 2;
            points[index * 3 + 2] = Math.sin(angle) * radius;
        }
        points[segments * 3] = 0;
        points[segments * 3 + 1] = height / 2;
        points[segments * 3 + 2] = 0;
        const pointer = module._malloc(points.byteLength);
        if (!pointer) return null;
        try {
            module.HEAPF32.set(points, pointer >> 2);
            const result = module.HP_Shape_CreateConvexHull(pointer, count);
            return result[0] === module.Result.RESULT_OK ? result[1] : null;
        } finally {
            module._free(pointer);
        }
    }

    private setHavokMaterial(shapeId: HP_ShapeId, friction: number, restitution: number): void {
        const module = this.havok;
        if (!module) return;
        module.HP_Shape_SetMaterial(shapeId, [
            friction,
            friction,
            restitution,
            module.MaterialCombine.GEOMETRIC_MEAN,
            module.MaterialCombine.MAXIMUM,
        ]);
    }

    private fixedStep(dt: number): void {
        if (this.backend === "havok") {
            const module = this.havok;
            if (module && this.worldId) {
                module.HP_World_Step(this.worldId, dt);
            }
            this.syncHavok();
        } else {
            this.stepFallback(dt);
        }
        this.updateSleep(dt);
    }

    private stepFallback(dt: number): void {
        for (const record of this.bodies.values()) {
            if (record.sleeping) {
                record.velocity = [0, 0, 0];
                record.angularVelocity = [0, 0, 0];
                continue;
            }
            if (record.kinematic) {
                record.position[0] += record.velocity[0] * dt;
                record.position[1] += record.velocity[1] * dt;
                record.position[2] += record.velocity[2] * dt;
                continue;
            }
            const linearDecay = Math.exp(-record.linearDamping * dt);
            const angularDecay = Math.exp(-record.angularDamping * dt);
            record.velocity[0] *= linearDecay;
            record.velocity[1] *= linearDecay;
            record.velocity[2] *= linearDecay;
            record.angularVelocity[0] *= angularDecay;
            record.angularVelocity[1] *= angularDecay;
            record.angularVelocity[2] *= angularDecay;
            record.velocity[0] += this.gravity[0] * dt;
            record.velocity[1] += this.gravity[1] * dt;
            record.velocity[2] += this.gravity[2] * dt;
            record.position[0] += record.velocity[0] * dt;
            record.position[1] += record.velocity[1] * dt;
            record.position[2] += record.velocity[2] * dt;
            if (this.groundY === null) continue;
            const bottomOffset =
                record.handle.kind === "sphere"
                    ? record.radius
                    : record.handle.kind === "cone"
                      ? record.height / 2
                      : record.halfExtents[1];
            const bottom = record.position[1] - bottomOffset;
            if (bottom < this.groundY) {
                record.position[1] = this.groundY + bottomOffset;
                if (record.velocity[1] < 0) {
                    record.velocity[1] =
                        -record.velocity[1] > 1 ? -record.velocity[1] * record.restitution : 0;
                }
                // shortcut: fallback contact uses simple ground friction, replace with Havok contacts when available.
                const frictionDecay = Math.exp(-record.friction * 6 * dt);
                record.velocity[0] *= frictionDecay;
                record.velocity[2] *= frictionDecay;
                record.angularVelocity[0] *= frictionDecay;
                record.angularVelocity[1] *= frictionDecay;
                record.angularVelocity[2] *= frictionDecay;
            }
        }
    }

    private syncHavok(): void {
        const module = this.havok;
        if (!module) return;
        for (const record of this.bodies.values()) {
            if (!record.bodyId) continue;
            const transformResult = module.HP_Body_GetQTransform(record.bodyId);
            if (transformResult[0] !== module.Result.RESULT_OK) continue;
            const transform = transformResult[1];
            record.position = [transform[0][0], transform[0][1], transform[0][2]];
            record.rotation = [transform[1][0], transform[1][1], transform[1][2], transform[1][3]];
            if (record.sleeping) {
                record.velocity = [0, 0, 0];
                record.angularVelocity = [0, 0, 0];
                continue;
            }
            const linear = module.HP_Body_GetLinearVelocity(record.bodyId);
            if (linear[0] === module.Result.RESULT_OK) {
                record.velocity = [linear[1][0], linear[1][1], linear[1][2]];
            }
            const angular = module.HP_Body_GetAngularVelocity(record.bodyId);
            if (angular[0] === module.Result.RESULT_OK) {
                record.angularVelocity = [angular[1][0], angular[1][1], angular[1][2]];
            }
        }
    }

    private updateSleep(dt: number): void {
        for (const record of this.bodies.values()) {
            if (record.kinematic) continue;
            const speed = Math.hypot(...record.velocity);
            const angularSpeed = Math.hypot(...record.angularVelocity);
            if (record.sleeping) {
                if (speed > this.sleepSpeed * 4 || angularSpeed > this.sleepSpeed * 8) {
                    this.wake(record.handle);
                }
                continue;
            }
            if (speed <= this.sleepSpeed && angularSpeed <= this.sleepSpeed * 2) {
                record.sleepTimer += dt;
                if (record.sleepTimer >= this.sleepDelayS) {
                    record.sleeping = true;
                    record.sleepTimer = this.sleepDelayS;
                    record.velocity = [0, 0, 0];
                    record.angularVelocity = [0, 0, 0];
                    if (this.backend === "havok" && this.havok && record.bodyId) {
                        this.havok.HP_Body_SetActivationControl(
                            record.bodyId,
                            this.havok.ActivationControl.ALWAYS_INACTIVE,
                        );
                    }
                }
            } else {
                record.sleepTimer = 0;
            }
        }
    }

    private releaseBody(record: BodyRecord): void {
        const module = this.havok;
        if (module && this.worldId) {
            if (record.bodyId) {
                module.HP_World_RemoveBody(this.worldId, record.bodyId);
                module.HP_Body_Release(record.bodyId);
            }
            if (record.shapeId) module.HP_Shape_Release(record.shapeId);
        }
        record.bodyId = null;
        record.shapeId = null;
    }

    private releaseHavok(): void {
        const module = this.havok;
        if (!module || !this.worldId) {
            this.havok = null;
            this.worldId = null;
            return;
        }
        if (this.groundBodyId) {
            module.HP_World_RemoveBody(this.worldId, this.groundBodyId);
            module.HP_Body_Release(this.groundBodyId);
            this.groundBodyId = null;
        }
        if (this.groundShapeId) {
            module.HP_Shape_Release(this.groundShapeId);
            this.groundShapeId = null;
        }
        module.HP_World_Release(this.worldId);
        this.worldId = null;
        this.havok = null;
    }
}
