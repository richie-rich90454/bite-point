import { Color3, DynamicTexture, PBRMaterial, Scene, StandardMaterial, Texture } from "../babylon";
import type { TelemetryScreen } from "./telemetryScreen";

export interface SharedInteriorMaterials {
    trim: PBRMaterial;
    interior: PBRMaterial;
    seatMaterial: PBRMaterial;
    carpet: PBRMaterial;
    chrome: PBRMaterial;
}

export interface CockpitMaterials extends SharedInteriorMaterials {
    leather: PBRMaterial;
    softTouch: PBRMaterial;
    headliner: PBRMaterial;
    satin: PBRMaterial;
    piano: PBRMaterial;
    rubber: PBRMaterial;
    wheelLeather: PBRMaterial;
    carbon: PBRMaterial;
    hoodPaint: PBRMaterial;
    plaidMaterial: PBRMaterial;
    stitchThread: StandardMaterial;
    stitchStripMaterial: StandardMaterial;
    ambientStripMaterial: StandardMaterial;
    hazardMaterial: StandardMaterial;
    screenMaterial: StandardMaterial;
    needleMaterial: StandardMaterial;
    speedNeedleMaterial: StandardMaterial;
    grilleMaterial: StandardMaterial;
    mirrorMaterial: StandardMaterial;
}

export function createCockpitMaterials(
    scene: Scene,
    shared: SharedInteriorMaterials,
    telemetry: TelemetryScreen,
): CockpitMaterials {
    const { trim, interior, seatMaterial, carpet, chrome } = shared;
    for (const material of [trim, interior, seatMaterial, carpet, chrome]) {
        material.maxSimultaneousLights = 8;
    }

    const pbr = (
        name: string,
        hex: string,
        metallic: number,
        roughness: number,
        albedoScale = 0.36,
    ): PBRMaterial => {
        const material = new PBRMaterial(name, scene);
        const color = Color3.FromHexString(hex);
        color.scaleInPlace(albedoScale);
        material.albedoColor = color;
        material.metallic = metallic;
        material.roughness = roughness;
        material.maxSimultaneousLights = 8;
        return material;
    };

    const leather = pbr("cockpit-leather", "#16181b", 0, 0.8, 0.42);
    leather.environmentIntensity = 0.5;
    leather.clearCoat.isEnabled = true;
    leather.clearCoat.intensity = 0.12;
    leather.clearCoat.roughness = 0.5;
    const softTouch = pbr("cockpit-soft-touch", "#1d1f22", 0, 0.86, 0.4);
    softTouch.environmentIntensity = 0.42;
    const headliner = pbr("cockpit-headliner", "#181a1d", 0, 0.95, 0.36);
    headliner.environmentIntensity = 0.3;
    const satin = pbr("cockpit-satin-aluminum", "#b9bec4", 1, 0.25, 0.74);
    satin.environmentIntensity = 1.15;
    const piano = pbr("cockpit-piano-black", "#0a0b0d", 0.2, 0.08, 1);
    piano.albedoColor = new Color3(0.013, 0.015, 0.018);
    piano.environmentIntensity = 1.5;
    piano.clearCoat.isEnabled = true;
    piano.clearCoat.intensity = 0.9;
    piano.clearCoat.roughness = 0.03;
    const rubber = pbr("cockpit-rubber", "#101113", 0, 0.9, 0.32);
    rubber.environmentIntensity = 0.25;
    const wheelLeather = pbr("cockpit-wheel-leather", "#17191c", 0, 0.68, 0.36);
    wheelLeather.environmentIntensity = 0.45;
    wheelLeather.clearCoat.isEnabled = true;
    wheelLeather.clearCoat.intensity = 0.08;
    wheelLeather.clearCoat.roughness = 0.4;

    // Fine-grain hide texture shared by leather, soft-touch and seats.
    const leatherGrain = new DynamicTexture(
        "cockpit-leather-grain",
        { width: 256, height: 256 },
        scene,
        true,
    );
    const grainContext = leatherGrain.getContext() as unknown as CanvasRenderingContext2D;
    grainContext.fillStyle = "#d4d4d4";
    grainContext.fillRect(0, 0, 256, 256);
    let grainSeed = 7331;
    for (let index = 0; index < 7200; index += 1) {
        grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
        const shade = 150 + Math.floor((grainSeed / 4294967296) * 105);
        grainContext.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
        grainContext.fillRect((grainSeed >>> 8) % 256, (grainSeed >>> 16) % 256, 2, 2);
    }
    grainContext.strokeStyle = "rgba(128,128,128,0.14)";
    grainContext.lineWidth = 1;
    for (let crease = 0; crease < 16; crease += 1) {
        grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
        const x = (grainSeed >>> 8) % 256;
        const y = (grainSeed >>> 16) % 256;
        grainContext.beginPath();
        grainContext.moveTo(x, y);
        grainContext.lineTo(x + 16, y + 5);
        grainContext.stroke();
    }
    leatherGrain.update(false);
    leatherGrain.uScale = 5;
    leatherGrain.vScale = 5;
    leatherGrain.wrapU = Texture.WRAP_ADDRESSMODE;
    leatherGrain.wrapV = Texture.WRAP_ADDRESSMODE;
    for (const material of [leather, softTouch, headliner, wheelLeather, seatMaterial]) {
        material.albedoTexture = leatherGrain;
    }
    seatMaterial.metallic = 0;
    seatMaterial.roughness = 0.84;
    seatMaterial.environmentIntensity = 0.45;
    seatMaterial.emissiveColor = Color3.Black();

    // Carbon weave trim.
    const carbonTexture = new DynamicTexture(
        "cockpit-carbon-weave",
        { width: 128, height: 128 },
        scene,
        true,
    );
    const carbonContext = carbonTexture.getContext() as unknown as CanvasRenderingContext2D;
    carbonContext.fillStyle = "#1a1d21";
    carbonContext.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 16; row += 1) {
        for (let column = 0; column < 16; column += 1) {
            const light = (row + column) % 4 < 2;
            carbonContext.fillStyle = light ? "rgba(152,160,170,0.35)" : "rgba(42,47,54,0.45)";
            carbonContext.fillRect(column * 8, row * 8, 8, 8);
            carbonContext.fillStyle = light ? "rgba(20,23,27,0.4)" : "rgba(198,205,214,0.16)";
            carbonContext.fillRect(column * 8, row * 8, 8, 3);
        }
    }
    carbonTexture.update(false);
    carbonTexture.wrapU = Texture.WRAP_ADDRESSMODE;
    carbonTexture.wrapV = Texture.WRAP_ADDRESSMODE;
    carbonTexture.uScale = 3;
    carbonTexture.vScale = 3;
    const carbon = pbr("cockpit-carbon", "#1b1e22", 0.05, 0.62, 1);
    carbon.albedoColor = new Color3(0.3, 0.32, 0.34);
    carbon.albedoTexture = carbonTexture;
    carbon.environmentIntensity = 0.25;
    carbon.clearCoat.isEnabled = false;

    // Contrast stitching (solid thread for torus rings, dashed texture for seams).
    const stitchThread = new StandardMaterial("cockpit-stitch-thread", scene);
    stitchThread.diffuseColor = Color3.Black();
    stitchThread.specularColor = Color3.Black();
    stitchThread.emissiveColor = new Color3(0.34, 0.3, 0.22);
    stitchThread.disableLighting = true;

    const stitchTexture = new DynamicTexture(
        "cockpit-stitch-texture",
        { width: 256, height: 32 },
        scene,
        true,
    );
    const stitchContext = stitchTexture.getContext() as unknown as CanvasRenderingContext2D;
    stitchContext.clearRect(0, 0, 256, 32);
    stitchContext.fillStyle = "#d2bf9a";
    for (let index = 0; index < 256; index += 16) {
        stitchContext.save();
        stitchContext.translate(index + 4, 16);
        stitchContext.rotate(-0.14);
        stitchContext.fillRect(-5, -2.5, 10, 5);
        stitchContext.restore();
    }
    stitchTexture.update(false);
    stitchTexture.hasAlpha = true;
    stitchTexture.wrapU = Texture.WRAP_ADDRESSMODE;
    stitchTexture.wrapV = Texture.WRAP_ADDRESSMODE;
    const stitchStripMaterial = new StandardMaterial("cockpit-stitch-strip", scene);
    stitchStripMaterial.diffuseTexture = stitchTexture;
    stitchStripMaterial.emissiveTexture = stitchTexture;
    stitchStripMaterial.diffuseColor = Color3.White();
    stitchStripMaterial.emissiveColor = new Color3(0.42, 0.38, 0.3);
    stitchStripMaterial.specularColor = Color3.Black();
    stitchStripMaterial.useAlphaFromDiffuseTexture = true;
    stitchStripMaterial.backFaceCulling = false;

    const ambientStripMaterial = new StandardMaterial("cockpit-ambient-strip", scene);
    ambientStripMaterial.diffuseColor = Color3.Black();
    ambientStripMaterial.specularColor = Color3.Black();
    ambientStripMaterial.emissiveColor = new Color3(0.48, 0.22, 0.08);
    ambientStripMaterial.disableLighting = true;

    const hazardMaterial = new StandardMaterial("cockpit-hazard-button", scene);
    hazardMaterial.diffuseColor = Color3.Black();
    hazardMaterial.specularColor = Color3.Black();
    hazardMaterial.emissiveColor = new Color3(0.55, 0.035, 0.02);
    hazardMaterial.disableLighting = true;

    // Infotainment display.
    const screenMaterial = new StandardMaterial("cockpit-display", scene);
    const screenTexture = telemetry.texture;
    screenTexture.hasAlpha = false;
    screenMaterial.diffuseTexture = screenTexture;
    screenMaterial.emissiveTexture = screenTexture;
    screenMaterial.emissiveColor = new Color3(0.9, 0.94, 0.98);
    screenMaterial.diffuseColor = Color3.White();
    screenMaterial.specularColor = new Color3(0.05, 0.06, 0.07);
    screenMaterial.maxSimultaneousLights = 8;
    screenMaterial.backFaceCulling = false;

    const needleMaterial = new StandardMaterial("cockpit-needle", scene);
    needleMaterial.diffuseColor = Color3.Black();
    needleMaterial.specularColor = Color3.Black();
    needleMaterial.emissiveColor = new Color3(1, 0.32, 0.14);
    needleMaterial.disableLighting = true;
    const speedNeedleMaterial = new StandardMaterial("cockpit-speed-needle", scene);
    speedNeedleMaterial.diffuseColor = Color3.Black();
    speedNeedleMaterial.specularColor = Color3.Black();
    speedNeedleMaterial.emissiveColor = new Color3(1, 0.62, 0.22);
    speedNeedleMaterial.disableLighting = true;

    // Speaker grille pattern.
    const grilleTexture = new DynamicTexture(
        "cockpit-speaker-grille",
        { width: 128, height: 128 },
        scene,
        true,
    );
    const grilleContext = grilleTexture.getContext() as unknown as CanvasRenderingContext2D;
    grilleContext.fillStyle = "#0c0e10";
    grilleContext.fillRect(0, 0, 128, 128);
    grilleContext.fillStyle = "#262a2e";
    for (let row = 0; row < 16; row += 1) {
        for (let column = 0; column < 16; column += 1) {
            const offset = row % 2 === 0 ? 0 : 4;
            grilleContext.beginPath();
            grilleContext.arc(4 + column * 8 + offset, 4 + row * 8, 2.2, 0, Math.PI * 2);
            grilleContext.fill();
        }
    }
    grilleTexture.update(false);
    grilleTexture.wrapU = Texture.WRAP_ADDRESSMODE;
    grilleTexture.wrapV = Texture.WRAP_ADDRESSMODE;
    const grilleMaterial = new StandardMaterial("cockpit-speaker-material", scene);
    grilleMaterial.diffuseTexture = grilleTexture;
    grilleMaterial.emissiveTexture = grilleTexture;
    grilleMaterial.diffuseColor = Color3.White();
    grilleMaterial.emissiveColor = new Color3(0.32, 0.34, 0.36);
    grilleMaterial.specularColor = Color3.Black();
    grilleMaterial.maxSimultaneousLights = 8;

    const mirrorTexture = new DynamicTexture(
        "cockpit-mirror-texture",
        { width: 128, height: 32 },
        scene,
        true,
    );
    const mirrorContext = mirrorTexture.getContext() as unknown as CanvasRenderingContext2D;
    mirrorContext.fillStyle = "#263441";
    mirrorContext.fillRect(0, 0, 128, 32);
    mirrorTexture.update(false);
    const mirrorMaterial = new StandardMaterial("cockpit-mirror-glass", scene);
    mirrorMaterial.diffuseTexture = mirrorTexture;
    mirrorMaterial.emissiveTexture = mirrorTexture;
    mirrorMaterial.diffuseColor = Color3.White();
    mirrorMaterial.specularColor = new Color3(0.55, 0.6, 0.65);
    mirrorMaterial.emissiveColor = new Color3(0.38, 0.42, 0.46);
    mirrorMaterial.backFaceCulling = false;
    const hoodPaint = pbr("cockpit-hood-paint", "#232b32", 0.7, 0.3, 1);
    hoodPaint.albedoColor = Color3.FromHexString("#232b32");
    hoodPaint.environmentIntensity = 0.45;
    hoodPaint.clearCoat.isEnabled = true;
    hoodPaint.clearCoat.intensity = 0.22;
    hoodPaint.clearCoat.roughness = 0.28;

    const plaidTexture = new DynamicTexture("golf-plaid", { width: 256, height: 256 }, scene, true);
    const plaidContext = plaidTexture.getContext();
    plaidContext.fillStyle = "#101113";
    plaidContext.fillRect(0, 0, 256, 256);
    for (let index = 0; index < 8; index += 1) {
        plaidContext.fillStyle =
            index % 2 === 0 ? "rgba(125, 22, 28, 0.55)" : "rgba(196, 190, 175, 0.18)";
        plaidContext.fillRect(index * 32, 0, 8, 256);
        plaidContext.fillRect(0, index * 32, 256, 6);
    }
    plaidTexture.update(false);
    plaidTexture.wrapU = Texture.WRAP_ADDRESSMODE;
    plaidTexture.wrapV = Texture.WRAP_ADDRESSMODE;
    plaidTexture.uScale = 2.2;
    plaidTexture.vScale = 2.2;
    const plaidMaterial = new PBRMaterial("golf-plaid-material", scene);
    plaidMaterial.albedoTexture = plaidTexture;
    plaidMaterial.metallic = 0;
    plaidMaterial.roughness = 0.92;
    plaidMaterial.environmentIntensity = 0.9;
    plaidMaterial.maxSimultaneousLights = 8;
    return {
        trim,
        interior,
        seatMaterial,
        carpet,
        chrome,
        leather,
        softTouch,
        headliner,
        satin,
        piano,
        rubber,
        wheelLeather,
        carbon,
        hoodPaint,
        plaidMaterial,
        stitchThread,
        stitchStripMaterial,
        ambientStripMaterial,
        hazardMaterial,
        screenMaterial,
        needleMaterial,
        speedNeedleMaterial,
        grilleMaterial,
        mirrorMaterial,
    };
}
