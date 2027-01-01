import { ThemeKit } from "./ThemeKit";

export class CityBuildingsBuilder {
    constructor(private readonly kit: ThemeKit) {}

    buildBuilding(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const frontage = 9 + random() * 11;
        const depth = 8 + random() * 9;
        const floors =
            3 + Math.floor(random() * 12) + (random() < 0.28 ? 8 + Math.floor(random() * 10) : 0);
        const floorHeight = 3.1 + random() * 0.5;
        const height = floors * floorHeight;
        const inner = road.halfWidthM + 6.4;
        const lateral = side * (inner + depth * 0.5);
        const { base, bottom } = this.kit.footprint(s, frontage, side, inner, depth);
        const walls = [
            this.kit.materials.wallA,
            this.kit.materials.wallB,
            this.kit.materials.wallC,
        ];
        const wall = walls[Math.floor(random() * walls.length)]!;
        const setback = floors >= 4 && random() < 0.4;
        const podiumFloors = setback ? 2 : floors;
        const podiumHeight = podiumFloors * floorHeight;
        const towerFrontage = setback ? frontage * (0.62 + random() * 0.16) : frontage;
        const towerDepth = setback ? depth * (0.66 + random() * 0.16) : depth;
        const towerInset = (depth - towerDepth) * 0.5;

        this.kit.addBox(
            "building-foundation",
            this.kit.materials.foundation,
            s,
            lateral,
            depth + 0.2,
            base - bottom + 1.5,
            frontage + 0.2,
            bottom - 1.5,
        );
        this.kit.addBox("building-wall", wall, s, lateral, depth, podiumHeight, frontage, base);

        let roofTop = base + podiumHeight;
        let roofFrontage = frontage;
        let roofDepth = depth;
        if (setback) {
            this.kit.addBox(
                "building-podium",
                this.kit.materials.roof,
                s,
                lateral,
                depth + 0.3,
                0.3,
                frontage + 0.3,
                base + podiumHeight,
            );
            const towerBase = base + podiumHeight + 0.3;
            const towerHeight = height - podiumHeight;
            this.kit.addBox(
                "building-tower",
                wall,
                s,
                lateral,
                towerDepth,
                towerHeight,
                towerFrontage,
                towerBase,
            );
            roofTop = towerBase + towerHeight;
            roofFrontage = towerFrontage;
            roofDepth = towerDepth;
        }
        this.kit.addBox(
            "building-roof",
            this.kit.materials.roof,
            s,
            lateral,
            roofDepth + 0.6,
            0.32,
            roofFrontage + 0.6,
            roofTop,
        );
        roofTop += 0.32;

        const face = side * (inner - 0.06);
        for (let floor = 1; floor < floors; floor += 1) {
            const towerFloor = setback && floor >= podiumFloors;
            const bandFrontage = towerFloor ? towerFrontage : frontage;
            const floorFace = towerFloor ? side * (inner + towerInset - 0.06) : face;
            const centerY = base + floor * floorHeight + floorHeight * 0.55;
            if (random() < 0.22) {
                this.kit.addBox(
                    "building-window-band",
                    this.kit.materials.window,
                    s,
                    floorFace,
                    0.12,
                    1.25,
                    Math.max(1.5, bandFrontage - 2.4),
                    centerY - 0.625,
                );
            } else {
                const columns = Math.max(1, Math.floor((bandFrontage - 2.4) / 2.6));
                const step = (bandFrontage - 3) / columns;
                for (let column = 0; column < columns; column += 1) {
                    const windowS = s - bandFrontage * 0.5 + 1.5 + (column + 0.5) * step;
                    this.kit.addBox(
                        "building-window",
                        this.kit.materials.window,
                        windowS,
                        floorFace,
                        0.14,
                        1.25,
                        1.15,
                        centerY - 0.625,
                    );
                }
            }
            if (!towerFloor && floor >= 2 && random() < 0.32) {
                const balconyLength = bandFrontage * 0.5;
                this.kit.addBox(
                    "building-balcony",
                    this.kit.materials.curb,
                    s,
                    side * (inner - 0.5),
                    1,
                    0.16,
                    balconyLength,
                    centerY - 0.78,
                );
                this.kit.addBox(
                    "building-balcony-rail",
                    this.kit.materials.fence,
                    s,
                    side * (inner - 0.95),
                    0.08,
                    0.72,
                    balconyLength,
                    centerY - 0.62,
                );
            }
        }

        const glassLength = Math.max(2, frontage * 0.62);
        this.kit.addBox(
            "storefront-glass",
            this.kit.materials.storefrontGlass,
            s,
            face,
            0.16,
            2.5,
            glassLength,
            base,
        );
        this.kit.addBox(
            "building-door",
            this.kit.materials.roof,
            s,
            face,
            0.2,
            2.4,
            Math.min(1.8, glassLength * 0.32),
            base,
        );
        this.kit.addBox(
            "storefront-awning",
            this.kit.materials.awning,
            s,
            side * (inner - 0.55),
            1.1,
            0.2,
            glassLength + 0.4,
            base + 2.75,
        );
        this.kit.addBox(
            "storefront-sign",
            this.kit.materials.signLit,
            s,
            side * (inner - 0.16),
            0.16,
            0.5,
            Math.min(4.2, frontage * 0.42),
            base + 3.1,
        );
        this.kit.addBox(
            "building-blade-sign",
            this.kit.materials.signage,
            s + frontage * 0.32,
            side * (inner - 0.55),
            1,
            0.7,
            0.16,
            base + 3.6,
        );

        this.buildRoofDetails(s, side, lateral, roofFrontage, roofDepth, roofTop, random);
    }

    buildRoofDetails(
        s: number,
        side: number,
        lateral: number,
        frontage: number,
        depth: number,
        top: number,
        random: () => number,
    ): void {
        const roadEdge = lateral - side * (depth * 0.5 - 0.15);
        const backEdge = lateral + side * (depth * 0.5 - 0.15);
        for (const edge of [roadEdge, backEdge]) {
            this.kit.addBox(
                "building-parapet",
                this.kit.materials.curb,
                s,
                edge,
                0.3,
                0.55,
                frontage + 0.6,
                top,
            );
        }
        for (const offset of [-frontage * 0.5, frontage * 0.5]) {
            this.kit.addBox(
                "building-parapet-side",
                this.kit.materials.curb,
                s + offset,
                lateral,
                depth + 0.6,
                0.55,
                0.3,
                top,
            );
        }

        if (random() < 0.45) {
            this.kit.addBox(
                "building-roof-unit",
                this.kit.materials.foundation,
                s + (random() - 0.5) * frontage * 0.4,
                lateral + (random() - 0.5) * depth * 0.4,
                depth * 0.3,
                0.9,
                frontage * 0.25,
                top,
            );
        }
        if (random() < 0.55) {
            const antennaS = s + (random() - 0.5) * frontage * 0.5;
            const antennaLateral = lateral + (random() - 0.5) * depth * 0.4;
            const antennaHeight = 2.5 + random() * 3.5;
            this.kit.addCylinder(
                "building-antenna",
                this.kit.materials.fence,
                antennaS,
                antennaLateral,
                0.12,
                antennaHeight,
                top,
                6,
            );
            this.kit.addBox(
                "building-beacon",
                this.kit.materials.signalRed,
                antennaS,
                antennaLateral,
                0.2,
                0.2,
                0.2,
                top + antennaHeight,
            );
        }
        if (random() < 0.4) {
            const tankS = s + (random() - 0.5) * frontage * 0.4;
            const tankLateral = lateral + (random() - 0.5) * depth * 0.4;
            this.kit.addBox(
                "building-tank-stand",
                this.kit.materials.fence,
                tankS,
                tankLateral,
                1.8,
                0.7,
                1.8,
                top,
            );
            this.kit.addCylinder(
                "building-water-tank",
                this.kit.materials.tank,
                tankS,
                tankLateral,
                2.2,
                2.4,
                top + 0.7,
                10,
            );
            this.kit.place(
                this.kit.materials.coneSource("roof-tank-cone", this.kit.materials.tank, 10),
                tankS,
                tankLateral,
                top + 0.7 + 2.4 + 0.4,
                2.3,
                0.8,
                2.3,
                0,
            );
        }
    }
}
