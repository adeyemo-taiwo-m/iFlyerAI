import { redirect } from "next/navigation";

import { AppShell } from "@/components/sharpflyer/app-shell";
import { getAccountData } from "@/server/account";
import { requireUser } from "@/server/auth";
import { getBalance } from "@/server/credits";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const authRes = await requireUser();
  if (!authRes.ok) {
    redirect("/auth");
  }

  const [balanceRes, accountRes] = await Promise.all([
    getBalance(authRes.value.user.id),
    getAccountData(),
  ]);
  const initialBalance = balanceRes.ok ? balanceRes.value : 0;
  const accountName =
    (accountRes.ok ? accountRes.value.brand?.business_name : null) ??
    authRes.value.profile.business_name_default ??
    null;

  return (
    <AppShell
      initialBalance={initialBalance}
      userEmail={authRes.value.user.email}
      accountName={accountName}
      initialTheme={authRes.value.profile.theme_preference}
      needsOnboarding={authRes.value.profile.onboarding_state === "not_started"}
    >
      {children}
    </AppShell>
  );
}
