import { BrandProfile } from "@/components/sharpflyer/brand-profile";
import { createSupabaseSignedDownloadUrl } from "@/server/storage/supabase";
import { getAccountData } from "@/server/account";

export default async function BrandProfilePage() {
  const accountRes = await getAccountData();
  if (!accountRes.ok) return <div className="mx-auto max-w-[720px] px-5 py-8 text-body text-danger-text">{accountRes.error.message}</div>;
  const { brand } = accountRes.value;
  let logoUrl: string | null = null;
  if (brand?.logo_asset_id) {
    const signed = await createSupabaseSignedDownloadUrl(accountRes.value.profile.id, brand.logo_asset_id);
    if (signed.ok) logoUrl = signed.value.url;
  }
  return <BrandProfile initialBrand={brand} initialLogoUrl={logoUrl} />;
}
