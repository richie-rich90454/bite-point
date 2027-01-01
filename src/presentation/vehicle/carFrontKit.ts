import type { CarKit } from "./carKits";
import { box, cylinder, geometry, material, type KitContext } from "./carKitContext";

export function addFrontAndRear(ctx: KitContext, kit: CarKit): void {
    const g = geometry(ctx.bounds);
    if (kit.splitter) {
        const mat = material(ctx, "splitter", kit.splitter.color, 0.25, 0.35);
        box(
            ctx,
            "splitter",
            mat,
            g.cx,
            g.ground + 0.06,
            g.front + kit.splitter.depth * 0.28,
            g.width * 1.0,
            0.045,
            kit.splitter.depth,
        );
        for (const side of [-1, 1] as const) {
            box(
                ctx,
                "splitter-strut",
                mat,
                g.cx + side * g.width * 0.32,
                g.ground + 0.15,
                g.front + 0.03,
                0.04,
                0.2,
                0.12,
            );
        }
    }
    if (kit.diffuser) {
        const mat = material(ctx, "diffuser", kit.diffuser.color, 0.25, 0.35);
        box(
            ctx,
            "diffuser-plate",
            mat,
            g.cx,
            g.ground + 0.1,
            g.rear + 0.22,
            g.width * 0.86,
            0.045,
            0.42,
            -0.22,
        );
        for (let fin = 0; fin < kit.diffuser.fins; fin += 1) {
            const t = kit.diffuser.fins === 1 ? 0 : fin / (kit.diffuser.fins - 1) - 0.5;
            box(
                ctx,
                "diffuser-fin",
                mat,
                g.cx + t * g.width * 0.78,
                g.ground + 0.14,
                g.rear + 0.16,
                0.032,
                0.18,
                0.4,
                -0.22,
            );
        }
    }
    if (kit.exhaust) {
        const mat = material(ctx, "exhaust", kit.exhaust.color, 0.9, 0.2);
        const offsets =
            kit.exhaust.count === 1
                ? [0]
                : kit.exhaust.count === 2
                  ? [-0.28, 0.28]
                  : [-0.34, -0.19, 0.19, 0.34];
        for (const offset of offsets) {
            cylinder(
                ctx,
                "exhaust-tip",
                mat,
                g.cx + offset * g.width,
                g.ground + 0.27,
                g.rear - 0.01,
                0.062,
                0.11,
                Math.PI / 2,
            );
        }
    }
    if (kit.hoodScoop) {
        const mat = material(ctx, "scoop", kit.hoodScoop, 0.3, 0.35);
        box(
            ctx,
            "hood-scoop",
            mat,
            g.cx,
            g.hoodY + 0.07,
            g.front - g.length * 0.2,
            0.44,
            0.11,
            g.length * 0.16,
            -0.12,
        );
        box(
            ctx,
            "hood-scoop-mouth",
            material(ctx, "scoop-mouth", "#0a0b0d", 0.1, 0.6),
            g.cx,
            g.hoodY + 0.085,
            g.front - g.length * 0.115,
            0.34,
            0.055,
            0.03,
        );
    }
    if (kit.roofScoop) {
        box(
            ctx,
            "roof-scoop",
            material(ctx, "scoop", kit.roofScoop, 0.3, 0.35),
            g.cx,
            g.topY + 0.07,
            g.cz - g.length * 0.04,
            0.32,
            0.1,
            g.length * 0.16,
            -0.08,
        );
    }
    if (kit.hoodVents) {
        const ventMat = material(ctx, "vent", kit.hoodVents, 0.15, 0.7);
        for (const side of [-1, 1] as const) {
            box(
                ctx,
                "hood-vent",
                ventMat,
                g.cx + side * g.width * 0.22,
                g.hoodY + 0.012,
                g.front - g.length * 0.17,
                0.24,
                0.018,
                g.length * 0.11,
                0,
                side * 0.08,
            );
        }
    }
    if (kit.stripes) {
        const stripeMat = material(ctx, "stripe", kit.stripes.color, 0.25, 0.32);
        const stripeWidth = g.width * kit.stripes.width;
        for (const side of [-1, 1] as const) {
            box(
                ctx,
                "hood-stripe",
                stripeMat,
                g.cx + side * g.width * 0.1,
                g.hoodY + 0.016,
                g.front - g.length * 0.2,
                stripeWidth,
                0.014,
                g.length * 0.23,
            );
            if (kit.stripes.roof) {
                box(
                    ctx,
                    "roof-stripe",
                    stripeMat,
                    g.cx + side * g.width * 0.1,
                    g.topY + 0.014,
                    g.cz - g.length * 0.07,
                    stripeWidth,
                    0.014,
                    g.length * 0.2,
                );
            }
        }
    }
}
