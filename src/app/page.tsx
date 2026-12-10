import { AppShell } from "@/components/sharpflyer/app-shell";
import { ReturningUserHome } from "@/components/sharpflyer/returning-home";
import { STARTER_FREE_CREDITS } from "@/config/pricing";
import { getAccountData } from "@/server/account";
import { requireUser } from "@/server/auth";
import { getBalance } from "@/server/credits";
import { listUserFlyers } from "@/server/flyers";
import { listTemplates } from "@/server/templates";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [authRes, templatesRes] = await Promise.all([
    requireUser(),
    listTemplates(),
  ]);

  const templates = templatesRes.ok ? templatesRes.value : [];

  if (authRes.ok) {
    const [balanceRes, accountRes, flyersRes] = await Promise.all([
      getBalance(authRes.value.user.id),
      getAccountData(),
      listUserFlyers(),
    ]);
    const initialBalance = balanceRes.ok ? balanceRes.value : 0;
    const accountName =
      (accountRes.ok ? accountRes.value.brand?.business_name : null) ??
      authRes.value.profile.business_name_default ??
      null;
    const flyers = flyersRes.ok ? flyersRes.value : [];

    return (
      <AppShell
        initialBalance={initialBalance}
        userEmail={authRes.value.user.email}
        accountName={accountName}
        initialTheme={authRes.value.profile.theme_preference}
        isAuthenticated
      >
        <ReturningUserHome flyers={flyers} templates={templates} isAuthenticated />
      </AppShell>
    );
  }

  return (
    <AppShell
      initialBalance={STARTER_FREE_CREDITS}
      userEmail=""
      accountName={null}
      isAuthenticated={false}
    >
      <ReturningUserHome flyers={[]} templates={templates} isAuthenticated={false} />
    </AppShell>
  );
}
