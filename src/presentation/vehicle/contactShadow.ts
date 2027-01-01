import {
    Color3,
    CreateGround,
    DynamicTexture,
    Scene,
    StandardMaterial,
    TransformNode,
} from "../babylon";

export function createContactShadow(scene: Scene, carRoot: TransformNode): void {
    const texture = new DynamicTexture(
        "car-contact-shadow-tex",
        { width: 128, height: 128 },
        scene,
        false,
    );
    const context = texture.getContext() as CanvasRenderingContext2D;
    context.fillStyle = "black";
    context.fillRect(0, 0, 128, 128);
    const gradient = context.createRadialGradient(64, 64, 10, 64, 64, 62);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.62, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    texture.hasAlpha = false;
    texture.getAlphaFromRGB = true;
    texture.update();
    const material = new StandardMaterial("car-contact-shadow-material", scene);
    material.diffuseColor = new Color3(0, 0, 0);
    material.specularColor = new Color3(0, 0, 0);
    material.disableLighting = true;
    material.opacityTexture = texture;
    material.opacityTexture.level = 0.85;
    const shadow = CreateGround(
        "car-contact-shadow",
        { width: 2.9, height: 5.8, subdivisions: 1 },
        scene,
    );
    shadow.parent = carRoot;
    shadow.position.y = 0.035;
    shadow.material = material;
    shadow.isPickable = false;
}
