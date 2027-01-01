import { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

export class AlpineThemeBuilder {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    buildAlpine(summit: boolean): void {
        this.foliage.addTrees(30, true);
        this.foliage.addRocks(10);
        this.foliage.addSnowPatches(summit ? 36 : 20);
        this.foliage.addGrassTufts(10);
        this.foliage.addUndergrowth(10);
        this.buildMountainCliffs(summit);
        this.buildChevronSigns();
        this.buildPassMarkers();
        this.buildSnowBanks(summit);
    }

    buildMountainCliffs(summit: boolean): void {
        for (const side of [-1, 1] as const) {
            for (const s of this.kit.slots(24, 8)) {
                if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x3c1d : 0x3d2e);
                if (random() < 0.2) continue;
                const road = this.kit.world.sample(s);
                const distance = 20 + random() * 32;
                const lateral = side * (road.halfWidthM + distance);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                const scale = summit ? 3.2 + random() * 4.2 : 2.4 + random() * 3.2;
                this.rockFormation(s, lateral, base, random, scale, random() < 0.45 || summit);
            }
            for (const s of this.kit.slots(58, 20)) {
                if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x5c1d : 0x5d2e);
                if (random() < 0.25) continue;
                const road = this.kit.world.sample(s);
                const lateral = side * (road.halfWidthM + 36 + random() * 44);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                const height = 14 + random() * 24;
                this.kit.place(
                    this.kit.materials.coneSource(
                        "alpine-spire",
                        this.kit.materials.rockMaterial,
                        8,
                    ),
                    s,
                    lateral,
                    base + height * 0.42,
                    8 + random() * 10,
                    height,
                    8 + random() * 10,
                    random() * Math.PI * 2,
                );
                if (random() < 0.6 || summit) {
                    this.kit.place(
                        this.kit.materials.coneSource("snow-cap", this.kit.materials.snow, 9),
                        s,
                        lateral,
                        base + height * 0.86,
                        (8 + random() * 7) * 0.66,
                        height * 0.34,
                        (8 + random() * 7) * 0.66,
                        random() * Math.PI * 2,
                    );
                }
            }
        }
        // Rock cut on the uphill side gives the pass a mountain-road silhouette.
        for (const s of this.kit.slots(30, 10)) {
            if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
            const random = this.kit.slotRandom(s, 0x7a5b);
            const road = this.kit.world.sample(s);
            const lateral = road.halfWidthM + 3.6 + random() * 6;
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const height = 5 + random() * 12;
            this.kit.place(
                this.kit.materials.cylinderSource(
                    "cliff-column",
                    this.kit.materials.rockMaterial,
                    7,
                ),
                s,
                lateral,
                base + height * 0.42,
                3 + random() * 3.5,
                height,
                3 + random() * 3.5,
                random() * Math.PI * 2,
            );
            if (random() < 0.55) {
                this.kit.place(
                    this.kit.materials.boxSource("cliff-slab", this.kit.materials.rockMaterial),
                    s + 1.5 + random() * 2,
                    lateral + 1 + random() * 2,
                    base + height * 0.72,
                    3 + random() * 4,
                    height * 0.42,
                    4 + random() * 4,
                    random() * 0.6,
                );
            }
        }
        // Three layered distant ridges fade into the fog like real ranges.
        const ridges: Array<[number, number, number, number]> = [
            [150, 70, 42, 0x4a11],
            [250, 120, 58, 0x5b22],
            [370, 190, 78, 0x6c33],
        ];
        for (const [distance, spread, heightBase, salt] of ridges) {
            for (const side of [-1, 1] as const) {
                for (const s of this.kit.slots(82, 12)) {
                    if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
                    const random = this.kit.slotRandom(s, salt + (side === 1 ? 1 : 2));
                    if (random() < 0.35) continue;
                    const road = this.kit.world.sample(s);
                    const lateral = side * (road.halfWidthM + distance + random() * spread);
                    const base = this.kit.world.sampleAt(s, lateral).heightM;
                    const height = heightBase * (0.7 + random() * 0.9);
                    const width = height * (1.05 + random() * 0.5);
                    this.kit.place(
                        this.kit.materials.coneSource(
                            "ridge-peak",
                            this.kit.materials.rockMaterial,
                            8,
                        ),
                        s,
                        lateral,
                        base + height * 0.44,
                        width,
                        height,
                        width * (0.7 + random() * 0.5),
                        random() * Math.PI * 2,
                    );
                    this.kit.place(
                        this.kit.materials.coneSource("snow-cap", this.kit.materials.snow, 9),
                        s,
                        lateral,
                        base + height * 0.86,
                        width * 0.62,
                        height * 0.3,
                        width * 0.62 * 0.8,
                        random() * Math.PI * 2,
                    );
                }
            }
        }
    }

    rockFormation(
        s: number,
        lateral: number,
        base: number,
        random: () => number,
        scale: number,
        snowy: boolean,
    ): void {
        const columns = 1 + Math.floor(random() * 3);
        let tallest = 0;
        for (let column = 0; column < columns; column += 1) {
            const offsetS = (random() - 0.5) * scale * 1.8;
            const offsetLateral = (random() - 0.5) * scale * 1.2;
            const height = scale * (1.5 + random() * 2.2);
            const width = scale * (0.65 + random() * 0.7);
            tallest = Math.max(tallest, height);
            this.kit.place(
                this.kit.materials.cylinderSource(
                    "cliff-column",
                    this.kit.materials.rockMaterial,
                    7,
                ),
                s + offsetS,
                lateral + offsetLateral,
                base + height * 0.42,
                width,
                height,
                width * (0.8 + random() * 0.5),
                random() * Math.PI * 2,
            );
            if (random() < 0.5) {
                this.kit.place(
                    this.kit.materials.boxSource("cliff-slab", this.kit.materials.rockMaterial),
                    s + offsetS + (random() - 0.5) * scale,
                    lateral + offsetLateral,
                    base + height * (0.55 + random() * 0.25),
                    scale * (0.9 + random() * 0.7),
                    scale * (0.35 + random() * 0.4),
                    scale * (1.0 + random() * 0.8),
                    random() * Math.PI * 2,
                );
            }
        }
        this.kit.place(
            this.kit.materials.rock,
            s,
            lateral,
            base + scale * 0.35,
            scale * 1.8,
            scale * (0.9 + random() * 0.5),
            scale * (1.4 + random() * 0.5),
            random() * Math.PI * 2,
        );
        if (snowy && tallest > 3) {
            this.kit.place(
                this.kit.materials.coneSource("snow-cap", this.kit.materials.snow, 9),
                s,
                lateral,
                base + tallest * 0.86,
                scale * 1.05,
                tallest * 0.32,
                scale * 1.05,
                random() * Math.PI * 2,
            );
        }
    }

    buildSnowBanks(summit: boolean): void {
        for (const side of [-1, 1] as const) {
            for (const s of this.kit.slots(15, 4)) {
                if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x51a1 : 0x52b2);
                if (random() < (summit ? 0.15 : 0.4)) continue;
                const road = this.kit.world.sample(s);
                const lateral = side * (road.halfWidthM + 3.4 + random() * 1.1);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                const size = 0.8 + random() * 1.2;
                this.kit.place(
                    this.kit.materials.cylinderSource("snow-bank", this.kit.materials.snow, 8),
                    s,
                    lateral,
                    base + size * 0.06,
                    size * 1.2,
                    size * (0.35 + random() * 0.3),
                    size * 2.4,
                    random() * Math.PI,
                );
            }
        }
    }

    buildChevronSigns(): void {
        for (const s of this.kit.slots(42, 14)) {
            if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
            const random = this.kit.slotRandom(s, 0x6c31);
            if (random() < 0.5) continue;
            const road = this.kit.world.sample(s);
            const side = random() < 0.5 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 2.6);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            this.kit.addCylinder(
                "chevron-post",
                this.kit.materials.fence,
                s,
                lateral,
                0.1,
                1.8,
                base,
                6,
            );
            this.kit.addBox(
                "chevron-board",
                this.kit.materials.hazard,
                s,
                lateral,
                1.4,
                0.75,
                0.12,
                base + 1.25,
            );
            this.kit.addBox(
                "chevron-stripe",
                this.kit.materials.roof,
                s,
                lateral + side * 0.08,
                1.2,
                0.16,
                0.03,
                base + 1.6,
            );
        }
    }

    buildPassMarkers(): void {
        for (const s of this.kit.slots(18, 6)) {
            if (!this.kit.isTheme(s, "alpine", "mountain", "summit")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.6);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                this.kit.addBox(
                    "pass-marker",
                    this.kit.materials.hazard,
                    s,
                    lateral,
                    0.12,
                    1.1,
                    0.12,
                    base,
                );
                this.kit.addBox(
                    "pass-marker-reflector",
                    this.kit.materials.tunnelLamp,
                    s,
                    lateral,
                    0.08,
                    0.16,
                    0.05,
                    base + 0.86,
                );
            }
        }
    }

    buildForest(): void {
        this.foliage.addTrees(42, false);
        this.foliage.addRocks(9);
        this.foliage.addGrassTufts(46);
        this.foliage.addUndergrowth(26);
        this.foliage.addFallenLogs(5);
    }

    buildDefault(): void {
        this.foliage.addTrees(16, false);
        this.foliage.addRocks(6);
        this.foliage.addGrassTufts(30);
        this.foliage.addUndergrowth(16);
    }
}
