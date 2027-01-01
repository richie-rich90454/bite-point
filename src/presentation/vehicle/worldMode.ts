import type { Scene } from "../babylon";
import type { EnvironmentBuilder } from "../EnvironmentBuilder";
import type { WorldStreamer } from "../WorldStreamer";
import type { CityStreamer } from "../world/CityStreamer";
import type { TrafficRenderer } from "../world/TrafficRenderer";

export function applyWorldMode(
    environment: EnvironmentBuilder,
    worldStreamer: WorldStreamer | null,
    cityStreamer: CityStreamer,
    trafficRenderer: TrafficRenderer | null,
    scene: Scene,
    mode: "legacy" | "endless" | "city",
): void {
    environment.setLegacyMode(mode === "legacy");
    worldStreamer?.setEnabled(mode === "endless");
    cityStreamer?.setEnabled(mode === "city");
    trafficRenderer?.setEnabled(mode === "city");
    if (mode === "legacy") {
        scene.fogColor.set(0.72, 0.8, 0.86);
        scene.fogDensity = 0.00085;
    }
}
