import registry from "./assets.json";

export type AssetLicense = "CC0-1.0" | "OFL-1.1" | "Apache-2.0" | string;

export interface AssetEntry {
    path: string;
    kind: string;
    set?: string;
    role?: string;
    title: string;
    author: string;
    source: string;
    license: AssetLicense;
    sha256: string;
}

export const ALLOWED_ASSET_LICENSES: ReadonlySet<string> = new Set([
    "CC0-1.0",
    "CC-BY-4.0",
    "CC-BY-3.0",
    "OFL-1.1",
    "Apache-2.0",
    "MIT",
]);

export const ASSET_REGISTRY: readonly AssetEntry[] = (registry.assets as AssetEntry[]).slice();

export function assetsByKind(kind: string): AssetEntry[] {
    return ASSET_REGISTRY.filter((entry) => entry.kind === kind);
}

export function assetsInSet(set: string): AssetEntry[] {
    return ASSET_REGISTRY.filter((entry) => entry.set === set);
}

export function findAsset(kind: string, role: string): AssetEntry | undefined {
    return ASSET_REGISTRY.find((entry) => entry.kind === kind && entry.role === role);
}

export function assetUrl(
    entry: Pick<AssetEntry, "path">,
    base: string = typeof document !== "undefined" ? document.baseURI : "http://localhost/",
): string {
    const relativePath = entry.path.replace(/^src\//, "");
    return new URL(relativePath, base).href;
}
