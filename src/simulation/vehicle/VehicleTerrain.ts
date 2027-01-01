import { clamp } from "../core/MathUtils";
import type { VehicleConfig } from "../config/VehicleConfig";
import type { VehicleBodyModel } from "./VehicleBodyModel";
import type { VehicleSimulation } from "./VehicleSimulation";

export interface WheelPoint {
    x: number;
    y: number;
}

export function wheelPositions(config: VehicleConfig, body: VehicleBodyModel): WheelPoint[] {
    const heading = body.state.heading;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const halfTrack = config.trackM / 2;
    const a = config.wheelbaseM * (1 - config.frontWeightBias);
    const b = config.wheelbaseM * config.frontWeightBias;
    const offsets: Array<[number, number]> = [
        [a, -halfTrack],
        [a, halfTrack],
        [-b, -halfTrack],
        [-b, halfTrack],
    ];
    return offsets.map(([longitudinal, lateral]) => ({
        x: body.state.x + cos * longitudinal - sin * lateral,
        y: body.state.y + sin * longitudinal + cos * lateral,
    }));
}

export function sampleSlopes(
    heights: readonly number[],
    config: VehicleConfig,
): { slopeForward: number; slopeLateral: number } {
    const zFront = (heights[0]! + heights[1]!) / 2;
    const zRear = (heights[2]! + heights[3]!) / 2;
    const zLeft = (heights[0]! + heights[2]!) / 2;
    const zRight = (heights[1]! + heights[3]!) / 2;
    return {
        slopeForward: Math.atan2(zFront - zRear, config.wheelbaseM),
        slopeLateral: Math.atan2(zRight - zLeft, config.trackM),
    };
}

export function applyBodyPose(
    body: VehicleBodyModel,
    config: VehicleConfig,
    heights: readonly number[],
): void {
    body.state.z = (heights[0]! + heights[1]! + heights[2]! + heights[3]!) / 4;
    body.state.pitch = clamp(
        Math.atan2(
            (heights[0]! + heights[1]!) / 2 - (heights[2]! + heights[3]!) / 2,
            config.wheelbaseM,
        ),
        -0.32,
        0.32,
    );
    body.state.roll = clamp(
        Math.atan2(
            (heights[0]! + heights[2]!) / 2 - (heights[1]! + heights[3]!) / 2,
            config.trackM,
        ),
        -0.32,
        0.32,
    );
}

export function resolveBarrier(sim: VehicleSimulation): void {
    const frame = sim.road.project(sim.body.state.x, sim.body.state.y);
    if (!frame) return;
    const edge = frame.halfWidthM + 1.7;
    const over = Math.abs(frame.lateralM) - edge;
    if (over <= 0) return;
    const side = Math.sign(frame.lateralM) || 1;
    sim.body.shiftPosition(-side * frame.normalX * over, -side * frame.normalY * over);
    const impact = Math.min(1, over / 1.5);
    sim.body.state.vx *= 1 - impact * 0.35;
    sim.body.state.vy *= 1 - impact * 0.5;
    sim.body.state.yawRate *= 1 - impact * 0.25;
    if (impact > 0.02) {
        sim.pushEvent("barrier", "Barrier contact. Keep the car between the guardrails.", 1.5);
    }
}

export function resolveCityCollision(sim: VehicleSimulation): void {
    const heading = sim.body.state.heading;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    for (const offset of [-1.35, 0, 1.35]) {
        const px = sim.body.state.x + cos * offset;
        const py = sim.body.state.y + sin * offset;
        const push = sim.road.resolveCollision(px, py, 1.05);
        if (!push) continue;
        sim.body.shiftPosition(push.x, push.y);
        const worldVx = sim.body.state.vx * cos - sim.body.state.vy * sin;
        const worldVy = sim.body.state.vx * sin + sim.body.state.vy * cos;
        const length = Math.hypot(push.x, push.y) || 1;
        const nx = push.x / length;
        const ny = push.y / length;
        const into = worldVx * nx + worldVy * ny;
        let nextVx = worldVx;
        let nextVy = worldVy;
        if (into < 0) {
            nextVx -= nx * into * 1.15;
            nextVy -= ny * into * 1.15;
            if (-into > 2) {
                sim.pushEvent(
                    "barrier",
                    "Wall contact. Ease off the throttle and steer away.",
                    1.5,
                );
            }
        }
        nextVx *= 0.82;
        nextVy *= 0.82;
        sim.body.state.vx = nextVx * cos + nextVy * sin;
        sim.body.state.vy = -nextVx * sin + nextVy * cos;
        sim.body.state.yawRate *= 0.6;
    }
}
