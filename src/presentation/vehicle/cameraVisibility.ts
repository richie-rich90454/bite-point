import type { AbstractMesh, PointLight, SpotLight, TransformNode } from "../babylon";
import type { CameraMode } from "../CockpitController";
import type { DetailedCarLoader } from "./importedCar";

export function applyCameraVisibility(
    detailedCar: DetailedCarLoader,
    cockpitGroup: TransformNode,
    cockpitLight: PointLight | null,
    exteriorCabin: TransformNode,
    exteriorMeshes: AbstractMesh[],
    headlightSpots: SpotLight[],
    headlightsOn: boolean,
    mode: CameraMode,
): void {
    const showExterior = mode !== "cockpit";
    for (const light of headlightSpots) light.setEnabled(showExterior && headlightsOn);
    cockpitGroup.setEnabled(!showExterior);
    if (cockpitLight) cockpitLight.setEnabled(!showExterior);
    if (detailedCar.usingImportedCar) {
        detailedCar.importedCar?.setEnabled(showExterior);
        exteriorCabin.setEnabled(false);
        for (const mesh of exteriorMeshes) mesh.setEnabled(false);
        return;
    }
    if (detailedCar.carAssetPending) {
        // Keep the procedural model visible while the detailed model streams in.
        exteriorCabin.setEnabled(showExterior);
        for (const mesh of exteriorMeshes) mesh.setEnabled(showExterior);
        return;
    }
    exteriorCabin.setEnabled(showExterior);
    for (const mesh of exteriorMeshes) mesh.setEnabled(showExterior);
}
