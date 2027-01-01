import { Scene, TransformNode } from "../babylon";
import type { TrafficVehicleKind, TrafficVehicleState } from "../../traffic/CityTrafficSystem";
import type { PedestrianState } from "../../traffic/PedestrianSystem";
import {
    TrafficKit,
    PED_BASE_HEIGHT_M,
    PED_BOB_SPEED,
    PED_CULL_M,
    PED_HEIGHT,
    ROAD_Y,
    SIDEWALK_Y,
    VEHICLE_CULL_M,
    type PedRig,
    type VehicleRig,
} from "./TrafficKit";
import { TrafficMaterials } from "./TrafficMaterials";
import { buildPedRig } from "./TrafficPedRigs";
import { buildVehicleRig } from "./TrafficVehicleRigs";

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
    private readonly materials: TrafficMaterials;
    private readonly kit: TrafficKit;

    constructor(scene: Scene) {
        this.root = new TransformNode("traffic-root", scene);
        this.materials = new TrafficMaterials(scene);
        this.kit = new TrafficKit(scene, this.root, this.materials);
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
        this.materials.dispose();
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
                buildVehicleRig(this.kit, state.kind, state.color);
            if (rig.color !== state.color) {
                rig.color = state.color;
                const paint = this.materials.paint(state.color);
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
            rig.brake.material = state.braking ? this.materials.brakeOn : this.materials.brakeOff;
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
                this.materials.applyPedLook(rig, state.id);
            } else {
                rig = buildPedRig(this.kit, state.kind, state.id);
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
}
