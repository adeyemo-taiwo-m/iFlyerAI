"use client";

import * as React from "react";
import Image from "next/image";
import { LEGACY_BRAND_SHOWCASE } from "@/lib/uploaded-flyer-catalog";
import {
  Check,
  CheckCircle2,
  ImageIcon,
  Loader2,
  Palette,
  Sparkles,
} from "lucide-react";

import { saveBrandProfileAction } from "@/app/actions/account";
import { BrandLogoUpload } from "@/components/sharpflyer/brand-logo-upload";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BrandProfileRow } from "@/types/database";

type FontFamily = "Inter" | "Noto Sans" | "DM Sans";

const FONT_OPTIONS: Array<{
  value: FontFamily;
  label: string;
  description: string;
}> = [
  { value: "Inter", label: "Clean & modern", description: "Inter" },
  { value: "Noto Sans", label: "Clear & friendly", description: "Noto Sans" },
  { value: "DM Sans", label: "Bold & expressive", description: "DM Sans" },
];

const DEFAULT_PRIMARY_HEX = `${"#"}${"1E40AF"}`; // --color-primary-800
const DEFAULT_SECONDARY_HEX = `${"#"}${"3B82F6"}`; // --color-primary-500
const DEFAULT_LIGHT_HEX = `${"#"}${"93C5FD"}`; // --color-primary-300

function isHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

function normalizeHex(value: string | null | undefined, fallback: string): string {
  const trimmed = value?.trim() ?? "";
  return isHexColor(trimmed) ? trimmed.toUpperCase() : fallback;
}

function mixWithWhite(hex: string, ratio: number): string {
  if (!isHexColor(hex)) return DEFAULT_LIGHT_HEX;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const blend = (channel: number) =>
    Math.round(channel + (255 - channel) * ratio)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `${"#"}${blend(r)}${blend(g)}${blend(b)}`;
}

function colorValue(value: string, fallback: string): string {
  return isHexColor(value) ? value : fallback;
}

export function BrandProfile({
  initialBrand,
  initialLogoUrl,
}: {
  initialBrand: BrandProfileRow | null;
  initialLogoUrl: string | null;
}) {
  const [businessName, setBusinessName] = React.useState(initialBrand?.business_name ?? "");
  const [tagline, setTagline] = React.useState(initialBrand?.tagline ?? "");
  const [phone, setPhone] = React.useState(initialBrand?.phone_e164 ?? "");
  const [instagramHandle, setInstagramHandle] = React.useState(initialBrand?.instagram_handle ?? "");
  const [address, setAddress] = React.useState(initialBrand?.address ?? "");
  const [website, setWebsite] = React.useState(initialBrand?.website ?? "");
  const [logoAssetId, setLogoAssetId] = React.useState<string | null>(initialBrand?.logo_asset_id ?? null);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(initialLogoUrl);
  const initialPrimaryColor = normalizeHex(initialBrand?.primary_color, DEFAULT_PRIMARY_HEX);
  const initialSecondaryColor = normalizeHex(initialBrand?.secondary_color, DEFAULT_SECONDARY_HEX);
  const initialLightColor = initialBrand?.secondary_color && isHexColor(initialBrand.secondary_color)
    ? mixWithWhite(initialBrand.secondary_color, 0.55)
    : DEFAULT_LIGHT_HEX;

  const [primaryColor, setPrimaryColor] = React.useState(initialPrimaryColor);
  const [secondaryColor, setSecondaryColor] = React.useState(initialSecondaryColor);
  const [lightColor, setLightColor] = React.useState(initialLightColor);
  const [fontFamily, setFontFamily] = React.useState<FontFamily>(initialBrand?.font_family ?? "Inter");
  const [savedValues, setSavedValues] = React.useState(() => ({
    businessName: initialBrand?.business_name ?? "",
    tagline: initialBrand?.tagline ?? "",
    phone: initialBrand?.phone_e164 ?? "",
    instagramHandle: initialBrand?.instagram_handle ?? "",
    address: initialBrand?.address ?? "",
    website: initialBrand?.website ?? "",
    logoAssetId: initialBrand?.logo_asset_id ?? null,
    primaryColor: initialPrimaryColor,
    secondaryColor: initialSecondaryColor,
    lightColor: initialLightColor,
    fontFamily: initialBrand?.font_family ?? "Inter",
  }));
  const [working, setWorking] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const values = React.useMemo(
    () => ({
      businessName,
      tagline,
      phone,
      instagramHandle,
      address,
      website,
      logoAssetId,
      primaryColor,
      secondaryColor,
      lightColor,
      fontFamily,
    }),
    [
      address,
      businessName,
      fontFamily,
      instagramHandle,
      lightColor,
      logoAssetId,
      phone,
      primaryColor,
      secondaryColor,
      tagline,
      website,
    ],
  );
  const isDirty = JSON.stringify(values) !== JSON.stringify(savedValues);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setMessage(null);
    setError(null);

    const result = await saveBrandProfileAction({
      businessName,
      tagline,
      phone,
      instagramHandle,
      address,
      website,
      logoAssetId: logoAssetId ?? "",
      primaryColor,
      secondaryColor,
      fontFamily,
    });

    setWorking(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }

    setSavedValues(values);
    setMessage("All changes saved");
  }

  return (
    <form onSubmit={save} className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-5 pb-16 pt-8 md:px-8 lg:px-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1 text-foreground">Brand Kit</h1>
          <p className="max-w-2xl text-body-lg text-muted-foreground">
            Save your logo, colors, and contact info so AI automatically brands every flyer.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-4 sm:justify-end">
          <span
            className={isDirty ? "text-callout text-muted-foreground" : "inline-flex items-center gap-2 text-callout text-brand"}
            aria-live="polite"
          >
            {!isDirty && <CheckCircle2 className="size-5" strokeWidth={2} />}
            {working ? "Saving changes…" : isDirty ? "Unsaved changes" : message ?? "All changes saved"}
          </span>
          <Button type="submit" variant="brand" size="lg" className="px-7" disabled={working}>
            {working && <Loader2 className="animate-spin" />}
            {working ? "Saving…" : "Save brand kit"}
          </Button>
        </div>
      </header>

      {error && (
        <Alert variant="danger">
          <div>
            <AlertTitle>Could not save your brand kit</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </div>
        </Alert>
      )}

      <div className="flex flex-col items-stretch gap-6 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-4 md:p-5">
            <div>
              <h2 className="text-h3 text-foreground">Brand identity</h2>
            </div>

            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Label htmlFor="brand-name">Business Name</Label>
                  <Input
                    id="brand-name"
                    value={businessName}
                    onChange={(event) => setBusinessName(event.target.value)}
                    maxLength={80}
                    placeholder="Glow Studio"
                    required
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="brand-tagline">
                    Tagline <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="brand-tagline"
                    value={tagline}
                    onChange={(event) => setTagline(event.target.value)}
                    maxLength={120}
                    placeholder="Helping you glow all day"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="w-full shrink-0 sm:w-[256px]">
                <BrandLogoUpload
                  assetId={logoAssetId}
                  previewUrl={logoUrl}
                  onChange={(id, url) => {
                    setLogoAssetId(id);
                    setLogoUrl(url);
                  }}
                />
              </div>
              <p className="min-w-0 flex-1 text-caption text-muted-foreground">
                Use a PNG, JPG, SVG, or WebP logo with a transparent background, minimum 400 × 400 px.
                <span className="mt-1 block">Maximum file size: 5 MB.</span>
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-h3 text-foreground">Brand colors</h2>
              </div>
              <span className="inline-flex items-center gap-2 text-callout text-foreground">
                <Palette className="size-5 text-muted-foreground" strokeWidth={1.75} />
                Extracted from logo
              </span>
            </div>

            <div className="flex flex-col gap-3 md:flex-row">
              {[
                {
                  id: "primary-color",
                  label: "Primary",
                  value: primaryColor,
                  setValue: setPrimaryColor,
                  fallback: "var(--color-primary-800)",
                  pickerFallback: DEFAULT_PRIMARY_HEX,
                },
                {
                  id: "secondary-color",
                  label: "Secondary",
                  value: secondaryColor,
                  setValue: setSecondaryColor,
                  fallback: "var(--color-primary-500)",
                  pickerFallback: DEFAULT_SECONDARY_HEX,
                },
                {
                  id: "light-color",
                  label: "Light shade",
                  value: lightColor,
                  setValue: setLightColor,
                  fallback: "var(--color-primary-300)",
                  pickerFallback: DEFAULT_LIGHT_HEX,
                },
              ].map((color) => (
                <div
                  key={color.id}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-[20px] border border-border bg-background p-3 transition-colors focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand/15"
                >
                  <label
                    className="relative size-16 shrink-0 cursor-pointer overflow-hidden rounded-[14px] border border-black/5"
                    style={{ backgroundColor: colorValue(color.value, color.fallback) }}
                    aria-label={`Pick ${color.label.toLowerCase()} color`}
                  >
                    <input
                      type="color"
                      value={colorValue(color.value, color.pickerFallback)}
                      onChange={(event) => color.setValue(event.target.value.toUpperCase())}
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                  </label>
                  <label htmlFor={color.id} className="flex min-w-0 flex-1 cursor-text flex-col gap-1">
                    <span className="text-callout text-muted-foreground">{color.label}</span>
                    <input
                      id={color.id}
                      value={color.value}
                      onChange={(event) => color.setValue(event.target.value.toUpperCase())}
                      placeholder={color.pickerFallback}
                      maxLength={7}
                      className="tabular min-w-0 bg-transparent text-[18px] font-medium uppercase text-foreground outline-none placeholder:text-muted-foreground/60"
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-4 md:p-5">
            <div>
              <h2 className="text-h3 text-foreground">Typography style</h2>
            </div>
            <div className="flex flex-col gap-3 md:flex-row">
              {FONT_OPTIONS.map((option) => {
                const selected = fontFamily === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFontFamily(option.value)}
                    className={`flex min-h-[128px] min-w-0 flex-1 items-center gap-4 rounded-[20px] border p-4 text-left outline-none transition-[border-color,box-shadow,background-color] focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-brand bg-info-tint shadow-1" : "border-border bg-background hover:bg-surface"}`}
                  >
                    <span className="text-[56px] leading-none text-foreground" style={{ fontFamily: option.value }}>
                      Aa
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="text-callout text-muted-foreground">{option.label}</span>
                      <span className="text-[18px] text-foreground" style={{ fontFamily: option.value }}>
                        {option.description}
                      </span>
                      {selected && <span className="inline-flex items-center gap-1 text-caption text-brand"><Check className="size-3.5" />Selected</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-4 md:p-5">
            <div>
              <h2 className="text-h3 text-foreground">Default contact details</h2>
              <p className="mt-1 text-small text-muted-foreground">
                Automatically placed in the footer of generated flyers when Brand Kit is active.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor="brand-phone">Phone / WhatsApp</Label>
                <Input id="brand-phone" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+234 803 456 7890" required />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor="brand-instagram">Instagram / Social handle</Label>
                <Input id="brand-instagram" value={instagramHandle} onChange={(event) => setInstagramHandle(event.target.value)} placeholder="@glowstudio.ng" />
              </div>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor="brand-address">Address</Label>
                <Input id="brand-address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={140} placeholder="Lekki Phase 1, Lagos" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor="brand-website">Website</Label>
                <Input id="brand-website" value={website} onChange={(event) => setWebsite(event.target.value)} maxLength={120} placeholder="glowstudio.ng" />
              </div>
            </div>
          </section>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-4 rounded-[24px] bg-surface p-4 shadow-1 xl:sticky xl:top-24 xl:w-[464px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-h3 text-foreground">Live Brand Preview</h2>
            <span className="inline-flex items-center gap-2 text-callout text-muted-foreground">
              <Sparkles className="size-5" strokeWidth={1.75} />
              Auto-applied
            </span>
          </div>

          <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] border-4 border-background bg-background shadow-2">
            <Image
              src={LEGACY_BRAND_SHOWCASE.previewSrc}
              alt="Live preview of Mystique World Anniversary Sales branded flyer"
              fill
              priority
              sizes="(max-width: 1279px) 100vw, 420px"
              className="object-contain"
            />
            <span className="pointer-events-none absolute inset-0 rounded-[24px] ring-1 ring-black/10" />
          </div>

          <div className="flex items-center gap-3 rounded-full border border-border bg-background px-4 py-3">
            <ImageIcon className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate text-callout text-foreground">Mystique-World-Anniversary-Sales.png</span>
            <span className="shrink-0 border-l border-border pl-3 text-caption text-muted-foreground">1080 × 1350 px</span>
          </div>

        </aside>
      </div>
    </form>
  );
}
