import type { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

/** Alpine Pass: green highland valley with pastures, chalets, pine groves and a cable car. */
export class AlpinePassMap {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        this.foliage.addTrees(34, true);
        this.foliage.addRocks(8);
        this.foliage.addGrassTufts(110);
        this.foliage.addUndergrowth(36);
        this.buildMeadows();
        this.buildWoodland();
        this.buildChalets();
        this.buildCableCar();
        this.buildFencesAndSigns();
    }

    private buildMeadows(): void {
        const M = this.kit.materials;
        const flowers = [M.hazard, M.snow, M.signalRed];
        for (const s of this.kit.slots(18, 6)) {
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const random = this.kit.slotRandom(s, side === 1 ? 0xa11 : 0xb22);
                if (random() < 0.45) continue;
                const lateral = side * (road.halfWidthM + 7 + random() * 24);
                const base = this.ground(s, lateral);
                // Flower meadow patch and scattered blossoms.
                this.kit.place(
                    M.boxSource("alpine-meadow-patch", M.grassTuft),
                    s + (random() - 0.5) * 4,
                    lateral,
                    base + 0.04,
                    5 + random() * 5,
                    0.06,
                    7 + random() * 6,
                    random() * Math.PI,
                );
                const flowerSource = M.coneSource(
                    "alpine-blossom",
                    flowers[Math.floor(random() * 3)]!,
                    5,
                );
                for (let bloom = 0; bloom < 3; bloom += 1) {
                    const bs = s + (random() - 0.5) * 5;
                    const bl = lateral + (random() - 0.5) * 5;
                    const bb = this.ground(bs, bl);
                    const scale = 0.35 + random() * 0.45;
                    this.kit.place(
                        flowerSource,
                        bs,
                        bl,
                        bb + scale * 0.35,
                        scale,
                        scale * 0.6,
                        scale,
                        0,
                    );
                }
            }
        }
        // Snow only on the far ridgeline, keeping the valley floor green.
        for (const s of this.kit.slots(150, 30)) {
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 130 + (side > 0 ? 70 : 0));
                const base = this.ground(s, lateral);
                const height = 44 + (side > 0 ? 26 : 0);
                this.kit.place(
                    M.coneSource("alpine-far-peak", M.rockMaterial, 8),
                    s + side * 50,
                    lateral,
                    base + height * 0.44,
                    height * 1.2,
                    height,
                    height * 1.1,
                    Math.round(s),
                );
                this.kit.place(
                    M.coneSource("alpine-far-snow", M.snow, 9),
                    s + side * 50,
                    lateral,
                    base + height * 0.86,
                    height * 0.7,
                    height * 0.32,
                    height * 0.64,
                    Math.round(s),
                );
            }
        }
    }

    private buildWoodland(): void {
        for (const s of this.kit.slots(11, 4)) {
            const random = this.kit.slotRandom(s, 0x7ee1);
            if (random() < 0.35) continue;
            const road = this.kit.world.sample(s);
            const side = random() < 0.5 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 13 + random() * 52);
            const base = this.ground(s, lateral);
            if (random() < 0.4) {
                this.foliage.buildBroadleaf(s, lateral, base, 4.5 + random() * 5.5);
            } else {
                this.foliage.buildConifer(s, lateral, base, 5 + random() * 8);
            }
        }
    }

    private buildChalets(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(360, 60)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 360) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 20);
            const base = this.ground(s, lateral);
            // Stone plinth, timber upper floor, overhanging roof and flower boxes.
            this.kit.addBox("chalet-plinth", M.wallA, s, lateral, 10, 3.2, 7.6, base);
            this.kit.addBox("chalet-timber", M.trunkMaterial, s, lateral, 9.4, 3, 7, base + 3.2);
            this.kit.place(
                M.boxSource("chalet-roof-a", M.roof),
                s,
                lateral,
                base + 7.1,
                12,
                0.6,
                5.4,
                0,
                0.52,
            );
            this.kit.place(
                M.boxSource("chalet-roof-b", M.roof),
                s,
                lateral,
                base + 7.1,
                12,
                0.6,
                5.4,
                0,
                -0.52,
            );
            this.kit.addBox(
                "chalet-chimney",
                M.wallC,
                s + 2.4,
                lateral - side * 1.6,
                0.9,
                3,
                0.9,
                base + 6.8,
            );
            this.kit.addBox(
                "chalet-balcony",
                M.trunkMaterial,
                s,
                lateral - side * 4.1,
                9.8,
                0.2,
                1.2,
                base + 3.4,
            );
            for (let rail = -3; rail <= 3; rail += 1.5) {
                this.kit.addBox(
                    "chalet-balcony-rail",
                    M.trunkMaterial,
                    s + rail,
                    lateral - side * 4.7,
                    0.16,
                    0.95,
                    0.16,
                    base + 3.6,
                );
            }
            for (const window of [-2.5, 0, 2.5]) {
                this.kit.addBox(
                    "chalet-window",
                    M.signLit,
                    s + window,
                    lateral,
                    1.1,
                    1.2,
                    0.18,
                    base + 4.2,
                );
                this.kit.addBox(
                    "chalet-flowerbox",
                    M.signalRed,
                    s + window,
                    lateral + side * 1.6,
                    1.1,
                    0.22,
                    0.26,
                    base + 3.8,
                );
            }
            this.kit.addBox("chalet-door", M.roof, s + 4.2, lateral, 1.2, 2.2, 0.16, base);
            const shed = -side * (road.halfWidthM + 13);
            const shedBase = this.ground(s + 8, shed);
            this.kit.addBox("alpine-shed", M.trunkMaterial, s + 8, shed, 5.4, 2.8, 4.2, shedBase);
            this.kit.place(
                M.boxSource("alpine-shed-roof", M.roof),
                s + 8,
                shed,
                shedBase + 3.1,
                6.6,
                0.4,
                5.2,
                0,
                0.32,
            );
            for (let bale = 0; bale < 4; bale += 1) {
                this.kit.addCylinder(
                    "alpine-hay-bale",
                    M.hazard,
                    s - 4 + (bale % 2) * 1.6,
                    shed + -side * (4 + Math.floor(bale / 2) * 1.6),
                    1.5,
                    1.35,
                    shedBase,
                    10,
                );
            }
        }
    }

    private buildCableCar(): void {
        const M = this.kit.materials;
        const chunkStart = this.kit.startS;
        const chunkEnd = chunkStart + this.kit.lengthM;
        const startRoad = this.kit.world.sample(chunkStart + this.kit.lengthM * 0.5);
        const lateral = -(startRoad.halfWidthM + 42);
        const span = 300;
        const towerHeight = 22;
        const towerTop = (atS: number): number => this.ground(atS, lateral) + towerHeight;
        const cableY = (atS: number): number => {
            const p0 = Math.floor(atS / span) * span;
            const t = (atS - p0) / span;
            const base = towerTop(p0) * (1 - t) + towerTop(p0 + span) * t;
            return base - 6.5 * Math.sin(Math.PI * t);
        };
        const firstTower = Math.ceil(chunkStart / span) * span;
        for (let s = firstTower; s < chunkEnd; s += span) {
            const base = this.ground(s, lateral);
            this.kit.addCylinder("cable-pylon", M.fence, s, lateral, 0.9, towerHeight, base, 6);
            this.kit.addBox(
                "cable-pylon-arm",
                M.fence,
                s,
                lateral,
                7,
                0.55,
                0.55,
                base + towerHeight - 0.6,
            );
            this.kit.addBox(
                "cable-pylon-brace",
                M.fence,
                s,
                lateral,
                2.6,
                0.24,
                0.24,
                base + towerHeight - 2.4,
            );
            for (const offset of [-2.4, 2.4]) {
                this.kit.addCylinder(
                    "cable-sheave",
                    M.hazard,
                    s,
                    lateral + offset,
                    0.65,
                    0.4,
                    base + towerHeight - 0.1,
                    10,
                );
            }
        }
        // Sagging haul cables approximated by short segments across each chunk.
        for (let s = chunkStart; s < chunkEnd; s += 15) {
            const midS = s + 7.5;
            const y0 = cableY(s);
            const y1 = cableY(s + 15);
            const dy = y1 - y0;
            const length = Math.hypot(15, dy) + 0.15;
            const tilt = Math.atan2(dy, 15);
            for (const offset of [-2.4, 2.4]) {
                this.kit.place(
                    M.boxSource("cable-wire", M.fence),
                    midS,
                    lateral + offset,
                    (y0 + y1) * 0.5,
                    0.09,
                    0.09,
                    length,
                    0,
                    tilt,
                );
            }
        }
        // Cabins hanging from the haul cable.
        const firstCabin = Math.ceil((chunkStart - 160) / 640) * 640 + 160;
        for (let s = firstCabin; s < chunkEnd; s += 640) {
            if (s < chunkStart) continue;
            const y = cableY(s);
            const cabinY = y - 3.2;
            this.kit.addBox("cable-cabin", M.signalRed, s, lateral, 2.4, 2.5, 3, cabinY);
            this.kit.addBox(
                "cable-cabin-glass",
                M.storefrontGlass,
                s,
                lateral,
                2.1,
                1.15,
                3.05,
                cabinY + 0.55,
            );
            this.kit.addBox("cable-cabin-roof", M.roof, s, lateral, 2.6, 0.18, 3.2, cabinY + 2.5);
            this.kit.addBox(
                "cable-cabin-hanger",
                M.fence,
                s,
                lateral,
                0.18,
                2.2,
                0.18,
                cabinY + 2.7,
            );
            this.kit.addBox("cable-cabin-grip", M.fence, s, lateral, 0.75, 0.35, 0.5, y - 0.35);
        }
        // Valley and summit station buildings every 1200 m.
        const firstStation = Math.ceil(chunkStart / 1200) * 1200;
        for (let s = firstStation; s < chunkEnd; s += 1200) {
            const stationBase = this.ground(s, lateral);
            this.kit.addBox("cable-station-body", M.wallB, s, lateral, 9, 4.2, 7, stationBase);
            this.kit.place(
                M.boxSource("cable-station-roof", M.roof),
                s,
                lateral,
                stationBase + 4.7,
                10.8,
                0.45,
                8.6,
                0,
                0.2,
            );
            this.kit.addBox(
                "cable-station-glass",
                M.storefrontGlass,
                s,
                lateral + 3.56,
                6,
                1.6,
                0.16,
                stationBase + 1.2,
            );
            this.kit.addBox(
                "cable-station-sign",
                M.signLit,
                s,
                lateral,
                4.5,
                0.9,
                0.18,
                stationBase + 4.8,
            );
            this.kit.addCylinder(
                "cable-station-wheel",
                M.hazard,
                s,
                lateral,
                3.8,
                0.3,
                stationBase + 4.1,
                14,
            );
        }
    }

    private buildFencesAndSigns(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(30, 8)) {
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 3.1);
                const base = this.ground(s, lateral);
                // Rustic timber guard rail along meadow drop-offs.
                this.kit.addBox(
                    "alpine-rail-post",
                    M.trunkMaterial,
                    s,
                    lateral,
                    0.2,
                    1.1,
                    0.2,
                    base,
                );
                this.kit.addBox(
                    "alpine-rail-top",
                    M.trunkMaterial,
                    s + 15,
                    lateral,
                    0.12,
                    0.18,
                    0.14,
                    base + 0.85,
                );
                this.kit.addBox(
                    "alpine-rail-mid",
                    M.trunkMaterial,
                    s + 15,
                    lateral,
                    0.12,
                    0.14,
                    0.12,
                    base + 0.45,
                );
            }
        }
        for (const s of this.kit.slots(190, 30)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 190) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 2.6);
            const base = this.ground(s, lateral);
            this.kit.addCylinder(
                "alpine-sign-post",
                M.trunkMaterial,
                s,
                lateral,
                0.16,
                2.6,
                base,
                6,
            );
            this.kit.addBox("alpine-sign-board", M.hazard, s, lateral, 0.14, 0.8, 1.4, base + 2);
            this.kit.addBox(
                "alpine-sign-arrow",
                M.roof,
                s,
                lateral - side * 0.08,
                0.06,
                0.16,
                1.1,
                base + 2,
            );
        }
    }
}
