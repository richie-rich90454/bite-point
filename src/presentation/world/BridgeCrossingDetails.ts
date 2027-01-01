import type { ThemeKit } from "./ThemeKit";

const TOWER_SPACING_M = 320;
const CABLE_TOP_M = 38;
const CABLE_SAG_M = 24;

export function buildBridgeCables(kit: ThemeKit): void {
    const M = kit.materials;
    const start = kit.startS;
    const end = start + kit.lengthM;
    const segment = 8;
    for (let s = start; s < end; s += segment) {
        const midS = s + segment * 0.5;
        const road = kit.world.sample(midS);
        const base = kit.world.sampleAt(midS, 0).heightM;
        const lateral = road.halfWidthM + 1.9;
        const phase =
            (((midS % TOWER_SPACING_M) + TOWER_SPACING_M) % TOWER_SPACING_M) / TOWER_SPACING_M;
        const profile = Math.sin(Math.PI * phase);
        const cableY = base + CABLE_TOP_M - CABLE_SAG_M * profile;
        for (const side of [-1, 1] as const) {
            // Main suspension cable approximated by short straight segments.
            kit.addBox(
                "bridge-main-cable",
                M.fence,
                midS,
                side * lateral,
                0.34,
                0.34,
                segment + 0.15,
                cableY,
            );
            // Suspenders hang from the main cable to the deck.
            const hangerHeight = Math.max(0.7, cableY - (base + 1.2));
            if (Math.round(s) % 16 === 0) {
                kit.addBox(
                    "bridge-suspender",
                    M.fence,
                    s,
                    side * lateral,
                    0.08,
                    hangerHeight,
                    0.08,
                    base + 1.2,
                );
                kit.addBox(
                    "bridge-suspender-clamp",
                    M.fence,
                    s,
                    side * lateral,
                    0.42,
                    0.2,
                    0.28,
                    cableY,
                );
            }
        }
    }
}

export function buildBridgeShips(kit: ThemeKit, level: number): void {
    const M = kit.materials;
    const start = kit.startS;
    const end = start + kit.lengthM;
    const first = Math.ceil(start / 560) * 560;
    for (let s = first; s < end; s += 560) {
        const road = kit.world.sample(s + 40);
        const side = Math.round(s / 560) % 2 === 0 ? 1 : -1;
        const lateral = side * (road.halfWidthM + 46);
        // Cargo ship hull with deckhouse, containers and wake.
        kit.addBox("ship-hull", M.roof, s + 40, lateral, 13, 2.8, 34, level + 0.1);
        kit.addBox("ship-deck", M.wallC, s + 40, lateral, 12, 0.5, 32, level + 2.9);
        kit.addBox("ship-bow", M.roof, s + 59, lateral, 8, 2.4, 6, level + 0.3);
        kit.addBox("ship-bridge", M.wallB, s + 28, lateral, 8, 5.5, 6, level + 3.2);
        kit.addBox(
            "ship-bridge-window",
            M.signLit,
            s + 28,
            lateral - side * 4.05,
            6,
            0.8,
            0.15,
            level + 6.6,
        );
        kit.addCylinder("ship-funnel", M.signalRed, s + 24, lateral, 2.2, 4.4, level + 8.4, 10);
        const stack = [M.containerA, M.containerB, M.containerC];
        for (let row = 0; row < 3; row += 1) {
            for (let tier = 0; tier < 2; tier += 1) {
                kit.addBox(
                    "ship-container",
                    stack[(row + tier) % 3]!,
                    s + 37 + row * 7,
                    lateral,
                    5.8,
                    2.5,
                    4.2,
                    level + 3.2 + tier * 2.55,
                );
            }
        }
        kit.addCylinder("ship-mast", M.fence, s + 59, lateral, 0.22, 7, level + 2.6, 6);
        kit.addBox(
            "ship-mast-light",
            M.signalGreen,
            s + 59,
            lateral,
            0.35,
            0.35,
            0.35,
            level + 9.6,
        );
        // Foam wake around the hull.
        kit.addBox("ship-wake", M.foam, s + 66, lateral, 6, 0.12, 16, level + 0.08);
    }
}

export function buildBridgeSignGantries(kit: ThemeKit): void {
    const M = kit.materials;
    const start = kit.startS;
    const end = start + kit.lengthM;
    const first = Math.ceil(start / 480) * 480;
    for (let s = first; s < end; s += 480) {
        const road = kit.world.sample(s + 30);
        const base = kit.world.sampleAt(s + 30, 0).heightM;
        const lateral = road.halfWidthM + 1.2;
        for (const side of [-1, 1] as const) {
            kit.addCylinder(
                "bridge-sign-post",
                M.fence,
                s + 30,
                side * lateral,
                0.28,
                7.6,
                base,
                8,
            );
        }
        kit.addBox(
            "bridge-sign-truss",
            M.fence,
            s + 30,
            0,
            lateral * 2 + 2.2,
            0.55,
            0.6,
            base + 7.2,
        );
        kit.addBox(
            "bridge-sign-board-a",
            M.signLit,
            s + 30,
            -road.halfWidthM * 0.45,
            3.8,
            2.1,
            0.16,
            base + 5.4,
        );
        kit.addBox(
            "bridge-sign-board-b",
            M.hazard,
            s + 30,
            road.halfWidthM * 0.45,
            3.8,
            1.6,
            0.16,
            base + 5.4,
        );
        // Windsock on the gantry.
        kit.addCylinder(
            "bridge-windsock-pole",
            M.fence,
            s + 24,
            road.halfWidthM + 1.2,
            0.12,
            4.6,
            base + 7.4,
            6,
        );
        kit.place(
            M.coneSource("bridge-windsock", M.hazard, 7),
            s + 24,
            road.halfWidthM + 1.2,
            base + 9.8,
            0.65,
            1.9,
            0.65,
            0,
            0.9,
        );
    }
}
