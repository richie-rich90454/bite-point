import { Color3, CreateBox, CreateCylinder, PBRMaterial } from "../babylon";
import type { Mesh, Scene, ShadowGenerator, TransformNode } from "../babylon";

export interface AppearanceBounds {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
}

export interface AppearanceWheel {
    x: number;
    y: number;
    z: number;
    radius: number;
}

export interface KitContext {
    root: TransformNode;
    scene: Scene;
    shadows: ShadowGenerator;
    bounds: AppearanceBounds;
    wheels: AppearanceWheel[];
    materials: Map<string, PBRMaterial>;
    parent: TransformNode;
}

export function material(
    ctx: KitContext,
    key: string,
    color: string,
    metal = 0.35,
    rough = 0.4,
): PBRMaterial {
    const cacheKey = `${key}:${color}`;
    const cached = ctx.materials.get(cacheKey);
    if (cached) return cached;
    const mat = new PBRMaterial("kit-" + key, ctx.scene);
    mat.albedoColor = Color3.FromHexString(color);
    mat.metallic = metal;
    mat.roughness = rough;
    mat.backFaceCulling = true;
    ctx.materials.set(cacheKey, mat);
    return mat;
}

export function emissive(ctx: KitContext, key: string, color: string): PBRMaterial {
    const cacheKey = "emit:" + key + color;
    const cached = ctx.materials.get(cacheKey);
    if (cached) return cached;
    const mat = material(ctx, "emit-" + key, color, 0.1, 0.18);
    mat.emissiveColor = Color3.FromHexString(color);
    mat.emissiveIntensity = 1.4;
    ctx.materials.set(cacheKey, mat);
    return mat;
}

export function box(
    ctx: KitContext,
    name: string,
    mat: PBRMaterial,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    rx = 0,
    ry = 0,
    rz = 0,
): Mesh {
    const mesh = CreateBox("kit-" + name, { width, height, depth }, ctx.scene);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    finish(ctx, mesh, mat);
    return mesh;
}

export function cylinder(
    ctx: KitContext,
    name: string,
    mat: PBRMaterial,
    x: number,
    y: number,
    z: number,
    diameter: number,
    height: number,
    rx = 0,
    ry = 0,
    rz = 0,
): Mesh {
    const mesh = CreateCylinder("kit-" + name, { diameter, height, tessellation: 16 }, ctx.scene);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    finish(ctx, mesh, mat);
    return mesh;
}

export function finish(ctx: KitContext, mesh: Mesh, mat: PBRMaterial): void {
    mesh.material = mat;
    mesh.parent = ctx.parent;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    ctx.shadows.addShadowCaster(mesh, true);
}

export function geometry(bounds: AppearanceBounds) {
    const width = Math.max(0.8, bounds.maxX - bounds.minX);
    const length = Math.max(1.2, bounds.maxZ - bounds.minZ);
    const height = Math.max(0.5, bounds.maxY - bounds.minY);
    return {
        cx: (bounds.minX + bounds.maxX) * 0.5,
        cz: (bounds.minZ + bounds.maxZ) * 0.5,
        width,
        length,
        height,
        ground: bounds.minY,
        front: bounds.maxZ,
        rear: bounds.minZ,
        hoodY: bounds.minY + height * 0.58,
        deckY: bounds.minY + height * 0.72,
        topY: bounds.maxY,
    };
}
