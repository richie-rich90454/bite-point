import { Color3, StandardMaterial } from "../babylon";
import type { Scene } from "../babylon";
import type { PedRig } from "./TrafficKit";

const PED_SHIRTS = [
    "#5b6470",
    "#7a4a3a",
    "#3f5a4c",
    "#8a8272",
    "#4a4f66",
    "#6b5a73",
    "#9a9184",
    "#3d4a52",
    "#7b6a4e",
    "#51606b",
    "#6e4b45",
    "#485a4a",
];
const PED_SKINS = ["#c79e82", "#ad8162", "#d9b598", "#8f684d"];
const PED_TROUSERS = ["#33363c", "#2c3440", "#4a463e", "#3a3f48", "#3f3a33"];
const PED_HAIR = ["#1c1712", "#3a2a1c", "#5a4a38", "#7d776d"];

function hexColor(hex: string): Color3 {
    return Color3.FromHexString(hex);
}

function hashId(id: number): number {
    let value = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b);
    value ^= value >>> 13;
    return value >>> 0;
}

export class TrafficMaterials {
    readonly glass: StandardMaterial;
    readonly rubber: StandardMaterial;
    readonly headlight: StandardMaterial;
    readonly brakeOn: StandardMaterial;
    readonly brakeOff: StandardMaterial;
    readonly rimMaterial: StandardMaterial;
    readonly trim: StandardMaterial;
    readonly taxiSign: StandardMaterial;
    private readonly materials = new Map<string, StandardMaterial>();

    constructor(private readonly scene: Scene) {
        this.glass = this.createMaterial(
            "traffic-glass",
            Color3.FromHexString("#10161c"),
            0.02,
            90,
        );
        this.glass.specularColor = new Color3(0.45, 0.5, 0.55);
        this.rubber = this.createMaterial(
            "traffic-rubber",
            Color3.FromHexString("#141517"),
            0.01,
            8,
        );
        this.headlight = this.emissiveMaterial("traffic-headlight", "#fff0cf", 1.6);
        this.brakeOn = this.emissiveMaterial("traffic-brake-on", "#ff2a1c", 2.2);
        this.brakeOff = this.emissiveMaterial("traffic-brake-off", "#4a0d0a", 0.25);
        this.rimMaterial = this.createMaterial(
            "traffic-rim",
            Color3.FromHexString("#b9bdc1"),
            0.55,
            48,
        );
        this.trim = this.createMaterial("traffic-trim", Color3.FromHexString("#1b1c1e"), 0.06, 12);
        this.taxiSign = this.emissiveMaterial("traffic-taxi-sign", "#ffcf62", 1.05);
    }

    dispose(): void {
        for (const material of this.materials.values()) material.dispose();
        this.materials.clear();
    }

    paint(hex: string): StandardMaterial {
        const key = `traffic-paint-${hex}`;
        let material = this.materials.get(key);
        if (!material) {
            material = this.createMaterial(key, hexColor(hex), 0.04, 56);
            material.specularColor = new Color3(0.22, 0.23, 0.26);
        }
        return material;
    }

    shirt(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-shirt", PED_SHIRTS, id);
    }

    skinTone(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-skin", PED_SKINS, id ^ 0x51ed27);
    }

    trouserTone(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-trousers", PED_TROUSERS, id ^ 0x2c1b3d);
    }

    hairTone(id: number): StandardMaterial {
        return this.paletteMaterial("traffic-hair", PED_HAIR, id ^ 0x7a33e1);
    }

    paletteMaterial(prefix: string, palette: readonly string[], id: number): StandardMaterial {
        const hex = palette[hashId(id) % palette.length]!;
        const key = `${prefix}-${hex}`;
        let material = this.materials.get(key);
        if (!material) material = this.createMaterial(key, hexColor(hex), 0.03, 12);
        return material;
    }

    applyPedLook(rig: PedRig, id: number): void {
        const shirt = this.shirt(id);
        const skin = this.skinTone(id);
        const trousers = this.trouserTone(id);
        const hair = this.hairTone(id);
        for (const mesh of rig.shirtMeshes) mesh.material = shirt;
        for (const mesh of rig.skinMeshes) mesh.material = skin;
        for (const mesh of rig.trouserMeshes) mesh.material = trousers;
        for (const mesh of rig.hairMeshes) mesh.material = hair;
    }

    createMaterial(
        name: string,
        color: Color3,
        specular: number,
        specularPower: number,
    ): StandardMaterial {
        const material = new StandardMaterial(name, this.scene);
        material.diffuseColor = color;
        material.specularColor = new Color3(specular, specular, specular);
        material.specularPower = specularPower;
        this.materials.set(name, material);
        return material;
    }

    emissiveMaterial(name: string, hex: string, intensity: number): StandardMaterial {
        const material = new StandardMaterial(name, this.scene);
        const color = Color3.FromHexString(hex);
        material.diffuseColor = new Color3(0.02, 0.02, 0.02);
        material.emissiveColor = color.scale(intensity);
        material.specularColor = new Color3(0, 0, 0);
        material.disableLighting = true;
        this.materials.set(name, material);
        return material;
    }
}
