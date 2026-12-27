import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";

export type AIFeatureKey = "identify" | "doctor" | "chat";
export type SubscriptionProvider = "whop" | "shopify";

export interface DailyLimits {
  identify: number;
  doctor: number;
  chat: number;
}

export interface PlanAllowances {
  freeDaily: DailyLimits;
  trialTotal: DailyLimits;
  paidMonthly: DailyLimits;
}

export interface CheckoutUrls {
  monthly: string;
  yearly: string;
}

export const DEFAULT_CHECKOUT_URLS: CheckoutUrls = {
  monthly: "https://whop.com/checkout/ch_qXfxAK5bpWQeCwm/",
  yearly: "https://whop.com/checkout/ch_TdS8Lh1066p2s3d/",
};

interface SubscriptionContextType {
  isPremium: boolean;
  subscriptionProvider: SubscriptionProvider | null;
  subscriptionStatus: "active" | "trialing" | "free";
  planId: string | null;
  planName: string;
  trialEndsAtUtc: string | null;
  periodEndsAtUtc: string | null;
  whopConfigured: boolean;
  shopifyConfigured: boolean;
  shopifyCheckoutEnabled: boolean;
  shopifyTrialEnabled: boolean;
  manageUrl: string | null;
  cancelAtPeriodEnd: boolean;
  verifiedEmail: string | null;
  usage: DailyLimits;
  limits: DailyLimits;
  remaining: DailyLimits;
  planAllowances: PlanAllowances;
  allowancePeriod: "daily" | "trial" | "monthly";
  resetsAtUtc: string | null;
  checkoutUrls: CheckoutUrls;
  loadingStatus: boolean;
  hasWhopSession: boolean;
  hasSubscriptionSession: boolean;
  isUpgradeModalOpen: boolean;
  upgradeTriggerFeature: AIFeatureKey | null;
  openUpgradeModal: (feature?: AIFeatureKey | null) => void;
  closeUpgradeModal: () => void;
  getAuthHeaders: () => Promise<Record<string, string>>;
  refreshStatus: (bypassCache?: boolean) => Promise<void>;
  verifyWhopMembership: (
    membershipId: string,
    email: string
  ) => Promise<{ success: boolean; error?: string; planName?: string }>;
  verifyShopifySubscription: (
    email: string,
    subscriptionId?: string
  ) => Promise<{ success: boolean; error?: string; planName?: string }>;
  clearWhopSession: () => void;
  clearSubscriptionSession: () => void;
}

const DEFAULT_LIMITS: DailyLimits = {
  identify: 5,
  doctor: 3,
  chat: 20,
};

const DEFAULT_PLAN_ALLOWANCES: PlanAllowances = {
  freeDaily: { identify: 5, doctor: 3, chat: 20 },
  trialTotal: { identify: 10, doctor: 8, chat: 30 },
  paidMonthly: { identify: 80, doctor: 40, chat: 400 },
};

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  // Kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [whopToken, setWhopToken] = useState<string | null>(null);
  const [shopifyToken, setShopifyToken] = useState<string | null>(null);

  const [isPremium, setIsPremium] = useState<boolean>(false);
  const [subscriptionProvider, setSubscriptionProvider] = useState<SubscriptionProvider | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState<"active" | "trialing" | "free">("free");
  const [planId, setPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState<string>("Free Plan");
  const [trialEndsAtUtc, setTrialEndsAtUtc] = useState<string | null>(null);
  const [periodEndsAtUtc, setPeriodEndsAtUtc] = useState<string | null>(null);
  const [whopConfigured, setWhopConfigured] = useState<boolean>(true);
  const [shopifyConfigured, setShopifyConfigured] = useState<boolean>(false);
  const [shopifyCheckoutEnabled, setShopifyCheckoutEnabled] = useState<boolean>(false);
  const [shopifyTrialEnabled, setShopifyTrialEnabled] = useState<boolean>(false);
  const [manageUrl, setManageUrl] = useState<string | null>(null);
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState<boolean>(false);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [usage, setUsage] = useState<DailyLimits>({ identify: 0, doctor: 0, chat: 0 });
  const [limits, setLimits] = useState<DailyLimits>(DEFAULT_LIMITS);
  const [remaining, setRemaining] = useState<DailyLimits>(DEFAULT_LIMITS);
  const [planAllowances, setPlanAllowances] = useState<PlanAllowances>(DEFAULT_PLAN_ALLOWANCES);
  const [allowancePeriod, setAllowancePeriod] = useState<"daily" | "trial" | "monthly">("daily");
  const [resetsAtUtc, setResetsAtUtc] = useState<string | null>(null);
  const [checkoutUrls, setCheckoutUrls] = useState<CheckoutUrls>(DEFAULT_CHECKOUT_URLS);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);

  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);
  const [upgradeTriggerFeature, setUpgradeTriggerFeature] = useState<AIFeatureKey | null>(null);

  const buildAuthHeaders = useCallback(
    async (
      whopOverride?: string | null,
      shopifyOverride?: string | null
    ): Promise<Record<string, string>> => {
      const headers: Record<string, string> = {};
      if (user) {
        try {
          const idToken = await user.getIdToken();
          if (idToken) {
            headers["X-Firebase-Token"] = idToken;
          }
        } catch {
          // Ignore transient token fetch errors; user falls back to unauthenticated/IP or subscription session
        }
      }
      const activeWhopToken = whopOverride !== undefined ? whopOverride : whopToken;
      if (activeWhopToken) {
        headers["X-Whop-Token"] = activeWhopToken;
      }
      const activeShopifyToken = shopifyOverride !== undefined ? shopifyOverride : shopifyToken;
      if (activeShopifyToken) {
        headers["X-Shopify-Token"] = activeShopifyToken;
      }
      return headers;
    },
    [user, whopToken, shopifyToken]
  );

  const fetchStatus = useCallback(
    async (
      bypassCache = false,
      whopOverride?: string | null,
      shopifyOverride?: string | null
    ) => {
      try {
        const headers = await buildAuthHeaders(whopOverride, shopifyOverride);
        const query = bypassCache ? "?refresh=1" : "";
        const res = await fetch(`/api/subscription/status${query}`, { headers });
        if (!res.ok) return;
        const data = await res.json();
        if (!data?.success) return;

        setIsPremium(Boolean(data.isPremium));
        setSubscriptionProvider(
          data.subscriptionProvider === "whop" || data.subscriptionProvider === "shopify"
            ? data.subscriptionProvider
            : null
        );
        setSubscriptionStatus(data.subscriptionStatus || "free");
        setPlanId(data.planId || null);
        setPlanName(data.planName || (data.isPremium ? "Flora Guide Premium" : "Free Plan"));
        setTrialEndsAtUtc(data.trialEndsAtUtc || null);
        setPeriodEndsAtUtc(data.periodEndsAtUtc || null);
        setWhopConfigured(Boolean(data.whopConfigured));
        setShopifyConfigured(Boolean(data.shopifyConfigured));
        setShopifyCheckoutEnabled(Boolean(data.shopifyCheckoutEnabled));
        setShopifyTrialEnabled(Boolean(data.shopifyTrialEnabled));
        setManageUrl(typeof data.manageUrl === "string" ? data.manageUrl : null);
        setCancelAtPeriodEnd(Boolean(data.cancelAtPeriodEnd));
        setVerifiedEmail(data.verifiedEmail || null);
        if (data.usage) setUsage(data.usage);
        if (data.limits) setLimits(data.limits);
        if (data.remaining) setRemaining(data.remaining);
        if (data.planAllowances) setPlanAllowances(data.planAllowances);
        if (data.allowancePeriod) setAllowancePeriod(data.allowancePeriod);
        if (data.resetsAtUtc) setResetsAtUtc(data.resetsAtUtc);
        if (data.checkoutUrls) setCheckoutUrls(data.checkoutUrls);
      } catch (err) {
        console.warn("Unable to sync subscription status:", err);
      } finally {
        setLoadingStatus(false);
      }
    },
    [buildAuthHeaders]
  );

  useEffect(() => {
    fetchStatus(false);
  }, [fetchStatus]);

  const openUpgradeModal = useCallback((feature?: AIFeatureKey | null) => {
    setUpgradeTriggerFeature(feature ?? null);
    setIsUpgradeModalOpen(true);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setIsUpgradeModalOpen(false);
    setUpgradeTriggerFeature(null);
  }, []);

  const refreshStatus = useCallback(
    async (bypassCache = false) => {
      await fetchStatus(bypassCache);
    },
    [fetchStatus]
  );

  const verifyWhopMembership = useCallback(
    async (
      membershipId: string,
      email: string
    ): Promise<{ success: boolean; error?: string; planName?: string }> => {
      try {
        const res = await fetch("/api/whop/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ membershipId: membershipId.trim(), email: email.trim() }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success || !data?.whopToken) {
          return {
            success: false,
            error: data?.error || "Could not verify that Whop membership.",
          };
        }

        setWhopToken(data.whopToken);
        setShopifyToken(null);
        await fetchStatus(true, data.whopToken, null);
        return {
          success: true,
          planName: data.planName || "Flora Guide Premium",
        };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || "Network error verifying Whop membership.",
        };
      }
    },
    [fetchStatus]
  );

  const verifyShopifySubscription = useCallback(
    async (
      email: string,
      subscriptionId?: string
    ): Promise<{ success: boolean; error?: string; planName?: string }> => {
      try {
        const res = await fetch("/api/shopify/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            subscriptionId: (subscriptionId || "").trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success || !data?.shopifyToken) {
          return {
            success: false,
            error: data?.error || "Could not verify that Shopify subscription.",
          };
        }

        setShopifyToken(data.shopifyToken);
        setWhopToken(null);
        await fetchStatus(true, null, data.shopifyToken);
        return {
          success: true,
          planName: data.planName || "Flora Guide Premium (Shopify)",
        };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || "Network error verifying Shopify subscription.",
        };
      }
    },
    [fetchStatus]
  );

  const clearSubscriptionSession = useCallback(() => {
    setWhopToken(null);
    setShopifyToken(null);
    fetchStatus(false, null, null);
  }, [fetchStatus]);

  return (
    <SubscriptionContext.Provider
      value={{
        isPremium,
        subscriptionProvider,
        subscriptionStatus,
        planId,
        planName,
        trialEndsAtUtc,
        periodEndsAtUtc,
        whopConfigured,
        shopifyConfigured,
        shopifyCheckoutEnabled,
        shopifyTrialEnabled,
        manageUrl,
        cancelAtPeriodEnd,
        verifiedEmail,
        usage,
        limits,
        remaining,
        planAllowances,
        allowancePeriod,
        resetsAtUtc,
        checkoutUrls,
        loadingStatus,
        hasWhopSession: Boolean(whopToken),
        hasSubscriptionSession: Boolean(whopToken || shopifyToken),
        isUpgradeModalOpen,
        upgradeTriggerFeature,
        openUpgradeModal,
        closeUpgradeModal,
        getAuthHeaders: () => buildAuthHeaders(),
        refreshStatus,
        verifyWhopMembership,
        verifyShopifySubscription,
        clearWhopSession: clearSubscriptionSession,
        clearSubscriptionSession,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscription = (): SubscriptionContextType => {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error("useSubscription must be used within a SubscriptionProvider");
  }
  return ctx;
};
