import type { ThemeKit } from "./ThemeKit";

/** Desert proving ground: dry lake bed, salt pans, scrub, mesas and roadside stops. */
export class DesertThemeBuilder {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildDesert(): void {
        this.buildDryLake();
        this.buildScrubAndRocks();
        this.buildMesas();
        this.buildTelegraphLine();
        this.buildRoadsideStops();
    }

    private buildDryLake(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(180, 40)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 180) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 38);
            const base = this.ground(s, lateral);
            this.kit.addBox("desert-salt-pan", M.snow, s, lateral, 42, 0.08, 132, base - 0.02);
            this.kit.addBox(
                "desert-salt-pan-edge",
                M.sand,
                s,
                side * (road.halfWidthM + 16),
                6,
                0.12,
                132,
                base - 0.03,
            );
        }
    }

    private buildScrubAndRocks(): void {
        const M = this.kit.materials;
        const scrub = M.coneSource("desert-scrub", M.grassTuft, 5);
        for (const s of this.kit.slots(9, 4)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0xde51);
            const side = random() < 0.5 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 6 + random() * 56);
            const base = this.ground(s, lateral);
            const scale = 0.45 + random() * 0.9;
            this.kit.place(
                scrub,
                s,
                lateral,
                base + scale * 0.3,
                scale,
                scale * 0.7,
                scale,
                random() * Math.PI,
            );
            if (random() < 0.16) {
                const rockScale = 0.6 + random() * 1.6;
                this.kit.place(
                    M.rock,
                    s + 2,
                    lateral + side * 3,
                    base + rockScale * 0.35,
                    rockScale * 1.4,
                    rockScale * 0.8,
                    rockScale,
                    random() * Math.PI * 2,
                );
            }
        }
        for (const s of this.kit.slots(320, 40)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 320) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 30);
            const base = this.ground(s, lateral);
            const height = 6 + this.kit.slotRandom(s, 0x5c0b)() * 10;
            this.kit.place(
                M.cylinderSource("desert-rock-spire", M.rockMaterial, 7),
                s,
                lateral,
                base + height * 0.45,
                2.4 + height * 0.18,
                height,
                2.2 + height * 0.15,
                0,
            );
            this.kit.place(
                M.rock,
                s + 4,
                lateral + side * 4,
                base + 0.6,
                3.2,
                1.4,
                2.6,
                Math.round(s),
            );
        }
    }

    private buildMesas(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(900, 100)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const mesa = side * (road.halfWidthM + 155 + (side > 0 ? 0 : 25));
                const base = this.ground(s, mesa);
                const height = 12 + (side > 0 ? 5 : 0);
                const offset = s + side * 70;
                this.kit.addBox("desert-mesa", M.sand, offset, mesa, 96, height, 60, base + 0.2);
                this.kit.addBox(
                    "desert-mesa-cap",
                    M.rockMaterial,
                    offset,
                    mesa,
                    102,
                    2.4,
                    66,
                    base + height + 0.2,
                );
                this.kit.addBox(
                    "desert-mesa-talus",
                    M.sand,
                    offset + 20,
                    mesa - side * 40,
                    60,
                    3.2,
                    26,
                    base,
                );
            }
        }
    }

    private buildTelegraphLine(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(100, 30)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 100) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 5.4);
            const base = this.ground(s, lateral);
            this.kit.addCylinder(
                "desert-telegraph-pole",
                M.trunkMaterial,
                s,
                lateral,
                0.22,
                8,
                base,
                6,
            );
            this.kit.addBox(
                "desert-telegraph-arm",
                M.trunkMaterial,
                s,
                lateral,
                2.4,
                0.14,
                0.14,
                base + 7.4,
            );
            this.kit.addBox(
                "desert-telegraph-wire",
                M.fence,
                s + 50,
                lateral,
                0.05,
                0.05,
                100,
                base + 7.45,
            );
            if (Math.round(s / 100) % 3 === 0) {
                this.kit.addBox(
                    "desert-mile-post",
                    M.signLit,
                    s + 10,
                    side * (road.halfWidthM + 2.2),
                    0.5,
                    0.7,
                    0.12,
                    this.ground(s + 10, side * (road.halfWidthM + 2.2)) + 1.1,
                );
            }
        }
    }

    private buildRoadsideStops(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1640, 100)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 1640) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 22);
            const base = this.ground(s, lateral);
            this.kit.addBox("desert-diner-body", M.wallA, s, lateral, 14, 4.2, 8, base);
            this.kit.addBox("desert-diner-roof", M.roof, s, lateral, 15.4, 0.5, 9.4, base + 4.2);
            this.kit.addBox(
                "desert-diner-windows",
                M.storefrontGlass,
                s,
                lateral - side * 4.05,
                11,
                1.8,
                0.16,
                base + 1.4,
            );
            this.kit.addBox(
                "desert-diner-sign",
                M.signalRed,
                s,
                lateral,
                5.4,
                1.3,
                0.3,
                base + 5.2,
            );
            this.kit.addCylinder("desert-diner-sign-post", M.fence, s, lateral, 0.3, 5.4, base, 8);
            for (let pump = 0; pump < 2; pump += 1) {
                const pumpS = s - 14 - pump * 5;
                const pumpLateral = side * (road.halfWidthM + 7);
                const pumpBase = this.ground(pumpS, pumpLateral);
                this.kit.addBox(
                    "desert-pump-island",
                    M.sidewalk,
                    pumpS,
                    pumpLateral,
                    2.6,
                    0.25,
                    4.6,
                    pumpBase,
                );
                this.kit.addBox(
                    "desert-pump-body",
                    M.signalRed,
                    pumpS,
                    pumpLateral,
                    1.2,
                    1.8,
                    1.2,
                    pumpBase + 0.25,
                );
                this.kit.addBox(
                    "desert-pump-face",
                    M.signLit,
                    pumpS,
                    pumpLateral - side * 0.61,
                    0.8,
                    0.7,
                    0.05,
                    pumpBase + 1,
                );
            }
        }
    }
}
