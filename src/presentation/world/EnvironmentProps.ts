import {
    Color3,
    CreateBox,
    CreateCylinder,
    DynamicTexture,
    StandardMaterial,
    Texture,
} from "../babylon";
import type { Scene, ShadowGenerator } from "../babylon";
import type { RoadContactProvider } from "../../simulation/road/RoadContactProvider";
import { simToBabylon } from "./EnvironmentUtil";

export function buildEnvironmentProps(
    scene: Scene,
    road: RoadContactProvider,
    shadows: ShadowGenerator,
): void {
    const orange = new StandardMaterial("cone-orange", scene);
    orange.diffuseColor = new Color3(0.92, 0.36, 0.06);
    orange.specularColor = new Color3(0.15, 0.1, 0.05);
    const white = new StandardMaterial("cone-white", scene);
    white.diffuseColor = new Color3(0.92, 0.9, 0.84);

    const conePositions: Array<[number, number]> = [
        [-26, -14],
        [-26, -2],
        [18, -14],
        [18, 14],
        [-18, 18],
        [24, 20],
        [57, -18],
        [57, 18],
        [80, -18],
        [80, 18],
        [-24, 16],
        [-19, 16],
        [-14, 16],
        [-9, 16],
        [-4, 16],
        [1, 16],
        [6, 16],
    ];
    for (const [x, y] of conePositions) {
        const height = road.heightAt(x, y);
        const cone = CreateCylinder(
            "cone",
            { diameterTop: 0.05, diameterBottom: 0.42, height: 0.62, tessellation: 14 },
            scene,
        );
        cone.position = simToBabylon(x, y, height + 0.31);
        cone.material = orange;
        cone.isPickable = false;
        shadows.addShadowCaster(cone, true);
        const stripe = CreateCylinder(
            "cone-stripe",
            { diameterTop: 0.18, diameterBottom: 0.28, height: 0.12, tessellation: 14 },
            scene,
        );
        stripe.position = simToBabylon(x, y, height + 0.36);
        stripe.material = white;
        const base = CreateBox("cone-base", { width: 0.46, height: 0.035, depth: 0.46 }, scene);
        base.position = simToBabylon(x, y, height + 0.02);
        base.material = orange;
    }

    const barrierMaterial = new StandardMaterial("barrier", scene);
    barrierMaterial.diffuseColor = new Color3(0.72, 0.17, 0.14);
    const barrierPostMaterial = new StandardMaterial("barrier-post-material", scene);
    barrierPostMaterial.diffuseColor = new Color3(0.25, 0.27, 0.28);
    for (let x = 26; x <= 94; x += 5.5) {
        for (const y of [-16.4, 16.4]) {
            const height = road.heightAt(x, y);
            const post = CreateBox(
                "barrier-post",
                { width: 0.12, height: 0.8, depth: 0.12 },
                scene,
            );
            post.position = simToBabylon(x, y, height + 0.4);
            post.material = barrierPostMaterial;
            const rail = CreateBox(
                "barrier-rail",
                { width: 0.08, height: 0.16, depth: 5.2 },
                scene,
            );
            rail.position = simToBabylon(x + 2.5, y, height + 0.66);
            rail.material = barrierMaterial;
        }
    }

    const buildingMaterial = new StandardMaterial("building", scene);
    buildingMaterial.diffuseColor = new Color3(0.8, 0.8, 0.8);
    buildingMaterial.diffuseTexture = createBuildingTexture(scene);
    buildingMaterial.specularColor = new Color3(0.08, 0.08, 0.08);
    const roofMaterial = new StandardMaterial("roof", scene);
    roofMaterial.diffuseColor = new Color3(0.2, 0.22, 0.24);
    const buildingPositions: Array<[number, number, number, number, number]> = [
        [-60, 70, 16, 9, 12],
        [-30, 78, 22, 12, 10],
        [10, 78, 18, 7, 16],
        [60, 60, 24, 14, 14],
        [-80, 20, 14, 22, 12],
    ];
    for (const [x, y, width, height, depth] of buildingPositions) {
        const building = CreateBox("building", { width, height, depth }, scene);
        building.position = simToBabylon(x, y, height / 2);
        building.material = buildingMaterial;
        const roof = CreateBox(
            "building-roof",
            { width: width + 0.6, height: 0.4, depth: depth + 0.6 },
            scene,
        );
        roof.position = simToBabylon(x, y, height + 0.2);
        roof.material = roofMaterial;
        const roofUnit = CreateBox(
            "roof-unit",
            { width: width * 0.3, height: 1.2, depth: depth * 0.25 },
            scene,
        );
        roofUnit.position = simToBabylon(x + width * 0.15, y - depth * 0.1, height + 1);
        roofUnit.material = roofMaterial;
        const entrance = CreateBox(
            "building-entrance",
            { width: width * 0.32, height: 2.2, depth: 0.08 },
            scene,
        );
        entrance.position = simToBabylon(x, y - depth / 2 - 0.04, 1.1);
        const entranceMaterial = new StandardMaterial("entrance-glass", scene);
        entranceMaterial.diffuseColor = new Color3(0.08, 0.12, 0.15);
        entranceMaterial.specularColor = new Color3(0.5, 0.55, 0.6);
        entrance.material = entranceMaterial;
    }

    const lampMaterial = new StandardMaterial("lamp", scene);
    lampMaterial.diffuseColor = new Color3(0.2, 0.2, 0.2);
    const lampGlow = new StandardMaterial("lamp-glow", scene);
    lampGlow.emissiveColor = new Color3(1, 0.86, 0.62);
    for (const [x, y] of [
        [-20, 20],
        [20, 20],
        [-20, -20],
        [20, -20],
        [50, 0],
    ] as Array<[number, number]>) {
        const pole = CreateCylinder(
            "lamp-pole",
            { diameter: 0.12, height: 5, tessellation: 8 },
            scene,
        );
        pole.position = simToBabylon(x, y, 2.5);
        pole.material = lampMaterial;
        const head = CreateBox("lamp-head", { width: 0.5, height: 0.16, depth: 0.24 }, scene);
        head.position = simToBabylon(x, y, 5);
        head.material = lampGlow;
    }
}

function createBuildingTexture(scene: Scene): DynamicTexture {
    const size = 512;
    const texture = new DynamicTexture(
        "building-facade",
        { width: size, height: size },
        scene,
        true,
    );
    const context = texture.getContext();
    context.fillStyle = "#a7a397";
    context.fillRect(0, 0, size, size);
    context.fillStyle = "rgba(255,255,255,0.08)";
    for (let row = 0; row < 8; row += 1) {
        context.fillRect(0, row * 64 + 56, size, 3);
    }
    for (let row = 0; row < 7; row += 1) {
        for (let col = 0; col < 8; col += 1) {
            const x = 20 + col * 62;
            const y = 22 + row * 64;
            context.fillStyle = "rgba(30,42,50,0.92)";
            context.fillRect(x, y, 38, 28);
            context.fillStyle = "rgba(150,185,205,0.16)";
            context.fillRect(x + 3, y + 3, 13, 22);
            if ((row + col) % 3 === 0) {
                context.fillStyle = "rgba(255,224,165,0.35)";
                context.fillRect(x + 5, y + 5, 28, 18);
            }
        }
    }
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.uScale = 2;
    texture.vScale = 1.6;
    texture.update(false);
    return texture;
}
