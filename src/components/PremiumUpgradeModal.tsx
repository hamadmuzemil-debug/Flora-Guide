import React, { useEffect, useState } from "react";
import { X, Check, ExternalLink, RefreshCw, AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { useSubscription } from "../context/SubscriptionContext";
import { useAuth } from "../context/AuthContext";

const FEATURE_HEADLINES = {
  identify: "Today's free plant identifications are used up",
  doctor: "Today's free Plant Doctor diagnoses are used up",
  chat: "Today's free botanical chat messages are used up",
} as const;

export const PremiumUpgradeModal: React.FC = () => {
  const {
    isUpgradeModalOpen,
    closeUpgradeModal,
    upgradeTriggerFeature,
    isPremium,
    subscriptionProvider,
    subscriptionStatus,
    planName,
    trialEndsAtUtc,
    periodEndsAtUtc,
    whopConfigured,
    shopifyConfigured,
    shopifyCheckoutEnabled,
    manageUrl,
    cancelAtPeriodEnd,
    usage,
    limits,
    remaining,
    planAllowances,
    checkoutUrls,
    hasSubscriptionSession,
    refreshStatus,
    verifyWhopMembership,
    verifyShopifySubscription,
    clearSubscriptionSession,
  } = useSubscription();

  const { user, signInWithGoogle, isSigningIn } = useAuth();

  const [verifyProvider, setVerifyProvider] = useState<"whop" | "shopify">("whop");
  const [membershipId, setMembershipId] = useState("");
  const [shopifyId, setShopifyId] = useState("");
  const [email, setEmail] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [checkingGoogle, setCheckingGoogle] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifySuccess, setVerifySuccess] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user, email]);

  useEffect(() => {
    if (!isUpgradeModalOpen) {
      setVerifyError(null);
      setVerifySuccess(null);
    }
  }, [isUpgradeModalOpen]);

  if (!isUpgradeModalOpen) return null;

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setVerifySuccess(null);
    setVerifying(true);
    try {
      const result =
        verifyProvider === "shopify"
          ? await verifyShopifySubscription(email, shopifyId)
          : await verifyWhopMembership(membershipId, email);
      if (result.success) {
        setVerifySuccess(`Unlocked: ${result.planName || "Flora Guide Premium"}`);
        setMembershipId("");
        setShopifyId("");
      } else {
        setVerifyError(result.error || "Unable to verify membership.");
      }
    } finally {
      setVerifying(false);
    }
  };

  const formattedTrialEnd = trialEndsAtUtc
    ? new Date(trialEndsAtUtc).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const formattedPeriodEnd = periodEndsAtUtc
    ? new Date(periodEndsAtUtc).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const safeManageUrl =
    manageUrl && manageUrl.startsWith("https://") ? manageUrl : null;

  const handleRefreshGoogleMembership = async () => {
    setVerifyError(null);
    setVerifySuccess(null);
    setCheckingGoogle(true);
    try {
      if (!user) {
        await signInWithGoogle();
      }
      await refreshStatus(true);
    } catch (err: any) {
      setVerifyError(err?.message || "Google sign-in failed.");
    } finally {
      setCheckingGoogle(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="premium-modal-title"
    >
      <div className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-800 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-stone-200 dark:border-stone-800">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {isPremium
                ? `${planName} · ${subscriptionStatus === "trialing" ? "Trial Active" : "Active"}`
                : "Flora Guide Premium · Powered by Whop"}
            </p>
            <h2
              id="premium-modal-title"
              className="text-xl sm:text-2xl font-serif font-bold text-stone-900 dark:text-white leading-tight"
            >
              {isPremium
                ? "Your Premium Access Is Active"
                : upgradeTriggerFeature
                ? FEATURE_HEADLINES[upgradeTriggerFeature]
                : "Higher Access for Your Plant Care"}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              {isPremium
                ? "Your expanded beta allowances for plant identification, Plant Doctor, and botanical chat are active."
                : "Start with a 7-day free trial on the monthly plan, or save 51% with the annual plan. Starting allowances are refined during beta based on real usage."}
            </p>
          </div>

          <button
            type="button"
            onClick={closeUpgradeModal}
            className="p-2 rounded-xl text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close membership dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {/* Today's Daily Usage Summary */}
          {!isPremium && (
            <div className="grid grid-cols-3 gap-3 p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
              <div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Plant Scans</div>
                <div className="text-sm font-bold text-stone-900 dark:text-white tabular-nums mt-0.5">
                  {remaining.identify} / {limits.identify} left
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  {usage.identify} used today
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Plant Doctor</div>
                <div className="text-sm font-bold text-stone-900 dark:text-white tabular-nums mt-0.5">
                  {remaining.doctor} / {limits.doctor} left
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  {usage.doctor} used today
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Botanist Chat</div>
                <div className="text-sm font-bold text-stone-900 dark:text-white tabular-nums mt-0.5">
                  {remaining.chat} / {limits.chat} left
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  {usage.chat} used today
                </div>
              </div>
            </div>
          )}

          {/* Plan Selection Cards */}
          {!isPremium && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Monthly Plan */}
              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 flex flex-col justify-between space-y-5">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-serif font-bold text-stone-900 dark:text-white">
                      Monthly Flexible
                    </h3>
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      7-day free trial
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-stone-900 dark:text-white tabular-nums">
                      $4.99
                    </span>
                    <span className="text-xs text-stone-500 dark:text-stone-400">/ month</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    Try full access free for 7 days. Cancel anytime before renewal.
                  </p>
                </div>

                <ul className="space-y-2 text-xs text-stone-700 dark:text-stone-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{planAllowances.paidMonthly.identify} plant identifications/month (beta starting allowance)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{planAllowances.paidMonthly.doctor} Plant Doctor checks/month (beta starting allowance)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{planAllowances.paidMonthly.chat} botanical chat messages/month (beta starting allowance)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      7-day trial includes {planAllowances.trialTotal.identify} IDs, {planAllowances.trialTotal.doctor} Doctor checks &amp; {planAllowances.trialTotal.chat} chats
                    </span>
                  </li>
                </ul>

                <a
                  href={checkoutUrls.monthly}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-stone-900 dark:bg-white hover:bg-stone-800 dark:hover:bg-stone-200 text-white dark:text-stone-900 text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>Start 7-Day Free Trial</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>

              {/* Yearly Plan */}
              <div className="rounded-2xl border border-emerald-600 dark:border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 p-5 flex flex-col justify-between space-y-5">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-serif font-bold text-stone-900 dark:text-white">
                      Annual Pass
                    </h3>
                    <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                      Save 51%
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-stone-900 dark:text-white tabular-nums">
                      $29
                    </span>
                    <span className="text-xs text-stone-500 dark:text-stone-400">/ year</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    Billed once yearly ($2.42/mo equivalent) with full uninterrupted access.
                  </p>
                </div>

                <ul className="space-y-2 text-xs text-stone-700 dark:text-stone-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Everything in Monthly Flexible</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>One simple yearly payment on Whop</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Priority access across all seasonal care tools</span>
                  </li>
                </ul>

                <a
                  href={checkoutUrls.yearly}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>Subscribe Yearly ($29)</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>
          )}

          {/* Already Paid / Membership Verification */}
          <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-serif font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{isPremium ? "Membership Verification" : shopifyConfigured ? "Already subscribed?" : "Already paid on Whop?"}</span>
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {user
                    ? `Signed in as ${user.email}. If you checked out with a different email, verify using your membership details.`
                    : shopifyConfigured
                    ? "Sign in with the same email you used at checkout, or verify directly with Whop or Shopify."
                    : "Sign in with the same email you used on Whop, or verify directly with your Membership ID."}
                </p>
              </div>

              <button
                type="button"
                onClick={handleRefreshGoogleMembership}
                disabled={checkingGoogle || isSigningIn}
                className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingGoogle ? "animate-spin" : ""}`} />
                <span>{user ? "Sync Google Account" : "Sign In with Google"}</span>
              </button>
            </div>

            {!whopConfigured && !shopifyConfigured && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  Subscription server verification is waiting for the server secret. Once configured in Secrets, memberships unlock automatically.
                </span>
              </div>
            )}

            {verifyError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{verifyError}</span>
              </div>
            )}

            {verifySuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{verifySuccess}</span>
              </div>
            )}

            {!isPremium ? (
              <div className="space-y-3">
                {shopifyConfigured && shopifyCheckoutEnabled && (
                  <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-700 p-1 bg-stone-50 dark:bg-stone-800/60">
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyProvider("whop");
                        setVerifyError(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        verifyProvider === "whop"
                          ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs"
                          : "text-stone-600 dark:text-stone-400"
                      }`}
                    >
                      Whop
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyProvider("shopify");
                        setVerifyError(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        verifyProvider === "shopify"
                          ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs"
                          : "text-stone-600 dark:text-stone-400"
                      }`}
                    >
                      Shopify
                    </button>
                  </div>
                )}

                <form onSubmit={handleManualVerify} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={verifyProvider === "shopify" ? "Shopify email" : "Checkout email"}
                    className="sm:col-span-2 text-xs px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                  {verifyProvider === "shopify" ? (
                    <input
                      type="text"
                      value={shopifyId}
                      onChange={(e) => setShopifyId(e.target.value)}
                      placeholder="Subscription ID (optional)"
                      className="sm:col-span-2 text-xs px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  ) : (
                    <input
                      type="text"
                      required
                      value={membershipId}
                      onChange={(e) => setMembershipId(e.target.value)}
                      placeholder="Membership ID (mem_...)"
                      className="sm:col-span-2 text-xs px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={
                      verifying ||
                      !email.trim() ||
                      (verifyProvider === "whop" && !membershipId.trim())
                    }
                    className="sm:col-span-1 py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 dark:disabled:bg-stone-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:cursor-not-allowed"
                  >
                    {verifying ? "Checking..." : "Unlock"}
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs">
                <span className="text-emerald-900 dark:text-emerald-200 font-medium">
                  Active plan: {planName}
                  {subscriptionProvider ? ` · Verified via ${subscriptionProvider === "shopify" ? "Shopify" : "Whop"}` : ""}
                  {subscriptionStatus === "trialing" && formattedTrialEnd ? ` · Trial ends ${formattedTrialEnd}` : ""}
                  {cancelAtPeriodEnd && formattedPeriodEnd ? ` · Ends ${formattedPeriodEnd}` : ""}
                </span>
                <div className="flex items-center gap-3">
                  {safeManageUrl && (
                    <a
                      href={safeManageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-800 dark:text-emerald-300 hover:underline font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>{subscriptionProvider === "shopify" ? "Manage Account" : "Manage Subscription"}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {hasSubscriptionSession && (
                    <button
                      type="button"
                      onClick={clearSubscriptionSession}
                      className="text-stone-600 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Disconnect Session
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
