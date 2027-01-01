import type { HP_ShapeId, HavokPhysicsWithBindings } from "@babylonjs/havok";
import {
    DEFAULT_INIT_TIMEOUT_MS,
    hasWasmSimd,
    positiveOr,
    type BodyRecord,
} from "./propPhysicsTypes";
import type { PropPhysicsWorld } from "./PropPhysicsWorld";

function setHavokMaterial(
    module: HavokPhysicsWithBindings,
    shapeId: HP_ShapeId,
    friction: number,
    restitution: number,
): void {
    module.HP_Shape_SetMaterial(shapeId, [
        friction,
        friction,
        restitution,
        module.MaterialCombine.GEOMETRIC_MEAN,
        module.MaterialCombine.MAXIMUM,
    ]);
}

function createHavokConeShape(
    module: HavokPhysicsWithBindings,
    radius: number,
    height: number,
): HP_ShapeId | null {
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

function createHavokShape(module: HavokPhysicsWithBindings, record: BodyRecord): HP_ShapeId | null {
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
    const cone = createHavokConeShape(module, record.radius, record.height);
    if (cone) return cone;
    const cylinder = module.HP_Shape_CreateCylinder(
        [0, -record.height / 2, 0],
        [0, record.height / 2, 0],
        record.radius,
    );
    return cylinder[0] === module.Result.RESULT_OK ? cylinder[1] : null;
}

async function loadHavok(world: PropPhysicsWorld): Promise<HavokPhysicsWithBindings | null> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(
            () => resolve(null),
            positiveOr(world.options.initTimeoutMs, DEFAULT_INIT_TIMEOUT_MS),
        );
    });
    const load = (async () => {
        const imported = await import("@babylonjs/havok");
        const factory = imported.default;
        if (world.options.wasmBinary !== undefined) {
            return factory({ wasmBinary: world.options.wasmBinary as ArrayBuffer });
        }
        return factory();
    })().catch(() => null);
    try {
        return await Promise.race([load, timeout]);
    } finally {
        if (timer !== null) clearTimeout(timer);
    }
}

export function createHavokGround(world: PropPhysicsWorld): boolean {
    const module = world.havok;
    const worldId = world.worldId;
    if (!module || !worldId || world.groundY === null) return false;
    const shapeResult = module.HP_Shape_CreateBox([0, 0, 0], [0, 0, 0, 1], [2000, 1, 2000]);
    if (shapeResult[0] !== module.Result.RESULT_OK) return false;
    const shapeId = shapeResult[1];
    setHavokMaterial(module, shapeId, 0.8, 0.1);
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
        [0, world.groundY - 0.5, 0],
        [0, 0, 0, 1],
    ]);
    const addResult = module.HP_World_AddBody(worldId, bodyId, false);
    if (addResult !== module.Result.RESULT_OK) {
        module.HP_Body_Release(bodyId);
        module.HP_Shape_Release(shapeId);
        return false;
    }
    world.groundBodyId = bodyId;
    world.groundShapeId = shapeId;
    return true;
}

export function createHavokBody(world: PropPhysicsWorld, record: BodyRecord): boolean {
    const module = world.havok;
    const worldId = world.worldId;
    if (!module || !worldId) return false;
    const shapeId = createHavokShape(module, record);
    if (!shapeId) return false;
    setHavokMaterial(module, shapeId, record.friction, record.restitution);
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

export function syncHavokBodies(world: PropPhysicsWorld): void {
    const module = world.havok;
    if (!module) return;
    for (const record of world.bodies.values()) {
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

export function releaseHavokBody(world: PropPhysicsWorld, record: BodyRecord): void {
    const module = world.havok;
    if (module && world.worldId) {
        if (record.bodyId) {
            module.HP_World_RemoveBody(world.worldId, record.bodyId);
            module.HP_Body_Release(record.bodyId);
        }
        if (record.shapeId) module.HP_Shape_Release(record.shapeId);
    }
    record.bodyId = null;
    record.shapeId = null;
}

export function releaseHavokWorld(world: PropPhysicsWorld): void {
    const module = world.havok;
    if (!module || !world.worldId) {
        world.havok = null;
        world.worldId = null;
        return;
    }
    if (world.groundBodyId) {
        module.HP_World_RemoveBody(world.worldId, world.groundBodyId);
        module.HP_Body_Release(world.groundBodyId);
        world.groundBodyId = null;
    }
    if (world.groundShapeId) {
        module.HP_Shape_Release(world.groundShapeId);
        world.groundShapeId = null;
    }
    module.HP_World_Release(world.worldId);
    world.worldId = null;
    world.havok = null;
}

export async function initializeHavok(world: PropPhysicsWorld): Promise<void> {
    if (world.options.forceFallback) {
        world.setFallback("Havok disabled by options");
        return;
    }
    if (!hasWasmSimd()) {
        world.setFallback("WASM SIMD unavailable");
        return;
    }
    try {
        const module = await loadHavok(world);
        if (!module) {
            world.setFallback("Havok module failed to load");
            return;
        }
        const worldResult = module.HP_World_Create();
        if (worldResult[0] !== module.Result.RESULT_OK) {
            world.setFallback("Havok world creation failed");
            return;
        }
        world.havok = module;
        world.worldId = worldResult[1];
        module.HP_World_SetGravity(world.worldId, world.gravity);
        module.HP_World_SetIdealStepTime(world.worldId, world.fixedTimeStep);
        module.HP_World_SetSpeedLimit(world.worldId, 200, 60);
        if (world.groundY !== null && !createHavokGround(world)) {
            releaseHavokWorld(world);
            world.setFallback("Havok ground creation failed");
            return;
        }
        world.setHavok();
    } catch (error) {
        releaseHavokWorld(world);
        world.setFallback(error instanceof Error ? error.message : "Havok initialization failed");
    }
}
