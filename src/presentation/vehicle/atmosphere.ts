import {
    Color3,
    Color4,
    DirectionalLight,
    HemisphericLight,
    PBRMaterial,
    Scene,
    Texture,
} from "../babylon";
import { getAtmospherePreset } from "../world/MapAtmosphere";

export function applySceneAtmosphere(
    scene: Scene,
    mapId: string,
    theme?: string,
): { skyLevel: number; wet: boolean } {
    const preset = getAtmospherePreset(mapId, theme);
    scene.clearColor = Color4.FromHexString(preset.clearColor);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = preset.fogDensity;
    scene.fogColor = Color3.FromHexString(preset.fogColor);
    scene.environmentIntensity = preset.environmentIntensity;
    const sun = scene.getLightByName("sun") as DirectionalLight | null;
    if (sun) {
        sun.direction.set(...preset.sunDirection);
        sun.diffuse = Color3.FromHexString(preset.sunColor);
        sun.specular = Color3.FromHexString(preset.sunColor);
        sun.intensity = preset.sunIntensity;
    }
    const ambient = scene.getLightByName("sky-light") as HemisphericLight | null;
    if (ambient) {
        ambient.diffuse = Color3.FromHexString(preset.ambientColor);
        ambient.groundColor = Color3.FromHexString(preset.ambientGround);
        ambient.intensity = preset.ambientIntensity;
    }
    const imageProcessing = scene.imageProcessingConfiguration;
    imageProcessing.exposure = preset.exposure;
    imageProcessing.contrast = preset.contrast;
    imageProcessing.vignetteWeight = preset.vignetteWeight;
    const skyMaterial = scene.getMaterialByName("photographic-sky-material") as {
        reflectionTexture?: Texture | null;
    } | null;
    if (skyMaterial?.reflectionTexture) {
        skyMaterial.reflectionTexture.level = preset.skyLevel;
    }
    return {
        skyLevel: preset.skyLevel,
        wet: mapId === "city-center" || mapId === "bridge-crossing",
    };
}

export function tuneRoadSurface(scene: Scene, wet: boolean): void {
    for (const name of ["city-road-aligned", "endless-asphalt", "training-asphalt"]) {
        const material = scene.getMaterialByName(name);
        if (!(material instanceof PBRMaterial)) continue;
        material.roughness = wet ? 0.48 : 0.94;
        material.metallic = wet ? 0.14 : 0.03;
        material.environmentIntensity = wet ? 1.35 : 1.0;
    }
}
