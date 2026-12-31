import { describe, expect, it } from "vitest";
import {
    CITY_BLOCK_M,
    CITY_ROAD_HALF_M,
    CITY_SIDEWALK_M,
    cityBlock,
    cityCollision,
    citySurfaceAt,
} from "../../src/simulation/world/CityLayout";

const SEED = 1101;
const INNER_M = CITY_ROAD_HALF_M + CITY_SIDEWALK_M;

describe("city district fidelity", () => {
    it("varies building styles, heights and rooftops across blocks", () => {
        const styles = new Set<number>();
        const heights: number[] = [];
        let towers = 0;
        let rooftopDetails = 0;
        let plazaCount = 0;
        for (let gx = -4; gx < 4; gx += 1) {
            for (let gy = -4; gy < 4; gy += 1) {
                const block = cityBlock(SEED, gx, gy);
                if (block.plaza) {
                    plazaCount += 1;
                    continue;
                }
                for (const building of block.buildings) {
                    styles.add(building.style);
                    heights.push(building.height);
                    if (building.tower) towers += 1;
                    if (building.rooftop) rooftopDetails += 1;
                }
            }
        }
        expect(styles.size).toBe(4);
        expect(new Set(heights).size).toBeGreaterThan(20);
        expect(Math.max(...heights)).toBeGreaterThan(45);
        expect(towers).toBeGreaterThan(0);
        expect(rooftopDetails).toBeGreaterThan(towers);
        expect(plazaCount).toBeGreaterThan(0);
    });

    it("keeps every building inside its block service area", () => {
        for (let gx = -3; gx <= 3; gx += 1) {
            for (let gy = -3; gy <= 3; gy += 1) {
                const block = cityBlock(SEED, gx, gy);
                for (const building of block.buildings) {
                    const localX = building.x - gx * CITY_BLOCK_M;
                    const localY = building.y - gy * CITY_BLOCK_M;
                    expect(localX - building.width * 0.5).toBeGreaterThanOrEqual(INNER_M);
                    expect(localX + building.width * 0.5).toBeLessThanOrEqual(
                        CITY_BLOCK_M - INNER_M,
                    );
                    expect(localY - building.depth * 0.5).toBeGreaterThanOrEqual(INNER_M);
                    expect(localY + building.depth * 0.5).toBeLessThanOrEqual(
                        CITY_BLOCK_M - INNER_M,
                    );
                    expect(building.width).toBeGreaterThan(10);
                    expect(building.depth).toBeGreaterThan(10);
                    expect(building.height).toBeGreaterThan(9);
                }
            }
        }
    });

    it("keeps the collision and surface contract stable around rich blocks", () => {
        const block = cityBlock(SEED, -2, 5);
        for (const building of block.buildings) {
            expect(cityCollision(SEED, building.x, building.y, 1.1)).not.toBeNull();
        }
        expect(cityCollision(SEED, 0, 0, 1.1)).toBeNull();
        expect(citySurfaceAt(CITY_ROAD_HALF_M - 1, 0).onRoad).toBe(true);
        expect(citySurfaceAt(CITY_ROAD_HALF_M + 2, CITY_ROAD_HALF_M + 2).onSidewalk).toBe(true);
        expect(citySurfaceAt(CITY_BLOCK_M / 2, CITY_BLOCK_M / 2).onRoad).toBe(false);
    });

    it("is deterministic for the same seed and varies with the seed", () => {
        const a = cityBlock(SEED, 3, 7);
        const b = cityBlock(SEED, 3, 7);
        expect(a).toEqual(b);
        const signatures = new Set<string>();
        for (let seed = 1; seed <= 6; seed += 1) {
            const block = cityBlock(seed * 97, 1, 1);
            signatures.add(
                JSON.stringify(
                    block.buildings.map((building) => [
                        Math.round(building.height),
                        Math.round(building.width),
                        building.style,
                    ]),
                ) + (block.plaza ? "plaza" : ""),
            );
        }
        expect(signatures.size).toBeGreaterThan(3);
    });
});
