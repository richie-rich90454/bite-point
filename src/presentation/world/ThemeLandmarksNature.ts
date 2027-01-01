import { ThemeKit, waterLevelFor } from "./ThemeKit";

export class NatureThemeLandmarks {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildCoast(): void {
        const M = this.kit.materials;
        const level = waterLevelFor(this.kit.world);
        for (const s of this.kit.slots(640, 40)) {
            if (!this.kit.isTheme(s, "coast")) continue;
            const road = this.kit.world.sample(s);
            const lateral = -(road.halfWidthM + 24);
            const base = Math.max(level, this.ground(s, lateral) - 1);
            this.kit.addCylinder("lighthouse-tower", M.wallC, s, lateral, 4.4, 24, base, 10);
            this.kit.addCylinder(
                "lighthouse-band-a",
                M.signalRed,
                s,
                lateral,
                4.6,
                4,
                base + 5,
                10,
            );
            this.kit.addCylinder(
                "lighthouse-band-b",
                M.signalRed,
                s,
                lateral,
                4.1,
                4,
                base + 13,
                10,
            );
            this.kit.addCylinder(
                "lighthouse-gallery",
                M.fence,
                s,
                lateral,
                5.6,
                0.8,
                base + 24,
                10,
            );
            this.kit.addCylinder("lighthouse-lamp", M.signLit, s, lateral, 2.8, 2.6, base + 25, 8);
            this.kit.addCylinder(
                "lighthouse-cap",
                M.signalRed,
                s,
                lateral,
                3.4,
                1.4,
                base + 27.4,
                8,
            );
            // Small stone keeper's cottage beside the tower.
            const cottage = lateral - 8;
            const cottageBase = Math.max(level, this.ground(s, cottage));
            this.kit.addBox("coast-cottage", M.wallB, s + 5, cottage, 6, 3.4, 5, cottageBase);
            this.kit.place(
                M.boxSource("coast-cottage-roof", M.roof),
                s + 5,
                cottage,
                cottageBase + 4.1,
                7,
                0.5,
                6,
                0,
                0.28,
            );
            this.kit.place(
                M.boxSource("coast-cottage-roof-b", M.roof),
                s - 5,
                cottage,
                cottageBase + 4.1,
                7,
                0.5,
                6,
                0,
                -0.28,
            );
            // Timber pier reaching toward the water.
            for (let step = 0; step < 5; step += 1) {
                this.kit.addBox(
                    "coast-pier-plank",
                    M.trunkMaterial,
                    s + step * 1.6,
                    -(road.halfWidthM + 28 + step * 9),
                    5.5,
                    0.3,
                    1.5,
                    level + 0.6,
                );
                this.kit.addCylinder(
                    "coast-pier-post",
                    M.trunkMaterial,
                    s + step * 1.6,
                    -(road.halfWidthM + 28 + step * 9),
                    0.6,
                    3,
                    level - 1,
                    6,
                );
            }
        }
    }

    buildAlpine(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(540, 50)) {
            if (!this.kit.isTheme(s, "alpine", "mountain")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 540) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 17);
            const base = this.ground(s, lateral);
            // Alpine chalet: stone plinth, timber upper floor, pitched roof and chimney.
            this.kit.addBox("chalet-base", M.wallA, s, lateral, 9, 3.6, 7, base);
            this.kit.addBox("chalet-upper", M.wallB, s, lateral, 8.4, 3, 6.4, base + 3.6);
            this.kit.place(
                M.boxSource("chalet-roof-a", M.roof),
                s,
                lateral,
                base + 7.2,
                10,
                0.55,
                4.4,
                0,
                0.55,
            );
            this.kit.place(
                M.boxSource("chalet-roof-b", M.roof),
                s,
                lateral,
                base + 7.2,
                10,
                0.55,
                4.4,
                0,
                -0.55,
            );
            this.kit.addBox(
                "chalet-chimney",
                M.fence,
                s + 1.5,
                lateral - side * 1.4,
                0.9,
                3,
                0.9,
                base + 6.6,
            );
            this.kit.addBox(
                "chalet-window",
                M.signLit,
                s - 3.1,
                lateral,
                0.2,
                1.2,
                2.4,
                base + 1.5,
            );
            // Cheerful balcony ledge and stacked firewood.
            this.kit.addBox(
                "chalet-balcony",
                M.trunkMaterial,
                s,
                lateral,
                9,
                0.25,
                1.1,
                base + 3.4,
            );
            for (let log = 0; log < 4; log += 1) {
                this.kit.addCylinder(
                    "chalet-logs",
                    M.trunkMaterial,
                    s + 2,
                    lateral + side * 0.8,
                    0.28,
                    1.6,
                    base + 0.3 + log * 0.24,
                    6,
                );
            }
            // Cable-car pylon on the uphill side.
            const pylon = side * (road.halfWidthM + 40);
            const pylonBase = this.ground(s + 20, pylon);
            this.kit.addCylinder("cable-pylon", M.fence, s + 20, pylon, 1.1, 18, pylonBase, 6);
            this.kit.addBox("cable-arm", M.fence, s + 20, pylon, 8, 0.5, 0.5, pylonBase + 16.5);
            this.kit.addBox(
                "cable-cabin",
                M.signalRed,
                s + 20,
                pylon - side * 3.4,
                2.2,
                2,
                1.8,
                pylonBase + 13.5,
            );
        }
    }

    buildSummit(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(340, 40)) {
            if (!this.kit.isTheme(s, "summit")) continue;
            const road = this.kit.world.sample(s);
            const lateral = road.halfWidthM + 12;
            const base = this.ground(s, lateral);
            this.kit.addCylinder("summit-mast", M.fence, s, lateral, 0.7, 22, base, 6);
            this.kit.addBox("summit-crossarm", M.fence, s, lateral, 6, 0.35, 0.35, base + 17);
            this.kit.addBox("summit-beacon", M.signalRed, s, lateral, 0.8, 0.8, 0.8, base + 22);
            this.kit.addBox("summit-instrument-box", M.wallC, s + 4, lateral, 2.6, 2.2, 2.4, base);
            this.kit.place(
                M.cylinderSource("summit-dish", M.signLit, 8),
                s + 4,
                lateral,
                base + 2.9,
                2.2,
                0.4,
                2.2,
                0,
                0.7,
            );
            // Snow pole line along the road shoulder.
            this.kit.addCylinder(
                "summit-snow-pole",
                M.hazard,
                s - 8,
                road.halfWidthM + 2.2,
                0.12,
                4.4,
                base,
                6,
            );
        }
    }

    buildForest(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(460, 50)) {
            if (!this.kit.isTheme(s, "forest")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 460) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 14);
            const base = this.ground(s, lateral);
            this.kit.addBox("ranger-cabin", M.wallB, s, lateral, 7, 3.2, 5.4, base);
            this.kit.place(
                M.boxSource("ranger-roof-a", M.roof),
                s,
                lateral,
                base + 3.5,
                8,
                0.45,
                3.3,
                0,
                0.48,
            );
            this.kit.place(
                M.boxSource("ranger-roof-b", M.roof),
                s,
                lateral,
                base + 3.5,
                8,
                0.45,
                3.3,
                0,
                -0.48,
            );
            this.kit.addBox("ranger-door", M.roof, s - 1.2, lateral, 1.1, 2.1, 0.16, base);
            this.kit.addBox(
                "ranger-window",
                M.signLit,
                s + 1.9,
                lateral,
                1.3,
                1.1,
                0.16,
                base + 1.4,
            );
            const sign = side * (road.halfWidthM + 3.4);
            const signBase = this.ground(s - 8, sign);
            this.kit.addCylinder(
                "trail-sign-post",
                M.trunkMaterial,
                s - 8,
                sign,
                0.2,
                2.4,
                signBase,
                6,
            );
            this.kit.addBox("trail-sign", M.hazard, s - 8, sign, 1.8, 0.7, 0.14, signBase + 1.9);
            for (let pile = 0; pile < 4; pile += 1) {
                this.kit.addCylinder(
                    "log-pile",
                    M.trunkMaterial,
                    s + 4,
                    lateral + side * 4,
                    0.45,
                    2.2,
                    base + 0.4 + pile * 0.4,
                    7,
                );
            }
        }
    }
}
