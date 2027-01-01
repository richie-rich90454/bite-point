import type { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";
import { buildForestLoggingLanding, buildForestTrailFurniture } from "./ForestRunDetails";

/** Forest Run: dense misty woodland with creeks, footbridges, logging trails and a lookout tower. */
export class ForestRunMap {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        this.foliage.addTrees(46, false);
        this.foliage.addRocks(14);
        this.foliage.addGrassTufts(90);
        this.foliage.addUndergrowth(60);
        this.foliage.addFallenLogs(10);
        this.buildDeepTrees();
        this.buildCreeks();
        this.buildRangerStation();
        this.buildLookoutTower();
        buildForestLoggingLanding(this.kit);
        buildForestTrailFurniture(this.kit);
    }

    private buildDeepTrees(): void {
        for (const s of this.kit.slots(9, 3)) {
            const random = this.kit.slotRandom(s, 0xf0e5);
            if (random() < 0.25) continue;
            const road = this.kit.world.sample(s);
            const side = random() < 0.5 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 8 + random() * 46);
            const base = this.ground(s, lateral);
            if (random() < 0.24) {
                this.foliage.buildConifer(s, lateral, base, 7 + random() * 8);
            } else {
                this.foliage.buildBroadleaf(s, lateral, base, 6 + random() * 7);
            }
        }
    }

    private buildCreeks(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(500, 90)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 500) % 2 === 0 ? 1 : -1;
            // Winding creek on one side of the lane.
            for (let step = 0; step < 8; step += 1) {
                const creekS = s + (step - 4) * 9;
                const wobble = Math.sin(step * 1.1) * 5;
                const lateral = side * (road.halfWidthM + 18 + wobble);
                const base = this.ground(creekS, lateral);
                this.kit.place(
                    M.boxSource("forest-creek-water", M.shallowWater),
                    creekS,
                    lateral,
                    base + 0.06,
                    7.5,
                    0.12,
                    11,
                    Math.sin(step * 0.7) * 0.2,
                );
                this.kit.place(
                    M.cylinderSource("forest-creek-stone", M.rockMaterial, 7),
                    creekS + 3,
                    lateral + side * 3.4,
                    base + 0.3,
                    1.4,
                    0.6,
                    1.1,
                    step,
                );
            }
            // Timber footbridge crossing the creek.
            const bridgeS = s + 26;
            const bridgeLateral = side * (road.halfWidthM + 17);
            const bridgeBase = this.ground(bridgeS, bridgeLateral);
            this.kit.addBox(
                "forest-bridge-deck",
                M.trunkMaterial,
                bridgeS,
                bridgeLateral,
                3,
                0.24,
                11,
                bridgeBase + 1.1,
            );
            for (const rail of [-1.5, 1.5]) {
                this.kit.addBox(
                    "forest-bridge-rail",
                    M.trunkMaterial,
                    bridgeS,
                    bridgeLateral + rail,
                    0.14,
                    1.05,
                    11,
                    bridgeBase + 1.55,
                );
                for (const post of [-4.4, 0, 4.4]) {
                    this.kit.addBox(
                        "forest-bridge-post",
                        M.trunkMaterial,
                        bridgeS + post,
                        bridgeLateral + rail,
                        0.18,
                        1.5,
                        0.18,
                        bridgeBase + 1.3,
                    );
                }
            }
            this.kit.addBox(
                "forest-bridge-beam-a",
                M.trunkMaterial,
                bridgeS + 3.2,
                bridgeLateral,
                0.28,
                1.9,
                0.28,
                bridgeBase,
            );
            this.kit.addBox(
                "forest-bridge-beam-b",
                M.trunkMaterial,
                bridgeS - 3.2,
                bridgeLateral,
                0.28,
                1.9,
                0.28,
                bridgeBase,
            );
        }
    }

    private buildRangerStation(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(760, 80)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 760) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 17);
            const base = this.ground(s, lateral);
            // Log ranger station with covered porch, stone chimney and flagpole.
            this.kit.addBox(
                "ranger-station-base",
                M.foundation,
                s,
                lateral,
                10.5,
                1,
                8,
                base - 0.1,
            );
            this.kit.addBox(
                "ranger-station-walls",
                M.trunkMaterial,
                s,
                lateral,
                9.4,
                3.4,
                7,
                base + 0.8,
            );
            this.kit.place(
                M.boxSource("ranger-station-roof-a", M.roof),
                s,
                lateral,
                base + 4.4,
                11.4,
                0.45,
                4.4,
                0,
                0.45,
            );
            this.kit.place(
                M.boxSource("ranger-station-roof-b", M.roof),
                s,
                lateral,
                base + 4.4,
                11.4,
                0.45,
                4.4,
                0,
                -0.45,
            );
            this.kit.addBox(
                "ranger-station-chimney",
                M.rockMaterial,
                s + 2.8,
                lateral,
                1,
                3.4,
                1,
                base + 3.8,
            );
            this.kit.addBox(
                "ranger-station-porch",
                M.trunkMaterial,
                s,
                lateral - side * 4.2,
                9.8,
                0.26,
                1.9,
                base + 0.85,
            );
            for (const post of [-4.2, -1.4, 1.4, 4.2]) {
                this.kit.addCylinder(
                    "ranger-station-post",
                    M.trunkMaterial,
                    s + post,
                    lateral - side * 5.0,
                    0.18,
                    2.6,
                    base + 0.85,
                    6,
                );
            }
            this.kit.addBox(
                "ranger-station-door",
                M.roof,
                s,
                lateral - side * 3.5,
                1.2,
                2.1,
                0.16,
                base + 0.85,
            );
            for (const window of [-2.8, 2.8]) {
                this.kit.addBox(
                    "ranger-window",
                    M.signLit,
                    s + window,
                    lateral - side * 3.52,
                    1.4,
                    1.2,
                    0.16,
                    base + 2.1,
                );
            }
            this.kit.addCylinder("ranger-flagpole", M.fence, s - 8, lateral, 0.16, 7.5, base, 6);
            this.kit.addBox("ranger-flag", M.hazard, s - 8, lateral, 1.4, 0.9, 0.06, base + 6.4);
            // Woodpile and rain barrel.
            for (let log = 0; log < 5; log += 1) {
                this.kit.addCylinder(
                    "ranger-logs",
                    M.trunkMaterial,
                    s + 6.5,
                    lateral + side * 5.4,
                    0.34,
                    2.4,
                    base + 0.2 + (log % 2) * 0.34,
                    6,
                );
            }
            this.kit.addCylinder(
                "ranger-barrel",
                M.roof,
                s + 5,
                lateral - side * 5.6,
                1.1,
                1.4,
                base,
                10,
            );
        }
    }

    private buildLookoutTower(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(920, 90)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 920) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 23);
            const base = this.ground(s, lateral);
            for (const [dx, dz] of [
                [-1.7, -1.7],
                [1.7, -1.7],
                [-1.7, 1.7],
                [1.7, 1.7],
            ] as const) {
                this.kit.addBox(
                    "lookout-leg",
                    M.trunkMaterial,
                    s + dz,
                    lateral + dx,
                    0.34,
                    11,
                    0.34,
                    base,
                );
                this.kit.addBox(
                    "lookout-cross-a",
                    M.trunkMaterial,
                    s,
                    lateral,
                    0.22,
                    11,
                    0.22,
                    base,
                    0.65,
                );
                this.kit.addBox(
                    "lookout-cross-b",
                    M.trunkMaterial,
                    s,
                    lateral,
                    0.22,
                    11,
                    0.22,
                    base,
                    -0.65,
                );
            }
            this.kit.addBox("lookout-deck", M.trunkMaterial, s, lateral, 5.8, 0.34, 5.8, base + 11);
            this.kit.addBox("lookout-cabin", M.wallB, s, lateral, 4.2, 2.8, 4.2, base + 11.3);
            this.kit.addBox(
                "lookout-windows",
                M.storefrontGlass,
                s,
                lateral,
                4.24,
                1.3,
                4.24,
                base + 12,
            );
            this.kit.place(
                M.boxSource("lookout-roof", M.roof),
                s,
                lateral,
                base + 14.4,
                5.6,
                0.4,
                5.6,
                0,
                0.12,
            );
            this.kit.addBox(
                "lookout-railing",
                M.trunkMaterial,
                s,
                lateral,
                5.7,
                0.12,
                0.12,
                base + 12,
            );
        }
    }
}
