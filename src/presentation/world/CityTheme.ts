import {
    CITY_AVENUE_HALF_M,
    CITY_AVENUE_OFFSET_M,
    CITY_CROSS_HALF_M,
    ThemeKit,
    type Vec3,
} from "./ThemeKit";
import { CityStreetBuilder } from "./CityStreet";
import { CityBuildingsBuilder } from "./CityBuildings";

export class CityThemeBuilder {
    private readonly street: CityStreetBuilder;
    private readonly buildings: CityBuildingsBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.street = new CityStreetBuilder(kit);
        this.buildings = new CityBuildingsBuilder(kit);
    }

    buildCity(): void {
        this.buildCityGrid();
        this.street.buildSidewalks();
        this.street.buildCurbs();
        for (const side of [-1, 1] as const) {
            this.street.buildStreetlights(side);
            this.street.buildSidewalkTrees(side);
            this.street.buildParkedCars(side);
            for (const s of this.kit.slots(30, 8)) {
                if (!this.kit.isTheme(s, "city")) continue;
                if (this.kit.distanceToCrossStreet(s) < 15) continue;
                const random = this.kit.slotRandom(s, side === 1 ? 0x1a2b3c : 0x4d5e6f);
                if (random() < 0.08) continue;
                this.buildings.buildBuilding(s, side, random);
            }
            this.buildFarBlocks(side);
        }
        this.street.buildTrafficLights();
    }

    buildCityGrid(): void {
        const crossS = this.kit.startS + this.kit.lengthM * 0.5;
        if (this.kit.isTheme(crossS, "city")) this.buildCrossStreet(crossS);
        for (const side of [-1, 1] as const) this.buildParallelAvenue(side);
    }

    buildCrossStreet(sCross: number): void {
        for (const side of [-1, 1] as const) {
            const road = this.kit.world.sample(sCross);
            const inner = road.halfWidthM + 0.3;
            const distances = [inner, inner + 9, inner + 24, inner + 44, inner + 68, 104];
            const laterals = this.kit.lateralColumns(distances, side);
            const rows: Vec3[][] = [];
            for (const offset of [-CITY_CROSS_HALF_M, 0, CITY_CROSS_HALF_M]) {
                const row = this.kit.world.sample(sCross + offset);
                rows.push(
                    laterals.map((lateral) =>
                        this.kit.point(
                            row,
                            lateral,
                            this.kit.world.sampleAt(sCross + offset, lateral).heightM + 0.17,
                        ),
                    ),
                );
            }
            this.kit.surface(`city-cross-${side}`, rows, this.kit.materials.road, 1 / 6);

            const centerRows: Vec3[][] = [];
            for (const offset of [-0.16, 0.16]) {
                const row = this.kit.world.sample(sCross + offset);
                centerRows.push(
                    laterals.map((lateral) =>
                        this.kit.point(
                            row,
                            lateral,
                            this.kit.world.sampleAt(sCross + offset, lateral).heightM + 0.2,
                        ),
                    ),
                );
            }
            this.kit.surface(
                `city-cross-center-${side}`,
                centerRows,
                this.kit.materials.markings,
                1,
            );

            const stripeCount = Math.floor((road.halfWidthM * 2 - 1.4) / 1.3);
            for (let index = 0; index <= stripeCount; index += 1) {
                const lateral = -road.halfWidthM + 0.9 + index * 1.3;
                for (const direction of [-1, 1] as const) {
                    const s = sCross + direction * (CITY_CROSS_HALF_M + 1.7);
                    const base = this.kit.world.sampleAt(s, lateral).heightM + 0.07;
                    this.kit.addBox(
                        "crosswalk-stripe",
                        this.kit.materials.markings,
                        s,
                        lateral,
                        0.68,
                        0.02,
                        2.6,
                        base,
                    );
                }
            }
            this.street.buildSignal(sCross + CITY_CROSS_HALF_M + 2.2, side);
            this.street.buildSignal(sCross - CITY_CROSS_HALF_M - 2.2, -side);
        }
    }

    buildParallelAvenue(side: number): void {
        const rows: Vec3[][] = [];
        const centerRows: Vec3[][] = [];
        const nearSidewalk: Vec3[][] = [];
        const farSidewalk: Vec3[][] = [];
        for (let offset = 0; offset <= this.kit.lengthM + 0.001; offset += 20) {
            const s = this.kit.startS + offset;
            const road = this.kit.world.sample(s);
            const center = road.halfWidthM + CITY_AVENUE_OFFSET_M;
            const laterals = this.kit.lateralColumns(
                [center - CITY_AVENUE_HALF_M, center, center + CITY_AVENUE_HALF_M],
                side,
            );
            rows.push(
                laterals.map((lateral) =>
                    this.kit.point(
                        road,
                        lateral,
                        this.kit.world.sampleAt(s, lateral).heightM + 0.05,
                    ),
                ),
            );
            const centerLine = this.kit.lateralColumns([center - 0.12, center + 0.12], side);
            centerRows.push(
                centerLine.map((lateral) =>
                    this.kit.point(
                        road,
                        lateral,
                        this.kit.world.sampleAt(s, lateral).heightM + 0.08,
                    ),
                ),
            );
            nearSidewalk.push(
                this.kit
                    .lateralColumns(
                        [center - CITY_AVENUE_HALF_M - 2.6, center - CITY_AVENUE_HALF_M],
                        side,
                    )
                    .map((lateral) =>
                        this.kit.point(
                            road,
                            lateral,
                            this.kit.world.sampleAt(s, lateral).heightM + 0.15,
                        ),
                    ),
            );
            farSidewalk.push(
                this.kit
                    .lateralColumns(
                        [center + CITY_AVENUE_HALF_M, center + CITY_AVENUE_HALF_M + 2.6],
                        side,
                    )
                    .map((lateral) =>
                        this.kit.point(
                            road,
                            lateral,
                            this.kit.world.sampleAt(s, lateral).heightM + 0.15,
                        ),
                    ),
            );
        }
        this.kit.surface(`city-avenue-${side}`, rows, this.kit.materials.road, 1 / 6);
        this.kit.surface(`city-avenue-center-${side}`, centerRows, this.kit.materials.markings, 1);
        this.kit.surface(
            `city-avenue-sidewalk-${side}`,
            nearSidewalk,
            this.kit.materials.sidewalk,
            1 / 3,
        );
        this.kit.surface(
            `city-avenue-sidewalk-far-${side}`,
            farSidewalk,
            this.kit.materials.sidewalk,
            1 / 3,
        );
    }

    buildFarBlocks(side: number): void {
        for (const s of this.kit.slots(26, 9)) {
            if (!this.kit.isTheme(s, "city")) continue;
            if (this.kit.distanceToCrossStreet(s) < 13) continue;
            const random = this.kit.slotRandom(s, side === 1 ? 0x91a1 : 0x92a2);
            if (random() < 0.15) continue;
            this.buildBlockTower(s, side, random);
        }
    }

    buildBlockTower(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const frontage = 13 + random() * 10;
        const depth = 10 + random() * 8;
        const floors =
            5 + Math.floor(random() * 16) + (random() < 0.25 ? 8 + Math.floor(random() * 12) : 0);
        const floorHeight = 3.2;
        const height = floors * floorHeight;
        const inner = road.halfWidthM + CITY_AVENUE_OFFSET_M + CITY_AVENUE_HALF_M + 3.4;
        const lateral = side * (inner + depth * 0.5);
        const { base, bottom } = this.kit.footprint(s, frontage, side, inner, depth);
        const walls = [
            this.kit.materials.wallA,
            this.kit.materials.wallB,
            this.kit.materials.wallC,
        ];
        const wall = walls[Math.floor(random() * walls.length)]!;

        this.kit.addBox(
            "block-tower-foundation",
            this.kit.materials.foundation,
            s,
            lateral,
            depth + 0.2,
            base - bottom + 1.5,
            frontage + 0.2,
            bottom - 1.5,
        );
        this.kit.addBox("block-tower-wall", wall, s, lateral, depth, height, frontage, base);
        this.kit.addBox(
            "block-tower-roof",
            this.kit.materials.roof,
            s,
            lateral,
            depth + 0.6,
            0.34,
            frontage + 0.6,
            base + height,
        );

        const face = side * (inner - 0.06);
        for (let floor = 2; floor < floors; floor += 2) {
            const centerY = base + floor * floorHeight;
            this.kit.addBox(
                "block-tower-window-band",
                this.kit.materials.window,
                s,
                face,
                0.14,
                1.35,
                Math.max(2, frontage - 2.6),
                centerY,
            );
        }
        if (random() < 0.3) {
            this.kit.addBox(
                "block-tower-tank",
                this.kit.materials.tank,
                s + (random() - 0.5) * frontage * 0.4,
                lateral,
                2.2,
                2.6,
                2.2,
                base + height + 0.34,
            );
        }
    }
}
