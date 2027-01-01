import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasWasmSimd, PropPhysicsWorld } from "../../src/physics/PropPhysicsWorld";

describe("PropPhysicsWorld fallback solver", () => {
    it("initializes deterministically without Havok and reports the fallback", async () => {
        const world = await PropPhysicsWorld.create({ forceFallback: true, maxBodies: 4 });
        expect(world.backend).toBe("fallback");
        expect(world.fallbackReason).toBeTruthy();
        expect(world.bodyCount).toBe(0);
        expect(hasWasmSimd()).toBe(true);
        world.dispose();
        expect(world.isDisposed).toBe(true);
    });

    it("adds boxes, spheres and cones up to the body cap", async () => {
        const world = await PropPhysicsWorld.create({ forceFallback: true, maxBodies: 2 });
        const box = world.addBox([0.5, 0.5, 0.5], { position: [0, 5, 0] });
        const sphere = world.addSphere(0.25, { position: [2, 5, 0] });
        const cone = world.addCone(0.3, 1, { position: [4, 5, 0] });
        expect(box).not.toBeNull();
        expect(sphere).not.toBeNull();
        expect(cone).toBeNull();
        expect(world.bodyCount).toBe(2);
        expect(world.remove(box!)).toBe(true);
        expect(world.remove(box!)).toBe(false);
        const coneAfter = world.addCone(0.3, 1, { position: [4, 5, 0] });
        expect(coneAfter).not.toBeNull();
        expect(world.bodyCount).toBe(2);
        expect(world.addBox([0, 1, 1])).toBeNull();
        expect(world.addSphere(-1)).toBeNull();
        expect(world.addCone(1, 0)).toBeNull();
        world.dispose();
    });

    it("free-falls deterministically and rests on the ground", async () => {
        const run = async () => {
            const world = await PropPhysicsWorld.create({
                forceFallback: true,
                groundY: 0,
                sleepDelayS: 0.5,
            });
            const sphere = world.addSphere(0.5, {
                position: [0, 5, 0],
                restitution: 0,
                linearDamping: 0,
            });
            const horizontal = world.addBox([0.2, 0.2, 0.2], {
                position: [3, 5, 0],
                velocity: [2, 0, 0],
                linearDamping: 0,
                friction: 0,
            });
            for (let index = 0; index < 180; index += 1) {
                expect(world.step(1 / 60)).toBe(1);
            }
            const sphereTransform = world.getTransform(sphere!);
            const boxTransform = world.getTransform(horizontal!);
            world.dispose();
            return { sphereTransform, boxTransform };
        };
        const first = await run();
        const second = await run();
        expect(first.sphereTransform).toEqual(second.sphereTransform);
        expect(first.boxTransform).toEqual(second.boxTransform);
        expect(first.sphereTransform!.position[1]).toBeCloseTo(0.5, 3);
        expect(first.sphereTransform!.position[1]).toBeGreaterThanOrEqual(0.5);
        expect(first.boxTransform!.position[1]).toBeCloseTo(0.2, 3);
        expect(Number.isFinite(first.boxTransform!.position[0])).toBe(true);
    });

    it("accumulates fixed timestep substeps and respects the substep cap", async () => {
        const world = await PropPhysicsWorld.create({
            forceFallback: true,
            fixedTimeStep: 1 / 60,
            maxSubSteps: 2,
            gravity: [0, 0, 0],
        });
        const body = world.addSphere(0.5, {
            position: [0, 10, 0],
            velocity: [1, 0, 0],
            linearDamping: 0,
        });
        expect(world.step(1 / 120)).toBe(0);
        expect(world.step(1 / 120)).toBe(1);
        expect(world.getTransform(body!)!.position[0]).toBeCloseTo(1 / 60, 6);
        expect(world.step(1)).toBe(2);
        expect(world.getTransform(body!)!.position[0]).toBeCloseTo(3 / 60, 6);
        world.dispose();
    });

    it("moves kinematic bodies without gravity and keeps sleep state stable", async () => {
        const world = await PropPhysicsWorld.create({
            forceFallback: true,
            groundY: 0,
            sleepDelayS: 0.2,
        });
        const kinematic = world.addSphere(0.5, {
            position: [0, 10, 0],
            velocity: [2, 0, 0],
            kinematic: true,
        });
        const resting = world.addBox([0.5, 0.5, 0.5], {
            position: [0, 0.5, 0],
            linearDamping: 0,
        });
        for (let index = 0; index < 60; index += 1) world.step(1 / 60);
        expect(world.getTransform(kinematic!)!.position[0]).toBeCloseTo(2, 4);
        expect(world.getTransform(kinematic!)!.position[1]).toBeCloseTo(10, 4);
        const restingBefore = world.getTransform(resting!)!;
        for (let index = 0; index < 60; index += 1) world.step(1 / 60);
        expect(world.getTransform(resting!)!.position[1]).toBeCloseTo(restingBefore.position[1], 6);
        world.wake(resting!);
        for (let index = 0; index < 30; index += 1) world.step(1 / 60);
        expect(Number.isFinite(world.getTransform(resting!)!.position[1])).toBe(true);
        world.dispose();
    });

    it("resets and ignores calls after dispose", async () => {
        const world = await PropPhysicsWorld.create({ forceFallback: true });
        const first = world.addBox([0.5, 0.5, 0.5], { position: [0, 4, 0] });
        expect(world.reset()).toBeUndefined();
        expect(world.bodyCount).toBe(0);
        expect(world.getTransform(first!)).toBeNull();
        const second = world.addBox([0.5, 0.5, 0.5], { position: [0, 4, 0] });
        expect(second!.id).toBe(first!.id);
        world.dispose();
        expect(world.step(1 / 60)).toBe(0);
        expect(world.addSphere(1)).toBeNull();
        expect(world.remove(second!)).toBe(false);
        world.dispose();
    });
});

describe("PropPhysicsWorld Havok backend", () => {
    it("initializes Havok when the wasm binary is available, otherwise falls back safely", async () => {
        const wasmPath = resolve(
            process.cwd(),
            "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm",
        );
        const wasmBinary = existsSync(wasmPath) ? readFileSync(wasmPath) : undefined;
        const world = await PropPhysicsWorld.create({
            wasmBinary: wasmBinary ? new Uint8Array(wasmBinary) : undefined,
            initTimeoutMs: 3000,
        });
        expect(["havok", "fallback"]).toContain(world.backend);
        if (world.backend !== "havok") {
            expect(world.fallbackReason).toBeTruthy();
            world.dispose();
            return;
        }
        const box = world.addBox([0.5, 0.5, 0.5], {
            position: [0, 3, 0],
            collisionGroup: 2,
            collisionMask: 3,
        });
        const sphere = world.addSphere(0.25, { position: [2, 3, 0] });
        const cone = world.addCone(0.4, 1, { position: [4, 3, 0] });
        expect(box).not.toBeNull();
        expect(sphere).not.toBeNull();
        expect(cone).not.toBeNull();
        const startY = world.getTransform(sphere!)!.position[1];
        for (let index = 0; index < 120; index += 1) {
            expect(world.step(1 / 60)).toBe(1);
        }
        world.sync();
        const transform = world.getTransform(sphere!)!;
        expect(transform.position[1]).toBeLessThan(startY);
        expect(transform.position[1]).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(world.getTransform(box!)!.position[1])).toBe(true);
        expect(Number.isFinite(world.getTransform(cone!)!.position[1])).toBe(true);
        expect(world.remove(box!)).toBe(true);
        expect(world.bodyCount).toBe(2);
        world.reset();
        expect(world.bodyCount).toBe(0);
        world.dispose();
        expect(world.isDisposed).toBe(true);
    });
});
