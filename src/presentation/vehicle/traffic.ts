import type { UserSettings } from "../../settings/SettingsRepository";
import { CityTrafficSystem } from "../../traffic/CityTrafficSystem";
import { PedestrianSystem } from "../../traffic/PedestrianSystem";

export interface TrafficSystems {
    trafficSystem: CityTrafficSystem;
    pedestrianSystem: PedestrianSystem;
}

export function createTrafficSystems(
    seed: number,
    quality: UserSettings["quality"],
): TrafficSystems {
    const low = quality === "low";
    const medium = quality === "medium";
    return {
        trafficSystem: new CityTrafficSystem({
            seed,
            maxVehicles: low ? 6 : medium ? 9 : 12,
            spawnMinRadius: 40,
            spawnRadius: low ? 95 : medium ? 120 : 140,
            despawnRadius: low ? 130 : medium ? 155 : 180,
        }),
        pedestrianSystem: new PedestrianSystem({
            seed: seed ^ 0x5f3759df,
            maxPedestrians: low ? 8 : medium ? 12 : 16,
            spawnMinRadius: 24,
            spawnRadius: low ? 70 : medium ? 90 : 105,
            despawnRadius: low ? 100 : medium ? 120 : 140,
        }),
    };
}
