import { ThemeKit } from "./ThemeKit";

export class IndustrialYardBuilder {
    constructor(private readonly kit: ThemeKit) {}

    buildSiloCluster(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const lateral = side * (road.halfWidthM + 52 + random() * 8);
        const base = this.kit.world.sampleAt(s, lateral).heightM;
        const count = 2 + Math.floor(random() * 2);
        const roofSource = this.kit.materials.coneSource("silo-roof", this.kit.materials.tank, 12);
        for (let index = 0; index < count; index += 1) {
            const siloS = s + (index - (count - 1) * 0.5) * 7.4;
            const siloLateral = lateral + side * (index % 2 === 0 ? 0 : 2.6);
            const diameter = 5.2 + random() * 1.6;
            const height = 12 + random() * 8;
            const siloBase = Math.max(base, this.kit.world.sampleAt(siloS, siloLateral).heightM);
            this.kit.addCylinder(
                "silo",
                this.kit.materials.tank,
                siloS,
                siloLateral,
                diameter,
                height,
                siloBase,
                14,
            );
            for (let ring = 2.2; ring < height - 1; ring += 3.2) {
                this.kit.addCylinder(
                    "silo-band",
                    this.kit.materials.fence,
                    siloS,
                    siloLateral,
                    diameter + 0.18,
                    0.18,
                    siloBase + ring,
                    14,
                );
            }
            this.kit.place(
                roofSource,
                siloS,
                siloLateral,
                siloBase + height + 1.15,
                diameter * 1.02,
                2.4,
                diameter * 1.02,
                0,
            );
            this.kit.addBox(
                "silo-ladder",
                this.kit.materials.fence,
                siloS,
                siloLateral - side * (diameter * 0.5 + 0.12),
                0.12,
                height,
                0.72,
                siloBase,
            );
        }
        const conveyorY = base + 15.5;
        this.kit.addBox(
            "silo-conveyor",
            this.kit.materials.fence,
            s,
            lateral,
            0.7,
            0.8,
            0.7,
            conveyorY,
        );
        this.kit.addBox(
            "silo-conveyor-leg",
            this.kit.materials.fence,
            s + 2.8,
            lateral,
            0.22,
            conveyorY - base,
            0.22,
            base,
        );
    }

    buildStorageTank(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const offset = road.halfWidthM + 64 + random() * 12;
        const diameter = 9 + random() * 4;
        const height = 9 + random() * 6;
        const lateral = side * offset;
        const { base } = this.kit.footprint(s, diameter, side, offset - diameter * 0.5, diameter);
        this.kit.addCylinder(
            "storage-tank",
            this.kit.materials.tank,
            s,
            lateral,
            diameter,
            height,
            base,
            16,
        );
        this.kit.place(
            this.kit.materials.coneSource("storage-tank-roof", this.kit.materials.tank, 16),
            s,
            lateral,
            base + height + 0.8,
            diameter * 1.03,
            1.6,
            diameter * 1.03,
            0,
        );
        for (let ring = 2.4; ring < height - 0.6; ring += 2.4) {
            this.kit.addCylinder(
                "storage-tank-ring",
                this.kit.materials.tank,
                s,
                lateral,
                diameter + 0.28,
                0.16,
                base + ring,
                16,
            );
        }
        const ladderLateral = lateral - side * (diameter * 0.5 + 0.12);
        this.kit.addBox(
            "tank-ladder",
            this.kit.materials.fence,
            s,
            ladderLateral,
            0.12,
            height + 0.4,
            0.9,
            base,
        );
        this.kit.addBox(
            "tank-platform",
            this.kit.materials.fence,
            s,
            lateral - side * (diameter * 0.5 - 0.4),
            1.4,
            0.14,
            2.2,
            base + height - 0.1,
        );
    }

    buildPipeRack(side: number): void {
        const step = 12;
        const first = Math.ceil((this.kit.startS + 2) / step) * step;
        for (let s = first; s < this.kit.startS + this.kit.lengthM; s += step) {
            if (!this.kit.isTheme(s, "industrial")) continue;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 5.1);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            this.kit.addBox(
                "rack-post",
                this.kit.materials.fence,
                s,
                lateral,
                0.18,
                3.4,
                0.18,
                base,
            );
            this.kit.addBox(
                "rack-beam",
                this.kit.materials.fence,
                s,
                lateral,
                1.7,
                0.16,
                0.3,
                base + 3.3,
            );
            for (const offset of [-0.5, 0.5]) {
                this.kit.place(
                    this.kit.materials.cylinderSource("rack-pipe", this.kit.materials.pipe, 8),
                    s + step * 0.5,
                    lateral + offset,
                    base + 3.65,
                    0.34,
                    step + 0.05,
                    0.34,
                    0,
                    Math.PI / 2,
                );
            }
        }
    }

    buildWarningPosts(side: number): void {
        const step = 24;
        const first = Math.ceil((this.kit.startS + 4) / step) * step;
        for (let s = first; s < this.kit.startS + this.kit.lengthM; s += step) {
            if (!this.kit.isTheme(s, "industrial")) continue;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 7);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            this.kit.addBox(
                "warning-post",
                this.kit.materials.hazard,
                s,
                lateral,
                0.2,
                1.2,
                0.2,
                base,
            );
            for (const height of [0.28, 0.68]) {
                this.kit.addBox(
                    "warning-band",
                    this.kit.materials.roof,
                    s,
                    lateral,
                    0.26,
                    0.16,
                    0.26,
                    base + height,
                );
            }
        }
    }

    buildFloodlight(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const lateral = side * (road.halfWidthM + 43 + random() * 1.5);
        const base = this.kit.world.sampleAt(s, lateral).heightM;
        const poleHeight = 18 + random() * 6;
        this.kit.addCylinder(
            "floodlight-pole",
            this.kit.materials.fence,
            s,
            lateral,
            0.35,
            poleHeight,
            base,
            8,
        );
        this.kit.addBox(
            "floodlight-head",
            this.kit.materials.fence,
            s,
            lateral,
            2.4,
            0.2,
            0.6,
            base + poleHeight,
        );
        for (const offset of [-0.7, 0.7]) {
            this.kit.addBox(
                "floodlight-lamp",
                this.kit.materials.tunnelLamp,
                s,
                lateral + offset,
                0.7,
                0.4,
                0.35,
                base + poleHeight + 0.2,
            );
        }
    }

    buildGantryCrane(s: number, side: number, random: () => number): void {
        const road = this.kit.world.sample(s);
        const near = side * (road.halfWidthM + 7.4);
        const far = side * (road.halfWidthM + 14.2);
        const nearBase = this.kit.world.sampleAt(s, near).heightM;
        const farBase = this.kit.world.sampleAt(s, far).heightM;
        const mid = side * (road.halfWidthM + 10.8);
        const top = Math.max(nearBase, farBase) + 11 + random() * 2;
        for (const along of [-2.5, 2.5]) {
            this.kit.addCylinder(
                "crane-leg",
                this.kit.materials.fence,
                s + along,
                near,
                0.45,
                top - nearBase,
                nearBase,
                8,
            );
            this.kit.addCylinder(
                "crane-leg",
                this.kit.materials.fence,
                s + along,
                far,
                0.45,
                top - farBase,
                farBase,
                8,
            );
            this.kit.addBox(
                "crane-crossbeam",
                this.kit.materials.fence,
                s + along,
                mid,
                Math.abs(far - near) + 0.9,
                0.6,
                0.7,
                top - 0.6,
            );
        }
        this.kit.addBox("crane-trolley", this.kit.materials.containerA, s, mid, 1.4, 0.7, 2.4, top);
        this.kit.addBox("crane-cable", this.kit.materials.fence, s, mid, 0.1, 4, 0.1, top - 4.7);
        this.kit.addBox(
            "crane-spreader",
            this.kit.materials.hazard,
            s,
            mid,
            2.2,
            0.25,
            1.2,
            top - 4.95,
        );
        for (const track of [near, far]) {
            const trackBase = this.kit.world.sampleAt(s, track).heightM;
            this.kit.addBox(
                "crane-rail",
                this.kit.materials.fence,
                s,
                track,
                0.2,
                0.14,
                26,
                trackBase,
            );
        }
    }

    buildFence(side: number): void {
        const step = 6;
        const first = Math.ceil((this.kit.startS + 2) / step) * step;
        for (let s = first; s < this.kit.startS + this.kit.lengthM; s += step) {
            if (!this.kit.isTheme(s, "industrial")) continue;
            const road = this.kit.world.sample(s);
            const lateral = side * (road.halfWidthM + 6.2);
            const base = this.kit.world.sampleAt(s, lateral).heightM;
            this.kit.addBox(
                "fence-post",
                this.kit.materials.fence,
                s,
                lateral,
                0.12,
                1.7,
                0.12,
                base,
            );
            this.kit.addBox(
                "fence-rail",
                this.kit.materials.fence,
                s + step * 0.5,
                lateral,
                0.06,
                0.09,
                step + 0.05,
                base + 1.45,
            );
            this.kit.addBox(
                "fence-rail",
                this.kit.materials.fence,
                s + step * 0.5,
                lateral,
                0.06,
                0.09,
                step + 0.05,
                base + 0.75,
            );
        }
    }
}
