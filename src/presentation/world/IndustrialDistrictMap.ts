import type { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";
import { IndustrialThemeBuilder } from "./IndustrialTheme";
import { BuiltThemeLandmarks } from "./ThemeLandmarksBuilt";
import { UrbanSignatures } from "./MapSignaturesUrban";
import { buildIndustrialConveyor, buildIndustrialRailYard } from "./IndustrialDistrictDetails";

/** Industrial District: refinery, rail yard, cooling towers, conveyor and container port. */
export class IndustrialDistrictMap {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        new IndustrialThemeBuilder(this.kit).buildIndustrial();
        new BuiltThemeLandmarks(this.kit).buildIndustrial();
        new UrbanSignatures(this.kit).buildIndustrialDistrict();
        this.foliage.addRocks(5);
        this.buildCoolingTowers();
        this.buildRefineryColumns();
        buildIndustrialRailYard(this.kit);
        buildIndustrialConveyor(this.kit);
        this.buildTrucksAndCabins();
    }

    private buildCoolingTowers(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(680, 90)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 680) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 44);
            const base = this.ground(s, lateral);
            // Hyperboloid cooling tower stacked from tapering concrete rings.
            const rings: Array<[number, number, number]> = [
                [22, 4, 18],
                [20, 4, 22],
                [17, 4, 26],
                [18, 4, 30],
                [21, 4, 34],
                [23, 4, 38],
            ];
            let bottom = base;
            for (const [diameter, height, offset] of rings) {
                this.kit.place(
                    M.cylinderSource("cooling-tower-shell", M.wallB, 18),
                    s + side * 12,
                    lateral + offset,
                    bottom + height * 0.5,
                    diameter,
                    height,
                    diameter,
                    0,
                );
                bottom += height;
            }
            this.kit.addCylinder(
                "cooling-tower-rim",
                M.foundation,
                s + side * 12,
                lateral + 38,
                27,
                1.2,
                bottom,
                18,
            );
            // Steam plume above the tower.
            for (let puff = 0; puff < 3; puff += 1) {
                this.kit.place(
                    M.cylinderSource("cooling-steam", M.foam, 12),
                    s + side * 12 + puff * 2,
                    lateral + 38 + puff * 1.5,
                    bottom + 3 + puff * 4,
                    10 + puff * 4,
                    5,
                    10 + puff * 4,
                    0,
                );
            }
        }
    }

    private buildRefineryColumns(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(360, 60)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 360) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 30);
            const base = this.ground(s, lateral);
            // Distillation column cluster with platforms, ladders and flare line.
            const heights = [24, 31, 18];
            for (let column = 0; column < heights.length; column += 1) {
                const height = heights[column]!;
                const columnS = s + (column - 1) * 7;
                const columnLateral = lateral + side * column * 2;
                this.kit.addCylinder(
                    "refinery-column",
                    M.tank,
                    columnS,
                    columnLateral,
                    3.2 - column * 0.4,
                    height,
                    base,
                    14,
                );
                for (let platform = 0; platform < 4; platform += 1) {
                    const y = base + 5 + platform * (height / 5);
                    this.kit.addBox(
                        "refinery-platform",
                        M.fence,
                        columnS,
                        columnLateral,
                        5,
                        0.22,
                        5,
                        y,
                    );
                    this.kit.addBox(
                        "refinery-rail",
                        M.rail,
                        columnS,
                        columnLateral,
                        5.2,
                        0.78,
                        0.1,
                        y + 0.25,
                    );
                    this.kit.addBox(
                        "refinery-rail-b",
                        M.rail,
                        columnS,
                        columnLateral,
                        0.1,
                        0.78,
                        5.2,
                        y + 0.25,
                    );
                }
                this.kit.addBox(
                    "refinery-top",
                    M.hazard,
                    columnS,
                    columnLateral,
                    2.4,
                    0.5,
                    2.4,
                    base + height,
                );
                this.kit.addCylinder(
                    "refinery-stack-light",
                    M.signalRed,
                    columnS,
                    columnLateral,
                    0.42,
                    0.42,
                    base + height + 0.5,
                    8,
                );
            }
            // Pipe bridge connecting columns to the tank farm.
            this.kit.addBox(
                "refinery-pipe-bridge",
                M.fence,
                s + 5,
                lateral - side * 5,
                1.2,
                27,
                1.2,
                base,
            );
            for (let pipe = 0; pipe < 3; pipe += 1) {
                this.kit.addBox(
                    "refinery-pipe-run",
                    M.pipe,
                    s + 5,
                    lateral - side * 5 + (pipe - 1) * 0.55,
                    0.36,
                    0.36,
                    26,
                    base + 18 + pipe * 2,
                );
            }
            // Storage spheres near the columns.
            for (let sphere = 0; sphere < 2; sphere += 1) {
                const sphereS = s - 12 - sphere * 9;
                const sphereLateral = lateral + side * (8 + sphere * 8);
                this.kit.place(
                    M.cylinderSource("refinery-storage-sphere", M.tank, 16),
                    sphereS,
                    sphereLateral,
                    base + 4.2,
                    7.4,
                    7.4,
                    7.4,
                    0,
                );
                for (const leg of [-2.4, 2.4]) {
                    this.kit.addCylinder(
                        "refinery-sphere-leg",
                        M.fence,
                        sphereS + leg,
                        sphereLateral,
                        0.35,
                        4.4,
                        base,
                        6,
                    );
                    this.kit.addCylinder(
                        "refinery-sphere-leg-b",
                        M.fence,
                        sphereS,
                        sphereLateral + leg,
                        0.35,
                        4.4,
                        base,
                        6,
                    );
                }
            }
        }
    }

    private buildTrucksAndCabins(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(280, 40)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 280) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 7.4);
            const base = this.ground(s, lateral);
            // Parked articulate tanker truck.
            this.kit.addBox("works-truck-chassis", M.roof, s, lateral, 2.5, 0.5, 11, base + 0.55);
            this.kit.addBox(
                "works-truck-cab",
                M.signalRed,
                s + 4.1,
                lateral,
                2.4,
                2.5,
                2.6,
                base + 0.95,
            );
            this.kit.addBox(
                "works-truck-glass",
                M.storefrontGlass,
                s + 5.35,
                lateral,
                2.1,
                1.1,
                0.16,
                base + 2.5,
            );
            this.kit.place(
                M.cylinderSource("works-truck-tank", M.tank, 14),
                s - 1.4,
                lateral,
                base + 2.2,
                2.2,
                7.2,
                2.2,
                0,
                Math.PI / 2,
            );
            for (const wheel of [-4.2, -2.7, 3.7]) {
                for (const track of [-1.25, 1.25]) {
                    this.kit.addCylinder(
                        "works-truck-wheel",
                        M.roof,
                        s + wheel,
                        lateral + track,
                        1.05,
                        0.4,
                        base + 0.15,
                        12,
                    );
                }
            }
            // Site office cabin with lit window and warning sign.
            const cabinS = s + 20;
            const cabinLateral = side * (road.halfWidthM + 12);
            const cabinBase = this.ground(cabinS, cabinLateral);
            this.kit.addBox(
                "works-cabin",
                M.wallA,
                cabinS,
                cabinLateral,
                5.4,
                2.8,
                4.2,
                cabinBase + 0.4,
            );
            this.kit.addBox(
                "works-cabin-base",
                M.foundation,
                cabinS,
                cabinLateral,
                5.8,
                0.45,
                4.6,
                cabinBase,
            );
            this.kit.addBox(
                "works-cabin-roof",
                M.roof,
                cabinS,
                cabinLateral,
                5.8,
                0.25,
                4.6,
                cabinBase + 3.2,
            );
            this.kit.addBox(
                "works-cabin-window",
                M.signLit,
                cabinS,
                cabinLateral - side * 2.72,
                2.6,
                1.1,
                0.16,
                cabinBase + 1.7,
            );
            this.kit.addBox(
                "works-cabin-sign",
                M.hazard,
                cabinS,
                cabinLateral - side * 2.74,
                2.4,
                0.5,
                0.08,
                cabinBase + 3.55,
            );
        }
    }
}
