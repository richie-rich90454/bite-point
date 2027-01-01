import type { ThemeKit } from "./ThemeKit";

/** Landmark sets unique to the downtown, industrial and tunnel maps. */
export class UrbanSignatures {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildCityCenter(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(260, 40)) {
            if (!this.kit.isTheme(s, "city")) continue;
            if (this.kit.distanceToCrossStreet(s) < 24) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 260) % 2 === 0 ? 1 : -1;
            // Sidewalk newsstand kiosk with a lit sign and magazine shelf.
            const kiosk = side * (road.halfWidthM + 6.4);
            const base = this.ground(s, kiosk);
            this.kit.addBox("city-kiosk-body", M.roof, s, kiosk, 3.2, 2.6, 2.4, base);
            this.kit.addBox(
                "city-kiosk-counter",
                M.signLit,
                s,
                kiosk - side * 1.5,
                0.25,
                0.9,
                2.4,
                base + 1.1,
            );
            this.kit.addBox("city-kiosk-awning", M.awning, s, kiosk, 3.8, 0.22, 2.8, base + 2.7);
            // Subway entrance canopy and railing on the opposite side.
            const subway = -side * (road.halfWidthM + 5.6);
            const subwayBase = this.ground(s + 16, subway);
            this.kit.addBox(
                "city-subway-rail-a",
                M.rail,
                s + 16,
                subway,
                0.14,
                1.1,
                5.4,
                subwayBase,
            );
            this.kit.addBox(
                "city-subway-rail-b",
                M.rail,
                s + 16,
                subway - side * 1.8,
                0.14,
                1.1,
                5.4,
                subwayBase,
            );
            this.kit.addBox(
                "city-subway-canopy",
                M.roof,
                s + 16,
                subway - side * 0.9,
                2.6,
                0.22,
                5.8,
                subwayBase + 3.1,
            );
            for (const pole of [-2.5, 2.5]) {
                this.kit.addCylinder(
                    "city-subway-pole",
                    M.fence,
                    s + 16 + pole,
                    subway - side * 2.1,
                    0.16,
                    3.1,
                    subwayBase,
                    6,
                );
            }
            this.kit.addBox(
                "city-subway-globe",
                M.signalGreen,
                s + 16,
                subway - side * 2.1,
                0.42,
                0.42,
                0.42,
                subwayBase + 3.25,
            );
            // Rooftop water tank on a nearby block frontage.
            const tank = side * (road.halfWidthM + 21);
            const tankBase = this.ground(s + 40, tank);
            for (const leg of [
                [-1.2, -1.2],
                [1.2, -1.2],
                [-1.2, 1.2],
                [1.2, 1.2],
            ] as const) {
                this.kit.addCylinder(
                    "city-water-tank-leg",
                    M.fence,
                    s + 40,
                    tank + leg[0],
                    0.22,
                    5,
                    tankBase + leg[1],
                    6,
                );
            }
            this.kit.addCylinder(
                "city-water-tank",
                M.trunkMaterial,
                s + 40,
                tank,
                3.6,
                4.2,
                tankBase + 5,
                12,
            );
            this.kit.place(
                M.coneSource("city-water-tank-roof", M.roof, 12),
                s + 40,
                tank,
                tankBase + 10,
                4.1,
                1.4,
                4.1,
                0,
            );
        }
        for (const s of this.kit.slots(400, 60)) {
            if (!this.kit.isTheme(s, "city")) continue;
            if (this.kit.distanceToCrossStreet(s) < 30) continue;
            // Paved pocket plaza with a fountain.
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 400) % 2 === 0 ? -1 : 1;
            const plaza = side * (road.halfWidthM + 20);
            const base = this.ground(s, plaza);
            this.kit.addBox("city-plaza-paving", M.sidewalk, s, plaza, 20, 0.25, 18, base + 0.02);
            this.kit.addCylinder(
                "city-fountain-basin",
                M.foundation,
                s,
                plaza,
                5.4,
                0.8,
                base + 0.2,
                12,
            );
            this.kit.addCylinder(
                "city-fountain-pedestal",
                M.sidewalk,
                s,
                plaza,
                1.2,
                2.4,
                base + 0.9,
                10,
            );
            this.kit.addCylinder(
                "city-fountain-bowl",
                M.sidewalk,
                s,
                plaza,
                3.4,
                0.4,
                base + 3.3,
                12,
            );
            this.kit.addCylinder("city-fountain-jet", M.foam, s, plaza, 0.35, 1.6, base + 3.6, 6);
            for (const bench of [-5.4, 5.4]) {
                this.kit.addBox(
                    "city-plaza-bench",
                    M.trunkMaterial,
                    s + bench,
                    plaza + side * 4,
                    2.2,
                    0.5,
                    0.7,
                    base,
                );
            }
            // Street clock on a slim post at the plaza edge.
            this.kit.addCylinder(
                "city-plaza-clock-post",
                M.fence,
                s - 8,
                plaza + side * 8,
                0.16,
                4.2,
                base,
                6,
            );
            this.kit.addCylinder(
                "city-plaza-clock-face",
                M.signLit,
                s - 8,
                plaza + side * 8,
                0.9,
                0.2,
                base + 4.2,
                12,
            );
        }
    }

    buildIndustrialDistrict(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(540, 60)) {
            if (!this.kit.isTheme(s, "industrial")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 540) % 2 === 0 ? -1 : 1;
            // Rail siding with tank cars and a boxcar.
            const rail = side * (road.halfWidthM + 9);
            const base = this.ground(s, rail);
            this.kit.addBox("works-rail-bed", M.shoulder, s, rail, 3.4, 0.22, 46, base);
            for (const offset of [-0.9, 0.9]) {
                this.kit.addBox(
                    "works-rail",
                    M.fence,
                    s,
                    rail + offset,
                    0.12,
                    0.16,
                    46,
                    base + 0.22,
                );
            }
            for (let car = 0; car < 3; car += 1) {
                const carS = s + (car - 1) * 14;
                this.kit.addBox("works-rail-truck", M.roof, carS, rail, 2.5, 2.6, 7.4, base + 0.7);
                this.kit.addCylinder("works-rail-tank", M.tank, carS, rail, 2.3, 7.2, base + 2, 12);
                this.kit.place(
                    M.cylinderSource("works-rail-tank-axis", M.tank, 12),
                    carS,
                    rail,
                    base + 2.8,
                    2.3,
                    6.4,
                    2.3,
                    0,
                    Math.PI / 2,
                );
                for (const wheel of [-2.4, 2.4]) {
                    for (const track of [-0.9, 0.9]) {
                        this.kit.addCylinder(
                            "works-rail-wheel",
                            M.fence,
                            carS + wheel,
                            rail + track,
                            0.8,
                            1.3,
                            base + 0.24,
                            10,
                        );
                    }
                }
            }
            // Tall container stack with a reach stacker silhouette beside it.
            const stack = -side * (road.halfWidthM + 24);
            const stackBase = this.ground(s, stack);
            const colors = [M.containerA, M.containerB, M.containerC];
            for (let tier = 0; tier < 3; tier += 1) {
                for (let slot = 0; slot < 2; slot += 1) {
                    this.kit.addBox(
                        "works-container-stack",
                        colors[(tier + slot) % 3]!,
                        s + slot * 7.4 - 3.7,
                        stack,
                        6.8,
                        2.9,
                        2.6,
                        stackBase + tier * 2.95,
                    );
                }
            }
            this.kit.addBox(
                "works-stacker-body",
                M.hazard,
                s + 14,
                stack,
                3.4,
                2.2,
                5.4,
                stackBase + 0.4,
            );
            this.kit.addBox(
                "works-stacker-mast",
                M.fence,
                s + 14,
                stack,
                0.4,
                7.4,
                0.4,
                stackBase + 0.4,
            );
            this.kit.addBox(
                "works-stacker-boom",
                M.fence,
                s + 16.5,
                stack,
                2.4,
                0.35,
                5.2,
                stackBase + 6.8,
            );
            // Steam plume vent and warning beacon on the roadside edge.
            this.kit.addCylinder(
                "works-steam-vent",
                M.pipe,
                s - 20,
                side * (road.halfWidthM + 3.2),
                0.7,
                5.4,
                this.ground(s - 20, side * (road.halfWidthM + 3.2)),
                8,
            );
            this.kit.addCylinder(
                "works-steam-plume",
                M.foam,
                s - 20,
                side * (road.halfWidthM + 3.4),
                2.2,
                3.8,
                this.ground(s - 20, side * (road.halfWidthM + 3.2)) + 5.4,
                8,
            );
        }
    }

    buildTunnelRun(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(120, 20)) {
            if (!this.kit.isTheme(s, "tunnel")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.1);
                const base = this.ground(s, lateral);
                // Tiled wall band and a reflective lane marker.
                this.kit.addBox(
                    "tunnel-tile-band",
                    M.foundation,
                    s,
                    lateral,
                    0.5,
                    1.5,
                    9,
                    base + 0.1,
                );
                this.kit.addBox(
                    "tunnel-reflector-strip",
                    M.hazard,
                    s,
                    side * (road.halfWidthM - 0.2),
                    0.16,
                    0.7,
                    0.5,
                    base + 0.1,
                );
            }
            // Ceiling light pools every 120 m.
            if (Math.round(s) % 120 === 0) {
                this.kit.addBox(
                    "tunnel-light-pool",
                    M.tunnelLamp,
                    s,
                    0,
                    road.halfWidthM * 0.9,
                    0.16,
                    0.7,
                    road.y + 4.6,
                );
            }
        }
        for (const s of this.kit.slots(480, 60)) {
            if (!this.kit.isTheme(s, "tunnel")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.7);
                const base = this.ground(s, lateral);
                // Ventilation fan housing with louver slats.
                this.kit.addBox(
                    "tunnel-fan-housing",
                    M.wallC,
                    s,
                    lateral,
                    1.2,
                    2.6,
                    3.6,
                    base + 1.8,
                );
                this.kit.addCylinder(
                    "tunnel-fan-hub",
                    M.fence,
                    s,
                    lateral - side * 0.7,
                    1.5,
                    0.35,
                    base + 2.7,
                    10,
                );
                for (let slat = 0; slat < 3; slat += 1) {
                    this.kit.addBox(
                        "tunnel-fan-louver",
                        M.fence,
                        s + (slat - 1) * 0.9,
                        lateral - side * 0.72,
                        0.1,
                        1.4,
                        0.22,
                        base + 2.6,
                    );
                }
                // Fire hose cabinet with a lit locator lamp.
                this.kit.addBox(
                    "tunnel-hose-cabinet",
                    M.signalRed,
                    s + 24,
                    side * (road.halfWidthM + 0.9),
                    0.5,
                    1.3,
                    0.9,
                    base + 0.6,
                );
                this.kit.addBox(
                    "tunnel-hose-lamp",
                    M.signLit,
                    s + 24,
                    side * (road.halfWidthM + 0.9),
                    0.28,
                    0.28,
                    0.34,
                    base + 2.1,
                );
            }
            // Overhead exit sign gantry.
            for (const side of [-1, 1] as const) {
                this.kit.addCylinder(
                    "tunnel-gantry-post",
                    M.fence,
                    s + 48,
                    side * (road.halfWidthM + 0.7),
                    0.16,
                    5,
                    road.y,
                    6,
                );
            }
            this.kit.addBox("tunnel-exit-sign", M.signLit, s + 48, 0, 3.8, 0.8, 0.2, road.y + 4.4);
        }
    }
}
