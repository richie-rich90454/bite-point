import { Scene, TransformNode } from "../babylon";
import { mulberry32, hashSeed } from "../../simulation/world/SeededNoise";
import type { WorldGenerator } from "../../simulation/world/WorldGenerator";
import type { WorldMaterials } from "./WorldMaterials";
import { ThemeKit } from "./ThemeKit";
import { AlpineThemeBuilder } from "./AlpineTheme";
import { CityStreetBuilder } from "./CityStreet";
import { CityThemeBuilder } from "./CityTheme";
import { CoastThemeBuilder } from "./CoastTheme";
import { CountryThemeBuilder } from "./CountryTheme";
import { DesertThemeBuilder } from "./DesertTheme";
import { IndustrialThemeBuilder } from "./IndustrialTheme";
import { MapLandmarksBuilder } from "./MapLandmarks";
import { StructureThemeBuilder } from "./StructureTheme";

export class ThemeBuilder {
    private readonly kit: ThemeKit;

    constructor(
        scene: Scene,
        world: WorldGenerator,
        materials: WorldMaterials,
        root: TransformNode,
        index: number,
        startS: number,
        lengthM: number,
    ) {
        const random = mulberry32(hashSeed(world.seed, index, 0x6a09e667));
        this.kit = new ThemeKit(scene, world, materials, root, index, startS, lengthM, random);
    }

    build(theme: string): void {
        if (theme !== "tunnel" && theme !== "bridge" && theme !== "city") {
            new CityStreetBuilder(this.kit).buildDelineators();
        }
        new MapLandmarksBuilder(this.kit).build(theme);
        switch (theme) {
            case "city":
                new CityThemeBuilder(this.kit).buildCity();
                return;
            case "industrial":
                new IndustrialThemeBuilder(this.kit).buildIndustrial();
                return;
            case "tunnel":
                new StructureThemeBuilder(this.kit).buildTunnel();
                return;
            case "bridge":
                new StructureThemeBuilder(this.kit).buildBridge();
                return;
            case "coast":
                new CoastThemeBuilder(this.kit).buildCoast();
                return;
            case "forest":
                new AlpineThemeBuilder(this.kit).buildForest();
                return;
            case "alpine":
            case "mountain":
                new AlpineThemeBuilder(this.kit).buildAlpine(false);
                return;
            case "summit":
                new AlpineThemeBuilder(this.kit).buildAlpine(true);
                return;
            case "country":
                new CountryThemeBuilder(this.kit).buildCountry();
                return;
            case "desert":
                new DesertThemeBuilder(this.kit).buildDesert();
                return;
            default:
                new AlpineThemeBuilder(this.kit).buildDefault();
        }
    }
}
