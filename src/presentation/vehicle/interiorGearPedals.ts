import {
    Color3,
    CreateBox,
    CreateCylinder,
    CreatePlane,
    CreateSphere,
    DirectionalLight,
    DynamicTexture,
    PointLight,
    StandardMaterial,
    TransformNode,
    Vector3,
} from "../babylon";
import type { CockpitMaterials } from "./cockpitMaterials";
import { CockpitSection } from "./cockpitSection";
import type { CockpitHandles, VehicleBuildDeps } from "./types";

export class InteriorGearPedals extends CockpitSection {
    private readonly handles: CockpitHandles;
    private readonly leverBase: Vector3;

    constructor(
        deps: VehicleBuildDeps,
        mats: CockpitMaterials,
        handles: CockpitHandles,
        leverBase: Vector3,
    ) {
        super(deps, mats);
        this.handles = handles;
        this.leverBase = leverBase;
    }

    build(): void {
        const { satin, leather, chrome, rubber } = this.mats;
        // Gear lever, boot, stitched knob with shift pattern.
        this.addCylinder(
            "gear-boot-ring",
            0.135,
            0.135,
            0.012,
            24,
            this.leverBase.x,
            this.leverBase.y - 0.1,
            this.leverBase.z,
            satin,
        );
        const leverBoot = CreateCylinder(
            "gear-boot",
            { diameterTop: 0.056, diameterBottom: 0.15, height: 0.11, tessellation: 18 },
            this.scene,
        );
        leverBoot.position.set(this.leverBase.x, this.leverBase.y - 0.045, this.leverBase.z);
        leverBoot.material = leather;
        leverBoot.parent = this.cockpitGroup;
        const arm = CreateCylinder(
            "gear-lever-arm",
            { diameter: 0.022, height: 1, tessellation: 12 },
            this.scene,
        );
        arm.material = satin;
        arm.parent = this.cockpitGroup;
        arm.isPickable = false;
        const knob = CreateSphere("gear-knob", { diameter: 0.07, segments: 20 }, this.scene);
        knob.material = leather;
        knob.parent = this.cockpitGroup;
        knob.isPickable = false;
        const knobCollar = CreateCylinder(
            "gear-knob-collar",
            { diameterTop: 0.038, diameterBottom: 0.032, height: 0.035, tessellation: 16 },
            this.scene,
        );
        knobCollar.position.y = -0.035;
        knobCollar.material = satin;
        knobCollar.parent = knob;
        knobCollar.isPickable = false;
        const shiftPatternTexture = new DynamicTexture(
            "gear-shift-pattern-texture",
            { width: 128, height: 128 },
            this.scene,
            true,
        );
        const shiftContext =
            shiftPatternTexture.getContext() as unknown as CanvasRenderingContext2D;
        shiftContext.fillStyle = "#101214";
        shiftContext.fillRect(0, 0, 128, 128);
        shiftContext.strokeStyle = "#c9b690";
        shiftContext.fillStyle = "#c9b690";
        shiftContext.lineWidth = 5;
        shiftContext.beginPath();
        shiftContext.moveTo(28, 34);
        shiftContext.lineTo(28, 96);
        shiftContext.moveTo(64, 34);
        shiftContext.lineTo(64, 96);
        shiftContext.moveTo(100, 34);
        shiftContext.lineTo(100, 96);
        shiftContext.moveTo(28, 65);
        shiftContext.lineTo(100, 65);
        shiftContext.stroke();
        shiftContext.font = '700 20px "Noto Sans"';
        shiftContext.textAlign = "center";
        shiftContext.textBaseline = "middle";
        shiftContext.fillText("1", 28, 22);
        shiftContext.fillText("3", 64, 22);
        shiftContext.fillText("5", 100, 22);
        shiftContext.fillText("2", 28, 108);
        shiftContext.fillText("4", 64, 108);
        shiftContext.fillText("6", 100, 108);
        shiftPatternTexture.update(false);
        const shiftPatternMaterial = new StandardMaterial("gear-shift-pattern", this.scene);
        shiftPatternMaterial.diffuseTexture = shiftPatternTexture;
        shiftPatternMaterial.emissiveTexture = shiftPatternTexture;
        shiftPatternMaterial.emissiveColor = new Color3(0.4, 0.37, 0.31);
        shiftPatternMaterial.specularColor = Color3.Black();
        shiftPatternMaterial.backFaceCulling = false;
        const shiftPattern = CreatePlane(
            "gear-shift-pattern-cap",
            { width: 0.038, height: 0.038 },
            this.scene,
        );
        shiftPattern.rotation.x = -Math.PI / 2;
        shiftPattern.position.y = 0.0355;
        shiftPattern.material = shiftPatternMaterial;
        shiftPattern.parent = knob;
        shiftPattern.isPickable = false;

        const handbrakePivot = new TransformNode("handbrake-pivot", this.scene);
        handbrakePivot.parent = this.cockpitGroup;
        handbrakePivot.position.set(0.25, 0.5, 0.04);
        handbrakePivot.rotation.x = -0.18;
        this.handles.handbrakePivot = handbrakePivot;
        const handbrakeBoot = CreateCylinder(
            "handbrake-boot",
            { diameterTop: 0.03, diameterBottom: 0.09, height: 0.07, tessellation: 16 },
            this.scene,
        );
        handbrakeBoot.position.y = 0.02;
        handbrakeBoot.material = leather;
        handbrakeBoot.parent = handbrakePivot;
        handbrakeBoot.isPickable = false;
        const handbrakeShaft = CreateCylinder(
            "handbrake-shaft",
            { diameter: 0.016, height: 0.18, tessellation: 12 },
            this.scene,
        );
        handbrakeShaft.position.y = 0.11;
        handbrakeShaft.material = satin;
        handbrakeShaft.parent = handbrakePivot;
        handbrakeShaft.isPickable = false;
        const handbrakeGrip = CreateCylinder(
            "handbrake-grip",
            { diameterTop: 0.026, diameterBottom: 0.034, height: 0.11, tessellation: 18 },
            this.scene,
        );
        handbrakeGrip.position.y = 0.215;
        handbrakeGrip.material = leather;
        handbrakeGrip.parent = handbrakePivot;
        handbrakeGrip.isPickable = false;
        const handbrakeButton = CreateCylinder(
            "handbrake-button",
            { diameter: 0.014, height: 0.022, tessellation: 12 },
            this.scene,
        );
        handbrakeButton.position.set(0, 0.272, 0.006);
        handbrakeButton.material = chrome;
        handbrakeButton.parent = handbrakePivot;
        handbrakeButton.isPickable = false;

        // Pedals (kept at the original mount points so travel animation still reads).
        const pedalPositions: Array<[string, number]> = [
            ["clutch", -0.55],
            ["brake", -0.44],
            ["throttle", -0.33],
        ];
        for (const [name, x] of pedalPositions) {
            const pedal = CreateBox(
                `pedal-${name}`,
                { width: 0.078, height: 0.135, depth: 0.026 },
                this.scene,
            );
            pedal.position.set(x, 0.29, 0.42);
            pedal.rotation.x = -0.35;
            pedal.material = satin;
            pedal.parent = this.cockpitGroup;
            pedal.isPickable = false;
            for (const offset of [-0.036, 0, 0.036]) {
                const grip = CreateBox(
                    `pedal-grip-${name}`,
                    { width: 0.062, height: 0.009, depth: 0.009 },
                    this.scene,
                );
                grip.position.set(0, offset, 0.015);
                grip.material = rubber;
                grip.parent = pedal;
                grip.isPickable = false;
            }
            this.handles.pedalMeshes.push({ mesh: pedal, baseY: 0.29, baseRotation: -0.35 });
        }
        const deadPedal = CreateBox(
            "dead-pedal",
            { width: 0.1, height: 0.17, depth: 0.024 },
            this.scene,
        );
        deadPedal.position.set(-0.65, 0.31, 0.44);
        deadPedal.rotation.x = -0.35;
        deadPedal.rotation.z = 0.12;
        deadPedal.material = satin;
        deadPedal.parent = this.cockpitGroup;
        deadPedal.isPickable = false;
        for (const offset of [-0.045, 0, 0.045]) {
            const grip = CreateBox(
                "dead-pedal-grip",
                { width: 0.08, height: 0.009, depth: 0.009 },
                this.scene,
            );
            grip.position.set(0, offset, 0.014);
            grip.material = rubber;
            grip.parent = deadPedal;
            grip.isPickable = false;
        }

        // Warm cabin fill so the sculpted surfaces read without the sun (excluded from cockpit).
        const cabinLamp = new PointLight(
            "cockpit-ambient",
            new Vector3(-0.16, 1.12, 0.1),
            this.scene,
        );
        cabinLamp.parent = this.cockpitGroup;
        cabinLamp.diffuse = new Color3(1, 0.86, 0.7);
        cabinLamp.specular = new Color3(1, 0.84, 0.66);
        cabinLamp.intensity = 0.85;
        cabinLamp.range = 3.2;
        this.handles.cockpitLight = cabinLamp;

        const cockpitFill = new DirectionalLight(
            "cockpit-fill",
            new Vector3(0.25, -0.9, 0.3),
            this.scene,
        );
        cockpitFill.diffuse = new Color3(1, 0.94, 0.86);
        cockpitFill.specular = new Color3(0.5, 0.47, 0.42);
        cockpitFill.intensity = 1.4;
        cockpitFill.includedOnlyMeshes = this.cockpitGroup.getChildMeshes();
    }
}
