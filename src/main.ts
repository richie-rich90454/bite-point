import { SimulatorApplication } from "./app/SimulatorApplication";
import {
    createRenderEngine,
    replaceCanvas,
    type RenderEngineBundle,
} from "./presentation/EngineFactory";

function registerServiceWorker(): void {
    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
    const url = new URL("./sw.js", window.location.href).pathname;
    void navigator.serviceWorker.register(url, { scope: "./" }).catch((error) => {
        console.warn("Offline cache unavailable.", error);
    });
}

async function boot(): Promise<void> {
    await document.fonts.ready.catch(() => undefined);
    const canvas = document.getElementById("render-canvas");
    const uiRoot = document.getElementById("ui-root");
    const errorElement = document.getElementById("boot-error");
    if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
        throw new Error("Application markup is incomplete.");
    }
    try {
        let forceWebGl = new URLSearchParams(window.location.search).get("webgl") === "1";
        try {
            if (window.sessionStorage.getItem("bite-point.force-webgl") === "1") forceWebGl = true;
        } catch {
            // Session storage can be blocked in private modes; URL flag still works.
        }
        let engineBundle: RenderEngineBundle = await createRenderEngine(canvas, {
            preferWebGpu: !forceWebGl,
        });
        let app: SimulatorApplication;
        try {
            app = new SimulatorApplication(engineBundle.canvas, uiRoot, engineBundle);
        } catch (error) {
            if (engineBundle.backend !== "webgpu") throw error;
            // WebGPU can initialise and still fail when building the scene; retry once on WebGL2
            // with a fresh canvas so the old WebGPU context cannot block the fallback.
            console.warn("WebGPU scene setup failed, retrying on WebGL2.", error);
            engineBundle.engine.dispose();
            const freshCanvas = replaceCanvas(engineBundle.canvas);
            engineBundle = await createRenderEngine(freshCanvas, { preferWebGpu: false });
            app = new SimulatorApplication(engineBundle.canvas, uiRoot, engineBundle);
        }
        app.start();
        if (engineBundle.backend === "webgpu") {
            // If WebGPU initialises but never presents a frame (driver/shader stall),
            // reload once on WebGL2 instead of leaving the user on a black canvas.
            window.setTimeout(() => {
                if (document.hidden) return;
                try {
                    const frames = window.bitePoint?.snapshot().frames ?? 0;
                    if (frames > 0) return;
                    window.sessionStorage.setItem("bite-point.force-webgl", "1");
                    const url = new URL(window.location.href);
                    url.searchParams.set("webgl", "1");
                    window.location.replace(url.toString());
                } catch {
                    // Leave the page alone if session storage or navigation is unavailable.
                }
            }, 10000);
        }
        registerServiceWorker();
        window.addEventListener("error", (event) => {
            console.error(event.error);
        });
        window.addEventListener("unhandledrejection", (event) => {
            console.error(event.reason);
        });
    } catch (error) {
        const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
        if (errorElement) {
            errorElement.hidden = false;
            errorElement.textContent = `Bite Point could not start.\n\n${message}\n\nCheck the vehicle configuration and WebGPU or WebGL2 support, then reload.`;
        }
        console.error(error);
    }
}

void boot();
