import React, { useCallback, useEffect, useState } from "react";
import { X, RefreshCw, CloudUpload, AlertTriangle, BarChart3 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  OWNER_EMAIL,
  loadRecentDailyMetricRollups,
  saveDailyMetricRollup,
  type AdminMetricDailyRecord,
} from "../utils/firestoreAdminMetrics";

interface FeatureStats {
  attempts: number;
  successes: number;
  failures: number;
  retries: number;
  fallbacks: number;
  totalCostUsd: number;
  costPerSuccessUsd: number;
  avgLatencyMs: number;
}

interface AdminStatsPayload {
  generatedAt: string;
  todayDateKey: string;
  currentMonthKey: string;
  totalEventsRecorded: number;
  inWindowAttempts: number;
  metrics: {
    costPerSuccessfulIdentifyUsd: number;
    costPerSuccessfulDoctorUsd: number;
    costPerChatMessageUsd: number;
    avgResponseTimeMs: number;
    failedRequestPct: number;
    fallbackFrequencyPct: number;
    avgMonthlyCostPerPaidUserUsd: number;
    trialUsage: {
      users: number;
      calls: number;
      totalCostUsd: number;
      avgCostPerTrialUserUsd: number;
    };
  };
  totals: {
    attempts: number;
    successes: number;
    failures: number;
    retries: number;
    fallbacks: number;
    totalCostUsd: number;
    todaySpendUsd: number;
    monthSpendUsd: number;
  };
  cohorts: {
    free: { users: number; calls: number; totalCostUsd: number };
    trial: { users: number; calls: number; totalCostUsd: number };
    paid: { users: number; calls: number; totalCostUsd: number };
  };
  byFeature: {
    identify: FeatureStats;
    doctor: FeatureStats;
    chat: FeatureStats;
  };
  models: Array<{
    model: string;
    attempts: number;
    successes: number;
    failures: number;
    totalCostUsd: number;
    avgLatencyMs: number;
    inputTokens: number;
    outputTokens: number;
  }>;
  dailyRollups: Array<Omit<AdminMetricDailyRecord, "syncedAt">>;
  unavailableModels: Array<{ modelKey: string; reason: string; detectedAt: string }>;
  rateTable?: Record<
    string,
    { inputPerMillionUsd: number; outputPerMillionUsd: number; cachedInputPerMillionUsd?: number }
  >;
  config: {
    visionPrimary: string;
    groqConfigured: boolean;
    geminiConfigured: boolean;
    spendCaps: { dailyUsd: number; monthlyUsd: number };
  };
}

interface OwnerBetaDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function fmtUsd(val: number, decimals = 4): string {
  if (!Number.isFinite(val)) return "$0.0000";
  return `$${val.toFixed(decimals)}`;
}

export const OwnerBetaDashboardModal: React.FC<OwnerBetaDashboardModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [stats, setStats] = useState<AdminStatsPayload | null>(null);
  const [billingHealth, setBillingHealth] = useState<{
    metrics: {
      persistenceMode: string;
      eventsProcessed: number;
      duplicatesIgnored: number;
      outOfOrderIgnored: number;
      unlinkedIgnored: number;
      failures: number;
      reconcileRuns: number;
      reconcileDriftCount: number;
      lastReconcileAtUtc: string | null;
      trackedShopifyEntitlements: number;
    };
    flags: {
      shopifyCheckoutEnabled: boolean;
      shopifyTrialEnabled: boolean;
      shopifyMode: string;
      shopifyAdminConfigured: boolean;
      shopifyWebhooksConfigured: boolean;
      whopConfigured: boolean;
    };
  } | null>(null);
  const [reconciling, setReconciling] = useState(false);
  const [savedRollups, setSavedRollups] = useState<AdminMetricDailyRecord[]>([]);
  const [dateFilter, setDateFilter] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Unit economics estimator inputs (does NOT alter live Whop pricing)
  const [paymentFeePct, setPaymentFeePct] = useState<number>(3.0);
  const [platformFeePct, setPlatformFeePct] = useState<number>(3.0);
  const [refundRatePct, setRefundRatePct] = useState<number>(2.0);
  const [expectedMonthlyApiCost, setExpectedMonthlyApiCost] = useState<number>(0);

  const isOwner = Boolean(
    user?.emailVerified && (user?.email || "").toLowerCase() === OWNER_EMAIL.toLowerCase()
  );

  const loadStats = useCallback(async () => {
    if (!user || !isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const idToken = await user.getIdToken();
      const qs = dateFilter ? `?date=${encodeURIComponent(dateFilter)}` : "";
      const res = await fetch(`/api/admin/ai-stats${qs}`, {
        headers: { "X-Firebase-Token": idToken },
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Unable to fetch beta stats.");
      }
      setStats(data);
      try {
        const bRes = await fetch("/api/admin/billing-health", {
          headers: { "X-Firebase-Token": idToken },
        });
        const bData = await bRes.json();
        if (bRes.ok && bData?.success) {
          setBillingHealth({ metrics: bData.metrics, flags: bData.flags });
        }
      } catch {
        // Ignore optional billing health fetch failure
      }
      if (data.metrics?.avgMonthlyCostPerPaidUserUsd > 0 && expectedMonthlyApiCost === 0) {
        setExpectedMonthlyApiCost(Number(data.metrics.avgMonthlyCostPerPaidUserUsd.toFixed(2)));
      }
      try {
        const docs = await loadRecentDailyMetricRollups(14);
        setSavedRollups(docs);
      } catch {
        // Ignore if rules not deployed or offline
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load owner beta dashboard.");
    } finally {
      setLoading(false);
    }
  }, [user, isOwner, dateFilter, expectedMonthlyApiCost]);

  const handleRunReconcile = async () => {
    if (!user || !isOwner) return;
    setReconciling(true);
    setError(null);
    setSyncNotice(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/admin/billing-reconcile", {
        method: "POST",
        headers: { "X-Firebase-Token": idToken },
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Reconciliation failed.");
      }
      setBillingHealth((prev) => (prev ? { ...prev, metrics: data.metrics } : prev));
      setSyncNotice(
        `Reconciled: ${data.summary.ordersChecked} orders checked, ${data.summary.driftFixed} drift fixed, ${data.summary.expiredUpdated} expired.`
      );
    } catch (err: any) {
      setError(err?.message || "Could not run billing reconciliation.");
    } finally {
      setReconciling(false);
    }
  };

  useEffect(() => {
    if (isOpen && isOwner) {
      loadStats();
    }
  }, [isOpen, isOwner, loadStats]);

  const handleSyncToFirestore = async () => {
    if (!stats || !stats.dailyRollups.length) return;
    setSyncing(true);
    setSyncNotice(null);
    setError(null);
    try {
      for (const daily of stats.dailyRollups) {
        await saveDailyMetricRollup(daily);
      }
      const docs = await loadRecentDailyMetricRollups(14);
      setSavedRollups(docs);
      setSyncNotice(`Synced ${stats.dailyRollups.length} daily snapshot(s) to private Firestore.`);
    } catch (err: any) {
      setError(err?.message || "Could not sync snapshots to Firestore.");
    } finally {
      setSyncing(false);
    }
  };

  if (!isOpen || !isOwner) return null;

  const monthlyPrice = 4.99;
  const yearlyMonthlyEquiv = 29 / 12;
  const totalFeeRate = (paymentFeePct + platformFeePct + refundRatePct) / 100;
  const netMonthlyBeforeAi = monthlyPrice * (1 - totalFeeRate);
  const netYearlyEquivBeforeAi = yearlyMonthlyEquiv * (1 - totalFeeRate);
  const effectiveAiCost =
    expectedMonthlyApiCost > 0
      ? expectedMonthlyApiCost
      : stats?.metrics.avgMonthlyCostPerPaidUserUsd || 0;
  const netMonthlyAfterAi = netMonthlyBeforeAi - effectiveAiCost;
  const netYearlyEquivAfterAi = netYearlyEquivBeforeAi - effectiveAiCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-beta-dashboard-title"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="owner-beta-dashboard-title"
                className="text-lg font-serif font-bold text-stone-900 dark:text-white truncate"
              >
                Beta Cost &amp; Reliability Dashboard
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                Owner-only private view ({OWNER_EMAIL})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs text-stone-800 dark:text-stone-200"
              aria-label="Filter metrics by date"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="text-xs text-stone-600 dark:text-stone-300 hover:underline cursor-pointer"
              >
                All
              </button>
            )}
            <button
              type="button"
              onClick={loadStats}
              disabled={loading}
              className="p-2 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer disabled:opacity-50"
              title="Refresh metrics"
              aria-label="Refresh metrics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              aria-label="Close dashboard"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200">
              {error}
            </div>
          )}
          {syncNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
              {syncNotice}
            </div>
          )}

          {stats?.unavailableModels && stats.unavailableModels.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4" />
                <span>Unavailable / Retired Model Alert</span>
              </div>
              {stats.unavailableModels.map((m) => (
                <p key={m.modelKey} className="text-xs font-mono">
                  {m.modelKey}: {m.reason}
                </p>
              ))}
            </div>
          )}

          {stats && (() => {
            const geminiRate = stats.rateTable?.["gemini-helium"];
            const geminiInputZero = !geminiRate || geminiRate.inputPerMillionUsd === 0;
            const geminiOutputZero = !geminiRate || geminiRate.outputPerMillionUsd === 0;
            return (geminiInputZero || geminiOutputZero) ? (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Gemini Costs Not Fully Included in Estimates</span>
                </div>
                <p className="text-xs">
                  {geminiInputZero && geminiOutputZero
                    ? "Both Gemini input and output rates are currently set to $0.00 / 1M tokens."
                    : geminiInputZero
                    ? "Gemini input rate is currently set to $0.00 / 1M tokens."
                    : "Gemini output rate is currently set to $0.00 / 1M tokens."}{" "}
                  Gemini usage is excluded from spend totals and spend caps until you set{" "}
                  <span className="font-mono">COST_GEMINI_HELIUM_INPUT_PER_M</span> and{" "}
                  <span className="font-mono">COST_GEMINI_HELIUM_OUTPUT_PER_M</span> to match your metered billing rates.
                </p>
              </div>
            ) : null;
          })()}

          {stats && (
            <>
              {/* 8 Core Beta Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Cost / Successful Plant ID</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {fmtUsd(stats.metrics.costPerSuccessfulIdentifyUsd)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Cost / Successful Doctor</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {fmtUsd(stats.metrics.costPerSuccessfulDoctorUsd)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Cost / Chat Message</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {fmtUsd(stats.metrics.costPerChatMessageUsd)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Avg Response Time</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {stats.metrics.avgResponseTimeMs} ms
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Failed Request %</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {stats.metrics.failedRequestPct}%
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Fallback Frequency</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {stats.metrics.fallbackFrequencyPct}%
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Avg Monthly / Paid User</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {fmtUsd(stats.metrics.avgMonthlyCostPerPaidUserUsd)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <div className="text-3xs uppercase font-semibold text-stone-500">Free-Trial Usage &amp; Cost</div>
                  <div className="text-lg font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                    {fmtUsd(stats.metrics.trialUsage.totalCostUsd)}
                  </div>
                  <div className="text-3xs text-stone-500 tabular-nums">
                    {stats.metrics.trialUsage.calls} calls · {stats.metrics.trialUsage.users} users
                  </div>
                </div>
              </div>

              {/* Active Routing & Spend Caps Summary */}
              <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1 text-stone-700 dark:text-stone-300">
                  <div>
                    <strong>Vision Primary:</strong> {stats.config.visionPrimary} ·{" "}
                    <strong>Groq Key:</strong> {stats.config.groqConfigured ? "Active" : "Not Set"} ·{" "}
                    <strong>Gemini Key:</strong> {stats.config.geminiConfigured ? "Active" : "Not Set"}
                  </div>
                  <div className="tabular-nums text-stone-500">
                    Spend Today: {fmtUsd(stats.totals.todaySpendUsd)} / {fmtUsd(stats.config.spendCaps.dailyUsd, 2)} ·{" "}
                    Month: {fmtUsd(stats.totals.monthSpendUsd)} / {fmtUsd(stats.config.spendCaps.monthlyUsd, 2)} ·{" "}
                    Attempts: {stats.totals.attempts} (Retries: {stats.totals.retries}, Fallbacks: {stats.totals.fallbacks})
                  </div>
                  <div className="flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300 pt-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Estimates vs. actual billing:</strong> Failed, aborted, and timed-out upstream calls report 0 tokens here, so totals can undercount actual provider invoices. Always keep provider billing alerts enabled as your hard stop.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSyncToFirestore}
                  disabled={syncing || stats.dailyRollups.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{syncing ? "Syncing..." : "Sync Daily Snapshot"}</span>
                </button>
              </div>

              {billingHealth && (
                <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 text-stone-700 dark:text-stone-300">
                    <div className="font-semibold text-stone-900 dark:text-white">
                      Billing &amp; Reconciliation Health
                    </div>
                    <div>
                      Shopify Checkout: <strong>{billingHealth.flags.shopifyCheckoutEnabled ? "ON" : "OFF"}</strong> ·{" "}
                      Shopify Trial: <strong>{billingHealth.flags.shopifyTrialEnabled ? "ON" : "OFF"}</strong> ·{" "}
                      Whop: <strong>{billingHealth.flags.whopConfigured ? "Configured" : "Not Set"}</strong> ·{" "}
                      Storage: <strong>{billingHealth.metrics.persistenceMode === "memory_starter_tier" ? "In-Memory (Starter Tier)" : "Durable"}</strong>
                    </div>
                    <div className="tabular-nums text-stone-500">
                      Events: {billingHealth.metrics.eventsProcessed} processed ·{" "}
                      {billingHealth.metrics.duplicatesIgnored} dupes skipped ·{" "}
                      {billingHealth.metrics.outOfOrderIgnored} out-of-order skipped ·{" "}
                      {billingHealth.metrics.unlinkedIgnored} unlinked ·{" "}
                      Drift fixed: {billingHealth.metrics.reconcileDriftCount}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunReconcile}
                    disabled={reconciling}
                    className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? "animate-spin" : ""}`} />
                    <span>{reconciling ? "Reconciling..." : "Reconcile Now"}</span>
                  </button>
                </div>
              )}

              {/* Per-Model Breakdown */}
              <div className="space-y-2">
                <h3 className="text-sm font-serif font-bold text-stone-900 dark:text-white">
                  Model Breakdown (Success, Failures, Latency &amp; Est. Cost)
                </h3>
                {stats.models.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No AI requests recorded yet in this server session. Run a few scans or chats to populate beta metrics.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-stone-200 dark:border-stone-700 rounded-2xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Model</th>
                          <th className="px-3 py-2 font-semibold">Attempts</th>
                          <th className="px-3 py-2 font-semibold">OK / Fail</th>
                          <th className="px-3 py-2 font-semibold">Avg ms</th>
                          <th className="px-3 py-2 font-semibold">Tokens (In/Out)</th>
                          <th className="px-3 py-2 font-semibold">Est. Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 dark:divide-stone-700 tabular-nums">
                        {stats.models.map((m) => (
                          <tr key={m.model}>
                            <td className="px-3 py-2 font-mono text-stone-900 dark:text-white">{m.model}</td>
                            <td className="px-3 py-2">{m.attempts}</td>
                            <td className="px-3 py-2">
                              {m.successes} / {m.failures}
                            </td>
                            <td className="px-3 py-2">{m.avgLatencyMs}</td>
                            <td className="px-3 py-2">
                              {m.inputTokens} / {m.outputTokens}
                            </td>
                            <td className="px-3 py-2">{fmtUsd(m.totalCostUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Pricing Sustainability / Unit Economics Estimator */}
              <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/40 space-y-3">
                <h3 className="text-sm font-serif font-bold text-stone-900 dark:text-white">
                  Pricing Sustainability Check (Live Prices Unchanged: $4.99/mo · $29/yr)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-stone-600 dark:text-stone-300">Payment Fee %</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step={0.5}
                      value={paymentFeePct}
                      onChange={(e) => setPaymentFeePct(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-stone-600 dark:text-stone-300">Platform Fee %</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step={0.5}
                      value={platformFeePct}
                      onChange={(e) => setPlatformFeePct(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-stone-600 dark:text-stone-300">Refund Allowance %</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step={0.5}
                      value={refundRatePct}
                      onChange={(e) => setRefundRatePct(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-stone-600 dark:text-stone-300">Est. AI Cost / User ($/mo)</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.05}
                      value={expectedMonthlyApiCost}
                      onChange={(e) => setExpectedMonthlyApiCost(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 tabular-nums"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums pt-1">
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                    <div className="text-stone-500">$4.99/mo Net Margin Estimate</div>
                    <div className="text-base font-bold text-stone-900 dark:text-white mt-0.5">
                      {fmtUsd(netMonthlyAfterAi, 2)} / user / mo
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                    <div className="text-stone-500">$29/yr ($2.42/mo) Net Margin Estimate</div>
                    <div className="text-base font-bold text-stone-900 dark:text-white mt-0.5">
                      {fmtUsd(netYearlyEquivAfterAi, 2)} / user / mo
                    </div>
                  </div>
                </div>
              </div>

              {/* Saved Private Firestore History */}
              {savedRollups.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-serif font-bold text-stone-900 dark:text-white">
                    Saved Private Firestore Snapshots
                  </h3>
                  <div className="overflow-x-auto border border-stone-200 dark:border-stone-700 rounded-2xl">
                    <table className="w-full text-xs text-left tabular-nums">
                      <thead className="bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Date (UTC)</th>
                          <th className="px-3 py-2 font-semibold">Attempts</th>
                          <th className="px-3 py-2 font-semibold">OK / Fail</th>
                          <th className="px-3 py-2 font-semibold">Fallbacks</th>
                          <th className="px-3 py-2 font-semibold">Est. Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 dark:divide-stone-700">
                        {savedRollups.map((d) => (
                          <tr key={d.dateKey}>
                            <td className="px-3 py-2 font-mono">{d.dateKey}</td>
                            <td className="px-3 py-2">{d.attempts}</td>
                            <td className="px-3 py-2">
                              {d.successes} / {d.failures}
                            </td>
                            <td className="px-3 py-2">{d.fallbacks}</td>
                            <td className="px-3 py-2">{fmtUsd(d.totalCostUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
