import { ThemeKit, type Vec3 } from "./ThemeKit";
import { IndustrialYardBuilder } from "./IndustrialYard";
import { FoliageBuilder } from "./Foliage";

export class IndustrialThemeBuilder {
    private readonly yard: IndustrialYardBuilder;
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.yard = new IndustrialYardBuilder(kit);
        this.foliage = new FoliageBuilder(kit);
    }

    buildIndustrial(): void {
        for (const side of [-1, 1] as const) {
            this.yard.buildFence(side);
            this.yard.buildPipeRack(side);
            this.yard.buildWarningPosts(side);
            const factories: number[] = [];
            for (const s of this.kit.slots(58, 26)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x7711 : 0x9922);
                this.buildWarehouse(s, side, random);
                factories.push(s);
            }
            for (const s of this.kit.slots(120, 40)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x8a1b : 0x8b2c);
                this.buildFactoryHall(s, side, random);
                factories.push(s);
            }
            for (const s of this.kit.slots(11, 5)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x33aa : 0x55bb);
                this.buildContainers(s, side, random);
            }
            for (const s of this.kit.slots(120, 40)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x1234 : 0x5678);
                const road = this.kit.world.sample(s);
                const lateral = side * (road.halfWidthM + 46 + random() * 8);
                const base = this.kit.world.sampleAt(s, lateral).heightM;
                this.kit.addCylinder(
                    "chimney",
                    this.kit.materials.wallB,
                    s,
                    lateral,
                    2.4,
                    18 + random() * 14,
                    base,
                    12,
                );
            }
            for (const s of this.kit.slots(96, 34)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x2f3a : 0x2f3b);
                this.yard.buildStorageTank(s, side, random);
            }
            for (const s of this.kit.slots(70, 22)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x4c1d : 0x4c2e);
                this.yard.buildFloodlight(s, side, random);
            }
            for (const s of this.kit.slots(96, 28)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                if (factories.some((factory) => Math.abs(factory - s) < 40)) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x6e31 : 0x6e32);
                this.yard.buildGantryCrane(s, side, random);
            }
            for (const s of this.kit.slots(150, 55)) {
                if (!this.kit.isTheme(s, "industrial")) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x31a1 : 0x31b2);
                if (random() < 0.2) continue;
                this.yard.buildSiloCluster(s, side, random);
            }
        }
        this.foliage.addRocks(4);
        this.foliage.addGrassTufts(10);
    }

    buildWarehouse(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const frontage = 26 + random() * 22;
        const depth = 14 + random() * 12;
        const height = 7 + random() * 4;
        const inner = road.halfWidthM + 10;
        const lateral = side * (inner + depth * 0.5);
        const { base, bottom } = this.kit.footprint(s, frontage, side, inner, depth);
        this.kit.addBox(
            "warehouse-base",
            this.kit.materials.foundation,
            s,
            lateral,
            depth + 0.2,
            base - bottom + 1.2,
            frontage + 0.2,
            bottom - 1.2,
        );
        this.kit.addBox(
            "warehouse",
            this.kit.materials.warehouse,
            s,
            lateral,
            depth,
            height,
            frontage,
            base,
        );
        if (random() < 0.5) {
            this.buildSawtoothRoof(s, side, inner, depth, frontage, base + height);
        } else {
            this.kit.addBox(
                "warehouse-roof",
                this.kit.materials.roof,
                s,
                lateral,
                depth + 0.8,
                0.4,
                frontage + 0.8,
                base + height,
            );
        }
        this.kit.addBox(
            "warehouse-door",
            this.kit.materials.roof,
            s,
            side * (inner - 0.06),
            0.18,
            4.8,
            8,
            base,
        );
        this.kit.addBox(
            "warehouse-window",
            this.kit.materials.window,
            s,
            side * (inner - 0.08),
            0.12,
            1.2,
            frontage * 0.6,
            base + 5.2,
        );
        this.kit.addBox(
            "warehouse-dock-canopy",
            this.kit.materials.warehouse,
            s,
            side * (inner - 1.1),
            2.4,
            0.18,
            frontage * 0.36,
            base + 5.9,
        );
        for (const offset of [frontage * 0.2, frontage * 0.36]) {
            this.kit.addBox(
                "warehouse-door",
                this.kit.materials.roof,
                s + offset,
                side * (inner - 0.06),
                0.18,
                4.6,
                6.4,
                base,
            );
        }
        for (const offset of [-frontage * 0.36, frontage * 0.36]) {
            this.kit.addBox(
                "warehouse-lamp",
                this.kit.materials.tunnelLamp,
                s + offset,
                side * (inner - 0.2),
                0.5,
                0.2,
                0.32,
                base + 5.0,
            );
        }
        if (random() < 0.6) {
            this.kit.addBox(
                "warehouse-sign",
                this.kit.materials.signLit,
                s,
                side * (inner - 0.14),
                0.14,
                0.9,
                frontage * 0.34,
                base + height - 1.2,
            );
        }
        for (const offset of [-frontage * 0.25, frontage * 0.25]) {
            this.kit.addBox(
                "warehouse-vent",
                this.kit.materials.fence,
                s + offset,
                lateral + (random() - 0.5) * depth * 0.4,
                1.6,
                0.7,
                1.6,
                base + height + 0.35,
            );
        }
    }

    buildFactoryHall(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const frontage = 42 + random() * 24;
        const depth = 20 + random() * 10;
        const height = 8 + random() * 4;
        const inner = road.halfWidthM + 12;
        const lateral = side * (inner + depth * 0.5);
        const { base, bottom } = this.kit.footprint(s, frontage, side, inner, depth);
        this.kit.addBox(
            "factory-base",
            this.kit.materials.foundation,
            s,
            lateral,
            depth + 0.2,
            base - bottom + 1.4,
            frontage + 0.2,
            bottom - 1.4,
        );
        this.kit.addBox(
            "factory-hall",
            this.kit.materials.warehouse,
            s,
            lateral,
            depth,
            height,
            frontage,
            base,
        );
        this.kit.addBox(
            "factory-roof",
            this.kit.materials.roof,
            s,
            lateral,
            depth + 0.9,
            0.4,
            frontage + 0.9,
            base + height,
        );
        this.kit.addBox(
            "factory-window",
            this.kit.materials.window,
            s,
            side * (inner - 0.08),
            0.12,
            1.4,
            frontage * 0.78,
            base + height * 0.62,
        );
        for (const offset of [-frontage * 0.28, 0, frontage * 0.28]) {
            this.kit.addBox(
                "factory-door",
                this.kit.materials.roof,
                s + offset,
                side * (inner - 0.07),
                0.18,
                5,
                6,
                base,
            );
        }
        for (const offset of [-frontage * 0.3, 0, frontage * 0.3]) {
            this.kit.addBox(
                "factory-vent",
                this.kit.materials.fence,
                s + offset + (random() - 0.5) * 3,
                lateral + (random() - 0.5) * depth * 0.4,
                2.4,
                0.8,
                2.4,
                base + height + 0.4,
            );
        }
    }

    buildSawtoothRoof(
        s: number,
        side: number,
        inner: number,
        depth: number,
        frontage: number,
        top: number,
    ): void {
        const teeth = Math.max(2, Math.round(depth / 5));
        const toothDepth = depth / teeth;
        const rise = 1.4;
        const profile: Array<{ d: number; y: number }> = [];
        for (let tooth = 0; tooth < teeth; tooth += 1) {
            const start = tooth * toothDepth;
            const crest = start + toothDepth * 0.76;
            profile.push({ d: start, y: top });
            profile.push({ d: crest, y: top + rise });
            profile.push({ d: crest, y: top });
        }
        profile.push({ d: depth, y: top });
        const steps = Math.max(2, Math.round(frontage / 6));
        const rows: Vec3[][] = [];
        for (let step = 0; step <= steps; step += 1) {
            const rowS = s - frontage * 0.5 + (step / steps) * frontage;
            const road = this.kit.world.sample(rowS);
            rows.push(
                profile.map((point) => this.kit.point(road, side * (inner + point.d), point.y)),
            );
        }
        this.kit.surface(
            `sawtooth-${this.kit.index}-${Math.round(s)}`,
            rows,
            this.kit.materials.roof,
            1 / 3,
        );
    }

    buildContainers(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const colors = [
            this.kit.materials.containerA,
            this.kit.materials.containerB,
            this.kit.materials.containerC,
        ];
        const clusters = 1 + Math.floor(random() * 2);
        for (let cluster = 0; cluster < clusters; cluster += 1) {
            const stackS = s + (cluster === 0 ? 0 : (random() - 0.5) * 3);
            const lateral = side * (road.halfWidthM + 8.2 + cluster * 3.1 + random() * 1.2);
            const base = this.kit.world.sampleAt(stackS, lateral).heightM;
            const stack = 1 + Math.floor(random() * 4);
            for (let level = 0; level < stack; level += 1) {
                const color = colors[Math.floor(random() * colors.length)]!;
                this.kit.addBox(
                    "container",
                    color,
                    stackS + (random() - 0.5) * 0.25,
                    lateral,
                    2.4,
                    2.55,
                    6,
                    base + level * 2.6,
                );
                this.kit.addBox(
                    "container-trim",
                    this.kit.materials.fence,
                    stackS,
                    lateral - side * 1.2,
                    0.08,
                    0.16,
                    6.05,
                    base + level * 2.6 + 0.25,
                );
            }
        }
        if (random() < 0.6) {
            const crateLateral = side * (road.halfWidthM + 7.3);
            const crateBase = this.kit.world.sampleAt(s + 2, crateLateral).heightM;
            this.kit.addBox(
                "crate",
                this.kit.materials.warehouse,
                s + 2.2,
                crateLateral,
                1.4,
                1.3,
                1.4,
                crateBase,
            );
            this.kit.addBox(
                "crate",
                this.kit.materials.hazard,
                s + 2.2,
                crateLateral,
                1.0,
                1.32,
                0.16,
                crateBase + 0.35,
            );
        }
    }
}
