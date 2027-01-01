import type { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

/** Summit: high-altitude snowfields, exposed rock, weather station and rescue shelter. */
export class SummitMap {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        this.foliage.addRocks(22);
        this.buildSnowfields();
        this.buildRockOutcrops();
        this.buildWeatherStation();
        this.buildShelterAndMarkers();
        this.buildFrozenPond();
    }

    private buildSnowfields(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(14, 4)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x5a0f);
            for (const side of [-1, 1] as const) {
                const rolls = 2 + Math.floor(random() * 2);
                for (let roll = 0; roll < rolls; roll += 1) {
                    const lateral = side * (road.halfWidthM + 3.2 + random() * 22);
                    const base = this.ground(s, lateral);
                    const size = 1.2 + random() * 2.6;
                    this.kit.place(
                        M.cylinderSource("summit-snow-drift", M.snow, 10),
                        s + (random() - 0.5) * 8,
                        lateral,
                        base + size * 0.06,
                        size * 1.4,
                        size * (0.28 + random() * 0.24),
                        size * 2.6,
                        random() * Math.PI,
                    );
                }
            }
        }
    }

    private buildRockOutcrops(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(30, 6)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x7a0c);
            const side = random() < 0.5 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 12 + random() * 34);
            const base = this.ground(s, lateral);
            const height = 4 + random() * 11;
            this.kit.place(
                M.cylinderSource("summit-outcrop", M.rockMaterial, 7),
                s,
                lateral,
                base + height * 0.36,
                3 + random() * 3.4,
                height,
                3 + random() * 3.4,
                random() * Math.PI * 2,
            );
            this.kit.place(
                M.boxSource("summit-outcrop-slab", M.rockMaterial),
                s + (random() - 0.5) * 3,
                lateral,
                base + height * 0.74,
                4 + random() * 3,
                height * 0.5,
                5 + random() * 2,
                random() * 0.5,
            );
            this.kit.place(
                M.coneSource("summit-outcrop-snow", M.snow, 9),
                s,
                lateral,
                base + height * 1.02,
                4 + random() * 2.4,
                height * 0.26,
                4 + random() * 2.4,
                random() * Math.PI * 2,
            );
        }
        // Distant frozen peaks all around.
        for (const s of this.kit.slots(160, 40)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x3e77);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 150 + random() * 130);
                const base = this.ground(s, lateral);
                const height = 58 + random() * 70;
                this.kit.place(
                    M.coneSource("summit-peak", M.rockMaterial, 8),
                    s,
                    lateral,
                    base + height * 0.44,
                    height * 1.1,
                    height,
                    height,
                    random() * Math.PI * 2,
                );
                this.kit.place(
                    M.coneSource("summit-peak-snow", M.snow, 9),
                    s,
                    lateral,
                    base + height * 0.86,
                    height * 0.74,
                    height * 0.34,
                    height * 0.66,
                    random() * Math.PI * 2,
                );
            }
        }
    }

    private buildWeatherStation(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(430, 70)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 430) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 19);
            const base = this.ground(s, lateral);
            // Observatory building with a domed radar housing on a concrete plinth.
            this.kit.addBox(
                "summit-observatory-plinth",
                M.foundation,
                s,
                lateral,
                14,
                1.4,
                11,
                base - 0.2,
            );
            this.kit.addBox("summit-observatory", M.wallB, s, lateral, 11, 4.4, 8, base + 1.2);
            this.kit.addBox(
                "summit-observatory-band",
                M.hazard,
                s,
                lateral,
                11.4,
                0.5,
                8.4,
                base + 4.8,
            );
            this.kit.place(
                M.cylinderSource("summit-dome", M.wallC, 16),
                s,
                lateral,
                base + 7.5,
                6.2,
                3.4,
                6.2,
                0,
            );
            this.kit.place(
                M.coneSource("summit-dome-cap", M.wallC, 16),
                s,
                lateral,
                base + 9.9,
                6.4,
                1.7,
                6.4,
                0,
            );
            this.kit.addBox(
                "summit-observatory-lit",
                M.signLit,
                s - 3,
                lateral - side * 4.05,
                2.6,
                1.3,
                0.16,
                base + 2.6,
            );
            this.kit.addBox(
                "summit-observatory-door",
                M.roof,
                s + 3.4,
                lateral - side * 4.05,
                1.4,
                2.3,
                0.16,
                base + 1.2,
            );
            // Lattice communications mast.
            const mast = lateral + side * 14;
            const mastBase = this.ground(s, mast);
            for (const offset of [-1.2, 1.2]) {
                this.kit.addCylinder(
                    "summit-mast-leg",
                    M.fence,
                    s + offset,
                    mast,
                    0.26,
                    30,
                    mastBase,
                    6,
                );
                this.kit.addCylinder(
                    "summit-mast-leg-b",
                    M.fence,
                    s,
                    mast + offset,
                    0.26,
                    30,
                    mastBase,
                    6,
                );
            }
            for (let level = 0; level < 6; level += 1) {
                this.kit.addBox(
                    "summit-mast-brace",
                    M.fence,
                    s,
                    mast,
                    3.2,
                    0.22,
                    3.2,
                    mastBase + 4 + level * 5,
                );
            }
            this.kit.addCylinder("summit-mast-mast", M.fence, s, mast, 0.18, 10, mastBase + 24, 6);
            this.kit.addBox(
                "summit-mast-beacon",
                M.signalRed,
                s,
                mast,
                0.65,
                0.65,
                0.65,
                mastBase + 30.2,
            );
            this.kit.addCylinder(
                "summit-mast-dish",
                M.snow,
                s + 2.4,
                mast,
                2.6,
                0.28,
                mastBase + 27,
                16,
            );
            // Instrument mast with anemometer cups and wind vane.
            this.kit.addCylinder(
                "summit-instrument-mast",
                M.fence,
                s - 10,
                lateral,
                0.28,
                8.4,
                base,
                6,
            );
            this.kit.addBox(
                "summit-instrument-arm",
                M.fence,
                s - 10,
                lateral,
                3.6,
                0.18,
                0.18,
                base + 7.4,
            );
            for (const cup of [-1.5, 1.5]) {
                this.kit.addCylinder(
                    "summit-anemometer-cup",
                    M.snow,
                    s - 10,
                    lateral + cup,
                    0.55,
                    0.4,
                    base + 7.4,
                    8,
                );
            }
        }
    }

    private buildShelterAndMarkers(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(520, 70)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 520) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 13);
            const base = this.ground(s, lateral);
            // Stone rescue hut with a glowing orange beacon.
            this.kit.addBox("summit-hut", M.wallA, s, lateral, 6.4, 3.4, 5, base);
            this.kit.place(
                M.boxSource("summit-hut-roof-a", M.roof),
                s,
                lateral,
                base + 3.9,
                7.8,
                0.5,
                3.4,
                0,
                0.46,
            );
            this.kit.place(
                M.boxSource("summit-hut-roof-b", M.roof),
                s,
                lateral,
                base + 3.9,
                7.8,
                0.5,
                3.4,
                0,
                -0.46,
            );
            this.kit.addBox("summit-hut-door", M.awning, s, lateral, 1.25, 2.2, 0.16, base);
            this.kit.addBox(
                "summit-hut-window",
                M.signLit,
                s - 2.2,
                lateral,
                1.1,
                1.1,
                0.16,
                base + 1.4,
            );
            this.kit.addBox(
                "summit-hut-rescue-box",
                M.hazard,
                s + 4.8,
                lateral,
                1.4,
                1.3,
                0.6,
                base + 0.5,
            );
            this.kit.addCylinder(
                "summit-hut-beacon",
                M.signalAmber,
                s - 3.6,
                lateral,
                0.55,
                0.55,
                base + 3.2,
                8,
            );
            // Snow poles with colored bands marking the ditch line.
            for (let pole = 0; pole < 4; pole += 1) {
                const poleS = s - 24 + pole * 12;
                for (const poleSide of [-1, 1] as const) {
                    const poleLateral = poleSide * (this.kit.world.sample(poleS).halfWidthM + 2.2);
                    const poleBase = this.ground(poleS, poleLateral);
                    this.kit.addCylinder(
                        "summit-snow-pole",
                        M.hazard,
                        poleS,
                        poleLateral,
                        0.09,
                        3.8,
                        poleBase,
                        6,
                    );
                    this.kit.addCylinder(
                        "summit-snow-pole-tip",
                        M.signalRed,
                        poleS,
                        poleLateral,
                        0.14,
                        0.4,
                        poleBase + 3.8,
                        6,
                    );
                }
            }
        }
    }

    private buildFrozenPond(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(880, 110)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 880) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 46);
            const base = this.ground(s, lateral);
            this.kit.place(
                M.cylinderSource("summit-frozen-pond", M.shallowWater, 18),
                s,
                lateral,
                base + 0.05,
                28,
                0.12,
                42,
                0,
            );
            this.kit.place(
                M.boxSource("summit-ice-crack", M.snow),
                s + 4,
                lateral,
                base + 0.13,
                16,
                0.05,
                2,
                0.4,
            );
            this.kit.place(
                M.boxSource("summit-ice-crack-b", M.snow),
                s - 5,
                lateral + 4,
                base + 0.13,
                2,
                0.05,
                18,
                -0.3,
            );
        }
    }
}
