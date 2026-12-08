import { FORMAT_SIZES, FORMAT_VALUES, type FlyerFormat } from "@/schemas/format";

export type FormatMeta = {
  value: FlyerFormat;
  label: string;
  shortLabel: string;
  aspectRatio: string;
  width: number;
  height: number;
};

export const FORMAT_META: Record<FlyerFormat, FormatMeta> = {
  ig_post: {
    value: "ig_post",
    label: "Post",
    shortLabel: "4:5",
    aspectRatio: "4:5",
    ...FORMAT_SIZES.ig_post,
  },
  status: {
    value: "status",
    label: "Status",
    shortLabel: "9:16",
    aspectRatio: "9:16",
    ...FORMAT_SIZES.status,
  },
  story: {
    value: "story",
    label: "Story",
    shortLabel: "9:16",
    aspectRatio: "9:16",
    ...FORMAT_SIZES.story,
  },
  fb_post: {
    value: "fb_post",
    label: "Facebook",
    shortLabel: "1.91:1",
    aspectRatio: "1.91:1",
    ...FORMAT_SIZES.fb_post,
  },
  a4: {
    value: "a4",
    label: "A4 Print",
    shortLabel: "A4",
    aspectRatio: "1:1.414",
    ...FORMAT_SIZES.a4,
  },
};

export const FORMAT_OPTIONS: readonly FormatMeta[] = FORMAT_VALUES.map(
  (format) => FORMAT_META[format],
);

export function formatFlyerLabel(format: FlyerFormat): string {
  const meta = FORMAT_META[format];
  return `${meta.label} · ${meta.aspectRatio}`;
}

export function extensionFromMimeType(mimeType: string | null | undefined): "png" | "jpg" | "webp" | "svg" {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/svg+xml") return "svg";
  return "png";
}

export function sanitizeDownloadFilename(title: string, ext: string): string {
  const cleanedExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "png";
  const cleanedTitle = title
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .slice(0, 80);

  return `${cleanedTitle || "flyer"}.${cleanedExt}`;
}

export function formatFlyerDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "—";

  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  }).format(parsed);
}
