import { CreateTorus } from "../babylon";
import type { CarKit } from "./carKits";
import {
    box,
    cylinder,
    emissive,
    finish,
    geometry,
    material,
    type KitContext,
} from "./carKitContext";

export function addLights(ctx: KitContext, kit: CarKit): void {
    const g = geometry(ctx.bounds);
    if (kit.lightPod) {
        const bracket = material(ctx, "pod-bracket", "#15171a", 0.5, 0.4);
        box(
            ctx,
            "light-pod-bar",
            bracket,
            g.cx,
            g.hoodY + 0.17,
            g.front + 0.06,
            g.width * 0.58,
            0.05,
            0.06,
        );
        const lens = emissive(ctx, "pod-lens", "#fff0c8");
        for (let lamp = 0; lamp < 4; lamp += 1) {
            const x = g.cx + (lamp - 1.5) * g.width * 0.15;
            cylinder(
                ctx,
                "pod-lamp",
                lens,
                x,
                g.hoodY + 0.17,
                g.front + 0.1,
                0.19,
                0.09,
                Math.PI / 2,
            );
            cylinder(
                ctx,
                "pod-housing",
                bracket,
                x,
                g.hoodY + 0.17,
                g.front + 0.075,
                0.215,
                0.045,
                Math.PI / 2,
            );
        }
    }
    if (kit.lightBars) {
        const frontColor = kit.lightColor ?? "#d8f0ff";
        if (kit.lightBars === "front" || kit.lightBars === "both") {
            box(
                ctx,
                "front-light-bar",
                emissive(ctx, "bar-front", frontColor),
                g.cx,
                g.hoodY + 0.015,
                g.front + 0.025,
                g.width * 0.72,
                0.035,
                0.035,
            );
        }
        if (kit.lightBars === "rear" || kit.lightBars === "both") {
            box(
                ctx,
                "rear-light-bar",
                emissive(ctx, "bar-rear", "#ff3a2c"),
                g.cx,
                g.deckY - 0.02,
                g.rear - 0.02,
                g.width * 0.72,
                0.035,
                0.035,
            );
        }
    }
    if (kit.canards) {
        const mat = material(ctx, "canard", kit.accent, 0.35, 0.3);
        for (const side of [-1, 1] as const) {
            box(
                ctx,
                "canard",
                mat,
                g.cx + side * g.width * 0.42,
                g.ground + g.height * 0.33,
                g.front - 0.02,
                0.3,
                0.025,
                0.2,
                0,
                0,
                side * 0.18,
            );
        }
    }
}

export function addFineDetails(ctx: KitContext, kit: CarKit): void {
    const g = geometry(ctx.bounds);
    if (kit.roofRack) {
        const mat = material(ctx, "rack", "#2b3035", 0.5, 0.45);
        for (const side of [-1, 1] as const) {
            box(
                ctx,
                "rack-rail",
                mat,
                g.cx + side * g.width * 0.31,
                g.topY + 0.075,
                g.cz - g.length * 0.05,
                0.045,
                0.045,
                g.length * 0.34,
            );
        }
        for (let bar = 0; bar < 3; bar += 1) {
            const z = g.cz - g.length * 0.16 + bar * g.length * 0.155;
            box(ctx, "rack-crossbar", mat, g.cx, g.topY + 0.085, z, g.width * 0.65, 0.04, 0.045);
        }
        box(
            ctx,
            "rack-cargo",
            material(ctx, "cargo", "#49525b", 0.2, 0.55),
            g.cx,
            g.topY + 0.2,
            g.cz - g.length * 0.02,
            g.width * 0.44,
            0.22,
            g.length * 0.2,
        );
    }
    if (kit.mudFlaps) {
        const mat = material(ctx, "mudflap", "#121315", 0.05, 0.9);
        for (const wheel of ctx.wheels) {
            box(
                ctx,
                "mudflap",
                mat,
                wheel.x,
                g.ground + 0.2,
                wheel.z - wheel.radius * 1.1,
                wheel.radius * 0.9,
                0.26,
                0.035,
            );
        }
    }
    if (kit.antenna) {
        const mat = material(ctx, "antenna", "#1c1f22", 0.6, 0.4);
        cylinder(
            ctx,
            "antenna",
            mat,
            g.cx - g.width * 0.26,
            g.topY + 0.35,
            g.cz - g.length * 0.2,
            0.018,
            0.7,
            -0.18,
        );
    }
    if (kit.towHook) {
        const mat = material(ctx, "tow", "#d2342a", 0.5, 0.35);
        cylinder(
            ctx,
            "tow-hook",
            mat,
            g.cx + g.width * 0.32,
            g.ground + 0.2,
            g.front + 0.07,
            0.055,
            0.13,
            Math.PI / 2,
        );
        cylinder(
            ctx,
            "tow-loop",
            mat,
            g.cx + g.width * 0.32,
            g.ground + 0.2,
            g.front + 0.14,
            0.11,
            0.025,
            0,
            0,
            Math.PI / 2,
        );
    }
    if (kit.fin) {
        box(
            ctx,
            "shark-fin",
            material(ctx, "fin", kit.accent, 0.3, 0.35),
            g.cx,
            g.deckY + 0.3,
            g.rear + g.length * 0.21,
            0.055,
            0.6,
            g.length * 0.22,
            -0.05,
        );
    }
    // Wheel arch trim torus accents for a finished showroom look.

    if (kit.flares) {
        const trimMaterial = material(ctx, "arch-trim", "#0d0e10", 0.25, 0.55);
        for (const wheel of ctx.wheels) {
            const torus = CreateTorus(
                "kit-arch-" + ctx.wheels.indexOf(wheel),
                { diameter: wheel.radius * 2.35, thickness: 0.075, tessellation: 16 },
                ctx.scene,
            );
            torus.position.set(wheel.x, wheel.y + 0.02, wheel.z);
            torus.rotation.z = Math.PI / 2;
            finish(ctx, torus, trimMaterial);
        }
    }
}
