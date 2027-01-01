import { waterLevelFor, type ThemeKit } from "./ThemeKit";

export function buildCoastalBeachFurniture(kit: ThemeKit): void {
    const ground = (s: number, lateral: number): number => kit.world.sampleAt(s, lateral).heightM;
    const M = kit.materials;
    const level = waterLevelFor(kit.world);
    for (const s of kit.slots(110, 30)) {
        const road = kit.world.sample(s);
        const random = kit.slotRandom(s, 0xb3ac);
        if (random() < 0.4) continue;
        const lateral = -(road.halfWidthM + 26 + random() * 14);
        const base = Math.max(level + 0.5, ground(s, lateral));
        // Striped beach umbrella and towel.
        kit.addCylinder("beach-umbrella-pole", M.trunkMaterial, s, lateral, 0.08, 2.4, base, 6);
        kit.place(
            M.coneSource("beach-umbrella", random() < 0.5 ? M.signalRed : M.hazard, 10),
            s,
            lateral,
            base + 2.2,
            3.4,
            1.1,
            3.4,
            0,
        );
        kit.addBox("beach-towel", M.snow, s + 1.8, lateral + 1.4, 1.8, 0.04, 2.5, base + 0.05);
        if (random() < 0.4) {
            kit.addBox("beach-cabana", M.wallA, s + 8, lateral - 1, 3, 2.4, 2.4, base);
            kit.addBox(
                "beach-cabana-roof",
                M.awning,
                s + 8,
                lateral - 1,
                3.8,
                0.25,
                3.0,
                base + 2.4,
            );
        }
        // Lifeguard tower on stilts with ramp.
        const guard = -(road.halfWidthM + 38);
        const guardBase = Math.max(level + 0.7, ground(s + 16, guard));
        for (const leg of [-1.4, 1.4]) {
            for (const legS of [-1.4, 1.4]) {
                kit.addCylinder(
                    "lifeguard-leg",
                    M.trunkMaterial,
                    s + 16 + legS,
                    guard + leg,
                    0.26,
                    4,
                    guardBase,
                    6,
                );
            }
        }
        kit.addBox("lifeguard-deck", M.trunkMaterial, s + 16, guard, 4.2, 0.26, 4.2, guardBase + 4);
        kit.addBox("lifeguard-cabin", M.signalRed, s + 16, guard, 3.4, 2.3, 2.8, guardBase + 4.3);
        kit.addBox(
            "lifeguard-window",
            M.storefrontGlass,
            s + 16,
            guard + 1.75,
            4.8,
            1.1,
            0.16,
            guardBase + 4.9,
        );
        kit.addBox("lifeguard-roof", M.snow, s + 16, guard, 4.4, 0.25, 3.8, guardBase + 6.6);
        kit.place(
            M.boxSource("lifeguard-ramp", M.trunkMaterial),
            s + 16,
            guard - 3.2,
            guardBase + 2.1,
            1.4,
            0.2,
            4.8,
            0,
            -0.42,
        );
    }
}

export function buildCoastalSeaStacks(kit: ThemeKit): void {
    const M = kit.materials;
    const level = waterLevelFor(kit.world);
    for (const s of kit.slots(420, 60)) {
        const road = kit.world.sample(s);
        const random = kit.slotRandom(s, 0x5ea5);
        // Offshore sea stacks and distant island silhouettes.
        for (let stack = 0; stack < 3; stack += 1) {
            const lateral = -(road.halfWidthM + 90 + stack * 34 + random() * 24);
            const height = 8 + random() * 18;
            kit.place(
                M.cylinderSource("sea-stack", M.rockMaterial, 7),
                s + (stack - 1) * 14,
                lateral,
                level + height * 0.38,
                height * 0.42,
                height,
                height * 0.38,
                random() * 6,
            );
            kit.place(
                M.coneSource("sea-stack-top", M.rockMaterial, 7),
                s + (stack - 1) * 14,
                lateral,
                level + height * 0.82,
                height * 0.3,
                height * 0.42,
                height * 0.28,
                random() * 6,
            );
        }
        // Sailing yachts and a small fishing boat moored offshore.
        for (let boat = 0; boat < 2; boat += 1) {
            const boatLateral = -(road.halfWidthM + 62 + boat * 26);
            const boatS = s + 15 + boat * 24;
            kit.addBox("yacht-hull", M.snow, boatS, boatLateral, 3.2, 1.15, 9.2, level + 0.2);
            kit.addBox(
                "yacht-cabin",
                M.wallB,
                boatS - 1.4,
                boatLateral,
                2.4,
                1.2,
                3.4,
                level + 1.35,
            );
            kit.addCylinder(
                "yacht-mast",
                M.fence,
                boatS + 1.2,
                boatLateral,
                0.2,
                11.5,
                level + 1.4,
                6,
            );
            kit.addBox(
                "yacht-boom",
                M.fence,
                boatS + 0.2,
                boatLateral,
                2.6,
                0.16,
                0.16,
                level + 3.4,
            );
            kit.place(
                M.boxSource("yacht-sail", M.snow),
                boatS + 1.4,
                boatLateral + 0.05,
                level + 6.3,
                0.12,
                7.2,
                3.8,
                0,
                0.04,
            );
            kit.addCylinder(
                "yacht-buoy",
                M.signalAmber,
                boatS - 6,
                boatLateral + 3,
                0.9,
                0.9,
                level + 0.05,
                10,
            );
        }
        // Wooden fishing pier with rowboats tied beside it.
        const dockS = s + 40;
        const dockLateral = -(road.halfWidthM + 54);
        kit.addBox("dock-plank", M.trunkMaterial, dockS, dockLateral, 4, 0.22, 26, level + 0.9);
        for (let post = 0; post < 5; post += 1) {
            kit.addCylinder(
                "dock-post",
                M.trunkMaterial,
                dockS + (post - 2) * 6,
                dockLateral,
                0.38,
                3,
                level - 1,
                7,
            );
        }
        for (let row = 0; row < 2; row += 1) {
            const rowS = dockS + (row === 0 ? -8 : 8);
            const rowLateral = dockLateral - 4.6;
            kit.addBox(
                "rowboat-hull",
                row === 0 ? M.awning : M.signalRed,
                rowS,
                rowLateral,
                1.9,
                0.7,
                4.2,
                level + 0.25,
            );
            kit.addBox(
                "rowboat-seat",
                M.trunkMaterial,
                rowS,
                rowLateral,
                1.7,
                0.16,
                0.5,
                level + 0.75,
            );
        }
    }
}

export function buildCoastalSeawall(kit: ThemeKit): void {
    const ground = (s: number, lateral: number): number => kit.world.sampleAt(s, lateral).heightM;
    const M = kit.materials;
    for (const s of kit.slots(24, 8)) {
        const road = kit.world.sample(s);
        for (const side of [-1, 1] as const) {
            const lateral = side * (road.halfWidthM + 2.9);
            const base = ground(s, lateral);
            if (side < 0) {
                // Low stone seawall along the beach edge.
                kit.addBox("seawall-base", M.foundation, s, lateral, 0.75, 0.75, 24, base - 0.15);
                kit.addBox("seawall-cap", M.sidewalk, s, lateral, 0.9, 0.18, 24, base + 0.55);
            } else {
                // Timber guard rail on the cliff side.
                kit.addBox("coast-rail-post", M.trunkMaterial, s, lateral, 0.18, 1.1, 0.18, base);
                kit.addBox(
                    "coast-rail-top",
                    M.trunkMaterial,
                    s + 12,
                    lateral,
                    0.12,
                    0.2,
                    0.14,
                    base + 0.85,
                );
            }
        }
    }
    for (const s of kit.slots(390, 60)) {
        const road = kit.world.sample(s);
        const side = 1;
        const lateral = side * (road.halfWidthM + 7);
        const base = ground(s, lateral);
        // Scenic overlook deck with railing, telescope and information board.
        kit.addBox("overlook-deck", M.sidewalk, s, lateral, 5.2, 0.3, 9, base + 0.2);
        kit.addBox("overlook-rail", M.rail, s, lateral + side * 2.5, 0.16, 1.05, 9, base + 1.2);
        for (const post of [-4.3, -1.4, 1.4, 4.3]) {
            kit.addCylinder(
                "overlook-post",
                M.fence,
                s + post,
                lateral + side * 2.5,
                0.14,
                1.1,
                base + 0.2,
                6,
            );
        }
        kit.addCylinder(
            "overlook-telescope",
            M.fence,
            s + 1,
            lateral + side * 1.6,
            0.3,
            1.2,
            base + 0.2,
            8,
        );
        kit.addBox(
            "overlook-telescope-head",
            M.wallC,
            s + 1,
            lateral + side * 1.6,
            0.55,
            0.35,
            0.55,
            base + 1.45,
        );
        kit.addBox(
            "overlook-board",
            M.signLit,
            s - 2.2,
            lateral - side * 1.4,
            1.5,
            1.1,
            0.16,
            base + 2.6,
        );
        kit.addCylinder(
            "overlook-board-post",
            M.trunkMaterial,
            s - 2.2,
            lateral - side * 1.4,
            0.16,
            2.6,
            base + 0.2,
            6,
        );
        // Beach parking pull-off with a parked van.
        const bay = -side * (road.halfWidthM + 10);
        const bayBase = ground(s + 20, bay);
        kit.addBox("coast-parking-bay", M.shoulder, s + 20, bay, 6, 0.12, 26, bayBase);
        for (const line of [-8, -2, 4, 10]) {
            kit.addBox(
                "coast-parking-line",
                M.markings,
                s + 20 + line,
                bay,
                0.14,
                0.03,
                5,
                bayBase + 0.06,
            );
        }
        kit.addBox("coast-van-body", M.wallA, s + 16, bay, 2.2, 2.1, 4.8, bayBase + 0.35);
        kit.addBox(
            "coast-van-window",
            M.storefrontGlass,
            s + 17.2,
            bay,
            1.9,
            0.7,
            1.2,
            bayBase + 2.45,
        );
        for (const wheel of [-1.6, 1.6]) {
            for (const track of [-1.18, 1.18]) {
                kit.addCylinder(
                    "coast-van-wheel",
                    M.roof,
                    s + 16 + wheel,
                    bay + track,
                    0.78,
                    0.32,
                    bayBase + 0.12,
                    10,
                );
            }
        }
    }
}
