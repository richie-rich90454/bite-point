import type { ThemeKit } from "./ThemeKit";
import { FoliageBuilder } from "./Foliage";

/** Serpentine Pass: stark rock walls, viaducts, avalanche galleries, portals and chevrons. */
export class SerpentinePassMap {
    private readonly foliage: FoliageBuilder;

    constructor(private readonly kit: ThemeKit) {
        this.foliage = new FoliageBuilder(kit);
    }

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        this.buildCliffs();
        this.buildViaductAndGuardrails();
        this.buildGalleriesAndPortals();
        this.buildSnowBanks();
        this.foliage.addRocks(18);
    }

    private buildCliffs(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(26, 6)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x5e21);
            for (const side of [-1, 1] as const) {
                if (random() < 0.16) continue;
                const lateral = side * (road.halfWidthM + 4.2 + random() * 4.5);
                const base = this.ground(s, lateral);
                const height = 6 + random() * 16;
                this.kit.place(
                    M.cylinderSource("serpentine-cliff-column", M.rockMaterial, 7),
                    s,
                    lateral,
                    base + height * 0.42,
                    3 + random() * 3.8,
                    height,
                    3 + random() * 3.8,
                    random() * Math.PI * 2,
                );
                if (random() < 0.55) {
                    this.kit.place(
                        M.boxSource("serpentine-cliff-slab", M.rockMaterial),
                        s + (random() - 0.5) * 5,
                        lateral + side * (1 + random() * 3),
                        base + height * (0.6 + random() * 0.25),
                        4 + random() * 5,
                        height * 0.34,
                        5 + random() * 5,
                        random() * 0.6,
                    );
                }
            }
        }
        // Layered jagged peaks on both sides fade into the high-altitude fog.
        for (const s of this.kit.slots(120, 30)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x6f32);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 130 + random() * 120);
                const base = this.ground(s, lateral);
                const height = 52 + random() * 62;
                this.kit.place(
                    M.coneSource("serpentine-peak", M.rockMaterial, 8),
                    s,
                    lateral,
                    base + height * 0.44,
                    height * 1.15,
                    height,
                    height,
                    random() * Math.PI * 2,
                );
                this.kit.place(
                    M.coneSource("serpentine-peak-snow", M.snow, 9),
                    s,
                    lateral,
                    base + height * 0.86,
                    height * 0.66,
                    height * 0.3,
                    height * 0.58,
                    random() * Math.PI * 2,
                );
            }
        }
    }

    private buildViaductAndGuardrails(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(140, 30)) {
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.1);
                const base = this.ground(s, lateral);
                const top = road.y - 1.1;
                const height = Math.max(4, top - base);
                this.kit.addCylinder(
                    "viaduct-pier",
                    M.foundation,
                    s,
                    lateral,
                    2.6,
                    height,
                    top - height,
                    10,
                );
                this.kit.addBox(
                    "viaduct-pier-cap",
                    M.foundation,
                    s,
                    lateral,
                    3.6,
                    0.8,
                    3.6,
                    top - 0.8,
                );
                // Steel guard rail and concrete kerb on every deck edge.
                this.kit.addBox(
                    "serpentine-kerb",
                    M.wallC,
                    s,
                    side * (road.halfWidthM + 0.28),
                    0.5,
                    0.35,
                    8,
                    road.y - 0.05,
                );
                this.kit.addBox(
                    "serpentine-rail",
                    M.rail,
                    s,
                    side * (road.halfWidthM + 0.12),
                    0.16,
                    0.72,
                    8,
                    road.y + 0.28,
                );
                for (const post of [-3.4, 0, 3.4]) {
                    this.kit.addBox(
                        "serpentine-rail-post",
                        M.fence,
                        s + post,
                        side * (road.halfWidthM + 0.12),
                        0.14,
                        1.05,
                        0.14,
                        road.y + 0.3,
                    );
                }
            }
        }
        for (const s of this.kit.slots(54, 12)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x6c39);
            if (random() < 0.4) continue;
            const side = random() < 0.5 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 2.4);
            const base = this.ground(s, lateral);
            // Chevron stack on the outside of tight bends.
            this.kit.addCylinder("chevron-post", M.fence, s, lateral, 0.14, 2.4, base, 6);
            for (let step = 0; step < 2; step += 1) {
                this.kit.addBox(
                    "chevron-board",
                    M.hazard,
                    s,
                    lateral,
                    1.5,
                    0.72,
                    0.12,
                    base + 1.25 + step * 0.72,
                );
                this.kit.addBox(
                    "chevron-stripe",
                    M.roof,
                    s,
                    lateral + side * 0.08,
                    1.25,
                    0.16,
                    0.04,
                    base + 1.58 + step * 0.72,
                );
            }
        }
    }

    private buildGalleriesAndPortals(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(320, 50)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 320) % 2 === 0 ? 1 : -1;
            // Concrete avalanche gallery along the uphill cliff face.
            const lateral = side * (road.halfWidthM + 2.2);
            const base = this.ground(s, lateral);
            for (let bay = 0; bay < 4; bay += 1) {
                const bayS = s + (bay - 1.5) * 7.5;
                this.kit.addBox("gallery-column", M.wallC, bayS, lateral, 0.75, 5.4, 0.75, base);
                this.kit.place(
                    M.boxSource("gallery-strut", M.wallC),
                    bayS,
                    side * (road.halfWidthM + 0.2),
                    road.y + 5.1,
                    0.45,
                    0.45,
                    6.2,
                    Math.PI / 4,
                );
            }
            this.kit.addBox(
                "gallery-roof",
                M.wallB,
                s,
                side * (road.halfWidthM - 0.4),
                11.4,
                0.55,
                32,
                road.y + 5.4,
            );
            this.kit.addBox(
                "gallery-roof-lip",
                M.hazard,
                s,
                side * (road.halfWidthM - 0.4),
                0.22,
                0.3,
                32,
                road.y + 5.05,
            );
        }
        for (const s of this.kit.slots(940, 80)) {
            const road = this.kit.world.sample(s);
            // Stone tunnel portal framing the road.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 2.8);
                const base = this.ground(s, lateral);
                this.kit.addBox("portal-leg", M.wallC, s, lateral, 2.6, 7, 2.4, base);
                this.kit.addBox(
                    "portal-band",
                    M.hazard,
                    s - 1.25,
                    lateral,
                    2.7,
                    0.8,
                    0.2,
                    base + 4.8,
                );
            }
            this.kit.addBox(
                "portal-lintel",
                M.wallC,
                s,
                0,
                road.halfWidthM * 2 + 8.4,
                1.8,
                2.6,
                road.y + 5.7,
            );
            this.kit.addBox("portal-sign", M.signLit, s - 1.35, 0, 4.6, 1.15, 0.2, road.y + 6.2);
            // Convex hairpin mirror on a tall post.
            const mirrorSide = Math.round(s / 940) % 2 === 0 ? 1 : -1;
            const mirrorLateral = mirrorSide * (road.halfWidthM + 2.2);
            const mirrorBase = this.ground(s + 26, mirrorLateral);
            this.kit.addCylinder(
                "hairpin-mirror-post",
                M.fence,
                s + 26,
                mirrorLateral,
                0.14,
                3.2,
                mirrorBase,
                6,
            );
            this.kit.addCylinder(
                "hairpin-mirror",
                M.snow,
                s + 26,
                mirrorLateral,
                1.05,
                0.12,
                mirrorBase + 3.1,
                12,
            );
            this.kit.addCylinder(
                "hairpin-mirror-rim",
                M.signalRed,
                s + 26,
                mirrorLateral,
                1.2,
                0.08,
                mirrorBase + 3.12,
                12,
            );
        }
    }

    private buildSnowBanks(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(15, 4)) {
            const road = this.kit.world.sample(s);
            const random = this.kit.slotRandom(s, 0x5b41);
            if (random() < 0.5) continue;
            for (const side of [-1, 1] as const) {
                if (random() < 0.35) continue;
                const lateral = side * (road.halfWidthM + 3.5 + random() * 1.1);
                const base = this.ground(s, lateral);
                const size = 0.9 + random() * 1.3;
                this.kit.place(
                    M.cylinderSource("serpentine-snow-bank", M.snow, 8),
                    s,
                    lateral,
                    base + size * 0.06,
                    size * 1.2,
                    size * (0.35 + random() * 0.3),
                    size * 2.4,
                    random() * Math.PI,
                );
            }
        }
    }
}
