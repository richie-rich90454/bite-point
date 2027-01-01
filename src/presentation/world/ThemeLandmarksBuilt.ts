import { ThemeKit } from "./ThemeKit";

export class BuiltThemeLandmarks {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    buildIndustrial(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(520, 50)) {
            if (!this.kit.isTheme(s, "industrial")) continue;
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 520) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 22);
            const base = this.ground(s, lateral);
            // Flare stack: tall steel column, service platform and lit flare tip.
            this.kit.addCylinder("refinery-stack", M.fence, s, lateral, 2.2, 26, base, 8);
            this.kit.addCylinder(
                "refinery-stack-band",
                M.hazard,
                s,
                lateral,
                2.4,
                1.4,
                base + 9,
                8,
            );
            this.kit.addBox("refinery-platform", M.fence, s, lateral, 5, 0.4, 5, base + 17);
            this.kit.addCylinder("refinery-flare", M.signLit, s, lateral, 1.2, 2.4, base + 26, 8);
            // Pipe bridge rising from the stack toward the roadside.
            for (let pipe = 0; pipe < 2; pipe += 1) {
                this.kit.addCylinder(
                    "refinery-pipe",
                    M.pipe,
                    s + 3 + pipe * 2.2,
                    side * (road.halfWidthM + 9),
                    0.9,
                    1,
                    base + 12 + pipe * 1.2,
                    8,
                );
                this.kit.addBox(
                    "pipe-support",
                    M.fence,
                    s + 3 + pipe * 2.2,
                    side * (road.halfWidthM + 9),
                    0.6,
                    12,
                    0.6,
                    base,
                );
            }
            // Water tower for the industrial skyline.
            const tower = -side * (road.halfWidthM + 34);
            const towerBase = this.ground(s - 40, tower);
            this.kit.addCylinder(
                "works-water-tower",
                M.tank,
                s - 40,
                tower,
                7,
                8,
                towerBase + 14,
                12,
            );
            for (const leg of [-2.2, 2.2]) {
                this.kit.addCylinder(
                    "water-tower-leg",
                    M.fence,
                    s - 40,
                    tower + leg,
                    0.7,
                    14,
                    towerBase,
                    6,
                );
            }
        }
    }

    buildTunnel(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(260, 30)) {
            if (!this.kit.isTheme(s, "tunnel")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.6);
                const base = this.ground(s, lateral);
                this.kit.addBox(
                    "tunnel-phone-box",
                    M.hazard,
                    s,
                    lateral,
                    0.8,
                    1.6,
                    0.5,
                    base + 0.8,
                );
                this.kit.addBox(
                    "tunnel-phone-light",
                    M.signLit,
                    s,
                    lateral,
                    0.6,
                    0.35,
                    0.16,
                    base + 2.6,
                );
                this.kit.addCylinder(
                    "tunnel-reflector",
                    M.signalAmber,
                    s + 6,
                    side * (road.halfWidthM + 0.6),
                    0.16,
                    0.9,
                    base,
                    6,
                );
            }
        }
    }

    buildBridge(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(300, 40)) {
            if (!this.kit.isTheme(s, "bridge")) continue;
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.3);
                const base = this.ground(s, lateral);
                this.kit.addCylinder("bridge-beacon-post", M.fence, s, lateral, 0.18, 2.6, base, 6);
                this.kit.addBox(
                    "bridge-beacon",
                    M.signalAmber,
                    s,
                    lateral,
                    0.36,
                    0.36,
                    0.36,
                    base + 2.6,
                );
            }
            // Refuge bay markers and an emergency call cabinet mid-span.
            this.kit.addBox(
                "bridge-call-cabinet",
                M.signalRed,
                s + 25,
                road.halfWidthM + 1.8,
                0.7,
                1.2,
                0.45,
                this.ground(s + 25, road.halfWidthM + 1.8),
            );
        }
    }
}
