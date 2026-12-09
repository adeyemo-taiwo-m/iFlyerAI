import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";

const publicRoot = resolve("public");
const mastersDir = resolve("public", "flyers-images");
const thumbsDir = resolve("public", "flyers-thumbs");
const previewsDir = resolve("public", "flyers-previews");
const componentsRoot = resolve("src", "components");

const THUMB_BUDGET_BYTES = 80 * 1024;
const PREVIEW_BUDGET_BYTES = 200 * 1024;
const failures = [];

async function visitPublic(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      await visitPublic(file);
      continue;
    }

    if (!/\.(png|jpe?g|webp|avif)$/i.test(entry.name)) continue;

    // Master artwork in public/flyers-images is server/render-worker source artwork.
    // Browser surfaces must consume optimized thumbnails/previews instead.
    if (file.startsWith(`${mastersDir}${sep}`)) continue;

    const size = (await stat(file)).size;
    const rel = relative(process.cwd(), file);

    if (file.startsWith(`${previewsDir}${sep}`)) {
      if (size > PREVIEW_BUDGET_BYTES) {
        failures.push(`${rel} is larger than ${Math.round(PREVIEW_BUDGET_BYTES / 1024)} KB web preview budget (${Math.round(size / 1024)} KB)`);
      }
      continue;
    }

    if (size > THUMB_BUDGET_BYTES) {
      failures.push(`${rel} is larger than ${Math.round(THUMB_BUDGET_BYTES / 1024)} KB thumbnail budget (${Math.round(size / 1024)} KB)`);
    }
  }
}

async function verifyThumbnailsExist() {
  const thumbFiles = (await readdir(thumbsDir).catch(() => [])).filter((name) => name.endsWith(".webp"));
  const previewFiles = (await readdir(previewsDir).catch(() => [])).filter((name) => name.endsWith(".webp"));
  if (thumbFiles.length === 0) {
    failures.push("public/flyers-thumbs has no generated WebP thumbnails. Run `npm run assets:thumbs`.");
  }
  if (previewFiles.length === 0) {
    failures.push("public/flyers-previews has no generated WebP previews. Run `npm run assets:thumbs`.");
  }
  const masterFiles = (await readdir(mastersDir).catch(() => [])).filter((name) => /\.(png|jpe?g|webp)$/i.test(name));
  if (thumbFiles.length < masterFiles.length) {
    failures.push(`Expected at least ${masterFiles.length} generated thumbnails in public/flyers-thumbs, found ${thumbFiles.length}.`);
  }
  if (previewFiles.length < masterFiles.length) {
    failures.push(`Expected at least ${masterFiles.length} generated previews in public/flyers-previews, found ${previewFiles.length}.`);
  }
}

async function verifyComponentsUseOptimizedAssets(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      await verifyComponentsUseOptimizedAssets(file);
      continue;
    }
    if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) continue;
    const content = await readFile(file, "utf8");
    if (content.includes("/flyers-images/") || content.includes("public/flyers-images/")) {
      failures.push(`${relative(process.cwd(), file)} references raw /flyers-images/ master PNGs directly; use catalog thumbnailSrc or previewSrc instead.`);
    }
  }
}

await visitPublic(publicRoot);
await verifyThumbnailsExist();
await verifyComponentsUseOptimizedAssets(componentsRoot);

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    `Performance asset check passed: thumbnails <= ${Math.round(THUMB_BUDGET_BYTES / 1024)} KB, previews <= ${Math.round(PREVIEW_BUDGET_BYTES / 1024)} KB, and UI components avoid raw master PNGs (${basename(mastersDir)}).`,
  );
}
