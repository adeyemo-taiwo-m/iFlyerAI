"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CreditCard,
  Files,
  Home,
  Images,
  LayoutTemplate,
  LogIn,
  LogOut,
  Palette,
  Plus,
  Settings,
  Sparkles,
} from "lucide-react";

import { updateThemeAction } from "@/app/actions/account";
import { signOutAction } from "@/app/actions/flyers";
import { CreditBadge } from "@/components/sharpflyer/credit-badge";
import { IFlyerAILogo } from "@/components/sharpflyer/logo";
import { ThemeToggle } from "@/components/sharpflyer/theme-toggle";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import {
  applyThemeChoice,
  readStoredThemeChoice,
  resolveTheme,
  type ThemeChoice,
} from "@/lib/theme";

export type AutoSaveStatus = "idle" | "saving" | "saved";

type AppShellContextValue = {
  creditBalance: number;
  setCreditBalance: React.Dispatch<React.SetStateAction<number>>;
  autoSaveStatus: AutoSaveStatus;
  setAutoSaveStatus: React.Dispatch<React.SetStateAction<AutoSaveStatus>>;
  creditSheetOpen: boolean;
  setCreditSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  openCreditSheet: () => void;
  themePreference: ThemeChoice;
  setThemePreference: React.Dispatch<React.SetStateAction<ThemeChoice>>;
  resolvedTheme: "light" | "dark";
  toggleTheme: () => void;
};

const AppShellContext = React.createContext<AppShellContextValue | null>(null);

export function useAppShell() {
  const ctx = React.useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell must be used inside AppShell");
  }
  return ctx;
}

const MOBILE_TABS = [
  { href: "/app", label: "Home", icon: Home, matchExact: true },
  { href: "/app/templates", label: "Templates", icon: LayoutTemplate, matchExact: false },
  { href: "/app/create", label: "Create", icon: Plus, matchExact: false },
  { href: "/app/flyers", label: "My flyers", icon: Files, matchExact: false },
  { href: "/app/settings", label: "Account", icon: Settings, matchExact: false },
] as const;

const DESKTOP_NAV = [
  { href: "/app", label: "Home", icon: Home, matchExact: true },
  { href: "/app/templates", label: "Templates", icon: LayoutTemplate, matchExact: false },
  { href: "/app/create", label: "Create", icon: Sparkles, matchExact: false },
  { href: "/app/flyers", label: "My flyers", icon: Images, matchExact: false },
  { href: "/app/brand", label: "Brand", icon: Palette, matchExact: false },
  { href: "/app/billing", label: "Billing", icon: CreditCard, matchExact: false },
] as const;

function resolvePageTitle(pathname: string): {
  title: string;
  backHref?: string;
  isEditor: boolean;
} {
  if (pathname === "/app/create/ai") {
    return { title: "Create with AI", backHref: "/app/templates", isEditor: false };
  }
  if (pathname.startsWith("/app/create/")) {
    return { title: "Edit flyer", backHref: "/app/templates", isEditor: true };
  }
  if (pathname === "/app/create") {
    return { title: "Create", isEditor: false };
  }
  if (pathname.startsWith("/app/templates/")) {
    return { title: "Design details", backHref: "/app/templates", isEditor: false };
  }
  if (pathname.startsWith("/app/templates")) {
    return { title: "Templates", isEditor: false };
  }
  if (pathname.startsWith("/app/flyers")) {
    return { title: "", isEditor: false };
  }
  if (pathname.startsWith("/app/brand")) {
    return { title: "", backHref: "/app/settings", isEditor: false };
  }
  if (pathname.startsWith("/app/billing")) {
    return { title: "", isEditor: false };
  }
  if (pathname.startsWith("/app/settings")) {
    return { title: "Account", isEditor: false };
  }
  return { title: "Home", isEditor: false };
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SF";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

export function AppShell({
  initialBalance,
  userEmail,
  accountName,
  initialTheme = "system",
  needsOnboarding = false,
  isAuthenticated = true,
  children,
}: {
  initialBalance: number;
  userEmail: string;
  accountName?: string | null;
  initialTheme?: ThemeChoice;
  needsOnboarding?: boolean;
  isAuthenticated?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/app";
  const router = useRouter();
  const [creditBalance, setCreditBalance] = React.useState(initialBalance);
  const [autoSaveStatus, setAutoSaveStatus] = React.useState<AutoSaveStatus>("idle");
  const [creditSheetOpen, setCreditSheetOpen] = React.useState(false);
  const [themePreference, setThemePreference] = React.useState<ThemeChoice>(initialTheme);
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark">(
    initialTheme === "dark" ? "dark" : "light",
  );
  const themeHydratedRef = React.useRef(false);

  React.useEffect(() => {
    if (!themeHydratedRef.current) {
      themeHydratedRef.current = true;
      const stored = readStoredThemeChoice();
      const effectiveChoice: ThemeChoice =
        initialTheme === "light" || initialTheme === "dark"
          ? initialTheme
          : stored ?? initialTheme;

      setThemePreference(effectiveChoice);
      setResolvedTheme(applyThemeChoice(effectiveChoice, effectiveChoice !== "system"));
      return;
    }

    setResolvedTheme(applyThemeChoice(themePreference, true));
  }, [themePreference, initialTheme]);

  React.useEffect(() => {
    if (themePreference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => setResolvedTheme(applyThemeChoice("system", false));
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [themePreference]);

  const toggleTheme = React.useCallback(() => {
    const currentlyDark =
      typeof document !== "undefined"
        ? document.documentElement.classList.contains("dark")
        : resolveTheme(themePreference) === "dark";
    const nextTheme: ThemeChoice = currentlyDark ? "light" : "dark";
    setThemePreference(nextTheme);
    setResolvedTheme(applyThemeChoice(nextTheme, true));
    if (isAuthenticated) {
      void updateThemeAction(nextTheme);
    }
  }, [isAuthenticated, themePreference]);

  React.useEffect(() => {
    if (needsOnboarding && pathname !== "/app/onboarding") {
      router.replace("/app/onboarding");
    }
  }, [needsOnboarding, pathname, router]);

  const { title, backHref, isEditor } = resolvePageTitle(pathname);
  const displayName = accountName?.trim() || userEmail.split("@")[0] || "Account";
  const initials = getInitials(displayName);
  const isHomeRoute = pathname === "/" || pathname === "/app";

  const openCreditSheet = React.useCallback(() => {
    setCreditSheetOpen(true);
  }, []);

  return (
    <AppShellContext.Provider
      value={{
        creditBalance,
        setCreditBalance,
        autoSaveStatus,
        setAutoSaveStatus,
        creditSheetOpen,
        setCreditSheetOpen,
        openCreditSheet,
        themePreference,
        setThemePreference,
        resolvedTheme,
        toggleTheme,
      }}
    >
      {needsOnboarding && pathname !== "/app/onboarding" ? (
        <div className="flex min-h-dvh items-center justify-center bg-background px-5 text-center">
          <p className="text-body text-muted-foreground">Let’s get your Brand Kit ready first…</p>
        </div>
      ) : pathname === "/app/onboarding" ? (
        <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
          <Toaster />
          <main className="flex min-h-dvh flex-1 flex-col">{children}</main>
        </div>
      ) : isEditor ? (
        <div className="flex min-h-dvh w-full flex-col bg-result-canvas text-foreground">
          <Toaster />
          <main className="flex min-h-dvh flex-1 flex-col">{children}</main>
        </div>
      ) : (
      <div className="flex min-h-dvh w-full flex-col bg-background text-foreground lg:flex-row lg:bg-sidebar-rail">
        <Toaster />

        {/* Desktop Fixed Sidebar (248px at lg+) */}
        <aside
          aria-label="Sidebar navigation"
          className="hidden w-[248px] shrink-0 flex-col justify-between bg-sidebar-rail p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh"
        >
          <div className="flex flex-col gap-10">
            <Link
              href="/app"
              className="inline-flex h-12 items-center rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <IFlyerAILogo
                size={26}
                variant="accent"
                wordmark="iflyer"
                wordmarkOnly
              />
            </Link>

            <nav aria-label="Primary" className="flex w-[216px] flex-col gap-2">
              {DESKTOP_NAV.map((item) => {
                const Icon = item.icon;
                const active = item.matchExact
                  ? pathname === item.href || (item.href === "/app" && pathname === "/")
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-[8px] p-2 text-[14px] leading-[1.25] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-nav-active font-semibold text-brand"
                        : "font-normal text-muted-foreground hover:bg-surface-2/60 hover:text-foreground",
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="h-6 w-[2px] shrink-0 rounded-full bg-brand"
                      />
                    )}
                    <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex h-14 w-full items-center justify-between gap-2 rounded-[10px] border border-border bg-background p-2">
            {isAuthenticated ? (
              <>
                <Link
                  href="/app/settings"
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-1 outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-nav-active text-[11px] font-semibold text-brand"
                  >
                    {initials}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[12px] font-medium leading-[1.25] text-foreground">
                      {displayName}
                    </span>
                    <span
                      className="truncate text-[10px] leading-[1.3] text-muted-foreground"
                      title={userEmail}
                    >
                      {userEmail}
                    </span>
                  </span>
                </Link>
                <form action={signOutAction}>
                  <button
                    type="submit"
                    aria-label="Sign out"
                    title="Sign out"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <LogOut className="size-4" strokeWidth={1.75} />
                  </button>
                </form>
              </>
            ) : (
              <Link
                href="/auth?next=%2Fapp"
                className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md p-1 outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-nav-active text-[11px] font-semibold text-brand"
                  >
                    SF
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[12px] font-medium leading-[1.25] text-foreground">
                      Sign in
                    </span>
                    <span className="truncate text-[10px] leading-[1.3] text-muted-foreground">
                      Save your flyers
                    </span>
                  </span>
                </span>
                <LogIn className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              </Link>
            )}
          </div>
        </aside>

        {/* Main Content Column */}
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col lg:mt-5 lg:mr-3 lg:overflow-hidden lg:rounded-t-[24px] lg:border lg:border-b-0 lg:border-border/60",
            "bg-home-hero",
          )}
        >
          {/* Top App Bar (56px mobile / 64px desktop) */}
          <header
            className={cn(
              "sticky top-0 z-10 flex shrink-0 px-5 lg:px-10",
              "bg-transparent",
            )}
          >
            <div className="relative flex h-14 w-full items-center justify-between gap-4 lg:h-14">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-bottom bg-brand/[0.12] [transform:scaleY(0.6)]"
              />
              <div className="flex min-w-0 items-center gap-3">
                {backHref ? (
                  <Link
                    href={backHref}
                    aria-label="Back"
                    className="inline-flex size-11 -ml-2 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ArrowLeft className="size-5" strokeWidth={1.75} />
                  </Link>
                ) : (
                  <Link
                    href="/app"
                    aria-label="iFlyerAI home"
                    className="inline-flex items-center lg:hidden"
                  >
                    <IFlyerAILogo size={24} showWordmark={false} variant="accent" />
                  </Link>
                )}
                <span className="truncate text-[16px] font-semibold leading-[1.25] text-foreground">
                  {title}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {/* Auto-save indicator slot for the editor */}
                {isEditor && autoSaveStatus !== "idle" && (
                  <span
                    data-testid="autosave-indicator"
                    aria-live="polite"
                    className="text-caption text-muted-foreground"
                  >
                    {autoSaveStatus === "saving" ? "Saving…" : "Saved"}
                  </span>
                )}
                {!isHomeRoute && (
                  <div className="flex items-center gap-2">
                    <ThemeToggle />
                    <CreditBadge
                      balance={creditBalance}
                      open={creditSheetOpen}
                      onOpenChange={setCreditSheetOpen}
                    />
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
            {children}
          </main>

          {/* Mobile Bottom Tab Bar (64px + safe-area) */}
          <nav
            aria-label="Bottom navigation"
            className="fixed inset-x-0 bottom-0 z-10 flex h-[calc(64px+env(safe-area-inset-bottom))] items-center justify-around border-t border-border bg-background pb-[env(safe-area-inset-bottom)] shadow-1 lg:hidden"
          >
            {MOBILE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.matchExact
                ? pathname === tab.href || (tab.href === "/app" && pathname === "/")
                : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-1 py-1.5 text-micro transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "text-brand font-semibold" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-6 shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                  <span className="text-[11px] leading-none">{tab.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      )}
    </AppShellContext.Provider>
  );
}
