import type { ThemeKit } from "./ThemeKit";

export function buildForestLoggingLanding(kit: ThemeKit): void {
    const ground = (s: number, lateral: number): number => kit.world.sampleAt(s, lateral).heightM;
    const M = kit.materials;
    for (const s of kit.slots(700, 80)) {
        const road = kit.world.sample(s);
        const side = Math.round(s / 700) % 2 === 0 ? 1 : -1;
        const lateral = side * (road.halfWidthM + 24);
        const base = ground(s, lateral);
        // Cut clearing with stacked timber and a logging truck.
        kit.addBox("logging-clearing", M.shoulder, s + 8, lateral, 24, 0.12, 34, base);
        for (let pile = 0; pile < 2; pile += 1) {
            for (let level = 0; level < 3; level += 1) {
                for (let log = 0; log < 4 - level; log += 1) {
                    kit.addCylinder(
                        "logging-timber",
                        M.trunkMaterial,
                        s + 2 - pile * 12,
                        lateral + (-1.3 + log * 1.3 + level * 0.6) * side,
                        0.72,
                        7.5,
                        base + 0.6 + level * 0.68,
                        7,
                    );
                }
            }
        }
        const truck = s + 14;
        const truckLateral = lateral - side * 2;
        const truckBase = base + 0.15;
        kit.addBox(
            "logging-truck-frame",
            M.roof,
            truck,
            truckLateral,
            2.5,
            0.55,
            9,
            truckBase + 0.9,
        );
        kit.addBox(
            "logging-truck-cab",
            M.signalRed,
            truck + 4,
            truckLateral,
            2.4,
            2.3,
            2.6,
            truckBase + 1.3,
        );
        kit.addBox(
            "logging-truck-glass",
            M.storefrontGlass,
            truck + 4,
            truckLateral,
            2.16,
            1.1,
            0.18,
            truckBase + 2.3,
        );
        for (const wheel of [-3, -1, 2.6, 4.2]) {
            for (const track of [-1.35, 1.35]) {
                kit.addCylinder(
                    "logging-truck-wheel",
                    M.roof,
                    truck + wheel,
                    truckLateral + track,
                    1.05,
                    0.42,
                    truckBase + 0.2,
                    12,
                );
            }
        }
        for (let log = 0; log < 5; log += 1) {
            kit.addCylinder(
                "logging-truck-load",
                M.trunkMaterial,
                truck - 2.4,
                truckLateral + (log - 2) * 0.55,
                0.42,
                6.5,
                truckBase + 1.6,
                6,
            );
        }
        // Tree stumps around the landing.
        for (let stump = 0; stump < 8; stump += 1) {
            const stumpS = s - 16 + stump * 6;
            const stumpLateral = lateral + side * (10 + (stump % 3) * 4);
            kit.addCylinder(
                "logging-stump",
                M.trunkMaterial,
                stumpS,
                stumpLateral,
                0.85,
                0.5,
                ground(stumpS, stumpLateral),
                8,
            );
        }
    }
}

export function buildForestTrailFurniture(kit: ThemeKit): void {
    const ground = (s: number, lateral: number): number => kit.world.sampleAt(s, lateral).heightM;
    const M = kit.materials;
    for (const s of kit.slots(160, 30)) {
        const road = kit.world.sample(s);
        const side = Math.round(s / 160) % 2 === 0 ? -1 : 1;
        const lateral = side * (road.halfWidthM + 2.7);
        const base = ground(s, lateral);
        // Timber trail sign with yellow pointer and reflector.
        kit.addCylinder("trail-sign-post", M.trunkMaterial, s, lateral, 0.16, 2.5, base, 6);
        kit.addBox("trail-sign-pointer", M.hazard, s, lateral, 0.1, 0.7, 1.5, base + 1.9);
        kit.addBox(
            "trail-sign-reflector",
            M.signLit,
            s,
            lateral - side * 0.08,
            0.08,
            0.24,
            0.3,
            base + 2.4,
        );
    }
    for (const s of kit.slots(42, 12)) {
        const road = kit.world.sample(s);
        for (const side of [-1, 1] as const) {
            const lateral = side * (road.halfWidthM + 1.8);
            const base = ground(s, lateral);
            kit.addCylinder("forest-delineator", M.trunkMaterial, s, lateral, 0.12, 1.15, base, 6);
            kit.addBox("forest-reflector", M.signLit, s, lateral, 0.08, 0.18, 0.05, base + 0.9);
        }
    }
}
