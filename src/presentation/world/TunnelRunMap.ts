import type { ThemeKit } from "./ThemeKit";
import { StructureThemeBuilder } from "./StructureTheme";

/** Tunnel Run: long underground gallery with service bays, fans, signs and emergency equipment. */
export class TunnelRunMap {
    constructor(private readonly kit: ThemeKit) {}

    private ground(s: number, lateral: number): number {
        return this.kit.world.sampleAt(s, lateral).heightM;
    }

    build(): void {
        new StructureThemeBuilder(this.kit).buildTunnel();
        this.buildServiceBays();
        this.buildOverheadSigns();
        this.buildWallServices();
        this.buildEmergencyPhones();
    }

    private buildServiceBays(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(420, 40)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 420) % 2 === 0 ? -1 : 1;
            const lateral = side * (road.halfWidthM + 1.9);
            const base = this.ground(s, lateral);
            // Recessed maintenance bay with hazard stripes and a tool locker.
            this.kit.addBox(
                "tunnel-bay-recess",
                M.tunnelShell,
                s,
                lateral + side * 1.2,
                2.8,
                3.4,
                9,
                base,
            );
            this.kit.addBox(
                "tunnel-bay-back",
                M.foundation,
                s,
                lateral + side * 2.6,
                0.35,
                3.2,
                8.6,
                base + 0.1,
            );
            this.kit.addBox("tunnel-bay-stripe", M.hazard, s, lateral, 0.3, 0.28, 9, base + 0.08);
            for (const offset of [-4.4, 4.4]) {
                this.kit.addBox(
                    "tunnel-bay-column",
                    M.wallC,
                    s + offset,
                    lateral,
                    0.45,
                    3.5,
                    0.45,
                    base,
                );
            }
            this.kit.addBox(
                "tunnel-tool-locker",
                M.signalRed,
                s + 1.8,
                lateral + side * 1.9,
                1.3,
                1.9,
                0.6,
                base + 0.3,
            );
            this.kit.addBox(
                "tunnel-tool-lamp",
                M.signLit,
                s - 2.6,
                lateral + side * 1.4,
                1.4,
                0.22,
                0.28,
                base + 3.2,
            );
            this.kit.addBox(
                "tunnel-bay-sign",
                M.signLit,
                s,
                lateral + side * 1.55,
                2.2,
                0.6,
                0.16,
                base + 2.7,
            );
        }
        // Reflective blue kilometre markers along the wall.
        for (const s of this.kit.slots(100, 20)) {
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 0.55);
                const base = this.ground(s, lateral);
                this.kit.addBox(
                    "tunnel-km-marker",
                    M.signalGreen,
                    s,
                    lateral,
                    0.34,
                    0.5,
                    0.12,
                    base + 0.9,
                );
                this.kit.addBox(
                    "tunnel-km-reflect",
                    M.signLit,
                    s,
                    lateral - side * 0.06,
                    0.16,
                    0.16,
                    0.05,
                    base + 1.4,
                );
            }
        }
    }

    private buildOverheadSigns(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(360, 40)) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            for (const side of [-1, 1] as const) {
                this.kit.addBox(
                    "tunnel-sign-post",
                    M.fence,
                    s,
                    side * (road.halfWidthM + 1.1),
                    0.2,
                    5,
                    0.2,
                    base,
                );
            }
            this.kit.addBox(
                "tunnel-sign-truss",
                M.fence,
                s,
                0,
                road.halfWidthM * 2 + 2.6,
                0.26,
                0.26,
                base + 4.7,
            );
            this.kit.addBox("tunnel-sign-panel", M.wallC, s, 0, 5.4, 1.15, 0.16, base + 3.9);
            this.kit.addBox(
                "tunnel-sign-text",
                M.signalGreen,
                s - 0.1,
                -1.1,
                1.8,
                0.34,
                0.04,
                base + 4.15,
            );
            this.kit.addBox(
                "tunnel-sign-arrow",
                M.hazard,
                s - 0.1,
                1.5,
                1.2,
                0.34,
                0.04,
                base + 4.15,
            );
            // Overhead lane-use signals.
            for (const lateral of [-2.3, 2.3]) {
                this.kit.addBox(
                    "tunnel-lane-signal",
                    M.wallC,
                    s,
                    lateral,
                    0.9,
                    0.7,
                    0.24,
                    base + 4.4,
                );
                this.kit.addBox(
                    "tunnel-lane-light",
                    M.signalGreen,
                    s - 0.14,
                    lateral,
                    0.28,
                    0.28,
                    0.06,
                    base + 4.6,
                );
            }
        }
    }

    private buildWallServices(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(48, 12)) {
            const road = this.kit.world.sample(s);
            for (const side of [-1, 1] as const) {
                const lateral = side * (road.halfWidthM + 1.2);
                const base = this.ground(s, lateral);
                // Cable conduits and pipe runs with brackets.
                for (const run of [0, 0.28, 0.52]) {
                    this.kit.addBox(
                        "tunnel-conduit",
                        M.pipe,
                        s,
                        lateral,
                        0.14,
                        0.14,
                        47,
                        base + 3.15 + run,
                    );
                }
                for (const bracket of [-18, 0, 18]) {
                    this.kit.addBox(
                        "tunnel-conduit-bracket",
                        M.fence,
                        s + bracket,
                        lateral,
                        0.18,
                        1.2,
                        0.14,
                        base + 2.85,
                    );
                }
                this.kit.place(
                    M.boxSource("tunnel-wall-tile", M.wallB),
                    s,
                    lateral,
                    0.06,
                    0.34,
                    1.6,
                    47,
                    base + 0.55,
                );
            }
        }
        // Ventilation booster fans hanging from the ceiling.
        for (const s of this.kit.slots(220, 30)) {
            const road = this.kit.world.sample(s);
            const base = this.kit.world.sampleAt(s, 0).heightM;
            const ceiling = base + (road.halfWidthM + 2) * 0.95 - 0.7;
            for (const lateral of [-2.4, 2.4]) {
                this.kit.addCylinder(
                    "tunnel-jet-fan",
                    M.fence,
                    s,
                    lateral,
                    1.3,
                    3.2,
                    ceiling - 0.65,
                    12,
                );
                this.kit.addBox(
                    "tunnel-jet-fan-hanger",
                    M.fence,
                    s,
                    lateral,
                    0.16,
                    0.9,
                    0.16,
                    ceiling - 0.2,
                );
                this.kit.addCylinder(
                    "tunnel-jet-fan-hub",
                    M.wallC,
                    s + 1.62,
                    lateral,
                    0.75,
                    0.12,
                    ceiling - 0.65,
                    10,
                );
            }
        }
    }

    private buildEmergencyPhones(): void {
        const M = this.kit.materials;
        for (const s of this.kit.slots(150, 30)) {
            const road = this.kit.world.sample(s);
            const side = Math.round(s / 150) % 2 === 0 ? 1 : -1;
            const lateral = side * (road.halfWidthM + 0.9);
            const base = this.ground(s, lateral);
            // Emergency phone bay with blue beacon and fire extinguisher cabinet.
            this.kit.addBox("tunnel-phone-booth", M.hazard, s, lateral, 0.7, 1.8, 0.7, base + 0.35);
            this.kit.addBox(
                "tunnel-phone-door",
                M.foundation,
                s,
                lateral - side * 0.36,
                0.55,
                1.3,
                0.08,
                base + 0.55,
            );
            this.kit.addBox(
                "tunnel-phone-beacon",
                M.signalAmber,
                s,
                lateral,
                0.38,
                0.32,
                0.4,
                base + 2.25,
            );
            this.kit.addBox(
                "tunnel-extinguisher-cabinet",
                M.signalRed,
                s + 14,
                side * (road.halfWidthM + 0.9),
                0.55,
                1.25,
                0.4,
                base + 0.5,
            );
            this.kit.addBox(
                "tunnel-extinguisher-lamp",
                M.signLit,
                s + 14,
                side * (road.halfWidthM + 0.9),
                0.26,
                0.26,
                0.12,
                base + 1.95,
            );
            // Direction to nearest exit.
            this.kit.addBox(
                "tunnel-exit-arrow",
                M.signalGreen,
                s - 8,
                side * (road.halfWidthM + 0.85),
                1.1,
                0.34,
                0.08,
                base + 2.6,
            );
        }
    }
}
