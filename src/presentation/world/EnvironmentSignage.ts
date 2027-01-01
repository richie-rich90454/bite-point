import { Color3, CreateCylinder, CreatePlane, DynamicTexture, StandardMaterial } from "../babylon";
import type { Scene } from "../babylon";
import { simToBabylon } from "./EnvironmentUtil";

export function buildEnvironmentSignage(scene: Scene): void {
    const board = (
        name: string,
        title: string,
        subtitle: string,
        x: number,
        y: number,
        z: number,
        width: number,
        height: number,
    ): void => {
        const texture = new DynamicTexture(
            `${name}-texture`,
            { width: 1024, height: 320 },
            scene,
            true,
        );
        const context = texture.getContext();
        context.fillStyle = "#10161b";
        context.fillRect(0, 0, 1024, 320);
        context.fillStyle = "#e8b04b";
        context.fillRect(0, 0, 18, 320);
        context.fillStyle = "#ede8dc";
        context.font = '700 96px "Noto Sans"';
        context.fillText(title, 52, 152);
        context.fillStyle = "rgba(232,176,75,0.85)";
        context.font = '600 42px "Noto Sans"';
        context.fillText(subtitle, 54, 236);
        texture.update();
        const material = new StandardMaterial(`${name}-material`, scene);
        material.emissiveTexture = texture;
        material.diffuseTexture = texture;
        material.emissiveColor = new Color3(0.22, 0.22, 0.22);
        material.specularColor = Color3.Black();
        material.backFaceCulling = true;
        for (const facing of [0, Math.PI]) {
            const plane = CreatePlane(`${name}-${facing}`, { width, height }, scene);
            plane.position = simToBabylon(x, y, z);
            plane.rotation.y = facing;
            plane.material = material;
        }
        const postMaterial = new StandardMaterial(`${name}-post`, scene);
        postMaterial.diffuseColor = new Color3(0.25, 0.27, 0.28);
        const postHeight = z;
        for (const offset of [-width / 2 + 0.2, width / 2 - 0.2]) {
            const post = CreateCylinder(
                `${name}-post-mesh`,
                { diameter: 0.12, height: postHeight, tessellation: 8 },
                scene,
            );
            post.position = simToBabylon(x, y + offset, postHeight / 2);
            post.material = postMaterial;
        }
    };

    board("main-sign", "Bite point", "Manual driving pad", 2, -20, 3.4, 5.2, 1.55);
    board("hill-sign-gentle", "9% grade", "Hill start", 22, -16.5, 2.4, 3.2, 1);
    board("hill-sign-steep", "16% grade", "Clutch control", 22, 16.5, 2.4, 3.2, 1);
    board("park-sign", "Parking", "Reverse bay", -14, 23.4, 2.2, 3.2, 1);
}
