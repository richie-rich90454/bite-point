import { CreateGround, Mesh, PBRMaterial, Scene, TransformNode } from "../babylon";
import {
    CITY_BLOCK_M,
    CITY_ROAD_HALF_M,
    CITY_SIDEWALK_M,
    type CityBuilding,
} from "../../simulation/world/CityLayout";
import type { WorldMaterials } from "./WorldMaterials";
import { facadeMaterial } from "./CityFacades";

export interface FacadeFrame {
    axis: "x" | "y";
    out: number;
    faceX: number;
    faceY: number;
}

export class CityKit {
    serial = 0;
    readonly facades: PBRMaterial[][] = [];
    readonly facadesUpper: PBRMaterial[][] = [];

    constructor(
        readonly scene: Scene,
        readonly materials: WorldMaterials,
        readonly roadAligned: PBRMaterial,
        readonly roadCross: PBRMaterial,
        public seed: number,
        public detail: number,
    ) {}

    buildFacades(): void {
        for (let style = 0; style < 4; style += 1) {
            const row: PBRMaterial[] = [];
            const upperRow: PBRMaterial[] = [];
            for (const tall of [false, true]) {
                row.push(facadeMaterial(this.scene, style, tall, true));
                upperRow.push(facadeMaterial(this.scene, style, tall, false));
            }
            this.facades.push(row);
            this.facadesUpper.push(upperRow);
        }
    }

    facadeSource(style: number, tall: boolean): Mesh {
        return this.materials.boxSource(
            `city-facade-${style}-${tall ? "tall" : "low"}`,
            this.facades[style]![tall ? 1 : 0]!,
        );
    }

    facadeUpperSource(style: number, tall: boolean): Mesh {
        return this.materials.boxSource(
            `city-facade-upper-${style}-${tall ? "tall" : "low"}`,
            this.facadesUpper[style]![tall ? 1 : 0]!,
        );
    }

    disposeFacades(): void {
        for (const row of this.facades) for (const material of row) material.dispose();
        for (const row of this.facadesUpper) for (const material of row) material.dispose();
    }

    plane(
        root: TransformNode,
        name: string,
        width: number,
        depth: number,
        cityX: number,
        cityY: number,
        height: number,
        material: PBRMaterial,
    ): Mesh {
        const mesh = CreateGround(name, { width, height: depth }, this.scene);
        mesh.position.set(cityY, height, cityX);
        mesh.material = material;
        mesh.parent = root;
        mesh.receiveShadows = true;
        mesh.isPickable = false;
        return mesh;
    }

    box(
        root: TransformNode,
        key: string,
        material: PBRMaterial,
        cityX: number,
        cityY: number,
        height: number,
        widthX: number,
        heightY: number,
        widthY: number,
        rotation = 0,
        override?: PBRMaterial,
    ): void {
        const mesh = this.materials
            .boxSource(key, override ?? material)
            .createInstance(`${key}-${this.serial++}`);
        mesh.position.set(cityY, height, cityX);
        mesh.scaling.set(widthY, heightY, widthX);
        mesh.rotation.y = rotation;
        mesh.parent = root;
        mesh.isPickable = false;
    }

    place(
        root: TransformNode,
        source: Mesh,
        x: number,
        y: number,
        height: number,
        scaleX: number,
        scaleY: number,
        scaleZ: number,
        rotationY = 0,
        rotationX = 0,
        rotationZ = 0,
    ): void {
        const mesh = source.createInstance(`${source.name}-${this.serial++}`);
        mesh.position.set(y, height, x);
        mesh.scaling.set(scaleX, scaleY, scaleZ);
        mesh.rotation.set(rotationX, rotationY, rotationZ);
        mesh.parent = root;
        mesh.isPickable = false;
    }

    facadeFrame(building: CityBuilding): FacadeFrame {
        const toWest = building.x - CITY_ROAD_HALF_M - CITY_SIDEWALK_M;
        const toEast = CITY_BLOCK_M - CITY_ROAD_HALF_M - CITY_SIDEWALK_M - building.x;
        const toSouth = building.y - CITY_ROAD_HALF_M - CITY_SIDEWALK_M;
        const toNorth = CITY_BLOCK_M - CITY_ROAD_HALF_M - CITY_SIDEWALK_M - building.y;
        const minimum = Math.min(toWest, toEast, toSouth, toNorth);
        if (minimum === toSouth) {
            return {
                axis: "x",
                out: -1,
                faceX: building.x,
                faceY: building.y - building.depth * 0.5,
            };
        }
        if (minimum === toNorth) {
            return {
                axis: "x",
                out: 1,
                faceX: building.x,
                faceY: building.y + building.depth * 0.5,
            };
        }
        if (minimum === toWest) {
            return {
                axis: "y",
                out: -1,
                faceX: building.x - building.width * 0.5,
                faceY: building.y,
            };
        }
        return {
            axis: "y",
            out: 1,
            faceX: building.x + building.width * 0.5,
            faceY: building.y,
        };
    }

    facadeBox(
        root: TransformNode,
        key: string,
        material: PBRMaterial,
        frame: FacadeFrame,
        offsetOut: number,
        centerY: number,
        thickness: number,
        height: number,
        length: number,
        alongOffset = 0,
    ): void {
        const cityX =
            frame.axis === "x" ? frame.faceX + alongOffset : frame.faceX + frame.out * offsetOut;
        const cityY =
            frame.axis === "x" ? frame.faceY + frame.out * offsetOut : frame.faceY + alongOffset;
        this.box(
            root,
            key,
            material,
            cityX,
            cityY,
            centerY,
            frame.axis === "x" ? length : thickness,
            height,
            frame.axis === "x" ? thickness : length,
        );
    }
}
