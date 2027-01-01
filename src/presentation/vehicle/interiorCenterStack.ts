import { TransformNode, Vector3 } from "../babylon";
import type { CockpitMaterials } from "./cockpitMaterials";
import { CockpitSection } from "./cockpitSection";
import type { VehicleBuildDeps } from "./types";

export class InteriorCenterStack extends CockpitSection {
    constructor(deps: VehicleBuildDeps, mats: CockpitMaterials) {
        super(deps, mats);
    }

    build(): void {
        const {
            softTouch,
            piano,
            satin,
            stitchThread,
            screenMaterial,
            hazardMaterial,
            headliner,
            stitchStripMaterial,
            leather,
            grilleMaterial,
            ambientStripMaterial,
            mirrorMaterial,
        } = this.mats;
        // Center stack: piano fascia, display, vents, climate dials and switches.
        const stack = new TransformNode("center-stack", this.scene);
        stack.parent = this.cockpitGroup;
        stack.position.set(0.055, 0.78, 0.325);
        stack.rotation.x = 0.12;
        this.addBox(
            "center-stack-housing",
            0.3,
            0.34,
            0.2,
            0.055,
            0.76,
            0.45,
            softTouch,
            this.cockpitGroup,
            [0.12, 0, 0],
        );
        this.addBox("infotainment-bezel", 0.3, 0.345, 0.026, 0, 0.005, 0.014, piano, stack);
        this.addBox("infotainment-frame", 0.25, 0.158, 0.006, 0, 0.063, 0.003, satin, stack);
        const infoScreen = this.createPanel(
            "infotainment-screen",
            0.234,
            0.14,
            screenMaterial,
            stack,
        );
        infoScreen.position.set(0, 0.063, -0.006);
        this.addVent("center-vent-left", -0.061, 0.146, -0.004, 0.112, 0.04, stack);
        this.addVent("center-vent-right", 0.061, 0.146, -0.004, 0.112, 0.04, stack);
        for (const [index, x] of [-0.062, 0.062].entries()) {
            this.addCylinder(
                `climate-dial-${index}`,
                0.046,
                0.05,
                0.022,
                22,
                x,
                -0.072,
                -0.004,
                satin,
                [Math.PI / 2, 0, 0],
                stack,
            );
            this.addTorus(
                `climate-dial-ring-${index}`,
                0.054,
                0.005,
                22,
                x,
                -0.072,
                0.004,
                piano,
                [Math.PI / 2, 0, 0],
                stack,
            );
            this.addBox(
                `climate-dial-marker-${index}`,
                0.004,
                0.014,
                0.004,
                x,
                -0.062,
                -0.016,
                stitchThread,
                stack,
            );
        }
        this.addCylinder(
            "climate-dial-volume",
            0.028,
            0.028,
            0.018,
            20,
            0.0,
            -0.072,
            -0.006,
            satin,
            [Math.PI / 2, 0, 0],
            stack,
        );
        this.addBox("hazard-bezel", 0.06, 0.03, 0.008, 0, -0.136, -0.001, satin, stack);
        this.addBox("hazard-button", 0.048, 0.02, 0.01, 0, -0.136, -0.006, hazardMaterial, stack);
        this.addCylinder(
            "start-button-ring",
            0.036,
            0.036,
            0.012,
            20,
            0.096,
            -0.136,
            -0.004,
            satin,
            [Math.PI / 2, 0, 0],
            stack,
        );
        this.addCylinder(
            "start-button",
            0.022,
            0.022,
            0.014,
            18,
            0.096,
            -0.136,
            -0.008,
            piano,
            [Math.PI / 2, 0, 0],
            stack,
        );
        this.addBox(
            "center-stack-stitch",
            0.26,
            0.004,
            0.006,
            0,
            -0.166,
            -0.002,
            stitchStripMaterial,
            stack,
        );

        this.addVent(
            "dash-vent-left",
            -0.6,
            0.876,
            0.452,
            0.115,
            0.048,
            this.cockpitGroup,
            [0.12, -0.18, 0],
        );
        this.addVent(
            "dash-vent-passenger",
            0.415,
            0.876,
            0.442,
            0.125,
            0.048,
            this.cockpitGroup,
            [0.12, 0.12, 0],
        );

        // Header, slim pillars, visors and mirror.
        this.addBox("headliner", 1.24, 0.018, 1.36, 0, 1.456, -0.34, headliner);
        this.addBox("windshield-header", 1.2, 0.03, 0.07, 0, 1.432, 0.31, headliner);
        for (const side of [-1, 1]) {
            this.addStrut(
                `windshield-pillar-${side}`,
                new Vector3(side * 0.652, 1.005, 0.7),
                new Vector3(side * 0.605, 1.425, 0.325),
                0.04,
                softTouch,
                10,
            );
            this.addBox(
                `sun-visor-${side}`,
                0.37,
                0.012,
                0.1,
                side * 0.34,
                1.437,
                0.255,
                headliner,
            );
            this.addBox(
                `sun-visor-hinge-${side}`,
                0.03,
                0.02,
                0.03,
                side * 0.545,
                1.425,
                0.3,
                satin,
            );
            this.addBox(
                `window-sill-${side}`,
                0.05,
                0.035,
                1.3,
                side * 0.685,
                1.0,
                -0.15,
                softTouch,
            );
            this.addCylinder(
                `window-sill-roll-${side}`,
                0.056,
                0.056,
                1.32,
                12,
                side * 0.682,
                1.002,
                -0.15,
                softTouch,
                [Math.PI / 2, 0, 0],
            );
            this.addBox(
                `b-pillar-trim-${side}`,
                0.05,
                0.42,
                0.07,
                side * 0.672,
                1.19,
                -0.7,
                softTouch,
            );
        }
        const mirror = new TransformNode("rear-view-mirror", this.scene);
        mirror.parent = this.cockpitGroup;
        mirror.position.set(-0.24, 1.365, 0.4);
        mirror.rotation.set(-0.18, 0.06, 0);
        this.addBox("rear-view-mirror-housing", 0.15, 0.042, 0.02, 0, 0, 0, piano, mirror);
        const mirrorGlass = this.createPanel(
            "rear-view-mirror-glass",
            0.13,
            0.03,
            mirrorMaterial,
            mirror,
        );
        mirrorGlass.position.set(0, 0, -0.0115);
        this.addBox(
            "rear-view-stem",
            0.012,
            0.07,
            0.012,
            0,
            0.05,
            0.03,
            softTouch,
            mirror,
            [0.55, 0, 0],
        );

        // Door panels with armrests, handles, speakers and ambient line.
        for (const side of [-1, 1]) {
            this.addBox(`door-card-${side}`, 0.04, 0.68, 1.2, side * 0.706, 0.6, -0.18, leather);
            this.addBox(
                `door-card-upper-${side}`,
                0.046,
                0.11,
                1.22,
                side * 0.703,
                0.955,
                -0.18,
                softTouch,
            );
            this.addBox(
                `door-card-insert-${side}`,
                0.02,
                0.24,
                0.9,
                side * 0.69,
                0.74,
                -0.2,
                softTouch,
            );
            this.addCylinder(
                `door-armrest-${side}`,
                0.07,
                0.07,
                0.54,
                16,
                side * 0.636,
                0.8,
                -0.22,
                softTouch,
                [Math.PI / 2, 0, 0],
            );
            this.addBox(
                `door-handle-pocket-${side}`,
                0.024,
                0.05,
                0.17,
                side * 0.684,
                0.9,
                0.14,
                piano,
            );
            this.addBox(
                `door-handle-${side}`,
                0.018,
                0.018,
                0.13,
                side * 0.671,
                0.908,
                0.14,
                satin,
            );
            this.addTorus(
                `door-speaker-ring-${side}`,
                0.158,
                0.012,
                24,
                side * 0.682,
                0.585,
                -0.28,
                satin,
                [0, 0, Math.PI / 2],
            );
            this.addCylinder(
                `door-speaker-${side}`,
                0.142,
                0.142,
                0.012,
                24,
                side * 0.692,
                0.585,
                -0.28,
                grilleMaterial,
                [0, 0, Math.PI / 2],
            );
            this.addBox(
                `door-ambient-${side}`,
                0.008,
                0.006,
                1.05,
                side * 0.683,
                0.872,
                -0.16,
                ambientStripMaterial,
            );
            this.addBox(`door-trim-${side}`, 0.01, 0.012, 1.06, side * 0.686, 0.86, -0.16, satin);
            this.addBox(
                `door-top-trim-${side}`,
                0.012,
                0.008,
                1.24,
                side * 0.674,
                0.992,
                -0.15,
                satin,
            );
            this.addBox(
                `door-top-stitch-${side}`,
                0.006,
                0.005,
                1.22,
                side * 0.681,
                0.94,
                -0.18,
                stitchThread,
            );
            this.addBox(
                `door-stitch-${side}`,
                0.006,
                0.005,
                1.08,
                side * 0.683,
                0.918,
                -0.18,
                stitchThread,
            );
        }
    }
}
