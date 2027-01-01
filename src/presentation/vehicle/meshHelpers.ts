import {
    Color3,
    CreateRibbon,
    DynamicTexture,
    Mesh,
    PBRMaterial,
    Scene,
    StandardMaterial,
    TransformNode,
    Vector3,
    VertexData,
} from "../babylon";
import type { ShadowGenerator } from "../babylon";

export function createPbrMaterial(
    scene: Scene,
    name: string,
    color: string,
    metallic = 0.1,
    roughness = 0.7,
): PBRMaterial {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color);
    material.metallic = metallic;
    material.roughness = roughness;
    return material;
}

export interface LoftSection {
    z: number;
    w: number;
    bottom: number;
    shoulder: number;
    top: number;
    topWidth: number;
}

export interface CabinLoftSection {
    z: number;
    w: number;
    base: number;
    roof: number;
    roofWidth: number;
}

export function createLoft(
    scene: Scene,
    shadows: ShadowGenerator,
    name: string,
    sections: LoftSection[],
    material: PBRMaterial,
    parent: TransformNode,
): Mesh {
    const paths = sections.map((section) => {
        const { z, w, bottom, shoulder, top, topWidth } = section;
        return [
            new Vector3(-w * 0.94, bottom, z),
            new Vector3(-w, bottom + 0.07, z),
            new Vector3(-w, shoulder, z),
            new Vector3(-topWidth * 1.03, top - 0.02, z),
            new Vector3(-topWidth * 0.55, top, z),
            new Vector3(topWidth * 0.55, top, z),
            new Vector3(topWidth * 1.03, top - 0.02, z),
            new Vector3(w, shoulder, z),
            new Vector3(w, bottom + 0.07, z),
            new Vector3(w * 0.94, bottom, z),
        ];
    });
    const mesh = CreateRibbon(
        name,
        { pathArray: paths, closePath: true, sideOrientation: Mesh.DOUBLESIDE },
        scene,
    );
    mesh.material = material;
    mesh.parent = parent;
    mesh.isPickable = false;
    shadows.addShadowCaster(mesh, true);
    return mesh;
}

export function createCabinLoft(
    scene: Scene,
    shadows: ShadowGenerator,
    name: string,
    sections: CabinLoftSection[],
    material: PBRMaterial,
    parent: TransformNode,
): Mesh {
    const paths = sections.map((section) => {
        const { z, w, base, roof, roofWidth } = section;
        return [
            new Vector3(-w, base, z),
            new Vector3(-w, roof - 0.12, z),
            new Vector3(-roofWidth, roof, z),
            new Vector3(roofWidth, roof, z),
            new Vector3(w, roof - 0.12, z),
            new Vector3(w, base, z),
        ];
    });
    const mesh = CreateRibbon(
        name,
        { pathArray: paths, closePath: true, sideOrientation: Mesh.DOUBLESIDE },
        scene,
    );
    mesh.material = material;
    mesh.parent = parent;
    mesh.isPickable = false;
    shadows.addShadowCaster(mesh, true);
    return mesh;
}

export function createQuad(
    scene: Scene,
    shadows: ShadowGenerator,
    name: string,
    points: Array<[number, number, number]>,
    material: PBRMaterial,
    parent: TransformNode,
    castShadows = false,
): Mesh {
    const mesh = new Mesh(name, scene);
    const positions = points.flatMap((point) => point);
    const indices = [0, 1, 2, 0, 2, 3];
    const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.indices = indices;
    vertexData.normals = normals;
    vertexData.uvs = uvs;
    vertexData.applyToMesh(mesh);
    mesh.material = material;
    mesh.parent = parent;
    mesh.isPickable = false;
    if (castShadows) shadows.addShadowCaster(mesh, true);
    return mesh;
}

export function createPanel(
    scene: Scene,
    name: string,
    width: number,
    height: number,
    material: StandardMaterial,
    parent: TransformNode,
): Mesh {
    const mesh = new Mesh(name, scene);
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const positions = [
        -halfWidth,
        halfHeight,
        0,
        halfWidth,
        halfHeight,
        0,
        halfWidth,
        -halfHeight,
        0,
        -halfWidth,
        -halfHeight,
        0,
    ];
    const indices = [0, 1, 2, 0, 2, 3];
    const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.indices = indices;
    vertexData.normals = normals;
    vertexData.uvs = uvs;
    vertexData.applyToMesh(mesh);
    mesh.material = material;
    mesh.parent = parent;
    mesh.isPickable = false;
    return mesh;
}

export function createDialMaterial(
    scene: Scene,
    name: string,
    texture: DynamicTexture,
): StandardMaterial {
    const material = new StandardMaterial(name, scene);
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.diffuseColor = Color3.White();
    material.emissiveColor = new Color3(0.85, 0.88, 0.9);
    material.specularColor = Color3.Black();
    material.useAlphaFromDiffuseTexture = true;
    material.backFaceCulling = false;
    return material;
}

export function createDialTexture(
    scene: Scene,
    name: string,
    maxValue: number,
    label: string,
    redlineFraction: number,
): DynamicTexture {
    const size = 256;
    const texture = new DynamicTexture(name, { width: size, height: size }, scene, true);
    const context = texture.getContext();
    const textContext = context as unknown as CanvasRenderingContext2D;
    textContext.textAlign = "center";
    textContext.textBaseline = "middle";
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 5;
    context.clearRect(0, 0, size, size);
    const face = context.createRadialGradient(cx, cy - 34, 10, cx, cy, radius);
    face.addColorStop(0, "#3a4147");
    face.addColorStop(0.68, "#1b1f23");
    face.addColorStop(1, "#080a0c");
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.fillStyle = face;
    context.fill();
    context.lineWidth = 5;
    context.strokeStyle = "#8f969d";
    context.beginPath();
    context.arc(cx, cy, radius - 2, 0, Math.PI * 2);
    context.stroke();

    const pointAt = (fraction: number, r: number): [number, number] => {
        const angle = Math.PI / 2 + 2.4 - 4.8 * fraction;
        return [cx + Math.cos(angle) * r, cy - Math.sin(angle) * r];
    };
    const majorCount = 6;
    const minorPerMajor = 5;
    const tickCount = majorCount * minorPerMajor;
    for (let index = 0; index <= tickCount; index += 1) {
        const fraction = index / tickCount;
        const major = index % minorPerMajor === 0;
        const inner = pointAt(fraction, radius - (major ? 28 : 20));
        const outer = pointAt(fraction, radius - 9);
        context.beginPath();
        context.moveTo(inner[0], inner[1]);
        context.lineTo(outer[0], outer[1]);
        context.lineWidth = major ? 4 : 2;
        context.strokeStyle = major ? "#e2e5e7" : "#889097";
        context.stroke();
    }
    for (let major = 0; major <= majorCount; major += 1) {
        const fraction = major / majorCount;
        const [x, y] = pointAt(fraction, radius - 48);
        context.fillStyle = "#e8ebed";
        context.font = '600 25px "Noto Sans"';
        context.fillText(String(Math.round(maxValue * fraction)), x, y);
    }
    context.beginPath();
    for (let step = 0; step <= 20; step += 1) {
        const fraction = redlineFraction + (1 - redlineFraction) * (step / 20);
        const [x, y] = pointAt(fraction, radius - 12);
        if (step === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
    }
    context.lineWidth = 7;
    context.strokeStyle = "#c8331d";
    context.stroke();
    context.fillStyle = "#8d959c";
    context.font = '500 16px "Noto Sans"';
    context.fillText(label, cx, cy + 54);
    context.fillStyle = "#0b0d0f";
    context.beginPath();
    context.arc(cx, cy, 12, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#9aa1a8";
    context.lineWidth = 3;
    context.stroke();
    texture.update(false);
    texture.hasAlpha = true;
    return texture;
}
