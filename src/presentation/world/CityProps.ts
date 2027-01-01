import type { PBRMaterial, TransformNode } from "../babylon";
import type { CityKit } from "./CityKit";
export class CityPropsBuilder {
    constructor(private readonly kit: CityKit) {}

    tree(root: TransformNode, x: number, y: number, scale: number, random: () => number): void {
        const total = (4.8 + random() * 1.5) * scale;
        const trunkHeight = total * (0.34 + random() * 0.06);
        const canopyHeight = total - trunkHeight * 0.55;
        const canopyWidth = (1.9 + random() * 0.7) * scale;
        const trunkGirth = (0.62 + random() * 0.22) * scale;
        this.kit.place(
            root,
            this.kit.materials.treeTrunk,
            x,
            y,
            trunkHeight * 0.5,
            trunkGirth,
            trunkHeight / 5,
            trunkGirth,
            random() * Math.PI * 2,
        );
        if (this.kit.detail >= 1) {
            for (let branch = 0; branch < 2; branch += 1) {
                const yaw = random() * Math.PI * 2;
                const tilt = 0.55 + random() * 0.35;
                const length = canopyHeight * (0.3 + random() * 0.12);
                const reach = Math.sin(tilt) * length * 0.5;
                this.kit.place(
                    root,
                    this.kit.materials.treeTrunk,
                    x - Math.sin(yaw) * reach,
                    y + Math.cos(yaw) * reach,
                    trunkHeight * 0.92 + Math.cos(tilt) * length * 0.5,
                    0.2,
                    length / 5,
                    0.2,
                    yaw,
                    0,
                    -tilt,
                );
            }
        }
        const lobes = [
            {
                material: this.kit.materials.treeCanopy,
                angle: 0,
                reach: 0,
                up: 0.44,
                size: 1,
                lift: 0.5,
            },
            {
                material: this.kit.materials.treeCanopyDark,
                angle: random() * Math.PI * 2,
                reach: 0.36,
                up: 0.34,
                size: 0.68,
                lift: 0,
            },
            {
                material: this.kit.materials.treeCanopyLight,
                angle: 0,
                reach: 0.32,
                up: 0.38,
                size: 0.64,
                lift: 0,
            },
        ];
        for (let index = 0; index < lobes.length; index += 1) {
            const lobe = lobes[index]!;
            const angle =
                index === 2 ? lobes[1]!.angle + Math.PI + (random() - 0.5) * 0.8 : lobe.angle;
            const reach = lobe.reach * canopyWidth;
            const size = canopyWidth * lobe.size * (0.88 + random() * 0.24);
            const height = canopyHeight * (0.62 + lobe.lift * 0.16) * lobe.size;
            this.kit.place(
                root,
                lobe.material,
                x + Math.cos(angle) * reach,
                y + Math.sin(angle) * reach,
                trunkHeight + canopyHeight * lobe.up,
                size,
                height,
                size * (0.85 + random() * 0.25),
                random() * Math.PI * 2,
            );
        }
    }

    streetlight(root: TransformNode, x: number, y: number, armX: number, armY: number): void {
        this.kit.place(
            root,
            this.kit.materials.cylinderSource("city-light-post", this.kit.materials.fence, 8),
            x,
            y,
            3.7,
            0.17,
            7.4,
            0.17,
        );
        this.kit.box(root, "city-light-base", this.kit.materials.curb, x, y, 0.3, 0.42, 0.6, 0.42);
        this.kit.box(
            root,
            "city-light-arm",
            this.kit.materials.fence,
            x + armX * 0.95,
            y + armY * 0.95,
            6.95,
            armX !== 0 ? 1.9 : 0.12,
            0.12,
            armY !== 0 ? 1.9 : 0.12,
        );
        this.kit.box(
            root,
            "city-light-head",
            this.kit.materials.tunnelLamp,
            x + armX * 1.8,
            y + armY * 1.8,
            6.88,
            armX !== 0 ? 0.62 : 0.34,
            0.16,
            armY !== 0 ? 0.62 : 0.34,
        );
    }

    parkedCar(
        root: TransformNode,
        x: number,
        y: number,
        heading: number,
        random: () => number,
    ): void {
        const bodies = [
            this.kit.materials.carBodyA,
            this.kit.materials.carBodyB,
            this.kit.materials.carBodyC,
        ];
        const body = bodies[Math.floor(random() * bodies.length)]!;
        const van = random() < 0.28;
        const length = van ? 5.0 : 4.3;
        const bodyHeight = van ? 0.95 : 0.6;
        const bodyCenter = van ? 0.78 : 0.62;
        const cabinHeight = van ? 0.62 : 0.5;
        const cabinCenter = van ? 1.52 : 1.12;
        const cabinLength = van ? 3.1 : 2.2;
        const cabinOffset = van ? -0.55 : -0.2;
        const wheelRadius = 0.34;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const part = (
            key: string,
            material: PBRMaterial,
            along: number,
            across: number,
            height: number,
            widthX: number,
            heightY: number,
            widthY: number,
        ): void => {
            this.kit.box(
                root,
                key,
                material,
                x + cos * along - sin * across,
                y + sin * along + cos * across,
                height,
                widthX,
                heightY,
                widthY,
                heading,
            );
        };
        for (const along of [-length * 0.31, length * 0.31]) {
            for (const across of [-0.78, 0.78]) {
                part(
                    "city-car-wheel",
                    this.kit.materials.roof,
                    along,
                    across,
                    wheelRadius,
                    0.62,
                    0.56,
                    0.14,
                );
            }
        }
        part("city-car-body", body, 0, 0, bodyCenter, length, bodyHeight, 1.82);
        part(
            "city-car-cabin",
            this.kit.materials.storefrontGlass,
            cabinOffset,
            0,
            cabinCenter,
            cabinLength,
            cabinHeight,
            1.6,
        );
        part(
            "city-car-roof",
            body,
            cabinOffset,
            0,
            cabinCenter + cabinHeight * 0.5 + 0.04,
            cabinLength * 0.92,
            0.1,
            1.5,
        );
        part(
            "city-car-headlight",
            this.kit.materials.tunnelLamp,
            length * 0.49,
            0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.12,
            0.16,
            0.3,
        );
        part(
            "city-car-headlight",
            this.kit.materials.tunnelLamp,
            length * 0.49,
            -0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.12,
            0.16,
            0.3,
        );
        part(
            "city-car-taillight",
            this.kit.materials.signalRed,
            -length * 0.49,
            0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.1,
            0.14,
            0.28,
        );
        part(
            "city-car-taillight",
            this.kit.materials.signalRed,
            -length * 0.49,
            -0.56,
            bodyCenter + (van ? 0.1 : 0),
            0.1,
            0.14,
            0.28,
        );
    }

    trafficSignal(root: TransformNode, x: number, y: number, state: number, heading = 0): void {
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const at = (along: number, across: number): [number, number] => [
            x + cos * along - sin * across,
            y + sin * along + cos * across,
        ];
        const [postX, postY] = at(0, 0);
        this.kit.place(
            root,
            this.kit.materials.cylinderSource("city-signal-post", this.kit.materials.fence, 8),
            postX,
            postY,
            3.05,
            0.19,
            6.1,
            0.19,
        );
        this.kit.box(
            root,
            "city-signal-base",
            this.kit.materials.curb,
            postX,
            postY,
            0.25,
            0.4,
            0.5,
            0.4,
        );
        const [armX, armY] = at(2.15, 0);
        this.kit.box(
            root,
            "city-signal-arm",
            this.kit.materials.fence,
            armX,
            armY,
            5.72,
            4.3,
            0.13,
            0.13,
            heading,
        );
        const [boxX, boxY] = at(4.05, 0);
        this.kit.box(
            root,
            "city-signal-housing",
            this.kit.materials.roof,
            boxX,
            boxY,
            5.2,
            0.42,
            1.22,
            0.5,
            heading,
        );
        const lamps: Array<[number, PBRMaterial]> = [
            [5.62, this.kit.materials.signalRed],
            [5.2, this.kit.materials.signalAmber],
            [4.78, this.kit.materials.signalGreen],
        ];
        for (let index = 0; index < lamps.length; index += 1) {
            const [lampY, material] = lamps[index]!;
            const lit = index === state;
            const along = lit ? 4.25 : 4.22;
            const [sx, sy] = at(along, 0.16);
            const [sx2, sy2] = at(along, -0.16);
            this.kit.box(
                root,
                "city-signal-lamp",
                lit ? material : this.kit.materials.roof,
                sx,
                sy,
                lampY,
                0.07,
                0.28,
                0.25,
                heading,
            );
            this.kit.box(
                root,
                "city-signal-lamp",
                lit ? material : this.kit.materials.roof,
                sx2,
                sy2,
                lampY,
                0.07,
                0.28,
                0.25,
                heading,
            );
        }
        const [pedX, pedY] = at(0.26, 0);
        this.kit.box(
            root,
            "city-ped-signal",
            this.kit.materials.roof,
            pedX,
            pedY,
            2.65,
            0.16,
            0.42,
            0.32,
            heading,
        );
        const [pedLitX, pedLitY] = at(0.35, 0);
        this.kit.box(
            root,
            "city-ped-lamp",
            state === 2 ? this.kit.materials.signalGreen : this.kit.materials.signalRed,
            pedLitX,
            pedLitY,
            2.65,
            0.06,
            0.28,
            0.22,
            heading,
        );
    }
}
