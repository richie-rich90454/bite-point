import type { PBRMaterial, Scene } from "../babylon";
import type { WorldStreamer } from "../WorldStreamer";
import type { CityStreamer } from "../world/CityStreamer";

export interface WorldDiagnostics {
    material: string | null;
    albedo: string | null;
    albedoReady: boolean;
    textures: number;
    chunks: number;
    roadMaterial: string | null;
    terrainMaterial: string | null;
    roadVertices: number;
    terrainVertices: number;
}

export function computeWorldDiagnostics(
    scene: Scene,
    worldMode: "legacy" | "endless" | "city",
    cityStreamer: CityStreamer,
    worldStreamer: WorldStreamer | null,
): WorldDiagnostics {
    if (worldMode === "city") {
        const material = scene.getMaterialByName("city-road-aligned") as PBRMaterial | null;
        const albedo = material?.albedoTexture ?? null;
        return {
            material: material?.name ?? null,
            albedo: albedo?.name ?? null,
            albedoReady: albedo?.isReady() ?? false,
            textures: scene.textures.length,
            chunks: cityStreamer.activeChunks,
            roadMaterial: material?.name ?? null,
            terrainMaterial: scene.getMaterialByName("city-ground")?.name ?? null,
            roadVertices: 0,
            terrainVertices: 0,
        };
    }
    const material = scene.getMaterialByName("endless-asphalt") as PBRMaterial | null;
    const albedo = material?.albedoTexture ?? null;
    const road = scene.getMeshByName("endless-road");
    const terrain = scene.getMeshByName("endless-terrain");
    return {
        material: material?.name ?? null,
        albedo: albedo?.name ?? null,
        albedoReady: albedo?.isReady() ?? false,
        textures: scene.textures.length,
        chunks: worldStreamer?.activeChunks ?? 0,
        roadMaterial: road?.material?.name ?? null,
        terrainMaterial: terrain?.material?.name ?? null,
        roadVertices: road?.getTotalVertices() ?? 0,
        terrainVertices: terrain?.getTotalVertices() ?? 0,
    };
}
