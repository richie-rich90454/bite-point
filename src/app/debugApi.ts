import type { BitePointDebugApi } from "../vite-env";
import type { SimulatorApplication } from "./SimulatorApplication";

export function createDebugApi(app: SimulatorApplication): BitePointDebugApi {
    return {
        snapshot: () => {
            const state = app.simulation.getRenderState(0);
            return {
                started: app.started,
                scenarioId: app.scenarios.current.id,
                scenarioStatus: app.scenarios.status,
                gear: state.gear,
                carId: app.selectedCar.id,
                mapId: app.selectedMap.id,
                redlineRpm: app.config.engine.redlineRpm,
                speedoMaxKph: app.renderer.speedometerMaxKph,
                gearLabel: state.gearLabel,
                speedKph: state.speedKph,
                rpm: state.rpm,
                running: state.engineRunning,
                clutchPedal: state.clutchPedal,
                clutchMode: state.clutchMode,
                x: state.pose.x,
                y: state.pose.y,
                shifterGate: state.shifterGate,
                shifterSlot: state.shifterSlot,
                shifterGrabbed: state.shifterGrabbed,
                pauseOpen: app.ui.pauseOpen,
                helpOpen: app.ui.helpOpen,
                telemetryOpen: app.ui.telemetryOpen,
                replaying: app.replay !== null,
                worldMode: app.renderer.activeWorldMode,
                renderBackend: app.renderer.renderBackend,
                frames: app.renderedFrames,
                handlingMode: app.simulation.handlingMode,
                musicKey: app.audio.currentMusicKey,
                roadDistance: app.renderer.worldStreamer?.distanceAlongRoad ?? 0,
                activeChunks: app.renderer.activeChunks,
                fps: app.renderer.getFps(),
                stepsLastFrame: app.clock.stats().stepsLastFrame,
                simulatedTimeS: app.clock.stats().simulatedTimeS,
                throttle: state.throttle,
                brake: state.brake,
                handbrake: state.handbrake,
                launchControlActive: state.launchControlActive ?? false,
                launchControlPhase: state.launchControlPhase ?? "idle",
                engineTorqueNm: state.engineTorqueNm,
                wheelOmegas: state.wheels.map((wheel) => wheel.omega),
                clutchModeDetail: state.clutchMode,
                surfaceMu: state.sessionSurfaceMu,
            };
        },
        startScenario: (id) => app.startScenario(id),
        pause: () => app.ui.openPause("drive"),
        resume: () => app.resume(),
        world: () => app.renderer.worldDiagnostics,
        debug: () => {
            const scene = app.renderer.scene;
            const cockpit = scene.getTransformNodeByName("cockpit-interior");
            const camera = scene.activeCamera;
            const children = cockpit?.getChildMeshes() ?? [];
            return {
                camera: camera ? [camera.position.x, camera.position.y, camera.position.z] : null,
                cameraMode: app.renderer.cameraMode,
                cockpitEnabled: cockpit?.isEnabled() ?? false,
                cockpitChildren: children.length,
                cockpitVisible: children.filter((mesh) => mesh.isEnabled() && mesh.isVisible)
                    .length,
                importedCar: scene.getTransformNodeByName("imported-car")?.isEnabled() ?? false,
                exteriorCabin: scene.getTransformNodeByName("exterior-cabin")?.isEnabled() ?? false,
                activeMeshes: scene.getActiveMeshes().length,
            };
        },
    };
}
