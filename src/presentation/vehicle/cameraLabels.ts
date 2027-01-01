import type { CameraMode } from "../CockpitController";

export function cameraModeLabel(mode: CameraMode): string {
    return mode === "cockpit" ? "Cockpit" : mode === "hood" ? "Hood" : "Exterior";
}
