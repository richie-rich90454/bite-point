import { moveTowards } from "../simulation/core/MathUtils";
import type { CityTrafficSystem } from "./CityTrafficSystem";
import {
    ACCEL_MPS2,
    BRAKE_MPS2,
    DIR_ANGLE,
    lanePointX,
    lanePointY,
    nodeKey,
    sampleArc,
    TRAFFIC_MIN_GAP_M,
    type Vehicle,
} from "./trafficModel";

export function updatePose(v: Vehicle): void {
    if (v.arc) {
        const sample = sampleArc(v.arc, v.arc.progress);
        v.x = sample.x;
        v.y = sample.y;
        v.heading = sample.heading;
    } else {
        v.x = lanePointX(v.leg, v.s);
        v.y = lanePointY(v.leg, v.s);
        v.heading = DIR_ANGLE[v.leg.d]!;
    }
    const state = v.state;
    state.x = v.x;
    state.y = v.y;
    state.heading = v.heading;
    state.speed = v.speed;
    state.braking = v.braking;
}

export function finishArc(system: CityTrafficSystem, v: Vehicle): void {
    const arc = v.arc!;
    const leftover = arc.progress - arc.length;
    v.leg = v.nextLeg;
    v.s = arc.sEndArc + Math.max(0, leftover);
    v.arc = null;
    system.setPlan(v);
}

export function advanceVehicle(system: CityTrafficSystem, v: Vehicle, dt: number): void {
    const rate = v.target > v.speed ? ACCEL_MPS2 : BRAKE_MPS2;
    v.speed = moveTowards(v.speed, v.target, rate * dt);
    const free = v.speed * dt;
    let step = free;
    if (v.gap < Infinity) step = Math.min(step, Math.max(0, v.gap - TRAFFIC_MIN_GAP_M));

    if (v.arc) {
        if (step < free) v.speed = step / dt;
        v.arc.progress += step;
        if (v.arc.progress >= v.arc.length) finishArc(system, v);
    } else {
        let limit = v.s + step;
        if (v.lockKey === null) {
            const stopS = system.stopLineS(v);
            if (v.s <= stopS) limit = Math.min(limit, stopS);
        }
        const moved = Math.max(0, limit - v.s);
        if (moved < free) v.speed = moved / dt;
        v.s += moved;

        const plan = v.plan;
        if (v.s >= plan.sStartArc) {
            if (plan.length > 1e-6 && plan.points && plan.cum) {
                const leftover = v.s - plan.sStartArc;
                v.s = plan.sStartArc;
                v.arc = {
                    points: plan.points,
                    cum: plan.cum,
                    length: plan.length,
                    progress: leftover,
                    sEndArc: plan.sEndArc,
                };
                if (leftover >= plan.length) finishArc(system, v);
            } else {
                const leftover = v.s - plan.sStartArc;
                v.leg = v.nextLeg;
                v.s = leftover;
                system.setPlan(v);
            }
        }
    }

    // The lock is released once the vehicle's rear has cleared the intersection box.
    if (v.lockKey !== null && v.lockKey === nodeKey(v.leg.ax, v.leg.ay) && v.s >= v.lockReleaseS) {
        system.releaseLock(v);
    }
    updatePose(v);
}
