import type { ThemeKit } from "./ThemeKit";
import { CountryThemeBuilder } from "./CountryTheme";
import { RoadSignatures } from "./MapSignaturesRoads";

/** Endless Curves: countryside lanes with farms, village greens, a pub, mill pond and stone bridge. */
export class EndlessCurvesMap {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        new CountryThemeBuilder(this.kit).buildCountry();
        new RoadSignatures(this.kit).buildEndlessCurves();
        this.buildVillagePub();
        this.buildMillPond();
        this.buildFarmShop();
        this.buildStoneBridge();
    }

    private buildVillagePub(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1280, 90)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 1280) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 17);
            const base = this.ground(s + 26, lateral);
            // Two-storey village pub with a hanging sign, chimney and beer garden.
            this.kit.addBox("pub-ground-floor", M.wallA, s + 26, lateral, 10, 3.2, 8, base);
            this.kit.addBox("pub-upper-floor", M.wallB, s + 26, lateral, 9.4, 2.8, 7.4, base + 3.2);
            this.kit.place(
                M.boxSource("pub-roof-a", M.roof),
                s + 26,
                lateral,
                base + 6.8,
                11.4,
                0.5,
                4.4,
                0,
                0.55,
            );
            this.kit.place(
                M.boxSource("pub-roof-b", M.roof),
                s + 26,
                lateral,
                base + 6.8,
                11.4,
                0.5,
                4.4,
                0,
                -0.55,
            );
            this.kit.addBox("pub-chimney-a", M.wallC, s + 23.4, lateral, 0.9, 3.2, 0.9, base + 6.2);
            this.kit.addBox("pub-chimney-b", M.wallC, s + 28.6, lateral, 0.9, 3.2, 0.9, base + 6.2);
            for (const window of [-2.6, 0, 2.6]) {
                this.kit.addBox(
                    "pub-window-ground",
                    M.signLit,
                    s + 26 + window,
                    lateral - side * 5.05,
                    1.4,
                    1.3,
                    0.16,
                    base + 1.2,
                );
                this.kit.addBox(
                    "pub-window-upper",
                    M.signLit,
                    s + 26 + window,
                    lateral - side * 4.76,
                    1.1,
                    1.0,
                    0.16,
                    base + 4,
                );
            }
            this.kit.addBox(
                "pub-door",
                M.roof,
                s + 26,
                lateral - side * 5.08,
                1.3,
                2.2,
                0.18,
                base,
            );
            // Hanging sign on a wrought-iron bracket.
            this.kit.addBox(
                "pub-sign-bracket",
                M.fence,
                s + 20.5,
                lateral - side * 5.8,
                0.1,
                0.1,
                0.1,
                base + 3.3,
            );
            this.kit.addBox(
                "pub-sign",
                M.awning,
                s + 20.5,
                lateral - side * 6.1,
                1.3,
                0.9,
                0.12,
                base + 2.35,
            );
            // Beer garden tables with umbrellas.
            for (const table of [-3, 3]) {
                const tableS = s + 36 + table;
                const tableLateral = lateral - side * 7;
                const tableBase = this.ground(tableS, tableLateral);
                this.kit.addCylinder(
                    "pub-table",
                    M.trunkMaterial,
                    tableS,
                    tableLateral,
                    1.6,
                    0.12,
                    tableBase + 0.8,
                    10,
                );
                this.kit.addCylinder(
                    "pub-table-leg",
                    M.fence,
                    tableS,
                    tableLateral,
                    0.16,
                    0.8,
                    tableBase,
                    6,
                );
                this.kit.addCylinder(
                    "pub-umbrella-pole",
                    M.fence,
                    tableS,
                    tableLateral,
                    0.08,
                    2.2,
                    tableBase,
                    6,
                );
                this.kit.place(
                    M.coneSource("pub-umbrella", table % 2 === 0 ? M.snow : M.hazard, 10),
                    tableS,
                    tableLateral,
                    tableBase + 2,
                    2.8,
                    0.9,
                    2.8,
                    0,
                );
            }
        }
    }

    private buildMillPond(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1680, 120)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 1680) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 30);
            const base = this.ground(s, lateral);
            // Stream-fed mill pond with reeds, jetty and an old water wheel.
            this.kit.place(
                M.cylinderSource("mill-pond", M.shallowWater, 18),
                s,
                lateral,
                base + 0.06,
                26,
                0.1,
                18,
                0,
            );
            this.kit.place(
                M.cylinderSource("mill-pond-inner", M.water, 18),
                s + 3,
                lateral,
                base + 0.08,
                18,
                0.08,
                12,
                0,
            );
            const mill = lateral + side * 17;
            const millBase = this.ground(s, mill);
            this.kit.addBox("mill-house", M.wallA, s, mill, 8, 4.4, 7, millBase);
            this.kit.place(
                M.boxSource("mill-roof-a", M.roof),
                s,
                mill,
                millBase + 5.1,
                9.4,
                0.45,
                4,
                0,
                0.5,
            );
            this.kit.place(
                M.boxSource("mill-roof-b", M.roof),
                s,
                mill,
                millBase + 5.1,
                9.4,
                0.45,
                4,
                0,
                -0.5,
            );
            this.kit.addBox(
                "mill-window",
                M.signLit,
                s - 2,
                mill - side * 3.55,
                1.4,
                1.2,
                0.16,
                millBase + 1.4,
            );
            // Water wheel on the pond side.
            const wheelS = s;
            const wheelLateral = mill - side * 4.4;
            const wheelBase = millBase + 1.8;
            this.kit.place(
                M.cylinderSource("mill-wheel-rim-a", M.trunkMaterial, 16),
                wheelS + 0.9,
                wheelLateral,
                wheelBase,
                4.6,
                0.24,
                4.6,
                0,
                Math.PI / 2,
            );
            this.kit.place(
                M.cylinderSource("mill-wheel-rim-b", M.trunkMaterial, 16),
                wheelS - 0.9,
                wheelLateral,
                wheelBase,
                4.6,
                0.24,
                4.6,
                0,
                Math.PI / 2,
            );
            for (let spoke = 0; spoke < 6; spoke += 1) {
                const angle = (spoke / 6) * Math.PI * 2;
                this.kit.place(
                    M.boxSource("mill-wheel-spoke", M.trunkMaterial),
                    wheelS + Math.sin(angle) * 1.1,
                    wheelLateral + Math.cos(angle) * 1.1,
                    wheelBase,
                    1,
                    0.16,
                    2.2,
                    angle,
                    0,
                );
            }
            this.kit.addCylinder(
                "mill-wheel-axle",
                M.fence,
                wheelS,
                wheelLateral,
                0.26,
                2.4,
                wheelBase,
                8,
            );
            // Wooden jetty and moored rowboat.
            for (let plank = 0; plank < 4; plank += 1) {
                this.kit.addBox(
                    "pond-jetty",
                    M.trunkMaterial,
                    s - 10 + plank * 2.2,
                    lateral + side * 4,
                    2,
                    0.16,
                    5.2,
                    base + 0.5,
                );
            }
            const boatS = s - 16;
            const boatLateral = lateral + side * 2;
            this.kit.addBox(
                "pond-rowboat",
                M.awning,
                boatS,
                boatLateral,
                1.8,
                0.65,
                4.2,
                base + 0.18,
            );
            this.kit.addBox(
                "pond-rowboat-bench",
                M.trunkMaterial,
                boatS,
                boatLateral,
                1.6,
                0.12,
                0.45,
                base + 0.68,
            );
            // Reeds fringing the bank.
            for (let reed = 0; reed < 8; reed += 1) {
                const reedS = s - 20 + reed * 5.5;
                const reedLateral = lateral + side * (-9 + Math.sin(reed) * 2);
                const reedBase = this.ground(reedS, reedLateral);
                this.kit.addCylinder(
                    "pond-reed",
                    M.grassTuft,
                    reedS,
                    reedLateral,
                    0.12,
                    1.8 + (reed % 3) * 0.3,
                    reedBase,
                    5,
                );
            }
        }
    }

    private buildFarmShop(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(760, 80)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 760) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 8.4);
            const base = this.ground(s + 12, lateral);
            // Roadside farm stand with produce crates, chalkboard and milk churns.
            this.kit.addBox(
                "farm-stand-counter",
                M.trunkMaterial,
                s + 12,
                lateral,
                4.6,
                0.9,
                2.2,
                base,
            );
            this.kit.addBox(
                "farm-stand-wall",
                M.wallA,
                s + 12,
                lateral + side * 0.8,
                4.8,
                2.2,
                0.4,
                base,
            );
            this.kit.addBox(
                "farm-stand-roof",
                M.roof,
                s + 12,
                lateral,
                5.6,
                0.3,
                3.2,
                base + 2.6,
                0.08,
            );
            for (const leg of [-2.2, 2.2]) {
                this.kit.addCylinder(
                    "farm-stand-post",
                    M.trunkMaterial,
                    s + 12 + leg,
                    lateral - side * 1,
                    0.16,
                    2.7,
                    base,
                    6,
                );
            }
            for (let crate = 0; crate < 4; crate += 1) {
                this.kit.addBox(
                    "farm-crate",
                    crate % 2 === 0 ? M.hazard : M.signalRed,
                    s + 10.2 + crate * 1.2,
                    lateral - side * 1.15,
                    0.8,
                    0.45,
                    0.65,
                    base + 0.9,
                );
            }
            this.kit.addBox("farm-chalkboard", M.roof, s + 7, lateral, 1.1, 1.3, 0.12, base + 0.5);
            for (const churn of [-1.5, 1.5]) {
                this.kit.addCylinder(
                    "farm-churn",
                    M.tank,
                    s + 17,
                    lateral + churn,
                    0.55,
                    0.9,
                    base,
                    10,
                );
            }
            // Pasture gate and cattle grid warning sign.
            for (const gate of [-3.5, 3.5]) {
                this.kit.addCylinder(
                    "pasture-gate-post",
                    M.trunkMaterial,
                    s + 24,
                    lateral + side * gate,
                    0.24,
                    1.5,
                    base,
                    6,
                );
            }
            for (let bar = 0; bar < 3; bar += 1) {
                this.kit.addBox(
                    "pasture-gate-bar",
                    M.trunkMaterial,
                    s + 24,
                    lateral,
                    6.6,
                    0.14,
                    0.14,
                    base + 0.45 + bar * 0.42,
                );
            }
        }
    }

    private buildStoneBridge(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1120, 100)) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            // Low stone parapets approaching each side of a narrow hump-back bridge.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 0.6);
                for (let step = 0; step < 3; step += 1) {
                    const stepS = s + (step - 1) * 7;
                    const stepBase = this.kit.world.sampleAt(stepS, lateral).heightM;
                    this.kit.addBox(
                        "stone-bridge-wall",
                        M.rockMaterial,
                        stepS,
                        lateral,
                        0.55,
                        1.05,
                        6.8,
                        stepBase,
                    );
                    this.kit.addBox(
                        "stone-bridge-cap",
                        M.sidewalk,
                        stepS,
                        lateral,
                        0.68,
                        0.16,
                        6.9,
                        stepBase + 1.05,
                    );
                }
            }
            this.kit.addBox("stone-bridge-arch", M.rockMaterial, s, 0, 3.2, 2.2, 21, base - 2.4);
            this.kit.addBox("stone-bridge-keystone", M.hazard, s, 0, 3.4, 0.5, 21.1, base + 0.2);
        }
    }
}
