import crypto from "crypto";

export type BillingProvider = "whop" | "shopify";
export type EntitlementStatus =
  | "active"
  | "trialing"
  | "cancelled_active"
  | "expired"
  | "revoked"
  | "payment_failed";

export interface PrepaidOrderGrant {
  orderId: string;
  variantId: string;
  durationDays: number;
  grantedAtUtc: string;
  startsAtMs: number;
  endsAtMs: number;
  refunded: boolean;
}

export interface EntitlementRecord {
  provider: BillingProvider;
  firebaseUid: string;
  externalId: string;
  planId: string | null;
  status: EntitlementStatus;
  cancelAtPeriodEnd: boolean;
  trialEndsAtUtc: string | null;
  paidThroughAtUtc: string | null;
  sourceOrderGrants: PrepaidOrderGrant[];
  lastEventAtUtc: string;
  lastEventId: string;
  manageUrl: string | null;
  updatedAtUtc: string;
}

export interface ProcessedBillingEvent {
  eventId: string;
  provider: BillingProvider;
  topic: string;
  processedAtUtc: string;
  status: "processed" | "ignored_duplicate" | "ignored_out_of_order" | "ignored_unlinked" | "failed";
  detail?: string;
}

export interface ShopifyBillingConfig {
  checkoutEnabled: boolean;
  trialEnabled: boolean;
  mode: "prepaid_pass" | "flow_subscription";
  storeDomain: string;
  adminAccessToken: string;
  webhookSecret: string;
  monthlyVariantId: string;
  yearlyVariantId: string;
  accountUrl: string;
  adminConfigured: boolean;
  webhooksConfigured: boolean;
}

export function getShopifyBillingConfig(): ShopifyBillingConfig {
  const rawDomain = (process.env.SHOPIFY_STORE_DOMAIN || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  const storeDomain = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(rawDomain) ? rawDomain : "";
  const adminAccessToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || "").trim();
  const webhookSecret = (process.env.SHOPIFY_WEBHOOK_SECRET || "").trim();
  const monthlyVariantId = normalizeShopifyId(process.env.SHOPIFY_MONTHLY_VARIANT_ID || "");
  const yearlyVariantId = normalizeShopifyId(process.env.SHOPIFY_YEARLY_VARIANT_ID || "");
  const rawAccountUrl = (process.env.SHOPIFY_ACCOUNT_URL || "").trim();
  const accountUrl = isSafeHttpsUrl(rawAccountUrl)
    ? rawAccountUrl
    : storeDomain
    ? `https://${storeDomain}/account`
    : "";

  const modeRaw = (process.env.SHOPIFY_MODE || "prepaid_pass").trim().toLowerCase();
  const mode = modeRaw === "flow_subscription" ? "flow_subscription" : "prepaid_pass";

  return {
    checkoutEnabled: (process.env.SHOPIFY_CHECKOUT_ENABLED || "false").trim().toLowerCase() === "true",
    trialEnabled: (process.env.SHOPIFY_TRIAL_ENABLED || "false").trim().toLowerCase() === "true",
    mode,
    storeDomain,
    adminAccessToken,
    webhookSecret,
    monthlyVariantId,
    yearlyVariantId,
    accountUrl,
    adminConfigured: Boolean(storeDomain && adminAccessToken),
    webhooksConfigured: Boolean(webhookSecret),
  };
}

export function getWhopManageUrl(): string {
  return (process.env.WHOP_MANAGE_URL || "https://whop.com/hub").trim();
}

function isSafeHttpsUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeShopifyId(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  const gidMatch = s.match(/\/(\d+)$/);
  return gidMatch ? gidMatch[1] : s;
}

function hashShort(input: string): string {
  return crypto.createHash("sha256").update(`fg_bill:${input}`).digest("hex").slice(0, 12);
}

// ============================================================================
// HMAC Signing for Checkout Linking Nonce & Webhook Verification
// ============================================================================

export interface ShopifyLinkTokenPayload {
  uid: string;
  variantId: string;
  planType: "monthly" | "yearly";
  exp: number;
}

const LINK_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function signShopifyLinkToken(
  params: { uid: string; variantId: string; planType: "monthly" | "yearly"; ttlMs?: number },
  signingSecret: string
): string {
  const payload: ShopifyLinkTokenPayload = {
    uid: params.uid,
    variantId: normalizeShopifyId(params.variantId),
    planType: params.planType,
    exp: Date.now() + (params.ttlMs ?? LINK_TOKEN_TTL_MS),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", signingSecret)
    .update(`fg_link_v1.${payloadB64}`)
    .digest("base64url");
  return `fgl_v1.${payloadB64}.${sigB64}`;
}

export function verifyShopifyLinkToken(
  token: string,
  signingSecret: string,
  nowMs = Date.now()
): ShopifyLinkTokenPayload | null {
  try {
    if (!token || typeof token !== "string" || !token.startsWith("fgl_v1.")) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [, payloadB64, sigB64] = parts;
    const expectedSigB64 = crypto
      .createHmac("sha256", signingSecret)
      .update(`fg_link_v1.${payloadB64}`)
      .digest("base64url");
    const sigBuf = Buffer.from(sigB64, "utf8");
    const expBuf = Buffer.from(expectedSigB64, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as Partial<ShopifyLinkTokenPayload>;
    if (
      !payload ||
      typeof payload.uid !== "string" ||
      !payload.uid.trim() ||
      typeof payload.variantId !== "string" ||
      (payload.planType !== "monthly" && payload.planType !== "yearly") ||
      typeof payload.exp !== "number" ||
      payload.exp <= nowMs
    ) {
      return null;
    }
    return {
      uid: payload.uid.trim(),
      variantId: normalizeShopifyId(payload.variantId),
      planType: payload.planType,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function verifyShopifyWebhookHmac(
  rawBody: Buffer | string,
  hmacHeader: string | undefined,
  webhookSecret: string
): boolean {
  if (!webhookSecret || !hmacHeader || typeof hmacHeader !== "string") return false;
  const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8");
  const expectedBase64 = crypto
    .createHmac("sha256", webhookSecret)
    .update(bodyBuf)
    .digest("base64");
  const providedBuf = Buffer.from(hmacHeader.trim(), "utf8");
  const expectedBuf = Buffer.from(expectedBase64, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

// ============================================================================
// Entitlement Validity & Dual-Provider Additive Evaluation
// ============================================================================

export function isEntitlementCurrentlyValid(
  record: EntitlementRecord | null | undefined,
  nowMs = Date.now(),
  shopifyTrialAllowed = false
): boolean {
  if (!record) return false;
  if (record.status === "revoked" || record.status === "expired" || record.status === "payment_failed") {
    return false;
  }
  if (record.status === "trialing") {
    if (record.provider === "shopify" && !shopifyTrialAllowed) return false;
    if (!record.trialEndsAtUtc) return false;
    const trialEnd = Date.parse(record.trialEndsAtUtc);
    return Number.isFinite(trialEnd) && trialEnd > nowMs;
  }
  if (record.status === "active" || record.status === "cancelled_active") {
    if (!record.paidThroughAtUtc) return false;
    const paidEnd = Date.parse(record.paidThroughAtUtc);
    return Number.isFinite(paidEnd) && paidEnd > nowMs;
  }
  return false;
}

export function evaluateEffectiveAccess(params: {
  whop: EntitlementRecord | null;
  shopify: EntitlementRecord | null;
  nowMs?: number;
  shopifyTrialAllowed?: boolean;
}): {
  isPremium: boolean;
  activeProviders: BillingProvider[];
  primaryProvider: BillingProvider | null;
  whopValid: boolean;
  shopifyValid: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const whopValid = isEntitlementCurrentlyValid(params.whop, nowMs, params.shopifyTrialAllowed);
  const shopifyValid = isEntitlementCurrentlyValid(
    params.shopify,
    nowMs,
    params.shopifyTrialAllowed
  );
  const activeProviders: BillingProvider[] = [];
  if (whopValid) activeProviders.push("whop");
  if (shopifyValid) activeProviders.push("shopify");
  return {
    isPremium: activeProviders.length > 0,
    activeProviders,
    primaryProvider: activeProviders[0] || null,
    whopValid,
    shopifyValid,
  };
}

// ============================================================================
// Storage Abstraction (Starter Tier In-Memory; Swap to Firestore Admin When Upgraded)
// ============================================================================

export interface BillingMetricsSnapshot {
  persistenceMode: "memory_starter_tier";
  eventsProcessed: number;
  duplicatesIgnored: number;
  outOfOrderIgnored: number;
  unlinkedIgnored: number;
  failures: number;
  reconcileRuns: number;
  reconcileDriftCount: number;
  lastReconcileAtUtc: string | null;
  trackedShopifyEntitlements: number;
  trackedWhopEntitlements: number;
}

export interface EntitlementStore {
  readonly persistenceMode: "memory_starter_tier";
  getEntitlement(firebaseUid: string, provider: BillingProvider): EntitlementRecord | null;
  setEntitlement(record: EntitlementRecord): void;
  findByOrderId(provider: BillingProvider, orderId: string): EntitlementRecord | null;
  listByProvider(provider: BillingProvider): EntitlementRecord[];
  hasProcessedEvent(provider: BillingProvider, eventId: string): boolean;
  recordEvent(event: ProcessedBillingEvent): void;
  getMetrics(): BillingMetricsSnapshot;
  recordReconcileRun(driftCount: number): void;
}

const MAX_PROCESSED_EVENTS = 5000;

export class InMemoryEntitlementStore implements EntitlementStore {
  readonly persistenceMode = "memory_starter_tier" as const;
  private entitlements = new Map<string, EntitlementRecord>();
  private processedEvents = new Map<string, ProcessedBillingEvent>();
  private orderIndex = new Map<string, string>(); // provider:orderId -> uid:provider
  private counters = {
    eventsProcessed: 0,
    duplicatesIgnored: 0,
    outOfOrderIgnored: 0,
    unlinkedIgnored: 0,
    failures: 0,
    reconcileRuns: 0,
    reconcileDriftCount: 0,
    lastReconcileAtUtc: null as string | null,
  };

  private entKey(firebaseUid: string, provider: BillingProvider): string {
    return `${firebaseUid}:${provider}`;
  }

  getEntitlement(firebaseUid: string, provider: BillingProvider): EntitlementRecord | null {
    return this.entitlements.get(this.entKey(firebaseUid, provider)) || null;
  }

  setEntitlement(record: EntitlementRecord): void {
    const key = this.entKey(record.firebaseUid, record.provider);
    this.entitlements.set(key, record);
    for (const grant of record.sourceOrderGrants) {
      this.orderIndex.set(`${record.provider}:${grant.orderId}`, key);
    }
  }

  findByOrderId(provider: BillingProvider, orderId: string): EntitlementRecord | null {
    const key = this.orderIndex.get(`${provider}:${orderId}`);
    if (!key) return null;
    return this.entitlements.get(key) || null;
  }

  listByProvider(provider: BillingProvider): EntitlementRecord[] {
    const out: EntitlementRecord[] = [];
    for (const rec of this.entitlements.values()) {
      if (rec.provider === provider) out.push(rec);
    }
    return out;
  }

  hasProcessedEvent(provider: BillingProvider, eventId: string): boolean {
    return this.processedEvents.has(`${provider}:${eventId}`);
  }

  recordEvent(event: ProcessedBillingEvent): void {
    const key = `${event.provider}:${event.eventId}`;
    this.processedEvents.set(key, event);
    if (this.processedEvents.size > MAX_PROCESSED_EVENTS) {
      const oldestKey = this.processedEvents.keys().next().value;
      if (oldestKey) this.processedEvents.delete(oldestKey);
    }
    if (event.status === "processed") this.counters.eventsProcessed += 1;
    else if (event.status === "ignored_duplicate") this.counters.duplicatesIgnored += 1;
    else if (event.status === "ignored_out_of_order") this.counters.outOfOrderIgnored += 1;
    else if (event.status === "ignored_unlinked") this.counters.unlinkedIgnored += 1;
    else if (event.status === "failed") this.counters.failures += 1;
  }

  recordReconcileRun(driftCount: number): void {
    this.counters.reconcileRuns += 1;
    this.counters.reconcileDriftCount += driftCount;
    this.counters.lastReconcileAtUtc = new Date().toISOString();
  }

  getMetrics(): BillingMetricsSnapshot {
    return {
      persistenceMode: this.persistenceMode,
      ...this.counters,
      trackedShopifyEntitlements: this.listByProvider("shopify").length,
      trackedWhopEntitlements: this.listByProvider("whop").length,
    };
  }
}

// ============================================================================
// Shopify Prepaid Pass Webhook Lifecycle Processor (Idempotent & Out-of-Order Safe)
// ============================================================================

function extractOrderLinkToken(payload: any): string {
  const attrs: any[] = Array.isArray(payload?.note_attributes)
    ? payload.note_attributes
    : Array.isArray(payload?.custom_attributes)
    ? payload.custom_attributes
    : [];
  for (const attr of attrs) {
    const key = String(attr?.name || attr?.key || "").trim();
    if (key === "fg_link_token" && typeof attr?.value === "string") {
      return attr.value.trim();
    }
  }
  return "";
}

function recomputeShopifyEntitlementFromGrants(
  record: EntitlementRecord,
  nowMs: number,
  markCancelled = record.cancelAtPeriodEnd
): EntitlementRecord {
  const activeGrants = record.sourceOrderGrants.filter((g) => !g.refunded);
  if (activeGrants.length === 0) {
    return {
      ...record,
      cancelAtPeriodEnd: markCancelled,
      paidThroughAtUtc: null,
      status: "revoked",
      updatedAtUtc: new Date(nowMs).toISOString(),
    };
  }
  const latestEndMs = Math.max(...activeGrants.map((g) => g.endsAtMs));
  const isUnexpired = latestEndMs > nowMs;
  const nextStatus: EntitlementStatus = isUnexpired
    ? markCancelled
      ? "cancelled_active"
      : "active"
    : "expired";
  return {
    ...record,
    cancelAtPeriodEnd: markCancelled,
    paidThroughAtUtc: new Date(latestEndMs).toISOString(),
    status: nextStatus,
    updatedAtUtc: new Date(nowMs).toISOString(),
  };
}

function resolveGrantDurationDays(
  payload: any,
  cfg: ShopifyBillingConfig
): { variantId: string; durationDays: number; planId: string } | null {
  const lineItems: any[] = Array.isArray(payload?.line_items) ? payload.line_items : [];
  for (const item of lineItems) {
    const vid = normalizeShopifyId(item?.variant_id || item?.variant?.id || "");
    if (!vid) continue;
    if (cfg.yearlyVariantId && vid === cfg.yearlyVariantId) {
      return { variantId: vid, durationDays: 365, planId: "shopify_pass_yearly" };
    }
    if (cfg.monthlyVariantId && vid === cfg.monthlyVariantId) {
      return { variantId: vid, durationDays: 30, planId: "shopify_pass_monthly" };
    }
  }
  return null;
}

export interface WebhookProcessResult {
  status: ProcessedBillingEvent["status"];
  reason: string;
  entitlement?: EntitlementRecord;
}

export function processShopifyWebhookEvent(params: {
  store: EntitlementStore;
  topic: string;
  eventId: string;
  payload: any;
  config: ShopifyBillingConfig;
  signingSecret: string;
  nowMs?: number;
}): WebhookProcessResult {
  const nowMs = params.nowMs ?? Date.now();
  const topic = params.topic.trim().toLowerCase();
  const eventId = params.eventId.trim();
  const payload = params.payload || {};

  if (!eventId) {
    return { status: "failed", reason: "missing_event_id" };
  }

  // 1) Duplicate event protection
  if (params.store.hasProcessedEvent("shopify", eventId)) {
    params.store.recordEvent({
      eventId,
      provider: "shopify",
      topic,
      processedAtUtc: new Date(nowMs).toISOString(),
      status: "ignored_duplicate",
    });
    console.log(JSON.stringify({ event: "billing_duplicate_ignored", provider: "shopify", topic }));
    return { status: "ignored_duplicate", reason: "event_already_processed" };
  }

  const eventUpdatedAtMs = Date.parse(String(payload?.updated_at || payload?.processed_at || payload?.created_at || ""));
  const eventTimeMs = Number.isFinite(eventUpdatedAtMs) ? eventUpdatedAtMs : nowMs;
  const eventTimeIso = new Date(eventTimeMs).toISOString();

  // Helper to record outcome consistently
  const finish = (
    status: ProcessedBillingEvent["status"],
    reason: string,
    entitlement?: EntitlementRecord
  ): WebhookProcessResult => {
    params.store.recordEvent({
      eventId,
      provider: "shopify",
      topic,
      processedAtUtc: new Date(nowMs).toISOString(),
      status,
      detail: reason,
    });
    console.log(
      JSON.stringify({
        event: status === "processed" ? "billing_webhook_processed" : `billing_${status}`,
        provider: "shopify",
        topic,
        reason,
        uidHash: entitlement ? hashShort(entitlement.firebaseUid) : undefined,
      })
    );
    return { status, reason, entitlement };
  };

  // 2) orders/paid — grant or extend prepaid pass ONLY with valid signed fg_link_token
  if (topic === "orders/paid") {
    const financialStatus = String(payload?.financial_status || "").toLowerCase().trim();
    if (financialStatus !== "paid") {
      return finish("ignored_unlinked", `financial_status_${financialStatus || "missing"}`);
    }

    const orderId = normalizeShopifyId(payload?.id);
    if (!orderId) {
      return finish("failed", "missing_order_id");
    }

    // Never grant access by email address alone — require signed fg_link_token bound to Firebase uid
    const rawLinkToken = extractOrderLinkToken(payload);
    // Allow tokens created up to 24h before delayed webhook delivery (expiry checked against order creation time if present)
    const orderCreatedMs = Date.parse(String(payload?.created_at || ""));
    const tokenCheckTimeMs =
      Number.isFinite(orderCreatedMs) && orderCreatedMs > 0 ? orderCreatedMs : nowMs;
    const verifiedLink = verifyShopifyLinkToken(rawLinkToken, params.signingSecret, tokenCheckTimeMs);
    if (!verifiedLink) {
      return finish("ignored_unlinked", "missing_or_invalid_link_token");
    }

    const planMatch = resolveGrantDurationDays(payload, params.config);
    if (!planMatch) {
      return finish("ignored_unlinked", "variant_not_configured");
    }

    const existing = params.store.getEntitlement(verifiedLink.uid, "shopify");
    // Order-level idempotency: never double-grant the same order
    if (existing && existing.sourceOrderGrants.some((g) => g.orderId === orderId)) {
      return finish("ignored_duplicate", "order_already_granted", existing);
    }

    const currentValidEndMs = existing
      ? existing.sourceOrderGrants
          .filter((g) => !g.refunded)
          .reduce((max, g) => Math.max(max, g.endsAtMs), 0)
      : 0;
    const startsAtMs = currentValidEndMs > nowMs ? currentValidEndMs : nowMs;
    const endsAtMs = startsAtMs + planMatch.durationDays * 24 * 60 * 60 * 1000;

    const newGrant: PrepaidOrderGrant = {
      orderId,
      variantId: planMatch.variantId,
      durationDays: planMatch.durationDays,
      grantedAtUtc: new Date(nowMs).toISOString(),
      startsAtMs,
      endsAtMs,
      refunded: false,
    };

    const base: EntitlementRecord = existing || {
      provider: "shopify",
      firebaseUid: verifiedLink.uid,
      externalId: orderId,
      planId: planMatch.planId,
      status: "active",
      cancelAtPeriodEnd: false,
      trialEndsAtUtc: null, // Shopify trials remain disabled until SHOPIFY_TRIAL_ENABLED=true
      paidThroughAtUtc: null,
      sourceOrderGrants: [],
      lastEventAtUtc: eventTimeIso,
      lastEventId: eventId,
      manageUrl: params.config.accountUrl || null,
      updatedAtUtc: new Date(nowMs).toISOString(),
    };

    const updated: EntitlementRecord = recomputeShopifyEntitlementFromGrants(
      {
        ...base,
        externalId: orderId,
        planId: planMatch.planId,
        cancelAtPeriodEnd: false,
        sourceOrderGrants: [...base.sourceOrderGrants, newGrant],
        lastEventAtUtc:
          Date.parse(base.lastEventAtUtc) > eventTimeMs ? base.lastEventAtUtc : eventTimeIso,
        lastEventId: eventId,
        manageUrl: params.config.accountUrl || base.manageUrl,
      },
      nowMs,
      false
    );

    params.store.setEntitlement(updated);
    return finish("processed", "prepaid_pass_granted", updated);
  }

  // 3) orders/cancelled — preserve paid-through access after ordinary cancellation
  if (topic === "orders/cancelled") {
    const orderId = normalizeShopifyId(payload?.id);
    if (!orderId) return finish("failed", "missing_order_id");
    const existing = params.store.findByOrderId("shopify", orderId);
    if (!existing) return finish("ignored_unlinked", "order_not_tracked");

    const prevWatermarkMs = Date.parse(existing.lastEventAtUtc);
    if (Number.isFinite(prevWatermarkMs) && eventTimeMs < prevWatermarkMs) {
      return finish("ignored_out_of_order", "older_than_watermark", existing);
    }

    const updated = recomputeShopifyEntitlementFromGrants(
      {
        ...existing,
        lastEventAtUtc: eventTimeIso,
        lastEventId: eventId,
      },
      nowMs,
      true
    );
    params.store.setEntitlement(updated);
    return finish("processed", "cancellation_recorded_preserving_paid_through", updated);
  }

  // 4) refunds/create — revoke ONLY the refunded Shopify order's grant
  if (topic === "refunds/create") {
    const orderId = normalizeShopifyId(payload?.order_id);
    if (!orderId) return finish("failed", "missing_order_id");
    const existing = params.store.findByOrderId("shopify", orderId);
    if (!existing) return finish("ignored_unlinked", "order_not_tracked");

    const nextGrants = existing.sourceOrderGrants.map((g) =>
      g.orderId === orderId ? { ...g, refunded: true } : g
    );
    const updated = recomputeShopifyEntitlementFromGrants(
      {
        ...existing,
        sourceOrderGrants: nextGrants,
        lastEventAtUtc:
          Date.parse(existing.lastEventAtUtc) > eventTimeMs
            ? existing.lastEventAtUtc
            : eventTimeIso,
        lastEventId: eventId,
      },
      nowMs,
      existing.cancelAtPeriodEnd
    );
    params.store.setEntitlement(updated);
    return finish("processed", "refund_revoked_order_grant", updated);
  }

  // 5) orders/updated — catch delayed refunded/voided transitions safely with watermark
  if (topic === "orders/updated") {
    const orderId = normalizeShopifyId(payload?.id);
    if (!orderId) return finish("failed", "missing_order_id");
    const existing = params.store.findByOrderId("shopify", orderId);
    if (!existing) return finish("ignored_unlinked", "order_not_tracked");

    const prevWatermarkMs = Date.parse(existing.lastEventAtUtc);
    if (Number.isFinite(prevWatermarkMs) && eventTimeMs < prevWatermarkMs) {
      return finish("ignored_out_of_order", "older_than_watermark", existing);
    }

    const finStatus = String(payload?.financial_status || "").toLowerCase().trim();
    if (finStatus === "refunded" || finStatus === "voided") {
      const nextGrants = existing.sourceOrderGrants.map((g) =>
        g.orderId === orderId ? { ...g, refunded: true } : g
      );
      const updated = recomputeShopifyEntitlementFromGrants(
        {
          ...existing,
          sourceOrderGrants: nextGrants,
          lastEventAtUtc: eventTimeIso,
          lastEventId: eventId,
        },
        nowMs,
        existing.cancelAtPeriodEnd
      );
      params.store.setEntitlement(updated);
      return finish("processed", `order_updated_${finStatus}`, updated);
    }

    const updated = recomputeShopifyEntitlementFromGrants(
      {
        ...existing,
        lastEventAtUtc: eventTimeIso,
        lastEventId: eventId,
      },
      nowMs,
      existing.cancelAtPeriodEnd
    );
    params.store.setEntitlement(updated);
    return finish("processed", "order_updated_checked", updated);
  }

  return finish("ignored_unlinked", `unsupported_topic_${topic}`);
}

// ============================================================================
// Periodic Reconciliation (Catches Missed Refunds & Expired Grants)
// ============================================================================

export interface ReconciliationSummary {
  checkedAtUtc: string;
  ordersChecked: number;
  expiredUpdated: number;
  driftFixed: number;
  errors: number;
}

export async function runShopifyReconciliation(params: {
  store: EntitlementStore;
  fetchOrderStatus?: (orderId: string) => Promise<{ financialStatus: string; cancelledAt: string | null } | null>;
  nowMs?: number;
}): Promise<ReconciliationSummary> {
  const nowMs = params.nowMs ?? Date.now();
  const summary: ReconciliationSummary = {
    checkedAtUtc: new Date(nowMs).toISOString(),
    ordersChecked: 0,
    expiredUpdated: 0,
    driftFixed: 0,
    errors: 0,
  };

  const shopifyRecords = params.store.listByProvider("shopify");
  for (const record of shopifyRecords) {
    let mutated = false;
    let nextGrants = [...record.sourceOrderGrants];
    let markCancelled = record.cancelAtPeriodEnd;

    if (params.fetchOrderStatus) {
      for (let i = 0; i < nextGrants.length; i++) {
        const g = nextGrants[i];
        if (g.refunded) continue;
        summary.ordersChecked += 1;
        try {
          const live = await params.fetchOrderStatus(g.orderId);
          if (!live) continue;
          const fin = live.financialStatus.toLowerCase();
          if (fin === "refunded" || fin === "voided") {
            nextGrants[i] = { ...g, refunded: true };
            mutated = true;
            summary.driftFixed += 1;
          } else if (live.cancelledAt && !markCancelled) {
            markCancelled = true;
            mutated = true;
            summary.driftFixed += 1;
          }
        } catch {
          summary.errors += 1;
        }
      }
    }

    const recomputed = recomputeShopifyEntitlementFromGrants(
      { ...record, sourceOrderGrants: nextGrants },
      nowMs,
      markCancelled
    );

    if (recomputed.status !== record.status && recomputed.status === "expired") {
      summary.expiredUpdated += 1;
      mutated = true;
    }

    if (mutated) {
      params.store.setEntitlement(recomputed);
    }
  }

  params.store.recordReconcileRun(summary.driftFixed);
  console.log(JSON.stringify({ event: "billing_reconcile_run", ...summary }));
  return summary;
}

export const sharedEntitlementStore = new InMemoryEntitlementStore();
