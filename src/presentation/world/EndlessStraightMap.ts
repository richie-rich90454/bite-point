import type { ThemeKit } from "./ThemeKit";
import { DesertThemeBuilder } from "./DesertTheme";
import { RoadSignatures } from "./MapSignaturesRoads";

/** Endless Straight: desert proving ground with a pit complex, grandstands and timing gantries. */
export class EndlessStraightMap {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        new DesertThemeBuilder(this.kit).buildDesert();
        new RoadSignatures(this.kit).buildEndlessStraight();
        this.buildPitComplex();
        this.buildGrandstands();
        this.buildStartLine();
    }

    private buildPitComplex(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(3000, 120)) {
            const road = this.kit.world.sample(s);
            const side = 1;
            const pitLane = side * (road.halfWidthM + 6);
            const base = this.ground(s, pitLane);
            // Pit lane, team garages and fuel station.
            this.kit.addBox("pit-lane", M.road, s, pitLane, 5.4, 0.08, 78, base + 0.03);
            this.kit.addBox(
                "pit-lane-line",
                M.markings,
                s,
                pitLane - side * 2.6,
                0.16,
                0.04,
                78,
                base + 0.08,
            );
            for (let garage = 0; garage < 4; garage += 1) {
                const garageS = s + (garage - 1.5) * 14;
                const front = pitLane + side * 5.2;
                const garageBase = this.ground(garageS, front);
                this.kit.addBox(
                    "pit-garage-body",
                    M.wallB,
                    garageS,
                    front,
                    8,
                    4.4,
                    11.4,
                    garageBase + 0.2,
                );
                this.kit.addBox(
                    "pit-garage-door",
                    M.roof,
                    garageS - side * 0.6,
                    front - side * 4.05,
                    0.18,
                    3.2,
                    7.6,
                    garageBase + 0.4,
                );
                this.kit.addBox(
                    "pit-garage-window",
                    M.storefrontGlass,
                    garageS,
                    front - side * 4.08,
                    6,
                    0.8,
                    0.08,
                    garageBase + 3.9,
                );
                this.kit.addBox(
                    "pit-garage-sign",
                    garage % 2 === 0 ? M.signalRed : M.hazard,
                    garageS,
                    front - side * 4.1,
                    4.6,
                    0.7,
                    0.08,
                    garageBase + 4.2,
                );
                for (let bay = -1; bay <= 1; bay += 1) {
                    this.kit.addBox(
                        "pit-garage-lamp",
                        M.signLit,
                        garageS + bay * 3,
                        front - side * 4.0,
                        1.4,
                        0.14,
                        0.12,
                        garageBase + 3.3,
                    );
                }
            }
            // Temporary race control tower behind the garages.
            const tower = pitLane + side * 13;
            const towerBase = this.ground(s, tower);
            this.kit.addBox("pit-tower-leg-a", M.foundation, s, tower, 2.4, 9, 2.4, towerBase);
            this.kit.addBox("pit-tower-cabin", M.wallB, s, tower, 6.2, 3.6, 8, towerBase + 9);
            this.kit.addBox(
                "pit-tower-glass",
                M.storefrontGlass,
                s,
                tower - side * 3.1,
                8.4,
                2.2,
                0.18,
                towerBase + 9.6,
            );
            this.kit.place(
                M.boxSource("pit-tower-roof", M.roof),
                s,
                tower,
                towerBase + 13,
                7.4,
                0.4,
                9.2,
                0,
                0.1,
            );
            this.kit.addCylinder(
                "pit-tower-mast",
                M.fence,
                s + 2,
                tower,
                0.16,
                5,
                towerBase + 13.2,
                6,
            );
            this.kit.addBox(
                "pit-tower-beacon",
                M.signalRed,
                s + 2,
                tower,
                0.45,
                0.45,
                0.45,
                towerBase + 18.2,
            );
            // Team haulers parked beside the garages.
            for (let truck = 0; truck < 2; truck += 1) {
                const truckS = s - 26 + truck * 14;
                const truckLateral = pitLane - side * 1.4;
                const truckBase = this.ground(truckS, truckLateral);
                this.kit.addBox(
                    "pit-hauler",
                    M.snow,
                    truckS,
                    truckLateral,
                    2.6,
                    3,
                    9,
                    truckBase + 0.5,
                );
                this.kit.addBox(
                    "pit-hauler-stripe",
                    M.signalRed,
                    truckS,
                    truckLateral - side * 1.32,
                    2.4,
                    0.6,
                    9.02,
                    truckBase + 1.5,
                );
                this.kit.addBox(
                    "pit-hauler-cab",
                    M.signalRed,
                    truckS + 5,
                    truckLateral,
                    2.5,
                    2.6,
                    2.6,
                    truckBase + 0.5,
                );
                for (const wheel of [-3.4, -2, 4.4]) {
                    for (const track of [-1.3, 1.3]) {
                        this.kit.addCylinder(
                            "pit-hauler-wheel",
                            M.roof,
                            truckS + wheel,
                            truckLateral + track,
                            1,
                            0.4,
                            truckBase + 0.15,
                            12,
                        );
                    }
                }
            }
        }
    }

    private buildGrandstands(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1500, 90)) {
            const road = this.kit.world.sample(s);
            const side = -1;
            const lateral = side * (road.halfWidthM + 17);
            const base = this.ground(s + 30, lateral);
            // Tiered covered grandstand with roof trusses and floodlights.
            for (let row = 0; row < 6; row += 1) {
                this.kit.addBox(
                    "grandstand-step",
                    M.sidewalk,
                    s + 30,
                    lateral - side * row * 1.7,
                    4,
                    0.8 + row * 0.8,
                    1.6,
                    base,
                );
                this.kit.addBox(
                    "grandstand-seat",
                    row % 2 === 0 ? M.signalRed : M.awning,
                    s + 30,
                    lateral - side * row * 1.7,
                    3.4,
                    0.3,
                    0.45,
                    base + 0.85 + row * 0.8,
                );
            }
            const roofBase = base + 7.4;
            for (const sOffset of [-16, 0, 16]) {
                this.kit.addCylinder(
                    "grandstand-column",
                    M.fence,
                    s + 30 + sOffset,
                    lateral + side * 4,
                    0.34,
                    8.4,
                    base,
                    8,
                );
            }
            this.kit.addBox(
                "grandstand-roof",
                M.roof,
                s + 30,
                lateral - side * 1.4,
                11,
                0.45,
                42,
                roofBase,
            );
            this.kit.addBox(
                "grandstand-fascia",
                M.signalRed,
                s + 30,
                lateral - side * 6.4,
                0.32,
                0.7,
                42,
                roofBase - 0.15,
            );
            for (const lamp of [-14, 14]) {
                this.kit.addCylinder(
                    "grandstand-floodlight",
                    M.fence,
                    s + 30 + lamp,
                    lateral + side * 4.5,
                    0.22,
                    4,
                    roofBase,
                    8,
                );
                this.kit.addBox(
                    "grandstand-light-bar",
                    M.tunnelLamp,
                    s + 30 + lamp,
                    lateral + side * 4.5,
                    4.4,
                    0.45,
                    0.25,
                    roofBase + 4,
                );
            }
            // Distance hoarding boards along the barrier.
            for (let board = 0; board < 5; board += 1) {
                const material = board % 2 === 0 ? M.signLit : M.hazard;
                this.kit.addBox(
                    "track-hoarding",
                    material,
                    s + 12 + board * 8,
                    -side * (road.halfWidthM + 3.4),
                    7.2,
                    1.1,
                    0.16,
                    this.ground(s + 12 + board * 8, -side * (road.halfWidthM + 3.4)) + 0.7,
                );
            }
        }
    }

    private buildStartLine(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(1500, 90)) {
            const road = this.kit.world.sample(s);
            for (let column = 0; column < 8; column += 1) {
                for (let row = 0; row < 2; row += 1) {
                    const lateral = (column - 3.5) * (road.halfWidthM / 4);
                    this.kit.place(
                        M.boxSource("start-line-check", (column + row) % 2 === 0 ? M.snow : M.roof),
                        s,
                        lateral,
                        0.05,
                        road.halfWidthM / 4.2,
                        0.02,
                        0.7,
                        0,
                    );
                }
            }
            // Pit exit blend line and speed limit boards.
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.4);
                const base = this.ground(s, lateral);
                this.kit.addCylinder("start-light-post", M.fence, s, lateral, 0.24, 7.6, base, 8);
                this.kit.addBox(
                    "start-light-housing",
                    M.roof,
                    s,
                    lateral - side * 0.6,
                    1.6,
                    0.9,
                    0.7,
                    base + 7.4,
                );
                for (let light = -1; light <= 1; light += 1) {
                    this.kit.addBox(
                        "start-light",
                        M.signalRed,
                        s - 0.42,
                        lateral - side * 0.6 + light * 0.48,
                        0.28,
                        0.28,
                        0.08,
                        base + 7.6,
                    );
                }
            }
        }
    }
}
