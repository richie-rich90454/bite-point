import type { ThemeKit } from "./ThemeKit";
import { BuiltThemeLandmarks } from "./ThemeLandmarksBuilt";
import { NatureThemeLandmarks } from "./ThemeLandmarksNature";
import { AlpineSignatures } from "./MapSignaturesAlpine";
import { CoastSignatures } from "./MapSignaturesCoast";
import { ForestSignatures } from "./MapSignaturesForest";
import { RoadSignatures } from "./MapSignaturesRoads";
import { UrbanSignatures } from "./MapSignaturesUrban";

/** Distinct place landmarks layered over each road theme so maps read as locations, not palettes. */
export class MapLandmarksBuilder {
    constructor(private readonly kit: ThemeKit) {}

    build(theme: string): void {
        this.buildTheme(theme);
        this.buildMapSignature(this.kit.world.mapId);
    }

    private buildMapSignature(mapId: string): void {
        const alpine = new AlpineSignatures(this.kit);
        const coast = new CoastSignatures(this.kit);
        const urban = new UrbanSignatures(this.kit);
        const forest = new ForestSignatures(this.kit);
        const roads = new RoadSignatures(this.kit);
        switch (mapId) {
            case "alpine-pass":
                alpine.buildAlpinePass();
                return;
            case "serpentine-pass":
                alpine.buildSerpentinePass();
                return;
            case "summit":
                alpine.buildSummitMap();
                return;
            case "coastal-highway":
                coast.buildCoastalHighway();
                return;
            case "bridge-crossing":
                coast.buildBridgeCrossing();
                return;
            case "city-center":
                urban.buildCityCenter();
                return;
            case "industrial-district":
                urban.buildIndustrialDistrict();
                return;
            case "tunnel-run":
                urban.buildTunnelRun();
                return;
            case "forest-run":
                forest.buildForestRun();
                return;
            case "endless-straight":
                roads.buildEndlessStraight();
                return;
            case "endless-curves":
                roads.buildEndlessCurves();
                return;
            case "world-tour":
                roads.buildWorldTour();
                return;
            default:
                return;
        }
    }

    private buildTheme(theme: string): void {
        const nature = new NatureThemeLandmarks(this.kit);
        const built = new BuiltThemeLandmarks(this.kit);
        switch (theme) {
            case "coast":
                nature.buildCoast();
                return;
            case "alpine":
            case "mountain":
                nature.buildAlpine();
                return;
            case "summit":
                nature.buildSummit();
                return;
            case "forest":
                nature.buildForest();
                return;
            case "industrial":
                built.buildIndustrial();
                return;
            case "tunnel":
                built.buildTunnel();
                return;
            case "bridge":
                built.buildBridge();
                return;
            case "city":
                this.buildCityEdge();
                return;
            case "straight":
            case "tutorial":
            case "proving":
                this.buildOpenRoad();
                return;
            default:
                return;
        }
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    private buildCityEdge(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(420, 40)) {
            if (!this.kit.isTheme(s, "city")) continue;
            const road = this.kit.world.sample(s);
            const lateral = -(road.halfWidthM + 5);
            const base = this.ground(s, lateral);
            this.kit.addBox("city-bus-shelter-roof", M.roof, s, lateral, 5, 0.25, 2, base + 2.7);
            this.kit.addBox(
                "city-bus-shelter-glass",
                M.storefrontGlass,
                s,
                lateral,
                4.6,
                2.2,
                0.15,
                base + 1.4,
            );
            this.kit.addBox(
                "city-bus-shelter-ad",
                M.signLit,
                s + 2.7,
                lateral,
                0.9,
                1.5,
                0.25,
                base + 1.3,
            );
        }
    }

    private buildOpenRoad(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(560, 50)) {
            const road = this.kit.world.sample(s);
            const base = this.ground(s, road.halfWidthM + 4);
            // Timing gantry spanning the proving straight.
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "timing-post",
                    M.fence,
                    s,
                    side * (road.halfWidthM + 2.2),
                    0.45,
                    7.2,
                    0.45,
                    base,
                );
            }
            this.kit.addBox(
                "timing-beam",
                M.fence,
                s,
                0,
                road.halfWidthM * 2 + 5,
                0.6,
                0.5,
                base + 6.8,
            );
            this.kit.addBox("timing-board", M.signLit, s, 0, 4.2, 1.2, 0.2, base + 6.4);
            // Wind sock and a tall range marker.
            const sockSide = Math.round(s / 560) % 2 === 0 ? 1 : -1;
            const sockLateral = sockSide * (road.halfWidthM + 5);
            const sockBase = this.ground(s + 18, sockLateral);
            this.kit.addCylinder(
                "wind-sock-pole",
                M.fence,
                s + 18,
                sockLateral,
                0.14,
                5,
                sockBase,
                6,
            );
            this.kit.place(
                M.coneSource("wind-sock", M.hazard, 8),
                s + 18,
                sockLateral,
                sockBase + 5,
                0.7,
                1.6,
                0.7,
                0,
                1.2,
            );
        }
    }
}
