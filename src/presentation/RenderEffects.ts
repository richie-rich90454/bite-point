import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
import { SSRRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssrRenderingPipeline";
import type { UserSettings } from "../settings/SettingsRepository";
import type { RenderBackend } from "./EngineFactory";

export class RenderEffects {
    readonly pipeline: DefaultRenderingPipeline;
    private ssao: SSAO2RenderingPipeline | null = null;
    private ssr: SSRRenderingPipeline | null = null;
    private ssaoFailed = false;
    private ssrFailed = false;

    constructor(
        private readonly scene: Scene,
        private readonly camera: Camera,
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

    get hasAmbientOcclusion(): boolean {
        return this.ssao !== null;
    }

    get hasScreenSpaceReflections(): boolean {
        return this.ssr !== null;
    }

    apply(settings: UserSettings, adaptiveLevel: number): void {
        const enabled = settings.quality !== "low" && adaptiveLevel < 2;
        const high = settings.quality === "high" && adaptiveLevel === 0;
        this.pipeline.bloomEnabled = settings.bloom && enabled;
        this.pipeline.bloomWeight = high ? 0.2 : 0.15;
        this.pipeline.fxaaEnabled = true;
        this.pipeline.samples = high ? 4 : 1;
        this.pipeline.sharpenEnabled = enabled;
        this.pipeline.grainEnabled = false;
        this.pipeline.chromaticAberrationEnabled = false;
        this.syncSsao(settings.quality !== "low" && adaptiveLevel === 0);
        this.syncSsr(high);
    }

    private syncSsao(wanted: boolean): void {
        if (!wanted) {
            this.ssao?.dispose(false);
            this.ssao = null;
            return;
        }
        if (this.ssao || this.ssaoFailed) return;
        try {
            const ssao = new SSAO2RenderingPipeline(
                "ssao2",
                this.scene,
                { ssaoRatio: 0.75, blurRatio: 1 },
                [this.camera],
                false,
            );
            ssao.samples = 12;
            ssao.radius = 2.2;
            ssao.totalStrength = 0.85;
            ssao.maxZ = 140;
            ssao.minZAspect = 0.2;
            ssao.expensiveBlur = true;
            ssao.bilateralSamples = 8;
            ssao.bilateralSoften = 0.5;
            this.ssao = ssao;
        } catch (error) {
            console.warn("Ambient occlusion unavailable.", error);
            this.ssaoFailed = true;
        }
    }

    private syncSsr(wanted: boolean): void {
        if (!wanted) {
            if (this.ssr) this.ssr.isEnabled = false;
            return;
        }
        if (this.ssr) {
            this.ssr.isEnabled = true;
            return;
        }
        if (this.ssrFailed) return;
        try {
            const ssr = new SSRRenderingPipeline("ssr", this.scene, [this.camera], false);
            if (!ssr.isSupported) {
                ssr.dispose();
                this.ssrFailed = true;
                return;
            }
            ssr.strength = 0.55;
            ssr.maxDistance = 120;
            ssr.thickness = 0.35;
            ssr.step = 1;
            ssr.blurDispersionStrength = 0.04;
            ssr.reflectivityThreshold = 0.06;
            this.ssr = ssr;
        } catch (error) {
            console.warn("Screen-space reflections unavailable.", error);
            this.ssrFailed = true;
        }
    }

    dispose(): void {
        this.ssr?.dispose();
        this.ssr = null;
        this.ssao?.dispose(false);
        this.ssao = null;
        this.pipeline.dispose();
    }
}
