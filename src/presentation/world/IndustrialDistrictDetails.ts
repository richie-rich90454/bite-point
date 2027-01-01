import type { ThemeKit } from "./ThemeKit";

export function buildIndustrialRailYard(kit: ThemeKit): void {
    const ground = (s: number, lateral: number): number => kit.world.sampleAt(s, lateral).heightM;
    const M = kit.materials;
    for (const s of kit.slots(900, 120)) {
        const road = kit.world.sample(s);
        const side = Math.round(s / 900) % 2 === 0 ? 1 : -1;
        const lateral = side * (road.halfWidthM + 14);
        const base = ground(s, lateral);
        // Ballast bed with steel rails.
        kit.addBox("rail-yard-ballast", M.shoulder, s, lateral, 5.6, 0.24, 78, base);
        for (const offset of [-1.45, 1.45]) {
            kit.addBox("rail-yard-rail", M.rail, s, lateral + offset, 0.14, 0.18, 78, base + 0.24);
        }
        for (let sleeper = -18; sleeper <= 18; sleeper += 2) {
            kit.addBox(
                "rail-yard-sleeper",
                M.trunkMaterial,
                s + sleeper,
                lateral,
                4.8,
                0.12,
                0.42,
                base + 0.24,
            );
        }
        // Locomotive and freight wagons.
        const trainHead = s - 30;
        kit.addBox(
            "works-locomotive-body",
            M.signalRed,
            trainHead,
            lateral,
            3.2,
            3.2,
            10,
            base + 0.7,
        );
        kit.addBox(
            "works-locomotive-cab",
            M.hazard,
            trainHead + 4,
            lateral,
            2.8,
            2.4,
            3.4,
            base + 3.9,
        );
        kit.addBox(
            "works-locomotive-roof",
            M.roof,
            trainHead + 4,
            lateral,
            3.1,
            0.35,
            3.8,
            base + 6.3,
        );
        kit.addBox(
            "works-locomotive-window",
            M.storefrontGlass,
            trainHead + 5.75,
            lateral,
            2.1,
            1.2,
            0.14,
            base + 4.6,
        );
        kit.addCylinder(
            "works-locomotive-stack",
            M.fence,
            trainHead - 2,
            lateral,
            0.6,
            1.6,
            base + 3.9,
            8,
        );
        for (let wagon = 0; wagon < 5; wagon += 1) {
            const wagonS = trainHead + 12 + wagon * 12;
            if (wagon % 2 === 0) {
                kit.addBox("works-tank-wagon", M.tank, wagonS, lateral, 2.7, 2.6, 10.5, base + 1.2);
                kit.place(
                    M.cylinderSource("works-tank-wagon-drum", M.tank, 14),
                    wagonS,
                    lateral,
                    base + 3.1,
                    2.7,
                    10,
                    2.7,
                    0,
                    Math.PI / 2,
                );
            } else {
                kit.addBox(
                    "works-box-wagon",
                    wagon % 4 === 1 ? M.containerB : M.containerC,
                    wagonS,
                    lateral,
                    2.8,
                    3.4,
                    10.5,
                    base + 0.9,
                );
                kit.addBox(
                    "works-box-wagon-door",
                    M.fence,
                    wagonS,
                    lateral + side * 1.44,
                    2.2,
                    2.8,
                    0.12,
                    base + 1.2,
                );
            }
            kit.addBox("works-wagon-frame", M.roof, wagonS, lateral, 2.7, 0.5, 11, base + 0.55);
            for (const wheelS of [-3.6, 3.6]) {
                for (const track of [-1.45, 1.45]) {
                    kit.addCylinder(
                        "works-wagon-wheel",
                        M.fence,
                        wagonS + wheelS,
                        lateral + track,
                        0.82,
                        1.2,
                        base + 0.25,
                        12,
                    );
                }
            }
        }
    }
}

export function buildIndustrialConveyor(kit: ThemeKit): void {
    const ground = (s: number, lateral: number): number => kit.world.sampleAt(s, lateral).heightM;
    const M = kit.materials;
    for (const s of kit.slots(760, 100)) {
        const road = kit.world.sample(s);
        const side = Math.round(s / 760) % 2 === 0 ? -1 : 1;
        const lateral = side * (road.halfWidthM + 32);
        // Inclined conveyor gantry running between warehouses.
        const startS = s - 40;
        const endS = s + 40;
        const height = 12;
        for (let t = 0; t <= 8; t += 1) {
            const bridgeS = startS + ((endS - startS) * t) / 8;
            const tBase = ground(bridgeS, lateral);
            const rise = 3.2 + (height * t) / 8;
            kit.addBox("conveyor-frame", M.fence, bridgeS, lateral, 2.6, 1.3, 0.35, tBase + rise);
            if (t % 2 === 0) {
                kit.addBox(
                    "conveyor-trestle-a",
                    M.fence,
                    bridgeS,
                    lateral + 1.1,
                    0.28,
                    rise,
                    0.28,
                    tBase,
                );
                kit.addBox(
                    "conveyor-trestle-b",
                    M.fence,
                    bridgeS,
                    lateral - 1.1,
                    0.28,
                    rise,
                    0.28,
                    tBase,
                );
                kit.addBox(
                    "conveyor-cross-brace",
                    M.fence,
                    bridgeS,
                    lateral,
                    2.4,
                    0.2,
                    0.2,
                    tBase + rise * 0.5,
                );
            }
        }
        // Conveyor gallery covers connecting into the warehouses.
        kit.addBox(
            "conveyor-house-a",
            M.wallB,
            startS,
            lateral,
            3.4,
            4,
            8,
            ground(startS, lateral) + 2.4,
        );
        kit.addBox(
            "conveyor-house-b",
            M.wallB,
            endS,
            lateral,
            3.4,
            4,
            8,
            ground(endS, lateral) + height + 1,
        );
    }
}
