import { Color3, DynamicTexture, PBRMaterial, Scene, Texture } from "../babylon";
import { hashSeed, mulberry32 } from "../../simulation/world/SeededNoise";

export function facadeMaterial(
    scene: Scene,
    style: number,
    tall: boolean,
    groundFloor: boolean,
): PBRMaterial {
    const palettes = [
        {
            kind: "brick",
            wall: "#74473c",
            mortar: "#55352e",
            band: "#633d34",
            trim: "#bfae96",
            frame: "#2b2521",
            glass: "#1a2630",
            sky: "#41576a",
            lit: "#efc47e",
            signs: ["#7a3d30", "#3e5946", "#a8844a"],
        },
        {
            kind: "stone",
            wall: "#b2a791",
            mortar: "#978d79",
            band: "#9b907b",
            trim: "#d3c8b2",
            frame: "#3a342b",
            glass: "#1e2d37",
            sky: "#486073",
            lit: "#ffd48c",
            signs: ["#4d6a58", "#8a4a3a", "#3f5668"],
        },
        {
            kind: "slate",
            wall: "#4b5c69",
            mortar: "#3a4853",
            band: "#3c4b57",
            trim: "#8b98a1",
            frame: "#1b2329",
            glass: "#15212b",
            sky: "#3a5063",
            lit: "#ffd08a",
            signs: ["#a8743a", "#38604f", "#7d3f36"],
        },
        {
            kind: "concrete",
            wall: "#59585b",
            mortar: "#47464a",
            band: "#47464a",
            trim: "#807f84",
            frame: "#1f2124",
            glass: "#18232c",
            sky: "#3a4d5f",
            lit: "#f4c67a",
            signs: ["#8b5a3c", "#3e5a63", "#6f3c38"],
        },
    ];
    const palette = palettes[style]!;
    const columns = tall ? 9 : 7;
    const rows = tall ? 18 : 8;
    const width = groundFloor ? 512 : 256;
    const height = groundFloor ? 1024 : 512;
    const random = mulberry32(
        hashSeed(0x0facade, style, (tall ? 1 : 0) * 2 + (groundFloor ? 1 : 0)),
    );
    const texture = new DynamicTexture(
        groundFloor ? `city-facade-${style}-${tall}` : `city-facade-upper-${style}-${tall}`,
        { width, height },
        scene,
        true,
    );
    const context = texture.getContext() as unknown as CanvasRenderingContext2D;

    context.fillStyle = palette.wall;
    context.fillRect(0, 0, width, height);
    // Wall grain: brick courses, stone blocks or poured concrete panels.
    if (palette.kind === "brick") {
        const brickH = Math.max(8, Math.round(height / 82));
        const brickW = Math.round(brickH * 2.4);
        for (let row = 0, y = 0; y < height; y += brickH, row += 1) {
            const offset = row % 2 === 0 ? 0 : brickW / 2;
            for (let x = -brickW; x < width; x += brickW) {
                const shade = random();
                context.fillStyle =
                    shade < 0.5
                        ? `rgba(0,0,0,${0.03 + random() * 0.09})`
                        : `rgba(255,232,210,${0.02 + random() * 0.055})`;
                context.fillRect(x + offset + 1, y + 1, brickW - 2, brickH - 2);
            }
            context.fillStyle = palette.mortar;
            context.globalAlpha = 0.42;
            context.fillRect(0, y, width, 1);
            context.globalAlpha = 1;
            for (let x = -brickW; x < width; x += brickW) {
                context.fillStyle = palette.mortar;
                context.globalAlpha = 0.3;
                context.fillRect(x + offset, y, 1, brickH);
            }
            context.globalAlpha = 1;
        }
    } else {
        const panelRows = Math.max(6, Math.round(height / 96));
        const panelH = height / panelRows;
        for (let y = 0; y < height; y += panelH) {
            context.fillStyle = "rgba(0,0,0,0.14)";
            context.fillRect(0, y, width, 1.5);
            context.fillStyle = "rgba(255,255,255,0.06)";
            context.fillRect(0, y + 1.5, width, 1);
        }
        const panelColumns = 5;
        for (let x = 0; x < width; x += width / panelColumns) {
            context.fillStyle = "rgba(0,0,0,0.08)";
            context.fillRect(x, 0, 1.5, height);
        }
        for (let stain = 0; stain < 26; stain += 1) {
            const x = random() * width;
            const y = random() * height * 0.7;
            const streak = 20 + random() * height * 0.25;
            const gradient = context.createLinearGradient(x, y, x, y + streak);
            const dark = random() < 0.6;
            gradient.addColorStop(0, dark ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.06)");
            gradient.addColorStop(1, "rgba(0,0,0,0)");
            context.fillStyle = gradient;
            context.fillRect(x, y, 2 + random() * 7, streak);
        }
    }
    for (let blotch = 0; blotch < 20; blotch += 1) {
        context.fillStyle =
            random() < 0.5
                ? `rgba(0,0,0,${0.025 + random() * 0.04})`
                : `rgba(255,240,220,${0.02 + random() * 0.03})`;
        const bw = 30 + random() * width * 0.4;
        const bh = 16 + random() * height * 0.12;
        context.fillRect(random() * width - bw * 0.5, random() * height, bw, bh);
    }

    const groundHeight = groundFloor ? Math.round(height * (tall ? 0.11 : 0.13)) : 0;
    const corniceHeight = Math.round(height * 0.042);
    context.fillStyle = palette.trim;
    context.fillRect(0, 0, width, corniceHeight);
    context.fillStyle = "rgba(255,255,255,0.16)";
    context.fillRect(0, 0, width, Math.max(1, corniceHeight * 0.12));
    context.fillStyle = "rgba(0,0,0,0.28)";
    context.fillRect(
        0,
        corniceHeight - Math.max(2, corniceHeight * 0.16),
        width,
        Math.max(2, corniceHeight * 0.16),
    );
    const dentil = Math.max(8, Math.round(width / 28));
    for (let x = 2; x < width; x += dentil) {
        context.fillStyle = "rgba(0,0,0,0.14)";
        context.fillRect(x, corniceHeight * 0.45, dentil * 0.4, corniceHeight * 0.35);
    }
    // Ambient occlusion band under the cornice.
    const corniceShade = context.createLinearGradient(
        0,
        corniceHeight,
        0,
        corniceHeight + height * 0.075,
    );
    corniceShade.addColorStop(0, "rgba(0,0,0,0.34)");
    corniceShade.addColorStop(0.5, "rgba(0,0,0,0.12)");
    corniceShade.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = corniceShade;
    context.fillRect(0, corniceHeight, width, height * 0.075);

    const floorsTop = corniceHeight;
    const floorsHeight = height - corniceHeight - groundHeight;
    const rowHeight = floorsHeight / rows;
    const marginX = Math.round(width * 0.045);
    const cellWidth = (width - marginX * 2) / columns;
    const windowWidth = cellWidth * 0.56;
    for (let column = 0; column <= columns; column += 1) {
        const edgeX = marginX + column * cellWidth;
        context.fillStyle = "rgba(0,0,0,0.1)";
        context.fillRect(edgeX - 1.5, floorsTop, 3, floorsHeight);
        context.fillStyle = "rgba(255,255,255,0.05)";
        context.fillRect(edgeX + 1.5, floorsTop, 1, floorsHeight);
    }
    for (const edge of [0, width - marginX * 0.7]) {
        context.fillStyle = palette.band;
        context.fillRect(edge, floorsTop, marginX * 0.7, floorsHeight);
        context.fillStyle = "rgba(0,0,0,0.22)";
        context.fillRect(edge + marginX * 0.7 - 2, floorsTop, 2, floorsHeight);
        context.fillStyle = "rgba(255,255,255,0.06)";
        context.fillRect(edge + 1, floorsTop, 1, floorsHeight);
    }

    for (let row = 0; row < rows; row += 1) {
        const rowY = floorsTop + row * rowHeight;
        context.fillStyle = palette.band;
        context.globalAlpha = 0.55;
        context.fillRect(0, rowY, width, rowHeight * 0.16);
        context.globalAlpha = 1;
        context.fillStyle = "rgba(0,0,0,0.22)";
        context.fillRect(0, rowY + rowHeight * 0.16, width, 2);
        context.fillStyle = "rgba(255,255,255,0.07)";
        context.fillRect(0, rowY + rowHeight * 0.16 + 2, width, 1);
        for (let column = 0; column < columns; column += 1) {
            const x = marginX + column * cellWidth + (cellWidth - windowWidth) * 0.5;
            const y = rowY + rowHeight * 0.28;
            const windowHeight = rowHeight * 0.48;
            const lit = random() < 0.15;
            const blind = !lit && random() < 0.24;
            const open = random();
            // Lintel and recessed frame.
            context.fillStyle = palette.trim;
            context.globalAlpha = 0.5;
            context.fillRect(x - 3, y - 4, windowWidth + 6, 3);
            context.globalAlpha = 1;
            context.fillStyle = palette.frame;
            context.fillRect(x - 2, y - 1, windowWidth + 4, windowHeight + 3);
            // Glass with upper sky reflection and lower interior darkness.
            const glass = context.createLinearGradient(x, y, x, y + windowHeight);
            if (lit) {
                glass.addColorStop(0, palette.lit);
                glass.addColorStop(1, "#b07f43");
            } else {
                glass.addColorStop(0, palette.sky);
                glass.addColorStop(0.45, palette.glass);
                glass.addColorStop(1, "#0d141a");
            }
            context.fillStyle = glass;
            context.globalAlpha = lit ? 0.78 + random() * 0.2 : 0.82 + random() * 0.18;
            context.fillRect(x, y, windowWidth, windowHeight);
            context.globalAlpha = 1;
            if (blind) {
                context.fillStyle = "rgba(218,214,200,0.32)";
                context.fillRect(x, y, windowWidth, windowHeight * (0.3 + open * 0.45));
                context.fillStyle = "rgba(0,0,0,0.12)";
                for (let slat = y + 2; slat < y + windowHeight * 0.6; slat += 3) {
                    context.fillRect(x, slat, windowWidth, 1);
                }
            }
            if (lit && random() < 0.5) {
                context.fillStyle = "rgba(42,30,18,0.38)";
                context.fillRect(
                    x + windowWidth * (open < 0.5 ? 0 : 0.55),
                    y + windowHeight * 0.4,
                    windowWidth * 0.42,
                    windowHeight * 0.6,
                );
            }
            // Mullions: center stile and a transom across the upper third.
            context.fillStyle = palette.frame;
            context.fillRect(x + windowWidth * 0.5 - 1, y, 2, windowHeight);
            context.fillRect(x, y + windowHeight * 0.38, windowWidth, 2);
            context.fillStyle = "rgba(255,255,255,0.1)";
            context.fillRect(x + 1, y + 1, windowWidth * 0.28, 1.5);
            // Top recess shadow inside the opening.
            context.fillStyle = "rgba(0,0,0,0.3)";
            context.fillRect(x, y, windowWidth, Math.max(2, windowHeight * 0.12));
            // Stone sill with a cast shadow below it.
            context.fillStyle = "rgba(0,0,0,0.34)";
            context.fillRect(x - 2, y + windowHeight + 5, windowWidth + 4, 2);
            context.fillStyle = palette.trim;
            context.globalAlpha = 0.85;
            context.fillRect(
                x - 3,
                y + windowHeight + 2,
                windowWidth + 6,
                Math.max(2, rowHeight * 0.05),
            );
            context.globalAlpha = 1;
            if (!lit && random() < 0.06) {
                context.fillStyle = "rgba(150,154,156,0.7)";
                context.fillRect(
                    x + windowWidth * 0.18,
                    y + windowHeight + 3,
                    windowWidth * 0.3,
                    windowHeight * 0.16,
                );
                context.fillStyle = "rgba(0,0,0,0.35)";
                context.fillRect(
                    x + windowWidth * 0.18,
                    y + windowHeight + 3,
                    windowWidth * 0.3,
                    1.5,
                );
            }
        }
    }

    if (groundFloor) {
        const groundY = height - groundHeight;
        context.fillStyle = "#23282b";
        context.fillRect(0, groundY, width, groundHeight);
        context.fillStyle = palette.trim;
        context.globalAlpha = 0.35;
        context.fillRect(0, groundY, width, 3);
        context.globalAlpha = 1;
        const fasciaHeight = groundHeight * 0.24;
        context.fillStyle = "#2c3134";
        context.fillRect(0, groundY, width, fasciaHeight);
        context.fillStyle = "#16191b";
        context.fillRect(
            0,
            height - Math.max(6, groundHeight * 0.08),
            width,
            Math.max(6, groundHeight * 0.08),
        );
        const shops = Math.max(3, Math.round(width / 118));
        const shopWidth = width / shops;
        for (let shop = 0; shop < shops; shop += 1) {
            const sx = shop * shopWidth;
            context.fillStyle = "rgba(0,0,0,0.38)";
            context.fillRect(sx - 2, groundY, 4, groundHeight);
            const signColor = palette.signs[shop % palette.signs.length]!;
            const signWidth = shopWidth * 0.54;
            const signX = sx + shopWidth * 0.11;
            context.fillStyle = signColor;
            context.fillRect(signX, groundY + fasciaHeight * 0.24, signWidth, fasciaHeight * 0.48);
            context.fillStyle = "rgba(255,246,226,0.72)";
            context.fillRect(
                signX + signWidth * 0.1,
                groundY + fasciaHeight * 0.38,
                signWidth * 0.26,
                fasciaHeight * 0.18,
            );
            for (let glyph = 0; glyph < 3; glyph += 1) {
                context.fillRect(
                    signX + signWidth * (0.44 + glyph * 0.15),
                    groundY + fasciaHeight * 0.34,
                    signWidth * 0.1,
                    fasciaHeight * 0.26,
                );
            }
            const glassX = sx + shopWidth * 0.1;
            const glassW = shopWidth * 0.8;
            const glassY = groundY + fasciaHeight + 4;
            const glassH = groundHeight - fasciaHeight - Math.max(14, groundHeight * 0.16);
            const shopGlass = context.createLinearGradient(glassX, glassY, glassX, glassY + glassH);
            if (random() < 0.55) {
                shopGlass.addColorStop(0, "#e7bd74");
                shopGlass.addColorStop(0.55, "#a9793f");
                shopGlass.addColorStop(1, "#3a2e20");
            } else {
                shopGlass.addColorStop(0, "#3d505e");
                shopGlass.addColorStop(0.5, "#1c2933");
                shopGlass.addColorStop(1, "#0e151b");
            }
            context.fillStyle = "#10171c";
            context.fillRect(glassX - 3, glassY - 3, glassW + 6, glassH + 6);
            context.fillStyle = shopGlass;
            context.fillRect(glassX, glassY, glassW, glassH);
            context.fillStyle = "rgba(0,0,0,0.38)";
            context.fillRect(glassX, glassY, glassW, Math.max(2, glassH * 0.08));
            const panes = 3;
            for (let pane = 1; pane < panes; pane += 1) {
                context.fillStyle = "#10171c";
                context.fillRect(glassX + (glassW / panes) * pane - 1.5, glassY, 3, glassH);
            }
            context.fillRect(glassX, glassY + glassH * 0.62, glassW, 2.5);
            context.fillStyle = "rgba(255,255,255,0.1)";
            context.beginPath();
            context.moveTo(glassX + glassW * 0.1, glassY);
            context.lineTo(glassX + glassW * 0.3, glassY);
            context.lineTo(glassX + glassW * 0.06, glassY + glassH);
            context.lineTo(glassX, glassY + glassH);
            context.closePath();
            context.fill();
            if (shop % 2 === 1) {
                const doorWidth = glassW * 0.24;
                const doorX = glassX + glassW * 0.64;
                context.fillStyle = "#0c1114";
                context.fillRect(doorX, glassY + glassH * 0.16, doorWidth, glassH * 0.84);
                context.fillStyle = "rgba(200,190,170,0.5)";
                context.fillRect(
                    doorX + doorWidth * 0.18,
                    glassY + glassH * 0.55,
                    2,
                    glassH * 0.16,
                );
            }
        }
    }

    texture.update(false);
    texture.wrapU = Texture.CLAMP_ADDRESSMODE;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    // Box UVs put canvas row 0 at the bottom of the mesh, so flip V to keep
    // the cornice at the roof line and the storefronts at street level.
    texture.vScale = -1;
    texture.vOffset = 1;
    texture.anisotropicFilteringLevel = 8;
    const material = new PBRMaterial(
        `city-facade-mat-${style}-${tall}${groundFloor ? "" : "-upper"}`,
        scene,
    );
    material.albedoTexture = texture;
    material.emissiveTexture = texture;
    material.emissiveColor = new Color3(groundFloor ? 0.11 : 0.08, groundFloor ? 0.1 : 0.075, 0.09);
    material.roughness = 0.86;
    material.metallic = 0.02;
    return material;
}
