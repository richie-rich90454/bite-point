import { Color3, Quaternion, Vector3 } from "../babylon";
import type { Mesh, SpotLight, StandardMaterial, TransformNode } from "../babylon";
import type { CameraMode } from "../CockpitController";
import type { VehicleConfig } from "../../simulation/config/VehicleConfig";
import type { VehicleRenderState } from "../../simulation/vehicle/VehicleTypes";
import type { DetailedWheel, PedalVisual, WheelVisual } from "./types";

export function updateWheelPose(
    wheels: WheelVisual[],
    detailedWheels: Array<DetailedWheel | null>,
    state: VehicleRenderState,
    dt: number,
): void {
    for (let index = 0; index < wheels.length; index += 1) {
        const wheel = wheels[index]!;
        const wheelState = state.wheels[index]!;
        wheel.root.rotation.y = wheelState.steerAngleRad;
        wheel.angle += wheelState.omega * dt;
        wheel.spin.rotation.x = wheel.angle;
    }
    for (let index = 0; index < detailedWheels.length; index += 1) {
        const wheel = detailedWheels[index];
        if (!wheel) continue;
        const wheelState = state.wheels[index]!;
        if (wheel.steer) wheel.steer.rotation.y = wheelState.steerAngleRad;
        wheel.angle += wheelState.omega * dt;
        wheel.spin.rotation.x = wheel.angle;
    }
}

export function updateGauges(
    steeringSpinNode: TransformNode | null,
    tachNeedleNode: TransformNode | null,
    speedNeedleNode: TransformNode | null,
    tachMaxRpm: number,
    speedoMaxKph: number,
    state: VehicleRenderState,
): void {
    if (steeringSpinNode) {
        steeringSpinNode.rotation.z = -state.steeringWheelAngleRad;
    }
    if (tachNeedleNode) {
        const rpmFraction = Math.min(1, state.rpm / tachMaxRpm);
        tachNeedleNode.rotation.z = 2.4 - rpmFraction * 4.8;
    }
    if (speedNeedleNode) {
        const speedFraction = Math.min(1, state.speedKph / speedoMaxKph);
        speedNeedleNode.rotation.z = 2.4 - speedFraction * 4.8;
    }
}

export function updateGearLever(
    leverArm: Mesh,
    leverKnob: Mesh,
    leverBase: Vector3,
    state: VehicleRenderState,
): void {
    if (!leverArm || !leverKnob) return;
    const gateOffset = (state.shifterGate - 1) * 0.085;
    const slotOffset = state.shifterSlot * -0.085;
    const direction = new Vector3(gateOffset + 0.03, 0.36, slotOffset - 0.08).normalize();
    const length = 0.34;
    const quaternion = Quaternion.Identity();
    Quaternion.FromUnitVectorsToRef(Vector3.Up(), direction, quaternion);
    leverArm.rotationQuaternion = quaternion;
    leverArm.position.set(
        leverBase.x + direction.x * (length / 2),
        leverBase.y + direction.y * (length / 2),
        leverBase.z + direction.z * (length / 2),
    );
    leverArm.scaling.y = length;
    leverKnob.position.set(
        leverBase.x + direction.x * length,
        leverBase.y + direction.y * length,
        leverBase.z + direction.z * length,
    );
}

export function updateHandbrake(pivot: TransformNode | null, state: VehicleRenderState): void {
    if (!pivot) return;
    pivot.rotation.x = -0.18 - (state.handbrake ? 1 : 0) * 0.42;
}

export function updatePedals(pedals: PedalVisual[], state: VehicleRenderState): void {
    const values = [state.clutchPedal, state.brake, state.throttle];
    for (let index = 0; index < pedals.length; index += 1) {
        const pedal = pedals[index]!;
        const value = values[index] ?? 0;
        pedal.mesh.position.y = pedal.baseY - value * 0.045;
        pedal.mesh.rotation.x = pedal.baseRotation + value * 0.38;
    }
}

export function updateLights(
    carRoot: TransformNode,
    config: VehicleConfig,
    headlightSpots: SpotLight[],
    headlightsOn: boolean,
    cameraMode: CameraMode,
    headlightMaterial: StandardMaterial,
    brakeLightMaterial: StandardMaterial,
    reverseLightMaterial: StandardMaterial,
    state: VehicleRenderState,
): void {
    const forward = Vector3.TransformNormal(
        new Vector3(0, 0, 1),
        carRoot.getWorldMatrix(),
    ).normalize();
    for (let index = 0; index < headlightSpots.length; index += 1) {
        const light = headlightSpots[index]!;
        const local = new Vector3(
            index === 0 ? -0.58 : 0.58,
            0.86,
            config.wheelbaseM * (1 - config.frontWeightBias) + 1.15,
        );
        const world = Vector3.TransformCoordinates(local, carRoot.getWorldMatrix());
        light.position.copyFrom(world);
        light.direction.copyFrom(forward.add(new Vector3(0, -0.1, 0)).normalize());
        const on = headlightsOn && cameraMode !== "cockpit";
        light.setEnabled(on);
        light.intensity = on ? 90 : 0;
    }
    headlightMaterial.emissiveColor = headlightsOn
        ? new Color3(1, 0.94, 0.8)
        : new Color3(0.25, 0.25, 0.22);
    brakeLightMaterial.emissiveColor =
        state.brake > 0.08 ? new Color3(1, 0.05, 0.03) : new Color3(0.35, 0.015, 0.015);
    reverseLightMaterial.emissiveColor =
        state.gear === -1 ? new Color3(1, 1, 0.9) : new Color3(0.18, 0.18, 0.16);
}

export function updateWipers(
    pivot: TransformNode | null,
    mode: number,
    time: number,
    dt: number,
): number {
    if (!pivot) return time;
    if (mode === 0) {
        pivot.rotation.z += (0 - pivot.rotation.z) * Math.min(1, dt * 8);
        return 0;
    }
    const period = mode === 1 ? 1.35 : 0.85;
    const nextTime = time + dt;
    const phase = (nextTime % period) / period;
    const sweep = Math.sin(phase * Math.PI * 2);
    pivot.rotation.z = -0.65 + sweep * 0.95;
    return nextTime;
}
