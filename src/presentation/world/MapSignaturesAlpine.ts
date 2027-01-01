import type { ThemeKit } from "./ThemeKit";

/** Landmark sets unique to the mountain and coastal maps. */
export class AlpineSignatures {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildAlpinePass(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(620, 60)) {
            if (!this.kit.isTheme(s, "mountain", "alpine")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 620) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 18);
            const base = this.ground(s, lateral);
            // Timber hay barn with a stone plinth and open loft.
            this.kit.addBox("alpine-barn-base", M.wallA, s, lateral, 11, 3.2, 8, base);
            this.kit.addBox(
                "alpine-barn-loft",
                M.trunkMaterial,
                s,
                lateral,
                10.4,
                3.4,
                7.4,
                base + 3.2,
            );
            this.kit.place(
                M.boxSource("alpine-barn-roof-a", M.roof),
                s,
                lateral,
                base + 7.1,
                12,
                0.6,
                5.4,
                0,
                0.5,
            );
            this.kit.place(
                M.boxSource("alpine-barn-roof-b", M.roof),
                s,
                lateral,
                base + 7.1,
                12,
                0.6,
                5.4,
                0,
                -0.5,
            );
            this.kit.addBox("alpine-barn-door", M.roof, s - 3.6, lateral, 0.2, 2.6, 3.2, base);
            for (let bale = 0; bale < 4; bale += 1) {
                this.kit.addCylinder(
                    "alpine-hay-bale",
                    M.hazard,
                    s + 2 + (bale % 2) * 1.6,
                    lateral - side * (6.5 + Math.floor(bale / 2) * 1.6),
                    1.5,
                    1.3,
                    base,
                    10,
                );
            }
            // Avalanche snow fence above the road cut.
            const fence = side * (road.halfWidthM + 34);
            const fenceBase = this.ground(s + 30, fence);
            for (let post = 0; post < 6; post += 1) {
                this.kit.addBox(
                    "alpine-snow-fence-post",
                    M.fence,
                    s + 30 + post * 2.4,
                    fence,
                    0.2,
                    2.4,
                    0.2,
                    fenceBase,
                );
                this.kit.addBox(
                    "alpine-snow-fence-slat",
                    M.hazard,
                    s + 30 + post * 2.4,
                    fence,
                    2.3,
                    1.5,
                    0.12,
                    fenceBase + 0.8,
                );
            }
        }
        for (const s of this.kit.slots(260, 40)) {
            if (!this.kit.isTheme(s, "mountain", "alpine")) continue;
            const road = this.kit.world.sample(s);
            // Rock-cut retaining wall on the uphill side.
            const side = Math.round(s / 260) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 2.6);
            const base = this.ground(s, lateral);
            this.kit.addBox("alpine-retaining-wall", M.wallC, s, lateral, 1.2, 3.2, 9, base);
            this.kit.addBox(
                "alpine-retaining-cap",
                M.rockMaterial,
                s,
                lateral,
                1.5,
                0.35,
                9.4,
                base + 3.2,
            );
        }
    }

    buildSerpentinePass(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(420, 50)) {
            if (!this.kit.isTheme(s, "mountain", "alpine", "summit")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                // Viaduct pier dropping to the valley floor under each carriageway edge.
                const lateral = side * (road.halfWidthM + 0.9);
                const base = this.ground(s, lateral);
                const top = road.y - 0.9;
                const height = Math.max(3, top - base);
                this.kit.addCylinder(
                    "serpentine-viaduct-pier",
                    M.foundation,
                    s,
                    lateral,
                    2.4,
                    height,
                    top - height,
                    10,
                );
                this.kit.addBox(
                    "serpentine-viaduct-cap",
                    M.foundation,
                    s,
                    lateral,
                    3.4,
                    0.7,
                    3.4,
                    top - 0.7,
                );
                this.kit.addBox(
                    "serpentine-guardrail",
                    M.rail,
                    s,
                    side * (road.halfWidthM + 0.15),
                    0.22,
                    0.8,
                    8,
                    road.y - 0.15,
                );
                // Chevron board on the outside of the bend.
                this.kit.addBox(
                    "serpentine-chevron-post",
                    M.fence,
                    s + 6,
                    side * (road.halfWidthM + 1.9),
                    0.16,
                    1.8,
                    0.16,
                    this.ground(s + 6, side * (road.halfWidthM + 1.9)),
                );
                this.kit.addBox(
                    "serpentine-chevron",
                    M.hazard,
                    s + 6,
                    side * (road.halfWidthM + 1.9),
                    0.8,
                    0.8,
                    0.14,
                    this.ground(s + 6, side * (road.halfWidthM + 1.9)) + 1.4,
                );
            }
        }
        for (const s of this.kit.slots(700, 60)) {
            if (!this.kit.isTheme(s, "mountain", "alpine", "summit")) continue;
            const road = this.kit.world.sample(s);
            // Stone tunnel portal framing the carriageway.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 2.6);
                const base = this.ground(s, lateral);
                this.kit.addBox("serpentine-portal-leg", M.wallC, s, lateral, 2.6, 6.4, 2, base);
                this.kit.addBox(
                    "serpentine-portal-band",
                    M.hazard,
                    s - 1.1,
                    lateral,
                    2.7,
                    0.8,
                    0.2,
                    base + 4.4,
                );
            }
            const beamBase = road.y + 5.4;
            this.kit.addBox(
                "serpentine-portal-beam",
                M.wallC,
                s,
                0,
                road.halfWidthM * 2 + 8,
                1.6,
                2.2,
                beamBase,
            );
            this.kit.addBox(
                "serpentine-portal-sign",
                M.signLit,
                s - 1.2,
                0,
                4.2,
                1.1,
                0.18,
                beamBase + 0.25,
            );
        }
    }

    buildSummitMap(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(360, 50)) {
            if (!this.kit.isTheme(s, "summit", "mountain", "alpine")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 360) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 13);
            const base = this.ground(s, lateral);
            // Radar dome weather station.
            this.kit.addBox("summit-station-base", M.foundation, s, lateral, 8, 3, 7, base);
            this.kit.addCylinder("summit-station-drum", M.wallC, s, lateral, 5.2, 3, base + 3, 12);
            this.kit.place(
                M.cylinderSource("summit-radar-dome", M.wallC, 12),
                s,
                lateral,
                base + 7.4,
                4.8,
                2.6,
                4.8,
                0,
            );
            this.kit.place(
                M.cylinderSource("summit-radar-cap", M.wallC, 12),
                s,
                lateral,
                base + 9,
                3.2,
                1.2,
                3.2,
                0,
            );
            this.kit.addBox(
                "summit-station-window",
                M.signLit,
                s,
                lateral - side * 4.1,
                0.15,
                1.1,
                2.6,
                base + 1,
            );
            // Lattice radio tower beside the station.
            const tower = lateral + side * 12;
            const towerBase = this.ground(s, tower);
            for (const [dx, dz] of [
                [-1.4, -1.4],
                [1.4, -1.4],
                [-1.4, 1.4],
                [1.4, 1.4],
            ] as const) {
                this.kit.addCylinder(
                    "summit-radio-leg",
                    M.fence,
                    s + dz,
                    tower + dx,
                    0.3,
                    26,
                    towerBase,
                    6,
                );
            }
            for (let level = 0; level < 5; level += 1) {
                this.kit.addBox(
                    "summit-radio-brace",
                    M.fence,
                    s,
                    tower,
                    3.2,
                    0.24,
                    3.2,
                    towerBase + 4 + level * 5,
                );
            }
            this.kit.addBox(
                "summit-radio-beacon",
                M.signalRed,
                s,
                tower,
                0.6,
                0.6,
                0.6,
                towerBase + 26,
            );
            // Emergency shelter with an orange rescue box.
            const shelter = -side * (road.halfWidthM + 11);
            const shelterBase = this.ground(s + 30, shelter);
            this.kit.addBox("summit-shelter", M.wallB, s + 30, shelter, 5, 2.8, 4, shelterBase);
            this.kit.place(
                M.boxSource("summit-shelter-roof", M.roof),
                s + 30,
                shelter,
                shelterBase + 3.2,
                6,
                0.4,
                5,
                0,
                0.12,
            );
            this.kit.addBox(
                "summit-rescue-box",
                M.hazard,
                s + 30,
                shelter + side * 2.7,
                1.2,
                1.2,
                0.5,
                shelterBase + 0.8,
            );
        }
    }
}
