import { TransformNode } from "../babylon";
import type { Mesh } from "../babylon";
import { TRAFFIC_VEHICLE_SIZE, type TrafficVehicleKind } from "../../traffic/CityTrafficSystem";
import type { TrafficKit, VehicleRig } from "./TrafficKit";

export function buildVehicleRig(
    kit: TrafficKit,
    kind: TrafficVehicleKind,
    color: string,
): VehicleRig {
    const size = TRAFFIC_VEHICLE_SIZE[kind];
    const length = size.length;
    const width = size.width;
    const root = new TransformNode(`traffic-vehicle-${kind}`, kit.scene);
    root.parent = kit.root;
    const paint = kit.materials.paint(color);
    const painted: Mesh[] = [];
    const prefix = `traffic-${kind}`;

    if (kind === "truck") {
        const wheelRadius = 0.46;
        const wheelX = width * 0.5 - 0.16;
        painted.push(kit.box(`${prefix}-cargo`, width, 2.05, 5, 0, 1.975, -1.25, paint, root));
        painted.push(kit.box(`${prefix}-cab`, width * 0.9, 1.7, 2.0, 0, 1.63, 2.65, paint, root));
        kit.box(
            `${prefix}-chassis`,
            width * 0.78,
            0.32,
            length - 0.6,
            0,
            0.62,
            0,
            kit.materials.trim,
            root,
        );
        kit.box(
            `${prefix}-bumper`,
            width * 0.98,
            0.26,
            0.2,
            0,
            0.74,
            length * 0.5 + 0.03,
            kit.materials.trim,
            root,
        );
        kit.box(`${prefix}-windshield`, 1.9, 0.62, 0.08, 0, 1.98, 3.67, kit.materials.glass, root);
        kit.box(
            `${prefix}-side-window`,
            width * 0.91,
            0.56,
            1.0,
            0,
            1.98,
            2.98,
            kit.materials.glass,
            root,
        );
        for (const side of [-1, 1]) {
            kit.box(
                `${prefix}-headlight`,
                0.3,
                0.14,
                0.06,
                side * 0.78,
                1.02,
                3.68,
                kit.materials.headlight,
                root,
            );
        }
        const brake = kit.box(
            `${prefix}-brake`,
            width * 0.7,
            0.16,
            0.06,
            0,
            1.0,
            -length * 0.5 + 0.02,
            kit.materials.brakeOff,
            root,
        );
        const wheelPositions: Array<[number, number]> = [
            [-wheelX, 2.7],
            [wheelX, 2.7],
            [-wheelX, -1.9],
            [wheelX, -1.9],
        ];
        for (const [x, z] of wheelPositions) {
            kit.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
            kit.rim(`${prefix}-rim`, wheelRadius * 0.58, x, wheelRadius, z, root);
        }
        return { kind, color, root, painted, brake, braking: false };
    }

    if (kind === "van") {
        const wheelRadius = 0.36;
        const wheelX = width * 0.5 - 0.13;
        const wheelZ = length * 0.5 - 1.0;
        painted.push(
            kit.box(`${prefix}-body`, width * 0.98, 1.48, length - 0.2, 0, 1.08, 0, paint, root),
        );
        painted.push(
            kit.box(`${prefix}-roof`, width * 0.9, 0.08, length - 0.36, 0, 1.86, 0, paint, root),
        );
        kit.box(
            `${prefix}-windows`,
            width + 0.03,
            0.46,
            length * 0.62,
            0,
            1.44,
            0.2,
            kit.materials.glass,
            root,
        );
        const windshield = kit.box(
            `${prefix}-windshield`,
            width * 0.86,
            0.62,
            0.07,
            0,
            1.48,
            length * 0.5 - 0.11,
            kit.materials.glass,
            root,
        );
        windshield.rotation.x = -0.22;
        for (const side of [-1, 1]) {
            kit.box(
                `${prefix}-bumper`,
                width * 0.94,
                0.22,
                0.16,
                0,
                0.44,
                side * (length * 0.5 - 0.05),
                kit.materials.trim,
                root,
            );
            kit.box(
                `${prefix}-headlight`,
                0.3,
                0.14,
                0.06,
                side * (width * 0.5 - 0.36),
                0.85,
                length * 0.5 - 0.08,
                kit.materials.headlight,
                root,
            );
        }
        const brake = kit.box(
            `${prefix}-brake`,
            width * 0.72,
            0.16,
            0.06,
            0,
            1.05,
            -(length * 0.5 - 0.06),
            kit.materials.brakeOff,
            root,
        );
        for (const z of [-wheelZ, wheelZ]) {
            for (const x of [-wheelX, wheelX]) {
                kit.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
                kit.rim(`${prefix}-rim`, wheelRadius * 0.58, x, wheelRadius, z, root);
            }
        }
        return { kind, color, root, painted, brake, braking: false };
    }

    const wheelRadius = 0.32;
    const wheelX = width * 0.5 - 0.12;
    const wheelZ = length * 0.5 - 0.85;
    const cabinLength = length * 0.52;
    const cabinWidth = width * 0.86;
    const cabinHeight = kind === "taxi" ? 0.5 : 0.46;
    const cabinTop = 0.74;
    painted.push(kit.box(`${prefix}-body`, width, 0.48, length - 0.16, 0, 0.5, 0, paint, root));
    kit.frustum(
        `${prefix}-cabin`,
        cabinWidth,
        cabinLength,
        0.76,
        cabinHeight,
        0,
        cabinTop + cabinHeight / 2,
        -0.12,
        kit.materials.glass,
        root,
    );
    painted.push(
        kit.box(
            `${prefix}-roof`,
            cabinWidth * 0.76 + 0.04,
            0.07,
            cabinLength * 0.76 + 0.04,
            0,
            cabinTop + cabinHeight + 0.035,
            -0.12,
            paint,
            root,
        ),
    );
    for (const side of [-1, 1]) {
        kit.box(
            `${prefix}-bumper`,
            width * 0.92,
            0.15,
            0.12,
            0,
            0.32,
            side * (length * 0.5 - 0.02),
            kit.materials.trim,
            root,
        );
        kit.box(
            `${prefix}-headlight`,
            0.26,
            0.1,
            0.06,
            side * (width * 0.5 - 0.34),
            0.6,
            length * 0.5 - 0.04,
            kit.materials.headlight,
            root,
        );
    }
    const brake = kit.box(
        `${prefix}-brake`,
        width * 0.7,
        0.1,
        0.06,
        0,
        0.64,
        -(length * 0.5 - 0.05),
        kit.materials.brakeOff,
        root,
    );
    if (kind === "taxi") {
        kit.box(
            `${prefix}-taxi-sign`,
            0.44,
            0.13,
            0.2,
            0,
            cabinTop + cabinHeight + 0.135,
            -0.12,
            kit.materials.taxiSign,
            root,
        );
    }
    for (const z of [-wheelZ, wheelZ]) {
        for (const x of [-wheelX, wheelX]) {
            kit.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
            kit.rim(`${prefix}-rim`, wheelRadius * 0.58, x, wheelRadius, z, root);
        }
    }
    return { kind, color, root, painted, brake, braking: false };
}
