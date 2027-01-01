import {
    CreateBox,
    CreateRibbon,
    Mesh,
    StandardMaterial,
    TransformNode,
    Vector3,
} from "../babylon";
import type { CockpitMaterials } from "./cockpitMaterials";
import { CockpitSection } from "./cockpitSection";
import type { CockpitHandles, VehicleBuildDeps } from "./types";

export class InteriorDash extends CockpitSection {
    private readonly handles: CockpitHandles;
    private readonly speedoMaxKph: number;
    private readonly tachMaxRpm: number;
    private readonly redlineRpm: number;

    constructor(
        deps: VehicleBuildDeps,
        mats: CockpitMaterials,
        handles: CockpitHandles,
        speedoMaxKph: number,
        tachMaxRpm: number,
        redlineRpm: number,
    ) {
        super(deps, mats);
        this.handles = handles;
        this.speedoMaxKph = speedoMaxKph;
        this.tachMaxRpm = tachMaxRpm;
        this.redlineRpm = redlineRpm;
    }

    build(): void {
        const {
            carpet,
            interior,
            leather,
            stitchThread,
            piano,
            carbon,
            softTouch,
            trim,
            rubber,
            satin,
            ambientStripMaterial,
            stitchStripMaterial,
            needleMaterial,
            speedNeedleMaterial,
            hoodPaint,
        } = this.mats;
        // Cabin floor and console tunnel.
        this.addBox("cockpit-floor", 1.42, 0.035, 2.4, 0, 0.22, -0.25, carpet);
        this.addBox("driver-footwell", 0.58, 0.02, 0.72, -0.36, 0.25, 0.44, carpet);
        this.addBox("passenger-footwell", 0.58, 0.02, 0.72, 0.42, 0.25, 0.44, carpet);
        this.addBox("front-bulkhead", 1.42, 0.4, 0.06, 0, 0.41, 0.9, carpet);
        this.addBox("kick-panel-left", 0.05, 0.42, 0.62, -0.7, 0.44, 0.66, carpet);
        this.addBox("kick-panel-right", 0.05, 0.42, 0.62, 0.7, 0.44, 0.66, carpet);
        this.addBox("transmission-tunnel", 0.26, 0.18, 1.35, 0.02, 0.36, -0.18, carpet);
        this.addBox("center-console", 0.24, 0.2, 0.72, 0.02, 0.52, -0.03, interior);
        this.addBox("console-armrest", 0.22, 0.05, 0.32, 0.02, 0.652, -0.2, leather);
        this.addBox("console-stitch-left", 0.006, 0.004, 0.3, -0.074, 0.678, -0.2, stitchThread);
        this.addBox("console-stitch-right", 0.006, 0.004, 0.3, 0.114, 0.678, -0.2, stitchThread);
        this.addBox("console-trim", 0.2, 0.012, 0.44, 0.02, 0.63, 0.1, piano);
        this.addBox("console-carbon", 0.18, 0.004, 0.3, 0.02, 0.641, 0.12, carbon);

        // Hood, cowl and wipers seen through the windshield.
        const hoodProfile: Array<[number, number]> = [
            [0.86, 0.922],
            [1.0, 0.93],
            [1.3, 0.938],
            [1.7, 0.935],
            [2.08, 0.91],
            [2.15, 0.88],
        ];
        const hoodPaths: Vector3[][] = [];
        for (let column = 0; column <= 14; column += 1) {
            const x = -0.74 + (1.48 * column) / 14;
            const ax = Math.abs(x) / 0.74;
            const drop = 0.045 * ax * ax;
            hoodPaths.push(
                hoodProfile.map(([z, y]) => new Vector3(x, y - drop, z - 0.035 * ax * ax)),
            );
        }
        const hoodSurface = CreateRibbon(
            "cockpit-hood",
            { pathArray: hoodPaths, closePath: false, sideOrientation: Mesh.DOUBLESIDE },
            this.scene,
        );
        hoodSurface.material = hoodPaint;
        hoodSurface.parent = this.cockpitGroup;
        hoodSurface.isPickable = false;
        this.addBox("hood-crease-left", 0.012, 0.01, 1.05, -0.4, 0.936, 1.48, softTouch);
        this.addBox("hood-crease-right", 0.012, 0.01, 1.05, 0.4, 0.936, 1.48, softTouch);
        this.addBox("windshield-base-trim", 1.3, 0.024, 0.045, 0, 0.905, 0.968, softTouch);
        this.addBox(
            "wiper-left",
            0.48,
            0.009,
            0.012,
            -0.12,
            0.942,
            1.0,
            trim,
            this.cockpitGroup,
            [0, 0.08, 0.05],
        );
        this.addBox(
            "wiper-right",
            0.42,
            0.009,
            0.012,
            0.24,
            0.94,
            0.99,
            trim,
            this.cockpitGroup,
            [0, -0.06, 0.04],
        );
        const wiperPivotNode = new TransformNode("wiper-pivot", this.scene);
        wiperPivotNode.parent = this.cockpitGroup;
        wiperPivotNode.position.set(-0.36, 0.94, 0.98);

        // Sculpted dashboard: wrap-around top pad, trimmed belt and soft-touch knee bolster.
        const dashUpper: Array<[number, number]> = [
            [0.402, 0.842],
            [0.404, 0.874],
            [0.432, 0.904],
            [0.487, 0.923],
            [0.563, 0.935],
            [0.665, 0.942],
            [0.775, 0.947],
            [0.868, 0.945],
            [0.924, 0.934],
            [0.952, 0.912],
            [0.958, 0.882],
        ];
        const dashLower: Array<[number, number]> = [
            [0.402, 0.57],
            [0.398, 0.65],
            [0.396, 0.73],
            [0.399, 0.79],
            [0.402, 0.825],
            [0.402, 0.842],
        ];
        this.dashSurface("dashboard-top", dashUpper, leather);
        this.dashSurface("dashboard-lower", dashLower, softTouch);
        this.dashSurface(
            "defrost-vent",
            [
                [0.825, 0.95],
                [0.885, 0.947],
            ],
            rubber,
        );
        this.stripAcross("dashboard-trim-strip", 0.812, 0.842, -0.006, satin);
        this.stripAcross("dash-ambient-strip", 0.8035, 0.8095, -0.012, ambientStripMaterial);
        this.stripAcross("dash-carbon-inlay", 0.7, 0.796, -0.008, carbon, 0.2, 0.63);
        this.stripAcross("dash-inlay-border-top", 0.796, 0.803, -0.01, satin, 0.2, 0.63);
        this.stripAcross("dash-inlay-border-bottom", 0.693, 0.7, -0.01, satin, 0.2, 0.63);

        const stitchTopPoints: Vector3[] = [];
        for (let index = 0; index <= 26; index += 1) {
            const x = -0.66 + (1.32 * index) / 26;
            stitchTopPoints.push(
                new Vector3(x, 0.921 + 0.002 + this.wrapDy(x), 0.492 + this.wrapDz(x)),
            );
        }
        this.createLineStrip(
            "dash-stitch-top",
            stitchTopPoints,
            new Vector3(0, 0, 0.007),
            stitchStripMaterial,
            34,
        );
        const stitchBrowPoints: Vector3[] = [];
        for (let index = 0; index <= 26; index += 1) {
            const x = -0.66 + (1.32 * index) / 26;
            stitchBrowPoints.push(
                new Vector3(x, 0.876 + this.wrapDy(x), 0.397 + this.wrapDz(x) - 0.009),
            );
        }
        this.createLineStrip(
            "dash-stitch-brow",
            stitchBrowPoints,
            new Vector3(0, 0.005, 0),
            stitchStripMaterial,
            34,
        );

        // Glovebox seam and handle on the passenger side.
        const gloveboxPoints: Vector3[] = [];
        for (let index = 0; index <= 10; index += 1) {
            const x = 0.21 + (0.4 * index) / 10;
            gloveboxPoints.push(
                new Vector3(x, 0.762 + this.wrapDy(x), 0.396 + this.wrapDz(x) - 0.006),
            );
        }
        this.createLineStrip(
            "glovebox-seam",
            gloveboxPoints,
            new Vector3(0, 0.003, 0),
            stitchStripMaterial,
            10,
        );
        this.addBox(
            "glovebox-handle",
            0.11,
            0.018,
            0.018,
            0.41,
            0.792 + this.wrapDy(0.41),
            0.39 + this.wrapDz(0.41) - 0.004,
            satin,
        );

        // Instrument binnacle arch with recessed analogue dials.
        const binnacleProfile: Array<[number, number]> = [
            [0.75, 0.95],
            [0.72, 1.01],
            [0.685, 1.05],
            [0.645, 1.08],
            [0.6, 1.09],
            [0.562, 1.064],
        ];
        const binnaclePaths: Vector3[][] = [];
        for (let column = 0; column <= 12; column += 1) {
            const x = -0.545 + (0.37 * column) / 12;
            const t = (x + 0.36) / 0.185;
            const drop = -0.024 * t * t;
            binnaclePaths.push(
                binnacleProfile.map(([z, y]) => new Vector3(x, y + drop, z + 0.012 * t * t)),
            );
        }
        const binnacleHood = CreateRibbon(
            "binnacle-hood",
            { pathArray: binnaclePaths, closePath: false, sideOrientation: Mesh.DOUBLESIDE },
            this.scene,
        );
        binnacleHood.material = leather;
        binnacleHood.parent = this.cockpitGroup;
        binnacleHood.isPickable = false;
        const binnacleStitch: Vector3[] = [];
        for (let index = 0; index <= 10; index += 1) {
            const x = -0.5 + (0.28 * index) / 10;
            const t = (x + 0.36) / 0.185;
            binnacleStitch.push(new Vector3(x, 1.093 - 0.024 * t * t, 0.618 + 0.012 * t * t));
        }
        this.createLineStrip(
            "binnacle-stitch",
            binnacleStitch,
            new Vector3(0, 0, 0.005),
            stitchStripMaterial,
            12,
        );

        const gaugeTilt = new TransformNode("gauge-tilt", this.scene);
        gaugeTilt.parent = this.cockpitGroup;
        gaugeTilt.position.set(-0.36, 1.006, 0.63);
        gaugeTilt.rotation.x = 0.12;
        this.addBox("gauge-backing", 0.376, 0.17, 0.02, 0, -0.01, 0.032, piano, gaugeTilt);
        this.addBox("gauge-brow-trim", 0.392, 0.007, 0.012, 0, 0.082, 0.012, satin, gaugeTilt);
        const tachMaterial = this.createDialMaterial(
            "gauge-tach",
            this.createDialTexture(
                "gauge-tach-texture",
                this.tachMaxRpm / 1000,
                "rpm x1000",
                Math.min(0.95, this.redlineRpm / this.tachMaxRpm),
            ),
        );
        this.handles.tachDialMaterial = tachMaterial;
        const speedMaterial = this.createDialMaterial(
            "gauge-speed",
            this.createDialTexture("gauge-speed-texture", this.speedoMaxKph, "km/h", 0.82),
        );
        this.handles.speedDialMaterial = speedMaterial;
        const dials: Array<{
            name: string;
            offset: number;
            face: StandardMaterial;
            needle: StandardMaterial;
        }> = [
            { name: "tach", offset: -0.09, face: tachMaterial, needle: needleMaterial },
            { name: "speed", offset: 0.09, face: speedMaterial, needle: speedNeedleMaterial },
        ];
        for (const dial of dials) {
            this.addTorus(
                `gauge-bezel-${dial.name}`,
                0.16,
                0.012,
                28,
                dial.offset,
                0,
                0.006,
                satin,
                [Math.PI / 2, 0, 0],
                gaugeTilt,
            );
            const face = this.createPanel(
                `gauge-face-${dial.name}`,
                0.148,
                0.148,
                dial.face,
                gaugeTilt,
            );
            face.position.set(dial.offset, 0, 0.004);
            const needlePivot = new TransformNode(`gauge-needle-${dial.name}`, this.scene);
            needlePivot.parent = gaugeTilt;
            needlePivot.position.set(dial.offset, 0, -0.006);
            needlePivot.rotation.z = 2.4;
            const needle = CreateBox(
                `gauge-needle-mesh-${dial.name}`,
                { width: 0.006, height: 0.06, depth: 0.003 },
                this.scene,
            );
            needle.position.y = 0.028;
            needle.material = dial.needle;
            needle.parent = needlePivot;
            needle.isPickable = false;
            if (dial.name === "tach") this.handles.tachNeedleNode = needlePivot;
            else this.handles.speedNeedleNode = needlePivot;
        }
    }
}
