import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import dns from "dns";
import net from "net";
import dotenv from "dotenv";
import Groq from "groq-sdk";
import { GoogleGenAI } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import {
  OWNER_EMAIL,
  VERIFIED_MODELS,
  classifyChatComplexity,
  classifyUpstreamError,
  getDashboardStats,
  getUtcMonthKey,
  getVisionPrimaryProvider,
  isModelUnavailable,
  isSpendCapReached,
  markModelUnavailable,
  recordAIAttempt,
  type AIFeatureBucket,
  type AITaskKey,
  type UserCohort,
} from "./server/aiTelemetry";
import {
  getShopifyBillingConfig,
  getWhopManageUrl,
  isEntitlementCurrentlyValid,
  processShopifyWebhookEvent,
  runShopifyReconciliation,
  sharedEntitlementStore,
  signShopifyLinkToken,
  verifyShopifyWebhookHmac,
} from "./server/billingEntitlements";

dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;

// Trust proxy headers from Cloud Run / reverse proxies
app.set("trust proxy", 1);

const ALLOWED_ORIGIN_PATTERNS = [
  /^https?:\/\/localhost(:\d+)?$/i,
  /^https?:\/\/127\.0\.0\.1(:\d+)?$/i,
  /^https:\/\/[a-z0-9.-]+\.run\.app$/i,
  /^https:\/\/[a-z0-9.-]+\.ai\.studio$/i,
  /^https:\/\/ai\.studio$/i,
  /^https:\/\/[a-z0-9.-]+\.aistudio\.google\.com$/i,
];

function isTrustedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== "MY_APP_URL") {
    try {
      if (new URL(appUrl).origin === origin) return true;
    } catch {
      // ignore invalid APP_URL
    }
  }
  return ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin));
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (isTrustedOrigin(origin)) {
        callback(null, origin ? origin : false);
      } else {
        callback(null, false);
      }
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Firebase-Token", "X-Whop-Token", "X-Shopify-Token", "X-Subscription-Token"],
  })
);
app.use(
  helmet({
    frameguard: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
        connectSrc: [
          "'self'",
          "https://api.open-meteo.com",
          "https://geocoding-api.open-meteo.com",
          "https:",
          "http:",
          "ws:",
          "wss:",
        ],
        frameAncestors: [
          "'self'",
          "https://*.google.com",
          "https://*.aistudio.google.com",
          "https://*.run.app",
          "https://ai.studio",
          "https://*.ai.studio",
        ],
      },
    },
  })
);

app.use(
  express.json({
    limit: "8mb",
    verify: (req, _res, buf) => {
      if (req.url && req.url.startsWith("/api/webhooks/")) {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "8mb" }));

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 150, // Abuse guard; per-user daily free limits are enforced separately below
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    default: true,
  },
  handler: (_req, res) => {
    res.status(429).json({
      error: "Too many requests — please wait a few minutes and try again.",
    });
  },
});

app.use("/api/identify-plant", aiLimiter);
app.use("/api/diagnose-leaf", aiLimiter);
app.use("/api/chat", aiLimiter);

// ============================================================================
// Provider-Agnostic Subscription Verification (Whop & Shopify) & Quota Controls
// ============================================================================

type SubscriptionProvider = "whop" | "shopify";

const WHOP_COMPANY_ID = process.env.WHOP_COMPANY_ID || "biz_wp3pZ82ZBLQnMs";
const WHOP_PRODUCT_ID = process.env.WHOP_PRODUCT_ID || "prod_s71cLIZuzuXr6";
const WHOP_MONTHLY_PLAN_ID = "plan_GXR9lKH0aFIOt";
const WHOP_YEARLY_PLAN_ID = "plan_DD9M5gwDv38tJ";
const WHOP_CHECKOUT_URLS = {
  monthly: "https://whop.com/checkout/ch_qXfxAK5bpWQeCwm/",
  yearly: "https://whop.com/checkout/ch_TdS8Lh1066p2s3d/",
};
const FIREBASE_PROJECT_ID = "ornate-dimension-kcjpc";

function getShopifyConfig() {
  const rawDomain = (process.env.SHOPIFY_STORE_DOMAIN || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const validDomain = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(rawDomain) ? rawDomain : "";
  const adminToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || "").trim();
  const premiumTag = (process.env.SHOPIFY_SUBSCRIPTION_TAG || "floraguide-premium").trim().toLowerCase();
  const trialTag = (process.env.SHOPIFY_TRIAL_TAG || "floraguide-trial").trim().toLowerCase();
  return {
    domain: validDomain,
    adminToken,
    premiumTag,
    trialTag,
    configured: Boolean(validDomain && adminToken),
  };
}

const DAILY_FREE_LIMITS = {
  identify: 5,
  doctor: 3,
  chat: 20,
} as const;
type AIFeatureKey = keyof typeof DAILY_FREE_LIMITS;

function parsePositiveIntEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// Conservative starting beta allowances (configurable via env until real costs are measured)
function getBetaAllowances() {
  return {
    freeDaily: { ...DAILY_FREE_LIMITS },
    trialTotal: {
      identify: parsePositiveIntEnv("TRIAL_IDENTIFY_LIMIT", 10),
      doctor: parsePositiveIntEnv("TRIAL_DOCTOR_LIMIT", 8),
      chat: parsePositiveIntEnv("TRIAL_CHAT_LIMIT", 30),
    },
    paidMonthly: {
      identify: parsePositiveIntEnv("PREMIUM_IDENTIFY_MONTHLY", 80),
      doctor: parsePositiveIntEnv("PREMIUM_DOCTOR_MONTHLY", 40),
      chat: parsePositiveIntEnv("PREMIUM_CHAT_MONTHLY", 400),
    },
  };
}

// Server-side input abuse caps
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded
const MAX_CHAT_MESSAGE_CHARS = 2000;
const MAX_CHAT_HISTORY_TURNS = 10;
const MAX_CHAT_HISTORY_TOTAL_CHARS = 8000;
const MAX_NOTES_CHARS = 600;
const CHAT_TIMEOUT_MS = 12000;
const VISION_TIMEOUT_MS = 20000;

// Server-side signing secret for verified Whop & Shopify session tokens (kept strictly in memory if unset)
const ENTITLEMENT_TOKEN_SIGNING_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const ENTITLEMENT_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

interface EntitlementTokenPayload {
  provider: SubscriptionProvider;
  externalId: string;
  membershipId?: string; // legacy compatibility alias for whop_v1 tokens
  email: string;
  planId: string;
  status: string;
  trialEndsAtMs?: number | null;
  periodEndsAtMs?: number | null;
  exp: number;
}

interface VerifiedEntitlement {
  provider: SubscriptionProvider;
  externalId: string;
  status: "active" | "trialing";
  productId: string;
  planId: string;
  planName: string;
  email: string;
  trialEndsAtMs: number | null;
  periodEndsAtMs: number | null;
}

interface WhopMembershipSummary {
  id: string;
  status: string;
  productId: string;
  planId: string;
  email: string;
  isActive: boolean;
  trialEndsAtMs: number | null;
  periodEndsAtMs: number | null;
}

// Parse Unix seconds/ms or ISO timestamps safely
function parseTimestampMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value < 1_000_000_000_000 ? Math.round(value * 1000) : Math.round(value);
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) {
        return num < 1_000_000_000_000 ? Math.round(num * 1000) : Math.round(num);
      }
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

function isEntitlementExpired(
  status: string,
  trialEndsAtMs: number | null | undefined,
  periodEndsAtMs: number | null | undefined,
  nowMs = Date.now()
): boolean {
  if (status === "trialing" && typeof trialEndsAtMs === "number" && trialEndsAtMs <= nowMs) {
    return true;
  }
  if (typeof periodEndsAtMs === "number" && periodEndsAtMs <= nowMs) {
    return true;
  }
  return false;
}

function normalizeQuotaExternalId(externalId: string): string {
  return externalId.trim().toLowerCase().replace(/[^a-z0-9_:\-]/g, "_").slice(0, 128);
}

// Cache Google's Firebase public signing certificates
let firebaseCertCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (firebaseCertCache && now < firebaseCertCache.expiresAt) {
    return firebaseCertCache.certs;
  }
  const resp = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    { signal: AbortSignal.timeout(5000) }
  );
  if (!resp.ok) {
    throw new Error(`Failed to load Firebase signing certificates (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  firebaseCertCache = { certs, expiresAt: now + Math.max(60_000, ttlMs) };
  return certs;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));

    if (header?.alg !== "RS256" || typeof header?.kid !== "string") return null;

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureBuf = Buffer.from(sigB64, "base64url");
    if (!verifier.verify(certPem, signatureBuf)) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload?.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload?.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload?.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload?.iat !== "number" || payload.iat > nowSec + 300) return null;
    if (typeof payload?.sub !== "string" || payload.sub.length === 0) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email.toLowerCase().trim() : null,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

function signEntitlementToken(payload: EntitlementTokenPayload): string {
  const prefix = payload.provider === "shopify" ? "shopify_v1" : "whop_v1";
  const nowMs = Date.now();
  let cappedExp = Math.min(payload.exp, nowMs + ENTITLEMENT_TOKEN_TTL_MS);
  if (payload.status === "trialing" && typeof payload.trialEndsAtMs === "number") {
    cappedExp = Math.min(cappedExp, payload.trialEndsAtMs);
  }
  if (typeof payload.periodEndsAtMs === "number") {
    cappedExp = Math.min(cappedExp, payload.periodEndsAtMs);
  }
  const normalizedPayload: EntitlementTokenPayload = {
    ...payload,
    membershipId: payload.provider === "whop" ? payload.externalId : payload.membershipId,
    exp: Math.max(nowMs + 1000, cappedExp),
  };
  const payloadB64 = Buffer.from(JSON.stringify(normalizedPayload), "utf8").toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", ENTITLEMENT_TOKEN_SIGNING_SECRET)
    .update(`${prefix}.${payloadB64}`)
    .digest("base64url");
  return `${prefix}.${payloadB64}.${sigB64}`;
}

function verifyEntitlementToken(token: string, expectedProvider?: SubscriptionProvider): EntitlementTokenPayload | null {
  try {
    const isWhop = token.startsWith("whop_v1.");
    const isShopify = token.startsWith("shopify_v1.");
    if (!isWhop && !isShopify) return null;
    const provider: SubscriptionProvider = isShopify ? "shopify" : "whop";
    if (expectedProvider && provider !== expectedProvider) return null;

    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [prefix, payloadB64, sigB64] = parts;

    const expectedSigB64 = crypto
      .createHmac("sha256", ENTITLEMENT_TOKEN_SIGNING_SECRET)
      .update(`${prefix}.${payloadB64}`)
      .digest("base64url");
    let sigValid = false;
    const sigBuf = Buffer.from(sigB64, "utf8");
    const expectedBuf = Buffer.from(expectedSigB64, "utf8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      sigValid = true;
    }

    // Legacy fallback check for pre-existing whop_v1 tokens signed without prefix
    if (!sigValid && isWhop) {
      const legacySigB64 = crypto
        .createHmac("sha256", ENTITLEMENT_TOKEN_SIGNING_SECRET)
        .update(payloadB64)
        .digest("base64url");
      const legacyBuf = Buffer.from(legacySigB64, "utf8");
      if (sigBuf.length === legacyBuf.length && crypto.timingSafeEqual(sigBuf, legacyBuf)) {
        sigValid = true;
      }
    }

    if (!sigValid) return null;

    const raw = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Partial<EntitlementTokenPayload>;
    const externalId =
      typeof raw.externalId === "string" && raw.externalId.trim()
        ? raw.externalId.trim()
        : typeof raw.membershipId === "string" && raw.membershipId.trim()
        ? raw.membershipId.trim()
        : "";
    const status = String(raw.status || "").toLowerCase().trim();
    const nowMs = Date.now();
    if (
      !raw ||
      !externalId ||
      typeof raw.exp !== "number" ||
      raw.exp <= nowMs ||
      isEntitlementExpired(status, raw.trialEndsAtMs ?? null, raw.periodEndsAtMs ?? null, nowMs)
    ) {
      return null;
    }

    return {
      provider,
      externalId,
      membershipId: provider === "whop" ? externalId : undefined,
      email: typeof raw.email === "string" ? raw.email.toLowerCase().trim() : "",
      planId: typeof raw.planId === "string" ? raw.planId : "",
      status: status || "active",
      trialEndsAtMs: typeof raw.trialEndsAtMs === "number" ? raw.trialEndsAtMs : null,
      periodEndsAtMs: typeof raw.periodEndsAtMs === "number" ? raw.periodEndsAtMs : null,
      exp: raw.exp,
    };
  } catch {
    return null;
  }
}

function normalizeWhopMembership(raw: any): WhopMembershipSummary | null {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string") return null;
  const status = String(raw.status || "").toLowerCase().trim();
  const productId = String(raw.product?.id || raw.product_id || "").trim();
  const planId = String(raw.plan?.id || raw.plan_id || "").trim();
  const email = String(raw.user?.email || raw.email || "").toLowerCase().trim();
  const matchesProduct =
    productId === WHOP_PRODUCT_ID ||
    (!productId && (planId === WHOP_MONTHLY_PLAN_ID || planId === WHOP_YEARLY_PLAN_ID));

  const explicitTrialEnd =
    parseTimestampMs(raw.trial_end) ?? parseTimestampMs(raw.trial_ends_at);
  const periodEndsAtMs =
    parseTimestampMs(raw.renewal_period_end) ??
    parseTimestampMs(raw.current_period_end) ??
    parseTimestampMs(raw.expires_at) ??
    parseTimestampMs(raw.valid_until) ??
    explicitTrialEnd;
  const trialEndsAtMs =
    status === "trialing" ? explicitTrialEnd ?? periodEndsAtMs : explicitTrialEnd;

  const statusAllowed =
    status === "active" || status === "trialing" || (status === "" && raw.valid === true);
  const expired =
    (status === "trialing" && isEntitlementExpired("trialing", trialEndsAtMs, periodEndsAtMs)) ||
    (raw.valid === false) ||
    (status === "active" && periodEndsAtMs !== null && periodEndsAtMs <= Date.now() && raw.valid !== true);
  const isActive = matchesProduct && statusAllowed && !expired;

  return {
    id: raw.id,
    status: status || (raw.valid ? "active" : "inactive"),
    productId,
    planId,
    email,
    isActive,
    trialEndsAtMs,
    periodEndsAtMs,
  };
}

function formatPlanName(
  provider: SubscriptionProvider,
  planId: string | null | undefined,
  status: string | null | undefined
): string {
  const trialSuffix = status === "trialing" ? " (Free Trial)" : "";
  if (provider === "shopify") {
    return `Flora Guide Premium (Shopify)${trialSuffix}`;
  }
  if (planId === WHOP_YEARLY_PLAN_ID) return `Flora Guide Premium Yearly${trialSuffix}`;
  if (planId === WHOP_MONTHLY_PLAN_ID) return `Flora Guide Premium Monthly${trialSuffix}`;
  return `Flora Guide Premium${trialSuffix}`;
}

// Short-lived cache (60s) for Whop & Shopify membership verification lookups
const whopLookupCache = new Map<string, { membership: WhopMembershipSummary | null; expiresAt: number }>();
const shopifyLookupCache = new Map<string, { entitlement: VerifiedEntitlement | null; expiresAt: number }>();
const PROVIDER_CACHE_TTL_MS = 60_000;

async function fetchWhopMembershipById(
  membershipId: string,
  bypassCache = false
): Promise<WhopMembershipSummary | null> {
  if (!/^mem_[A-Za-z0-9]{4,64}$/.test(membershipId)) return null;
  const apiKey = process.env.WHOP_API_KEY?.trim();
  if (!apiKey) return null;

  const cacheKey = `id:${membershipId}`;
  const now = Date.now();
  if (!bypassCache) {
    const cached = whopLookupCache.get(cacheKey);
    if (cached && now < cached.expiresAt) return cached.membership;
  }

  const resp = await fetch(`https://api.whop.com/api/v1/memberships/${encodeURIComponent(membershipId)}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(7000),
  });

  if (resp.status === 404) {
    whopLookupCache.set(cacheKey, { membership: null, expiresAt: now + PROVIDER_CACHE_TTL_MS });
    return null;
  }
  if (!resp.ok) {
    throw new Error(`Whop API responded with HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const normalized = normalizeWhopMembership(data);
  whopLookupCache.set(cacheKey, { membership: normalized, expiresAt: now + PROVIDER_CACHE_TTL_MS });
  return normalized;
}

async function fetchActiveWhopMembershipByEmail(
  email: string,
  bypassCache = false
): Promise<WhopMembershipSummary | null> {
  const normalizedEmail = email.toLowerCase().trim();
  if (!normalizedEmail) return null;
  const apiKey = process.env.WHOP_API_KEY?.trim();
  if (!apiKey) return null;

  const cacheKey = `email:${normalizedEmail}`;
  const now = Date.now();
  if (!bypassCache) {
    const cached = whopLookupCache.get(cacheKey);
    if (cached && now < cached.expiresAt) return cached.membership;
  }

  let cursor: string | null = null;
  let pagesChecked = 0;
  let matched: WhopMembershipSummary | null = null;

  while (pagesChecked < 5 && !matched) {
    pagesChecked += 1;
    const url = new URL("https://api.whop.com/api/v1/memberships");
    if (WHOP_COMPANY_ID) {
      url.searchParams.set("company_id", WHOP_COMPANY_ID);
    }
    url.searchParams.append("product_ids[]", WHOP_PRODUCT_ID);
    url.searchParams.append("statuses[]", "active");
    url.searchParams.append("statuses[]", "trialing");
    url.searchParams.set("first", "100");
    if (cursor) {
      url.searchParams.set("after", cursor);
    }

    let resp = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(7000),
    });

    if (resp.status === 400 && pagesChecked === 1) {
      resp = await fetch("https://api.whop.com/api/v1/memberships?first=100", {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(7000),
      });
    }

    if (!resp.ok) {
      throw new Error(`Whop membership list failed with HTTP ${resp.status}`);
    }

    const body = (await resp.json()) as any;
    const items: any[] = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
    for (const item of items) {
      const m = normalizeWhopMembership(item);
      if (m && m.isActive && m.email && m.email === normalizedEmail) {
        matched = m;
        break;
      }
    }

    const hasNext = Boolean(body?.page_info?.has_next_page && body?.page_info?.end_cursor);
    if (!hasNext) break;
    cursor = String(body.page_info.end_cursor);
  }

  whopLookupCache.set(cacheKey, { membership: matched, expiresAt: now + PROVIDER_CACHE_TTL_MS });
  return matched;
}

// Optional Shopify Admin GraphQL verifier (active ONLY when SHOPIFY_STORE_DOMAIN + SHOPIFY_ADMIN_ACCESS_TOKEN are set)
async function queryShopifyAdminGraphql(query: string, variables: Record<string, unknown>): Promise<any> {
  const cfg = getShopifyConfig();
  if (!cfg.configured) return null;
  const endpoint = `https://${cfg.domain}/admin/api/2025-01/graphql.json`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": cfg.adminToken,
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) {
    throw new Error(`Shopify Admin API responded with HTTP ${resp.status}`);
  }
  const body = (await resp.json()) as any;
  if (Array.isArray(body?.errors) && body.errors.length > 0) {
    throw new Error(String(body.errors[0]?.message || "Shopify GraphQL error"));
  }
  return body?.data || null;
}

function normalizeShopifyCustomerEntitlement(
  customer: any,
  emailFallback: string,
  expectedExternalId?: string
): VerifiedEntitlement | null {
  if (!customer || typeof customer !== "object" || typeof customer.id !== "string") return null;
  const cfg = getShopifyConfig();
  const tags: string[] = Array.isArray(customer.tags)
    ? customer.tags.map((t: unknown) => String(t || "").trim().toLowerCase())
    : [];
  const email = String(customer.email || emailFallback || "").toLowerCase().trim();
  const hasPremiumTag = Boolean(cfg.premiumTag && tags.includes(cfg.premiumTag));
  const hasTrialTag = Boolean(cfg.trialTag && tags.includes(cfg.trialTag));

  const trialMeta = customer.trialEndsAt?.value ?? null;
  const periodMeta = customer.periodEndsAt?.value ?? null;
  const trialEndsAtMs = parseTimestampMs(trialMeta);
  const periodEndsAtMs = parseTimestampMs(periodMeta);

  // Also check active Shopify subscription contracts when scope allows
  const contracts: any[] = Array.isArray(customer.subscriptionContracts?.nodes)
    ? customer.subscriptionContracts.nodes
    : [];
  const activeContract = contracts.find(
    (c) => String(c?.status || "").toUpperCase() === "ACTIVE"
  );

  if (!activeContract && !hasPremiumTag && !hasTrialTag) {
    return null;
  }

  const rawId = activeContract?.id || customer.id;
  const externalId = normalizeQuotaExternalId(String(rawId));
  if (
    expectedExternalId &&
    normalizeQuotaExternalId(expectedExternalId) !== externalId &&
    normalizeQuotaExternalId(customer.id) !== normalizeQuotaExternalId(expectedExternalId)
  ) {
    return null;
  }

  const nextBillingMs = parseTimestampMs(activeContract?.nextBillingDate);
  const isTrial = !activeContract && hasTrialTag && !hasPremiumTag;
  const status: "active" | "trialing" = isTrial ? "trialing" : "active";
  const resolvedPeriodEnd = nextBillingMs ?? periodEndsAtMs;
  const resolvedTrialEnd = isTrial ? trialEndsAtMs ?? periodEndsAtMs : trialEndsAtMs;

  // Enforce verified trial expiration (fail closed if a trial tag has expired)
  if (status === "trialing" && isEntitlementExpired("trialing", resolvedTrialEnd, resolvedPeriodEnd)) {
    return null;
  }
  if (status === "active" && resolvedPeriodEnd !== null && resolvedPeriodEnd <= Date.now()) {
    return null;
  }

  return {
    provider: "shopify",
    externalId,
    status,
    productId: cfg.domain,
    planId: activeContract ? "shopify_subscription" : isTrial ? "shopify_trial" : "shopify_premium",
    planName: formatPlanName("shopify", null, status),
    email,
    trialEndsAtMs: resolvedTrialEnd,
    periodEndsAtMs: resolvedPeriodEnd,
  };
}

async function fetchActiveShopifyEntitlementByEmail(
  email: string,
  expectedExternalId?: string,
  bypassCache = false
): Promise<VerifiedEntitlement | null> {
  const cfg = getShopifyConfig();
  const normalizedEmail = email.toLowerCase().trim();
  if (!cfg.configured || !normalizedEmail) return null;

  const cacheKey = `email:${normalizedEmail}:${expectedExternalId || ""}`;
  const now = Date.now();
  if (!bypassCache) {
    const cached = shopifyLookupCache.get(cacheKey);
    if (cached && now < cached.expiresAt) return cached.entitlement;
  }

  const safeEmailQuery = normalizedEmail.replace(/["\\]/g, "");
  const data = await queryShopifyAdminGraphql(
    `query FloraGuideLookupCustomer($query: String!) {
      customers(first: 1, query: $query) {
        nodes {
          id
          email
          tags
          trialEndsAt: metafield(namespace: "floraguide", key: "trial_ends_at") { value }
          periodEndsAt: metafield(namespace: "floraguide", key: "period_ends_at") { value }
          subscriptionContracts(first: 5) {
            nodes {
              id
              status
              nextBillingDate
            }
          }
        }
      }
    }`,
    { query: `email:${safeEmailQuery}` }
  );

  const node = data?.customers?.nodes?.[0] || null;
  const entitlement = normalizeShopifyCustomerEntitlement(node, normalizedEmail, expectedExternalId);
  shopifyLookupCache.set(cacheKey, { entitlement, expiresAt: now + PROVIDER_CACHE_TTL_MS });
  return entitlement;
}

// Per-cohort usage trackers (in-memory on Starter Tier; key trial/paid strictly by verified provider + externalId)
interface UsageBucket {
  periodKey: string;
  identify: number;
  doctor: number;
  chat: number;
}
const dailyUsageStore = new Map<string, UsageBucket>();
const trialUsageStore = new Map<string, UsageBucket>();
const monthlyPaidUsageStore = new Map<string, UsageBucket>();

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

function getNextUtcMonthIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
  return next.toISOString();
}

function getUsageBucket(quotaKey: string): UsageBucket {
  const today = getUtcDateKey();
  const existing = dailyUsageStore.get(quotaKey);
  if (!existing || existing.periodKey !== today) {
    const fresh: UsageBucket = { periodKey: today, identify: 0, doctor: 0, chat: 0 };
    dailyUsageStore.set(quotaKey, fresh);
    return fresh;
  }
  return existing;
}

function getTrialUsageBucket(quotaKey: string): UsageBucket {
  const existing = trialUsageStore.get(quotaKey);
  if (!existing) {
    const fresh: UsageBucket = { periodKey: "trial", identify: 0, doctor: 0, chat: 0 };
    trialUsageStore.set(quotaKey, fresh);
    return fresh;
  }
  return existing;
}

function getMonthlyPaidUsageBucket(quotaKey: string): UsageBucket {
  const monthKey = getUtcMonthKey();
  const existing = monthlyPaidUsageStore.get(quotaKey);
  if (!existing || existing.periodKey !== monthKey) {
    const fresh: UsageBucket = { periodKey: monthKey, identify: 0, doctor: 0, chat: 0 };
    monthlyPaidUsageStore.set(quotaKey, fresh);
    return fresh;
  }
  return existing;
}

function getBucketForCohort(cohort: UserCohort, quotaKey: string): UsageBucket {
  return cohort === "paid"
    ? getMonthlyPaidUsageBucket(quotaKey)
    : cohort === "trial"
    ? getTrialUsageBucket(quotaKey)
    : getUsageBucket(quotaKey);
}

interface AccessContext {
  actorKey: string;
  quotaKey: string;
  cohort: UserCohort;
  isPremium: boolean;
  subscriptionProvider: SubscriptionProvider | null;
  subscriptionStatus: "active" | "trialing" | "free";
  planId: string | null;
  planName: string | null;
  membershipId: string | null; // Whop membership ID or Shopify external ID
  trialEndsAtUtc: string | null;
  periodEndsAtUtc: string | null;
  whopConfigured: boolean;
  shopifyConfigured: boolean;
  shopifyCheckoutEnabled: boolean;
  shopifyTrialEnabled: boolean;
  manageUrl: string | null;
  cancelAtPeriodEnd: boolean;
  verifiedEmail: string | null;
  usage: { identify: number; doctor: number; chat: number };
  limits: { identify: number; doctor: number; chat: number };
  remaining: { identify: number; doctor: number; chat: number };
  planAllowances: ReturnType<typeof getBetaAllowances>;
  allowancePeriod: "daily" | "trial" | "monthly";
  resetsAtUtc: string;
}

interface QuotaReservation {
  ctx: AccessContext;
  refund: () => void;
}

async function resolveAccessContext(req: express.Request, bypassCache = false): Promise<AccessContext> {
  const whopConfigured = Boolean(process.env.WHOP_API_KEY?.trim());
  const shopifyCfg = getShopifyConfig();
  const authHeader = req.headers.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const firebaseTokenHeader =
    typeof req.headers["x-firebase-token"] === "string" ? req.headers["x-firebase-token"].trim() : "";
  const whopTokenHeader =
    typeof req.headers["x-whop-token"] === "string" ? req.headers["x-whop-token"].trim() : "";
  const shopifyTokenHeader =
    typeof req.headers["x-shopify-token"] === "string" ? req.headers["x-shopify-token"].trim() : "";
  const unifiedSubHeader =
    typeof req.headers["x-subscription-token"] === "string" ? req.headers["x-subscription-token"].trim() : "";

  const whopToken =
    whopTokenHeader ||
    (unifiedSubHeader.startsWith("whop_v1.") ? unifiedSubHeader : "") ||
    (bearer.startsWith("whop_v1.") ? bearer : "");
  const shopifyToken =
    shopifyTokenHeader ||
    (unifiedSubHeader.startsWith("shopify_v1.") ? unifiedSubHeader : "") ||
    (bearer.startsWith("shopify_v1.") ? bearer : "");
  const firebaseToken =
    firebaseTokenHeader ||
    (!bearer.startsWith("whop_v1.") && !bearer.startsWith("shopify_v1.") ? bearer : "");

  const firebaseUser = firebaseToken ? await verifyFirebaseIdToken(firebaseToken) : null;
  const whopTokenPayload = whopToken ? verifyEntitlementToken(whopToken, "whop") : null;
  const shopifyTokenPayload = shopifyToken ? verifyEntitlementToken(shopifyToken, "shopify") : null;

  let entitlement: VerifiedEntitlement | null = null;

  // 1) Check Whop session token (live verification when configured, expiry-checked fallback)
  if (whopTokenPayload) {
    if (whopConfigured) {
      try {
        const liveMembership = await fetchWhopMembershipById(whopTokenPayload.externalId, bypassCache);
        if (liveMembership?.isActive) {
          const liveStatus: "active" | "trialing" =
            liveMembership.status === "trialing" ? "trialing" : "active";
          entitlement = {
            provider: "whop",
            externalId: liveMembership.id,
            status: liveStatus,
            productId: liveMembership.productId,
            planId: liveMembership.planId || whopTokenPayload.planId,
            planName: formatPlanName("whop", liveMembership.planId || whopTokenPayload.planId, liveStatus),
            email: liveMembership.email || whopTokenPayload.email,
            trialEndsAtMs: liveMembership.trialEndsAtMs,
            periodEndsAtMs: liveMembership.periodEndsAtMs,
          };
        }
      } catch (err) {
        console.warn("Whop live membership check fallback to valid short-lived session:", err);
        const fallbackStatus: "active" | "trialing" =
          whopTokenPayload.status === "trialing" ? "trialing" : "active";
        if (
          !isEntitlementExpired(
            fallbackStatus,
            whopTokenPayload.trialEndsAtMs ?? null,
            whopTokenPayload.periodEndsAtMs ?? null
          )
        ) {
          entitlement = {
            provider: "whop",
            externalId: whopTokenPayload.externalId,
            status: fallbackStatus,
            productId: WHOP_PRODUCT_ID,
            planId: whopTokenPayload.planId,
            planName: formatPlanName("whop", whopTokenPayload.planId, fallbackStatus),
            email: whopTokenPayload.email,
            trialEndsAtMs: whopTokenPayload.trialEndsAtMs ?? null,
            periodEndsAtMs: whopTokenPayload.periodEndsAtMs ?? null,
          };
        }
      }
    } else {
      const fallbackStatus: "active" | "trialing" =
        whopTokenPayload.status === "trialing" ? "trialing" : "active";
      if (
        !isEntitlementExpired(
          fallbackStatus,
          whopTokenPayload.trialEndsAtMs ?? null,
          whopTokenPayload.periodEndsAtMs ?? null
        )
      ) {
        entitlement = {
          provider: "whop",
          externalId: whopTokenPayload.externalId,
          status: fallbackStatus,
          productId: WHOP_PRODUCT_ID,
          planId: whopTokenPayload.planId,
          planName: formatPlanName("whop", whopTokenPayload.planId, fallbackStatus),
          email: whopTokenPayload.email,
          trialEndsAtMs: whopTokenPayload.trialEndsAtMs ?? null,
          periodEndsAtMs: whopTokenPayload.periodEndsAtMs ?? null,
        };
      }
    }
  }

  // 2) Check Shopify session token (live verification when configured, expiry-checked fallback)
  if (!entitlement && shopifyTokenPayload && shopifyCfg.configured) {
    try {
      const liveShopify = await fetchActiveShopifyEntitlementByEmail(
        shopifyTokenPayload.email,
        shopifyTokenPayload.externalId,
        bypassCache
      );
      if (liveShopify) {
        entitlement = liveShopify;
      }
    } catch (err) {
      console.warn("Shopify live entitlement check fallback to valid short-lived session:", err);
      const fallbackStatus: "active" | "trialing" =
        shopifyTokenPayload.status === "trialing" ? "trialing" : "active";
      if (
        !isEntitlementExpired(
          fallbackStatus,
          shopifyTokenPayload.trialEndsAtMs ?? null,
          shopifyTokenPayload.periodEndsAtMs ?? null
        )
      ) {
        entitlement = {
          provider: "shopify",
          externalId: shopifyTokenPayload.externalId,
          status: fallbackStatus,
          productId: shopifyCfg.domain,
          planId: shopifyTokenPayload.planId,
          planName: formatPlanName("shopify", shopifyTokenPayload.planId, fallbackStatus),
          email: shopifyTokenPayload.email,
          trialEndsAtMs: shopifyTokenPayload.trialEndsAtMs ?? null,
          periodEndsAtMs: shopifyTokenPayload.periodEndsAtMs ?? null,
        };
      }
    }
  }

  // 3) Verified Firebase email lookup (Whop first, then Shopify if configured)
  if (!entitlement && firebaseUser?.email && firebaseUser.emailVerified) {
    if (whopConfigured) {
      try {
        const emailMembership = await fetchActiveWhopMembershipByEmail(firebaseUser.email, bypassCache);
        if (emailMembership?.isActive) {
          const emailStatus: "active" | "trialing" =
            emailMembership.status === "trialing" ? "trialing" : "active";
          entitlement = {
            provider: "whop",
            externalId: emailMembership.id,
            status: emailStatus,
            productId: emailMembership.productId,
            planId: emailMembership.planId || "",
            planName: formatPlanName("whop", emailMembership.planId || "", emailStatus),
            email: emailMembership.email || firebaseUser.email,
            trialEndsAtMs: emailMembership.trialEndsAtMs,
            periodEndsAtMs: emailMembership.periodEndsAtMs,
          };
        }
      } catch (err) {
        console.warn("Whop email lookup warning:", err);
      }
    }

    if (!entitlement && shopifyCfg.configured) {
      try {
        const shopifyEmailEnt = await fetchActiveShopifyEntitlementByEmail(
          firebaseUser.email,
          undefined,
          bypassCache
        );
        if (shopifyEmailEnt) {
          entitlement = shopifyEmailEnt;
        }
      } catch (err) {
        console.warn("Shopify email lookup warning:", err);
      }
    }
  }

  const shopifyBillingCfg = getShopifyBillingConfig();
  let cancelAtPeriodEnd = false;
  let manageUrl: string | null = null;

  // 4) Check server-verified Shopify Prepaid Pass entitlement bound to Firebase uid
  // (Additive OR — never overwrites an active Whop entitlement)
  if (!entitlement && firebaseUser?.uid) {
    const storedShopify = sharedEntitlementStore.getEntitlement(firebaseUser.uid, "shopify");
    if (isEntitlementCurrentlyValid(storedShopify, Date.now(), shopifyBillingCfg.trialEnabled) && storedShopify) {
      const paidEndMs = storedShopify.paidThroughAtUtc ? Date.parse(storedShopify.paidThroughAtUtc) : null;
      const trialEndMs = storedShopify.trialEndsAtUtc ? Date.parse(storedShopify.trialEndsAtUtc) : null;
      entitlement = {
        provider: "shopify",
        externalId: storedShopify.externalId,
        status: storedShopify.status === "trialing" ? "trialing" : "active",
        productId: shopifyBillingCfg.storeDomain,
        planId: storedShopify.planId || "shopify_pass",
        planName: formatPlanName("shopify", storedShopify.planId, storedShopify.status === "trialing" ? "trialing" : "active"),
        email: firebaseUser.email || "",
        trialEndsAtMs: trialEndMs && Number.isFinite(trialEndMs) ? trialEndMs : null,
        periodEndsAtMs: paidEndMs && Number.isFinite(paidEndMs) ? paidEndMs : null,
      };
      cancelAtPeriodEnd = Boolean(storedShopify.cancelAtPeriodEnd);
      manageUrl = storedShopify.manageUrl || shopifyBillingCfg.accountUrl || null;
    }
  }

  // Strictly require a verified provider + externalId to grant trial or paid allowances
  const hasVerifiedEntitlement = Boolean(entitlement && entitlement.externalId);
  const isPremium = hasVerifiedEntitlement;
  const subscriptionStatus: "active" | "trialing" | "free" =
    hasVerifiedEntitlement && entitlement ? entitlement.status : "free";
  const subscriptionProvider: SubscriptionProvider | null =
    hasVerifiedEntitlement && entitlement ? entitlement.provider : null;

  if (subscriptionProvider === "whop" && !manageUrl) {
    manageUrl = getWhopManageUrl();
  } else if (subscriptionProvider === "shopify" && !manageUrl) {
    manageUrl = shopifyBillingCfg.accountUrl || null;
  }

  const cohort: UserCohort =
    subscriptionStatus === "active"
      ? "paid"
      : subscriptionStatus === "trialing"
      ? "trial"
      : "free";

  const freeActorKey = firebaseUser
    ? `user:${firebaseUser.uid}`
    : `ip:${req.ip || req.socket.remoteAddress || "unknown"}`;

  // Trial and Paid quotas are keyed strictly by verified provider + externalId (never Firebase UID!)
  const entitlementKey =
    hasVerifiedEntitlement && entitlement
      ? `${entitlement.provider}:${normalizeQuotaExternalId(entitlement.externalId)}`
      : null;

  const quotaKey =
    cohort === "paid" && entitlementKey
      ? `paid:${getUtcMonthKey()}:${entitlementKey}`
      : cohort === "trial" && entitlementKey
      ? `trial:${entitlementKey}`
      : `free:${getUtcDateKey()}:${freeActorKey}`;

  // Telemetry actor key uses entitlementKey for paid/trial so per-customer cost tracks each subscription once
  const actorKey = entitlementKey || freeActorKey;

  const planAllowances = getBetaAllowances();
  const bucket = getBucketForCohort(cohort, quotaKey);

  const activeLimits =
    cohort === "paid"
      ? planAllowances.paidMonthly
      : cohort === "trial"
      ? planAllowances.trialTotal
      : planAllowances.freeDaily;

  const allowancePeriod: "daily" | "trial" | "monthly" =
    cohort === "paid" ? "monthly" : cohort === "trial" ? "trial" : "daily";

  const trialEndsAtUtc =
    entitlement?.trialEndsAtMs != null ? new Date(entitlement.trialEndsAtMs).toISOString() : null;
  const periodEndsAtUtc =
    entitlement?.periodEndsAtMs != null ? new Date(entitlement.periodEndsAtMs).toISOString() : null;

  const resetsAtUtc =
    cohort === "paid"
      ? periodEndsAtUtc || getNextUtcMonthIso()
      : cohort === "trial"
      ? trialEndsAtUtc || getNextUtcMidnightIso()
      : getNextUtcMidnightIso();

  return {
    actorKey,
    quotaKey,
    cohort,
    isPremium,
    subscriptionProvider,
    subscriptionStatus,
    planId: entitlement?.planId || null,
    planName: entitlement ? entitlement.planName : "Free Plan",
    membershipId: entitlement?.externalId || null,
    trialEndsAtUtc,
    periodEndsAtUtc,
    whopConfigured,
    shopifyConfigured: shopifyCfg.configured,
    shopifyCheckoutEnabled: shopifyBillingCfg.checkoutEnabled,
    shopifyTrialEnabled: shopifyBillingCfg.trialEnabled,
    manageUrl,
    cancelAtPeriodEnd,
    verifiedEmail: firebaseUser?.email || entitlement?.email || null,
    usage: {
      identify: bucket.identify,
      doctor: bucket.doctor,
      chat: bucket.chat,
    },
    limits: activeLimits,
    remaining: {
      identify: Math.max(0, activeLimits.identify - bucket.identify),
      doctor: Math.max(0, activeLimits.doctor - bucket.doctor),
      chat: Math.max(0, activeLimits.chat - bucket.chat),
    },
    planAllowances,
    allowancePeriod,
    resetsAtUtc,
  };
}

const FEATURE_LABELS: Record<AIFeatureKey, string> = {
  identify: "Plant Identifications",
  doctor: "Plant Doctor Diagnoses",
  chat: "Botanical Chat Messages",
};

async function enforceFeatureAccess(
  req: express.Request,
  res: express.Response,
  feature: AIFeatureKey
): Promise<QuotaReservation | null> {
  // Global AI spend circuit breaker protects operating costs across all users
  const spendCheck = isSpendCapReached();
  if (spendCheck.blocked) {
    res.status(503).json({
      error: "FloraGuide AI is temporarily paused for capacity protection. Please try again shortly.",
      code: "AI_BUDGET_CAP_REACHED",
      retryable: true,
    });
    return null;
  }

  const ctx = await resolveAccessContext(req);
  const bucket = getBucketForCohort(ctx.cohort, ctx.quotaKey);
  const reservedPeriodKey = bucket.periodKey;
  const limit = ctx.limits[feature];

  if (bucket[feature] >= limit) {
    if (ctx.cohort === "free") {
      res.status(402).json({
        error: `You have reached today's free limit of ${limit} ${FEATURE_LABELS[feature]}. Start a 7-day trial or upgrade to continue with higher beta allowances.`,
        code: "FREE_LIMIT_REACHED",
        feature,
        limit,
        used: bucket[feature],
        resetsAtUtc: ctx.resetsAtUtc,
        checkoutUrls: WHOP_CHECKOUT_URLS,
      });
    } else {
      const periodLabel = ctx.cohort === "trial" ? "7-day trial" : "monthly";
      res.status(429).json({
        error: `You have reached your ${periodLabel} starting beta allowance of ${limit} ${FEATURE_LABELS[feature]}. Allowances are currently calibrated during beta.`,
        code: "ALLOWANCE_LIMIT_REACHED",
        feature,
        limit,
        used: bucket[feature],
        resetsAtUtc: ctx.resetsAtUtc,
      });
    }
    return null;
  }

  bucket[feature] += 1;
  let refunded = false;

  return {
    ctx,
    refund: () => {
      if (refunded) return;
      refunded = true;
      const currentBucket = getBucketForCohort(ctx.cohort, ctx.quotaKey);
      if (currentBucket.periodKey === reservedPeriodKey && currentBucket[feature] > 0) {
        currentBucket[feature] -= 1;
      }
    },
  };
}

// SSRF guard for server-side remote image fetches
function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === "::1" || clean === "::" || clean.startsWith("::ffff:127.") || clean.startsWith("::ffff:10.") || clean.startsWith("::ffff:169.254.") || clean.startsWith("::ffff:192.168.")) {
      return true;
    }
    if (clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80")) {
      return true;
    }
    return false;
  }
  return true;
}

async function validateSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid image URL format.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS image URLs are supported.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Private or internal image URLs are not allowed.");
  }
  if (net.isIP(hostname)) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error("Private or loopback IP image URLs are not allowed.");
    }
    return parsed;
  }
  try {
    const records = await dns.promises.lookup(hostname, { all: true });
    if (!records.length || records.some((r) => isBlockedIpAddress(r.address))) {
      throw new Error("Image URL resolved to a restricted network address.");
    }
  } catch (err: any) {
    if (err?.message?.includes("restricted network")) throw err;
    throw new Error("Unable to resolve image host.");
  }
  return parsed;
}

// Lazy Groq client initialization
let groqClient: Groq | null = null;
function getGroq(): Groq | null {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!groqClient) {
    groqClient = new Groq({ apiKey });
  }
  return groqClient;
}

// Lazy Gemini client initialization
let geminiClient: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

// Verified model references (no retired previews, no unverified IDs, no auto-escalation to Pro)
const GROQ_CHAT_SIMPLE_MODEL = VERIFIED_MODELS.groq.chatSimple;
const GROQ_CHAT_COMPLEX_MODEL = VERIFIED_MODELS.groq.chatComplex;
const GROQ_VISION_MODEL = VERIFIED_MODELS.groq.vision;
const GEMINI_DEFAULT_MODEL = VERIFIED_MODELS.gemini.default;

class AIProviderError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  constructor(message: string, status: number, code: string, retryable: boolean) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err: any = new Error(`${label} timed out after ${timeoutMs}ms`);
          err.name = "TimeoutError";
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractGeminiUsage(interaction: any): { inputTokens: number; outputTokens: number; cachedTokens: number } {
  const usage = interaction?.usage || interaction?.usage_metadata || {};
  const inputTokens = Number(usage.total_input_tokens ?? usage.prompt_token_count ?? 0) || 0;
  const textOutput = Number(usage.total_output_tokens ?? usage.candidates_token_count ?? 0) || 0;
  const thoughtTokens = Number(usage.total_thought_tokens ?? 0) || 0;
  const cachedTokens = Number(usage.total_cached_tokens ?? 0) || 0;
  return {
    inputTokens,
    outputTokens: textOutput + thoughtTokens,
    cachedTokens,
  };
}

function extractGroqUsage(completion: any): { inputTokens: number; outputTokens: number; cachedTokens: number } {
  const usage = completion?.usage || {};
  const inputTokens = Number(usage.prompt_tokens ?? 0) || 0;
  const outputTokens = Number(usage.completion_tokens ?? 0) || 0;
  const cachedTokens = Number(usage.prompt_tokens_details?.cached_tokens ?? 0) || 0;
  return { inputTokens, outputTokens, cachedTokens };
}

// Helper to reliably sanitize and validate incoming image base64 or remote URL
async function parseAndSanitizeImageAsync(
  input: string,
  fallbackMime = "image/jpeg"
): Promise<{ cleanBase64: string; mimeType: string }> {
  if (!input || typeof input !== "string") {
    throw new Error("Missing or invalid image input.");
  }

  let raw = input.trim();
  let detectedMime = fallbackMime;

  // Handle remote HTTP/HTTPS URL
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const safeUrl = await validateSafePublicHttpUrl(raw);
      const response = await fetch(safeUrl.toString(), {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        throw new AIProviderError(`Remote image fetch failed with status ${response.status}`, 400, "INVALID_IMAGE", false);
      }
      const contentLengthHeader = Number(response.headers.get("content-length") || 0);
      if (contentLengthHeader > MAX_IMAGE_BYTES) {
        throw new AIProviderError("Remote image exceeds the 4 MB size limit. Please upload a smaller photo.", 400, "IMAGE_TOO_LARGE", false);
      }
      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length > MAX_IMAGE_BYTES) {
        throw new AIProviderError("Remote image exceeds the 4 MB size limit. Please upload a smaller photo.", 400, "IMAGE_TOO_LARGE", false);
      }
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.startsWith("image/")) {
        detectedMime = contentType.split(";")[0].trim();
      }
      raw = buffer.toString("base64");
    } catch (err: any) {
      if (err instanceof AIProviderError) throw err;
      throw new AIProviderError(`Failed to load remote plant image: ${err?.message || err}`, 400, "INVALID_IMAGE", false);
    }
  }

  // Handle Data URI format (e.g. data:image/jpeg;base64,....)
  const dataUriMatch = raw.match(/^data:([^;,]+)(?:;charset=[^;]+)?;base64,(.+)$/s);
  if (dataUriMatch) {
    const declaredMime = dataUriMatch[1].trim().toLowerCase();
    raw = dataUriMatch[2].trim();
    if (declaredMime.startsWith("image/")) {
      detectedMime = declaredMime;
    }
  } else {
    raw = raw.replace(/^data:[^,]*,/s, "").replace(/^data:[^;]*;base64,/s, "").trim();
  }

  const cleanBase64 = raw.replace(/\s+/g, "");

  // Reject oversized base64 early before allocating full decoded buffer
  if (cleanBase64.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 128) {
    throw new AIProviderError("Image exceeds the 4 MB upload limit. Please use a smaller or compressed photo.", 400, "IMAGE_TOO_LARGE", false);
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(cleanBase64, "base64");
  } catch {
    throw new AIProviderError("Invalid base64 encoding in plant image data.", 400, "INVALID_IMAGE", false);
  }

  if (buffer.length < 16) {
    throw new AIProviderError("Uploaded image data is empty or too small.", 400, "INVALID_IMAGE", false);
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AIProviderError("Image exceeds the 4 MB upload limit. Please use a smaller or compressed photo.", 400, "IMAGE_TOO_LARGE", false);
  }

  // Check magic bytes for valid supported image formats
  const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.length > 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  const isGif = buffer.length > 6 && (buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a");

  if (isJpeg) {
    detectedMime = "image/jpeg";
  } else if (isPng) {
    detectedMime = "image/png";
  } else if (isWebp) {
    detectedMime = "image/webp";
  } else if (isGif) {
    detectedMime = "image/gif";
  } else {
    const preview = buffer.subarray(0, Math.min(buffer.length, 120)).toString("utf8");
    if (preview.includes("<html") || preview.includes("<!DOCTYPE") || preview.includes("404") || preview.includes("Error")) {
      throw new AIProviderError(
        "The selected file is not a valid plant photo (received HTML or error response). Please upload a valid JPG, PNG, or WebP photo.",
        400,
        "INVALID_IMAGE",
        false
      );
    }
    throw new AIProviderError(
      "Unsupported image format. Please upload a valid JPG, PNG, WebP, or GIF photo.",
      400,
      "INVALID_IMAGE",
      false
    );
  }

  return { cleanBase64, mimeType: detectedMime };
}

interface ProviderTarget {
  provider: "groq" | "gemini";
  model: string;
}

function buildChatTargets(tier: "simple" | "complex"): ProviderTarget[] {
  const targets: ProviderTarget[] = [];
  const groqModel = tier === "complex" ? GROQ_CHAT_COMPLEX_MODEL : GROQ_CHAT_SIMPLE_MODEL;
  if (process.env.GROQ_API_KEY?.trim() && !isModelUnavailable("groq", groqModel)) {
    targets.push({ provider: "groq", model: groqModel });
  }
  if (process.env.GEMINI_API_KEY?.trim() && !isModelUnavailable("gemini", GEMINI_DEFAULT_MODEL)) {
    targets.push({ provider: "gemini", model: GEMINI_DEFAULT_MODEL });
  }
  return targets.slice(0, 2); // Strict 1 primary + 1 backup max
}

function buildVisionTargets(): ProviderTarget[] {
  const primary = getVisionPrimaryProvider();
  const ordered: ProviderTarget[] =
    primary === "groq"
      ? [
          { provider: "groq", model: GROQ_VISION_MODEL },
          { provider: "gemini", model: GEMINI_DEFAULT_MODEL },
        ]
      : [
          { provider: "gemini", model: GEMINI_DEFAULT_MODEL },
          { provider: "groq", model: GROQ_VISION_MODEL },
        ];

  return ordered.filter((t) => {
    if (t.provider === "groq") {
      return Boolean(process.env.GROQ_API_KEY?.trim()) && !isModelUnavailable("groq", t.model);
    }
    return Boolean(process.env.GEMINI_API_KEY?.trim()) && !isModelUnavailable("gemini", t.model);
  });
}

function sanitizeChatHistory(history: unknown): Array<{ role: "user" | "assistant"; text: string }> {
  if (!Array.isArray(history)) return [];
  const cleaned: Array<{ role: "user" | "assistant"; text: string }> = [];
  let totalChars = 0;

  // Walk newest-first so we always preserve recent context within budget
  const slice = history.slice(-MAX_CHAT_HISTORY_TURNS);
  for (let i = slice.length - 1; i >= 0; i--) {
    const item = slice[i] as any;
    if (!item || typeof item.text !== "string") continue;
    const text = item.text.trim().slice(0, MAX_CHAT_MESSAGE_CHARS);
    if (!text) continue;
    if (totalChars + text.length > MAX_CHAT_HISTORY_TOTAL_CHARS) break;
    totalChars += text.length;
    cleaned.unshift({
      role: item.role === "user" ? "user" : "assistant",
      text,
    });
  }
  return cleaned;
}

// Single-attempt runner helpers (strictly typed for Groq SDK & Gemini Interactions API)
async function callGroqChat(params: {
  model: string;
  systemInstruction: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  message: string;
}): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedTokens: number }> {
  const groq = getGroq();
  if (!groq) throw new Error("Groq client not configured.");

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: params.systemInstruction },
    ...params.history.map((h) => ({ role: h.role, content: h.text })),
    { role: "user", content: params.message },
  ];

  const completion = await withTimeout(
    groq.chat.completions.create({
      model: params.model,
      messages,
      max_tokens: 1024,
      temperature: 0.5,
    }),
    CHAT_TIMEOUT_MS,
    `groq/${params.model}`
  );

  const text = completion.choices[0]?.message?.content?.trim() || "";
  if (!text) throw new Error("Empty response from Groq chat model.");
  return { text, ...extractGroqUsage(completion) };
}

async function callGeminiChat(params: {
  model: string;
  systemInstruction: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  message: string;
}): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedTokens: number }> {
  const gemini = getGemini();
  if (!gemini) throw new Error("Gemini client not configured.");

  const inputBlocks: any[] = params.history.map((h) => ({
    type: h.role === "user" ? "user_input" : "model_output",
    content: [{ type: "text", text: h.text }],
  }));
  inputBlocks.push({
    type: "user_input",
    content: [{ type: "text", text: params.message }],
  });

  // Uses modern Interactions API with store: false and no deprecated temperature/top_p
  const interaction = await withTimeout(
    gemini.interactions.create({
      model: params.model,
      system_instruction: params.systemInstruction,
      input: params.history.length > 0 ? inputBlocks : params.message,
      generation_config: { thinking_level: "low" },
      store: false,
    }),
    CHAT_TIMEOUT_MS,
    `gemini/${params.model}`
  );

  const text = interaction.output_text?.trim() || "";
  if (!text) throw new Error("Empty response from Gemini chat model.");
  return { text, ...extractGeminiUsage(interaction) };
}

async function callGroqVisionJson(params: {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  cleanBase64: string;
  mimeType: string;
}): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedTokens: number }> {
  const groq = getGroq();
  if (!groq) throw new Error("Groq client not configured.");

  const completion = await withTimeout(
    groq.chat.completions.create({
      model: params.model,
      messages: [
        { role: "system", content: params.systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: params.userPrompt },
            {
              type: "image_url",
              image_url: { url: `data:${params.mimeType};base64,${params.cleanBase64}` },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.2,
      max_tokens: 2048,
    }),
    VISION_TIMEOUT_MS,
    `groq/${params.model}`
  );

  const text = completion.choices[0]?.message?.content?.trim() || "";
  if (!text) throw new Error("Empty response from Groq vision model.");
  return { text, ...extractGroqUsage(completion) };
}

async function callGeminiVisionJson(params: {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  cleanBase64: string;
  mimeType: string;
}): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedTokens: number }> {
  const gemini = getGemini();
  if (!gemini) throw new Error("Gemini client not configured.");

  const interaction = await withTimeout(
    gemini.interactions.create({
      model: params.model,
      system_instruction: params.systemPrompt,
      input: [
        {
          type: "image",
          mime_type: params.mimeType || "image/jpeg",
          data: params.cleanBase64,
        },
        {
          type: "text",
          text: params.userPrompt,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
      },
      generation_config: { thinking_level: "low" },
      store: false,
    }),
    VISION_TIMEOUT_MS,
    `gemini/${params.model}`
  );

  const text = interaction.output_text?.trim() || "";
  if (!text) throw new Error("Empty response from Gemini vision model.");
  return { text, ...extractGeminiUsage(interaction) };
}

// Error-classified executor: handles 400 (stop), 404 (retire & alert), 429 (wait Retry-After & retry), 5xx/timeout (backup)
async function runWithErrorClassifiedFallback(params: {
  task: AITaskKey;
  feature: AIFeatureBucket;
  cohort: UserCohort;
  actorKey: string;
  targets: ProviderTarget[];
  complexityReason?: string;
  invoke: (target: ProviderTarget) => Promise<{
    text: string;
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
  }>;
}): Promise<{ text: string; modelUsed: string; fallbackUsed: boolean }> {
  if (params.targets.length === 0) {
    throw new AIProviderError(
      "AI service is temporarily unavailable because no active model provider is configured.",
      503,
      "NO_AI_PROVIDER",
      false
    );
  }

  let lastMessage = "AI provider is temporarily unavailable. Please try again.";

  for (let idx = 0; idx < params.targets.length; idx++) {
    const target = params.targets[idx];
    const isBackup = idx > 0;
    const role = isBackup ? "backup" : "primary";
    let retriedCurrentTarget = false;

    while (true) {
      const startedAt = Date.now();
      try {
        const result = await params.invoke(target);
        const latencyMs = Date.now() - startedAt;
        recordAIAttempt({
          task: params.task,
          feature: params.feature,
          cohort: params.cohort,
          actorKey: params.actorKey,
          provider: target.provider,
          model: target.model,
          role: retriedCurrentTarget ? "retry" : role,
          outcome: "success",
          latencyMs,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          cachedInputTokens: result.cachedTokens,
          fallbackUsed: isBackup,
          complexityReason: params.complexityReason,
        });
        return {
          text: result.text,
          modelUsed: `${target.provider}/${target.model}`,
          fallbackUsed: isBackup,
        };
      } catch (err: any) {
        const latencyMs = Date.now() - startedAt;
        const classified = classifyUpstreamError(err);
        const errMsg = String(err?.message || err);
        lastMessage = errMsg;

        recordAIAttempt({
          task: params.task,
          feature: params.feature,
          cohort: params.cohort,
          actorKey: params.actorKey,
          provider: target.provider,
          model: target.model,
          role: retriedCurrentTarget ? "retry" : role,
          outcome: classified.outcome,
          latencyMs,
          inputTokens: 0,
          outputTokens: 0,
          fallbackUsed: isBackup,
          complexityReason: params.complexityReason,
          errorSummary: errMsg,
        });

        // 1) Invalid request: stop immediately — DO NOT waste money switching models
        if (classified.errorClass === "invalid_request") {
          throw new AIProviderError(
            "The request could not be processed due to invalid input. Please check your photo or message and try again.",
            400,
            "INVALID_AI_REQUEST",
            false
          );
        }

        // 2) Retired / unavailable model: flag it so we stop calling it and move to backup if available
        if (classified.errorClass === "retired_model") {
          markModelUnavailable(target.provider, target.model, errMsg);
          break; // advance to backup target
        }

        // 3) Rate limit: respect Retry-After (bounded wait) and retry ONCE before considering backup
        if (classified.errorClass === "rate_limit" && !retriedCurrentTarget) {
          retriedCurrentTarget = true;
          await sleep(classified.retryAfterMs);
          continue;
        }

        // 4) Temporary server error (5xx): one quick retry on primary if no backup exists
        if (
          classified.errorClass === "server_error" &&
          !retriedCurrentTarget &&
          params.targets.length === 1
        ) {
          retriedCurrentTarget = true;
          await sleep(classified.retryAfterMs || 600);
          continue;
        }

        // Otherwise move to backup target (if any) or exit to honest 503
        break;
      }
    }
  }

  console.error(
    JSON.stringify({
      event: "ai_all_attempts_failed",
      task: params.task,
      feature: params.feature,
      lastError: lastMessage.slice(0, 200),
    })
  );

  throw new AIProviderError(
    "FloraGuide's AI service is temporarily busy or unavailable. Please try again in a moment — your photo or message has been kept.",
    503,
    "AI_TEMPORARILY_UNAVAILABLE",
    true
  );
}

// Chat completion executor using deterministic 20B/120B routing + single Gemini backup
async function executeChatCompletion(params: {
  systemInstruction: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  message: string;
  persona: string;
  cohort: UserCohort;
  actorKey: string;
}): Promise<{ reply: string; modelUsed: string; tier: "simple" | "complex"; fallbackUsed: boolean }> {
  const routing = classifyChatComplexity({
    message: params.message,
    historyCount: params.history.length,
    persona: params.persona,
  });
  const targets = buildChatTargets(routing.tier);
  const task: AITaskKey = routing.tier === "complex" ? "chat_complex" : "chat_simple";

  const result = await runWithErrorClassifiedFallback({
    task,
    feature: "chat",
    cohort: params.cohort,
    actorKey: params.actorKey,
    targets,
    complexityReason: routing.reason,
    invoke: (target) =>
      target.provider === "groq"
        ? callGroqChat({
            model: target.model,
            systemInstruction: params.systemInstruction,
            history: params.history,
            message: params.message,
          })
        : callGeminiChat({
            model: target.model,
            systemInstruction: params.systemInstruction,
            history: params.history,
            message: params.message,
          }),
  });

  return {
    reply: result.text,
    modelUsed: result.modelUsed,
    tier: routing.tier,
    fallbackUsed: result.fallbackUsed,
  };
}

// Vision JSON completion executor (1 primary + 1 backup, toggleable via VISION_PRIMARY=gemini|groq)
async function executeVisionJsonCompletion(params: {
  feature: "identify" | "doctor";
  systemPrompt: string;
  userPrompt: string;
  cleanBase64: string;
  mimeType: string;
  cohort: UserCohort;
  actorKey: string;
}): Promise<{ rawContent: string; modelUsed: string; fallbackUsed: boolean }> {
  const targets = buildVisionTargets();

  const result = await runWithErrorClassifiedFallback({
    task: params.feature,
    feature: params.feature,
    cohort: params.cohort,
    actorKey: params.actorKey,
    targets,
    invoke: (target) =>
      target.provider === "groq"
        ? callGroqVisionJson({
            model: target.model,
            systemPrompt: params.systemPrompt,
            userPrompt: params.userPrompt,
            cleanBase64: params.cleanBase64,
            mimeType: params.mimeType,
          })
        : callGeminiVisionJson({
            model: target.model,
            systemPrompt: params.systemPrompt,
            userPrompt: params.userPrompt,
            cleanBase64: params.cleanBase64,
            mimeType: params.mimeType,
          }),
  });

  return {
    rawContent: result.text,
    modelUsed: result.modelUsed,
    fallbackUsed: result.fallbackUsed,
  };
}

// Helper to validate and normalize PlantData structure
function normalizePlantData(data: any): any {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid plant data format received from AI.");
  }

  const isPlant = data.isPlant !== false;
  const notPlantMessage = data.notPlantMessage ? String(data.notPlantMessage).trim() : undefined;

  if (!isPlant) {
    return {
      isPlant: false,
      notPlantMessage: notPlantMessage || "No plant or botanical subject was detected in this photo.",
      commonName: "",
      scientificName: "",
      family: "",
      alternateNames: [],
      confidenceScore: 0,
      confidenceSummary: notPlantMessage || "Non-plant subject detected.",
      plantType: "",
      difficultyLevel: "",
      growthRate: "",
      maxSize: "",
      toxicity: {
        toxicToCats: false,
        toxicToDogs: false,
        toxicToHumans: false,
        details: "",
      },
      healthAssessment: {
        status: "Unknown",
        leafCondition: "",
        visibleIssues: [],
        recoverySteps: [],
      },
      careInstructions: {
        light: { level: "", hoursPerDay: "", placementTips: "", avoid: "" },
        watering: { frequency: "", method: "", winterAdjustment: "", moistureLevel: "", waterType: "" },
        soil: { idealSoilMix: "", phRange: "", drainageImportance: "" },
        humidityAndTemperature: { idealTemp: "", minTemp: "", humidityRange: "", humidityTips: "" },
        fertilizing: { frequency: "", type: "", winterRule: "" },
        pruningAndCleaning: { pruningTips: "", leafCleaning: "" },
        propagation: { bestMethods: [], bestSeason: "", stepByStep: "" },
        repotting: { frequency: "", potSizeRecommendation: "", signsNeeded: [] },
      },
      commonProblems: [],
      quickChecklist: [],
      botanicalTrivia: undefined,
    };
  }

  return {
    isPlant: true,
    notPlantMessage: undefined,
    commonName: String(data.commonName || data.name || "Identified Plant").trim(),
    scientificName: String(data.scientificName || data.latinName || "Plantae sp.").trim(),
    family: String(data.family || "Botanical Family").trim(),
    alternateNames: Array.isArray(data.alternateNames)
      ? data.alternateNames.map((n: any) => String(n).trim()).filter(Boolean)
      : [],
    confidenceScore:
      typeof data.confidenceScore === "number" && !isNaN(data.confidenceScore)
        ? Math.min(100, Math.max(0, Math.round(data.confidenceScore)))
        : 95,
    confidenceSummary: String(
      data.confidenceSummary || "Identified using high-precision botanical vision intelligence."
    ).trim(),
    plantType: String(data.plantType || "Indoor / Outdoor Plant").trim(),
    difficultyLevel: String(data.difficultyLevel || "Beginner").trim(),
    growthRate: String(data.growthRate || "Moderate").trim(),
    maxSize: String(data.maxSize || "Standard indoor size").trim(),
    toxicity: {
      toxicToCats: Boolean(data.toxicity?.toxicToCats),
      toxicToDogs: Boolean(data.toxicity?.toxicToDogs),
      toxicToHumans: Boolean(data.toxicity?.toxicToHumans),
      details: String(data.toxicity?.details || "No significant toxicity warnings reported.").trim(),
    },
    healthAssessment: {
      status: String(data.healthAssessment?.status || "Healthy").trim(),
      leafCondition: String(data.healthAssessment?.leafCondition || "Normal healthy foliage").trim(),
      visibleIssues: Array.isArray(data.healthAssessment?.visibleIssues)
        ? data.healthAssessment.visibleIssues.map((i: any) => String(i).trim()).filter(Boolean)
        : [],
      recoverySteps: Array.isArray(data.healthAssessment?.recoverySteps)
        ? data.healthAssessment.recoverySteps.map((s: any) => String(s).trim()).filter(Boolean)
        : ["Maintain current lighting and watering balance."],
    },
    careInstructions: {
      light: {
        level: String(data.careInstructions?.light?.level || "Bright Indirect Light").trim(),
        hoursPerDay: String(data.careInstructions?.light?.hoursPerDay || "6-8 hours").trim(),
        placementTips: String(
          data.careInstructions?.light?.placementTips || "Place near an east or west-facing window."
        ).trim(),
        avoid: String(data.careInstructions?.light?.avoid || "Direct harsh afternoon sun").trim(),
      },
      watering: {
        frequency: String(
          data.careInstructions?.watering?.frequency || "Every 7-10 days when topsoil dries"
        ).trim(),
        method: String(
          data.careInstructions?.watering?.method || "Thorough soak until draining freely"
        ).trim(),
        winterAdjustment: String(
          data.careInstructions?.watering?.winterAdjustment || "Reduce watering frequency in winter dormancy"
        ).trim(),
        moistureLevel: String(
          data.careInstructions?.watering?.moistureLevel || "Evenly moist, never waterlogged"
        ).trim(),
        waterType: String(
          data.careInstructions?.watering?.waterType || "Room temperature filtered or tap water"
        ).trim(),
      },
      soil: {
        idealSoilMix: String(
          data.careInstructions?.soil?.idealSoilMix || "Well-draining potting soil with perlite"
        ).trim(),
        phRange: String(data.careInstructions?.soil?.phRange || "6.0 - 7.0").trim(),
        drainageImportance: String(
          data.careInstructions?.soil?.drainageImportance || "Critical - requires pot with drainage hole"
        ).trim(),
      },
      humidityAndTemperature: {
        idealTemp: String(
          data.careInstructions?.humidityAndTemperature?.idealTemp || "65°F - 80°F (18°C - 27°C)"
        ).trim(),
        minTemp: String(data.careInstructions?.humidityAndTemperature?.minTemp || "55°F (13°C)").trim(),
        humidityRange: String(
          data.careInstructions?.humidityAndTemperature?.humidityRange || "50% - 60%"
        ).trim(),
        humidityTips: String(
          data.careInstructions?.humidityAndTemperature?.humidityTips || "Mist foliage or use a pebble tray."
        ).trim(),
      },
      fertilizing: {
        frequency: String(
          data.careInstructions?.fertilizing?.frequency || "Monthly during spring and summer"
        ).trim(),
        type: String(
          data.careInstructions?.fertilizing?.type || "Balanced liquid houseplant fertilizer"
        ).trim(),
        winterRule: String(
          data.careInstructions?.fertilizing?.winterRule || "Do not fertilize in late fall and winter"
        ).trim(),
      },
      pruningAndCleaning: {
        pruningTips: String(
          data.careInstructions?.pruningAndCleaning?.pruningTips || "Trim yellowing or spent leaves at the base."
        ).trim(),
        leafCleaning: String(
          data.careInstructions?.pruningAndCleaning?.leafCleaning || "Wipe foliage with a damp cloth monthly."
        ).trim(),
      },
      propagation: {
        bestMethods: Array.isArray(data.careInstructions?.propagation?.bestMethods)
          ? data.careInstructions.propagation.bestMethods.map((m: any) => String(m).trim()).filter(Boolean)
          : ["Stem cuttings in water", "Division"],
        bestSeason: String(data.careInstructions?.propagation?.bestSeason || "Spring to early Summer").trim(),
        stepByStep: String(
          data.careInstructions?.propagation?.stepByStep ||
            "Cut just below a leaf node, remove bottom foliage, place stem in clean water until roots develop."
        ).trim(),
      },
      repotting: {
        frequency: String(data.careInstructions?.repotting?.frequency || "Every 1-2 years").trim(),
        potSizeRecommendation: String(
          data.careInstructions?.repotting?.potSizeRecommendation || "Upgrade to a container 2 inches wider"
        ).trim(),
        signsNeeded: Array.isArray(data.careInstructions?.repotting?.signsNeeded)
          ? data.careInstructions.repotting.signsNeeded.map((s: any) => String(s).trim()).filter(Boolean)
          : ["Roots crowding out drainage holes", "Soil dries out unusually fast"],
      },
    },
    commonProblems: Array.isArray(data.commonProblems) && data.commonProblems.length > 0
      ? data.commonProblems.map((p: any) => ({
          symptom: String(p.symptom || "Leaf discoloration").trim(),
          probableCause: String(p.probableCause || "Watering or light imbalance").trim(),
          solution: String(p.solution || "Adjust care routine and inspect moisture level.").trim(),
        }))
      : [
          {
            symptom: "Yellowing foliage",
            probableCause: "Overwatering or insufficient light",
            solution: "Allow topsoil to dry before next watering and increase indirect light.",
          },
        ],
    quickChecklist: Array.isArray(data.quickChecklist) && data.quickChecklist.length > 0
      ? data.quickChecklist.map((c: any) => String(c).trim()).filter(Boolean)
      : [
          "Check soil moisture with your finger before watering",
          "Provide bright, indirect sunlight",
          "Protect from cold drafts and direct air conditioning",
        ],
    botanicalTrivia: data.botanicalTrivia ? String(data.botanicalTrivia).trim() : undefined,
    safetyNote:
      typeof data.safetyNote === "string" && data.safetyNote.trim()
        ? data.safetyNote.trim()
        : Number(data.confidenceScore) < 85
        ? "Because identification confidence is below 85%, treat this plant as potentially unsafe for pets and children until verified with an expert or local extension."
        : "Always confirm exact species identity with a veterinarian, pediatrician, or local poison-control resource before allowing pets or young children near foliage.",
    edibilityWarning:
      typeof data.edibilityWarning === "string" && data.edibilityWarning.trim()
        ? data.edibilityWarning.trim()
        : "Never consume any plant based on photo identification alone. Many toxic look-alikes resemble edible plants.",
  };
}

// Helper to validate and normalize LeafDiagnosis structure
function normalizeLeafDiagnosis(data: any): any {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid diagnosis format received from AI.");
  }

  const isPlant = data.isPlant !== false && data.diagnosisTitle?.toLowerCase() !== "this is not a plant";
  const notPlantMessage = data.notPlantMessage ? String(data.notPlantMessage).trim() : undefined;

  if (!isPlant) {
    return {
      isPlant: false,
      notPlantMessage: notPlantMessage || "This is not a plant. Please upload a clear photo of a plant leaf or stem.",
      diagnosisTitle: "This is not a plant",
      severity: "Low",
      primaryCause: notPlantMessage || "This is not a plant. Please upload a photo of a plant leaf or stem.",
      affectedParts: [],
      contributingFactors: [],
      treatmentPlan: [],
      prognosis: "N/A",
      estimatedRecoveryTime: "N/A",
    };
  }

  const validSeverities = ["Low", "Moderate", "High", "Critical"];
  const severity = validSeverities.includes(data.severity) ? data.severity : "Moderate";

  const rawPlan = Array.isArray(data.treatmentPlan) ? data.treatmentPlan : [];
  const treatmentPlan = rawPlan.map((tp: any, idx: number) => ({
    step: typeof tp.step === "number" ? tp.step : idx + 1,
    title: String(tp.title || `Next Step ${idx + 1}`).trim(),
    description: String(tp.description || "Inspect conditions and monitor changes closely.").trim(),
  }));

  const rawConfidence = String(data.confidence || "medium").toLowerCase();
  const confidence: "low" | "medium" | "high" =
    rawConfidence === "low" || rawConfidence === "high" ? rawConfidence : "medium";

  const possibleCauses = Array.isArray(data.possibleCauses)
    ? data.possibleCauses.map((c: any) => String(c).trim()).filter(Boolean).slice(0, 6)
    : [];
  const supportingEvidence = Array.isArray(data.supportingEvidence)
    ? data.supportingEvidence.map((e: any) => String(e).trim()).filter(Boolean).slice(0, 6)
    : [];
  const followUpQuestions = Array.isArray(data.followUpQuestions)
    ? data.followUpQuestions.map((q: any) => String(q).trim()).filter(Boolean).slice(0, 5)
    : [];

  const needsMoreInfo =
    Boolean(data.needsMoreInfo) || confidence === "low" || supportingEvidence.length === 0;

  return {
    isPlant: true,
    notPlantMessage: undefined,
    diagnosisTitle: String(data.diagnosisTitle || "Possible Plant Health Issue").trim(),
    severity,
    confidence,
    primaryCause: String(
      data.primaryCause || "Multiple environmental or cultural factors could explain these symptoms."
    ).trim(),
    possibleCauses:
      possibleCauses.length > 0
        ? possibleCauses
        : [String(data.primaryCause || "Environmental or watering stress").trim()],
    supportingEvidence,
    needsMoreInfo,
    followUpQuestions:
      followUpQuestions.length > 0
        ? followUpQuestions
        : needsMoreInfo
        ? [
            "Could you share a brighter, closer photo of the affected leaf (top and underside)?",
            "How often do you water, and does the pot have a drainage hole?",
            "How much light does this plant receive each day?",
          ]
        : [],
    safetyNote:
      typeof data.safetyNote === "string" && data.safetyNote.trim()
        ? data.safetyNote.trim()
        : "Keep affected foliage and any treatment sprays away from pets and children. Do not assume an uncertain plant is safe to touch or eat.",
    affectedParts: Array.isArray(data.affectedParts) && data.affectedParts.length > 0
      ? data.affectedParts.map((p: any) => String(p).trim()).filter(Boolean)
      : ["Leaves"],
    contributingFactors: Array.isArray(data.contributingFactors) && data.contributingFactors.length > 0
      ? data.contributingFactors.map((f: any) => String(f).trim()).filter(Boolean)
      : [],
    treatmentPlan,
    prognosis: String(data.prognosis || "Monitor closely after adjusting care conditions").trim(),
    estimatedRecoveryTime: String(data.estimatedRecoveryTime || "Varies (check new growth over 2-4 weeks)").trim(),
  };
}

// Weather code translation helper (WMO weather codes)
function getWeatherDescription(code: number): string {
  switch (code) {
    case 0:
      return "Clear sky";
    case 1:
      return "Mainly clear";
    case 2:
      return "Partly cloudy";
    case 3:
      return "Overcast";
    case 45:
    case 48:
      return "Foggy";
    case 51:
    case 53:
    case 55:
      return "Light Drizzle";
    case 56:
    case 57:
      return "Freezing Drizzle";
    case 61:
      return "Slight Rain";
    case 63:
      return "Moderate Rain";
    case 65:
      return "Heavy Rain";
    case 66:
    case 67:
      return "Freezing Rain";
    case 71:
    case 73:
    case 75:
      return "Snowfall";
    case 77:
      return "Snow grains";
    case 80:
      return "Slight Rain Showers";
    case 81:
      return "Moderate Rain Showers";
    case 82:
      return "Violent Rain Showers";
    case 85:
    case 86:
      return "Snow Showers";
    case 95:
      return "Thunderstorm";
    case 96:
    case 99:
      return "Thunderstorm with Hail";
    default:
      return "Variable Conditions";
  }
}

// Weather endpoint using Open-Meteo (no API key required)
app.get("/api/weather", async (req, res) => {
  try {
    const latParam = req.query.lat ? parseFloat(String(req.query.lat)) : null;
    const lonParam = req.query.lon ? parseFloat(String(req.query.lon)) : null;
    const cityParam = req.query.city ? String(req.query.city).trim() : "";

    let latitude: number | null = latParam !== null && !isNaN(latParam) ? latParam : null;
    let longitude: number | null = lonParam !== null && !isNaN(lonParam) ? lonParam : null;
    let locationName = "Local Area";
    let country: string | undefined = undefined;
    let admin1: string | undefined = undefined;

    // If coordinates missing, attempt geocoding with city name
    if ((latitude === null || longitude === null) && cityParam) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cityParam
      )}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl);
      if (!geoRes.ok) {
        return res.status(502).json({
          error: `Geocoding request failed with status ${geoRes.status}`,
        });
      }
      const geoData = (await geoRes.json()) as any;
      if (geoData?.results && geoData.results.length > 0) {
        const topResult = geoData.results[0];
        latitude = topResult.latitude;
        longitude = topResult.longitude;
        locationName = topResult.name;
        country = topResult.country;
        admin1 = topResult.admin1;
      } else {
        return res.status(404).json({
          error: `Location "${cityParam}" not found. Please check spelling or enter latitude & longitude.`,
        });
      }
    } else if (latitude !== null && longitude !== null) {
      if (cityParam) {
        locationName = cityParam;
      } else {
        locationName = `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`;
        try {
          const revRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
            { headers: { "User-Agent": "FloraGuide-Botanical/1.0" }, signal: AbortSignal.timeout(3000) }
          );
          if (revRes.ok) {
            const revData = (await revRes.json()) as any;
            const addr = revData?.address;
            if (addr) {
              const place = addr.city || addr.town || addr.village || addr.municipality || addr.county || addr.state;
              if (place) {
                locationName = place;
              }
              if (addr.country) {
                country = addr.country;
              }
              if (addr.state) {
                admin1 = addr.state;
              }
            }
          }
        } catch {
          // Gracefully fallback to coordinate string
        }
      }
    } else {
      return res.status(400).json({
        error: "Please provide either 'lat' and 'lon' parameters or a 'city' query parameter.",
      });
    }

    // Query Open-Meteo Forecast
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,is_day&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation&forecast_days=3&timezone=auto`;
    
    const weatherRes = await fetch(forecastUrl);
    if (!weatherRes.ok) {
      return res.status(502).json({
        error: `Open-Meteo weather service responded with status ${weatherRes.status}`,
      });
    }

    const weatherData = (await weatherRes.json()) as any;
    const current = weatherData.current || {};
    const hourly = weatherData.hourly || {
      time: [],
      temperature_2m: [],
      relative_humidity_2m: [],
      precipitation_probability: [],
      precipitation: [],
    };

    // Calculate next 48 hours points
    const nowIso = new Date().toISOString();
    const hourlyCount = Math.min(48, hourly.time?.length || 0);
    const hourlyPoints = [];
    let maxPrecipitationProbability48h = 0;
    let totalPrecipitation48h = 0;
    let minTemp48h = current.temperature_2m ?? 20;
    let maxTemp48h = current.temperature_2m ?? 20;
    let sumHumidity = 0;

    for (let i = 0; i < hourlyCount; i++) {
      const timeStr = hourly.time[i];
      const temp = hourly.temperature_2m?.[i] ?? 0;
      const humidity = hourly.relative_humidity_2m?.[i] ?? 50;
      const rainProb = hourly.precipitation_probability?.[i] ?? 0;
      const precip = hourly.precipitation?.[i] ?? 0;

      if (rainProb > maxPrecipitationProbability48h) {
        maxPrecipitationProbability48h = rainProb;
      }
      totalPrecipitation48h += precip;
      if (temp < minTemp48h) minTemp48h = temp;
      if (temp > maxTemp48h) maxTemp48h = temp;
      sumHumidity += humidity;

      hourlyPoints.push({
        time: timeStr,
        temperature: Math.round(temp * 10) / 10,
        humidity: Math.round(humidity),
        precipitationProbability: Math.round(rainProb),
        precipitation: Math.round(precip * 10) / 10,
      });
    }

    const avgHumidity48h = hourlyCount > 0 ? Math.round(sumHumidity / hourlyCount) : 50;
    const willRainSoon = maxPrecipitationProbability48h >= 30 || totalPrecipitation48h >= 0.5;

    const weatherPayload = {
      location: {
        name: locationName,
        country,
        admin1,
        latitude,
        longitude,
      },
      current: {
        temperature: Math.round((current.temperature_2m ?? 0) * 10) / 10,
        humidity: Math.round(current.relative_humidity_2m ?? 0),
        precipitation: Math.round((current.precipitation ?? 0) * 10) / 10,
        weatherCode: current.weather_code ?? 0,
        weatherDescription: getWeatherDescription(current.weather_code ?? 0),
        isDay: Boolean(current.is_day),
      },
      forecast: {
        maxPrecipitationProbability48h,
        totalPrecipitation48h: Math.round(totalPrecipitation48h * 10) / 10,
        willRainSoon,
        minTemp48h: Math.round(minTemp48h * 10) / 10,
        maxTemp48h: Math.round(maxTemp48h * 10) / 10,
        avgHumidity48h,
        hourly: hourlyPoints,
      },
      fetchedAt: new Date().toISOString(),
    };

    return res.json({
      success: true,
      weather: weatherPayload,
    });
  } catch (error: any) {
    console.error("Error fetching weather data:", error);
    return res.status(500).json({
      error: "Failed to retrieve live weather data.",
      details: error?.message || String(error),
    });
  }
});

// Image proxy endpoint to bypass client-side CORS issues for sample images
app.get("/api/proxy-image", async (req, res) => {
  try {
    const url = req.query.url ? String(req.query.url).trim() : "";
    if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
      return res.status(400).json({ error: "Valid HTTP/HTTPS image URL required." });
    }

    const safeUrl = await validateSafePublicHttpUrl(url);
    const response = await fetch(safeUrl.toString(), {
      headers: {
        "User-Agent": "FloraGuideBot/1.0 (botany-assistant-preview; https://floraguide.app) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error(`[Flora Guide Server] Image proxy failed: HTTP ${response.status} (${response.statusText}) for URL: ${url}`);
      return res.status(response.status).json({ error: `Remote image fetch failed: HTTP ${response.status} (${response.statusText})` });
    }

    const contentType = response.headers.get("content-type") || "image/jpeg";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    const arrayBuffer = await response.arrayBuffer();
    return res.send(Buffer.from(arrayBuffer));
  } catch (err: any) {
    console.error("Error proxying image:", err);
    return res.status(400).json({ error: err?.message || "Failed to proxy image." });
  }
});

// Health check endpoint (non-sensitive active model summary)
app.get("/api/health", (_req, res) => {
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const visionPrimary = getVisionPrimaryProvider();
  const activeVision =
    visionPrimary === "groq" && hasGroq
      ? `groq/${GROQ_VISION_MODEL}`
      : hasGemini
      ? `gemini/${GEMINI_DEFAULT_MODEL}`
      : hasGroq
      ? `groq/${GROQ_VISION_MODEL}`
      : "none";

  res.json({
    status: "ok",
    activeProvider:
      visionPrimary === "groq" && hasGroq ? "groq" : hasGemini ? "gemini" : hasGroq ? "groq" : "none",
    models: {
      visionPrimary: activeVision,
      chatSimple: hasGroq ? `groq/${GROQ_CHAT_SIMPLE_MODEL}` : `gemini/${GEMINI_DEFAULT_MODEL}`,
      chatComplex: hasGroq ? `groq/${GROQ_CHAT_COMPLEX_MODEL}` : `gemini/${GEMINI_DEFAULT_MODEL}`,
      backup: hasGemini && hasGroq ? `gemini/${GEMINI_DEFAULT_MODEL}` : "none",
    },
    timestamp: new Date().toISOString(),
  });
});

// Owner-only Beta Cost & Reliability Dashboard endpoint (no IAM required — verifies Firebase ID token)
app.get("/api/admin/ai-stats", async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const firebaseTokenHeader =
      typeof req.headers["x-firebase-token"] === "string" ? req.headers["x-firebase-token"].trim() : "";
    const token = firebaseTokenHeader || bearer;

    if (!token) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const verifiedUser = await verifyFirebaseIdToken(token);
    if (
      !verifiedUser ||
      !verifiedUser.emailVerified ||
      (verifiedUser.email || "").toLowerCase() !== OWNER_EMAIL.toLowerCase()
    ) {
      return res.status(403).json({ error: "Owner access required." });
    }

    const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;

    return res.json({
      success: true,
      ...getDashboardStats(validDate),
    });
  } catch (err: any) {
    console.error("Error in /api/admin/ai-stats:", err);
    return res.status(500).json({ error: "Failed to read AI telemetry stats." });
  }
});

// Subscription status endpoint (server-verified Whop/Shopify + enforced beta allowances)
app.get("/api/subscription/status", async (req, res) => {
  try {
    const bypassCache = req.query.refresh === "1";
    const status = await resolveAccessContext(req, bypassCache);
    return res.json({
      success: true,
      isPremium: status.isPremium,
      subscriptionProvider: status.subscriptionProvider,
      subscriptionStatus: status.subscriptionStatus,
      planId: status.planId,
      planName: status.planName,
      trialEndsAtUtc: status.trialEndsAtUtc,
      periodEndsAtUtc: status.periodEndsAtUtc,
      whopConfigured: status.whopConfigured,
      shopifyConfigured: status.shopifyConfigured,
      shopifyCheckoutEnabled: status.shopifyCheckoutEnabled,
      shopifyTrialEnabled: status.shopifyTrialEnabled,
      manageUrl: status.manageUrl,
      cancelAtPeriodEnd: status.cancelAtPeriodEnd,
      verifiedEmail: status.verifiedEmail,
      usage: status.usage,
      limits: status.limits,
      remaining: status.remaining,
      planAllowances: status.planAllowances,
      allowancePeriod: status.allowancePeriod,
      resetsAtUtc: status.resetsAtUtc,
      checkoutUrls: WHOP_CHECKOUT_URLS,
    });
  } catch (error: any) {
    console.error("Error in /api/subscription/status:", error);
    return res.status(500).json({ error: "Failed to check subscription status." });
  }
});

// Helper to verify owner Firebase ID token for admin billing endpoints
async function requireOwnerAuth(req: express.Request, res: express.Response): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const firebaseTokenHeader =
    typeof req.headers["x-firebase-token"] === "string" ? req.headers["x-firebase-token"].trim() : "";
  const token = firebaseTokenHeader || bearer;
  if (!token) {
    res.status(401).json({ error: "Authentication required." });
    return null;
  }
  const verifiedUser = await verifyFirebaseIdToken(token);
  if (
    !verifiedUser ||
    !verifiedUser.emailVerified ||
    (verifiedUser.email || "").toLowerCase() !== OWNER_EMAIL.toLowerCase()
  ) {
    res.status(403).json({ error: "Owner access required." });
    return null;
  }
  return verifiedUser;
}

// Helper to fetch live Shopify order status via Admin GraphQL (for reconciliation)
async function fetchShopifyOrderForReconcile(
  orderId: string
): Promise<{ financialStatus: string; cancelledAt: string | null } | null> {
  const cfg = getShopifyBillingConfig();
  if (!cfg.adminConfigured) return null;
  const cleanId = orderId.replace(/[^0-9]/g, "");
  if (!cleanId) return null;
  const data = await queryShopifyAdminGraphql(
    `query FloraGuideOrderStatus($id: ID!) {
      order(id: $id) {
        displayFinancialStatus
        cancelledAt
      }
    }`,
    { id: `gid://shopify/Order/${cleanId}` }
  );
  const order = data?.order;
  if (!order) return null;
  return {
    financialStatus: String(order.displayFinancialStatus || "").toLowerCase(),
    cancelledAt: order.cancelledAt || null,
  };
}

// Owner-only billing health & feature-flag status
app.get("/api/admin/billing-health", async (req, res) => {
  try {
    const owner = await requireOwnerAuth(req, res);
    if (!owner) return;
    const cfg = getShopifyBillingConfig();
    return res.json({
      success: true,
      metrics: sharedEntitlementStore.getMetrics(),
      flags: {
        shopifyCheckoutEnabled: cfg.checkoutEnabled,
        shopifyTrialEnabled: cfg.trialEnabled,
        shopifyMode: cfg.mode,
        shopifyAdminConfigured: cfg.adminConfigured,
        shopifyWebhooksConfigured: cfg.webhooksConfigured,
        whopConfigured: Boolean(process.env.WHOP_API_KEY?.trim()),
      },
    });
  } catch (err: any) {
    console.error("Error in /api/admin/billing-health:", err);
    return res.status(500).json({ error: "Failed to read billing health." });
  }
});

// Owner-only manual reconciliation trigger
app.post("/api/admin/billing-reconcile", async (req, res) => {
  try {
    const owner = await requireOwnerAuth(req, res);
    if (!owner) return;
    const cfg = getShopifyBillingConfig();
    const summary = await runShopifyReconciliation({
      store: sharedEntitlementStore,
      fetchOrderStatus: cfg.adminConfigured ? fetchShopifyOrderForReconcile : undefined,
    });
    return res.json({
      success: true,
      summary,
      metrics: sharedEntitlementStore.getMetrics(),
    });
  } catch (err: any) {
    console.error("Error in /api/admin/billing-reconcile:", err);
    return res.status(500).json({ error: "Failed to reconcile billing entitlements." });
  }
});

// Generate a signed Shopify Prepaid Pass checkout link bound to the signed-in Firebase user
// Kept behind SHOPIFY_CHECKOUT_ENABLED=false until live gateway, durable storage, and E2E tests pass
app.post("/api/shopify/checkout-link", async (req, res) => {
  try {
    const cfg = getShopifyBillingConfig();
    if (!cfg.checkoutEnabled) {
      return res.status(503).json({
        error: "Shopify checkout is currently disabled pending launch verification.",
        code: "SHOPIFY_CHECKOUT_DISABLED",
      });
    }
    if (!cfg.storeDomain || (!cfg.monthlyVariantId && !cfg.yearlyVariantId)) {
      return res.status(503).json({
        error: "Shopify store domain and pass variant IDs are not configured yet.",
        code: "SHOPIFY_NOT_CONFIGURED",
      });
    }

    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const firebaseTokenHeader =
      typeof req.headers["x-firebase-token"] === "string" ? req.headers["x-firebase-token"].trim() : "";
    const firebaseToken = firebaseTokenHeader || bearer;
    const firebaseUser = firebaseToken ? await verifyFirebaseIdToken(firebaseToken) : null;
    if (!firebaseUser) {
      return res.status(401).json({
        error: "Please sign in with Google before purchasing a Shopify pass so it links securely to your account.",
        code: "AUTH_REQUIRED",
      });
    }

    const planType = req.body?.planType === "yearly" ? "yearly" : "monthly";
    const variantId = planType === "yearly" ? cfg.yearlyVariantId : cfg.monthlyVariantId;
    if (!variantId) {
      return res.status(400).json({ error: `Shopify ${planType} pass variant is not configured.` });
    }

    const linkToken = signShopifyLinkToken(
      { uid: firebaseUser.uid, variantId, planType },
      ENTITLEMENT_TOKEN_SIGNING_SECRET
    );
    const checkoutUrl = new URL(`https://${cfg.storeDomain}/cart/${encodeURIComponent(variantId)}:1`);
    checkoutUrl.searchParams.set("attributes[fg_link_token]", linkToken);

    return res.json({
      success: true,
      checkoutUrl: checkoutUrl.toString(),
      planType,
      trialEnabled: false,
      note: "One-time prepaid pass (does not auto-renew). Access activates after verified payment webhook.",
    });
  } catch (err: any) {
    console.error("Error in /api/shopify/checkout-link:", err);
    return res.status(500).json({ error: "Failed to build Shopify checkout link." });
  }
});

// Authenticated Shopify webhook receiver (HMAC-SHA256 verified against raw body; idempotent & out-of-order safe)
app.post("/api/webhooks/shopify", (req, res) => {
  try {
    const cfg = getShopifyBillingConfig();
    if (!cfg.webhooksConfigured) {
      return res.status(503).json({ error: "Shopify webhook secret is not configured." });
    }

    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const hmacHeader =
      typeof req.headers["x-shopify-hmac-sha256"] === "string"
        ? req.headers["x-shopify-hmac-sha256"]
        : undefined;
    if (!rawBody || !verifyShopifyWebhookHmac(rawBody, hmacHeader, cfg.webhookSecret)) {
      return res.status(401).json({ error: "Invalid webhook signature." });
    }

    const topic =
      typeof req.headers["x-shopify-topic"] === "string" ? req.headers["x-shopify-topic"] : "";
    const eventId =
      typeof req.headers["x-shopify-webhook-id"] === "string"
        ? req.headers["x-shopify-webhook-id"]
        : "";

    const result = processShopifyWebhookEvent({
      store: sharedEntitlementStore,
      topic,
      eventId,
      payload: req.body,
      config: cfg,
      signingSecret: ENTITLEMENT_TOKEN_SIGNING_SECRET,
    });

    if (result.status === "failed") {
      return res.status(400).json({ success: false, status: result.status, reason: result.reason });
    }
    return res.status(200).json({ success: true, status: result.status, reason: result.reason });
  } catch (err: any) {
    console.error("Error in /api/webhooks/shopify:", err);
    return res.status(500).json({ error: "Failed to process Shopify webhook." });
  }
});

// Verify Whop membership directly by Membership ID + Email and issue an in-memory Bearer token
app.post("/api/whop/verify", async (req, res) => {
  try {
    const membershipId = String(req.body?.membershipId || "").trim();
    const email = String(req.body?.email || "").toLowerCase().trim();

    if (!/^mem_[A-Za-z0-9]{4,64}$/.test(membershipId)) {
      return res.status(400).json({
        error: "Please enter a valid Whop Membership ID starting with mem_ (found on your Whop receipt).",
      });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        error: "Please enter the email address you used at Whop checkout.",
      });
    }

    if (!process.env.WHOP_API_KEY?.trim()) {
      return res.status(503).json({
        error: "Whop API key is not configured on the server yet. Add WHOP_API_KEY in Settings > Secrets and republish.",
      });
    }

    const membership = await fetchWhopMembershipById(membershipId, true);
    if (!membership) {
      return res.status(404).json({
        error: "No Whop membership was found with that Membership ID.",
      });
    }

    if (membership.email && membership.email !== email) {
      return res.status(403).json({
        error: "That Membership ID does not match the email address entered.",
      });
    }

    if (!membership.isActive) {
      return res.status(402).json({
        error: `This membership is currently "${membership.status}", expired, or belongs to a different product.`,
      });
    }

    const normalizedStatus: "active" | "trialing" =
      membership.status === "trialing" ? "trialing" : "active";
    const whopToken = signEntitlementToken({
      provider: "whop",
      externalId: membership.id,
      email: membership.email || email,
      planId: membership.planId,
      status: normalizedStatus,
      trialEndsAtMs: membership.trialEndsAtMs,
      periodEndsAtMs: membership.periodEndsAtMs,
      exp: Date.now() + ENTITLEMENT_TOKEN_TTL_MS,
    });

    return res.json({
      success: true,
      whopToken,
      subscriptionProvider: "whop",
      membershipId: membership.id,
      subscriptionStatus: normalizedStatus,
      planId: membership.planId,
      planName: formatPlanName("whop", membership.planId, normalizedStatus),
      trialEndsAtUtc:
        membership.trialEndsAtMs != null ? new Date(membership.trialEndsAtMs).toISOString() : null,
      periodEndsAtUtc:
        membership.periodEndsAtMs != null ? new Date(membership.periodEndsAtMs).toISOString() : null,
    });
  } catch (error: any) {
    console.error("Error in /api/whop/verify:", error);
    return res.status(500).json({
      error: error?.message || "Failed to verify Whop membership.",
    });
  }
});

// Verify Shopify customer/subscription entitlement (active once SHOPIFY_STORE_DOMAIN + SHOPIFY_ADMIN_ACCESS_TOKEN are set)
app.post("/api/shopify/verify", async (req, res) => {
  try {
    const externalId = String(req.body?.subscriptionId || req.body?.customerId || "").trim();
    const email = String(req.body?.email || "").toLowerCase().trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        error: "Please enter the email address used on your Shopify store account.",
      });
    }
    if (externalId && !/^[A-Za-z0-9_:\-\/]{3,128}$/.test(externalId)) {
      return res.status(400).json({
        error: "Please enter a valid Shopify subscription or customer ID.",
      });
    }

    const shopifyCfg = getShopifyConfig();
    if (!shopifyCfg.configured) {
      return res.status(503).json({
        error: "Shopify verification is not configured on the server yet. Add SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_ACCESS_TOKEN in Settings > Secrets.",
      });
    }

    const entitlement = await fetchActiveShopifyEntitlementByEmail(
      email,
      externalId || undefined,
      true
    );
    if (!entitlement) {
      return res.status(404).json({
        error: "No active Flora Guide subscription or trial was found for that Shopify email.",
      });
    }

    const shopifyToken = signEntitlementToken({
      provider: "shopify",
      externalId: entitlement.externalId,
      email: entitlement.email || email,
      planId: entitlement.planId,
      status: entitlement.status,
      trialEndsAtMs: entitlement.trialEndsAtMs,
      periodEndsAtMs: entitlement.periodEndsAtMs,
      exp: Date.now() + ENTITLEMENT_TOKEN_TTL_MS,
    });

    return res.json({
      success: true,
      shopifyToken,
      subscriptionProvider: "shopify",
      membershipId: entitlement.externalId,
      subscriptionStatus: entitlement.status,
      planId: entitlement.planId,
      planName: entitlement.planName,
      trialEndsAtUtc:
        entitlement.trialEndsAtMs != null ? new Date(entitlement.trialEndsAtMs).toISOString() : null,
      periodEndsAtUtc:
        entitlement.periodEndsAtMs != null ? new Date(entitlement.periodEndsAtMs).toISOString() : null,
    });
  } catch (error: any) {
    console.error("Error in /api/shopify/verify:", error);
    return res.status(500).json({
      error: error?.message || "Failed to verify Shopify subscription.",
    });
  }
});

// Plant Identification and Care Guide endpoint
app.post("/api/identify-plant", async (req, res) => {
  let reservation: QuotaReservation | null = null;
  let providerSucceeded = false;
  try {
    const {
      imageBase64,
      mimeType: requestedMime = "image/jpeg",
      notes = "",
      language = "en",
    } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing image data (imageBase64 required)." });
    }

    const safeNotes = String(notes || "").trim().slice(0, MAX_NOTES_CHARS);

    // Validate and sanitize uploaded image BEFORE reserving quota
    const { cleanBase64, mimeType } = await parseAndSanitizeImageAsync(
      imageBase64,
      requestedMime
    );

    reservation = await enforceFeatureAccess(req, res, "identify");
    if (!reservation) return;
    const accessCtx = reservation.ctx;

    const languageInstruction =
      language && language !== "en"
        ? `IMPORTANT: Output all localized text fields (commonName, alternateNames, descriptions, tips, checklists, solutions, safetyNote, edibilityWarning, trivia) in language code "${language}". Keep botanical scientificName in standard Latin.`
        : "";

    const systemPrompt = `You are a careful, evidence-focused Botanist and Master Horticulturist.
CRITICAL CHECK: First inspect the photo to verify if it contains a plant, leaf, flower, tree, succulent, seedling, garden, crop, or botanical specimen.
If the image does NOT contain a plant or botanical specimen (e.g., face, car, building, pet, clothing, furniture, food meal, document, toy, non-botanical object):
1) Set 'isPlant' to false
2) Set 'notPlantMessage' to "This is not a plant. Please upload a clear photo of a plant, leaf, or flower."
3) Set commonName and scientificName to empty strings ""
Do NOT fabricate plant data for a non-plant photo.

SAFETY RULES (MANDATORY):
- Be cautious about toxicity around BOTH pets (cats/dogs) AND young children.
- If the photo is blurry, partial, dark, or confidenceScore is below 85, state clearly in 'safetyNote' to treat the plant as potentially unsafe until confirmed with a qualified expert or veterinarian/pediatrician.
- NEVER claim a plant is safe to eat based on a photo identification. Always include a conservative 'edibilityWarning'.

You MUST respond with valid JSON strictly adhering to the requested schema.
${languageInstruction}`;

    const userPrompt = `Analyze this image and provide careful botanical identification or non-plant detection.
Context from user: "${safeNotes || "None provided"}".

Return a valid JSON object matching this structure:
{
  "isPlant": true,
  "notPlantMessage": "",
  "commonName": "Primary common name of the plant (empty string if not a plant)",
  "scientificName": "Genus and species in botanical Latin (empty string if not a plant)",
  "family": "Botanical family name (empty string if not a plant)",
  "alternateNames": ["Alternative Common Name 1"],
  "confidenceScore": 85,
  "confidenceSummary": "Visual morphological features observed that support this match (and any uncertainty)",
  "plantType": "Indoor Foliage / Succulent / Herb / Shrub / Tree / Flowering Plant",
  "difficultyLevel": "Beginner / Intermediate / Advanced",
  "growthRate": "Slow / Moderate / Fast",
  "maxSize": "Estimated mature indoor/outdoor size",
  "toxicity": {
    "toxicToCats": true,
    "toxicToDogs": true,
    "toxicToHumans": false,
    "details": "Cautious toxicity information for pets and children"
  },
  "safetyNote": "Cautious note regarding pets and young children; advise confirming species before exposure when uncertain.",
  "edibilityWarning": "Never consume any plant based solely on photo identification.",
  "healthAssessment": {
    "status": "Healthy / Mild Distress / Needs Attention / Critical",
    "leafCondition": "Analysis of foliage vigor, color, texture visible in photo",
    "visibleIssues": ["Detected issues, pests, or discoloration"],
    "recoverySteps": ["Practical next steps"]
  },
  "careInstructions": {
    "light": { "level": "Bright Indirect / Direct Sunlight / Low Light / Medium Light", "hoursPerDay": "e.g. 6-8 hours daily", "placementTips": "...", "avoid": "..." },
    "watering": { "frequency": "...", "method": "...", "winterAdjustment": "...", "moistureLevel": "...", "waterType": "..." },
    "soil": { "idealSoilMix": "...", "phRange": "6.0 - 6.8", "drainageImportance": "..." },
    "humidityAndTemperature": { "idealTemp": "65°F - 80°F (18°C - 27°C)", "minTemp": "55°F (13°C)", "humidityRange": "50% - 70%", "humidityTips": "..." },
    "fertilizing": { "frequency": "...", "type": "...", "winterRule": "..." },
    "pruningAndCleaning": { "pruningTips": "...", "leafCleaning": "..." },
    "propagation": { "bestMethods": ["Stem cuttings"], "bestSeason": "Spring / Summer", "stepByStep": "..." },
    "repotting": { "frequency": "Every 1-2 years", "potSizeRecommendation": "...", "signsNeeded": ["..."] }
  },
  "commonProblems": [{ "symptom": "...", "probableCause": "...", "solution": "..." }],
  "quickChecklist": ["..."],
  "botanicalTrivia": "..."
}`;

    const { rawContent, modelUsed, fallbackUsed } = await executeVisionJsonCompletion({
      feature: "identify",
      systemPrompt,
      userPrompt,
      cleanBase64,
      mimeType,
      cohort: accessCtx.cohort,
      actorKey: accessCtx.actorKey,
    });
    // Provider returned a response; do NOT auto-refund on subsequent parsing errors
    providerSucceeded = true;

    let parsedRaw: any;
    try {
      parsedRaw = JSON.parse(rawContent);
    } catch {
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsedRaw = JSON.parse(jsonMatch[0]);
        } catch {
          throw new AIProviderError(
            "The plant vision service returned an unreadable response. Please try again with a clearer photo.",
            503,
            "AI_PARSE_ERROR",
            true
          );
        }
      } else {
        throw new AIProviderError(
          "The plant vision service returned an unreadable response. Please try again with a clearer photo.",
          503,
          "AI_PARSE_ERROR",
          true
        );
      }
    }

    const normalizedData = normalizePlantData(parsedRaw);

    res.json({
      success: true,
      data: normalizedData,
      modelUsed,
      fallbackUsed,
    });
  } catch (error: any) {
    if (reservation && !providerSucceeded) {
      reservation.refund();
    }
    if (error instanceof AIProviderError) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
        retryable: error.retryable,
      });
    }
    console.error("Error in /api/identify-plant:", error);
    return res.status(500).json({
      error: error?.message || "Failed to identify plant. Please try again.",
      retryable: true,
    });
  }
});

// Multi-turn conversational plant assistant endpoint
app.post("/api/chat", async (req, res) => {
  let reservation: QuotaReservation | null = null;
  let providerSucceeded = false;
  try {
    const {
      message,
      history = [],
      plantContext = null,
      persona = "botanist",
      language = "en",
    } = req.body;

    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Missing message string." });
    }

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return res.status(400).json({ error: "Message cannot be empty." });
    }
    if (trimmedMessage.length > MAX_CHAT_MESSAGE_CHARS) {
      return res.status(400).json({
        error: `Please keep your message under ${MAX_CHAT_MESSAGE_CHARS} characters so we can respond quickly and accurately.`,
        code: "MESSAGE_TOO_LONG",
      });
    }

    const safeHistory = sanitizeChatHistory(history);

    reservation = await enforceFeatureAccess(req, res, "chat");
    if (!reservation) return;
    const accessCtx = reservation.ctx;

    const langInstruction =
      language && language !== "en"
        ? `\nIMPORTANT: Converse in language code "${language}". Keep botanical advice clear, encouraging, and localized.`
        : "";

    const safetyRules = `\n\nCRITICAL SAFETY RULES:
- Present possible causes and ask for care details or a clearer photo when evidence is limited—never claim a diagnosis is 100% certain from text alone.
- Be extra cautious regarding plant toxicity around BOTH pets and young children; recommend confirming with a veterinarian, pediatrician, or poison-control resource when unsure.
- NEVER tell a user a plant is safe to eat based on an uncertain description or identification.`;

    let systemInstruction = `You are FloraGuide's botanical guide helping plant parents with practical care advice on houseplants, gardens, soil, pests, watering, and propagation. Format answers cleanly using Markdown with concise bullets and practical next steps.${safetyRules}${langInstruction}`;

    if (persona === "doctor") {
      systemInstruction = `You are Dr. Flora, a careful Plant Health Guide. Focus on possible causes for sick plants (root rot, watering stress, pests, fungal issues, nutrient stress). Structure replies clearly: 1) Most Likely Possibilities (and supporting clues), 2) Details or Photos Needed to Confirm, 3) Practical Next Steps, 4) Prevention & Safety.${safetyRules}${langInstruction}`;
    } else if (persona === "urban") {
      systemInstruction = `You are an Urban Indoor Plant Stylist & Apartment Gardening Guide specializing in small spaces, low-light rooms, balcony containers, and pet/child-conscious home greenery.${safetyRules}${langInstruction}`;
    } else if (persona === "organic") {
      systemInstruction = `You are an Organic Gardening Guide specializing in outdoor beds, companion planting, natural pest deterrents, compost, mulch, and soil health.${safetyRules}${langInstruction}`;
    }

    if (plantContext) {
      systemInstruction += `\n\nActive Plant Context:
- Common Name: ${String(plantContext.commonName || "Unknown").slice(0, 120)}
- Scientific Name: ${String(plantContext.scientificName || "Unknown").slice(0, 120)}
- Difficulty Level: ${String(plantContext.difficultyLevel || "Standard").slice(0, 60)}
- Light Needs: ${String(plantContext.careInstructions?.light?.level || "Bright Indirect Light").slice(0, 100)}
- Watering: ${String(plantContext.careInstructions?.watering?.frequency || "Regular").slice(0, 100)}
- Current Health: ${String(plantContext.healthAssessment?.status || "Normal").slice(0, 60)}`;
    }

    const { reply, modelUsed, tier, fallbackUsed } = await executeChatCompletion({
      systemInstruction,
      history: safeHistory,
      message: trimmedMessage,
      persona: String(persona || "botanist"),
      cohort: accessCtx.cohort,
      actorKey: accessCtx.actorKey,
    });
    providerSucceeded = true;

    res.json({
      success: true,
      reply,
      modelUsed,
      complexityTier: tier,
      fallbackUsed,
    });
  } catch (error: any) {
    if (reservation && !providerSucceeded) {
      reservation.refund();
    }
    if (error instanceof AIProviderError) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
        retryable: error.retryable,
      });
    }
    console.error("Error in /api/chat:", error);
    return res.status(500).json({
      error: error?.message || "Failed to process chat message.",
      retryable: true,
    });
  }
});

// Plant Doctor leaf health assessment endpoint (cautious, evidence-based)
app.post("/api/diagnose-leaf", async (req, res) => {
  let reservation: QuotaReservation | null = null;
  let providerSucceeded = false;
  try {
    const {
      imageBase64: rawBase64,
      imageUrl,
      mimeType: requestedMime = "image/jpeg",
      specificSymptoms = "",
      language = "en",
    } = req.body;

    const imageInput = (imageUrl || rawBase64 || "").trim();
    if (!imageInput) {
      return res.status(400).json({ error: "Missing image data (imageUrl or imageBase64 required)." });
    }

    const safeSymptoms = String(specificSymptoms || "").trim().slice(0, MAX_NOTES_CHARS);

    // Validate and sanitize uploaded image BEFORE reserving quota
    const { cleanBase64, mimeType } = await parseAndSanitizeImageAsync(
      imageInput,
      requestedMime
    );

    reservation = await enforceFeatureAccess(req, res, "doctor");
    if (!reservation) return;
    const accessCtx = reservation.ctx;

    const langInstruction =
      language && language !== "en"
        ? `IMPORTANT: Generate all text descriptions, possible causes, evidence, questions, safety notes, and steps in language code "${language}".`
        : "";

    const systemPrompt = `You are a careful, evidence-based Plant Health Specialist.
CRITICAL CHECK: First inspect the photo to verify if it contains a plant, leaf, stem, flower, or botanical specimen.
If the image does NOT contain a plant or leaf:
1) Set 'isPlant' to false
2) Set 'notPlantMessage' to "This is not a plant. Please upload a photo of a plant leaf or stem."
3) Set 'diagnosisTitle' to "This is not a plant"

RELIABILITY & SAFETY RULES (MANDATORY):
- Present POSSIBLE CAUSES rather than claiming a diagnosis is certain.
- Explicitly list 'supportingEvidence' describing concrete visual clues visible in the photo (color patterns, lesion edges, webbing, wilting, soil appearance, etc.).
- Set 'confidence' honestly to "low", "medium", or "high".
- When the photo is blurry, dark, partial, or multiple causes look similar, set 'needsMoreInfo' to true and include specific 'followUpQuestions' asking for additional photo angles (e.g., underside of leaf, whole plant, soil) or care details (watering schedule, light, drainage, recent changes).
- Give practical, proportionate 'treatmentPlan' next steps (3 to 7 clear steps tailored to the observed signs).
- Include a cautious 'safetyNote' covering toxicity and chemical/spray safety around BOTH pets AND young children. NEVER claim a plant is safe to eat based on an uncertain identification.

You MUST return valid JSON strictly matching the requested schema.
${langInstruction}`;

    const userPrompt = `Examine this photo carefully for possible plant health issues, pests, environmental stress, or non-plant detection.
User reported symptoms/context: "${safeSymptoms || "None specified"}".

Return a valid JSON object with this exact structure:
{
  "isPlant": true,
  "notPlantMessage": "",
  "diagnosisTitle": "Likely issue summary using cautious wording (e.g., 'Possible Overwatering Stress or Leaf Spot')",
  "severity": "Low / Moderate / High / Critical",
  "confidence": "low / medium / high",
  "primaryCause": "Most likely explanation phrased cautiously (not a guaranteed diagnosis)",
  "possibleCauses": ["Most likely cause", "Second plausible cause", "Third alternative if relevant"],
  "supportingEvidence": ["Concrete visual clue 1 observed in the photo", "Concrete visual clue 2"],
  "needsMoreInfo": false,
  "followUpQuestions": ["Specific extra photo angle or care question if needed"],
  "safetyNote": "Cautious reminder about plant/spray toxicity around pets and young children; never consume an uncertain plant.",
  "affectedParts": ["Leaves", "Stems"],
  "contributingFactors": ["Factor 1", "Factor 2"],
  "treatmentPlan": [
    {
      "step": 1,
      "title": "Practical Step Title",
      "description": "Clear, safe, actionable step tailored to the observed clues."
    }
  ],
  "prognosis": "Cautious outlook",
  "estimatedRecoveryTime": "Estimated timeframe to observe new healthy growth"
}`;

    const { rawContent, modelUsed, fallbackUsed } = await executeVisionJsonCompletion({
      feature: "doctor",
      systemPrompt,
      userPrompt,
      cleanBase64,
      mimeType,
      cohort: accessCtx.cohort,
      actorKey: accessCtx.actorKey,
    });
    // Provider returned a response; do NOT auto-refund on subsequent parsing errors
    providerSucceeded = true;

    let parsedRaw: any;
    try {
      parsedRaw = JSON.parse(rawContent);
    } catch {
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsedRaw = JSON.parse(jsonMatch[0]);
        } catch {
          throw new AIProviderError(
            "The Plant Doctor service returned an unreadable response. Please try again with a clearer photo.",
            503,
            "AI_PARSE_ERROR",
            true
          );
        }
      } else {
        throw new AIProviderError(
          "The Plant Doctor service returned an unreadable response. Please try again with a clearer photo.",
          503,
          "AI_PARSE_ERROR",
          true
        );
      }
    }

    const normalizedDiagnosis = normalizeLeafDiagnosis(parsedRaw);

    res.json({
      success: true,
      diagnosis: normalizedDiagnosis,
      modelUsed,
      fallbackUsed,
    });
  } catch (error: any) {
    if (reservation && !providerSucceeded) {
      reservation.refund();
    }
    if (error instanceof AIProviderError) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
        retryable: error.retryable,
      });
    }
    console.error("Error in /api/diagnose-leaf:", error);
    return res.status(500).json({
      error: error?.message || "Failed to analyze plant image.",
      retryable: true,
    });
  }
});

// Dummy WebSocket server for Vite HMR client to connect cleanly without error in sandbox environment
const viteHmrWss = new WebSocketServer({ noServer: true });
viteHmrWss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "connected" }));
  ws.on("message", () => {});
  const pingInterval = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.ping();
    }
  }, 30000);
  ws.on("close", () => clearInterval(pingInterval));
});

server.on("upgrade", (request, socket, head) => {
  viteHmrWss.handleUpgrade(request, socket, head, (ws) => {
    viteHmrWss.emit("connection", ws, request);
  });
});

// Vite middleware in dev or static files in production
async function start() {
  const distPath = path.resolve(process.cwd(), "dist");
  const hasBuiltDist = fs.existsSync(path.join(distPath, "index.html"));
  const isCompiledEntry = Boolean(
    process.argv[1] &&
      (process.argv[1].endsWith(".cjs") || process.argv[1].endsWith(".js"))
  );
  const isProduction =
    process.env.NODE_ENV === "production" || (isCompiledEntry && hasBuiltDist);

  if (!isProduction) {
    let viteInstance: any = null;
    const vitePromise = (async () => {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
        },
        appType: "spa",
      });
      viteInstance = vite;
      return vite;
    })();

    vitePromise.catch((err) => {
      console.error("Failed to initialize Vite dev middleware:", err);
    });

    app.use(async (req, res, next) => {
      try {
        const vite = viteInstance || (await vitePromise);
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      `FloraGuide Server running on http://0.0.0.0:${PORT} (${isProduction ? "production" : "development"})`
    );

    // Lightweight periodic Shopify reconciliation (no-op when Shopify Admin API isn't configured)
    const reconcileTimer = setInterval(() => {
      const cfg = getShopifyBillingConfig();
      if (!cfg.adminConfigured) return;
      runShopifyReconciliation({
        store: sharedEntitlementStore,
        fetchOrderStatus: fetchShopifyOrderForReconcile,
      }).catch((err) => {
        console.warn("Scheduled billing reconciliation warning:", err);
      });
    }, 6 * 60 * 60 * 1000);
    if (typeof reconcileTimer.unref === "function") {
      reconcileTimer.unref();
    }
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

