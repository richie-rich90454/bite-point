import { describe, expect, it } from "vitest";
import {
    CITY_BLOCK_M,
    CITY_ROAD_HALF_M,
    CITY_SIDEWALK_M,
    citySurfaceAt,
} from "../../src/simulation/world/CityLayout";
import {
    CityTrafficSystem,
    TRAFFIC_LANE_OFFSETS,
    TRAFFIC_LANE_WIDTH_M,
    TRAFFIC_MIN_GAP_M,
    TRAFFIC_SIGNAL_CYCLE_S,
    TRAFFIC_VEHICLE_SIZE,
    trafficSignalState,
    type TrafficPlayerPose,
} from "../../src/traffic/CityTrafficSystem";
import {
    PEDESTRIAN_SIDEWALK_OFFSET_M,
    PedestrianSystem,
    type PedestrianState,
} from "../../src/traffic/PedestrianSystem";

const DT = 1 / 60;
// A quiet player parked in an eastbound lane, away from the intersection box.
const PLAYER: TrafficPlayerPose = { x: 60, y: TRAFFIC_LANE_OFFSETS[1]! };

function roadBand(x: number, y: number): { dx: number; dy: number } {
    const nx = Math.round(x / CITY_BLOCK_M) * CITY_BLOCK_M;
    const ny = Math.round(y / CITY_BLOCK_M) * CITY_BLOCK_M;
    return { dx: Math.abs(x - nx), dy: Math.abs(y - ny) };
}

describe("traffic signals", () => {
    it("cycles deterministically through green, amber and all-red", () => {
        expect(trafficSignalState(0, 0, 0)).toEqual({ ew: "green", ns: "red" });
        expect(trafficSignalState(0, 0, 9.5)).toEqual({ ew: "amber", ns: "red" });
        expect(trafficSignalState(0, 0, 11.5)).toEqual({ ew: "red", ns: "red" });
        expect(trafficSignalState(0, 0, 15)).toEqual({ ew: "red", ns: "green" });
        expect(trafficSignalState(0, 0, 22)).toEqual({ ew: "red", ns: "amber" });
        expect(trafficSignalState(0, 0, 23.5)).toEqual({ ew: "red", ns: "red" });
        expect(trafficSignalState(0, 0, TRAFFIC_SIGNAL_CYCLE_S)).toEqual(
            trafficSignalState(0, 0, 0),
        );

        const seen = new Set<string>();
        for (let t = 0; t < TRAFFIC_SIGNAL_CYCLE_S; t += 0.25) {
            const signal = trafficSignalState(0, 0, t);
            seen.add(signal.ew);
            seen.add(signal.ns);
            if (t < 9) expect(signal).toEqual({ ew: "green", ns: "red" });
            if (t >= 12 && t < 21) expect(signal).toEqual({ ew: "red", ns: "green" });
        }
        expect(seen).toEqual(new Set(["green", "amber", "red"]));
    });

    it("never gives both directions green and offsets intersections", () => {
        for (let t = 0; t < TRAFFIC_SIGNAL_CYCLE_S * 2; t += 0.5) {
            for (let ix = -2; ix <= 2; ix += 1) {
                for (let iy = -2; iy <= 2; iy += 1) {
                    const signal = trafficSignalState(ix, iy, t);
                    expect(signal.ew === "green" && signal.ns === "green").toBe(false);
                }
            }
        }
        const phases = new Set<string>();
        for (let iy = -2; iy <= 2; iy += 1)
            phases.add(JSON.stringify(trafficSignalState(0, iy, 0)));
        expect(phases.size).toBeGreaterThan(1);
    });

    it("exposes live signal state and nearby intersections from the system", () => {
        const system = new CityTrafficSystem({ seed: 7 });
        system.update(DT, { x: 0, y: 0 });
        expect(system.signalAt(1, -1)).toEqual(trafficSignalState(1, -1, system.timeS));
        const near = system.signalsNear(10, 0, 150);
        expect(near.length).toBeGreaterThan(0);
        for (const signal of near) {
            expect(Math.hypot(signal.x - 10, signal.y)).toBeLessThanOrEqual(150);
        }
        expect(near[0]).toMatchObject({ ix: 0, iy: 0 });
    });
});

describe("city traffic system", () => {
    it("is deterministic for the same seed and player path", () => {
        const first = new CityTrafficSystem({ seed: 4242 });
        const second = new CityTrafficSystem({ seed: 4242 });
        let t = 0;
        for (let i = 0; i < 60 * 60; i += 1) {
            t += DT;
            const pose = {
                x: PLAYER.x + Math.sin(t * 0.4) * 30,
                y: PLAYER.y + Math.cos(t * 0.3) * 20,
            };
            const a = first.update(DT, pose);
            const b = second.update(DT, pose);
            if (i % 600 === 0) expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
        }
        expect(first.vehicles.length).toBeGreaterThan(0);
        expect(JSON.stringify(first.vehicles)).toEqual(JSON.stringify(second.vehicles));

        const other = new CityTrafficSystem({ seed: 99 });
        for (let i = 0; i < 600; i += 1) other.update(DT, PLAYER);
        expect(JSON.stringify(other.vehicles)).not.toEqual(JSON.stringify(first.vehicles));
    });

    it("spawns a populated, capped fleet of valid vehicles near the player", () => {
        const system = new CityTrafficSystem({ seed: 11 });
        const states = system.update(DT, PLAYER);
        expect(states.length).toBeGreaterThan(15);
        expect(states.length).toBeLessThanOrEqual(system.maxVehicles);
        const kinds = new Set(["sedan", "van", "taxi", "truck"]);
        for (const v of states) {
            expect(kinds.has(v.kind)).toBe(true);
            expect(v.color).toMatch(/^#[0-9a-f]{6}$/);
            const distance = Math.hypot(v.x - PLAYER.x, v.y - PLAYER.y);
            expect(distance).toBeGreaterThanOrEqual(system.spawnMinRadius - 1);
            expect(distance).toBeLessThanOrEqual(system.spawnRadius + 1);
        }
        expect(new Set(states.map((v) => v.id)).size).toBe(states.length);
    });

    it("keeps vehicles on road lanes and never overlapping for 60 s", () => {
        const spawnMin = new CityTrafficSystem().spawnMinRadius;
        const problems: string[] = [];
        const seen = new Map<number, number>();
        let maxObserved = 0;
        let closest = Infinity;
        let closestPair = "";
        const system = new CityTrafficSystem({ seed: 2024 });
        for (let i = 0; i < 60 * 60; i += 1) {
            const states = system.update(DT, PLAYER);
            maxObserved = Math.max(maxObserved, states.length);
            if (states.length > system.maxVehicles) problems.push(`cap exceeded: ${states.length}`);
            for (const v of states) {
                if (!Number.isFinite(v.x + v.y + v.heading + v.speed))
                    problems.push(`NaN id=${v.id}`);
                if (v.speed < 0 || v.speed > 20) problems.push(`speed ${v.speed} id=${v.id}`);
                if (Math.abs(v.heading) > Math.PI + 1e-9) problems.push(`heading ${v.heading}`);
                if (!citySurfaceAt(v.x, v.y).onRoad) {
                    problems.push(`off road id=${v.id} at ${v.x.toFixed(2)},${v.y.toFixed(2)}`);
                }
                const { dx, dy } = roadBand(v.x, v.y);
                const onMedian =
                    (dx <= 1.6 && dy > CITY_ROAD_HALF_M) || (dy <= 1.6 && dx > CITY_ROAD_HALF_M);
                if (onMedian)
                    problems.push(`median id=${v.id} at ${v.x.toFixed(2)},${v.y.toFixed(2)}`);
                if (!seen.has(v.id)) {
                    seen.set(v.id, 0);
                    const spawnDistance = Math.hypot(v.x - PLAYER.x, v.y - PLAYER.y);
                    if (spawnDistance < spawnMin - 2) {
                        problems.push(`spawned close id=${v.id} at ${spawnDistance.toFixed(1)}`);
                    }
                }
                if (Math.hypot(v.x - PLAYER.x, v.y - PLAYER.y) <= 2) {
                    problems.push(`on top of player id=${v.id}`);
                }
            }
            for (let a = 0; a < states.length; a += 1) {
                for (let b = a + 1; b < states.length; b += 1) {
                    const first = states[a]!;
                    const second = states[b]!;
                    const distance = Math.hypot(first.x - second.x, first.y - second.y);
                    if (distance < closest) {
                        closest = distance;
                        closestPair = `${first.kind}@${first.x.toFixed(1)},${first.y.toFixed(1)} vs ${second.kind}@${second.x.toFixed(1)},${second.y.toFixed(1)}`;
                    }
                }
            }
            if (problems.length > 4) break;
        }
        expect(problems).toEqual([]);
        expect(closest).toBeGreaterThan(3.0);
        expect(closestPair.length).toBeGreaterThan(0);
        expect(maxObserved).toBe(30);
        expect(seen.size).toBeGreaterThan(30);
    });

    it("stops for red lights and queues behind other vehicles", () => {
        let redStops = 0;
        let stoppedSamples = 0;
        let lastRedStopTime = -1;
        let samples = 0;
        let speedSum = 0;
        let stoppedAll = 0;
        const system = new CityTrafficSystem({ seed: 31337 });
        for (let i = 0; i < 90 * 60; i += 1) {
            const states = system.update(DT, PLAYER);
            for (const v of states) {
                samples += 1;
                speedSum += v.speed;
                if (v.speed <= 0.01) stoppedAll += 1;
                if (v.speed > 0.01) continue;
                stoppedSamples += 1;
                const nx = Math.round(v.x / CITY_BLOCK_M) * CITY_BLOCK_M;
                const ny = Math.round(v.y / CITY_BLOCK_M) * CITY_BLOCK_M;
                const distanceToNode = Math.hypot(v.x - nx, v.y - ny);
                const eastWest = Math.abs(Math.cos(v.heading)) > 0.7;
                const approaching =
                    (nx - v.x) * Math.cos(v.heading) + (ny - v.y) * Math.sin(v.heading) > 0;
                if (!approaching || distanceToNode > 20.6 || distanceToNode < 17.5) continue;
                const signal = trafficSignalState(
                    nx / CITY_BLOCK_M,
                    ny / CITY_BLOCK_M,
                    system.timeS,
                );
                if ((eastWest ? signal.ew : signal.ns) === "red") {
                    redStops += 1;
                    lastRedStopTime = system.timeS;
                }
            }
        }
        expect({
            avgSpeed: speedSum / samples,
            stoppedFraction: stoppedAll / samples,
            redStops,
        }).toEqual({});
        expect(stoppedSamples).toBeGreaterThan(0);
        expect(redStops).toBeGreaterThan(20);
        expect(lastRedStopTime).toBeGreaterThan(0);
    });

    it("caps the fleet, despawns behind the player and respawns as the player drives", () => {
        const system = new CityTrafficSystem({ seed: 5, maxVehicles: 12, despawnRadius: 150 });
        const alive = new Map<number, { x: number; y: number; px: number; py: number }>();
        const player = { x: 0, y: 0 };
        const problems: string[] = [];
        let respawns = 0;
        for (let i = 0; i < 60 * 40; i += 1) {
            player.x = i * 0.25;
            const states = system.update(DT, player);
            if (states.length > 12) problems.push(`cap ${states.length}`);
            const ids = new Set(states.map((v) => v.id));
            for (const v of states) {
                if (!alive.has(v.id)) respawns += 1;
                alive.set(v.id, { x: v.x, y: v.y, px: player.x, py: player.y });
                if (!Number.isFinite(v.x + v.y + v.heading + v.speed))
                    problems.push(`NaN id=${v.id}`);
            }
            for (const id of alive.keys()) {
                if (ids.has(id)) continue;
                const last = alive.get(id)!;
                if (Math.hypot(last.x - last.px, last.y - last.py) < 150 - 1) {
                    problems.push(`despawned early id=${id}`);
                    break;
                }
                alive.delete(id);
            }
        }
        expect(problems).toEqual([]);
        expect(respawns).toBeGreaterThan(12);
        expect(system.count).toBeGreaterThan(0);
    });

    it("ignores invalid steps and handles non-finite player poses", () => {
        const system = new CityTrafficSystem({ seed: 3 });
        system.update(DT, PLAYER);
        const before = JSON.stringify(system.vehicles);
        system.update(0, PLAYER);
        system.update(-1, PLAYER);
        system.update(Number.NaN, PLAYER);
        expect(JSON.stringify(system.vehicles)).toEqual(before);
        system.update(DT, { x: Number.NaN, y: Number.POSITIVE_INFINITY });
        expect(() => system.update(5, PLAYER)).not.toThrow();
        for (const v of system.vehicles) {
            expect(Number.isFinite(v.x + v.y + v.heading + v.speed)).toBe(true);
        }
    });

    it("uses four lanes per direction inside the 32 m road", () => {
        expect(TRAFFIC_LANE_WIDTH_M).toBeCloseTo(3.6, 6);
        expect(TRAFFIC_LANE_OFFSETS).toHaveLength(4);
        expect(TRAFFIC_LANE_OFFSETS[0]).toBeGreaterThan(1.6);
        expect(TRAFFIC_LANE_OFFSETS[3]! + TRAFFIC_VEHICLE_SIZE.truck.width / 2).toBeLessThan(
            CITY_ROAD_HALF_M,
        );
        expect(TRAFFIC_MIN_GAP_M).toBeGreaterThan(1);
    });
});

describe("pedestrian system", () => {
    it("is deterministic for the same seed and stays on sidewalks and crosswalks", () => {
        const lo = CITY_ROAD_HALF_M - 0.01;
        const hi = CITY_ROAD_HALF_M + CITY_SIDEWALK_M + 0.01;
        const problems: string[] = [];
        const recorder = () => {
            const samples: string[] = [];
            const system = new PedestrianSystem({ seed: 808 });
            for (let i = 0; i < 90 * 60; i += 1) {
                const states = system.update(DT, PLAYER);
                samples.push(JSON.stringify(states));
                for (const p of states) {
                    if (!Number.isFinite(p.x + p.y + p.heading + p.speed))
                        problems.push(`NaN id=${p.id}`);
                    if (p.speed < 0) problems.push(`speed ${p.speed}`);
                    const { dx, dy } = roadBand(p.x, p.y);
                    const inXBand = dx >= lo && dx <= hi;
                    const inYBand = dy >= lo && dy <= hi;
                    if (!inXBand && !inYBand) {
                        problems.push(
                            `off sidewalk id=${p.id} at ${p.x.toFixed(2)},${p.y.toFixed(2)}`,
                        );
                    }
                    if (Math.hypot(p.x - PLAYER.x, p.y - PLAYER.y) <= 5) {
                        problems.push(`near player id=${p.id}`);
                    }
                }
                if (problems.length > 4) break;
            }
            return samples;
        };
        const first = recorder();
        const second = recorder();
        expect(problems).toEqual([]);
        expect(first.length).toBe(90 * 60);
        expect(first).toEqual(second);
        const phases = new Set(
            first.flatMap((sample) =>
                (JSON.parse(sample) as PedestrianState[]).map((p) => p.phase),
            ),
        );
        expect(phases.has("walk")).toBe(true);
        expect(phases.has("cross")).toBe(true);

        let crosswalkSamples = 0;
        const system = new PedestrianSystem({ seed: 808 });
        for (let i = 0; i < 90 * 60; i += 1) {
            for (const p of system.update(DT, PLAYER)) {
                if (p.phase !== "cross" || !citySurfaceAt(p.x, p.y).onRoad) continue;
                crosswalkSamples += 1;
                const { dx, dy } = roadBand(p.x, p.y);
                // Crossing the north-south road (moving in x) keeps dy on the crosswalk
                // strip, and crossing the east-west road (moving in y) keeps dx on it.
                const across =
                    Math.abs(Math.cos(p.heading)) > Math.abs(Math.sin(p.heading)) ? dy : dx;
                if (across < CITY_ROAD_HALF_M || across > CITY_ROAD_HALF_M + CITY_SIDEWALK_M) {
                    problems.push(
                        `crossing outside crosswalk at ${p.x.toFixed(2)},${p.y.toFixed(2)}`,
                    );
                }
            }
        }
        expect(problems).toEqual([]);
        expect(crosswalkSamples).toBeGreaterThan(0);
    });

    it("caps the crowd, spawns near but not on the player, and recycles as the player moves", () => {
        const system = new PedestrianSystem({ seed: 21 });
        const seen = new Set<number>();
        const alive = new Map<number, { x: number; y: number; px: number; py: number }>();
        const problems: string[] = [];
        const player = { x: PLAYER.x, y: PLAYER.y };
        let maxCount = 0;
        let respawns = 0;
        for (let i = 0; i < 60 * 60; i += 1) {
            if (i >= 20 * 60) player.x += 0.2;
            const states = system.update(DT, player);
            maxCount = Math.max(maxCount, states.length);
            if (states.length > system.maxPedestrians) problems.push(`cap ${states.length}`);
            const ids = new Set(states.map((p) => p.id));
            for (const p of states) {
                if (!seen.has(p.id)) {
                    seen.add(p.id);
                    const distance = Math.hypot(p.x - player.x, p.y - player.y);
                    if (distance < system.spawnMinRadius - 2)
                        problems.push(`spawned close id=${p.id} ${distance}`);
                    if (distance > system.spawnRadius + 2)
                        problems.push(`spawned far id=${p.id} ${distance}`);
                    respawns += 1;
                }
                alive.set(p.id, { x: p.x, y: p.y, px: player.x, py: player.y });
                if (!Number.isFinite(p.x + p.y + p.heading + p.speed))
                    problems.push(`NaN id=${p.id}`);
                if (Math.hypot(p.x - player.x, p.y - player.y) <= 5) {
                    problems.push(`ped on top of player id=${p.id}`);
                }
            }
            for (const id of alive.keys()) {
                if (ids.has(id)) continue;
                const last = alive.get(id)!;
                if (Math.hypot(last.x - last.px, last.y - last.py) < system.despawnRadius - 2) {
                    problems.push(`despawned early id=${id}`);
                    break;
                }
                alive.delete(id);
            }
            if (problems.length > 4) break;
        }
        expect(problems).toEqual([]);
        expect(maxCount).toBe(40);
        expect(respawns).toBeGreaterThan(40);
        expect(PEDESTRIAN_SIDEWALK_OFFSET_M).toBeGreaterThan(CITY_ROAD_HALF_M);
    });

    it("ignores invalid steps and non-finite player poses", () => {
        const system = new PedestrianSystem({ seed: 2 });
        system.update(DT, PLAYER);
        const before = JSON.stringify(system.pedestrians);
        system.update(0, PLAYER);
        system.update(-0.5, PLAYER);
        system.update(Number.NaN, PLAYER);
        expect(JSON.stringify(system.pedestrians)).toEqual(before);
        system.update(DT, { x: Number.NaN, y: Number.NaN });
        for (const p of system.pedestrians) {
            expect(Number.isFinite(p.x + p.y + p.heading + p.speed)).toBe(true);
        }
    });
});
