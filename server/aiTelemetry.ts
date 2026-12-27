import crypto from "crypto";

export const OWNER_EMAIL = "hamadmuzemil@gmail.com";

// Verified active model roster (retired previews & unverified IDs removed)
export const VERIFIED_MODELS = {
  groq: {
    chatSimple: "openai/gpt-oss-20b",
    chatComplex: "openai/gpt-oss-120b",
    vision: "qwen/qwen3.8-27b",
  },
  gemini: {
    default: "gemini-helium",
  },
} as const;

export type AITaskKey = "identify" | "doctor" | "chat_simple" | "chat_complex";
export type AIFeatureBucket = "identify" | "doctor" | "chat";
export type UserCohort = "free" | "trial" | "paid";
export type AttemptRole = "primary" | "retry" | "backup";
export type AttemptOutcome =
  | "success"
  | "failed_400"
  | "failed_404"
  | "failed_429"
  | "failed_5xx"
  | "timeout"
  | "failed_parse"
  | "failed_unknown";

export type UpstreamErrorClass =
  | "invalid_request"
  | "retired_model"
  | "rate_limit"
  | "timeout"
  | "server_error"
  | "unknown";

export interface ModelRate {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cachedInputPerMillionUsd?: number;
  note: string;
}

function parseEnvNumber(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

// Official published Groq rates + env-configurable Gemini rate (0 default for AI Studio baseline/free tier)
export function getModelRateTable(): Record<string, ModelRate> {
  return {
    "openai/gpt-oss-20b": {
      inputPerMillionUsd: parseEnvNumber("COST_GPT_OSS_20B_INPUT_PER_M", 0.17),
      outputPerMillionUsd: parseEnvNumber("COST_GPT_OSS_20B_OUTPUT_PER_M", 0.36),
      cachedInputPerMillionUsd: 0.09,
      note: "Groq Production rate card (verified)",
    },
    "openai/gpt-oss-120b": {
      inputPerMillionUsd: parseEnvNumber("COST_GPT_OSS_120B_INPUT_PER_M", 0.33),
      outputPerMillionUsd: parseEnvNumber("COST_GPT_OSS_120B_OUTPUT_PER_M", 0.71),
      cachedInputPerMillionUsd: 0.17,
      note: "Groq Production rate card (verified)",
    },
    "qwen/qwen3.8-27b": {
      inputPerMillionUsd: parseEnvNumber("COST_QWEN_38_27B_INPUT_PER_M", 0.8),
      outputPerMillionUsd: parseEnvNumber("COST_QWEN_38_27B_OUTPUT_PER_M", 4.0),
      note: "Groq Preview vision rate card (monitor discontinuation risk)",
    },
    "gemini-helium": {
      inputPerMillionUsd: parseEnvNumber("COST_GEMINI_HELIUM_INPUT_PER_M", 0),
      outputPerMillionUsd: parseEnvNumber("COST_GEMINI_HELIUM_OUTPUT_PER_M", 0),
      note: "AI Studio baseline/free tier (set COST_GEMINI_HELIUM_*_PER_M env vars to model paid rates)",
    },
  };
}

export function estimateAttemptCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  cachedInputTokens = 0
): number {
  const rates = getModelRateTable();
  const rate = rates[model];
  if (!rate) return 0;

  const billableUncached = Math.max(0, inputTokens - cachedInputTokens);
  const cachedRate = rate.cachedInputPerMillionUsd ?? rate.inputPerMillionUsd;
  const inputCost =
    (billableUncached / 1_000_000) * rate.inputPerMillionUsd +
    (Math.max(0, cachedInputTokens) / 1_000_000) * cachedRate;
  const outputCost = (Math.max(0, outputTokens) / 1_000_000) * rate.outputPerMillionUsd;
  return Number((inputCost + outputCost).toFixed(8));
}

export function getSpendCaps() {
  return {
    dailyUsd: parseEnvNumber("AI_DAILY_SPEND_CAP_USD", 5),
    monthlyUsd: parseEnvNumber("AI_MONTHLY_SPEND_CAP_USD", 50),
  };
}

export function getVisionPrimaryProvider(): "gemini" | "groq" {
  const raw = (process.env.VISION_PRIMARY || "gemini").trim().toLowerCase();
  return raw === "groq" ? "groq" : "gemini";
}

// Deterministic zero-cost router: 20B for routine care, 120B for complex/multi-part/safety/diagnostic queries
export function classifyChatComplexity(params: {
  message: string;
  historyCount: number;
  persona?: string;
}): { tier: "simple" | "complex"; reason: string } {
  const msg = params.message.trim();
  const lower = msg.toLowerCase();

  if (params.persona === "doctor") {
    return { tier: "complex", reason: "doctor_persona" };
  }

  const safetyOrDiagnosticKeywords = [
    "toxic",
    "poison",
    "eat",
    "edible",
    "child",
    "kid",
    "baby",
    "toddler",
    "cat",
    "dog",
    "pet",
    "swallow",
    "ingested",
    "root rot",
    "fungal",
    "fungus",
    "bacteria",
    "blight",
    "mildew",
    "thrip",
    "spider mite",
    "mealybug",
    "scale",
    "aphid",
    "chlorosis",
    "necrosis",
    "diagnos",
    "dying",
    "rot",
    "pest",
    "disease",
    "yellow",
    "brown spot",
    "curling",
    "wilting",
    "droop",
    "fertilizer burn",
    "deficienc",
    "ph",
  ];

  if (safetyOrDiagnosticKeywords.some((kw) => lower.includes(kw))) {
    return { tier: "complex", reason: "diagnostic_or_safety_keyword" };
  }

  if (msg.length >= 260) {
    return { tier: "complex", reason: "long_prompt" };
  }

  const questionMarks = (msg.match(/\?/g) || []).length;
  if (questionMarks >= 2) {
    return { tier: "complex", reason: "multi_part_question" };
  }

  if (params.historyCount >= 6 && msg.length >= 100) {
    return { tier: "complex", reason: "deep_multi_turn" };
  }

  return { tier: "simple", reason: "routine_care_query" };
}

export function extractRetryAfterMs(err: any): number {
  const headerVal =
    err?.headers?.get?.("retry-after") ||
    err?.headers?.["retry-after"] ||
    err?.response?.headers?.get?.("retry-after") ||
    err?.response?.headers?.["retry-after"];

  if (headerVal !== undefined && headerVal !== null) {
    const asSeconds = Number(headerVal);
    if (Number.isFinite(asSeconds) && asSeconds >= 0) {
      return Math.min(3000, Math.max(400, Math.round(asSeconds * 1000)));
    }
    const asDate = Date.parse(String(headerVal));
    if (Number.isFinite(asDate)) {
      const diff = asDate - Date.now();
      return Math.min(3000, Math.max(400, diff));
    }
  }
  return 1000;
}

export function classifyUpstreamError(
  err: any
): { errorClass: UpstreamErrorClass; outcome: AttemptOutcome; status: number | null; retryAfterMs: number } {
  const msg = String(err?.message || err || "").toLowerCase();
  const statusRaw = err?.status ?? err?.statusCode ?? err?.code;
  const status = typeof statusRaw === "number" ? statusRaw : null;

  if (
    err?.name === "TimeoutError" ||
    err?.name === "AbortError" ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("aborted")
  ) {
    return { errorClass: "timeout", outcome: "timeout", status, retryAfterMs: 0 };
  }

  if (
    status === 404 ||
    msg.includes("decommissioned") ||
    msg.includes("retired") ||
    msg.includes("model_not_found") ||
    msg.includes("model not found") ||
    (msg.includes("not found") && msg.includes("model"))
  ) {
    return { errorClass: "retired_model", outcome: "failed_404", status: status ?? 404, retryAfterMs: 0 };
  }

  if (
    status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("rate_limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("too many requests") ||
    msg.includes("quota")
  ) {
    return {
      errorClass: "rate_limit",
      outcome: "failed_429",
      status: status ?? 429,
      retryAfterMs: extractRetryAfterMs(err),
    };
  }

  if (
    status === 400 ||
    status === 422 ||
    msg.includes("invalid_argument") ||
    msg.includes("invalid request") ||
    msg.includes("malformed") ||
    msg.includes("unsupported image") ||
    msg.includes("could not process image")
  ) {
    return {
      errorClass: "invalid_request",
      outcome: "failed_400",
      status: status ?? 400,
      retryAfterMs: 0,
    };
  }

  if (
    (status !== null && status >= 500) ||
    msg.includes("internal error") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed") ||
    msg.includes("bad gateway") ||
    msg.includes("service unavailable")
  ) {
    return {
      errorClass: "server_error",
      outcome: "failed_5xx",
      status: status ?? 503,
      retryAfterMs: 600,
    };
  }

  return { errorClass: "unknown", outcome: "failed_unknown", status, retryAfterMs: 0 };
}

// Track models marked retired/unavailable during this server lifecycle
const disabledModels = new Map<string, { reason: string; detectedAt: string }>();

export function markModelUnavailable(provider: "groq" | "gemini", model: string, reason: string) {
  const key = `${provider}/${model}`;
  if (!disabledModels.has(key)) {
    const record = { reason, detectedAt: new Date().toISOString() };
    disabledModels.set(key, record);
    console.error(
      JSON.stringify({
        event: "ai_model_unavailable_alert",
        modelKey: key,
        reason,
        ts: record.detectedAt,
      })
    );
  }
}

export function isModelUnavailable(provider: "groq" | "gemini", model: string): boolean {
  return disabledModels.has(`${provider}/${model}`);
}

export function getUnavailableModels(): Array<{ modelKey: string; reason: string; detectedAt: string }> {
  return Array.from(disabledModels.entries()).map(([modelKey, info]) => ({
    modelKey,
    ...info,
  }));
}

export interface AIAttemptRecord {
  dateKey: string; // YYYY-MM-DD UTC
  monthKey: string; // YYYY-MM UTC
  ts: string;
  task: AITaskKey;
  feature: AIFeatureBucket;
  cohort: UserCohort;
  actorHash: string;
  provider: "groq" | "gemini";
  model: string;
  role: AttemptRole;
  outcome: AttemptOutcome;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  estimatedCostUsd: number;
  fallbackUsed: boolean;
  complexityReason?: string;
  errorSummary?: string;
}

const MAX_RECENT_EVENTS = 5000;
const attemptLog: AIAttemptRecord[] = [];
let totalEventsEver = 0;

// Aggregate stores for fast O(1) dashboard & spend-breaker checks
const dailySpendUsd = new Map<string, number>();
const monthlySpendUsd = new Map<string, number>();

export function hashActorKey(actorKey: string): string {
  return crypto.createHash("sha256").update(`fg:${actorKey}`).digest("hex").slice(0, 12);
}

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getUtcMonthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export function isSpendCapReached(): { blocked: boolean; reason?: string; dailyUsd: number; monthlyUsd: number } {
  const caps = getSpendCaps();
  const today = getUtcDateKey();
  const month = getUtcMonthKey();
  const daily = dailySpendUsd.get(today) || 0;
  const monthly = monthlySpendUsd.get(month) || 0;

  if (caps.dailyUsd > 0 && daily >= caps.dailyUsd) {
    return { blocked: true, reason: "daily_spend_cap", dailyUsd: daily, monthlyUsd: monthly };
  }
  if (caps.monthlyUsd > 0 && monthly >= caps.monthlyUsd) {
    return { blocked: true, reason: "monthly_spend_cap", dailyUsd: daily, monthlyUsd: monthly };
  }
  return { blocked: false, dailyUsd: daily, monthlyUsd: monthly };
}

export function recordAIAttempt(input: {
  task: AITaskKey;
  feature: AIFeatureBucket;
  cohort: UserCohort;
  actorKey: string;
  provider: "groq" | "gemini";
  model: string;
  role: AttemptRole;
  outcome: AttemptOutcome;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  fallbackUsed: boolean;
  complexityReason?: string;
  errorSummary?: string;
}): AIAttemptRecord {
  const now = new Date();
  const dateKey = getUtcDateKey(now);
  const monthKey = getUtcMonthKey(now);
  const cachedInputTokens = input.cachedInputTokens ?? 0;
  const estimatedCostUsd = estimateAttemptCostUsd(
    input.model,
    input.inputTokens,
    input.outputTokens,
    cachedInputTokens
  );

  const record: AIAttemptRecord = {
    dateKey,
    monthKey,
    ts: now.toISOString(),
    task: input.task,
    feature: input.feature,
    cohort: input.cohort,
    actorHash: hashActorKey(input.actorKey),
    provider: input.provider,
    model: input.model,
    role: input.role,
    outcome: input.outcome,
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    inputTokens: Math.max(0, Math.round(input.inputTokens)),
    outputTokens: Math.max(0, Math.round(input.outputTokens)),
    cachedInputTokens: Math.max(0, Math.round(cachedInputTokens)),
    estimatedCostUsd,
    fallbackUsed: input.fallbackUsed,
    complexityReason: input.complexityReason,
    errorSummary: input.errorSummary ? input.errorSummary.slice(0, 180) : undefined,
  };

  attemptLog.push(record);
  totalEventsEver += 1;
  if (attemptLog.length > MAX_RECENT_EVENTS) {
    attemptLog.shift();
  }

  dailySpendUsd.set(dateKey, (dailySpendUsd.get(dateKey) || 0) + estimatedCostUsd);
  monthlySpendUsd.set(monthKey, (monthlySpendUsd.get(monthKey) || 0) + estimatedCostUsd);

  // Structured non-PII JSON server log
  console.log(
    JSON.stringify({
      event: "ai_attempt",
      date: record.dateKey,
      task: record.task,
      feature: record.feature,
      cohort: record.cohort,
      provider: record.provider,
      model: record.model,
      role: record.role,
      outcome: record.outcome,
      latencyMs: record.latencyMs,
      inputTokens: record.inputTokens,
      outputTokens: record.outputTokens,
      estCostUsd: record.estimatedCostUsd,
      fallback: record.fallbackUsed,
      reason: record.complexityReason,
      err: record.errorSummary,
    })
  );

  return record;
}

export interface FeatureSummary {
  attempts: number;
  successes: number;
  failures: number;
  retries: number;
  fallbacks: number;
  totalCostUsd: number;
  costPerSuccessUsd: number;
  avgLatencyMs: number;
}

function createEmptyFeatureSummary(): FeatureSummary {
  return {
    attempts: 0,
    successes: 0,
    failures: 0,
    retries: 0,
    fallbacks: 0,
    totalCostUsd: 0,
    costPerSuccessUsd: 0,
    avgLatencyMs: 0,
  };
}

export function getDashboardStats(dateFilter?: string) {
  const today = getUtcDateKey();
  const currentMonth = getUtcMonthKey();
  const filtered = dateFilter
    ? attemptLog.filter((r) => r.dateKey === dateFilter)
    : attemptLog;

  const byFeature: Record<AIFeatureBucket, FeatureSummary> = {
    identify: createEmptyFeatureSummary(),
    doctor: createEmptyFeatureSummary(),
    chat: createEmptyFeatureSummary(),
  };

  const latencySums: Record<AIFeatureBucket, number> = { identify: 0, doctor: 0, chat: 0 };
  const byModel: Record<
    string,
    {
      model: string;
      attempts: number;
      successes: number;
      failures: number;
      totalCostUsd: number;
      avgLatencyMs: number;
      inputTokens: number;
      outputTokens: number;
      _latSum: number;
    }
  > = {};

  const paidUsers = new Set<string>();
  const trialUsers = new Set<string>();
  const freeUsers = new Set<string>();
  let paidCostMonth = 0;
  let trialCostMonth = 0;
  let freeCostMonth = 0;
  let trialCallsTotal = 0;
  let paidCallsTotal = 0;
  let freeCallsTotal = 0;

  let totalAttempts = 0;
  let totalSuccesses = 0;
  let totalFailures = 0;
  let totalRetries = 0;
  let totalFallbacks = 0;
  let totalLatency = 0;
  let totalCostUsd = 0;

  const dailyBuckets: Record<
    string,
    {
      dateKey: string;
      attempts: number;
      successes: number;
      failures: number;
      fallbacks: number;
      totalCostUsd: number;
      avgLatencyMs: number;
      identifyCostUsd: number;
      doctorCostUsd: number;
      chatCostUsd: number;
      trialCostUsd: number;
      trialAttempts: number;
      paidUsers: number;
      _latSum: number;
      _paidSet: Set<string>;
    }
  > = {};

  for (const r of filtered) {
    totalAttempts += 1;
    totalLatency += r.latencyMs;
    totalCostUsd += r.estimatedCostUsd;
    if (r.outcome === "success") totalSuccesses += 1;
    else totalFailures += 1;
    if (r.role === "retry") totalRetries += 1;
    if (r.role === "backup" || r.fallbackUsed) totalFallbacks += 1;

    const fs = byFeature[r.feature];
    fs.attempts += 1;
    fs.totalCostUsd += r.estimatedCostUsd;
    latencySums[r.feature] += r.latencyMs;
    if (r.outcome === "success") fs.successes += 1;
    else fs.failures += 1;
    if (r.role === "retry") fs.retries += 1;
    if (r.role === "backup" || r.fallbackUsed) fs.fallbacks += 1;

    const mKey = `${r.provider}/${r.model}`;
    if (!byModel[mKey]) {
      byModel[mKey] = {
        model: mKey,
        attempts: 0,
        successes: 0,
        failures: 0,
        totalCostUsd: 0,
        avgLatencyMs: 0,
        inputTokens: 0,
        outputTokens: 0,
        _latSum: 0,
      };
    }
    const ms = byModel[mKey];
    ms.attempts += 1;
    if (r.outcome === "success") ms.successes += 1;
    else ms.failures += 1;
    ms.totalCostUsd += r.estimatedCostUsd;
    ms.inputTokens += r.inputTokens;
    ms.outputTokens += r.outputTokens;
    ms._latSum += r.latencyMs;

    if (r.monthKey === currentMonth || dateFilter) {
      if (r.cohort === "paid") {
        paidUsers.add(r.actorHash);
        paidCostMonth += r.estimatedCostUsd;
        paidCallsTotal += 1;
      } else if (r.cohort === "trial") {
        trialUsers.add(r.actorHash);
        trialCostMonth += r.estimatedCostUsd;
        trialCallsTotal += 1;
      } else {
        freeUsers.add(r.actorHash);
        freeCostMonth += r.estimatedCostUsd;
        freeCallsTotal += 1;
      }
    }

    if (!dailyBuckets[r.dateKey]) {
      dailyBuckets[r.dateKey] = {
        dateKey: r.dateKey,
        attempts: 0,
        successes: 0,
        failures: 0,
        fallbacks: 0,
        totalCostUsd: 0,
        avgLatencyMs: 0,
        identifyCostUsd: 0,
        doctorCostUsd: 0,
        chatCostUsd: 0,
        trialCostUsd: 0,
        trialAttempts: 0,
        paidUsers: 0,
        _latSum: 0,
        _paidSet: new Set<string>(),
      };
    }
    const db = dailyBuckets[r.dateKey];
    db.attempts += 1;
    db._latSum += r.latencyMs;
    db.totalCostUsd += r.estimatedCostUsd;
    if (r.outcome === "success") db.successes += 1;
    else db.failures += 1;
    if (r.role === "backup" || r.fallbackUsed) db.fallbacks += 1;
    if (r.feature === "identify") db.identifyCostUsd += r.estimatedCostUsd;
    else if (r.feature === "doctor") db.doctorCostUsd += r.estimatedCostUsd;
    else db.chatCostUsd += r.estimatedCostUsd;
    if (r.cohort === "trial") {
      db.trialCostUsd += r.estimatedCostUsd;
      db.trialAttempts += 1;
    } else if (r.cohort === "paid") {
      db._paidSet.add(r.actorHash);
    }
  }

  for (const key of ["identify", "doctor", "chat"] as AIFeatureBucket[]) {
    const fs = byFeature[key];
    fs.costPerSuccessUsd = fs.successes > 0 ? Number((fs.totalCostUsd / fs.successes).toFixed(6)) : 0;
    fs.avgLatencyMs = fs.attempts > 0 ? Math.round(latencySums[key] / fs.attempts) : 0;
    fs.totalCostUsd = Number(fs.totalCostUsd.toFixed(6));
  }

  const models = Object.values(byModel).map((m) => ({
    model: m.model,
    attempts: m.attempts,
    successes: m.successes,
    failures: m.failures,
    totalCostUsd: Number(m.totalCostUsd.toFixed(6)),
    avgLatencyMs: m.attempts > 0 ? Math.round(m._latSum / m.attempts) : 0,
    inputTokens: m.inputTokens,
    outputTokens: m.outputTokens,
  }));

  const dailyRollups = Object.values(dailyBuckets)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .map((d) => ({
      dateKey: d.dateKey,
      attempts: d.attempts,
      successes: d.successes,
      failures: d.failures,
      fallbacks: d.fallbacks,
      totalCostUsd: Number(d.totalCostUsd.toFixed(6)),
      avgLatencyMs: d.attempts > 0 ? Math.round(d._latSum / d.attempts) : 0,
      identifyCostUsd: Number(d.identifyCostUsd.toFixed(6)),
      doctorCostUsd: Number(d.doctorCostUsd.toFixed(6)),
      chatCostUsd: Number(d.chatCostUsd.toFixed(6)),
      trialCostUsd: Number(d.trialCostUsd.toFixed(6)),
      trialAttempts: d.trialAttempts,
      paidUsers: d._paidSet.size,
    }));

  const caps = getSpendCaps();
  const avgMonthlyCostPerPaidUser =
    paidUsers.size > 0 ? Number((paidCostMonth / paidUsers.size).toFixed(6)) : 0;
  const avgCostPerTrialUser =
    trialUsers.size > 0 ? Number((trialCostMonth / trialUsers.size).toFixed(6)) : 0;

  return {
    generatedAt: new Date().toISOString(),
    dateFilter: dateFilter || null,
    todayDateKey: today,
    currentMonthKey: currentMonth,
    totalEventsRecorded: totalEventsEver,
    inWindowAttempts: totalAttempts,
    // The 8 core beta dashboard metrics
    metrics: {
      costPerSuccessfulIdentifyUsd: byFeature.identify.costPerSuccessUsd,
      costPerSuccessfulDoctorUsd: byFeature.doctor.costPerSuccessUsd,
      costPerChatMessageUsd: byFeature.chat.costPerSuccessUsd,
      avgResponseTimeMs: totalAttempts > 0 ? Math.round(totalLatency / totalAttempts) : 0,
      failedRequestPct:
        totalAttempts > 0 ? Number(((totalFailures / totalAttempts) * 100).toFixed(2)) : 0,
      fallbackFrequencyPct:
        totalAttempts > 0 ? Number(((totalFallbacks / totalAttempts) * 100).toFixed(2)) : 0,
      avgMonthlyCostPerPaidUserUsd: avgMonthlyCostPerPaidUser,
      trialUsage: {
        users: trialUsers.size,
        calls: trialCallsTotal,
        totalCostUsd: Number(trialCostMonth.toFixed(6)),
        avgCostPerTrialUserUsd: avgCostPerTrialUser,
      },
    },
    totals: {
      attempts: totalAttempts,
      successes: totalSuccesses,
      failures: totalFailures,
      retries: totalRetries,
      fallbacks: totalFallbacks,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      todaySpendUsd: Number((dailySpendUsd.get(today) || 0).toFixed(6)),
      monthSpendUsd: Number((monthlySpendUsd.get(currentMonth) || 0).toFixed(6)),
    },
    cohorts: {
      free: { users: freeUsers.size, calls: freeCallsTotal, totalCostUsd: Number(freeCostMonth.toFixed(6)) },
      trial: { users: trialUsers.size, calls: trialCallsTotal, totalCostUsd: Number(trialCostMonth.toFixed(6)) },
      paid: { users: paidUsers.size, calls: paidCallsTotal, totalCostUsd: Number(paidCostMonth.toFixed(6)) },
    },
    byFeature,
    models,
    dailyRollups,
    unavailableModels: getUnavailableModels(),
    rateTable: getModelRateTable(),
    config: {
      visionPrimary: getVisionPrimaryProvider(),
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      spendCaps: caps,
      verifiedModels: VERIFIED_MODELS,
    },
  };
}
