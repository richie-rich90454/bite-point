import { describe, expect, it } from "vitest";
import {
    ALLOWED_ASSET_LICENSES,
    ASSET_REGISTRY,
    assetsByKind,
    assetsInSet,
    findAsset,
} from "../../src/assets/AssetRegistry";

describe("asset registry", () => {
    it("gives every asset a source, author, license and hash", () => {
        expect(ASSET_REGISTRY.length).toBeGreaterThan(0);
        for (const entry of ASSET_REGISTRY) {
            expect(entry.source, entry.path).toBeTruthy();
            expect(entry.author, entry.path).toBeTruthy();
            expect(entry.sha256, entry.path).toMatch(/^[0-9a-f]{64}$/);
            expect(ALLOWED_ASSET_LICENSES.has(entry.license), entry.path).toBe(true);
        }
    });

    it("looks up assets by kind, set and role", () => {
        const models = assetsByKind("model");
        expect(models.length).toBeGreaterThanOrEqual(8);
        expect(models.every((entry) => entry.kind === "model")).toBe(true);
        expect(assetsInSet("asphalt-1k").length).toBeGreaterThan(0);
        expect(findAsset("texture", "normal")?.path).toBeTruthy();
    });
});
