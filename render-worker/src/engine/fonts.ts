import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import type { Font } from "satori";

export type TemplateFont = Font & { path: string };

const BUNDLED_FONT_PACKAGES: Record<string, { pkg: string; prefix: string }> = {
  inter: { pkg: "@fontsource/inter", prefix: "inter" },
  notosans: { pkg: "@fontsource/noto-sans", prefix: "noto-sans" },
};

const SUPPORTED_WEIGHTS = [400, 600, 700, 800] as const;
const fontBufferCache = new Map<string, Buffer>();
const satoriFontSetCache = new Map<string, TemplateFont[]>();

function normalizeFontKey(fontName: string): string {
  return fontName.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function closestWeight(weight: number): (typeof SUPPORTED_WEIGHTS)[number] {
  if (weight >= 750) return 800;
  if (weight >= 650) return 700;
  if (weight >= 500) return 600;
  return 400;
}

function resolveNodeModulesRoot(): string {
  const candidates = [
    resolve(process.cwd(), "node_modules"),
    resolve(process.cwd(), "..", "node_modules"),
  ];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "@fontsource", "inter"))) {
      return candidate;
    }
  }
  return candidates[0]!;
}

/**
 * Resolves a bundled local WOFF font file for deterministic fontkit measurement.
 * Uses the `latin` subset as primary measurement file and falls back cleanly to Inter.
 */
export function resolveBundledFontPath(
  fontName = "Inter",
  weight = 400,
  subset: "latin" | "latin-ext" = "latin",
): string {
  const normalized = normalizeFontKey(fontName);
  const spec = BUNDLED_FONT_PACKAGES[normalized] ?? BUNDLED_FONT_PACKAGES.inter!;
  const resolvedWeight = closestWeight(weight);
  const nodeModules = resolveNodeModulesRoot();
  const primaryPath = join(
    nodeModules,
    spec.pkg,
    "files",
    `${spec.prefix}-${subset}-${resolvedWeight}-normal.woff`,
  );
  if (existsSync(primaryPath)) return primaryPath;

  return join(
    nodeModules,
    "@fontsource/inter",
    "files",
    `inter-${subset}-${resolvedWeight}-normal.woff`,
  );
}

async function readFontBuffer(path: string): Promise<Buffer> {
  const cached = fontBufferCache.get(path);
  if (cached) return cached;
  const data = await readFile(path);
  fontBufferCache.set(path, data);
  return data;
}

/**
 * Loads bundled @fontsource WOFF fonts (both `latin` and `latin-ext` subsets so Naira `₦`
 * U+20A6 and Yoruba diacritics render crisply alongside standard ASCII/ellipsis glyphs).
 */
export async function loadBundledSatoriFonts(fontNames: string[]): Promise<TemplateFont[]> {
  const canonicalNames = Array.from(
    new Set(
      (fontNames.length > 0 ? fontNames : ["Inter", "Noto Sans"]).map((name) => {
        const key = normalizeFontKey(name);
        if (key === "notosans") return "Noto Sans";
        return "Inter";
      }),
    ),
  );
  if (!canonicalNames.includes("Inter")) canonicalNames.unshift("Inter");

  const cacheKey = canonicalNames.join("|");
  const cached = satoriFontSetCache.get(cacheKey);
  if (cached) return cached;

  const fonts: TemplateFont[] = [];
  for (const name of canonicalNames) {
    for (const weight of SUPPORTED_WEIGHTS) {
      for (const subset of ["latin", "latin-ext"] as const) {
        const path = resolveBundledFontPath(name, weight, subset);
        if (!existsSync(path)) continue;
        // Register latin-ext under a distinct family name so Satori falls back to it
        // for glyphs outside the latin subset (e.g. Naira sign ₦ U+20A6 and Yoruba diacritics).
        const familyName = subset === "latin" ? name : `${name} Ext`;
        fonts.push({
          name: familyName,
          data: await readFontBuffer(path),
          weight,
          style: "normal",
          path,
        });
      }
    }
  }

  satoriFontSetCache.set(cacheKey, fonts);
  return fonts;
}

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    else files.push(path);
  }

  return files;
}

export async function findFontPath(templateDirectory: string, fontName: string, weight: number): Promise<string> {
  const directories = [join(templateDirectory, "assets")];
  let parent = dirname(templateDirectory);
  for (let depth = 0; depth < 2; depth += 1) {
    directories.push(join(parent, "assets"));
    parent = dirname(parent);
  }
  const fileLists = await Promise.all(
    directories.map((directory) => listFiles(directory).catch(() => [] as string[])),
  );
  const files = fileLists.flat();
  const name = normalizeFontKey(fontName);
  const matching = files.filter(
    (file) => normalizeFontKey(file).includes(name) && /\.(woff2?|ttf|otf)$/i.test(file),
  );
  const weighted = matching.find((file) => file.includes(`-${weight}.`)) ?? matching[0];

  if (weighted) return weighted;
  return resolveBundledFontPath(fontName, weight, "latin");
}

export async function loadSatoriFonts(templateDirectory: string, fontNames: string[]): Promise<TemplateFont[]> {
  const fonts: TemplateFont[] = [];

  for (const name of fontNames) {
    for (const weight of [400, 700] as const) {
      const path = await findFontPath(templateDirectory, name, weight);
      fonts.push({ name, data: await readFontBuffer(path), weight, style: "normal", path });
    }
  }

  return fonts;
}
