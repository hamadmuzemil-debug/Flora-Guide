/**
 * Browser Watering Reminders Service
 * Manages Web Notifications API, scheduled checks, interval calculations,
 * and persistent browser reminder preferences.
 */

import { SavedPlant } from "../types";

export interface ReminderPreferences {
  enabled: boolean;
  dailyTime: string; // "09:00"
  soundEnabled: boolean;
  quietDaysWeekend: boolean;
  lastNotifiedDate?: string; // YYYY-MM-DD
}

const PREF_KEY = "floraguide_watering_reminders_pref_v1";

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  enabled: false,
  dailyTime: "09:00",
  soundEnabled: true,
  quietDaysWeekend: false,
};

export function getReminderPreferences(): ReminderPreferences {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      return { ...DEFAULT_REMINDER_PREFERENCES, ...JSON.parse(raw) };
    }
  } catch (e) {
    console.error("Error reading reminder preferences:", e);
  }
  return DEFAULT_REMINDER_PREFERENCES;
}

export function saveReminderPreferences(prefs: ReminderPreferences): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch (e) {
    console.error("Error saving reminder preferences:", e);
  }
}

export function getNotificationPermissionState(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }

  try {
    const result = await Notification.requestPermission();
    if (result === "granted") {
      const prefs = getReminderPreferences();
      saveReminderPreferences({ ...prefs, enabled: true });
    }
    return result;
  } catch (err) {
    console.error("Failed to request notification permission:", err);
    return Notification.permission;
  }
}

export interface PlantWateringStatus {
  plant: SavedPlant;
  daysSinceLastWatered: number;
  intervalDays: number;
  daysRemaining: number;
  isDue: boolean;
  isOverdue: boolean;
  statusLabel: string;
}

export function calculatePlantWateringStatus(plant: SavedPlant): PlantWateringStatus {
  const now = new Date();
  const lastDate = plant.lastWateredDate ? new Date(plant.lastWateredDate) : new Date(plant.dateAdded);
  
  // Calculate difference in whole days
  const diffTime = Math.max(0, now.getTime() - lastDate.getTime());
  const daysSinceLastWatered = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const intervalDays = plant.wateringIntervalDays || 7;
  const daysRemaining = intervalDays - daysSinceLastWatered;

  const isDue = daysRemaining <= 0;
  const isOverdue = daysRemaining < 0;

  let statusLabel = "";
  if (isOverdue) {
    const overdueDays = Math.abs(daysRemaining);
    statusLabel = `${overdueDays} ${overdueDays === 1 ? "day" : "days"} overdue`;
  } else if (daysRemaining === 0) {
    statusLabel = "Water today";
  } else if (daysRemaining === 1) {
    statusLabel = "Due tomorrow";
  } else {
    statusLabel = `In ${daysRemaining} days`;
  }

  return {
    plant,
    daysSinceLastWatered,
    intervalDays,
    daysRemaining,
    isDue,
    isOverdue,
    statusLabel,
  };
}

export function getDuePlants(plants: SavedPlant[]): PlantWateringStatus[] {
  return plants
    .map(calculatePlantWateringStatus)
    .filter((s) => s.isDue)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function playChimeSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {
    // AudioContext might be blocked until user gesture
  }
}

export function sendWateringBrowserNotification(title: string, body: string, icon = "/pwa-192x192.png"): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }

  if (Notification.permission !== "granted") {
    return false;
  }

  try {
    const prefs = getReminderPreferences();
    if (prefs.soundEnabled) {
      playChimeSound();
    }

    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.showNotification(title, {
          body,
          icon,
          badge: icon,
          tag: "floraguide-watering-reminder",
        });
      });
    } else {
      new Notification(title, {
        body,
        icon,
        tag: "floraguide-watering-reminder",
      });
    }
    return true;
  } catch (e) {
    console.error("Error creating browser notification:", e);
    return false;
  }
}

export function sendTestWateringNotification(): boolean {
  return sendWateringBrowserNotification(
    "🌿 FloraGuide · Watering Reminders Active",
    "Your garden schedule is active! We'll gently alert you when your plants need hydration."
  );
}

export function checkAndTriggerDueReminders(plants: SavedPlant[]): number {
  const prefs = getReminderPreferences();
  if (!prefs.enabled) return 0;
  if (getNotificationPermissionState() !== "granted") return 0;

  const todayStr = new Date().toISOString().split("T")[0];
  if (prefs.lastNotifiedDate === todayStr) {
    return 0; // Already notified today
  }

  const dueList = getDuePlants(plants);
  if (dueList.length === 0) return 0;

  const primary = dueList[0];
  let bodyText = "";
  if (dueList.length === 1) {
    bodyText = `"${primary.plant.nickname}" needs water today (${primary.statusLabel}).`;
  } else {
    bodyText = `"${primary.plant.nickname}" and ${dueList.length - 1} other plant${dueList.length > 2 ? "s" : ""} need water today.`;
  }

  const success = sendWateringBrowserNotification("🌱 FloraGuide · Thirsty Plants", bodyText);
  if (success) {
    saveReminderPreferences({ ...prefs, lastNotifiedDate: todayStr });
  }

  return dueList.length;
}
