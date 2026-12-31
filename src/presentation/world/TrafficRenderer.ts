import {
    Color3,
    CreateBox,
    CreateCylinder,
    CreateSphere,
    Mesh,
    Scene,
    StandardMaterial,
    TransformNode,
} from "../babylon";
import {
    TRAFFIC_VEHICLE_SIZE,
    type TrafficVehicleKind,
    type TrafficVehicleState,
} from "../../traffic/CityTrafficSystem";
import type { PedestrianKind, PedestrianState } from "../../traffic/PedestrianSystem";

const VEHICLE_CULL_M = 260;
const PED_CULL_M = 200;
const ROAD_Y = 0.04;
const SIDEWALK_Y = 0.07;
const PED_BASE_HEIGHT_M = 1.56;
const PED_HEIGHT: Record<PedestrianKind, number> = { adult: 1.75, senior: 1.6, child: 1.15 };
const PED_BOB_SPEED = 2.6;
const PED_SHIRTS = [
    "#5b6470",
    "#7a4a3a",
    "#3f5a4c",
    "#8a8272",
    "#4a4f66",
    "#6b5a73",
    "#9a9184",
    "#3d4a52",
];
const SKIN = "#c79e82";
const TROUSERS = "#33363c";

interface VehicleRig {
    kind: TrafficVehicleKind;
    color: string;
    root: TransformNode;
    painted: Mesh[];
    brake: Mesh;
    braking: boolean;
}

interface PedRig {
    root: TransformNode;
    body: Mesh;
    legLeft: Mesh;
    legRight: Mesh;
    phase: number;
    kind: PedestrianKind;
}

function hexColor(hex: string): Color3 {
    return Color3.FromHexString(hex);
}

function hashId(id: number): number {
    let value = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b);
    value ^= value >>> 13;
    return value >>> 0;
}

/**
 * Babylon presentation layer for CityTrafficSystem and PedestrianSystem.
 * Builds cheap box/cylinder rigs on first use, pools them by agent id, and hides
 * agents that are missing from the state lists or beyond the cull radius.
 * World mapping matches VehicleRenderer: sim (x, y) -> babylon (x = y, z = x),
 * local +z is the forward axis and rotation.y is the sim heading.
 */
export class TrafficRenderer {
    private readonly root: TransformNode;
    private readonly vehicleRigs = new Map<number, VehicleRig>();
    private readonly pedRigs = new Map<number, PedRig>();
    private readonly freeVehicles: Record<TrafficVehicleKind, VehicleRig[]>;
    private readonly freePeds: PedRig[] = [];
    private readonly seenVehicles = new Set<number>();
    private readonly seenPeds = new Set<number>();
    private readonly materials = new Map<string, StandardMaterial>();
    private readonly glass: StandardMaterial;
    private readonly rubber: StandardMaterial;
    private readonly headlight: StandardMaterial;
    private readonly brakeOn: StandardMaterial;
    private readonly brakeOff: StandardMaterial;
    private readonly skin: StandardMaterial;
    private readonly trousers: StandardMaterial;

    constructor(private readonly scene: Scene) {
        this.root = new TransformNode("traffic-root", scene);
        this.glass = this.createMaterial(
            "traffic-glass",
            Color3.FromHexString("#10161c"),
            0.02,
            90,
        );
        this.glass.specularColor = new Color3(0.45, 0.5, 0.55);
        this.rubber = this.createMaterial(
            "traffic-rubber",
            Color3.FromHexString("#141517"),
            0.01,
            8,
        );
        this.headlight = this.emissiveMaterial("traffic-headlight", "#fff0cf", 1.6);
        this.brakeOn = this.emissiveMaterial("traffic-brake-on", "#ff2a1c", 2.2);
        this.brakeOff = this.emissiveMaterial("traffic-brake-off", "#4a0d0a", 0.25);
        this.skin = this.createMaterial("traffic-skin", hexColor(SKIN), 0.04, 16);
        this.trousers = this.createMaterial("traffic-trousers", hexColor(TROUSERS), 0.02, 8);
        this.freeVehicles = { sedan: [], van: [], taxi: [], truck: [] };
    }

    update(
        vehicles: readonly TrafficVehicleState[],
        pedestrians: readonly PedestrianState[],
        playerPosition: { x: number; y: number } | null,
        dt: number,
    ): void {
        if (!this.root.isEnabled()) return;
        const px = playerPosition && Number.isFinite(playerPosition.x) ? playerPosition.x : 0;
        const py = playerPosition && Number.isFinite(playerPosition.y) ? playerPosition.y : 0;
        const step = dt > 0 && Number.isFinite(dt) ? dt : 0;

        this.seenVehicles.clear();
        for (const state of vehicles) this.syncVehicle(state, px, py);
        for (const [id, rig] of this.vehicleRigs) {
            if (this.seenVehicles.has(id)) continue;
            this.vehicleRigs.delete(id);
            rig.root.setEnabled(false);
            this.freeVehicles[rig.kind].push(rig);
        }

        this.seenPeds.clear();
        for (const state of pedestrians) this.syncPedestrian(state, px, py, step);
        for (const [id, rig] of this.pedRigs) {
            if (this.seenPeds.has(id)) continue;
            this.pedRigs.delete(id);
            rig.root.setEnabled(false);
            this.freePeds.push(rig);
        }
    }

    setEnabled(enabled: boolean): void {
        this.root.setEnabled(enabled);
    }

    dispose(): void {
        this.vehicleRigs.clear();
        this.pedRigs.clear();
        this.freeVehicles.sedan.length = 0;
        this.freeVehicles.van.length = 0;
        this.freeVehicles.taxi.length = 0;
        this.freeVehicles.truck.length = 0;
        this.freePeds.length = 0;
        this.root.dispose();
        for (const material of this.materials.values()) material.dispose();
        this.materials.clear();
    }

    private syncVehicle(state: TrafficVehicleState, px: number, py: number): void {
        this.seenVehicles.add(state.id);
        let rig = this.vehicleRigs.get(state.id);
        if (rig && rig.kind !== state.kind) {
            this.vehicleRigs.delete(state.id);
            rig.root.setEnabled(false);
            this.freeVehicles[rig.kind].push(rig);
            rig = undefined;
        }
        if (!rig) {
            rig =
                this.freeVehicles[state.kind].pop() ??
                this.buildVehicleRig(state.kind, state.color);
            if (rig.color !== state.color) {
                rig.color = state.color;
                const paint = this.paint(state.color);
                for (const mesh of rig.painted) mesh.material = paint;
            }
            this.vehicleRigs.set(state.id, rig);
        }
        const dx = state.x - px;
        const dy = state.y - py;
        const visible = dx * dx + dy * dy <= VEHICLE_CULL_M * VEHICLE_CULL_M;
        rig.root.setEnabled(visible);
        if (!visible) return;
        rig.root.position.set(state.y, ROAD_Y, state.x);
        rig.root.rotation.y = state.heading;
        if (rig.braking !== state.braking) {
            rig.braking = state.braking;
            rig.brake.material = state.braking ? this.brakeOn : this.brakeOff;
        }
    }

    private syncPedestrian(state: PedestrianState, px: number, py: number, dt: number): void {
        this.seenPeds.add(state.id);
        let rig = this.pedRigs.get(state.id);
        if (rig && rig.kind !== state.kind) {
            this.pedRigs.delete(state.id);
            rig.root.setEnabled(false);
            this.freePeds.push(rig);
            rig = undefined;
        }
        if (!rig) {
            const pooled = this.freePeds.pop();
            if (pooled) {
                rig = pooled;
                rig.body.material = this.shirt(state.id);
            } else {
                rig = this.buildPedRig(state.kind, state.id);
            }
            rig.kind = state.kind;
            rig.root.scaling.y = PED_HEIGHT[state.kind] / PED_BASE_HEIGHT_M;
            this.pedRigs.set(state.id, rig);
        }
        const dx = state.x - px;
        const dy = state.y - py;
        const visible = dx * dx + dy * dy <= PED_CULL_M * PED_CULL_M;
        rig.root.setEnabled(visible);
        if (!visible) return;
        rig.root.position.set(state.y, SIDEWALK_Y, state.x);
        rig.root.rotation.y = state.heading;
        rig.phase += state.speed * dt * PED_BOB_SPEED;
        const stride = state.speed > 0.05 ? Math.sin(rig.phase) : 0;
        const bob = state.speed > 0.05 ? Math.abs(Math.sin(rig.phase)) * 0.025 : 0;
        rig.root.position.y = SIDEWALK_Y + bob;
        rig.legLeft.rotation.x = stride * 0.45;
        rig.legRight.rotation.x = -stride * 0.45;
        rig.body.rotation.z = stride * 0.035;
    }

    private paint(hex: string): StandardMaterial {
        const key = `traffic-paint-${hex}`;
        let material = this.materials.get(key);
        if (!material) {
            material = this.createMaterial(key, hexColor(hex), 0.04, 56);
            material.specularColor = new Color3(0.22, 0.23, 0.26);
        }
        return material;
    }

    private shirt(id: number): StandardMaterial {
        const hex = PED_SHIRTS[hashId(id) % PED_SHIRTS.length]!;
        const key = `traffic-shirt-${hex}`;
        let material = this.materials.get(key);
        if (!material) material = this.createMaterial(key, hexColor(hex), 0.02, 8);
        return material;
    }

    private createMaterial(
        name: string,
        color: Color3,
        specular: number,
        specularPower: number,
    ): StandardMaterial {
        const material = new StandardMaterial(name, this.scene);
        material.diffuseColor = color;
        material.specularColor = new Color3(specular, specular, specular);
        material.specularPower = specularPower;
        this.materials.set(name, material);
        return material;
    }

    private emissiveMaterial(name: string, hex: string, intensity: number): StandardMaterial {
        const material = new StandardMaterial(name, this.scene);
        const color = Color3.FromHexString(hex);
        material.diffuseColor = new Color3(0.02, 0.02, 0.02);
        material.emissiveColor = color.scale(intensity);
        material.specularColor = new Color3(0, 0, 0);
        material.disableLighting = true;
        this.materials.set(name, material);
        return material;
    }

    private box(
        name: string,
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateBox(name, { width: w, height: h, depth: d }, this.scene);
        mesh.position.set(x, y, z);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    private wheel(
        name: string,
        radius: number,
        x: number,
        y: number,
        z: number,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            { diameter: radius * 2, height: 0.22, tessellation: 8 },
            this.scene,
        );
        mesh.position.set(x, y, z);
        mesh.rotation.z = Math.PI / 2;
        mesh.material = this.rubber;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    private buildVehicleRig(kind: TrafficVehicleKind, color: string): VehicleRig {
        const size = TRAFFIC_VEHICLE_SIZE[kind];
        const length = size.length;
        const width = size.width;
        const root = new TransformNode(`traffic-vehicle-${kind}`, this.scene);
        root.parent = this.root;
        const paint = this.paint(color);
        const prefix = `traffic-${kind}`;

        let wheelRadius = 0.32;
        let bodyHeight = 0.52;
        let bodyBottom = 0.24;
        let bodyLength = length - 0.2;
        let cabinWidth = width * 0.84;
        let cabinHeight = 0.5;
        let cabinLength = length * 0.5;
        let cabinZ = -0.1;
        let lightY = 0.62;
        let wheelZ = length * 0.5 - 0.85;
        let wheelX = width * 0.5 - 0.1;

        if (kind === "van") {
            wheelRadius = 0.36;
            bodyHeight = 0.95;
            bodyBottom = 0.3;
            cabinWidth = width * 0.94;
            cabinHeight = 0.85;
            cabinLength = length * 0.72;
            cabinZ = -0.4;
            lightY = 0.88;
            wheelZ = length * 0.5 - 1.0;
        } else if (kind === "truck") {
            wheelRadius = 0.46;
            bodyHeight = 0.5;
            bodyBottom = 0.62;
            bodyLength = length;
            cabinWidth = width;
            cabinHeight = 1.75;
            cabinLength = 2.0;
            cabinZ = length * 0.5 - 1.0;
            lightY = 1.0;
            wheelZ = length * 0.5 - 1.3;
            wheelX = width * 0.5 - 0.15;
        } else if (kind === "taxi") {
            cabinHeight = 0.55;
            lightY = 0.64;
        }

        const painted: Mesh[] = [];
        painted.push(
            this.box(
                `${prefix}-body`,
                width,
                bodyHeight,
                bodyLength,
                0,
                bodyBottom + bodyHeight / 2,
                0,
                paint,
                root,
            ),
        );
        const cabinTop = bodyBottom + bodyHeight;
        if (kind === "truck") {
            // Cargo box behind the cab.
            const cargoHeight = 2.3;
            painted.push(
                this.box(
                    `${prefix}-cargo`,
                    width,
                    cargoHeight,
                    length - cabinLength - 0.4,
                    0,
                    bodyBottom + 0.1 + cargoHeight / 2,
                    -(cabinLength + 0.4) / 2,
                    paint,
                    root,
                ),
            );
            painted.push(
                this.box(
                    `${prefix}-cab`,
                    cabinWidth,
                    cabinHeight,
                    cabinLength,
                    0,
                    bodyBottom + 0.1 + cabinHeight / 2,
                    cabinZ,
                    paint,
                    root,
                ),
            );
        } else {
            this.box(
                `${prefix}-cabin`,
                cabinWidth,
                cabinHeight,
                cabinLength,
                0,
                cabinTop + cabinHeight / 2 - 0.02,
                cabinZ,
                this.glass,
                root,
            );
        }

        const frontZ = length * 0.5 - 0.02;
        const rearZ = -(length * 0.5 - 0.02);
        this.box(
            `${prefix}-headlight`,
            width * 0.72,
            0.1,
            0.07,
            0,
            lightY,
            frontZ,
            this.headlight,
            root,
        );
        const brake = this.box(
            `${prefix}-brake`,
            width * 0.78,
            0.11,
            0.07,
            0,
            lightY + (kind === "truck" ? 0.5 : 0.02),
            rearZ,
            this.brakeOff,
            root,
        );

        const wheelPositions: Array<[number, number]> = [
            [-wheelX, wheelZ],
            [wheelX, wheelZ],
            [-wheelX, -wheelZ],
            [wheelX, -wheelZ],
        ];
        for (const [x, z] of wheelPositions) {
            this.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
        }

        return { kind, color, root, painted, brake, braking: false };
    }

    private buildPedRig(kind: PedestrianKind, id: number): PedRig {
        const root = new TransformNode(`traffic-ped-${kind}`, this.scene);
        root.parent = this.root;
        const shirt = this.shirt(id);
        const legLeft = this.box(
            "traffic-ped-leg",
            0.13,
            0.64,
            0.14,
            -0.09,
            0.32,
            0,
            this.trousers,
            root,
        );
        const legRight = this.box(
            "traffic-ped-leg",
            0.13,
            0.64,
            0.14,
            0.09,
            0.32,
            0,
            this.trousers,
            root,
        );
        const body = this.box("traffic-ped-body", 0.38, 0.66, 0.24, 0, 0.97, 0, shirt, root);
        this.box("traffic-ped-arm", 0.09, 0.56, 0.12, -0.24, 0.94, 0, shirt, root);
        this.box("traffic-ped-arm", 0.09, 0.56, 0.12, 0.24, 0.94, 0, shirt, root);
        const head = CreateSphere("traffic-ped-head", { diameter: 0.25, segments: 6 }, this.scene);
        head.position.set(0, 1.46, 0);
        head.material = this.skin;
        head.parent = root;
        head.isPickable = false;
        root.scaling.y = PED_HEIGHT[kind] / PED_BASE_HEIGHT_M;
        return { root, body, legLeft, legRight, phase: 0, kind };
    }
}
