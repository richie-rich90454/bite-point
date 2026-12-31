import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Engine } from "@babylonjs/core/Engines/engine";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";

export type RenderBackend = "webgpu" | "webgl2";

export interface RenderEngineBundle {
    engine: AbstractEngine;
    backend: RenderBackend;
}

export async function webGpuAvailable(): Promise<boolean> {
    if (typeof navigator === "undefined" || !("gpu" in navigator)) return false;
    try {
        const adapter = await navigator.gpu.requestAdapter();
        return adapter !== null;
    } catch {
        return false;
    }
}

async function createWebGpuEngine(canvas: HTMLCanvasElement): Promise<WebGPUEngine | null> {
    if (!(await webGpuAvailable())) return null;
    try {
        // WebGPU needs an async adapter and pipeline warm-up; any failure falls back to WebGL2.
        const engine = new WebGPUEngine(canvas, { adaptToDeviceRatio: true });
        await engine.initAsync();
        return engine;
    } catch (error) {
        console.warn("WebGPU initialisation failed, using WebGL2.", error);
        return null;
    }
}

export interface RenderEngineOptions {
    preferWebGpu?: boolean;
}

export async function createRenderEngine(
    canvas: HTMLCanvasElement,
    options: RenderEngineOptions = {},
): Promise<RenderEngineBundle> {
    if (options.preferWebGpu) {
        const webGpu = await createWebGpuEngine(canvas);
        if (webGpu) return { engine: webGpu, backend: "webgpu" };
    }
    const engine = new Engine(
        canvas,
        true,
        { preserveDrawingBuffer: false, stencil: true, adaptToDeviceRatio: true },
        true,
    );
    return { engine, backend: "webgl2" };
}
