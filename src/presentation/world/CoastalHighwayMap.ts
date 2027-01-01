import { waterLevelFor, type ThemeKit } from "./ThemeKit";
import { CoastThemeBuilder } from "./CoastTheme";
import { FoliageBuilder } from "./Foliage";
import {
    buildCoastalBeachFurniture,
    buildCoastalSeaStacks,
    buildCoastalSeawall,
} from "./CoastalHighwayDetails";

/** Coastal Highway: golden-hour shoreline with lighthouse, pier, surf village, boats and overlooks. */
export class CoastalHighwayMap {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        new CoastThemeBuilder(this.kit).buildCoast();
        this.foliage.addGrassTufts(40);
        this.buildLighthouses();
        this.buildPiers();
        this.buildSurfVillage();
        buildCoastalBeachFurniture(this.kit);
        buildCoastalSeaStacks(this.kit);
        buildCoastalSeawall(this.kit);
    }

    private buildLighthouses(): void {
        const M = this.kit.materials;
        const level = waterLevelFor(this.kit.world);
        for (const s of this.kit.slots(760, 80)) {
            const road = this.kit.world.sample(s);
            const lateral = -(road.halfWidthM + 30);
            const base = Math.max(level + 1, this.ground(s, lateral));
            // Tapered lighthouse tower with stripes, gallery and lantern room.
            this.kit.addCylinder("lighthouse-plinth", M.foundation, s, lateral, 7.4, 1.2, base, 14);
            for (let tier = 0; tier < 5; tier += 1) {
                const diameter = 5.2 - tier * 0.36;
                this.kit.addCylinder(
                    tier % 2 === 0 ? "lighthouse-white" : "lighthouse-red",
                    tier % 2 === 0 ? M.snow : M.signalRed,
                    s,
                    lateral,
                    diameter,
                    4.6,
                    base + 1.2 + tier * 4.6,
                    14,
                );
            }
            this.kit.addCylinder(
                "lighthouse-gallery",
                M.fence,
                s,
                lateral,
                5.2,
                0.5,
                base + 24.2,
                14,
            );
            for (const angle of [0, 1.57, 3.14, 4.71]) {
                this.kit.addCylinder(
                    "lighthouse-rail-post",
                    M.fence,
                    s + Math.cos(angle) * 2.2,
                    lateral + Math.sin(angle) * 2.2,
                    0.12,
                    1.1,
                    base + 24.7,
                    6,
                );
            }
            this.kit.addCylinder(
                "lighthouse-lantern",
                M.signLit,
                s,
                lateral,
                3.2,
                3,
                base + 24.7,
                10,
            );
            this.kit.addCylinder(
                "lighthouse-cap",
                M.signalRed,
                s,
                lateral,
                3.8,
                1.5,
                base + 27.7,
                10,
            );
            this.kit.addCylinder(
                "lighthouse-finial",
                M.fence,
                s,
                lateral,
                0.32,
                1.6,
                base + 29.2,
                6,
            );
            // Keeper's cottage with pitched roof and stone wall.
            const cottage = lateral - 9;
            const cottageBase = Math.max(level + 0.8, this.ground(s + 4, cottage));
            this.kit.addBox("keeper-cottage", M.wallB, s + 4, cottage, 8.4, 3.6, 6.4, cottageBase);
            this.kit.place(
                M.boxSource("keeper-roof-a", M.roof),
                s + 4,
                cottage,
                cottageBase + 4.2,
                9.8,
                0.45,
                4,
                0,
                0.52,
            );
            this.kit.place(
                M.boxSource("keeper-roof-b", M.roof),
                s + 4,
                cottage,
                cottageBase + 4.2,
                9.8,
                0.45,
                4,
                0,
                -0.52,
            );
            this.kit.addBox(
                "keeper-chimney",
                M.wallC,
                s + 6,
                cottage,
                0.8,
                2.8,
                0.8,
                cottageBase + 4.8,
            );
            this.kit.addBox(
                "keeper-window",
                M.signLit,
                s + 2,
                cottage,
                1.2,
                1.2,
                0.16,
                cottageBase + 1.4,
            );
            this.kit.addBox("keeper-door", M.awning, s + 5.4, cottage, 1.1, 2.1, 0.16, cottageBase);
            for (let fence = 0; fence < 5; fence += 1) {
                this.kit.addBox(
                    "keeper-wall",
                    M.rockMaterial,
                    s - 2 + fence * 2.6,
                    cottage - 5,
                    2.4,
                    0.9,
                    0.35,
                    cottageBase,
                );
            }
        }
    }

    private buildPiers(): void {
        const M = this.kit.materials;
        const level = waterLevelFor(this.kit.world);
        for (const s of this.kit.slots(560, 70)) {
            const road = this.kit.world.sample(s);
            const start = -(road.halfWidthM + 16);
            const length = 42;
            const baseY = level + 1.1;
            for (let plank = 0; plank < 12; plank += 1) {
                const lateral = start - plank * (length / 12);
                const wobble = Math.sin(plank * 0.5) * 0.6;
                this.kit.addBox(
                    "pier-deck",
                    M.trunkMaterial,
                    s + wobble,
                    lateral,
                    4.4,
                    0.26,
                    length / 12 + 0.1,
                    baseY,
                );
                for (const post of [-2.1, 2.1]) {
                    this.kit.addCylinder(
                        "pier-post",
                        M.trunkMaterial,
                        s + wobble + post,
                        lateral,
                        0.42,
                        3.6,
                        level - 1.6,
                        7,
                    );
                }
                for (const rail of [-2.05, 2.05]) {
                    this.kit.addBox(
                        "pier-rail",
                        M.trunkMaterial,
                        s + wobble,
                        lateral + rail,
                        0.12,
                        0.14,
                        length / 12 + 0.1,
                        baseY + 1.1,
                    );
                }
            }
            // Pavilion at the end of the pier.
            const endS = s;
            const endLateral = start - length;
            this.kit.addBox("pier-pavilion", M.wallA, endS, endLateral, 6.4, 3, 5, baseY + 0.2);
            this.kit.place(
                M.boxSource("pier-pavilion-roof-a", M.roof),
                endS,
                endLateral,
                baseY + 3.7,
                7.8,
                0.4,
                3,
                0,
                0.55,
            );
            this.kit.place(
                M.boxSource("pier-pavilion-roof-b", M.roof),
                endS,
                endLateral,
                baseY + 3.7,
                7.8,
                0.4,
                3,
                0,
                -0.55,
            );
            this.kit.addBox(
                "pier-pavilion-sign",
                M.signLit,
                endS,
                endLateral,
                4.4,
                0.8,
                0.16,
                baseY + 3,
            );
            this.kit.addBox(
                "pier-pavilion-window",
                M.storefrontGlass,
                endS,
                endLateral,
                0.16,
                5,
                1.7,
                baseY + 1.2,
            );
            // Pier entrance arch.
            for (const side of [-1, 1] as const) {
                this.kit.addCylinder(
                    "pier-gate-post",
                    M.trunkMaterial,
                    s + side * 2.7,
                    start + 1,
                    0.24,
                    4.4,
                    baseY - 0.1,
                    6,
                );
            }
            this.kit.addBox(
                "pier-gate-arch",
                M.trunkMaterial,
                s,
                start + 1,
                6.2,
                0.28,
                0.34,
                baseY + 4.2,
            );
            this.kit.addBox("pier-gate-sign", M.hazard, s, start + 1, 3.6, 0.9, 0.16, baseY + 4.6);
        }
    }

    private buildSurfVillage(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(640, 80)) {
            const road = this.kit.world.sample(s);
            const side = -1;
            const lateral = side * (road.halfWidthM + 13);
            const base = this.ground(s, lateral);
            // Surf shop with awnings, boards out front and a beach shack.
            this.kit.addBox("surf-shop", M.wallB, s, lateral, 11, 3.6, 7, base);
            this.kit.addBox(
                "surf-shop-awning",
                M.awning,
                s,
                lateral + 3.6,
                10.4,
                0.25,
                2.4,
                base + 2.8,
            );
            this.kit.addBox(
                "surf-shop-window",
                M.storefrontGlass,
                s,
                lateral + 3.55,
                8.6,
                1.5,
                0.16,
                base + 1.1,
            );
            this.kit.addBox(
                "surf-shop-sign",
                M.signLit,
                s,
                lateral + 3.56,
                4.8,
                0.9,
                0.16,
                base + 3.1,
            );
            for (let board = 0; board < 4; board += 1) {
                const boardS = s - 4 + board * 2.2;
                this.kit.place(
                    M.boxSource("surf-board", board % 2 === 0 ? M.hazard : M.snow),
                    boardS,
                    lateral + 5.2,
                    base + 1,
                    0.55,
                    2.5,
                    0.14,
                    0,
                    0.16,
                );
            }
            // Neighboring fish shack and open-air tables.
            this.kit.addBox("fish-shack", M.wallA, s + 14, lateral, 6.4, 2.8, 5, base);
            this.kit.addBox("fish-shack-roof", M.roof, s + 14, lateral, 7.4, 0.3, 6, base + 2.8);
            this.kit.addBox(
                "fish-shack-counter",
                M.trunkMaterial,
                s + 14,
                lateral + 3.1,
                4.4,
                0.9,
                0.45,
                base + 1,
            );
            this.kit.addBox(
                "fish-shack-sign",
                M.signLit,
                s + 14,
                lateral + 3.13,
                3,
                0.6,
                0.12,
                base + 2.2,
            );
            for (const table of [-4, 0, 4]) {
                this.kit.addCylinder(
                    "beach-table",
                    M.trunkMaterial,
                    s + 24,
                    lateral + table,
                    1.7,
                    0.12,
                    base + 0.85,
                    10,
                );
                this.kit.addCylinder(
                    "beach-table-leg",
                    M.fence,
                    s + 24,
                    lateral + table,
                    0.16,
                    0.85,
                    base,
                    6,
                );
                for (const chair of [-1.3, 1.3]) {
                    this.kit.addBox(
                        "beach-chair",
                        M.fence,
                        s + 24 + chair,
                        lateral + table,
                        0.6,
                        0.55,
                        0.6,
                        base + 0.25,
                    );
                }
            }
        }
    }
}
