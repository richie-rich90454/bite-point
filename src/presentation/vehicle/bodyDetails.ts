import {
    Color3,
    CreateCylinder,
    CreatePlane,
    DynamicTexture,
    PBRMaterial,
    SpotLight,
    StandardMaterial,
    Vector3,
} from "../babylon";
import type { BodyMaterials } from "./bodyMaterials";
import { BodySection } from "./bodySection";
import type { VehicleBuildDeps } from "./types";

export interface BodyLightMaterials {
    headlight: StandardMaterial;
    brakeLight: StandardMaterial;
    reverseLight: StandardMaterial;
}

export class BodyDetails extends BodySection {
    private readonly paintMaterial: PBRMaterial;
    private readonly glassMaterial: PBRMaterial;
    private readonly familyFace: PBRMaterial;
    private readonly highChrome: PBRMaterial;
    private readonly chrome: PBRMaterial;
    private readonly headlamp: PBRMaterial;
    private readonly redLens: PBRMaterial;
    private readonly amberLens: PBRMaterial;
    private readonly headlightMaterial: StandardMaterial;
    private readonly brakeLightMaterial: StandardMaterial;
    private readonly reverseLightMaterial: StandardMaterial;
    private readonly headlightSpots: SpotLight[];

    constructor(
        deps: VehicleBuildDeps,
        materials: BodyMaterials,
        paintMaterial: PBRMaterial,
        glassMaterial: PBRMaterial,
        lights: BodyLightMaterials,
        headlightSpots: SpotLight[],
    ) {
        super(deps);
        this.paintMaterial = paintMaterial;
        this.glassMaterial = glassMaterial;
        this.familyFace = materials.familyFace;
        this.highChrome = materials.highChrome;
        this.chrome = materials.chrome;
        this.headlamp = materials.headlamp;
        this.redLens = materials.redLens;
        this.amberLens = materials.amberLens;
        this.headlightMaterial = lights.headlight;
        this.brakeLightMaterial = lights.brakeLight;
        this.reverseLightMaterial = lights.reverseLight;
        this.headlightSpots = headlightSpots;
    }

    build(): void {
        const { frontAxle } = this.geometry;
        const { familyFace, highChrome, chrome, headlamp, amberLens, redLens } = this;
        this.addBox("front-bumper", 1.8, 0.38, 0.2, 0, 0.55, frontAxle + 1.1, this.paintMaterial);
        this.addBox("rear-bumper", 1.78, 0.4, 0.2, 0, 0.54, -2.2, this.paintMaterial);
        this.addBox(
            "front-lip",
            1.62,
            0.12,
            0.16,
            0,
            0.34,
            frontAxle + 1.14,
            familyFace,
            this.carRoot,
            false,
        );
        this.addBox(
            "rear-diffuser",
            1.5,
            0.14,
            0.15,
            0,
            0.32,
            -2.27,
            familyFace,
            this.carRoot,
            false,
        );
        this.addBox(
            "grille",
            0.92,
            0.19,
            0.07,
            0,
            0.74,
            frontAxle + 1.16,
            familyFace,
            this.carRoot,
            false,
        );
        this.addBox(
            "grille-slat-top",
            0.92,
            0.015,
            0.02,
            0,
            0.8,
            frontAxle + 1.198,
            highChrome,
            this.carRoot,
            false,
        );
        this.addBox(
            "grille-slat-low",
            0.92,
            0.012,
            0.02,
            0,
            0.7,
            frontAxle + 1.198,
            highChrome,
            this.carRoot,
            false,
        );
        this.addBox(
            "lower-intake",
            1.02,
            0.13,
            0.08,
            0,
            0.43,
            frontAxle + 1.17,
            familyFace,
            this.carRoot,
            false,
        );
        this.addBox(
            "front-plate",
            0.44,
            0.11,
            0.025,
            0,
            0.57,
            frontAxle + 1.205,
            chrome,
            this.carRoot,
            false,
        );
        const badge = CreateCylinder(
            "front-badge",
            { diameter: 0.105, height: 0.02, tessellation: 24 },
            this.scene,
        );
        badge.rotation.x = Math.PI / 2;
        badge.position.set(0, 0.74, frontAxle + 1.21);
        badge.material = highChrome;
        badge.parent = this.carRoot;
        badge.isPickable = false;
        const badgeInner = CreateCylinder(
            "front-badge-inner",
            { diameter: 0.065, height: 0.022, tessellation: 20 },
            this.scene,
        );
        badgeInner.rotation.x = Math.PI / 2;
        badgeInner.position.set(0, 0.74, frontAxle + 1.215);
        badgeInner.material = familyFace;
        badgeInner.parent = this.carRoot;
        badgeInner.isPickable = false;

        for (const side of [-1, 1]) {
            this.addBox(
                `headlamp-${side}`,
                0.48,
                0.17,
                0.1,
                side * 0.55,
                0.9,
                frontAxle + 1.13,
                headlamp,
                this.carRoot,
                false,
            );
            this.addBox(
                `drl-${side}`,
                0.34,
                0.018,
                0.025,
                side * 0.55,
                0.95,
                frontAxle + 1.19,
                this.headlightMaterial,
                this.carRoot,
                false,
            );
            this.addBox(
                `headlamp-lens-${side}`,
                0.5,
                0.185,
                0.014,
                side * 0.55,
                0.9,
                frontAxle + 1.188,
                this.glassMaterial,
                this.carRoot,
                false,
            );
            const projector = CreateCylinder(
                `projector-${side}`,
                { diameter: 0.105, height: 0.035, tessellation: 20 },
                this.scene,
            );
            projector.rotation.x = Math.PI / 2;
            projector.position.set(side * 0.55, 0.89, frontAxle + 1.2);
            projector.material = highChrome;
            projector.parent = this.carRoot;
            projector.isPickable = false;
            this.addBox(
                `fog-${side}`,
                0.12,
                0.06,
                0.03,
                side * 0.63,
                0.43,
                frontAxle + 1.19,
                amberLens,
                this.carRoot,
                false,
            );
            this.addBox(
                `taillight-${side}`,
                0.49,
                0.18,
                0.055,
                side * 0.55,
                0.92,
                -2.16,
                redLens,
                this.carRoot,
                false,
            );
            this.addBox(
                `taillight-led-${side}`,
                0.42,
                0.02,
                0.01,
                side * 0.55,
                0.98,
                -2.198,
                this.brakeLightMaterial,
                this.carRoot,
                false,
            );
            this.addBox(
                `taillight-lens-${side}`,
                0.51,
                0.2,
                0.012,
                side * 0.55,
                0.92,
                -2.192,
                this.glassMaterial,
                this.carRoot,
                false,
            );
            this.addBox(
                `reverse-light-${side}`,
                0.11,
                0.05,
                0.02,
                side * 0.72,
                0.82,
                -2.19,
                this.reverseLightMaterial,
                this.carRoot,
                false,
            );
            this.addBox(
                `reflector-${side}`,
                0.1,
                0.045,
                0.02,
                side * 0.65,
                0.5,
                -2.2,
                redLens,
                this.carRoot,
                false,
            );
            this.addBox(
                `exhaust-${side}`,
                0.09,
                0.09,
                0.16,
                side * 0.34,
                0.3,
                -2.24,
                highChrome,
                this.carRoot,
                false,
            );
        }
        this.addBox("rear-plate", 0.44, 0.11, 0.02, 0, 0.6, -2.24, chrome, this.carRoot, false);
        const badgeTexture = new DynamicTexture(
            "golf-badge-texture",
            { width: 512, height: 128 },
            this.scene,
            true,
        );
        const badgeContext = badgeTexture.getContext() as unknown as CanvasRenderingContext2D;
        badgeContext.clearRect(0, 0, 512, 128);
        badgeContext.fillStyle = "#c9d0d4";
        badgeContext.font = '700 92px "Noto Sans"';
        badgeContext.textAlign = "center";
        badgeContext.textBaseline = "middle";
        badgeContext.fillText("Golf", 256, 66);
        badgeTexture.update(false);
        badgeTexture.hasAlpha = true;
        const badgeMaterial = new StandardMaterial("golf-badge-material", this.scene);
        badgeMaterial.diffuseTexture = badgeTexture;
        badgeMaterial.emissiveTexture = badgeTexture;
        badgeMaterial.useAlphaFromDiffuseTexture = true;
        badgeMaterial.backFaceCulling = false;
        badgeMaterial.specularColor = Color3.Black();
        const rearBadge = CreatePlane("golf-rear-badge", { width: 0.28, height: 0.07 }, this.scene);
        rearBadge.position.set(0, 0.78, -2.245);
        rearBadge.rotation.y = Math.PI;
        rearBadge.material = badgeMaterial;
        rearBadge.parent = this.carRoot;
        rearBadge.isPickable = false;
        this.addBox(
            "brake-light-bar",
            0.55,
            0.025,
            0.02,
            0,
            1.42,
            -1.66,
            this.brakeLightMaterial,
            this.exteriorCabin,
            false,
        );

        const headlightLeft = new SpotLight(
            "headlight-spot-left",
            new Vector3(0, 0, 0),
            new Vector3(0, -0.1, 1),
            Math.PI / 6.5,
            4,
            this.scene,
        );
        const headlightRight = new SpotLight(
            "headlight-spot-right",
            new Vector3(0, 0, 0),
            new Vector3(0, -0.1, 1),
            Math.PI / 6.5,
            4,
            this.scene,
        );
        for (const light of [headlightLeft, headlightRight]) {
            light.diffuse = new Color3(1, 0.92, 0.78);
            light.specular = new Color3(1, 0.95, 0.85);
            light.intensity = 0;
            light.range = 55;
            this.headlightSpots.push(light);
        }
        this.headlightSpots[0]!.position.set(-0.58, 0.86, 0);
        this.headlightSpots[1]!.position.set(0.58, 0.86, 0);
    }
}
