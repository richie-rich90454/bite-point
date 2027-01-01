import type { PropPhysicsWorld } from "./PropPhysicsWorld";

export function stepFallback(world: PropPhysicsWorld, dt: number): void {
    for (const record of world.bodies.values()) {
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
        record.velocity[0] += world.gravity[0] * dt;
        record.velocity[1] += world.gravity[1] * dt;
        record.velocity[2] += world.gravity[2] * dt;
        record.position[0] += record.velocity[0] * dt;
        record.position[1] += record.velocity[1] * dt;
        record.position[2] += record.velocity[2] * dt;
        if (world.groundY === null) continue;
        const bottomOffset =
            record.handle.kind === "sphere"
                ? record.radius
                : record.handle.kind === "cone"
                  ? record.height / 2
                  : record.halfExtents[1];
        const bottom = record.position[1] - bottomOffset;
        if (bottom < world.groundY) {
            record.position[1] = world.groundY + bottomOffset;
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

export function updateSleep(world: PropPhysicsWorld, dt: number): void {
    for (const record of world.bodies.values()) {
        if (record.kinematic) continue;
        const speed = Math.hypot(...record.velocity);
        const angularSpeed = Math.hypot(...record.angularVelocity);
        if (record.sleeping) {
            if (speed > world.sleepSpeed * 4 || angularSpeed > world.sleepSpeed * 8) {
                world.wake(record.handle);
            }
            continue;
        }
        if (speed <= world.sleepSpeed && angularSpeed <= world.sleepSpeed * 2) {
            record.sleepTimer += dt;
            if (record.sleepTimer >= world.sleepDelayS) {
                record.sleeping = true;
                record.sleepTimer = world.sleepDelayS;
                record.velocity = [0, 0, 0];
                record.angularVelocity = [0, 0, 0];
                if (world.backend === "havok" && world.havok && record.bodyId) {
                    world.havok.HP_Body_SetActivationControl(
                        record.bodyId,
                        world.havok.ActivationControl.ALWAYS_INACTIVE,
                    );
                }
            }
        } else {
            record.sleepTimer = 0;
        }
    }
}
