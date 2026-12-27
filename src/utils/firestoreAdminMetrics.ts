import { collection, doc, getDocs, limit, orderBy, query, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export const OWNER_EMAIL = "hamadmuzemil@gmail.com";

export interface AdminMetricDailyRecord {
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
  syncedAt: string;
}

export async function saveDailyMetricRollup(record: Omit<AdminMetricDailyRecord, "syncedAt">): Promise<void> {
  const ref = doc(db, "adminMetrics", record.dateKey);
  await setDoc(ref, {
    dateKey: String(record.dateKey),
    attempts: Math.max(0, Math.round(record.attempts)),
    successes: Math.max(0, Math.round(record.successes)),
    failures: Math.max(0, Math.round(record.failures)),
    fallbacks: Math.max(0, Math.round(record.fallbacks)),
    totalCostUsd: Number((record.totalCostUsd || 0).toFixed(6)),
    avgLatencyMs: Math.max(0, Math.round(record.avgLatencyMs)),
    identifyCostUsd: Number((record.identifyCostUsd || 0).toFixed(6)),
    doctorCostUsd: Number((record.doctorCostUsd || 0).toFixed(6)),
    chatCostUsd: Number((record.chatCostUsd || 0).toFixed(6)),
    trialCostUsd: Number((record.trialCostUsd || 0).toFixed(6)),
    trialAttempts: Math.max(0, Math.round(record.trialAttempts)),
    paidUsers: Math.max(0, Math.round(record.paidUsers)),
    syncedAt: new Date().toISOString(),
  });
}

export async function loadRecentDailyMetricRollups(maxItems = 30): Promise<AdminMetricDailyRecord[]> {
  const q = query(collection(db, "adminMetrics"), orderBy("dateKey", "desc"), limit(maxItems));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as AdminMetricDailyRecord);
}
