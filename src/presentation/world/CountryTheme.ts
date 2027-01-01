import type { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

/** Rolling country lanes: hedgerows, stone walls, farms, villages and telegraph poles. */
export class CountryThemeBuilder {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildCountry(): void {
        this.foliage.addTrees(30, false);
        this.foliage.addRocks(5);
        this.foliage.addGrassTufts(80);
        this.foliage.addUndergrowth(24);
        this.buildHedgerows();
        this.buildPolesAndFences();
        this.buildFarms();
        this.buildVillages();
        this.buildRoadSigns();
    }

    private buildHedgerows(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(24, 8)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0xc0a1);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 2.8 + random() * 0.5);
                const base = this.ground(s, lateral);
                if (Math.round(s / 24) % 4 === 0) {
                    this.kit.addBox(
                        "country-stone-wall",
                        M.rockMaterial,
                        s,
                        lateral,
                        0.6,
                        1.1,
                        23,
                        base - 0.1,
                    );
                } else {
                    this.kit.addBox(
                        "country-hedge",
                        M.pine,
                        s,
                        lateral + side * 0.6,
                        1.8,
                        1.6 + random() * 0.4,
                        23,
                        base,
                    );
                    this.kit.addBox(
                        "country-hedge-top",
                        M.canopyDarkMaterial,
                        s,
                        lateral + side * 0.6,
                        1.4,
                        0.5,
                        22,
                        base + 1.6,
                    );
                }
            }
        }
    }

    private buildPolesAndFences(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(92, 20)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 92) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 4.6);
            const base = this.ground(s, lateral);
            this.kit.addCylinder("country-pole", M.trunkMaterial, s, lateral, 0.24, 8.6, base, 6);
            this.kit.addBox(
                "country-pole-arm-a",
                M.trunkMaterial,
                s,
                lateral,
                2.6,
                0.16,
                0.16,
                base + 8.2,
            );
            this.kit.addBox(
                "country-pole-arm-b",
                M.trunkMaterial,
                s,
                lateral,
                1.8,
                0.14,
                0.14,
                base + 7.6,
            );
            for (const offset of [-1, 1]) {
                this.kit.addBox(
                    "country-wire",
                    M.fence,
                    s + 46,
                    lateral + offset * 0.9,
                    0.06,
                    0.06,
                    92,
                    base + 8.25,
                    Math.atan2(this.ground(s + 46, lateral + offset * 0.9) - base, 92),
                );
            }
            // Post-and-rail pasture fence along the field edge.
            const fence = -side * (road.halfWidthM + 5.2);
            const fenceBase = this.ground(s, fence);
            for (let post = 0; post < 4; post += 1) {
                this.kit.addBox(
                    "country-fence-post",
                    M.trunkMaterial,
                    s + post * 2.2,
                    fence,
                    0.16,
                    1.3,
                    0.16,
                    fenceBase,
                );
            }
            this.kit.addBox(
                "country-fence-rail",
                M.trunkMaterial,
                s + 3,
                fence,
                0.1,
                0.14,
                9,
                fenceBase + 0.8,
            );
            this.kit.addBox(
                "country-fence-rail-low",
                M.trunkMaterial,
                s + 3,
                fence,
                0.1,
                0.14,
                9,
                fenceBase + 0.4,
            );
        }
    }

    private buildFarms(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(430, 60)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 430) % 2 === 0 ? -1 : 1;
            const farm = side * (road.halfWidthM + 20);
            const base = this.ground(s, farm);
            this.kit.addBox("country-farmhouse", M.wallB, s, farm, 9, 5.2, 7, base);
            this.kit.place(
                M.boxSource("country-farm-roof-a", M.roof),
                s,
                farm,
                base + 6,
                10.5,
                0.5,
                4.1,
                0,
                0.55,
            );
            this.kit.place(
                M.boxSource("country-farm-roof-b", M.roof),
                s,
                farm,
                base + 6,
                10.5,
                0.5,
                4.1,
                0,
                -0.55,
            );
            this.kit.addBox(
                "country-farm-chimney",
                M.wallC,
                s + 2.2,
                farm + side * 1.4,
                0.8,
                2.8,
                0.8,
                base + 6.8,
            );
            this.kit.addBox(
                "country-farm-window",
                M.signLit,
                s - 2.6,
                farm,
                0.18,
                1.2,
                2.2,
                base + 1.6,
            );
            this.kit.addBox("country-farm-door", M.roof, s + 1.8, farm, 0.18, 2.1, 1.1, base);
            const barn = farm + side * 17;
            const barnBase = this.ground(s + 9, barn);
            this.kit.addBox("country-barn", M.trunkMaterial, s + 9, barn, 11, 4.8, 9, barnBase);
            this.kit.place(
                M.boxSource("country-barn-roof-a", M.roof),
                s + 9,
                barn,
                barnBase + 5.5,
                12.4,
                0.5,
                5.2,
                0,
                0.52,
            );
            this.kit.place(
                M.boxSource("country-barn-roof-b", M.roof),
                s + 9,
                barn,
                barnBase + 5.5,
                12.4,
                0.5,
                5.2,
                0,
                -0.52,
            );
            this.kit.addBox("country-barn-door", M.roof, s + 5, barn, 0.16, 3, 3.6, barnBase);
            const silo = barn + side * 9;
            const siloBase = this.ground(s + 9, silo);
            this.kit.addCylinder("country-silo", M.wallC, s + 9, silo, 4.2, 9, siloBase, 12);
            this.kit.place(
                M.coneSource("country-silo-cap", M.roof, 12),
                s + 9,
                silo,
                siloBase + 10.2,
                4.8,
                2.2,
                4.8,
                0,
            );
            // Tractor and bales in the yard.
            const yard = side * (road.halfWidthM + 10.5);
            const yardBase = this.ground(s + 22, yard);
            this.kit.addBox(
                "country-tractor-body",
                M.signalRed,
                s + 22,
                yard,
                1.9,
                1.15,
                3.2,
                yardBase + 0.75,
            );
            this.kit.addBox(
                "country-tractor-cab",
                M.roof,
                s + 22.6,
                yard,
                1.45,
                1.2,
                1.3,
                yardBase + 1.9,
            );
            for (const wheel of [-1.1, 1.1]) {
                this.kit.addCylinder(
                    "country-tractor-wheel",
                    M.roof,
                    s + 22 + wheel,
                    yard,
                    1.25,
                    0.4,
                    yardBase + 0.2,
                    10,
                );
            }
            for (let bale = 0; bale < 3; bale += 1) {
                this.kit.addCylinder(
                    "country-hay-bale",
                    M.hazard,
                    s + 26 + bale * 1.8,
                    yard,
                    1.5,
                    1.4,
                    yardBase,
                    10,
                );
            }
        }
    }

    private buildVillages(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1280, 80)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 1280) % 2 === 0 ? 1 : -1;
            for (let house = 0; house < 5; house += 1) {
                const offset = s + (house - 2) * 13;
                const lateral = side * (road.halfWidthM + (house % 2 === 0 ? 16 : 25));
                const base = this.ground(offset, lateral);
                const material = house % 2 === 0 ? M.wallA : M.wallC;
                this.kit.addBox(
                    "country-village-house",
                    material,
                    offset,
                    lateral,
                    7.4,
                    4.6,
                    6.2,
                    base,
                );
                this.kit.place(
                    M.boxSource("country-village-roof-a", M.roof),
                    offset,
                    lateral,
                    base + 5.2,
                    8.6,
                    0.45,
                    3.8,
                    0,
                    0.55,
                );
                this.kit.place(
                    M.boxSource("country-village-roof-b", M.roof),
                    offset,
                    lateral,
                    base + 5.2,
                    8.6,
                    0.45,
                    3.8,
                    0,
                    -0.55,
                );
                this.kit.addBox(
                    "country-village-window",
                    M.signLit,
                    offset - 2,
                    lateral,
                    0.16,
                    1,
                    1.6,
                    base + 1.8,
                );
                this.kit.addBox(
                    "country-village-window-b",
                    M.signLit,
                    offset + 2,
                    lateral,
                    0.16,
                    1,
                    1.6,
                    base + 1.8,
                );
                this.kit.addBox(
                    "country-village-door",
                    M.awning,
                    offset,
                    lateral,
                    0.16,
                    2.1,
                    1.1,
                    base,
                );
            }
            // Small village green with a notice board and bench.
            const green = -side * (road.halfWidthM + 6.5);
            const greenBase = this.ground(s + 8, green);
            this.kit.addCylinder(
                "country-green-post-a",
                M.trunkMaterial,
                s + 8,
                green,
                0.18,
                2.6,
                greenBase,
                6,
            );
            this.kit.addCylinder(
                "country-green-post-b",
                M.trunkMaterial,
                s + 10,
                green,
                0.18,
                2.6,
                greenBase,
                6,
            );
            this.kit.addBox(
                "country-green-board",
                M.signLit,
                s + 9,
                green,
                0.14,
                1.4,
                2.2,
                greenBase + 1.1,
            );
            this.kit.addBox(
                "country-green-bench",
                M.trunkMaterial,
                s + 13,
                green,
                2.2,
                0.5,
                0.7,
                greenBase,
            );
        }
    }

    private buildRoadSigns(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(178, 30)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 178) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 2.1);
            const base = this.ground(s, lateral);
            this.kit.addCylinder("country-sign-post", M.fence, s, lateral, 0.12, 2.2, base, 6);
            this.kit.addBox(
                "country-sign-plate",
                M.hazard,
                s,
                lateral,
                0.9,
                0.9,
                0.1,
                base + 1.4,
                Math.PI / 4,
            );
            this.kit.addBox(
                "country-sign-reflector",
                M.signLit,
                s,
                lateral - side * 0.1,
                0.22,
                0.22,
                0.04,
                base + 1.75,
            );
        }
    }
}
