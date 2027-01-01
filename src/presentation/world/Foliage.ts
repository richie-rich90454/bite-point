import type { Mesh } from "../babylon";
import { ThemeKit } from "./ThemeKit";

export class FoliageBuilder {
    constructor(private readonly kit: ThemeKit) {}

    addTrees(count: number, conifer: boolean): void {
        const themes = conifer
            ? ["alpine", "mountain", "summit"]
            : ["forest", "proving", "coast", "country"];
        for (let i = 0; i < count; i += 1) {
            const s = this.kit.startS + this.kit.random() * this.kit.lengthM;
            if (!this.kit.isTheme(s, ...themes)) continue;
            const side = this.kit.random() < 0.5 ? -1 : 1;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 5 + this.kit.random() * 40);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            if (conifer || this.kit.random() < 0.32) {
                this.buildConifer(s, lateral, base, 5 + this.kit.random() * 8);
            } else {
                this.buildBroadleaf(s, lateral, base, 5 + this.kit.random() * 6);
            }
            if (this.kit.random() < (conifer ? 0.35 : 0.55)) {
                const offsetS = s + (this.kit.random() - 0.5) * 7;
                const offsetLateral =
                    lateral +
                    side * (2 + this.kit.random() * 6) * (this.kit.random() < 0.5 ? 1 : -1);
                const clusterBase = this.kit.world.sampleAt(offsetS, offsetLateral).heightM;
                if (conifer) {
                    this.buildConifer(
                        offsetS,
                        offsetLateral,
                        clusterBase,
                        4 + this.kit.random() * 7,
                    );
                } else {
                    this.buildBroadleaf(
                        offsetS,
                        offsetLateral,
                        clusterBase,
                        4 + this.kit.random() * 5,
                    );
                }
            }
        }
    }

    buildConifer(s: number, lateral: number, base: number, height: number): void {
        const trunkHeight = height * 0.34;
        const girth = 0.55 + this.kit.random() * 0.3;
        this.kit.place(
            this.kit.materials.treeTrunk,
            s,
            lateral,
            base + trunkHeight * 0.5,
            girth,
            trunkHeight / 5,
            girth,
            this.kit.random() * Math.PI * 2,
        );
        const source = this.kit.materials.coneSource("pine", this.kit.materials.pine, 7);
        const snowSource = this.kit.materials.coneSource("snow-cap", this.kit.materials.snow, 8);
        const snowy = this.kit.isTheme(s, "alpine", "summit");
        const tiers = height > 8 ? 4 : 3;
        const totalCanopy = height - trunkHeight * 0.55;
        let y = base + trunkHeight * 0.72;
        for (let tier = 0; tier < tiers; tier += 1) {
            const progress = tier / tiers;
            const width = height * (0.35 - progress * 0.21) * (0.88 + this.kit.random() * 0.24);
            const tierHeight = totalCanopy * (0.54 - progress * 0.12);
            const offsetS = (this.kit.random() - 0.5) * width * 0.28;
            const offsetLateral = (this.kit.random() - 0.5) * width * 0.28;
            this.kit.place(
                source,
                s + offsetS,
                lateral + offsetLateral,
                y + tierHeight * 0.5,
                width,
                tierHeight,
                width,
                this.kit.random() * Math.PI * 2,
            );
            if (tier < 2) {
                const angle = this.kit.random() * Math.PI * 2;
                const bough = width * (0.58 + this.kit.random() * 0.14);
                this.kit.place(
                    source,
                    s + offsetS + Math.cos(angle) * width * 0.2,
                    lateral + offsetLateral + Math.sin(angle) * width * 0.2,
                    y + tierHeight * 0.32,
                    bough,
                    tierHeight * 0.6,
                    bough,
                    this.kit.random() * Math.PI * 2,
                );
            }
            if (snowy && tier >= tiers - 2) {
                const top = tier === tiers - 1;
                const capWidth = width * (top ? 0.52 : 0.66);
                this.kit.place(
                    snowSource,
                    s + offsetS,
                    lateral + offsetLateral,
                    y + tierHeight * (top ? 0.72 : 0.5),
                    capWidth,
                    tierHeight * 0.34,
                    capWidth,
                    this.kit.random() * Math.PI * 2,
                );
            }
            y += tierHeight * 0.44;
        }
    }

    buildBroadleaf(s: number, lateral: number, base: number, height: number): void {
        const trunkHeight = height * (0.42 + this.kit.random() * 0.08);
        const girth = 0.6 + this.kit.random() * 0.3;
        this.kit.place(
            this.kit.materials.treeTrunk,
            s,
            lateral,
            base + trunkHeight * 0.5,
            girth,
            trunkHeight / 5,
            girth,
            this.kit.random() * Math.PI * 2,
            (this.kit.random() - 0.5) * 0.14,
        );
        const canopyHeight = height - trunkHeight * 0.6;
        const width = height * (0.42 + this.kit.random() * 0.12);
        const canopyCenter = base + trunkHeight + canopyHeight * 0.4;
        for (let branch = 0; branch < 2; branch += 1) {
            const angle = this.kit.random() * Math.PI * 2;
            const length = canopyHeight * (0.3 + this.kit.random() * 0.14);
            const tilt = 0.6 + this.kit.random() * 0.3;
            this.kit.place(
                this.kit.materials.treeTrunk,
                s + Math.cos(angle) * length * 0.22,
                lateral + Math.sin(angle) * length * 0.22,
                base + trunkHeight * 0.88 + Math.cos(tilt) * length * 0.32,
                0.16,
                length / 5,
                0.16,
                angle,
                tilt,
            );
        }
        const sideAngle = this.kit.random() * Math.PI * 2;
        const lobes: Array<{
            source: Mesh;
            angle: number;
            reach: number;
            y: number;
            size: number;
            tall: number;
        }> = [
            {
                source: this.kit.materials.treeCanopy,
                angle: 0,
                reach: 0,
                y: canopyCenter,
                size: width,
                tall: canopyHeight * 0.78,
            },
            {
                source: this.kit.materials.treeCanopyDark,
                angle: sideAngle,
                reach: width * 0.34,
                y: canopyCenter - canopyHeight * 0.06,
                size: width * 0.66,
                tall: canopyHeight * 0.56,
            },
            {
                source: this.kit.materials.treeCanopyLight,
                angle: sideAngle + Math.PI + (this.kit.random() - 0.5) * 0.8,
                reach: width * 0.3,
                y: canopyCenter - canopyHeight * 0.01,
                size: width * 0.62,
                tall: canopyHeight * 0.52,
            },
            {
                source: this.kit.materials.treeCanopyLight,
                angle: sideAngle + (this.kit.random() - 0.5) * 1.6,
                reach: width * 0.14,
                y: canopyCenter + canopyHeight * 0.18,
                size: width * 0.52,
                tall: canopyHeight * 0.46,
            },
        ];
        for (const lobe of lobes) {
            this.kit.place(
                lobe.source,
                s + Math.cos(lobe.angle) * lobe.reach,
                lateral + Math.sin(lobe.angle) * lobe.reach,
                lobe.y,
                lobe.size,
                lobe.tall,
                lobe.size * (0.86 + this.kit.random() * 0.24),
                this.kit.random() * Math.PI * 2,
            );
        }
    }

    addUndergrowth(count: number): void {
        const sources = [
            this.kit.materials.coneSource("grass-tuft", this.kit.materials.grassTuft, 5),
            this.kit.materials.coneSource("pine", this.kit.materials.pine, 7),
            this.kit.materials.rock,
        ];
        for (let i = 0; i < count; i += 1) {
            const s = this.kit.startS + this.kit.random() * this.kit.lengthM;
            const side = this.kit.random() < 0.5 ? -1 : 1;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 3.2 + this.kit.random() * 28);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const bush = i % 4 !== 3;
            if (bush) {
                const pieces = 1 + Math.floor(this.kit.random() * 3);
                for (let piece = 0; piece < pieces; piece += 1) {
                    const scale = 0.7 + this.kit.random() * 1.1;
                    const source = this.kit.random() < 0.65 ? sources[0]! : sources[1]!;
                    this.kit.place(
                        source,
                        s + (this.kit.random() - 0.5) * 1.4,
                        lateral + (this.kit.random() - 0.5) * 1.4,
                        base + scale * 0.42,
                        scale * 1.25,
                        scale * (0.8 + this.kit.random() * 0.4),
                        scale * 1.25,
                        this.kit.random() * Math.PI * 2,
                    );
                }
            } else {
                this.kit.place(
                    this.kit.materials.rock,
                    s,
                    lateral,
                    base + 0.12,
                    0.5 + this.kit.random() * 0.5,
                    0.3 + this.kit.random() * 0.3,
                    0.5 + this.kit.random() * 0.6,
                    this.kit.random() * Math.PI * 2,
                );
            }
        }
    }

    addFallenLogs(count: number): void {
        const source = this.kit.materials.cylinderSource(
            "fallen-log",
            this.kit.materials.trunkMaterial,
            7,
        );
        for (let i = 0; i < count; i += 1) {
            const s = this.kit.startS + this.kit.random() * this.kit.lengthM;
            if (!this.kit.isTheme(s, "forest", "alpine", "mountain", "summit")) continue;
            const side = this.kit.random() < 0.5 ? -1 : 1;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 4.5 + this.kit.random() * 16);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const length = 4 + this.kit.random() * 4;
            this.kit.place(
                source,
                s,
                lateral,
                base + 0.24,
                0.5 + this.kit.random() * 0.3,
                length,
                0.5 + this.kit.random() * 0.3,
                this.kit.random() * Math.PI,
                Math.PI / 2,
            );
        }
    }

    addRocks(count: number): void {
        for (let i = 0; i < count; i += 1) {
            const s = this.kit.startS + this.kit.random() * this.kit.lengthM;
            const side = this.kit.random() < 0.5 ? -1 : 1;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 3.5 + this.kit.random() * 26);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const scale = 0.6 + this.kit.random() * 1.8;
            this.kit.place(
                this.kit.materials.rock,
                s,
                lateral,
                base + scale * 0.32,
                scale * (1.1 + this.kit.random() * 0.6),
                scale * (0.55 + this.kit.random() * 0.4),
                scale,
                this.kit.random() * Math.PI * 2,
            );
            if (this.kit.random() < 0.4) {
                this.kit.place(
                    this.kit.materials.rock,
                    s + 1.5 + this.kit.random() * 2,
                    lateral + side * (1 + this.kit.random() * 2),
                    base + scale * 0.18,
                    scale * 0.65,
                    scale * 0.45,
                    scale * 0.7,
                    this.kit.random() * Math.PI * 2,
                );
            }
            if (this.kit.random() < 0.25) {
                this.kit.place(
                    this.kit.materials.cylinderSource(
                        "cliff-column",
                        this.kit.materials.rockMaterial,
                        7,
                    ),
                    s + 2 + this.kit.random() * 2,
                    lateral + side * (2 + this.kit.random() * 3),
                    base + scale * 0.7,
                    scale * 0.9,
                    scale * 2.2,
                    scale * 0.8,
                    this.kit.random() * Math.PI * 2,
                );
            }
        }
    }

    addSnowPatches(count: number): void {
        const source = this.kit.materials.cylinderSource("snow-patch", this.kit.materials.snow, 12);
        for (let i = 0; i < count; i += 1) {
            const s = this.kit.startS + this.kit.random() * this.kit.lengthM;
            const side = this.kit.random() < 0.5 ? -1 : 1;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 4 + this.kit.random() * 48);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const size = 2 + this.kit.random() * 5;
            this.kit.place(source, s, lateral, base + 0.05, size, 0.06, size, 0);
        }
    }

    addGrassTufts(count: number): void {
        const source = this.kit.materials.coneSource("grass-tuft", this.kit.materials.grassTuft, 5);
        for (let i = 0; i < count; i += 1) {
            const s = this.kit.startS + this.kit.random() * this.kit.lengthM;
            const side = this.kit.random() < 0.5 ? -1 : 1;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 2.5 + this.kit.random() * 40);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            const scale = 0.5 + this.kit.random() * 0.8;
            this.kit.place(source, s, lateral, base + scale * 0.3, scale, scale * 0.7, scale, 0);
        }
    }
}
