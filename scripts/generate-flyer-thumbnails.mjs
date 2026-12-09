import { mkdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

import sharp from "sharp";

/**
 * Generates optimized WebP card thumbnails (480x600, <= 80 KB, fixed 4:5 with focal point)
 * and web previews (max 960x1200, <= 200 KB, natural aspect preserved) from master PNG artwork.
 */
const CATALOG_ASSETS = [
  { id: "uploaded-quickbite", file: "QuickBite.png", position: "centre" },
  { id: "uploaded-quickbite-launch", file: "QuickBite launch.png", position: "north" },
  { id: "uploaded-ai-medicine", file: "AI IN Medicine.png", position: "centre" },
  { id: "uploaded-birthday", file: "Birthday.png", position: "north" },
  { id: "uploaded-birthday-n", file: "Birthday n.png", position: "north" },
  { id: "uploaded-cleaning", file: "Claning Design.png", position: "centre" },
  { id: "uploaded-dinner-award", file: "Dinner and Award Night Main flyer.png", position: "centre" },
  { id: "uploaded-ajoyo", file: "ÀJỌYỌ̀ ÌBÁṢEPỌ̀.png", position: "centre" },
  { id: "uploaded-games-day", file: "Games day.png", position: "attention" },
  { id: "uploaded-programme", file: "Programme.png", position: "north" },
  { id: "uploaded-solar-carousel-1", file: "Solar Carousel 1.png", position: "centre" },
  { id: "uploaded-solar-carousel-5", file: "Solar Carousel 5.png", position: "centre" },
  { id: "uploaded-solar-energy", file: "Solar Energy.png", position: "centre" },
  { id: "uploaded-solar-supply", file: "Solar Supply.png", position: "centre" },
  { id: "uploaded-solar", file: "Solar.png", position: "centre" },
  { id: "uploaded-brand-showcase", file: "brand-flyer.png", position: "centre" },
];

const THUMB_BUDGET_BYTES = 80 * 1024;
const PREVIEW_BUDGET_BYTES = 200 * 1024;

const mastersDir = resolve("public/flyers-images");
const thumbsDir = resolve("public/flyers-thumbs");
const previewsDir = resolve("public/flyers-previews");

await mkdir(thumbsDir, { recursive: true });
await mkdir(previewsDir, { recursive: true });

async function writeWithinBudget(pipelineBuilder, outPath, budgetBytes, qualities) {
  for (const quality of qualities) {
    const buffer = await pipelineBuilder().webp({ quality, effort: 5 }).toBuffer();
    if (buffer.length <= budgetBytes || quality === qualities[qualities.length - 1]) {
      await sharp(buffer).toFile(outPath);
      return buffer.length;
    }
  }
  return (await stat(outPath)).size;
}

for (const entry of CATALOG_ASSETS) {
  const sourcePath = join(mastersDir, entry.file);
  const thumbPath = join(thumbsDir, `${entry.id}.webp`);
  const previewPath = join(previewsDir, `${entry.id}.webp`);

  const thumbBytes = await writeWithinBudget(
    () =>
      sharp(sourcePath).resize({
        width: 480,
        height: 600,
        fit: "cover",
        position: entry.position,
      }),
    thumbPath,
    THUMB_BUDGET_BYTES,
    [78, 70, 62, 54],
  );

  const previewBytes = await writeWithinBudget(
    () =>
      sharp(sourcePath).resize({
        width: 960,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      }),
    previewPath,
    PREVIEW_BUDGET_BYTES,
    [80, 72, 64, 56],
  );

  console.log(
    `${entry.id.padEnd(28)} thumb=${Math.round(thumbBytes / 1024)}KB  preview=${Math.round(previewBytes / 1024)}KB`,
  );
}
