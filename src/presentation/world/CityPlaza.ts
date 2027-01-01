import type { TransformNode } from "../babylon";
import { CITY_ROAD_HALF_M } from "../../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../../simulation/world/SeededNoise";
import type { CityKit } from "./CityKit";
import { CityPropsBuilder } from "./CityProps";
export class CityPlazaBuilder {
    private readonly props: CityPropsBuilder;

    constructor(private readonly kit: CityKit) {
        this.props = new CityPropsBuilder(kit);
    }

    buildPlaza(root: TransformNode, x0: number, y0: number): void {
        const cx = x0 + 60;
        const cy = y0 + 60;
        this.kit.place(
            root,
            this.kit.materials.cylinderSource("city-fountain-basin", this.kit.materials.curb, 16),
            cx,
            cy,
            0.26,
            7.4,
            0.52,
            7.4,
        );
        this.kit.place(
            root,
            this.kit.materials.cylinderSource(
                "city-fountain-water",
                this.kit.materials.shallowWater,
                16,
            ),
            cx,
            cy,
            0.55,
            6.4,
            0.12,
            6.4,
        );
        this.kit.place(
            root,
            this.kit.materials.cylinderSource("city-fountain-column", this.kit.materials.curb, 10),
            cx,
            cy,
            1.5,
            1.1,
            2.4,
            1.1,
        );
        this.kit.place(
            root,
            this.kit.materials.cylinderSource("city-fountain-bowl", this.kit.materials.curb, 12),
            cx,
            cy,
            2.85,
            3.0,
            0.32,
            3.0,
        );
        for (const side of [-1, 1]) {
            this.bench(root, cx + side * 9, cy, Math.PI / 2, side * 0.26, 0);
            this.bench(root, cx, cy + side * 9, 0, 0, side * 0.26);
            for (const along of [-6, 0, 6]) {
                this.props.streetlight(root, cx + side * 26, cy + along, -side, 0);
            }
            this.props.tree(
                root,
                cx + side * 26,
                cy + side * 22,
                1.15,
                mulberry32(hashSeed(this.kit.seed, side, 3)),
            );
        }
        this.kit.place(
            root,
            this.kit.materials.cylinderSource("city-plaza-lamp", this.kit.materials.tunnelLamp, 8),
            cx,
            cy,
            4.2,
            0.8,
            0.7,
            0.8,
        );
    }

    sidewalkFurniture(root: TransformNode, x0: number, y0: number, random: () => number): void {
        for (const side of [-1, 1] as const) {
            const inner = x0 + side * (CITY_ROAD_HALF_M + 4.35);
            const curbside = x0 + side * (CITY_ROAD_HALF_M + 1.2);
            for (const along of [38, 78]) {
                if (random() < 0.35) continue;
                this.bench(root, inner, y0 + along, Math.PI / 2, side * 0.26, 0);
                this.kit.place(
                    root,
                    this.kit.materials.cylinderSource("city-bin", this.kit.materials.containerC, 8),
                    inner,
                    y0 + along + 2.4,
                    0.48,
                    0.56,
                    0.96,
                    0.56,
                );
            }
            if (random() < 0.75) {
                this.kit.place(
                    root,
                    this.kit.materials.cylinderSource(
                        "city-hydrant",
                        this.kit.materials.signalRed,
                        8,
                    ),
                    curbside,
                    y0 + 55,
                    0.36,
                    0.3,
                    0.72,
                    0.3,
                );
                this.kit.box(
                    root,
                    "city-hydrant-cap",
                    this.kit.materials.signalRed,
                    curbside,
                    y0 + 55,
                    0.76,
                    0.36,
                    0.12,
                    0.36,
                );
            }
            if (random() < 0.65) {
                const rackY = y0 + 47;
                const rackX = x0 + side * (CITY_ROAD_HALF_M + 3.95);
                for (let hoop = -1; hoop <= 1; hoop += 1) {
                    const baseY = rackY + hoop * 0.82;
                    this.kit.box(
                        root,
                        "city-bike-rack",
                        this.kit.materials.fence,
                        rackX,
                        baseY,
                        0.75,
                        0.86,
                        0.07,
                        0.07,
                    );
                    for (const leg of [-1, 1]) {
                        this.kit.box(
                            root,
                            "city-bike-rack-leg",
                            this.kit.materials.fence,
                            rackX + leg * 0.39,
                            baseY,
                            0.4,
                            0.07,
                            0.8,
                            0.07,
                        );
                    }
                }
            }
            if (random() < 0.4) {
                const shelterX = x0 + side * (CITY_ROAD_HALF_M + 2.9);
                const shelterY = y0 + 64;
                for (const dx of [-0.85, 0.85]) {
                    for (const dy of [-1.9, 1.9]) {
                        this.kit.box(
                            root,
                            "city-shelter-post",
                            this.kit.materials.fence,
                            shelterX + dx,
                            shelterY + dy,
                            1.35,
                            0.1,
                            2.7,
                            0.1,
                        );
                    }
                }
                this.kit.box(
                    root,
                    "city-shelter-roof",
                    this.kit.materials.roof,
                    shelterX,
                    shelterY,
                    2.74,
                    2.2,
                    0.14,
                    4.3,
                );
                this.kit.box(
                    root,
                    "city-shelter-glass",
                    this.kit.materials.storefrontGlass,
                    shelterX + side * 0.9,
                    shelterY,
                    1.45,
                    0.08,
                    2.2,
                    3.7,
                );
                this.kit.box(
                    root,
                    "city-shelter-ad",
                    this.kit.materials.signLit,
                    shelterX,
                    shelterY + 1.95,
                    1.55,
                    0.95,
                    1.5,
                    0.14,
                );
                this.kit.box(
                    root,
                    "city-shelter-seat",
                    this.kit.materials.warehouse,
                    shelterX,
                    shelterY,
                    0.48,
                    0.5,
                    0.12,
                    2.6,
                );
            }
        }
        for (const side of [-1, 1] as const) {
            this.kit.place(
                root,
                this.kit.materials.cylinderSource("city-bin", this.kit.materials.containerC, 8),
                x0 + 30,
                y0 + side * (CITY_ROAD_HALF_M + 4.3),
                0.48,
                0.56,
                0.96,
                0.56,
            );
            this.kit.place(
                root,
                this.kit.materials.cylinderSource("city-hydrant", this.kit.materials.signalRed, 8),
                x0 + 90,
                y0 + side * (CITY_ROAD_HALF_M + 1.2),
                0.36,
                0.3,
                0.72,
                0.3,
            );
            if (random() < 0.5) {
                this.bench(root, x0 + 52, y0 + side * (CITY_ROAD_HALF_M + 4.35), 0, 0, side * 0.26);
            }
        }
    }

    bench(
        root: TransformNode,
        x: number,
        y: number,
        rotation: number,
        backX: number,
        backY: number,
    ): void {
        this.kit.box(
            root,
            "city-bench",
            this.kit.materials.warehouse,
            x,
            y,
            0.48,
            1.8,
            0.12,
            0.56,
            rotation,
        );
        for (const end of [-0.65, 0.65]) {
            this.kit.box(
                root,
                "city-bench-leg",
                this.kit.materials.fence,
                x + Math.cos(rotation) * end,
                y + Math.sin(rotation) * end,
                0.24,
                0.12,
                0.48,
                0.46,
                rotation,
            );
        }
        this.kit.box(
            root,
            "city-bench-back",
            this.kit.materials.warehouse,
            x + backX,
            y + backY,
            0.8,
            1.8,
            0.52,
            0.1,
            rotation,
        );
    }
}
