import { ThemeKit, type Vec3 } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

export class CityStreetBuilder {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    buildDelineators(): void {
        for (const s of this.kit.slots(18, 7)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0xd311);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 2.5);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                const postHeight = 0.82 + random() * 0.22;
                this.kit.addBox(
                    "delineator-post",
                    this.kit.materials.markings,
                    s,
                    lateral,
                    0.1,
                    postHeight,
                    0.1,
                    base,
                );
                this.kit.addBox(
                    "delineator-band",
                    this.kit.materials.roof,
                    s,
                    lateral,
                    0.106,
                    0.16,
                    0.106,
                    base + postHeight - 0.3,
                );
                this.kit.addBox(
                    "delineator-reflector",
                    this.kit.materials.hazard,
                    s,
                    lateral,
                    0.08,
                    0.13,
                    0.05,
                    base + postHeight - 0.15,
                );
            }
        }
    }

    buildSidewalkTrees(side: number): void {
        for (const s of this.kit.slots(23, 7)) {
            if (!this.kit.isTheme(s, "city")) continue;
            if (this.kit.distanceToCrossStreet(s) < 11) continue;
            const random = this.kit.slotRandom(s, side === 1 ? 0x61a1 : 0x62a2);
            if (random() < 0.25) continue;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 1.7 + random() * 1.1);
            const base = this.kit.world.sampleAt(s, lateral).heightM + 0.13;
            this.kit.addBox(
                "tree-planter",
                this.kit.materials.curb,
                s,
                lateral,
                1.1,
                0.3,
                1.1,
                base,
            );
            this.foliage.buildBroadleaf(s, lateral, base + 0.3, 4.6 + random() * 2.2);
        }
    }

    buildParkedCars(side: number): void {
        const bodies = [
            this.kit.materials.carBodyA,
            this.kit.materials.carBodyB,
            this.kit.materials.carBodyC,
        ];
        for (const s of this.kit.slots(13, 5)) {
            if (!this.kit.isTheme(s, "city")) continue;
            if (this.kit.distanceToCrossStreet(s) < 10) continue;
            const random = this.kit.slotRandom(s, side === 1 ? 0x71b1 : 0x72b2);
            if (random() < 0.45) continue;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM - 1.15);
            const base = this.kit.world.sampleAt(s, lateral).heightM + 0.03;
            const body = bodies[Math.floor(random() * bodies.length)]!;
            for (const along of [-1.4, 1.4]) {
                this.kit.addBox(
                    "car-wheel",
                    this.kit.materials.roof,
                    s + along,
                    lateral,
                    1.86,
                    0.5,
                    0.62,
                    base,
                );
            }
            this.kit.addBox("car-body", body, s, lateral, 1.8, 0.68, 4.3, base + 0.3);
            this.kit.addBox(
                "car-cabin",
                this.kit.materials.storefrontGlass,
                s - 0.2,
                lateral,
                1.62,
                0.6,
                2.2,
                base + 0.98,
            );
            this.kit.addBox("car-roof", body, s - 0.2, lateral, 1.5, 0.1, 2.0, base + 1.58);
        }
    }

    buildTrafficLights(): void {
        for (const s of this.kit.slots(54, 10)) {
            if (!this.kit.isTheme(s, "city")) continue;
            const random = this.kit.slotRandom(s, 0x5a5a);
            this.buildSignal(s, random() < 0.5 ? -1 : 1);
        }
    }

    buildSignal(s: number, side: number): void {
        const road = this.kit.world.sample(s);
        const postLateral = side * (road.halfWidthM + 1.1);
        const base = this.kit.world.sampleAt(s, postLateral).heightM + 0.13;
        const tip = side * (road.halfWidthM - 1.3);
        this.kit.addCylinder(
            "signal-post",
            this.kit.materials.fence,
            s,
            postLateral,
            0.18,
            6,
            base,
            8,
        );
        this.kit.addBox(
            "signal-arm",
            this.kit.materials.fence,
            s,
            side * (road.halfWidthM - 0.1),
            2.4,
            0.12,
            0.12,
            base + 5.7,
        );
        this.kit.addBox(
            "signal-housing",
            this.kit.materials.roof,
            s,
            tip,
            0.34,
            0.95,
            0.4,
            base + 4.75,
        );
        this.kit.addBox(
            "signal-red",
            this.kit.materials.signalRed,
            s,
            tip - side * 0.19,
            0.06,
            0.28,
            0.24,
            base + 5.3,
        );
        this.kit.addBox(
            "signal-green",
            this.kit.materials.signalGreen,
            s,
            tip - side * 0.19,
            0.06,
            0.28,
            0.24,
            base + 4.85,
        );
    }

    buildSidewalks(): void {
        const offsets = [0.35, 1.6, 3.2, 5.2];
        for (const side of [-1, 1] as const) {
            const rows: Vec3[][] = [];
            for (
                let s = this.kit.startS;
                s <= this.kit.startS + this.kit.lengthM + 0.001;
                s += 12
            ) {
                const road = this.kit.world.sample(s);
                const edge =
                    this.kit.world.sampleAt(s, side * (road.halfWidthM + 0.35)).heightM + 0.13;
                rows.push(
                    offsets.map((offset) =>
                        this.kit.point(road, side * (road.halfWidthM + offset), edge),
                    ),
                );
            }
            this.kit.surface(`sidewalk-${side}`, rows, this.kit.materials.sidewalk, 1 / 3);
        }
    }

    buildCurbs(): void {
        const step = 4;
        const first = Math.ceil((this.kit.startS + 1) / step) * step;
        for (let s = first; s < this.kit.startS + this.kit.lengthM; s += step) {
            if (!this.kit.isTheme(s, "city")) continue;
            for (const side of [-1, 1] as const) {
                const road = this.kit.world.sample(s + step * 0.5);
                const lateral = side * (road.halfWidthM + 0.2);
                const height = this.kit.world.sampleAt(s + step * 0.5, lateral).heightM;
                this.kit.addBox(
                    "curb",
                    this.kit.materials.curb,
                    s + step * 0.5,
                    lateral,
                    0.32,
                    0.24,
                    step + 0.1,
                    height - 0.02,
                );
            }
        }
    }

    buildStreetlights(side: number): void {
        for (const s of this.kit.slots(36, 10)) {
            if (!this.kit.isTheme(s, "city")) continue;
            if (this.kit.distanceToCrossStreet(s) < 10) continue;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 4.4);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            this.kit.addCylinder(
                "streetlight-post",
                this.kit.materials.fence,
                s,
                lateral,
                0.16,
                7.2,
                base,
            );
            this.kit.addBox(
                "streetlight-arm",
                this.kit.materials.fence,
                s,
                side * (road.halfWidthM + 3.5),
                2,
                0.1,
                0.12,
                base + 6.9,
            );
            this.kit.addBox(
                "streetlight-head",
                this.kit.materials.tunnelLamp,
                s,
                side * (road.halfWidthM + 2.55),
                0.5,
                0.16,
                0.32,
                base + 6.82,
            );
        }
    }
}
