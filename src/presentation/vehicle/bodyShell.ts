import type { Mesh, PBRMaterial } from "../babylon";
import type { BodyMaterials } from "./bodyMaterials";
import { BodySection } from "./bodySection";
import type { VehicleBuildDeps } from "./types";

export class BodyShell extends BodySection {
    private readonly paintMaterial: PBRMaterial;
    private readonly glassMaterial: PBRMaterial;
    private readonly trim: PBRMaterial;
    private readonly chrome: PBRMaterial;
    private readonly familyFace: PBRMaterial;
    private readonly highChrome: PBRMaterial;
    private readonly interior: PBRMaterial;
    private readonly carpet: PBRMaterial;

    constructor(
        deps: VehicleBuildDeps,
        materials: BodyMaterials,
        paintMaterial: PBRMaterial,
        glassMaterial: PBRMaterial,
    ) {
        super(deps);
        this.paintMaterial = paintMaterial;
        this.glassMaterial = glassMaterial;
        this.trim = materials.trim;
        this.chrome = materials.chrome;
        this.familyFace = materials.familyFace;
        this.highChrome = materials.highChrome;
        this.interior = materials.interior;
        this.carpet = materials.carpet;
    }

    build(): void {
        const { frontAxle, rearAxle, bodyCenterZ } = this.geometry;
        const { trim, chrome, familyFace, highChrome, interior, carpet } = this;
        this.addBox(
            "underbody",
            1.56,
            0.08,
            4.0,
            0,
            0.28,
            bodyCenterZ,
            carpet,
            this.carRoot,
            false,
        );

        const bodySections = [
            { z: -2.22, w: 0.52, bottom: 0.44, shoulder: 0.6, top: 0.82, topWidth: 0.39 },
            { z: -2.12, w: 0.55, bottom: 0.42, shoulder: 0.62, top: 0.84, topWidth: 0.41 },
            { z: -2.0, w: 0.69, bottom: 0.34, shoulder: 0.73, top: 0.94, topWidth: 0.54 },
            { z: -1.84, w: 0.78, bottom: 0.3, shoulder: 0.78, top: 0.99, topWidth: 0.62 },
            { z: -1.58, w: 0.84, bottom: 0.28, shoulder: 0.81, top: 1.02, topWidth: 0.67 },
            { z: -1.05, w: 0.855, bottom: 0.28, shoulder: 0.82, top: 1.035, topWidth: 0.7 },
            { z: -0.25, w: 0.86, bottom: 0.28, shoulder: 0.825, top: 1.04, topWidth: 0.71 },
            { z: 0.55, w: 0.855, bottom: 0.28, shoulder: 0.82, top: 1.03, topWidth: 0.7 },
            { z: 1.1, w: 0.84, bottom: 0.29, shoulder: 0.8, top: 1.015, topWidth: 0.67 },
            { z: 1.55, w: 0.8, bottom: 0.32, shoulder: 0.76, top: 0.985, topWidth: 0.61 },
            { z: 1.9, w: 0.72, bottom: 0.36, shoulder: 0.69, top: 0.93, topWidth: 0.53 },
            { z: 2.12, w: 0.58, bottom: 0.43, shoulder: 0.62, top: 0.85, topWidth: 0.43 },
        ];
        const lowerBody = this.createLoft(
            "body-shell",
            bodySections,
            this.paintMaterial,
            this.carRoot,
        );
        lowerBody.receiveShadows = true;

        const greenhouseSections = [
            { z: -1.95, w: 0.56, base: 0.98, roof: 1.02, roofWidth: 0.42 },
            { z: -1.78, w: 0.62, base: 0.99, roof: 1.14, roofWidth: 0.47 },
            { z: -1.55, w: 0.72, base: 1.0, roof: 1.29, roofWidth: 0.5 },
            { z: -1.3, w: 0.78, base: 1.015, roof: 1.4, roofWidth: 0.52 },
            { z: -1.0, w: 0.8, base: 1.025, roof: 1.45, roofWidth: 0.54 },
            { z: -0.4, w: 0.81, base: 1.03, roof: 1.475, roofWidth: 0.55 },
            { z: 0.12, w: 0.8, base: 1.03, roof: 1.465, roofWidth: 0.54 },
            { z: 0.38, w: 0.78, base: 1.025, roof: 1.36, roofWidth: 0.52 },
            { z: 0.56, w: 0.72, base: 1.02, roof: 1.18, roofWidth: 0.48 },
            { z: 0.68, w: 0.64, base: 1.01, roof: 1.03, roofWidth: 0.4 },
        ];
        this.createCabinLoft(
            "greenhouse",
            greenhouseSections,
            this.glassMaterial,
            this.exteriorCabin,
        );
        this.addBox(
            "roof-skin",
            1.16,
            0.045,
            1.4,
            0,
            1.497,
            -0.38,
            this.paintMaterial,
            this.exteriorCabin,
            false,
        );
        this.addBox(
            "roof-skin-front",
            0.9,
            0.04,
            0.32,
            0,
            1.49,
            0.18,
            this.paintMaterial,
            this.exteriorCabin,
            false,
        );

        const sideWindowAt = (
            side: number,
            name: string,
            z0: number,
            y0: number,
            z1: number,
            y1: number,
        ): Mesh => {
            return this.createQuad(
                name,
                [
                    [side * 0.816, y0, z0],
                    [side * 0.586, y1, z0],
                    [side * 0.586, y1, z1],
                    [side * 0.816, y0, z1],
                ],
                this.glassMaterial,
                this.exteriorCabin,
                false,
            );
        };
        for (const side of [-1, 1]) {
            sideWindowAt(side, `front-window-${side}`, 0.3, 1.08, -0.18, 1.43);
            sideWindowAt(side, `rear-window-${side}`, -0.28, 1.08, -1.5, 1.38);
            this.addBox(
                `side-window-panel-front-${side}`,
                0.02,
                0.32,
                0.5,
                side * 0.9,
                1.255,
                0.06,
                this.glassMaterial,
                this.exteriorCabin,
                false,
            );
            this.addBox(
                `side-window-panel-rear-${side}`,
                0.02,
                0.3,
                1.1,
                side * 0.9,
                1.25,
                -0.82,
                this.glassMaterial,
                this.exteriorCabin,
                false,
            );
            this.addBox(
                `window-trim-${side}`,
                0.016,
                0.022,
                1.65,
                side * 0.902,
                1.075,
                -0.55,
                highChrome,
                this.exteriorCabin,
                false,
            );
            this.addBox(
                `window-top-trim-${side}`,
                0.016,
                0.02,
                1.55,
                side * 0.902,
                1.425,
                -0.62,
                highChrome,
                this.exteriorCabin,
                false,
            );
            this.addBox(
                `b-pillar-outer-${side}`,
                0.045,
                0.4,
                0.065,
                side * 0.716,
                1.28,
                -0.235,
                familyFace,
                this.exteriorCabin,
                false,
            );
            this.addBox(
                `door-seam-${side}`,
                0.012,
                0.5,
                0.012,
                side * 0.902,
                0.68,
                0.36,
                familyFace,
                this.carRoot,
                false,
            );
            this.addBox(
                `door-seam-rear-${side}`,
                0.012,
                0.5,
                0.012,
                side * 0.902,
                0.68,
                -0.82,
                familyFace,
                this.carRoot,
                false,
            );
            this.addBox(
                `door-handle-${side}`,
                0.13,
                0.035,
                0.035,
                side * 0.916,
                0.93,
                0.08,
                highChrome,
                this.carRoot,
                false,
            );
            this.addBox(
                `door-handle-rear-${side}`,
                0.12,
                0.03,
                0.03,
                side * 0.912,
                0.93,
                -0.86,
                highChrome,
                this.carRoot,
                false,
            );
            this.addBox(
                `side-skirt-${side}`,
                0.1,
                0.1,
                2.5,
                side * 0.87,
                0.37,
                -0.22,
                familyFace,
                this.carRoot,
                false,
            );
            this.addBox(
                `beltline-${side}`,
                0.018,
                0.022,
                2.35,
                side * 0.872,
                1.045,
                -0.3,
                highChrome,
                this.carRoot,
                false,
            );
            this.addBox(
                `mirror-stalk-${side}`,
                0.14,
                0.045,
                0.045,
                side * 0.955,
                1.08,
                0.55,
                trim,
                this.carRoot,
                false,
            );
            this.addBox(
                `mirror-housing-${side}`,
                0.2,
                0.105,
                0.11,
                side * 1.06,
                1.09,
                0.55,
                this.paintMaterial,
                this.carRoot,
                false,
            );
            this.addBox(
                `mirror-glass-${side}`,
                0.15,
                0.075,
                0.012,
                side * 1.06,
                1.09,
                0.61,
                chrome,
                this.carRoot,
                false,
            );
            this.addBox(
                `fender-trim-${side}`,
                0.025,
                0.15,
                0.85,
                side * 0.91,
                0.66,
                frontAxle,
                familyFace,
                this.carRoot,
                false,
            );
            this.addBox(
                `fender-trim-rear-${side}`,
                0.025,
                0.15,
                0.85,
                side * 0.91,
                0.66,
                rearAxle,
                familyFace,
                this.carRoot,
                false,
            );
        }

        this.createQuad(
            "windshield-glass",
            [
                [-0.63, 1.04, 0.69],
                [0.63, 1.04, 0.69],
                [0.58, 1.455, 0.31],
                [-0.58, 1.455, 0.31],
            ],
            this.glassMaterial,
            this.exteriorCabin,
            false,
        );
        this.createQuad(
            "rear-glass",
            [
                [-0.5, 1.0, -1.96],
                [0.5, 1.0, -1.96],
                [0.5, 1.4, -1.52],
                [-0.5, 1.4, -1.52],
            ],
            this.glassMaterial,
            this.exteriorCabin,
            false,
        );
        for (const side of [-1, 1]) {
            this.addBox(
                `a-pillar-outer-${side}`,
                0.032,
                0.53,
                0.04,
                side * 0.735,
                1.24,
                0.47,
                familyFace,
                this.exteriorCabin,
                false,
            ).rotation.x = -0.66;
            this.addBox(
                `c-pillar-outer-${side}`,
                0.05,
                0.44,
                0.16,
                side * 0.7,
                1.23,
                -1.55,
                this.paintMaterial,
                this.exteriorCabin,
                false,
            ).rotation.x = 0.58;
        }
        this.addBox(
            "shark-fin",
            0.04,
            0.07,
            0.18,
            0,
            1.55,
            -1.31,
            familyFace,
            this.exteriorCabin,
            false,
        );
        this.addBox(
            "rear-spoiler",
            1.2,
            0.035,
            0.24,
            0,
            1.46,
            -1.52,
            this.paintMaterial,
            this.exteriorCabin,
            false,
        ).rotation.x = 0.1;
        this.addBox(
            "rear-body-cap",
            1.05,
            0.46,
            0.04,
            0,
            0.58,
            -2.14,
            this.paintMaterial,
            this.carRoot,
            false,
        );
        this.addBox(
            "front-body-cap",
            1.05,
            0.46,
            0.04,
            0,
            0.58,
            2.12,
            this.paintMaterial,
            this.carRoot,
            false,
        );
        this.addBox(
            "rear-bulkhead",
            1.16,
            0.42,
            0.04,
            0,
            1.2,
            -1.62,
            interior,
            this.cockpitGroup,
            false,
        );
        this.addBox(
            "parcel-shelf",
            1.2,
            0.04,
            0.34,
            0,
            1.18,
            -1.4,
            carpet,
            this.cockpitGroup,
            false,
        );
    }
}
