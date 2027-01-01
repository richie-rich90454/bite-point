import type { CarKit } from "./carKits";
import { box, geometry, material, type KitContext } from "./carKitContext";

export function addAero(ctx: KitContext, kit: CarKit): void {
    const g = geometry(ctx.bounds);
    const carbon = (color: string) => material(ctx, "aero", color, 0.35, 0.32);
    if (kit.wing) {
        const wing = kit.wing;
        const wingWidth = Math.max(0.78, g.width * wing.width);
        const wingZ = g.rear + wing.depth * 0.3;
        const baseY = Math.min(g.deckY, g.topY - 0.12);
        const wingY = baseY + wing.height;
        const wingMat = carbon(wing.color);
        box(ctx, "wing-blade", wingMat, g.cx, wingY, wingZ, wingWidth, 0.05, wing.chord, -0.14);
        box(
            ctx,
            "wing-flap",
            wingMat,
            g.cx,
            wingY + 0.032,
            wingZ + wing.chord * 0.32,
            wingWidth * 0.96,
            0.022,
            wing.chord * 0.36,
            -0.22,
        );
        if (wing.endplates) {
            for (const side of [-1, 1] as const) {
                box(
                    ctx,
                    "wing-endplate",
                    wingMat,
                    g.cx + side * wingWidth * 0.5,
                    wingY + 0.01,
                    wingZ,
                    0.035,
                    0.19,
                    wing.chord * 1.05,
                );
            }
        }
        for (let index = 0; index < wing.supports; index += 1) {
            const offset = wing.supports === 1 ? 0 : (index === 0 ? -1 : 1) * g.width * 0.28;
            box(
                ctx,
                "wing-support",
                wingMat,
                g.cx + offset,
                baseY + wing.height * 0.5,
                wingZ + 0.03,
                0.045,
                wing.height,
                0.1,
                0.06,
            );
        }
    }
    if (kit.skirts) {
        const skirtMat = carbon(kit.skirts);
        for (const side of [-1, 1] as const) {
            box(
                ctx,
                "skirt",
                skirtMat,
                g.cx + side * (g.width * 0.5 + 0.025),
                g.ground + 0.13,
                g.cz,
                0.075,
                0.11,
                g.length * 0.54,
            );
        }
    }
    if (kit.flares) {
        const flareMat = carbon(kit.flares);
        for (const wheel of ctx.wheels) {
            const side = wheel.x >= g.cx ? 1 : -1;
            box(
                ctx,
                "flare",
                flareMat,
                g.cx + side * (g.width * 0.5 + 0.015),
                Math.max(g.ground + wheel.radius * 1.18, wheel.y + wheel.radius * 0.55),
                wheel.z,
                0.14,
                wheel.radius * 0.72,
                wheel.radius * 2.5,
                0,
                0,
                side * 0.08,
            );
        }
    }
}
