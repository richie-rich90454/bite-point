import { waterLevelFor, type ThemeKit } from "./ThemeKit";
import {
    buildBridgeCables,
    buildBridgeShips,
    buildBridgeSignGantries,
} from "./BridgeCrossingDetails";

const TOWER_SPACING_M = 320;
const CABLE_TOP_M = 38;

/** Bridge Crossing: a full suspension bridge with towers, sagging main cables, suspenders and ships. */
export class BridgeCrossingMap {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        const level = waterLevelFor(this.kit.world);
        this.kit.addWater([-240, -170, -100, -40, 0, 40, 100, 170, 240], level);
        this.buildDeck(level);
        this.buildTowers(level);
        buildBridgeCables(this.kit);
        buildBridgeShips(this.kit, level);
        buildBridgeSignGantries(this.kit);
    }

    private buildDeck(level: number): void {
        const M = this.kit.materials;
        const start = this.kit.startS;
        const end = start + this.kit.lengthM;
        const startM = Math.ceil(start / 12) * 12;
        for (let s = startM; s < end; s += 12) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            const half = road.halfWidthM;
            // Deck slab fascia and edge beams.
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "bridge-fascia",
                    M.wallB,
                    s,
                    side * (half + 0.35),
                    0.42,
                    0.95,
                    12.05,
                    base - 0.8,
                );
                this.kit.addBox(
                    "bridge-edge-beam",
                    M.foundation,
                    s,
                    side * (half + 0.55),
                    0.45,
                    0.75,
                    12.05,
                    base - 1.3,
                );
                // Railing posts, top rail and kick plate.
                for (const post of [-4, 0, 4]) {
                    this.kit.addBox(
                        "bridge-rail-post",
                        M.fence,
                        s + post,
                        side * (half + 0.1),
                        0.13,
                        1.15,
                        0.13,
                        base + 0.1,
                    );
                }
                this.kit.addBox(
                    "bridge-rail-top",
                    M.rail,
                    s,
                    side * (half + 0.1),
                    0.12,
                    0.12,
                    12.05,
                    base + 1.1,
                );
                this.kit.addBox(
                    "bridge-rail-mid",
                    M.rail,
                    s,
                    side * (half + 0.1),
                    0.1,
                    0.1,
                    12.05,
                    base + 0.68,
                );
                this.kit.addBox(
                    "bridge-kick-plate",
                    M.foundation,
                    s,
                    side * (half + 0.08),
                    0.09,
                    0.24,
                    12.05,
                    base + 0.12,
                );
            }
            // Longitudinal steel girders under the road deck.
            for (const girder of [-0.62, 0, 0.62]) {
                this.kit.addBox(
                    "bridge-girder",
                    M.foundation,
                    s,
                    girder * half,
                    0.55,
                    1.15,
                    12.05,
                    base - 2.35,
                );
            }
            // Lamp posts down both sides.
            if (Math.round(s) % 48 === 0) {
                for (const side of [-1, 1] as const) {
                    const lateral = side * (half + 0.25);
                    this.kit.addCylinder(
                        "bridge-lamp-post",
                        M.fence,
                        s,
                        lateral,
                        0.16,
                        6.4,
                        base - 0.2,
                        8,
                    );
                    this.kit.addBox(
                        "bridge-lamp-arm",
                        M.fence,
                        s,
                        side * (half - 0.55),
                        0.1,
                        0.12,
                        1.8,
                        base + 5.95,
                    );
                    this.kit.addBox(
                        "bridge-lamp-head",
                        M.tunnelLamp,
                        s,
                        side * (half - 1.35),
                        0.52,
                        0.14,
                        0.32,
                        base + 5.9,
                    );
                }
            }
        }
        // Piers under the deck every 80 m down to the water.
        const pierFirst = Math.ceil(start / 80) * 80;
        for (let s = pierFirst; s < end; s += 80) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM * 0.62);
                const height = Math.max(4, base - 2.6 - (level - 2));
                this.kit.addCylinder(
                    "bridge-pier",
                    M.foundation,
                    s,
                    lateral,
                    2.4,
                    height,
                    level - 2,
                    12,
                );
                this.kit.addBox("bridge-pier-cap", M.wallC, s, lateral, 3.4, 1.1, 4.2, base - 3.4);
            }
            this.kit.addBox(
                "bridge-pier-beam",
                M.foundation,
                s,
                0,
                road.halfWidthM * 1.55,
                1.25,
                2.2,
                base - 3.2,
            );
            // Expansion joint at the pier line.
            this.kit.addBox(
                "bridge-expansion-joint",
                M.roof,
                s,
                0,
                road.halfWidthM * 2,
                0.04,
                0.5,
                base + 0.045,
            );
        }
    }

    private buildTowers(level: number): void {
        const M = this.kit.materials;
        const start = this.kit.startS;
        const end = start + this.kit.lengthM;
        const first = Math.ceil(start / TOWER_SPACING_M) * TOWER_SPACING_M;
        for (let s = first; s < end; s += TOWER_SPACING_M) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            const lateral = road.halfWidthM + 2.9;
            const top = base + CABLE_TOP_M + 4;
            for (const side of [-1, 1] as const) {
                // Massive concrete footing rising from the water.
                this.kit.addCylinder(
                    "tower-footing",
                    M.foundation,
                    s,
                    side * lateral,
                    4.4,
                    Math.max(6, base - level + 2),
                    level - 2,
                    14,
                );
                // Art-deco tower leg with stepped setbacks.
                this.kit.addBox(
                    "tower-leg-lower",
                    M.wallB,
                    s,
                    side * lateral,
                    2.6,
                    CABLE_TOP_M * 0.5,
                    3.2,
                    base,
                );
                this.kit.addBox(
                    "tower-leg-mid",
                    M.wallB,
                    s,
                    side * lateral,
                    2.1,
                    CABLE_TOP_M * 0.36,
                    2.6,
                    base + CABLE_TOP_M * 0.5,
                );
                this.kit.addBox(
                    "tower-leg-upper",
                    M.wallB,
                    s,
                    side * lateral,
                    1.55,
                    CABLE_TOP_M * 0.24 + 4,
                    2,
                    base + CABLE_TOP_M * 0.86,
                );
                this.kit.addBox(
                    "tower-leg-cap",
                    M.hazard,
                    s,
                    side * lateral,
                    2.2,
                    0.9,
                    2.6,
                    top - 0.9,
                );
                this.kit.addBox(
                    "tower-beacon",
                    M.signalRed,
                    s,
                    side * lateral,
                    0.65,
                    0.65,
                    0.65,
                    top,
                );
                // Decorative vertical ribs.
                for (const rib of [-0.65, 0.65]) {
                    this.kit.addBox(
                        "tower-rib",
                        M.wallC,
                        s,
                        side * lateral + rib,
                        0.32,
                        CABLE_TOP_M * 0.78,
                        3.35,
                        base + 0.6,
                    );
                }
            }
            // Cross beams at deck, mid-height and near the top.
            this.kit.addBox(
                "tower-cross-deck",
                M.foundation,
                s,
                0,
                lateral * 2 + 2.4,
                1.4,
                2.6,
                base - 3.6,
            );
            this.kit.addBox(
                "tower-cross-mid",
                M.wallB,
                s,
                0,
                lateral * 2 + 1.4,
                1.4,
                2.2,
                base + CABLE_TOP_M * 0.55,
            );
            this.kit.addBox(
                "tower-cross-top",
                M.wallB,
                s,
                0,
                lateral * 2 + 1.8,
                1.8,
                2.4,
                top - 6.4,
            );
            this.kit.addBox(
                "tower-cross-cap",
                M.hazard,
                s,
                0,
                lateral * 2 + 1.4,
                0.6,
                2.2,
                top - 5.4,
            );
            // Cable saddles at the top.
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "tower-saddle",
                    M.fence,
                    s,
                    side * lateral,
                    1.1,
                    1.2,
                    1.4,
                    top - 1.4,
                );
            }
            // Navigation lights at deck level.
            this.kit.addBox(
                "tower-nav-light",
                M.signalAmber,
                s,
                -(road.halfWidthM + 2.9),
                0.45,
                0.45,
                0.45,
                base + 1.9,
            );
            this.kit.addBox(
                "tower-nav-light-b",
                M.signalGreen,
                s,
                road.halfWidthM + 2.9,
                0.45,
                0.45,
                0.45,
                base + 1.9,
            );
        }
    }
}
