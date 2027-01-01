import { CreateBox, CreateCylinder, CreateTorus, TransformNode } from "../babylon";
import type { PBRMaterial } from "../babylon";
import type { BodyMaterials } from "./bodyMaterials";
import { BodySection } from "./bodySection";
import type { VehicleBuildDeps, WheelVisual } from "./types";

export class BodyWheels extends BodySection {
    private readonly rubber: PBRMaterial;
    private readonly lowChrome: PBRMaterial;
    private readonly rim: PBRMaterial;
    private readonly highChrome: PBRMaterial;
    private readonly redLens: PBRMaterial;
    private readonly familyFace: PBRMaterial;
    private readonly carpet: PBRMaterial;
    private readonly wheels: WheelVisual[];

    constructor(deps: VehicleBuildDeps, materials: BodyMaterials, wheels: WheelVisual[]) {
        super(deps);
        this.rubber = materials.rubber;
        this.lowChrome = materials.lowChrome;
        this.rim = materials.rim;
        this.highChrome = materials.highChrome;
        this.redLens = materials.redLens;
        this.familyFace = materials.familyFace;
        this.carpet = materials.carpet;
        this.wheels = wheels;
    }

    build(): void {
        const { halfWidth, frontAxle, rearAxle, wheelRadius, wheelWidth } = this.geometry;
        const { rubber, lowChrome, rim, highChrome, redLens, familyFace, carpet } = this;
        for (let index = 0; index < 4; index += 1) {
            const front = index < 2;
            const left = index % 2 === 0;
            const wheelRoot = new TransformNode(`wheel-root-${index}`, this.scene);
            wheelRoot.parent = this.carRoot;
            wheelRoot.position.set(
                left ? -(halfWidth + 0.085) : halfWidth + 0.085,
                wheelRadius,
                front ? frontAxle : rearAxle,
            );
            const spin = new TransformNode(`wheel-spin-${index}`, this.scene);
            spin.parent = wheelRoot;
            const tire = CreateCylinder(
                `tire-${index}`,
                { diameter: wheelRadius * 2.02, height: wheelWidth, tessellation: 40 },
                this.scene,
            );
            tire.rotation.z = Math.PI / 2;
            tire.material = rubber;
            tire.parent = spin;
            tire.isPickable = false;
            tire.receiveShadows = true;
            this.shadows.addShadowCaster(tire, true);
            const sidewall = CreateTorus(
                `sidewall-${index}`,
                { diameter: wheelRadius * 1.55, thickness: 0.035, tessellation: 32 },
                this.scene,
            );
            sidewall.rotation.z = Math.PI / 2;
            sidewall.material = rubber;
            sidewall.parent = spin;
            sidewall.isPickable = false;
            const rimMesh = CreateCylinder(
                `rim-${index}`,
                { diameter: wheelRadius * 1.3, height: wheelWidth + 0.015, tessellation: 32 },
                this.scene,
            );
            rimMesh.rotation.z = Math.PI / 2;
            rimMesh.material = lowChrome;
            rimMesh.parent = spin;
            rimMesh.isPickable = false;
            const rimFace = CreateCylinder(
                `rim-face-${index}`,
                { diameter: wheelRadius * 1.16, height: wheelWidth + 0.02, tessellation: 32 },
                this.scene,
            );
            rimFace.rotation.z = Math.PI / 2;
            rimFace.material = rim;
            rimFace.parent = spin;
            rimFace.isPickable = false;
            for (let spokeIndex = 0; spokeIndex < 5; spokeIndex += 1) {
                const spoke = CreateBox(
                    `spoke-${index}-${spokeIndex}`,
                    { width: 0.035, height: 0.24, depth: 0.035 },
                    this.scene,
                );
                spoke.position.set(0, 0.12, 0);
                const spokePivot = new TransformNode(
                    `spoke-pivot-${index}-${spokeIndex}`,
                    this.scene,
                );
                spokePivot.parent = spin;
                spokePivot.rotation.x = (spokeIndex / 5) * Math.PI * 2;
                spoke.parent = spokePivot;
                spoke.material = highChrome;
                spoke.isPickable = false;
            }
            const hub = CreateCylinder(
                `hub-${index}`,
                { diameter: 0.12, height: wheelWidth + 0.05, tessellation: 20 },
                this.scene,
            );
            hub.rotation.z = Math.PI / 2;
            hub.material = highChrome;
            hub.parent = spin;
            hub.isPickable = false;
            const disc = CreateCylinder(
                `brake-disc-${index}`,
                { diameter: 0.31, height: 0.025, tessellation: 28 },
                this.scene,
            );
            disc.rotation.z = Math.PI / 2;
            disc.position.set(left ? 0.08 : -0.08, 0, 0);
            disc.material = lowChrome;
            disc.parent = wheelRoot;
            disc.isPickable = false;
            const caliper = CreateBox(
                `caliper-${index}`,
                { width: 0.045, height: 0.11, depth: 0.06 },
                this.scene,
            );
            caliper.position.set(left ? 0.09 : -0.09, 0.11, -0.13);
            caliper.material = redLens;
            caliper.parent = wheelRoot;
            caliper.isPickable = false;
            const side = left ? -1 : 1;
            const axle = front ? frontAxle : rearAxle;
            const arch = CreateTorus(
                `wheel-arch-${index}`,
                { diameter: wheelRadius * 2.28, thickness: 0.042, tessellation: 32 },
                this.scene,
            );
            arch.rotation.z = Math.PI / 2;
            arch.position.set(side * (halfWidth + 0.062), wheelRadius, axle);
            arch.material = familyFace;
            arch.parent = this.carRoot;
            arch.isPickable = false;
            const liner = CreateCylinder(
                `wheel-well-${index}`,
                {
                    diameter: wheelRadius * 2.12,
                    height: wheelWidth + 0.04,
                    tessellation: 28,
                },
                this.scene,
            );
            liner.rotation.z = Math.PI / 2;
            liner.position.set(side * (halfWidth + 0.085 - 0.14), wheelRadius, axle);
            liner.material = carpet;
            liner.parent = this.carRoot;
            liner.isPickable = false;
            this.wheels.push({ root: wheelRoot, spin, angle: 0 });
        }
    }
}
