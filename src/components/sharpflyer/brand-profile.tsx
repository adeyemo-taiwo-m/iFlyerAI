"use client";

import * as React from "react";
import Image from "next/image";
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

function isHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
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
  const [primaryColor, setPrimaryColor] = React.useState(initialBrand?.primary_color ?? "");
  const [secondaryColor, setSecondaryColor] = React.useState(initialBrand?.secondary_color ?? "");
  const [fontFamily, setFontFamily] = React.useState<FontFamily>(initialBrand?.font_family ?? "Inter");
  const [savedValues, setSavedValues] = React.useState(() => ({
    businessName: initialBrand?.business_name ?? "",
    tagline: initialBrand?.tagline ?? "",
    phone: initialBrand?.phone_e164 ?? "",
    instagramHandle: initialBrand?.instagram_handle ?? "",
    address: initialBrand?.address ?? "",
    website: initialBrand?.website ?? "",
    logoAssetId: initialBrand?.logo_asset_id ?? null,
    primaryColor: initialBrand?.primary_color ?? "",
    secondaryColor: initialBrand?.secondary_color ?? "",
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
      fontFamily,
    }),
    [
      address,
      businessName,
      fontFamily,
      instagramHandle,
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

  const previewPrimary = colorValue(primaryColor, "var(--color-primary-800)");
  const previewSecondary = colorValue(secondaryColor, "var(--color-primary-500)");
  const previewLight = colorValue(secondaryColor, "var(--color-primary-300)");

  return (
    <form onSubmit={save} className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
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
          <Button type="submit" variant="brand" size="lg" className="px-7" disabled={working || !isDirty}>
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
          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-5 md:p-6">
            <div>
              <h2 className="text-h3 text-foreground">Brand identity</h2>
              <p className="mt-1 text-small text-muted-foreground">
                Keep your core identity ready for every new design.
              </p>
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
              <div className="w-full shrink-0 lg:w-[190px]">
                <BrandLogoUpload
                  assetId={logoAssetId}
                  previewUrl={logoUrl}
                  onChange={(id, url) => {
                    setLogoAssetId(id);
                    setLogoUrl(url);
                  }}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row">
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
                <div className="flex min-w-0 flex-1 flex-col gap-2">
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

            <p className="-mt-2 text-caption text-muted-foreground">
              Use a PNG, JPG, SVG, or WebP logo with a transparent background, minimum 400 × 400 px.
            </p>
          </section>

          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-h3 text-foreground">Brand colors</h2>
                <p className="mt-1 text-small text-muted-foreground">Use your saved colors consistently across every flyer.</p>
              </div>
              <span className="inline-flex items-center gap-2 text-callout text-foreground">
                <Palette className="size-5 text-muted-foreground" strokeWidth={1.75} />
                Extracted from logo
              </span>
            </div>

            <div className="flex flex-col gap-3 md:flex-row">
              {[
                { id: "primary-color", label: "Primary", value: primaryColor, setValue: setPrimaryColor, fallback: "var(--color-primary-800)" },
                { id: "secondary-color", label: "Secondary", value: secondaryColor, setValue: setSecondaryColor, fallback: "var(--color-primary-500)" },
                { id: "light-color", label: "Light shade", value: secondaryColor, setValue: setSecondaryColor, fallback: "var(--color-primary-300)" },
              ].map((color) => (
                <label key={color.id} htmlFor={color.id} className="flex min-w-0 flex-1 cursor-text items-center gap-3 rounded-[20px] border border-border bg-background p-3 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-primary-200">
                  <span className="size-16 shrink-0 rounded-[14px] border border-black/5" style={{ backgroundColor: colorValue(color.value, color.fallback) }} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-callout text-muted-foreground">{color.label}</span>
                    <input
                      id={color.id}
                      value={color.value}
                      onChange={(event) => color.setValue(event.target.value)}
                      placeholder="Six-digit hex value"
                      maxLength={7}
                      className="min-w-0 bg-transparent text-[18px] font-medium text-foreground outline-none placeholder:text-muted-foreground/60"
                    />
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-5 md:p-6">
            <div>
              <h2 className="text-h3 text-foreground">Typography style</h2>
              <p className="mt-1 text-small text-muted-foreground">Choose the type personality AI should use in your designs.</p>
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

          <section className="flex flex-col gap-5 rounded-[20px] border border-border bg-background p-5 md:p-6">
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

        <aside className="flex w-full shrink-0 flex-col gap-4 rounded-[24px] bg-surface p-5 shadow-1 xl:sticky xl:top-24 xl:w-[420px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-h3 text-foreground">Live Brand Preview</h2>
            <span className="inline-flex items-center gap-2 text-callout text-muted-foreground">
              <Sparkles className="size-5" strokeWidth={1.75} />
              Auto-applied
            </span>
          </div>

          <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] border-4 border-background bg-background shadow-2">
            <Image
              src="/flyers-images/brand-flyer.png"
              alt="Live preview of a branded promotional flyer"
              fill
              priority
              sizes="(max-width: 1279px) 100vw, 420px"
              className="object-cover"
            />
            <span className="pointer-events-none absolute inset-0 rounded-[24px] ring-1 ring-black/10" />
          </div>

          <div className="flex items-center gap-3 rounded-full border border-border bg-background px-4 py-3">
            <ImageIcon className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate text-callout text-foreground">Weekend-Skincare-Flash-Sale.png</span>
            <span className="shrink-0 border-l border-border pl-3 text-caption text-muted-foreground">1080 × 1350 px</span>
          </div>

          <div className="flex items-center gap-2 text-caption text-muted-foreground">
            <span className="size-3 rounded-full" style={{ backgroundColor: previewPrimary }} />
            <span className="size-3 rounded-full" style={{ backgroundColor: previewSecondary }} />
            <span className="size-3 rounded-full" style={{ backgroundColor: previewLight }} />
            <span className="ml-1">{businessName.trim() || "Your brand"} styling applied</span>
          </div>
        </aside>
      </div>
    </form>
  );
}
