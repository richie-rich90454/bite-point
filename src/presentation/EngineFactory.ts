import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Engine } from "@babylonjs/core/Engines/engine";

export type RenderBackend = "webgpu" | "webgl2";

export interface RenderEngineBundle {
    engine: AbstractEngine;
    backend: RenderBackend;
    /** May be a fresh canvas when WebGPU failed after claiming the original context. */
    canvas: HTMLCanvasElement;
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

export function replaceCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    return fresh;
}

interface WebGpuAttempt {
    engine: AbstractEngine | null;
    canvas: HTMLCanvasElement;
}

async function tryCreateWebGpuEngine(canvas: HTMLCanvasElement): Promise<WebGpuAttempt | null> {
    if (!(await webGpuAvailable())) return null;
    let WebGPUEngine: typeof import("@babylonjs/core/Engines/webgpuEngine").WebGPUEngine;
    try {
        // Loaded on demand so WebGL2 users never download the WebGPU engine and WGSL shaders.
        ({ WebGPUEngine } = await import("@babylonjs/core/Engines/webgpuEngine"));
    } catch (error) {
        console.warn("WebGPU engine chunk failed to load, using WebGL2.", error);
        return null;
    }

    // Probe on a throwaway canvas. A failed WebGPU init cannot be reused by WebGL2,
    // so failing on the real canvas would poison it and prevent the fallback.
    try {
        const probe = document.createElement("canvas");
        probe.width = 64;
        probe.height = 64;
        const probeEngine = new WebGPUEngine(probe, { adaptToDeviceRatio: false });
        try {
            await probeEngine.initAsync();
        } finally {
            probeEngine.dispose();
        }
    } catch (error) {
        console.warn("WebGPU probe failed, using WebGL2.", error);
        return null;
    }

    let targetCanvas = canvas;
    try {
        const engine = new WebGPUEngine(targetCanvas, { adaptToDeviceRatio: true });
        try {
            await engine.initAsync();
        } catch (error) {
            engine.dispose();
            targetCanvas = replaceCanvas(targetCanvas);
            throw error;
        }
        return { engine, canvas: targetCanvas };
    } catch (error) {
        console.warn("WebGPU initialisation failed, using WebGL2.", error);
        return { engine: null, canvas: targetCanvas };
    }
}

export interface RenderEngineOptions {
    /** Auto-selects WebGPU when a real adapter is present. Set false to force WebGL2. */
    preferWebGpu?: boolean;
}

export async function createRenderEngine(
    canvas: HTMLCanvasElement,
    options: RenderEngineOptions = {},
): Promise<RenderEngineBundle> {
    let targetCanvas = canvas;
    if (options.preferWebGpu !== false) {
        const webGpu = await tryCreateWebGpuEngine(canvas);
        if (webGpu?.engine) {
            return { engine: webGpu.engine, backend: "webgpu", canvas: webGpu.canvas };
        }
        if (webGpu) targetCanvas = webGpu.canvas;
    }
    const engine = new Engine(
        targetCanvas,
        true,
        { preserveDrawingBuffer: false, stencil: true, adaptToDeviceRatio: true },
        true,
    );
    return { engine, backend: "webgl2", canvas: targetCanvas };
}
