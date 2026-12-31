import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import type { UserSettings } from "../settings/SettingsRepository";
import type { RenderBackend } from "./EngineFactory";

// Post effects are kept intentionally small: the full-screen SSAO2/SSR pipelines
// produced black frames on some WebGL2 drivers and cost far more than they added.
export class RenderEffects {
    readonly pipeline: DefaultRenderingPipeline;

    constructor(
        scene: Scene,
        camera: Camera,
        private readonly backend: RenderBackend,
    ) {
        this.pipeline = new DefaultRenderingPipeline("post-pipeline", true, scene, [camera]);
        this.pipeline.fxaaEnabled = true;
        this.pipeline.bloomEnabled = true;
        this.pipeline.bloomThreshold = 0.84;
        this.pipeline.bloomWeight = 0.16;
        this.pipeline.bloomKernel = 64;
        this.pipeline.sharpenEnabled = true;
        this.pipeline.sharpen.edgeAmount = 0.08;
        this.pipeline.sharpen.colorAmount = 1;
        this.pipeline.chromaticAberrationEnabled = false;
        this.pipeline.grainEnabled = false;
        this.pipeline.imageProcessingEnabled = true;
    }

    get backendLabel(): RenderBackend {
        return this.backend;
    }

    apply(settings: UserSettings, adaptiveLevel: number): void {
        const enabled = settings.quality !== "low" && adaptiveLevel < 2;
        const high = settings.quality === "high" && adaptiveLevel === 0;
        this.pipeline.bloomEnabled = settings.bloom && enabled;
        this.pipeline.bloomWeight = high ? 0.2 : 0.15;
        this.pipeline.fxaaEnabled = true;
        // 1 = no MSAA render targets. FXAA covers edges and multisampled targets
        // caused black frames on several mobile/WebGL2 drivers.
        this.pipeline.samples = 1;
        this.pipeline.sharpenEnabled = enabled;
        this.pipeline.grainEnabled = false;
        this.pipeline.chromaticAberrationEnabled = false;
    }

    dispose(): void {
        this.pipeline.dispose();
    }
}
