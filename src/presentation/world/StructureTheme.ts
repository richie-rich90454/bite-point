import { ThemeKit, waterLevelFor, type Vec3 } from "./ThemeKit";

export class StructureThemeBuilder {
    constructor(private readonly kit: ThemeKit) {}

    buildTunnel(): void {
        const rows: Vec3[][] = [];
        for (let s = this.kit.startS; s <= this.kit.startS + this.kit.lengthM + 0.001; s += 8) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            const radius = road.halfWidthM + 2;
            const rise = radius * 0.95;
            const row: Vec3[] = [];
            for (let i = 0; i <= 14; i += 1) {
                const angle = (i / 14) * Math.PI;
                row.push(
                    this.kit.point(road, Math.cos(angle) * radius, base + Math.sin(angle) * rise),
                );
            }
            rows.push(row);
        }
        this.kit.surface("tunnel-arch", rows, this.kit.materials.tunnelShell, 1 / 3);

        const first = Math.ceil((this.kit.startS + 6) / 12) * 12;
        for (let s = first; s < this.kit.startS + this.kit.lengthM; s += 12) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            const radius = road.halfWidthM + 1.9;
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "tunnel-light",
                    this.kit.materials.tunnelLamp,
                    s,
                    side * radius * 0.78,
                    0.14,
                    0.3,
                    1.5,
                    base + radius * 0.62,
                );
                this.kit.addBox(
                    "tunnel-light-housing",
                    this.kit.materials.fence,
                    s,
                    side * (radius * 0.78 + 0.16),
                    0.16,
                    0.42,
                    1.8,
                    base + radius * 0.62,
                );
            }
            this.kit.addBox(
                "tunnel-ceiling-light",
                this.kit.materials.tunnelLamp,
                s,
                0,
                0.42,
                0.12,
                3.4,
                base + (road.halfWidthM + 2) * 0.95 - 0.16,
            );
        }

        const ribFirst = Math.ceil((this.kit.startS + 8) / 16) * 16;
        for (let s = ribFirst; s < this.kit.startS + this.kit.lengthM; s += 16) {
            const ribRows: Vec3[][] = [];
            for (const offset of [0, 0.85]) {
                const rs = s + offset;
                const road = this.kit.world.sample(rs);
                const base = this.kit.world.sampleAt(rs, 0).heightM;
                const radius = road.halfWidthM + 1.84;
                const rise = (road.halfWidthM + 2) * 0.95 * 0.98;
                const row: Vec3[] = [];
                for (let i = 1; i < 14; i += 1) {
                    const angle = (i / 14) * Math.PI;
                    row.push(
                        this.kit.point(
                            road,
                            Math.cos(angle) * radius,
                            base + Math.sin(angle) * rise,
                        ),
                    );
                }
                ribRows.push(row);
            }
            this.kit.surface(
                `tunnel-rib-${Math.round(s)}`,
                ribRows,
                this.kit.materials.wallB,
                1 / 3,
            );
            const half = this.kit.world.sample(s).halfWidthM;
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "tunnel-corbel",
                    this.kit.materials.curb,
                    s,
                    side * (half + 1.72),
                    0.42,
                    2.6,
                    0.55,
                    this.kit.world.sampleAt(s, 0).heightM,
                );
            }
        }

        const ventFirst = Math.ceil((this.kit.startS + 14) / 24) * 24;
        for (let s = ventFirst; s < this.kit.startS + this.kit.lengthM; s += 24) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.5);
                this.kit.addBox(
                    "tunnel-vent",
                    this.kit.materials.fence,
                    s,
                    lateral,
                    0.16,
                    1.15,
                    3.4,
                    base + 2.35,
                );
                for (let slat = 0; slat < 4; slat += 1) {
                    this.kit.addBox(
                        "tunnel-vent-slat",
                        this.kit.materials.roof,
                        s,
                        lateral - side * 0.1,
                        0.06,
                        0.08,
                        3.1,
                        base + 1.98 + slat * 0.24,
                    );
                }
                this.kit.addBox(
                    "tunnel-walkway",
                    this.kit.materials.foundation,
                    s + 12,
                    side * (road.halfWidthM + 0.85),
                    1.0,
                    0.24,
                    23.6,
                    base - 0.02,
                );
                this.kit.addBox(
                    "tunnel-marker",
                    this.kit.materials.hazard,
                    s + 12,
                    side * (road.halfWidthM + 0.38),
                    0.12,
                    0.34,
                    0.6,
                    base + 0.1,
                );
            }
        }
    }

    buildBridge(): void {
        const level = waterLevelFor(this.kit.world);
        const deckRows: Vec3[][] = [];
        const leftFascia: Vec3[][] = [];
        const rightFascia: Vec3[][] = [];
        for (let s = this.kit.startS; s <= this.kit.startS + this.kit.lengthM + 0.001; s += 8) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM - 0.45;
            const width = road.halfWidthM + 0.8;
            deckRows.push([this.kit.point(road, -width, base), this.kit.point(road, width, base)]);
            leftFascia.push([
                this.kit.point(road, -width, base),
                this.kit.point(road, -width, base - 1.6),
            ]);
            rightFascia.push([
                this.kit.point(road, width, base),
                this.kit.point(road, width, base - 1.6),
            ]);
            if ((s - this.kit.startS) % 16 < 8) {
                const roadNow = this.kit.world.sample(s);
                const baseNow = this.kit.world.sampleAt(s, 0).heightM - 2.2;
                for (const side of [-1, 1] as const) {
                    this.kit.addBox(
                        "bridge-girder",
                        this.kit.materials.foundation,
                        s + 4,
                        side * (roadNow.halfWidthM - 1.1),
                        0.9,
                        0.85,
                        8.1,
                        baseNow,
                    );
                }
            }
        }
        this.kit.surface("bridge-deck", deckRows, this.kit.materials.foundation, 1 / 3);
        this.kit.surface("bridge-fascia-left", leftFascia, this.kit.materials.wallB, 1 / 3);
        this.kit.surface("bridge-fascia-right", rightFascia, this.kit.materials.wallB, 1 / 3);

        const railFirst = Math.ceil((this.kit.startS + 1) / 3) * 3;
        for (let s = railFirst; s < this.kit.startS + this.kit.lengthM; s += 3) {
            const road = this.kit.world.sample(s + 1.5);
            const base = this.kit.world.sampleAt(s + 1.5, 0).heightM;
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM - 0.15);
                this.kit.addBox(
                    "bridge-post",
                    this.kit.materials.fence,
                    s,
                    lateral,
                    0.14,
                    1.1,
                    0.14,
                    base - 0.4,
                );
                for (const height of [0.5, 0.95]) {
                    this.kit.addBox(
                        "bridge-rail",
                        this.kit.materials.fence,
                        s + 1.5,
                        lateral,
                        0.12,
                        0.12,
                        3.05,
                        base - 0.4 + height,
                    );
                }
                this.kit.addBox(
                    "bridge-kickplate",
                    this.kit.materials.foundation,
                    s + 1.5,
                    lateral,
                    0.08,
                    0.22,
                    3.05,
                    base - 0.36,
                );
            }
        }

        const jointFirst = Math.ceil((this.kit.startS + 10) / 24) * 24;
        for (let s = jointFirst; s < this.kit.startS + this.kit.lengthM; s += 24) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            this.kit.addBox(
                "bridge-expansion-joint",
                this.kit.materials.roof,
                s,
                0,
                road.halfWidthM * 2,
                0.03,
                0.42,
                base + 0.04,
            );
        }

        const pylonFirst = Math.ceil((this.kit.startS + 20) / 40) * 40;
        for (let s = pylonFirst; s < this.kit.startS + this.kit.lengthM; s += 40) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM - 1.6;
            const bottom = level - 2;
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM - 0.8);
                this.kit.addCylinder(
                    "bridge-pylon",
                    this.kit.materials.wallB,
                    s,
                    lateral,
                    1.8,
                    base - bottom,
                    bottom,
                    12,
                );
            }
            this.kit.addBox(
                "bridge-crossbeam",
                this.kit.materials.wallB,
                s,
                0,
                2 * (road.halfWidthM - 0.8) + 1.8,
                0.9,
                1.4,
                base - 0.9,
            );

            const towerTop = base + 15.5;
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM - 0.8);
                this.kit.addCylinder(
                    "bridge-tower",
                    this.kit.materials.wallB,
                    s,
                    lateral,
                    1.35,
                    16.5,
                    base,
                    10,
                );
                this.kit.addBox(
                    "bridge-tower-beacon",
                    this.kit.materials.signalRed,
                    s,
                    lateral,
                    0.26,
                    0.26,
                    0.26,
                    towerTop - 0.3,
                );
                for (const offset of [8, 15, 22]) {
                    for (const direction of [-1, 1] as const) {
                        const deckS = s + direction * offset;
                        const deckY = this.kit.world.sampleAt(deckS, 0).heightM + 0.35;
                        this.addCable(
                            s,
                            lateral,
                            towerTop - 1.2,
                            s + direction * offset,
                            lateral,
                            deckY,
                        );
                    }
                }
            }
            this.kit.addBox(
                "bridge-tower-cap",
                this.kit.materials.wallB,
                s,
                0,
                2 * (road.halfWidthM - 0.8) + 2.4,
                1.1,
                1.7,
                towerTop - 0.6,
            );
            this.kit.addBox(
                "bridge-tower-brace",
                this.kit.materials.wallB,
                s,
                0,
                2 * (road.halfWidthM - 0.8) + 0.6,
                0.5,
                0.7,
                base + 7.4,
            );
        }

        const lampFirst = Math.ceil((this.kit.startS + 12) / 24) * 24;
        for (let s = lampFirst; s < this.kit.startS + this.kit.lengthM; s += 24) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM - 0.3);
                this.kit.addCylinder(
                    "bridge-lamp-post",
                    this.kit.materials.fence,
                    s,
                    lateral,
                    0.14,
                    5.4,
                    base - 0.3,
                );
                this.kit.addBox(
                    "bridge-lamp-arm",
                    this.kit.materials.fence,
                    s,
                    side * (road.halfWidthM - 1.5),
                    1.6,
                    0.1,
                    0.12,
                    base + 4.95,
                );
                this.kit.addBox(
                    "bridge-lamp-head",
                    this.kit.materials.tunnelLamp,
                    s,
                    side * (road.halfWidthM - 2.2),
                    0.5,
                    0.14,
                    0.3,
                    base + 4.88,
                );
            }
        }

        this.kit.addWater([-200, -140, -80, 0, 80, 140, 200], level);
    }

    addCable(
        s0: number,
        lateral0: number,
        y0: number,
        s1: number,
        lateral1: number,
        y1: number,
    ): void {
        const midS = (s0 + s1) * 0.5;
        const midLateral = (lateral0 + lateral1) * 0.5;
        const along = s1 - s0;
        const rise = y1 - y0;
        const length = Math.hypot(along, rise);
        const tilt = Math.atan2(along, rise);
        this.kit.place(
            this.kit.materials.cylinderSource("bridge-cable", this.kit.materials.fence, 5),
            midS,
            midLateral,
            (y0 + y1) * 0.5,
            0.13,
            length,
            0.13,
            0,
            tilt,
        );
    }
}
