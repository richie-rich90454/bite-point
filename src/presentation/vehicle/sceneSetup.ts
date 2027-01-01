import { Color3, Color4, Scene } from "../babylon";
import type { Texture } from "../babylon";

export function configureVehicleScene(scene: Scene, getSkyLevel: () => number): void {
    scene.clearColor = Color4.FromHexString("#b6c9d6ff");
    scene.ambientColor = new Color3(0.26, 0.28, 0.31);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.00072;
    scene.fogColor = new Color3(0.72, 0.79, 0.85);
    const imageProcessing = scene.imageProcessingConfiguration;
    imageProcessing.toneMappingEnabled = true;
    imageProcessing.toneMappingType = 1;
    imageProcessing.exposure = 1.04;
    imageProcessing.contrast = 1.14;
    imageProcessing.vignetteEnabled = true;
    imageProcessing.vignetteWeight = 2.1;
    imageProcessing.vignetteStretch = 0.25;
    imageProcessing.vignetteColor = new Color4(0.015, 0.02, 0.03, 1);
    scene.onReadyObservable.addOnce(() => {
        const material = scene.getMaterialByName("photographic-sky-material") as {
            reflectionTexture?: Texture | null;
        } | null;
        if (material?.reflectionTexture) {
            material.reflectionTexture.level = getSkyLevel();
        }
    });
}
