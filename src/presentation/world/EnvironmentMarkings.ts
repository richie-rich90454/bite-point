import { Color3, CreateGround, CreateLines, PBRMaterial } from "../babylon";
import type { Scene } from "../babylon";
import { createShoulderMaterial } from "../RoadMaterial";
import type { RoadContactProvider } from "../../simulation/road/RoadContactProvider";
import { simToBabylon } from "./EnvironmentUtil";

export function buildEnvironmentShoulders(scene: Scene): void {
    for (const y of [-16.5, 16.5]) {
        const width = 2.6;
        const length = 72;
        const strip = CreateGround(
            `training-shoulder-${y}`,
            { width, height: length, subdivisionsX: 1, subdivisionsY: 1 },
            scene,
        );
        strip.position = simToBabylon(60, y, 0.018);
        strip.material = createShoulderMaterial(
            scene,
            `training-shoulder-material-${y}`,
            width,
            length,
        );
        strip.receiveShadows = true;
        strip.isPickable = false;
    }
}

export function buildEnvironmentMarkings(scene: Scene, road: RoadContactProvider): void {
    const white = new Color3(0.88, 0.87, 0.8);
    const faded = new Color3(0.62, 0.62, 0.58);

    const addLine = (points: Array<[number, number]>, color = white, alpha = 0.9): void => {
        const vectors = points.map(([x, y]) => simToBabylon(x, y, road.heightAt(x, y) + 0.025));
        const line = CreateLines("marking", { points: vectors }, scene);
        line.color = color;
        line.alpha = alpha;
        line.isPickable = false;
    };

    for (let bay = 0; bay < 3; bay += 1) {
        const x0 = -11 + bay * 3.4;
        const x1 = x0 + 3.1;
        addLine([
            [x0, 27.6],
            [x1, 27.6],
            [x1, 32.4],
            [x0, 32.4],
            [x0, 27.6],
        ]);
        addLine(
            [
                [x0 + 1.55, 32.1],
                [x0 + 1.55, 33.7],
            ],
            faded,
            0.7,
        );
    }

    addLine([
        [-32, -12.2],
        [18, -12.2],
    ]);
    addLine([
        [-32, -3.8],
        [18, -3.8],
    ]);
    addLine([
        [-32, -8],
        [24, -8],
    ]);

    for (let x = -28; x < 16; x += 6) {
        addLine(
            [
                [x, 0.1],
                [x + 3, 0.1],
            ],
            faded,
            0.75,
        );
    }

    for (const [centerY, halfWidth] of [
        [-9.5, 5.6],
        [9.5, 5.6],
    ] as const) {
        for (const offset of [-halfWidth, halfWidth]) {
            const points: Array<[number, number]> = [];
            for (let x = 24; x <= 96; x += 2) points.push([x, centerY + offset]);
            addLine(points, white, 0.55);
        }
    }

    for (let x = 30; x < 70; x += 8) {
        addLine(
            [
                [x, -9.5],
                [x + 3.5, -9.5],
            ],
            faded,
            0.5,
        );
        addLine(
            [
                [x, 9.5],
                [x + 3.5, 9.5],
            ],
            faded,
            0.5,
        );
    }

    addLine(
        [
            [-30, 24.2],
            [18, 24.2],
            [18, 39.8],
            [-30, 39.8],
            [-30, 24.2],
        ],
        new Color3(0.42, 0.48, 0.55),
        0.8,
    );

    const skidPadCenter = [-4, 8] as const;
    for (const radius of [8, 10]) {
        const points: Array<[number, number]> = [];
        for (let index = 0; index <= 48; index += 1) {
            const angle = (index / 48) * Math.PI * 2;
            points.push([
                skidPadCenter[0] + Math.cos(angle) * radius,
                skidPadCenter[1] + Math.sin(angle) * radius,
            ]);
        }
        addLine(points, faded, 0.55);
    }

    for (let stripe = 0; stripe < 5; stripe += 1) {
        addLine(
            [
                [13 + stripe * 0.8, -6.5],
                [13 + stripe * 0.8, -2.5],
            ],
            white,
            0.8,
        );
    }
    addLine(
        [
            [12.5, -6.7],
            [17.7, -6.7],
        ],
        white,
        0.9,
    );
    addLine(
        [
            [12.5, -2.3],
            [17.7, -2.3],
        ],
        white,
        0.9,
    );
}

export function buildEnvironmentWetPad(scene: Scene): void {
    const wet = CreateGround("wet-pad", { width: 16, height: 48 }, scene);
    wet.position = simToBabylon(-6, 32, 0.012);
    const material = new PBRMaterial("wet-material", scene);
    material.albedoColor = new Color3(0.08, 0.1, 0.12);
    material.metallic = 0.25;
    material.roughness = 0.13;
    material.alpha = 0.58;
    wet.material = material;
    wet.isPickable = false;
    wet.receiveShadows = true;
}
