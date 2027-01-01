import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Engine } from "@babylonjs/core/Engines/engine";

export type RenderBackend = "webgl2";

export interface RenderEngineBundle {
    engine: AbstractEngine;
    backend: RenderBackend;
    canvas: HTMLCanvasElement;
}

export async function createRenderEngine(canvas: HTMLCanvasElement): Promise<RenderEngineBundle> {
    const engine = new Engine(
        canvas,
        true,
        { preserveDrawingBuffer: false, stencil: true, adaptToDeviceRatio: true },
        true,
    );
    return { engine, backend: "webgl2", canvas };
}
