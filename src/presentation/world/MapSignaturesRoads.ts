import type { ThemeKit } from "./ThemeKit";

/** Landmark sets unique to the forest, back-road, desert and tour maps. */
export class RoadSignatures {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildEndlessStraight(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(320, 30)) {
            if (!this.kit.isTheme(s, "straight", "proving")) continue;
            const road = this.kit.world.sample(s);
            // Distance board and striped marker every 320 m.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 2.8);
                const base = this.ground(s, lateral);
                this.kit.addCylinder("range-board-post", M.fence, s, lateral, 0.14, 2.4, base, 6);
                this.kit.addBox(
                    "range-board-panel",
                    M.signLit,
                    s,
                    lateral,
                    1.6,
                    0.9,
                    0.1,
                    base + 1.6,
                );
                this.kit.addCylinder(
                    "range-marker-pole",
                    M.hazard,
                    s,
                    side * (road.halfWidthM + 1.5),
                    0.1,
                    3,
                    base,
                    6,
                );
            }
            // Low salt-flat boundary berm off the shoulder.
            if (Math.round(s) % 640 === 0) {
                this.kit.addBox(
                    "range-berm",
                    M.sand,
                    s,
                    -(road.halfWidthM + 16),
                    14,
                    0.9,
                    22,
                    this.ground(s, -(road.halfWidthM + 16)) + 0.1,
                );
            }
        }
        for (const s of this.kit.slots(1500, 80)) {
            if (!this.kit.isTheme(s, "straight", "proving")) continue;
            const road = this.kit.world.sample(s);
            // Timing tower over the start line and spectator bleachers.
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "range-timing-tower",
                    M.foundation,
                    s,
                    side * (road.halfWidthM + 4),
                    4.2,
                    12,
                    4.2,
                    this.ground(s, side * (road.halfWidthM + 4)) + 0.2,
                );
                this.kit.addBox(
                    "range-timing-glass",
                    M.storefrontGlass,
                    s,
                    side * (road.halfWidthM + 4.05),
                    0.16,
                    3,
                    3,
                    this.ground(s, side * (road.halfWidthM + 4)) + 6.4,
                );
            }
            this.kit.addBox(
                "range-timing-span",
                M.roof,
                s,
                0,
                road.halfWidthM * 2 + 9,
                1.6,
                2.6,
                road.y + 11.6,
            );
            this.kit.addBox("range-timing-sign", M.signLit, s, 0, 5.2, 1.6, 0.2, road.y + 12);
            const stand = -(road.halfWidthM + 15);
            const standBase = this.ground(s + 30, stand);
            for (let row = 0; row < 4; row += 1) {
                this.kit.addBox(
                    "range-bleacher-row",
                    M.sidewalk,
                    s + 30,
                    stand - row * 1.4,
                    12,
                    0.5 + row * 0.4,
                    1.1,
                    standBase,
                );
            }
            // Distant mesa silhouettes across the dry lake.
            for (const side of [-1, 1] as const) {
                const mesa = side * (road.halfWidthM + 150);
                const mesaBase = this.ground(s, mesa);
                this.kit.addBox(
                    "range-mesa",
                    M.sand,
                    s + side * 60,
                    mesa,
                    90,
                    14,
                    55,
                    mesaBase + 0.2,
                );
                this.kit.addBox(
                    "range-mesa-cap",
                    M.rockMaterial,
                    s + side * 60,
                    mesa,
                    96,
                    2.5,
                    61,
                    mesaBase + 14.2,
                );
            }
        }
    }

    buildEndlessCurves(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(26, 8)) {
            if (!this.kit.isTheme(s, "sweep", "esses")) continue;
            const road = this.kit.world.sample(s);
            // Dry stone wall and hedgerow lining the country lane.
            const side = Math.round(s / 26) % 2 === 0 ? -1 : 1;
            const wall = side * (road.halfWidthM + 2.4);
            const base = this.ground(s, wall);
            this.kit.addBox("curves-stone-wall", M.rockMaterial, s, wall, 0.55, 1.05, 24, base);
            if (Math.round(s / 26) % 3 === 0) {
                this.kit.addBox(
                    "curves-hedge",
                    M.pine,
                    s + 6,
                    side * (road.halfWidthM + 5.4),
                    1.8,
                    1.7,
                    12,
                    this.ground(s + 6, side * (road.halfWidthM + 5.4)),
                );
            }
            if (Math.round(s / 26) % 4 === 0) {
                const pole = side * (road.halfWidthM + 6.2);
                const poleBase = this.ground(s, pole);
                this.kit.addCylinder(
                    "curves-power-pole",
                    M.trunkMaterial,
                    s,
                    pole,
                    0.22,
                    8.4,
                    poleBase,
                    6,
                );
                this.kit.addBox(
                    "curves-power-arm",
                    M.trunkMaterial,
                    s,
                    pole,
                    2.6,
                    0.16,
                    0.16,
                    poleBase + 8.2,
                );
            }
        }
        for (const s of this.kit.slots(460, 60)) {
            if (!this.kit.isTheme(s, "sweep", "esses")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 460) % 2 === 0 ? 1 : -1;
            // Farmhouse and barn beside the road.
            const farm = side * (road.halfWidthM + 18);
            const base = this.ground(s, farm);
            this.kit.addBox("curves-farmhouse", M.wallB, s, farm, 9, 5.2, 7, base);
            this.kit.place(
                M.boxSource("curves-farm-roof-a", M.roof),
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
                M.boxSource("curves-farm-roof-b", M.roof),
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
                "curves-farm-chimney",
                M.wallC,
                s + 2.2,
                farm + side * 1.4,
                0.8,
                2.8,
                0.8,
                base + 6.8,
            );
            this.kit.addBox(
                "curves-farm-window",
                M.signLit,
                s - 2.6,
                farm,
                0.18,
                1.2,
                2.2,
                base + 1.6,
            );
            const barn = farm + side * 16;
            const barnBase = this.ground(s, barn);
            this.kit.addBox("curves-barn", M.trunkMaterial, s + 8, barn, 10, 4.4, 8, barnBase);
            this.kit.place(
                M.boxSource("curves-barn-roof", M.roof),
                s + 8,
                barn,
                barnBase + 5.1,
                11.5,
                0.5,
                9,
                0,
                0.2,
            );
            this.kit.addBox("curves-barn-door", M.roof, s + 4.5, barn, 0.16, 2.8, 3.4, barnBase);
            // Red tractor parked in the yard.
            this.kit.addBox(
                "curves-tractor-body",
                M.signalRed,
                s + 16,
                farm + side * 6,
                2,
                1.2,
                3.4,
                base + 0.8,
            );
            this.kit.addBox(
                "curves-tractor-cab",
                M.roof,
                s + 16.6,
                farm + side * 6,
                1.5,
                1.2,
                1.4,
                base + 2,
            );
            for (const wheel of [-1.2, 1.2]) {
                this.kit.addCylinder(
                    "curves-tractor-wheel",
                    M.roof,
                    s + 16 + wheel,
                    farm + side * 6,
                    1.3,
                    0.4,
                    base + 0.2,
                    10,
                );
            }
            // Village cluster at long intervals.
            if (Math.round(s / 460) % 2 === 0) {
                for (let house = 0; house < 3; house += 1) {
                    const offset = s + 40 + house * 14;
                    const lateral = -side * (road.halfWidthM + 16 + (house % 2) * 6);
                    const houseBase = this.ground(offset, lateral);
                    this.kit.addBox(
                        "curves-village-house",
                        house % 2 === 0 ? M.wallA : M.wallC,
                        offset,
                        lateral,
                        7,
                        4.4,
                        6,
                        houseBase,
                    );
                    this.kit.place(
                        M.boxSource("curves-village-roof", M.roof),
                        offset,
                        lateral,
                        houseBase + 4.9,
                        8.2,
                        0.45,
                        7,
                        0,
                        0.18,
                    );
                    this.kit.addBox(
                        "curves-village-window",
                        M.signLit,
                        offset,
                        lateral,
                        0.16,
                        1.0,
                        1.6,
                        houseBase + 1.8,
                    );
                }
            }
        }
    }

    buildWorldTour(): void {
        const M = this.kit.materials;
        // Region gateway arches mark each theme transition along the tour.
        let lastTheme = "";
        for (const s of this.kit.slots(80, 20)) {
            const theme = this.kit.world.sample(s).segment.theme;
            if (theme === lastTheme) continue;
            lastTheme = theme;
            const road = this.kit.world.sample(s);
            const baseL = this.ground(s, -(road.halfWidthM + 2.4));
            const baseR = this.ground(s, road.halfWidthM + 2.4);
            this.kit.addBox(
                "tour-gate-post-l",
                M.wallC,
                s,
                -(road.halfWidthM + 2.4),
                1.1,
                7.4,
                1.1,
                baseL,
            );
            this.kit.addBox(
                "tour-gate-post-r",
                M.wallC,
                s,
                road.halfWidthM + 2.4,
                1.1,
                7.4,
                1.1,
                baseR,
            );
            this.kit.addBox(
                "tour-gate-beam",
                M.roof,
                s,
                0,
                road.halfWidthM * 2 + 6.4,
                1.1,
                1.4,
                road.y + 7,
            );
            this.kit.addBox("tour-gate-sign", M.signLit, s - 0.9, 0, 5.4, 1.2, 0.2, road.y + 6.55);
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "tour-gate-lamp",
                    M.signalAmber,
                    s,
                    side * (road.halfWidthM + 2.4),
                    0.5,
                    0.5,
                    0.5,
                    road.y + 7.1,
                );
            }
        }
    }
}
