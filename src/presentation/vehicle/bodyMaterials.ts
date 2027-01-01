import { Color3, PBRMaterial, Scene } from "../babylon";
import { createPbrMaterial } from "./meshHelpers";

export interface BodyMaterials {
    trim: PBRMaterial;
    rubber: PBRMaterial;
    chrome: PBRMaterial;
    interior: PBRMaterial;
    carpet: PBRMaterial;
    seatMaterial: PBRMaterial;
    rim: PBRMaterial;
    familyFace: PBRMaterial;
    headlamp: PBRMaterial;
    redLens: PBRMaterial;
    amberLens: PBRMaterial;
    highChrome: PBRMaterial;
    lowChrome: PBRMaterial;
}

export function createPaintMaterial(scene: Scene): PBRMaterial {
    const material = new PBRMaterial("paint", scene);
    material.albedoColor = Color3.FromHexString("#2e373e");
    material.metallic = 0.78;
    material.roughness = 0.2;
    material.clearCoat.isEnabled = true;
    material.clearCoat.intensity = 1;
    material.clearCoat.roughness = 0.035;
    material.clearCoat.indexOfRefraction = 1.52;
    material.environmentIntensity = 1.2;
    material.backFaceCulling = false;
    return material;
}

export function createGlassMaterial(scene: Scene): PBRMaterial {
    const material = new PBRMaterial("glass", scene);
    material.albedoColor = new Color3(0.009, 0.014, 0.018);
    material.metallic = 0.12;
    material.roughness = 0.03;
    material.alpha = 0.42;
    material.indexOfRefraction = 1.5;
    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    material.environmentIntensity = 1.55;
    material.backFaceCulling = false;
    return material;
}

export function createBodyMaterials(scene: Scene): BodyMaterials {
    const trim = createPbrMaterial(scene, "trim", "#202326", 0.18, 0.6);
    const rubber = createPbrMaterial(scene, "rubber", "#0b0c0d", 0.02, 0.92);
    const chrome = createPbrMaterial(scene, "chrome", "#c3c8cc", 1, 0.14);
    const interior = createPbrMaterial(scene, "interior", "#171a1c", 0.04, 0.72);
    const carpet = createPbrMaterial(scene, "carpet", "#0f1113", 0, 0.95);
    const seatMaterial = createPbrMaterial(scene, "seat", "#22262a", 0.02, 0.8);
    const rim = createPbrMaterial(scene, "rim", "#aab0b5", 0.92, 0.18);
    rim.clearCoat.isEnabled = true;
    rim.clearCoat.intensity = 0.6;
    rim.clearCoat.roughness = 0.06;
    // PBR albedo is linear: scale the authored sRGB hexes down to real interior values.
    trim.albedoColor.scaleInPlace(0.24);
    interior.albedoColor.scaleInPlace(0.4);
    carpet.albedoColor.scaleInPlace(0.4);
    seatMaterial.albedoColor.scaleInPlace(0.3);
    rubber.albedoColor.scaleInPlace(0.2);
    seatMaterial.emissiveColor = new Color3(0.01, 0.011, 0.012);
    trim.environmentIntensity = 0.55;
    interior.environmentIntensity = 0.35;
    carpet.environmentIntensity = 0.3;
    seatMaterial.environmentIntensity = 0.45;
    chrome.environmentIntensity = 1.25;
    rim.environmentIntensity = 1.25;
    rubber.environmentIntensity = 0.4;
    for (const material of [trim, chrome, interior, carpet, seatMaterial, rim, rubber]) {
        material.maxSimultaneousLights = 8;
    }

    const familyFace = createPbrMaterial(scene, "family-face", "#0d0f11", 0.15, 0.55);
    const headlamp = createPbrMaterial(scene, "headlamp-housing", "#11161b", 0.55, 0.2);
    headlamp.clearCoat.isEnabled = true;
    headlamp.clearCoat.intensity = 0.8;
    headlamp.clearCoat.roughness = 0.04;
    const redLens = createPbrMaterial(scene, "red-lens", "#5b0708", 0.2, 0.16);
    redLens.clearCoat.isEnabled = true;
    redLens.clearCoat.intensity = 0.9;
    redLens.clearCoat.roughness = 0.04;
    redLens.emissiveColor = new Color3(0.05, 0.004, 0.004);
    const amberLens = createPbrMaterial(scene, "amber-lens", "#8a3a05", 0.2, 0.22);
    amberLens.clearCoat.isEnabled = true;
    amberLens.clearCoat.intensity = 0.8;
    amberLens.clearCoat.roughness = 0.05;
    amberLens.emissiveColor = new Color3(0.03, 0.012, 0.002);
    const highChrome = createPbrMaterial(scene, "high-chrome", "#d6d9da", 1, 0.12);
    const lowChrome = createPbrMaterial(scene, "low-chrome", "#8d9397", 0.9, 0.28);

    return {
        trim,
        rubber,
        chrome,
        interior,
        carpet,
        seatMaterial,
        rim,
        familyFace,
        headlamp,
        redLens,
        amberLens,
        highChrome,
        lowChrome,
    };
}
