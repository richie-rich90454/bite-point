import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import type { UserSettings } from "../settings/SettingsRepository";
import type { RenderBackend } from "./EngineFactory";

// Post effects are kept intentionally small: the full-screen SSAO2/SSR pipelines
// produced black frames on some WebGL2 drivers, and WebGPU's 16 inter-stage
// variable limit breaks the multi-pass bloom/sharpen stack (validation errors).
export class RenderEffects {
    pipeline: DefaultRenderingPipeline | null = null;

    constructor(
        scene: Scene,
        camera: Camera,
        private readonly backend: RenderBackend,
    ) {
        if (backend === "webgpu") return;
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
        const pipeline = this.pipeline;
        if (!pipeline) return;
        const enabled = settings.quality !== "low" && adaptiveLevel < 2;
        const high = settings.quality === "high" && adaptiveLevel === 0;
        pipeline.bloomEnabled = settings.bloom && enabled;
        pipeline.bloomWeight = high ? 0.2 : 0.15;
        pipeline.fxaaEnabled = true;
        // 1 = no MSAA render targets. FXAA covers edges and multisampled targets
        // caused black frames on several mobile/WebGL2 drivers.
        pipeline.samples = 1;
        pipeline.sharpenEnabled = enabled;
        pipeline.grainEnabled = false;
        pipeline.chromaticAberrationEnabled = false;
    }

    dispose(): void {
        this.pipeline?.dispose();
        this.pipeline = null;
    }
}
