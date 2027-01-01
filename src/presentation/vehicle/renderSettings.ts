import { MotionBlurPostProcess } from "../babylon";
import type { AbstractEngine, Scene } from "../babylon";
import type { UserSettings } from "../../settings/SettingsRepository";
import type { CockpitController } from "../CockpitController";
import type { RenderEffects } from "../RenderEffects";
import type { CityStreamer } from "../world/CityStreamer";
import { tuneRoadSurface } from "./atmosphere";

export interface RenderSettingsDeps {
    engine: AbstractEngine;
    scene: Scene;
    effects: RenderEffects | null;
    motionBlur: MotionBlurPostProcess | null;
    cityStreamer: CityStreamer;
    cockpit: CockpitController;
    adaptiveLevel: number;
    wetSurface: boolean;
}

export function applyRenderSettings(
    deps: RenderSettingsDeps,
    settings: UserSettings,
): MotionBlurPostProcess | null {
    const adaptiveScale = deps.adaptiveLevel === 0 ? 1 : deps.adaptiveLevel === 1 ? 0.82 : 0.65;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    deps.engine.setHardwareScalingLevel(1 / (pixelRatio * settings.renderScale * adaptiveScale));
    deps.scene.shadowsEnabled = settings.shadows && deps.adaptiveLevel < 2;
    deps.effects?.apply(settings, deps.adaptiveLevel);
    tuneRoadSurface(deps.scene, deps.wetSurface);
    deps.cityStreamer.setDetailLevel(settings.quality === "low" ? 0 : 1);
    let motionBlur = deps.motionBlur;
    const enabled = settings.motionBlur && settings.quality !== "low" && deps.adaptiveLevel < 2;
    if (enabled && !motionBlur) {
        motionBlur = new MotionBlurPostProcess(
            "speed-motion-blur",
            deps.scene,
            1,
            deps.cockpit.camera,
        );
        motionBlur.motionStrength = 0.35;
        motionBlur.motionBlurSamples = 12;
    } else if (!enabled && motionBlur) {
        motionBlur.dispose();
        motionBlur = null;
    }
    const anisotropy =
        settings.textureQuality === "low" ? 2 : settings.textureQuality === "medium" ? 4 : 8;
    for (const texture of deps.scene.textures) {
        texture.anisotropicFilteringLevel = anisotropy;
    }
    deps.cockpit.setFov(settings.fovDegrees);
    deps.cockpit.setShake(settings.cameraShake);
    return motionBlur;
}
