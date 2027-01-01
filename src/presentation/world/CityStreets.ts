import { PBRMaterial } from "../babylon";
import type { TransformNode } from "../babylon";
import {
    CITY_BLOCK_M,
    CITY_MEDIAN_HALF_M,
    CITY_ROAD_HALF_M,
    CITY_SIDEWALK_M,
} from "../../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../../simulation/world/SeededNoise";
import type { CityKit } from "./CityKit";
import { CityPropsBuilder } from "./CityProps";

const LANE_WIDTH_M = (CITY_ROAD_HALF_M - CITY_MEDIAN_HALF_M) / 4;
export class CityStreetsBuilder {
    private readonly props: CityPropsBuilder;

    constructor(private readonly kit: CityKit) {
        this.props = new CityPropsBuilder(kit);
    }

    buildStreet(root: TransformNode, x0: number, y0: number): void {
        const width = CITY_ROAD_HALF_M * 2;
        this.kit.plane(
            root,
            "city-road-ns",
            CITY_BLOCK_M,
            width,
            x0,
            y0 + 60,
            0.03,
            this.kit.roadAligned,
        );
        this.kit.plane(
            root,
            "city-road-ew",
            width,
            CITY_BLOCK_M,
            x0 + 60,
            y0,
            0.035,
            this.kit.roadCross,
        );
    }

    buildSidewalks(root: TransformNode, x0: number, y0: number): void {
        const offset = CITY_ROAD_HALF_M + CITY_SIDEWALK_M / 2;
        for (const side of [-1, 1]) {
            this.kit.plane(
                root,
                "city-sidewalk-ns",
                CITY_BLOCK_M,
                CITY_SIDEWALK_M,
                x0 + side * offset,
                y0 + 60,
                0.06,
                this.kit.materials.sidewalk,
            );
            this.kit.plane(
                root,
                "city-sidewalk-ew",
                CITY_SIDEWALK_M,
                CITY_BLOCK_M,
                x0 + 60,
                y0 + side * offset,
                0.06,
                this.kit.materials.sidewalk,
            );
        }
        for (const side of [-1, 1]) {
            this.kit.box(
                root,
                "city-curb",
                this.kit.materials.curb,
                x0 + side * CITY_ROAD_HALF_M,
                y0 + 60,
                0.09,
                0.24,
                0.32,
                CITY_BLOCK_M,
            );
            this.kit.box(
                root,
                "city-curb",
                this.kit.materials.curb,
                x0 + 60,
                y0 + side * CITY_ROAD_HALF_M,
                0.09,
                CITY_BLOCK_M,
                0.24,
                0.32,
                undefined,
                this.kit.materials.curb,
            );
        }
    }

    buildMedian(root: TransformNode, x0: number, y0: number): void {
        const width = CITY_MEDIAN_HALF_M * 2;
        this.kit.box(
            root,
            "city-median",
            this.kit.materials.curb,
            x0,
            y0 + 60,
            0.11,
            width,
            0.22,
            CITY_BLOCK_M,
        );
        this.kit.box(
            root,
            "city-median",
            this.kit.materials.curb,
            x0 + 60,
            y0,
            0.11,
            CITY_BLOCK_M,
            0.22,
            width,
        );
        const random = mulberry32(
            hashSeed(hashSeed(this.kit.seed, Math.round(x0), Math.round(y0)), 0x3ed1),
        );
        for (const along of [24, 60, 96]) {
            this.props.tree(root, x0, y0 + along, 0.72 + random() * 0.16, random);
            this.props.tree(root, x0 + along, y0, 0.72 + random() * 0.16, random);
        }
        for (let along = 10; along < CITY_BLOCK_M - 8; along += 14) {
            if (random() < 0.35) continue;
            const lateral = (random() - 0.5) * 1.6;
            this.kit.box(
                root,
                "city-median-shrub",
                this.kit.materials.grassTuft,
                x0 + lateral,
                y0 + along,
                0.38,
                0.7,
                0.45,
                1.6,
            );
            this.kit.box(
                root,
                "city-median-shrub",
                this.kit.materials.grassTuft,
                x0 + along,
                y0 + lateral,
                0.38,
                1.6,
                0.45,
                0.7,
            );
        }
    }

    buildMarkings(root: TransformNode, x0: number, y0: number): void {
        const laneOffsets = [
            CITY_MEDIAN_HALF_M + LANE_WIDTH_M,
            CITY_MEDIAN_HALF_M + LANE_WIDTH_M * 2,
            CITY_MEDIAN_HALF_M + LANE_WIDTH_M * 3,
        ];
        const mark = this.kit.materials.markings;
        for (const side of [-1, 1]) {
            for (const offset of laneOffsets) {
                const lateral = side * offset;
                for (let along = 4; along < CITY_BLOCK_M; along += 9) {
                    this.kit.box(
                        root,
                        "city-dash",
                        mark,
                        x0 + lateral,
                        y0 + along,
                        0.075,
                        0.14,
                        0.02,
                        3.2,
                    );
                    this.kit.box(
                        root,
                        "city-dash",
                        mark,
                        x0 + along,
                        y0 + lateral,
                        0.075,
                        3.2,
                        0.02,
                        0.14,
                    );
                }
            }
            this.kit.box(
                root,
                "city-edge",
                mark,
                x0 + side * (CITY_ROAD_HALF_M - 0.35),
                y0 + 60,
                0.075,
                0.16,
                0.02,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
            );
            this.kit.box(
                root,
                "city-edge",
                mark,
                x0 + 60,
                y0 + side * (CITY_ROAD_HALF_M - 0.35),
                0.075,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
                0.02,
                0.16,
            );
            this.kit.box(
                root,
                "city-median-edge",
                mark,
                x0 + side * (CITY_MEDIAN_HALF_M + 0.2),
                y0 + 60,
                0.085,
                0.14,
                0.02,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
            );
            this.kit.box(
                root,
                "city-median-edge",
                mark,
                x0 + 60,
                y0 + side * (CITY_MEDIAN_HALF_M + 0.2),
                0.085,
                CITY_BLOCK_M - CITY_ROAD_HALF_M * 2,
                0.02,
                0.14,
            );
        }
        for (const arm of [-1, 1] as const) {
            for (const lane of [0.5, 1.5]) {
                const laneCenter = CITY_MEDIAN_HALF_M + LANE_WIDTH_M * lane;
                this.laneArrow(
                    root,
                    mark,
                    x0 + arm * laneCenter,
                    y0 + arm * (CITY_ROAD_HALF_M + 8.4),
                    arm,
                );
                this.laneArrow(
                    root,
                    mark,
                    x0 + arm * (CITY_ROAD_HALF_M + 8.4),
                    y0 - arm * laneCenter,
                    arm,
                    (-arm * Math.PI) / 2,
                );
            }
            for (const side of [-1, 1] as const) {
                const stopY = y0 + arm * (CITY_ROAD_HALF_M + 4.6);
                const stopX = x0 + arm * (CITY_ROAD_HALF_M + 4.6);
                const span = CITY_ROAD_HALF_M - CITY_MEDIAN_HALF_M - 0.4;
                const center = CITY_MEDIAN_HALF_M + span * 0.5 + 0.2;
                this.kit.box(
                    root,
                    "city-stop-line",
                    mark,
                    x0 + side * center,
                    stopY,
                    0.088,
                    span,
                    0.025,
                    0.42,
                );
                this.kit.box(
                    root,
                    "city-stop-line",
                    mark,
                    stopX,
                    y0 + side * center,
                    0.088,
                    0.42,
                    0.025,
                    span,
                );
            }
        }
    }

    laneArrow(
        root: TransformNode,
        material: PBRMaterial,
        x: number,
        y: number,
        direction: number,
        rotation = 0,
    ): void {
        const rotate = (dx: number, dy: number): [number, number] => {
            const cos = Math.cos(rotation);
            const sin = Math.sin(rotation);
            return [dx * cos - dy * sin, dx * sin + dy * cos];
        };
        const [ax, ay] = rotate(0, direction * 0.35);
        this.kit.box(
            root,
            "city-arrow",
            material,
            x + ax,
            y + ay,
            0.087,
            0.26,
            0.02,
            2.1,
            rotation,
        );
        for (const lean of [-1, 1]) {
            const [hx, hy] = rotate(lean * 0.24, direction * 1.35);
            this.kit.box(
                root,
                "city-arrow-head",
                material,
                x + hx,
                y + hy,
                0.087,
                0.24,
                0.02,
                0.95,
                rotation + lean * 0.62,
            );
        }
    }

    buildCrosswalks(root: TransformNode, x0: number, y0: number): void {
        const mark = this.kit.materials.markings;
        const stripe = 0.65;
        const gap = 0.7;
        const count = Math.floor((CITY_ROAD_HALF_M * 2 - stripe) / (stripe + gap));
        for (const arm of [-1, 1]) {
            for (let index = 0; index < count; index += 1) {
                const offset = -CITY_ROAD_HALF_M + stripe + index * (stripe + gap);
                this.kit.box(
                    root,
                    "city-crosswalk",
                    mark,
                    x0 + offset,
                    y0 + arm * (CITY_ROAD_HALF_M + 2.2),
                    0.08,
                    stripe,
                    0.02,
                    3,
                );
                this.kit.box(
                    root,
                    "city-crosswalk",
                    mark,
                    x0 + arm * (CITY_ROAD_HALF_M + 2.2),
                    y0 + offset,
                    0.08,
                    3,
                    0.02,
                    stripe,
                );
            }
        }
    }

    buildRoadWear(root: TransformNode, x0: number, y0: number, gx: number, gy: number): void {
        const random = mulberry32(hashSeed(hashSeed(this.kit.seed, gx, gy), 0x7a11));
        for (let patch = 0; patch < 4; patch += 1) {
            const alongX = random() < 0.5;
            const across = (random() - 0.5) * (CITY_ROAD_HALF_M * 1.5);
            const along = 20 + random() * (CITY_BLOCK_M - 40);
            const length = 2.5 + random() * 4.5;
            const width = 1.4 + random() * 1.8;
            this.kit.box(
                root,
                "city-road-patch",
                this.kit.materials.wetPatch,
                x0 + (alongX ? across : along),
                y0 + (alongX ? along : across),
                0.046,
                alongX ? width : length,
                0.012,
                alongX ? length : width,
                (random() - 0.5) * 0.25,
            );
        }
        for (let manhole = 0; manhole < 2; manhole += 1) {
            const alongX = manhole === 0;
            const across = (random() - 0.5) * (CITY_ROAD_HALF_M * 1.2);
            const along = 20 + random() * (CITY_BLOCK_M - 40);
            this.kit.place(
                root,
                this.kit.materials.cylinderSource("city-manhole", this.kit.materials.roof, 12),
                x0 + (alongX ? across : along),
                y0 + (alongX ? along : across),
                0.052,
                0.95,
                0.03,
                0.95,
            );
        }
        for (const side of [-1, 1] as const) {
            for (const along of [18, 46, 78, 102]) {
                if (random() < 0.35) continue;
                this.kit.box(
                    root,
                    "city-drain",
                    this.kit.materials.roof,
                    x0 + side * (CITY_ROAD_HALF_M - 0.55),
                    y0 + along,
                    0.048,
                    0.7,
                    0.02,
                    0.35,
                );
                this.kit.box(
                    root,
                    "city-drain",
                    this.kit.materials.roof,
                    x0 + along,
                    y0 + side * (CITY_ROAD_HALF_M - 0.55),
                    0.048,
                    0.35,
                    0.02,
                    0.7,
                );
            }
        }
    }
}
