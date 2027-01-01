import { TransformNode } from "../babylon";
import type { Scene, ShadowGenerator } from "../babylon";
import type { CarKit } from "./carKits";
import { kitFor } from "./carKits";
import { type AppearanceBounds, type AppearanceWheel, type KitContext } from "./carKitContext";
import { addAero } from "./carAeroKit";
import { addFrontAndRear } from "./carFrontKit";
import { addLights, addFineDetails } from "./carTrimKit";

export type { AppearanceBounds, AppearanceWheel } from "./carKitContext";

export function applyCarAppearance(
    scene: Scene,
    root: TransformNode,
    modelId: string,
    bounds: AppearanceBounds,
    wheels: AppearanceWheel[],
    shadows: ShadowGenerator,
): void {
    const kit: CarKit = kitFor(modelId);
    const parent = new TransformNode(`car-kit-${modelId}`, scene);
    parent.parent = root;
    const ctx: KitContext = {
        root,
        scene,
        shadows,
        bounds,
        wheels,
        materials: new Map(),
        parent,
    };
    addAero(ctx, kit);
    addFrontAndRear(ctx, kit);
    addLights(ctx, kit);
    addFineDetails(ctx, kit);
}
