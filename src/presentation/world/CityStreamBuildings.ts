import type { TransformNode } from "../babylon";
import { CITY_ROAD_HALF_M, type CityBuilding } from "../../simulation/world/CityLayout";
import { hashSeed, mulberry32 } from "../../simulation/world/SeededNoise";
import type { CityKit } from "./CityKit";
import { CityPlazaBuilder } from "./CityPlaza";
import { CityPropsBuilder } from "./CityProps";

export class CityBuildingsBuilder {
    private readonly props: CityPropsBuilder;
    private readonly plaza: CityPlazaBuilder;

    constructor(private readonly kit: CityKit) {
        this.props = new CityPropsBuilder(kit);
        this.plaza = new CityPlazaBuilder(kit);
    }

    buildBuildings(root: TransformNode, buildings: CityBuilding[]): void {
        for (const building of buildings) {
            const random = mulberry32(
                hashSeed(
                    hashSeed(
                        this.kit.seed,
                        Math.round(building.x * 10),
                        Math.round(building.y * 10),
                    ),
                    0xb1d,
                ),
            );
            const tall = building.height >= 45;
            const wall = this.kit.facadeSource(building.style, tall);
            const towerWall = this.kit.facadeUpperSource(building.style, tall);
            const frame = this.kit.facadeFrame(building);
            const length = frame.axis === "x" ? building.width : building.depth;
            const tiered = building.height > 22 && random() < 0.62;
            const podiumHeight = tiered
                ? building.height * (0.26 + random() * 0.24)
                : building.height;

            const lower = wall.createInstance(`city-building-${building.x}-${building.y}`);
            lower.position.set(building.y, podiumHeight * 0.5, building.x);
            lower.scaling.set(building.depth, podiumHeight, building.width);
            lower.parent = root;
            lower.isPickable = false;

            let roofY = podiumHeight;
            let roofWidth = building.width;
            let roofDepth = building.depth;
            if (tiered) {
                const cap = this.kit.materials
                    .boxSource("city-podium-cap", this.kit.materials.curb)
                    .createInstance(`city-podium-cap-${building.x}-${building.y}`);
                cap.position.set(building.y, podiumHeight + 0.12, building.x);
                cap.scaling.set(building.depth + 0.55, 0.24, building.width + 0.55);
                cap.parent = root;
                cap.isPickable = false;
                const upperWidth = building.width * (0.7 + random() * 0.16);
                const upperDepth = building.depth * (0.7 + random() * 0.16);
                const upperHeight = building.height - podiumHeight - 0.24;
                const upper = towerWall.createInstance(
                    `city-building-upper-${building.x}-${building.y}`,
                );
                upper.position.set(building.y, podiumHeight + 0.24 + upperHeight * 0.5, building.x);
                upper.scaling.set(upperDepth, upperHeight, upperWidth);
                upper.parent = root;
                upper.isPickable = false;
                roofY = podiumHeight + 0.24 + upperHeight;
                roofWidth = upperWidth;
                roofDepth = upperDepth;
            }

            const roof = this.kit.materials
                .boxSource("city-roof", this.kit.materials.roof)
                .createInstance(`city-roof-${building.x}-${building.y}`);
            roof.position.set(building.y, roofY + 0.16, building.x);
            roof.scaling.set(roofDepth + 0.6, 0.32, roofWidth + 0.6);
            roof.parent = root;
            roof.isPickable = false;
            const roofTop = roofY + 0.32;

            if (this.kit.detail >= 1)
                for (const sign of [-1, 1]) {
                    this.kit.box(
                        root,
                        "city-parapet",
                        this.kit.materials.curb,
                        building.x,
                        building.y + sign * roofDepth * 0.5,
                        roofTop + 0.16,
                        roofWidth + 0.6,
                        0.36,
                        0.24,
                    );
                    this.kit.box(
                        root,
                        "city-parapet",
                        this.kit.materials.curb,
                        building.x + sign * roofWidth * 0.5,
                        building.y,
                        roofTop + 0.16,
                        0.24,
                        0.36,
                        roofDepth + 0.6,
                    );
                }

            const unitX = building.x + (random() - 0.5) * roofWidth * 0.45;
            const unitY = building.y + (random() - 0.5) * roofDepth * 0.45;
            if (this.kit.detail >= 2 && (building.rooftop || random() < 0.35)) {
                this.kit.box(
                    root,
                    "city-roof-unit",
                    this.kit.materials.foundation,
                    unitX,
                    unitY,
                    roofTop + 0.85,
                    roofDepth * 0.28,
                    1.7,
                    roofWidth * 0.26,
                );
                this.kit.box(
                    root,
                    "city-roof-vent",
                    this.kit.materials.fence,
                    unitX,
                    unitY,
                    roofTop + 1.85,
                    roofDepth * 0.16,
                    0.3,
                    roofWidth * 0.14,
                );
            }
            if (this.kit.detail >= 2 && random() < 0.55) {
                const acX = building.x + (random() - 0.5) * roofWidth * 0.5;
                const acY = building.y + (random() - 0.5) * roofDepth * 0.5;
                this.kit.box(
                    root,
                    "city-roof-ac",
                    this.kit.materials.warehouse,
                    acX,
                    acY,
                    roofTop + 0.55,
                    1.6,
                    1.1,
                    1.2,
                );
            }
            if (this.kit.detail >= 2 && random() < 0.42) {
                const tankX = building.x + (random() - 0.5) * roofWidth * 0.4;
                const tankY = building.y + (random() - 0.5) * roofDepth * 0.4;
                this.kit.box(
                    root,
                    "city-tank-stand",
                    this.kit.materials.fence,
                    tankX,
                    tankY,
                    roofTop + 0.3,
                    1.7,
                    0.6,
                    1.7,
                );
                this.kit.place(
                    root,
                    this.kit.materials.cylinderSource("city-tank", this.kit.materials.tank, 10),
                    tankX,
                    tankY,
                    roofTop + 0.6 + 1.2,
                    1.9,
                    2.4,
                    1.9,
                );
                this.kit.place(
                    root,
                    this.kit.materials.coneSource("city-tank-cone", this.kit.materials.tank, 10),
                    tankX,
                    tankY,
                    roofTop + 0.6 + 2.4 + 0.36,
                    2.0,
                    0.72,
                    2.0,
                );
            }
            if (this.kit.detail >= 2 && (building.height >= 30 || random() < 0.3)) {
                const antennaX = building.x + (random() - 0.5) * roofWidth * 0.5;
                const antennaY = building.y + (random() - 0.5) * roofDepth * 0.5;
                const antennaHeight = 3 + random() * 4.5;
                this.kit.place(
                    root,
                    this.kit.materials.cylinderSource("city-antenna", this.kit.materials.fence, 6),
                    antennaX,
                    antennaY,
                    roofTop + antennaHeight * 0.5,
                    0.12,
                    antennaHeight,
                    0.12,
                );
                this.kit.box(
                    root,
                    "city-antenna-beacon",
                    this.kit.materials.signalRed,
                    antennaX,
                    antennaY,
                    roofTop + antennaHeight + 0.12,
                    0.22,
                    0.22,
                    0.22,
                );
            }

            if (this.kit.detail >= 2)
                this.kit.facadeBox(
                    root,
                    "city-storefront",
                    this.kit.materials.storefrontGlass,
                    frame,
                    0.11,
                    1.5,
                    0.16,
                    2.7,
                    length * 0.62,
                    -length * 0.09,
                );
            if (this.kit.detail >= 2)
                this.kit.facadeBox(
                    root,
                    "city-door",
                    this.kit.materials.roof,
                    frame,
                    0.13,
                    1.3,
                    0.2,
                    2.5,
                    1.4,
                    length * 0.29,
                );
            if (this.kit.detail >= 2)
                this.kit.facadeBox(
                    root,
                    "city-awning",
                    this.kit.materials.awning,
                    frame,
                    0.86,
                    3.05,
                    1.5,
                    0.22,
                    length * 0.78,
                );
            if (this.kit.detail >= 2)
                this.kit.facadeBox(
                    root,
                    "city-sign-band",
                    this.kit.materials.signLit,
                    frame,
                    0.14,
                    3.48,
                    0.18,
                    0.44,
                    Math.min(4.8, length * 0.3),
                    length * 0.12,
                );
            if (this.kit.detail >= 2)
                this.kit.facadeBox(
                    root,
                    "city-shop-glow",
                    this.kit.materials.litWindow,
                    frame,
                    0.1,
                    2.8,
                    0.12,
                    0.12,
                    length * 0.68,
                    -length * 0.04,
                );
            if (this.kit.detail >= 2) {
                const bladeAlong = length * 0.34;
                const bladeX =
                    frame.axis === "x" ? frame.faceX + bladeAlong : frame.faceX + frame.out * 0.62;
                const bladeY =
                    frame.axis === "x" ? frame.faceY + frame.out * 0.62 : frame.faceY + bladeAlong;
                this.kit.box(
                    root,
                    "city-blade-sign",
                    this.kit.materials.signage,
                    bladeX,
                    bladeY,
                    4.2,
                    frame.axis === "x" ? 0.14 : 0.72,
                    0.62,
                    frame.axis === "x" ? 0.72 : 0.14,
                );
            }
        }
    }

    buildProps(
        root: TransformNode,
        x0: number,
        y0: number,
        plaza: boolean,
        gx: number,
        gy: number,
    ): void {
        const random = mulberry32(hashSeed(hashSeed(this.kit.seed, gx, gy), 0x9f13));
        for (const side of [-1, 1]) {
            for (const along of [30, 80]) {
                const treeX = x0 + side * (CITY_ROAD_HALF_M + 3.3);
                const treeY = y0 + along + (random() - 0.5) * 4;
                this.kit.box(
                    root,
                    "city-planter",
                    this.kit.materials.curb,
                    treeX,
                    treeY,
                    0.2,
                    1.15,
                    0.28,
                    1.15,
                );
                this.props.tree(root, treeX, treeY, 0.88 + random() * 0.26, random);
            }
            for (const along of [30, 80]) {
                const treeX = x0 + along + (random() - 0.5) * 4;
                const treeY = y0 + side * (CITY_ROAD_HALF_M + 3.3);
                this.kit.box(
                    root,
                    "city-planter",
                    this.kit.materials.curb,
                    treeX,
                    treeY,
                    0.2,
                    1.15,
                    0.28,
                    1.15,
                );
                this.props.tree(root, treeX, treeY, 0.82 + random() * 0.24, random);
            }
        }
        if (!plaza) {
            for (const side of [-1, 1]) {
                for (const along of [20]) {
                    this.props.streetlight(
                        root,
                        x0 + side * (CITY_ROAD_HALF_M + 2.2),
                        y0 + along,
                        -side,
                        0,
                    );
                    this.props.streetlight(
                        root,
                        x0 + along,
                        y0 + side * (CITY_ROAD_HALF_M + 2.2),
                        0,
                        -side,
                    );
                }
            }
            const carSlots = [[x0 + CITY_ROAD_HALF_M - 1.7, y0 + 32, Math.PI / 2]] as const;
            for (let index = 0; index < carSlots.length; index += 1) {
                const slot = carSlots[index]!;
                if (index > 0 && random() < 0.45) continue;
                this.props.parkedCar(root, slot[0], slot[1], slot[2], random);
            }
        }
        const state = Math.floor(random() * 3);
        const corner = CITY_ROAD_HALF_M + 1.4;
        if (random() < 0.85) {
            this.props.trafficSignal(root, x0 + corner, y0 + corner, state, Math.PI);
        }
        if (random() < 0.65) {
            this.props.trafficSignal(root, x0 - corner, y0 - corner, (state + 1) % 3, 0);
        }
        if (plaza && this.kit.detail >= 2) this.plaza.buildPlaza(root, x0, y0);
    }
}
