import type { ThemeKit } from "./ThemeKit";

/** Landmark sets unique to the forest, back-road, desert and tour maps. */
export class ForestSignatures {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildForestRun(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(480, 60)) {
            if (!this.kit.isTheme(s, "forest")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 480) % 2 === 0 ? -1 : 1;
            // Timber fire lookout tower with a glazed cabin.
            const tower = side * (road.halfWidthM + 22);
            const base = this.ground(s, tower);
            for (const [dx, dz] of [
                [-1.6, -1.6],
                [1.6, -1.6],
                [-1.6, 1.6],
                [1.6, 1.6],
            ] as const) {
                this.kit.addBox(
                    "forest-lookout-leg",
                    M.trunkMaterial,
                    s + dz,
                    tower + dx,
                    0.34,
                    8.4,
                    0.34,
                    base,
                );
                this.kit.addBox(
                    "forest-lookout-brace",
                    M.trunkMaterial,
                    s,
                    tower,
                    0.22,
                    8.4,
                    0.22,
                    base,
                    0.6,
                );
            }
            this.kit.addBox(
                "forest-lookout-deck",
                M.trunkMaterial,
                s,
                tower,
                5.2,
                0.3,
                5.2,
                base + 8.4,
            );
            this.kit.addBox("forest-lookout-cabin", M.wallB, s, tower, 3.8, 2.6, 3.8, base + 8.7);
            this.kit.place(
                M.boxSource("forest-lookout-roof", M.roof),
                s,
                tower,
                base + 11.9,
                4.8,
                0.35,
                4.8,
                0,
                0.1,
            );
            // Wooden footbridge over a roadside creek.
            const creek = -side * (road.halfWidthM + 8);
            const creekBase = this.ground(s + 24, creek);
            this.kit.addBox(
                "forest-creek-water",
                M.shallowWater,
                s + 24,
                creek,
                5,
                0.12,
                11,
                creekBase - 0.1,
            );
            this.kit.addBox(
                "forest-footbridge-deck",
                M.trunkMaterial,
                s + 24,
                creek,
                2.6,
                0.22,
                10,
                creekBase + 1.2,
            );
            for (const rail of [-1.3, 1.3]) {
                this.kit.addBox(
                    "forest-footbridge-rail",
                    M.trunkMaterial,
                    s + 24,
                    creek + rail,
                    0.14,
                    1.0,
                    10,
                    creekBase + 1.6,
                );
            }
            for (const post of [-4, 0, 4]) {
                this.kit.addBox(
                    "forest-footbridge-post",
                    M.trunkMaterial,
                    s + 24 + post,
                    creek,
                    2.9,
                    0.3,
                    0.3,
                    creekBase,
                );
            }
        }
        for (const s of this.kit.slots(310, 40)) {
            if (!this.kit.isTheme(s, "forest")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 310) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 4.2);
            const base = this.ground(s, lateral);
            // Trailhead information kiosk with a posted route map.
            this.kit.addBox(
                "forest-kiosk-post-a",
                M.trunkMaterial,
                s,
                lateral,
                0.18,
                2.6,
                0.18,
                base,
            );
            this.kit.addBox(
                "forest-kiosk-post-b",
                M.trunkMaterial,
                s + 1.6,
                lateral,
                0.18,
                2.6,
                0.18,
                base,
            );
            this.kit.addBox(
                "forest-kiosk-board",
                M.signLit,
                s + 0.8,
                lateral,
                0.12,
                1.5,
                2.1,
                base + 1.1,
            );
            this.kit.addBox(
                "forest-kiosk-awning",
                M.roof,
                s + 0.8,
                lateral,
                0.7,
                0.14,
                2.6,
                base + 2.6,
            );
        }
    }
}
