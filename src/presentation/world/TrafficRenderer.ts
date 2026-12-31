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
    "#7b6a4e",
    "#51606b",
    "#6e4b45",
    "#485a4a",
];
const PED_SKINS = ["#c79e82", "#ad8162", "#d9b598", "#8f684d"];
const PED_TROUSERS = ["#33363c", "#2c3440", "#4a463e", "#3a3f48", "#3f3a33"];
const PED_HAIR = ["#1c1712", "#3a2a1c", "#5a4a38", "#7d776d"];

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
    legLeft: TransformNode;
    legRight: TransformNode;
    shirtMeshes: Mesh[];
    skinMeshes: Mesh[];
    trouserMeshes: Mesh[];
    hairMeshes: Mesh[];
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
    private readonly rimMaterial: StandardMaterial;
    private readonly trim: StandardMaterial;
    private readonly taxiSign: StandardMaterial;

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
        this.rimMaterial = this.createMaterial(
            "traffic-rim",
            Color3.FromHexString("#b9bdc1"),
            0.55,
            48,
        );
        this.trim = this.createMaterial("traffic-trim", Color3.FromHexString("#1b1c1e"), 0.06, 12);
        this.taxiSign = this.emissiveMaterial("traffic-taxi-sign", "#ffcf62", 1.05);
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
                this.applyPedLook(rig, state.id);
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
        return this.paletteMaterial("traffic-shirt", PED_SHIRTS, id);
    }

    private skinTone(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-skin", PED_SKINS, id ^ 0x51ed27);
    }

    private trouserTone(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-trousers", PED_TROUSERS, id ^ 0x2c1b3d);
    }

    private hairTone(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-hair", PED_HAIR, id ^ 0x7a33e1);
    }

    private paletteMaterial(
        prefix: string,
        palette: readonly string[],
        id: number,
    ): StandardMaterial {
        const hex = palette[hashId(id) % palette.length]!;
        const key = `${prefix}-${hex}`;
        let material = this.materials.get(key);
        if (!material) material = this.createMaterial(key, hexColor(hex), 0.03, 12);
        return material;
    }

    private applyPedLook(rig: PedRig, id: number): void {
        const shirt = this.shirt(id);
        const skin = this.skinTone(id);
        const trousers = this.trouserTone(id);
        const hair = this.hairTone(id);
        for (const mesh of rig.shirtMeshes) mesh.material = shirt;
        for (const mesh of rig.skinMeshes) mesh.material = skin;
        for (const mesh of rig.trouserMeshes) mesh.material = trousers;
        for (const mesh of rig.hairMeshes) mesh.material = hair;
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
            { diameter: radius * 2, height: 0.22, tessellation: 10 },
            this.scene,
        );
        mesh.position.set(x, y, z);
        mesh.rotation.z = Math.PI / 2;
        mesh.material = this.rubber;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    private rim(
        name: string,
        radius: number,
        x: number,
        y: number,
        z: number,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            { diameter: radius * 2, height: 0.045, tessellation: 8 },
            this.scene,
        );
        mesh.position.set(x + (x >= 0 ? 1 : -1) * 0.112, y, z);
        mesh.rotation.z = Math.PI / 2;
        mesh.material = this.rimMaterial;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    private frustum(
        name: string,
        bottomWidth: number,
        bottomLength: number,
        topRatio: number,
        height: number,
        x: number,
        y: number,
        z: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            { diameterBottom: 1, diameterTop: topRatio, height: 1, tessellation: 4 },
            this.scene,
        );
        mesh.scaling.set(bottomWidth * Math.SQRT2, height, bottomLength * Math.SQRT2);
        mesh.rotation.y = Math.PI / 4;
        mesh.position.set(x, y, z);
        mesh.material = material;
        mesh.parent = parent;
        mesh.isPickable = false;
        return mesh;
    }

    private cylinder(
        name: string,
        topDiameter: number,
        bottomDiameter: number,
        height: number,
        tessellation: number,
        x: number,
        y: number,
        z: number,
        material: StandardMaterial,
        parent: TransformNode,
    ): Mesh {
        const mesh = CreateCylinder(
            name,
            {
                diameterTop: topDiameter,
                diameterBottom: bottomDiameter,
                height,
                tessellation,
            },
            this.scene,
        );
        mesh.position.set(x, y, z);
        mesh.material = material;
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
        const painted: Mesh[] = [];
        const prefix = `traffic-${kind}`;

        if (kind === "truck") {
            const wheelRadius = 0.46;
            const wheelX = width * 0.5 - 0.16;
            painted.push(this.box(`${prefix}-cargo`, width, 2.05, 5, 0, 1.975, -1.25, paint, root));
            painted.push(
                this.box(`${prefix}-cab`, width * 0.9, 1.7, 2.0, 0, 1.63, 2.65, paint, root),
            );
            this.box(
                `${prefix}-chassis`,
                width * 0.78,
                0.32,
                length - 0.6,
                0,
                0.62,
                0,
                this.trim,
                root,
            );
            this.box(
                `${prefix}-bumper`,
                width * 0.98,
                0.26,
                0.2,
                0,
                0.74,
                length * 0.5 + 0.03,
                this.trim,
                root,
            );
            this.box(`${prefix}-windshield`, 1.9, 0.62, 0.08, 0, 1.98, 3.67, this.glass, root);
            this.box(
                `${prefix}-side-window`,
                width * 0.91,
                0.56,
                1.0,
                0,
                1.98,
                2.98,
                this.glass,
                root,
            );
            for (const side of [-1, 1]) {
                this.box(
                    `${prefix}-headlight`,
                    0.3,
                    0.14,
                    0.06,
                    side * 0.78,
                    1.02,
                    3.68,
                    this.headlight,
                    root,
                );
            }
            const brake = this.box(
                `${prefix}-brake`,
                width * 0.7,
                0.16,
                0.06,
                0,
                1.0,
                -length * 0.5 + 0.02,
                this.brakeOff,
                root,
            );
            const wheelPositions: Array<[number, number]> = [
                [-wheelX, 2.7],
                [wheelX, 2.7],
                [-wheelX, -1.9],
                [wheelX, -1.9],
            ];
            for (const [x, z] of wheelPositions) {
                this.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
                this.rim(`${prefix}-rim`, wheelRadius * 0.58, x, wheelRadius, z, root);
            }
            return { kind, color, root, painted, brake, braking: false };
        }

        if (kind === "van") {
            const wheelRadius = 0.36;
            const wheelX = width * 0.5 - 0.13;
            const wheelZ = length * 0.5 - 1.0;
            painted.push(
                this.box(
                    `${prefix}-body`,
                    width * 0.98,
                    1.48,
                    length - 0.2,
                    0,
                    1.08,
                    0,
                    paint,
                    root,
                ),
            );
            painted.push(
                this.box(
                    `${prefix}-roof`,
                    width * 0.9,
                    0.08,
                    length - 0.36,
                    0,
                    1.86,
                    0,
                    paint,
                    root,
                ),
            );
            this.box(
                `${prefix}-windows`,
                width + 0.03,
                0.46,
                length * 0.62,
                0,
                1.44,
                0.2,
                this.glass,
                root,
            );
            const windshield = this.box(
                `${prefix}-windshield`,
                width * 0.86,
                0.62,
                0.07,
                0,
                1.48,
                length * 0.5 - 0.11,
                this.glass,
                root,
            );
            windshield.rotation.x = -0.22;
            for (const side of [-1, 1]) {
                this.box(
                    `${prefix}-bumper`,
                    width * 0.94,
                    0.22,
                    0.16,
                    0,
                    0.44,
                    side * (length * 0.5 - 0.05),
                    this.trim,
                    root,
                );
                this.box(
                    `${prefix}-headlight`,
                    0.3,
                    0.14,
                    0.06,
                    side * (width * 0.5 - 0.36),
                    0.85,
                    length * 0.5 - 0.08,
                    this.headlight,
                    root,
                );
            }
            const brake = this.box(
                `${prefix}-brake`,
                width * 0.72,
                0.16,
                0.06,
                0,
                1.05,
                -(length * 0.5 - 0.06),
                this.brakeOff,
                root,
            );
            for (const z of [-wheelZ, wheelZ]) {
                for (const x of [-wheelX, wheelX]) {
                    this.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
                    this.rim(`${prefix}-rim`, wheelRadius * 0.58, x, wheelRadius, z, root);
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
        painted.push(
            this.box(`${prefix}-body`, width, 0.48, length - 0.16, 0, 0.5, 0, paint, root),
        );
        this.frustum(
            `${prefix}-cabin`,
            cabinWidth,
            cabinLength,
            0.76,
            cabinHeight,
            0,
            cabinTop + cabinHeight / 2,
            -0.12,
            this.glass,
            root,
        );
        painted.push(
            this.box(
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
            this.box(
                `${prefix}-bumper`,
                width * 0.92,
                0.15,
                0.12,
                0,
                0.32,
                side * (length * 0.5 - 0.02),
                this.trim,
                root,
            );
            this.box(
                `${prefix}-headlight`,
                0.26,
                0.1,
                0.06,
                side * (width * 0.5 - 0.34),
                0.6,
                length * 0.5 - 0.04,
                this.headlight,
                root,
            );
        }
        const brake = this.box(
            `${prefix}-brake`,
            width * 0.7,
            0.1,
            0.06,
            0,
            0.64,
            -(length * 0.5 - 0.05),
            this.brakeOff,
            root,
        );
        if (kind === "taxi") {
            this.box(
                `${prefix}-taxi-sign`,
                0.44,
                0.13,
                0.2,
                0,
                cabinTop + cabinHeight + 0.135,
                -0.12,
                this.taxiSign,
                root,
            );
        }
        for (const z of [-wheelZ, wheelZ]) {
            for (const x of [-wheelX, wheelX]) {
                this.wheel(`${prefix}-wheel`, wheelRadius, x, wheelRadius, z, root);
                this.rim(`${prefix}-rim`, wheelRadius * 0.58, x, wheelRadius, z, root);
            }
        }
        return { kind, color, root, painted, brake, braking: false };
    }

    private buildPedRig(kind: PedestrianKind, id: number): PedRig {
        const root = new TransformNode(`traffic-ped-${kind}`, this.scene);
        root.parent = this.root;
        const shirtMeshes: Mesh[] = [];
        const skinMeshes: Mesh[] = [];
        const trouserMeshes: Mesh[] = [];
        const hairMeshes: Mesh[] = [];
        const legLeft = new TransformNode("traffic-ped-hip", this.scene);
        legLeft.parent = root;
        legLeft.position.set(-0.095, 0.66, 0);
        const legRight = new TransformNode("traffic-ped-hip", this.scene);
        legRight.parent = root;
        legRight.position.set(0.095, 0.66, 0);
        for (const pivot of [legLeft, legRight]) {
            const leg = this.cylinder(
                "traffic-ped-leg",
                0.16,
                0.125,
                0.68,
                6,
                0,
                -0.34,
                0,
                this.rubber,
                pivot,
            );
            trouserMeshes.push(leg);
            this.box("traffic-ped-shoe", 0.14, 0.07, 0.23, 0, -0.645, 0.05, this.rubber, pivot);
        }
        const body = this.cylinder(
            "traffic-ped-body",
            0.35,
            0.41,
            0.58,
            8,
            0,
            0.98,
            0,
            this.rubber,
            root,
        );
        body.scaling.z = 0.64;
        shirtMeshes.push(body);
        for (const side of [-1, 1]) {
            const arm = this.cylinder(
                "traffic-ped-arm",
                0.11,
                0.09,
                0.52,
                6,
                side * 0.245,
                0.97,
                0,
                this.rubber,
                root,
            );
            arm.rotation.z = side * 0.09;
            shirtMeshes.push(arm);
        }
        const head = CreateSphere("traffic-ped-head", { diameter: 0.235, segments: 8 }, this.scene);
        head.position.set(0, 1.42, 0);
        head.material = this.rubber;
        head.parent = root;
        head.isPickable = false;
        skinMeshes.push(head);
        const hair = CreateSphere("traffic-ped-hair", { diameter: 0.255, segments: 8 }, this.scene);
        hair.position.set(0, 1.47, -0.012);
        hair.scaling.set(1, 0.56, 1);
        hair.material = this.rubber;
        hair.parent = root;
        hair.isPickable = false;
        hairMeshes.push(hair);
        root.scaling.y = PED_HEIGHT[kind] / PED_BASE_HEIGHT_M;
        const rig: PedRig = {
            root,
            body,
            legLeft,
            legRight,
            shirtMeshes,
            skinMeshes,
            trouserMeshes,
            hairMeshes,
            phase: 0,
            kind,
        };
        this.applyPedLook(rig, id);
        return rig;
    }
}
