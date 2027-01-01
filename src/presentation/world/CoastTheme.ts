import { ThemeKit, waterLevelFor, type Vec3 } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

export class CoastThemeBuilder {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    buildCoast(): void {
        const level = waterLevelFor(this.kit.world);
        this.kit.addWater([-220, -170, -120, -75, -44], level);
        this.kit.addWaterBand(
            [-66, -55, -44],
            level + 0.07,
            this.kit.materials.shallowWater,
            1 / 12,
            "water-shallow",
        );
        this.kit.addWaterBand(
            [-50, -47, -44],
            level + 0.12,
            this.kit.materials.foam,
            1 / 6,
            "water-foam",
        );

        const sandRows: Vec3[][] = [];
        for (let s = this.kit.startS; s <= this.kit.startS + this.kit.lengthM + 0.001; s += 10) {
            const road = this.kit.world.sample(s);
            const row: Vec3[] = [];
            for (const lateral of [-58, -44, -34, -24, -15, -7]) {
                row.push(
                    this.kit.point(
                        road,
                        lateral,
                        this.kit.world.sampleAt(s, lateral).heightM + 0.04,
                    ),
                );
            }
            sandRows.push(row);
        }
        this.kit.surface("coast-beach", sandRows, this.kit.materials.sand, 1 / 4);

        for (const s of this.kit.slots(22, 6)) {
            if (!this.kit.isTheme(s, "coast")) continue;
            const random = this.kit.slotRandom(s, 0x7cd1);
            if (random() < 0.2) continue;
            const road = this.kit.world.sample(s);
            const lateral = -(road.halfWidthM + 20 + random() * 20);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const scale = 1.1 + random() * 1.6;
            this.kit.place(
                this.kit.materials.rock,
                s,
                lateral,
                base + scale * 0.35,
                scale * 1.9,
                scale * 0.9,
                scale * 1.5,
                random() * Math.PI * 2,
            );
            if (random() < 0.6) {
                this.kit.place(
                    this.kit.materials.rock,
                    s + 2 + random() * 3,
                    lateral - 2 - random() * 3,
                    base + scale * 0.2,
                    scale * 1.1,
                    scale * 0.6,
                    scale,
                    random() * Math.PI * 2,
                );
            }
            if (random() < 0.35) {
                const cliffHeight = 3 + random() * 5;
                this.kit.place(
                    this.kit.materials.cylinderSource(
                        "coast-rock",
                        this.kit.materials.rockMaterial,
                        7,
                    ),
                    s,
                    lateral + 4,
                    base + cliffHeight * 0.42,
                    2.2 + random() * 2,
                    cliffHeight,
                    2 + random() * 1.6,
                    random() * Math.PI * 2,
                );
            }
        }

        for (const s of this.kit.slots(20, 6)) {
            if (!this.kit.isTheme(s, "coast")) continue;
            const random = this.kit.slotRandom(s, 0x77cc);
            if (random() < 0.12) continue;
            this.buildPalm(s, random);
            if (random() < 0.45) {
                const road = this.kit.world.sample(s);
                const lateral = -(road.halfWidthM + 12 + random() * 14);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                for (let frond = 0; frond < 4; frond += 1) {
                    const angle = random() * Math.PI * 2;
                    const height = 4.5 + random() * 3.5;
                    this.kit.place(
                        this.kit.materials.cylinderSource(
                            "coast-cliff",
                            this.kit.materials.rockMaterial,
                            7,
                        ),
                        s + Math.cos(angle) * 1.2,
                        lateral + Math.sin(angle) * 1.2,
                        base + height * 0.42,
                        1.1 + random() * 1.2,
                        height,
                        1.0 + random() * 1.0,
                        random() * Math.PI * 2,
                    );
                }
            }
        }
        this.foliage.addRocks(8);
        this.foliage.addUndergrowth(14);
        this.foliage.addGrassTufts(22);
    }

    buildPalm(s: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const lateral = -(road.halfWidthM + 8 + random() * 16);
        const base = this.kit.world.sampleAt(s, lateral).heightM;
        const height = 5.5 + random() * 4.5;
        const lean = (random() - 0.5) * 0.5;
        this.kit.place(
            this.kit.materials.treeTrunk,
            s,
            lateral,
            base + height * 0.26,
            0.7,
            height * 0.3,
            0.7,
            random() * Math.PI,
            lean * 0.5,
        );
        this.kit.place(
            this.kit.materials.treeTrunk,
            s - lean * 1.5,
            lateral,
            base + height * 0.7,
            0.58,
            height * 0.34,
            0.58,
            random() * Math.PI,
            lean,
        );
        const top = base + height - 0.15;
        const fronds = 4 + Math.floor(random() * 3);
        for (let frond = 0; frond < fronds; frond += 1) {
            const angle = (frond / fronds) * Math.PI * 2 + random() * 0.7;
            this.kit.place(
                this.kit.materials.coneSource("palm-frond", this.kit.materials.palmFrond, 6),
                s + Math.cos(angle) * 1.35,
                lateral + Math.sin(angle) * 1.35,
                top - 0.1 - random() * 0.25,
                1.4 + random() * 0.5,
                4.4 + random() * 1.8,
                1.1 + random() * 0.4,
                angle,
                1.05 + random() * 0.45,
            );
        }
        this.kit.place(
            this.kit.materials.coneSource("palm-frond-small", this.kit.materials.palmFrond, 6),
            s,
            lateral,
            top + 0.75,
            2.2,
            1.4,
            2.2,
            random() * Math.PI * 2,
        );
    }
}
