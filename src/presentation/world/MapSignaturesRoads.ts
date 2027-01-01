import type { ThemeKit } from "./ThemeKit";

/** Landmark sets unique to the desert straight, country curves and tour maps. */
export class RoadSignatures {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildEndlessStraight(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(320, 30)) {
            if (!this.kit.isTheme(s, "desert")) continue;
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
        }
        for (const s of this.kit.slots(1500, 80)) {
            if (!this.kit.isTheme(s, "desert")) continue;
            const road = this.kit.world.sample(s);
            // Timing tower over the start line and spectator bleachers.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 4);
                const base = this.ground(s, lateral);
                this.kit.addBox(
                    "range-timing-tower",
                    M.foundation,
                    s,
                    lateral,
                    4.2,
                    12,
                    4.2,
                    base + 0.2,
                );
                this.kit.addBox(
                    "range-timing-glass",
                    M.storefrontGlass,
                    s,
                    lateral,
                    0.16,
                    3,
                    3,
                    base + 6.4,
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
        }
    }

    buildEndlessCurves(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1280, 80)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 1280) % 2 === 0 ? 1 : -1;
            // Village church with a square tower and spire.
            const church = side * (road.halfWidthM + 34);
            const base = this.ground(s, church);
            this.kit.addBox("curves-church-nave", M.wallA, s, church, 9, 6.4, 15, base);
            this.kit.place(
                M.boxSource("curves-church-roof", M.roof),
                s,
                church,
                base + 7.2,
                10.4,
                0.5,
                16,
                0,
                0.15,
            );
            this.kit.addBox("curves-church-tower", M.wallC, s + 9, church, 4.4, 12.5, 4.4, base);
            this.kit.addBox(
                "curves-church-belfry",
                M.signLit,
                s + 9,
                church,
                3,
                2.4,
                0.18,
                base + 8.4,
            );
            this.kit.place(
                M.coneSource("curves-church-spire", M.roof, 8),
                s + 9,
                church,
                base + 15.4,
                4.2,
                6.2,
                4.2,
                0,
            );
            // Churchyard headstones and low wall.
            for (let stone = 0; stone < 6; stone += 1) {
                this.kit.addBox(
                    "curves-church-stone",
                    M.foundation,
                    s - 6 + stone * 1.7,
                    church + side * 7,
                    0.7,
                    0.8,
                    0.16,
                    base,
                );
            }
            this.kit.addBox(
                "curves-church-wall",
                M.rockMaterial,
                s,
                church,
                14,
                0.8,
                0.4,
                base,
                Math.PI / 2,
            );
        }
        for (const s of this.kit.slots(640, 60)) {
            if (!this.kit.isTheme(s, "country")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 640) % 2 === 0 ? -1 : 1;
            // Post windmill with lattice tower and turning sails.
            const mill = side * (road.halfWidthM + 24);
            const base = this.ground(s, mill);
            for (const [dx, dz] of [
                [-1.4, -1.4],
                [1.4, -1.4],
                [-1.4, 1.4],
                [1.4, 1.4],
            ] as const) {
                this.kit.addCylinder(
                    "curves-windmill-leg",
                    M.trunkMaterial,
                    s + dz,
                    mill + dx,
                    0.2,
                    11,
                    base,
                    6,
                );
            }
            for (let level = 0; level < 3; level += 1) {
                this.kit.addBox(
                    "curves-windmill-brace",
                    M.trunkMaterial,
                    s,
                    mill,
                    3.4,
                    0.16,
                    3.4,
                    base + 3.6 + level * 3,
                );
            }
            this.kit.addBox(
                "curves-windmill-platform",
                M.trunkMaterial,
                s,
                mill,
                4,
                0.25,
                4,
                base + 11,
            );
            this.kit.addCylinder(
                "curves-windmill-hub",
                M.fence,
                s,
                mill - side * 1.9,
                0.5,
                0.4,
                base + 12,
                8,
            );
            for (let blade = 0; blade < 4; blade += 1) {
                const angle = (blade / 4) * Math.PI * 2 + 0.3;
                this.kit.place(
                    M.boxSource("curves-windmill-sail", M.snow),
                    s + Math.sin(angle) * 2.4,
                    mill - side * 2.1,
                    base + 12 + Math.cos(angle) * 2.4,
                    0.7,
                    4.8,
                    0.1,
                    0,
                    angle,
                );
            }
            // Orchard rows of broadleaf trees beside the farm lane.
            const orchard = -side * (road.halfWidthM + 18);
            for (let row = 0; row < 3; row += 1) {
                for (let tree = 0; tree < 4; tree += 1) {
                    const treeS = s - 16 + row * 6 + tree * 11;
                    const treeLateral = orchard - side * row * 6;
                    const treeBase = this.ground(treeS, treeLateral);
                    this.kit.addCylinder(
                        "curves-orchard-trunk",
                        M.trunkMaterial,
                        treeS,
                        treeLateral,
                        0.45,
                        2.2,
                        treeBase,
                        6,
                    );
                    this.kit.place(
                        M.coneSource("curves-orchard-canopy", M.canopyMaterial, 7),
                        treeS,
                        treeLateral,
                        treeBase + 3.4,
                        3.4,
                        3,
                        3.4,
                        0,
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
