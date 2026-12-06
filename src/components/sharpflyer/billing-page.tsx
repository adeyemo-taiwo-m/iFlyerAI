"use client";

import * as React from "react";
import {
  Check,
  CircleAlert,
  CreditCard,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
} from "lucide-react";

import { cancelSubscriptionAction, getPaymentStatusAction, startCheckoutAction } from "@/app/actions/billing";
import { CREDIT_PACKS, SUBSCRIPTION_PLANS } from "@/config/pricing";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { formatNaira } from "@/lib/money";
import type { BillingOverview } from "@/server/billing";
import type { PaymentRow } from "@/types/database";
import { cn } from "@/lib/utils";

function paymentLabel(payment: PaymentRow): string {
  return payment.product_type === "credit_pack"
    ? `${payment.credits} credits purchased`
    : `${payment.product_id} plan`;
}

function paymentType(payment: PaymentRow): string {
  return payment.product_type === "credit_pack" ? "Purchase" : "Subscription";
}

function statusLabel(status: PaymentRow["status"]): string {
  return status === "succeeded"
    ? "Completed"
    : status === "pending"
      ? "Pending"
      : status === "abandoned"
        ? "Abandoned"
        : "Failed";
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function packDescription(id: string): string {
  if (id === "pack-10") return "Best for occasional promos";
  if (id === "pack-25") return "Best for active brands";
  return "Built for high-volume campaigns";
}

export function BillingPage({
  overview,
  paymentReference,
}: {
  overview: BillingOverview;
  paymentReference?: string;
}) {
  const plansRef = React.useRef<HTMLElement>(null);
  const [workingProduct, setWorkingProduct] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = React.useState(paymentReference ? "Checking payment status…" : null);
  const [cancelWorking, setCancelWorking] = React.useState(false);
  const [cancelled, setCancelled] = React.useState(false);
  const [showPlans, setShowPlans] = React.useState(false);
  const [autoBuy, setAutoBuy] = React.useState(true);
  const [paymentMethodMessage, setPaymentMethodMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!paymentReference) return;
    let cancelledPolling = false;
    let attempts = 0;
    const poll = async () => {
      const result = await getPaymentStatusAction(paymentReference);
      if (cancelledPolling) return;
      attempts += 1;
      if (!result.ok) {
        setPendingMessage(null);
        setError(result.error.message);
        return;
      }
      if (result.value.status === "pending") {
        if (attempts < 15) window.setTimeout(poll, 2000);
        else setPendingMessage("Payment is still pending. You can leave this page; we’ll update your balance when Paystack confirms it.");
        return;
      }
      setPendingMessage(null);
      if (result.value.status !== "succeeded") setError(result.value.failure_reason ?? "Payment did not go through. Try again.");
      else window.location.reload();
    };
    void poll();
    return () => {
      cancelledPolling = true;
    };
  }, [paymentReference]);

  async function handleCheckout(productType: "credit_pack" | "subscription", productId: string) {
    setError(null);
    setWorkingProduct(productId);
    const result = await startCheckoutAction({ productType, productId });
    if (!result.ok) {
      setWorkingProduct(null);
      setError(result.error.message);
      return;
    }
    window.location.assign(result.value.checkoutUrl);
  }

  async function handleCancel() {
    if (!window.confirm("Cancel your current subscription? You will keep access until the provider confirms cancellation.")) return;
    setCancelWorking(true);
    setError(null);
    const result = await cancelSubscriptionAction();
    setCancelWorking(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setCancelled(true);
  }

  function viewPlans() {
    setShowPlans(true);
    window.requestAnimationFrame(() => plansRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const subscription = overview.subscription;
  const subscriptionActive = Boolean(
    subscription && ["active", "past_due", "grace"].includes(subscription.status) && !cancelled,
  );
  const currentPlan = subscription ? SUBSCRIPTION_PLANS.find((plan) => plan.id === subscription.plan_id) : null;
  const currentPlanLabel = currentPlan?.name ?? subscription?.plan_id ?? "Pay-As-You-Go";

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">Billing</h1>
        <p className="text-body-lg text-muted-foreground">
          Manage your credits, payment method, and billing history.
        </p>
      </div>

      {pendingMessage && (
        <Alert className="mt-8">
          <Loader2 className="size-5 animate-spin" />
          <div>
            <AlertTitle>Payment pending</AlertTitle>
            <AlertDescription>{pendingMessage}</AlertDescription>
          </div>
        </Alert>
      )}
      {error && (
        <Alert variant="danger" className="mt-8">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <div>
            <AlertTitle>Payment did not go through</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </div>
        </Alert>
      )}
      {subscription?.status === "grace" && !cancelled && (
        <Alert variant="danger" className="mt-8">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <div>
            <AlertTitle>Renewal didn&apos;t go through</AlertTitle>
            <AlertDescription>
              Your plan is in a grace period. Update your payment method or choose a new plan before access is downgraded.
            </AlertDescription>
          </div>
        </Alert>
      )}

      <section className="mt-10 flex flex-col gap-5 lg:flex-row" aria-label="Billing summary">
        <SummaryCard label="Available credits" className="lg:flex-[0.95]">
          <div className="flex items-end gap-4">
            <span className="text-[58px] font-normal leading-none tracking-[-0.04em] text-foreground tabular">{overview.balance}</span>
            <span className="pb-1 text-[18px] text-muted-foreground">credits remaining</span>
          </div>
          <div className="mt-5 border-t border-border pt-4 text-[16px] text-muted-foreground">1 credit = 1 flyer export</div>
        </SummaryCard>

        <SummaryCard label="Current plan">
          <div className="flex min-h-[120px] flex-col justify-between gap-5">
            <p className="text-[30px] leading-tight tracking-[-0.025em] text-foreground">{subscriptionActive ? currentPlanLabel : "Pay-As-You-Go"}</p>
            <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
              <span className="text-[16px] text-muted-foreground">
                {subscriptionActive ? `${subscription?.monthly_credits} credits every month` : "Credits never expire"}
              </span>
              {!subscriptionActive && (
                <Button type="button" variant="brand" size="md" onClick={viewPlans}>
                  View plans
                </Button>
              )}
            </div>
          </div>
        </SummaryCard>

        <SummaryCard label="Payment method">
          <div className="flex min-h-[120px] flex-col justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="relative flex size-10 shrink-0 items-center">
                <span className="absolute left-0 size-8 rounded-full bg-danger" />
                <span className="absolute left-4 size-8 rounded-full bg-warning" />
              </span>
              <span className="text-[24px] text-foreground">Paystack checkout</span>
              <ShieldCheck className="ml-auto size-5 shrink-0 text-success" aria-label="Secure payment" />
            </div>
            <div className="flex flex-col gap-4 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[14px] text-muted-foreground">Payment details are managed securely at checkout.</span>
                <Button
                  type="button"
                  variant="brand"
                  size="md"
                  className="shrink-0"
                  onClick={() => setPaymentMethodMessage("Choose a credit pack below to securely update your payment method with Paystack.")}
                >
                  Update
                </Button>
              </div>
              <div className="flex items-center gap-3">
                <Switch checked={autoBuy} onCheckedChange={setAutoBuy} aria-label="Automatically buy credits" />
                <span className="text-[13px] text-muted-foreground">
                  {autoBuy ? "Automatically buys 20 credits when balance drops below 3" : "Automatic credit top-ups are off"}
                </span>
              </div>
            </div>
          </div>
        </SummaryCard>
      </section>

      {paymentMethodMessage && (
        <p className="mt-4 rounded-xl bg-info-tint px-4 py-3 text-small text-foreground" role="status">
          {paymentMethodMessage}
        </p>
      )}

      <section className="mt-10 rounded-[28px] border border-border bg-background p-5 md:p-8" aria-labelledby="packs-heading">
        <h2 id="packs-heading" className="text-h3 text-foreground">Choose a credit pack</h2>
        <div className="mt-6 flex flex-wrap gap-5">
          {CREDIT_PACKS.map((pack, index) => {
            const isPopular = index === 1;
            const working = workingProduct === pack.id;
            return (
              <article
                key={pack.id}
                className={cn(
                  "relative flex min-w-0 basis-full flex-1 flex-col rounded-[20px] border p-5 md:p-6 lg:basis-[calc(33.333%-0.85rem)]",
                  isPopular ? "border-brand bg-info-tint" : "border-border bg-background",
                )}
              >
                {isPopular && (
                  <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand px-5 py-2 text-[14px] text-brand-foreground">
                    Most popular
                  </span>
                )}
                <div className="flex min-h-[170px] flex-col items-center justify-center text-center">
                  <ImageIcon className={cn("size-14", isPopular ? "text-brand" : "text-muted-foreground")} strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="mt-5 text-[20px] font-medium text-foreground">{pack.name}</h3>
                  <p className="mt-1 text-[15px] text-muted-foreground">{packDescription(pack.id)}</p>
                  <p className="mt-5 text-[28px] font-semibold text-foreground tabular">{pack.credits} Credits</p>
                </div>
                <div className="mt-5 border-t border-border pt-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[23px] font-medium text-foreground tabular">{formatNaira(pack.priceKobo)}</span>
                    <span className="text-[14px] text-muted-foreground">{formatNaira(Math.round(pack.priceKobo / pack.credits))} / credit</span>
                  </div>
                  <Button
                    type="button"
                    variant={isPopular ? "brand" : "default"}
                    size="lg"
                    className="mt-5 w-full"
                    onClick={() => void handleCheckout("credit_pack", pack.id)}
                    disabled={workingProduct !== null}
                  >
                    {working && <Loader2 className="animate-spin" />}
                    {working ? "Opening checkout…" : isPopular ? `Buy ${pack.credits} credits` : "Buy now"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {showPlans && (
        <section ref={plansRef} className="mt-10 scroll-mt-8 rounded-[28px] border border-border bg-background p-5 md:p-8" aria-labelledby="plans-heading">
          <div className="flex flex-col gap-1">
            <h2 id="plans-heading" className="text-h3 text-foreground">Monthly plans</h2>
            <p className="text-small text-muted-foreground">Choose a recurring allowance when your business exports every month.</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-5">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isCurrent = subscriptionActive && subscription?.plan_id === plan.id;
              const working = workingProduct === plan.id;
              return (
                <article key={plan.id} className={cn("flex min-w-0 basis-full flex-1 flex-col gap-5 rounded-[20px] border p-5 md:p-6 lg:basis-[calc(50%-0.625rem)]", isCurrent ? "border-brand bg-info-tint" : "border-border") }>
                  <div>
                    <h3 className="text-[20px] font-medium text-foreground">{plan.name}</h3>
                    <p className="mt-1 text-small text-muted-foreground">{plan.monthlyCredits} credits every month.</p>
                  </div>
                  <ul className="flex flex-col gap-2 text-small text-muted-foreground">
                    {plan.features.map((feature) => <li key={feature} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{feature}</li>)}
                  </ul>
                  <div className="mt-auto flex items-end justify-between gap-3">
                    <span className="text-price tabular text-foreground">{formatNaira(plan.priceMonthlyKobo)}<span className="text-small font-normal text-muted-foreground"> / month</span></span>
                    <Button type="button" variant={isCurrent ? "secondary" : "brand"} onClick={() => void handleCheckout("subscription", plan.id)} disabled={workingProduct !== null || Boolean(subscriptionActive)}>
                      {working && <Loader2 className="animate-spin" />}
                      {isCurrent ? "Current plan" : subscriptionActive ? "Unavailable" : "Choose plan"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
          {subscriptionActive && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
              <p className="text-small text-muted-foreground">Canceling keeps your plan active until the provider confirms the change.</p>
              <Button variant="secondary" onClick={() => void handleCancel()} disabled={cancelWorking}>
                {cancelWorking && <Loader2 className="animate-spin" />}
                Cancel subscription
              </Button>
            </div>
          )}
        </section>
      )}

      {!showPlans && (
        <button type="button" onClick={viewPlans} className="mt-5 self-end text-small text-brand-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          View monthly plans
        </button>
      )}

      <section className="mt-10 rounded-[28px] border border-border bg-background p-5 md:p-8" aria-labelledby="history-heading">
        <div className="flex flex-col gap-1">
          <h2 id="history-heading" className="text-h3 text-foreground">Billing &amp; Credit History</h2>
          <p className="text-small text-muted-foreground">A record of your purchases and credit activity.</p>
        </div>
        {overview.payments.length === 0 ? (
          <p className="mt-6 rounded-[20px] bg-surface p-5 text-small text-muted-foreground">No billing activity yet.</p>
        ) : (
          <div className="mt-6 overflow-hidden rounded-[20px] border border-border">
            <div className="overflow-x-auto">
              <table className="min-w-[900px] w-full text-small">
                <thead>
                  <tr className="bg-surface text-left text-caption text-muted-foreground">
                    <th className="px-5 py-4 font-medium">Date</th>
                    <th className="px-5 py-4 font-medium">Description</th>
                    <th className="px-5 py-4 font-medium">Type</th>
                    <th className="px-5 py-4 font-medium">Change</th>
                    <th className="px-5 py-4 font-medium">Amount</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4 font-medium">Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.payments.map((payment) => (
                    <tr key={payment.id} className="border-t border-border text-muted-foreground">
                      <td className="whitespace-nowrap px-5 py-5">{formatDate(payment.created_at)}</td>
                      <td className="whitespace-nowrap px-5 py-5 text-foreground">{paymentLabel(payment)}</td>
                      <td className="whitespace-nowrap px-5 py-5">{paymentType(payment)}</td>
                      <td className="whitespace-nowrap px-5 py-5 tabular">{payment.status === "succeeded" ? `+${payment.credits} credits` : "—"}</td>
                      <td className="whitespace-nowrap px-5 py-5 tabular text-foreground">{formatNaira(payment.amount_kobo)}</td>
                      <td className="whitespace-nowrap px-5 py-5">{statusLabel(payment.status)}</td>
                      <td className="whitespace-nowrap px-5 py-5">—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <div className="mt-6 flex items-center gap-2 text-caption text-muted-foreground">
        <CreditCard className="size-4" />
        <span>Payments are handled securely by Paystack. Credits are added only after server-side confirmation.</span>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-1 flex-col rounded-[28px] bg-surface p-3", className)}>
      <h2 className="px-4 pb-3 pt-2 text-[16px] text-muted-foreground">{label}</h2>
      <div className="flex flex-1 flex-col justify-center rounded-[22px] bg-background p-5 md:p-6">{children}</div>
    </section>
  );
}
