import { TransformNode } from "../babylon";
import type { CockpitMaterials } from "./cockpitMaterials";
import { CockpitSection } from "./cockpitSection";
import type { CockpitHandles, VehicleBuildDeps } from "./types";

export class InteriorSeatsSteering extends CockpitSection {
    private readonly handles: CockpitHandles;

    constructor(deps: VehicleBuildDeps, mats: CockpitMaterials, handles: CockpitHandles) {
        super(deps, mats);
        this.handles = handles;
    }

    build(): void {
        const {
            seatMaterial,
            plaidMaterial,
            satin,
            softTouch,
            stitchThread,
            wheelLeather,
            piano,
            chrome,
        } = this.mats;
        // Front seats with sculpted cushions, bolsters, headrests and plaid inserts.
        for (const [label, x] of [
            ["driver", -0.36],
            ["passenger", 0.42],
        ] as Array<[string, number]>) {
            const seatBase = new TransformNode(`${label}-seat-base-node`, this.scene);
            seatBase.parent = this.cockpitGroup;
            seatBase.position.set(x, 0.47, -0.34);
            this.addSphere(
                `${label}-seat-cushion`,
                0,
                0.02,
                0,
                [0.49, 0.15, 0.52],
                seatMaterial,
                seatBase,
            );
            for (const side of [-1, 1]) {
                this.addCylinder(
                    `${label}-seat-cushion-bolster-${side}`,
                    0.1,
                    0.09,
                    0.44,
                    14,
                    side * 0.225,
                    0.045,
                    0.02,
                    seatMaterial,
                    [Math.PI / 2, 0, 0],
                    seatBase,
                );
            }
            this.addBox(
                `${label}-seat-plaid-cushion`,
                0.3,
                0.012,
                0.34,
                0,
                0.066,
                -0.02,
                plaidMaterial,
                seatBase,
            );
            this.addBox(
                `${label}-seat-rail-left`,
                0.04,
                0.04,
                0.46,
                -0.2,
                0.02,
                0,
                satin,
                seatBase,
            );
            this.addBox(
                `${label}-seat-rail-right`,
                0.04,
                0.04,
                0.46,
                0.2,
                0.02,
                0,
                satin,
                seatBase,
            );

            const seatBack = new TransformNode(`${label}-seat-back-node`, this.scene);
            seatBack.parent = this.cockpitGroup;
            seatBack.position.set(x, 0.78, -0.68);
            seatBack.rotation.x = -0.14;
            this.addBox(`${label}-seat-back-core`, 0.4, 0.54, 0.1, 0, 0, 0, seatMaterial, seatBack);
            for (const side of [-1, 1]) {
                this.addCylinder(
                    `${label}-seat-back-bolster-${side}`,
                    0.105,
                    0.095,
                    0.56,
                    14,
                    side * 0.215,
                    0.0,
                    0.01,
                    seatMaterial,
                    undefined,
                    seatBack,
                );
            }
            this.addBox(
                `${label}-seat-plaid-panel`,
                0.3,
                0.42,
                0.014,
                0,
                0,
                0.052,
                plaidMaterial,
                seatBack,
            );
            this.addBox(
                `${label}-seat-stitch-left`,
                0.006,
                0.42,
                0.012,
                -0.162,
                0,
                0.058,
                stitchThread,
                seatBack,
            );
            this.addBox(
                `${label}-seat-stitch-right`,
                0.006,
                0.42,
                0.012,
                0.162,
                0,
                0.058,
                stitchThread,
                seatBack,
            );
            this.addSphere(
                `${label}-headrest`,
                0,
                0.36,
                -0.015,
                [0.27, 0.2, 0.12],
                seatMaterial,
                seatBack,
            );
            this.addBox(
                `${label}-headrest-plaid`,
                0.15,
                0.12,
                0.008,
                0,
                0.36,
                0.046,
                plaidMaterial,
                seatBack,
            );
            for (const side of [-1, 1]) {
                this.addCylinder(
                    `${label}-headrest-post-${side}`,
                    0.014,
                    0.014,
                    0.1,
                    10,
                    side * 0.07,
                    0.255,
                    -0.02,
                    satin,
                    undefined,
                    seatBack,
                );
            }
            this.addBox(
                `${label}-seatbelt`,
                0.045,
                0.52,
                0.012,
                x + 0.15,
                0.82,
                -0.72,
                softTouch,
                this.cockpitGroup,
                [-0.14, 0, 0.07],
            );
        }

        // Rear bench silhouette behind the front seats.
        this.addBox("rear-bench", 1.06, 0.14, 0.48, 0.03, 0.5, -1.08, seatMaterial);
        this.addBox(
            "rear-bench-back",
            1.02,
            0.44,
            0.12,
            0.03,
            0.78,
            -1.35,
            seatMaterial,
            this.cockpitGroup,
            [0.16, 0, 0],
        );
        for (const side of [-1, 1]) {
            this.addSphere(
                "rear-headrest",
                0.03 + side * 0.27,
                1.04,
                -1.33,
                [0.25, 0.19, 0.11],
                seatMaterial,
            );
        }

        // Steering wheel: thick stitched rim, three spokes, hub, buttons, column and stalks.
        const wheelPivot = new TransformNode("steering-pivot", this.scene);
        wheelPivot.parent = this.cockpitGroup;
        wheelPivot.position.set(-0.36, 0.875, 0.36);
        wheelPivot.rotation.x = -0.34;
        const steeringSpin = new TransformNode("steering-spin", this.scene);
        steeringSpin.parent = wheelPivot;
        this.handles.steeringSpinNode = steeringSpin;
        this.addTorus(
            "steering-wheel",
            0.37,
            0.046,
            44,
            0,
            0,
            0,
            wheelLeather,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        this.addTorus(
            "steering-rim-stitch",
            0.388,
            0.004,
            44,
            0,
            0,
            -0.0215,
            stitchThread,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        for (const angle of [0.02, Math.PI - 0.02, Math.PI * 1.5]) {
            this.addBox(
                "steering-spoke",
                0.036,
                0.135,
                0.02,
                Math.cos(angle) * 0.105,
                Math.sin(angle) * 0.105,
                -0.006,
                softTouch,
                steeringSpin,
                [0, 0, angle - Math.PI / 2],
            );
            this.addBox(
                "steering-spoke-trim",
                0.018,
                0.1,
                0.006,
                Math.cos(angle) * 0.1,
                Math.sin(angle) * 0.1,
                -0.019,
                satin,
                steeringSpin,
                [0, 0, angle - Math.PI / 2],
            );
        }
        this.addCylinder(
            "steering-hub",
            0.12,
            0.12,
            0.04,
            28,
            0,
            0,
            0,
            wheelLeather,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        this.addCylinder(
            "steering-hub-face",
            0.092,
            0.092,
            0.012,
            28,
            0,
            0,
            -0.024,
            piano,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        this.addTorus(
            "steering-badge-ring",
            0.05,
            0.006,
            24,
            0,
            0,
            -0.031,
            chrome,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        this.addCylinder(
            "steering-badge",
            0.04,
            0.04,
            0.006,
            24,
            0,
            0,
            -0.033,
            satin,
            [Math.PI / 2, 0, 0],
            steeringSpin,
        );
        for (const side of [-1, 1]) {
            for (const vertical of [-1, 1]) {
                this.addBox(
                    "steering-button",
                    0.026,
                    0.011,
                    0.008,
                    side * 0.074,
                    vertical * 0.013,
                    -0.018,
                    piano,
                    steeringSpin,
                );
            }
        }
        this.addCylinder("steering-column", 0.05, 0.05, 0.26, 14, -0.36, 0.878, 0.5, softTouch, [
            Math.PI / 2,
            0,
            0,
        ]);
        this.addCylinder("steering-shroud", 0.075, 0.115, 0.24, 18, -0.36, 0.878, 0.5, softTouch, [
            Math.PI / 2,
            0,
            0,
        ]);
        this.addBox("stalk-left", 0.14, 0.016, 0.018, -0.48, 0.888, 0.44, softTouch);
        this.addBox("stalk-left-cap", 0.022, 0.028, 0.028, -0.555, 0.888, 0.44, satin);
        this.addBox("stalk-right", 0.12, 0.016, 0.018, -0.24, 0.852, 0.44, softTouch);
        this.addBox("stalk-right-cap", 0.022, 0.028, 0.028, -0.185, 0.852, 0.44, satin);
    }
}
