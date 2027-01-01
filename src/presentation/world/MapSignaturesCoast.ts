import { waterLevelFor, type ThemeKit } from "./ThemeKit";

/** Landmark sets unique to the mountain and coastal maps. */
export class CoastSignatures {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildCoastalHighway(): void {
        const M = this.kit.materials;
        const level = waterLevelFor(this.kit.world);
        for (const s of this.kit.slots(520, 60)) {
            if (!this.kit.isTheme(s, "coast")) continue;
            const road = this.kit.world.sample(s);
            // Beach pavilion and surf shack on the sand side.
            const rand = this.kit.slotRandom(s, 0x51a7);
            const shop = -(road.halfWidthM + 11 + rand() * 4);
            const shopBase = this.ground(s, shop);
            this.kit.addBox("coast-surf-shack", M.wallB, s, shop, 6, 3, 4.6, shopBase);
            this.kit.place(
                M.boxSource("coast-surf-roof", M.awning),
                s,
                shop,
                shopBase + 3.3,
                7,
                0.3,
                5.8,
                0,
                0.16,
            );
            this.kit.addBox(
                "coast-surf-window",
                M.storefrontGlass,
                s,
                shop,
                4.4,
                1.5,
                0.16,
                shopBase + 1.3,
            );
            // Lifeguard tower on stilts near the waterline.
            const guard = -(road.halfWidthM + 36);
            const guardBase = Math.max(level + 0.5, this.ground(s + 12, guard));
            for (const leg of [-1.2, 1.2]) {
                this.kit.addCylinder(
                    "coast-lifeguard-leg",
                    M.trunkMaterial,
                    s + 12,
                    guard + leg,
                    0.28,
                    3.8,
                    guardBase,
                    6,
                );
            }
            this.kit.addBox(
                "coast-lifeguard-cabin",
                M.hazard,
                s + 12,
                guard,
                3.4,
                2.2,
                2.8,
                guardBase + 3.8,
            );
            this.kit.addBox(
                "coast-lifeguard-roof",
                M.signalRed,
                s + 12,
                guard,
                4.2,
                0.25,
                3.6,
                guardBase + 6,
            );
            this.kit.addBox(
                "coast-lifeguard-ramp",
                M.trunkMaterial,
                s + 14.5,
                guard,
                1.2,
                0.18,
                4.6,
                guardBase + 1.4,
            );
            // Sailboat moored offshore.
            const boat = -(road.halfWidthM + 78 + rand() * 18);
            this.kit.addBox("coast-boat-hull", M.wallB, s + 20, boat, 7, 1.2, 2.4, level + 0.15);
            this.kit.addCylinder("coast-boat-mast", M.fence, s + 20, boat, 0.18, 9, level + 1.3, 6);
            this.kit.addBox(
                "coast-boat-sail",
                M.snow,
                s + 20,
                boat + 1.1,
                0.12,
                6,
                2.8,
                level + 3.1,
            );
            // Scenic viewpoint pull-off with railing.
            const view = -(road.halfWidthM + 5.2);
            const viewBase = this.ground(s + 60, view);
            this.kit.addBox(
                "coast-viewpoint-deck",
                M.sidewalk,
                s + 60,
                view,
                3.4,
                0.3,
                7,
                viewBase + 0.1,
            );
            this.kit.addBox(
                "coast-viewpoint-rail",
                M.rail,
                s + 60,
                view - 1.6,
                0.14,
                1,
                7,
                viewBase + 1,
            );
            this.kit.addBox(
                "coast-viewpoint-board",
                M.signLit,
                s + 60,
                view - 1.4,
                0.16,
                0.9,
                2.4,
                viewBase + 1.4,
            );
        }
    }

    buildBridgeCrossing(): void {
        const M = this.kit.materials;
        const level = waterLevelFor(this.kit.world);
        for (const s of this.kit.slots(760, 60)) {
            if (!this.kit.isTheme(s, "bridge")) continue;
            const road = this.kit.world.sample(s);
            const deckTop = road.y;
            // Suspension tower pair rising above the deck.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 3.4);
                this.kit.addBox(
                    "bridge-tower-leg",
                    M.foundation,
                    s,
                    lateral,
                    2.2,
                    34,
                    2.6,
                    deckTop - 1,
                );
                this.kit.addBox(
                    "bridge-tower-band",
                    M.hazard,
                    s,
                    lateral,
                    2.5,
                    1.4,
                    2.9,
                    deckTop + 26,
                );
            }
            this.kit.addBox(
                "bridge-tower-crossbeam",
                M.foundation,
                s,
                0,
                road.halfWidthM * 2 + 9,
                2.4,
                2.4,
                deckTop + 29,
            );
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "bridge-nav-light",
                    M.signalRed,
                    s,
                    side * (road.halfWidthM + 3.4),
                    1.1,
                    1.1,
                    1.1,
                    deckTop + 34,
                );
                // Stay cables fanning from the tower top to deck anchorages.
                for (let cable = 1; cable <= 4; cable += 1) {
                    const anchorS = s + cable * 16 * (side === 1 ? 1 : -1);
                    const offset = side * (road.halfWidthM + 0.6);
                    const anchorBase = deckTop;
                    for (let seg = 0; seg < 4; seg += 1) {
                        const t = seg / 4;
                        const next = (seg + 1) / 4;
                        const segS = s + (anchorS - s) * ((t + next) * 0.5);
                        const segY =
                            deckTop + 31 + (anchorBase - (deckTop + 31)) * ((t + next) * 0.5);
                        this.kit.addBox(
                            "bridge-stay-cable",
                            M.fence,
                            segS,
                            offset,
                            0.12,
                            0.12,
                            5.2,
                            segY,
                        );
                    }
                }
            }
            // Expansion joint plates across the deck.
            for (const offset of [-3.2, 3.2]) {
                this.kit.addBox(
                    "bridge-expansion-joint",
                    M.fence,
                    s + offset,
                    0,
                    road.halfWidthM * 2,
                    0.08,
                    0.7,
                    road.y - 0.04,
                );
            }
            // Barge crossing below the span.
            const barge = (Math.round(s / 760) % 2 === 0 ? 1 : -1) * 46;
            this.kit.addBox("bridge-barge-hull", M.roof, s + 40, barge, 26, 2.4, 8, level + 0.1);
            for (let box = 0; box < 4; box += 1) {
                const material = box % 2 === 0 ? M.containerA : M.containerB;
                this.kit.addBox(
                    "bridge-barge-container",
                    material,
                    s + 40 + (box - 1.5) * 5.5,
                    barge,
                    4.4,
                    2.8,
                    4,
                    level + 2.5,
                );
            }
            this.kit.addBox("bridge-barge-bridge", M.wallC, s + 28, barge, 4, 5, 5, level + 2.5);
        }
        for (const s of this.kit.slots(190, 40)) {
            if (!this.kit.isTheme(s, "bridge")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                this.kit.addCylinder(
                    "bridge-lamp-post",
                    M.fence,
                    s,
                    side * (road.halfWidthM + 1.1),
                    0.18,
                    6.4,
                    road.y,
                    6,
                );
                this.kit.addBox(
                    "bridge-lamp-head",
                    M.signLit,
                    s,
                    side * (road.halfWidthM + 0.4),
                    1.2,
                    0.22,
                    0.5,
                    road.y + 6.3,
                );
            }
        }
    }
}
