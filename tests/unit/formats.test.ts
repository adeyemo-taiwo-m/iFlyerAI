import { describe, expect, it } from "vitest";

import {
  extensionFromMimeType,
  FORMAT_META,
  formatFlyerDate,
  formatFlyerLabel,
  sanitizeDownloadFilename,
} from "@/lib/formats";
import { FORMAT_SIZES, FORMAT_VALUES } from "@/schemas/format";

describe("format helpers", () => {
  it("exposes accurate aspect ratios and dimensions for every flyer format", () => {
    for (const format of FORMAT_VALUES) {
      expect(FORMAT_META[format].width).toBe(FORMAT_SIZES[format].width);
      expect(FORMAT_META[format].height).toBe(FORMAT_SIZES[format].height);
    }
    expect(formatFlyerLabel("ig_post")).toBe("Post · 4:5");
    expect(formatFlyerLabel("status")).toBe("Status · 9:16");
    expect(formatFlyerLabel("story")).toBe("Story · 9:16");
    expect(formatFlyerLabel("fb_post")).toBe("Facebook · 1.91:1");
    expect(formatFlyerLabel("a4")).toBe("A4 Print · 1:1.414");
  });

  it("maps MIME types to file extensions", () => {
    expect(extensionFromMimeType("image/png")).toBe("png");
    expect(extensionFromMimeType("image/jpeg")).toBe("jpg");
    expect(extensionFromMimeType("image/webp")).toBe("webp");
    expect(extensionFromMimeType("image/svg+xml")).toBe("svg");
    expect(extensionFromMimeType(undefined)).toBe("png");
  });

  it("sanitizes unsafe filename characters and trims trailing dots", () => {
    expect(sanitizeDownloadFilename("Easter / Promo: 50% Off?...", "jpg")).toBe(
      "Easter Promo 50% Off.jpg",
    );
    expect(sanitizeDownloadFilename("   ", "png")).toBe("flyer.png");
    expect(sanitizeDownloadFilename("Valid Flyer", ".PNG")).toBe("Valid Flyer.png");
  });

  it("formats valid ISO dates and returns an em dash for invalid dates", () => {
    expect(formatFlyerDate("2026-06-15T10:30:00.000Z")).toContain("2026");
    expect(formatFlyerDate("not-a-date")).toBe("—");
  });
});
