import React, { useState, useEffect } from "react";
import {
  X,
  Bell,
  BellOff,
  BellRing,
  Droplets,
  CheckCircle2,
  AlertCircle,
  Volume2,
  VolumeX,
  Calendar,
  Sparkles,
  Clock,
  Send,
} from "lucide-react";
import { SavedPlant } from "../types";
import {
  getReminderPreferences,
  saveReminderPreferences,
  getNotificationPermissionState,
  requestNotificationPermission,
  calculatePlantWateringStatus,
  sendTestWateringNotification,
  PlantWateringStatus,
  ReminderPreferences,
} from "../services/wateringReminders";

interface WateringRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  plants: SavedPlant[];
  onWaterPlant: (plantId: string) => void;
}

export const WateringRemindersModal: React.FC<WateringRemindersModalProps> = ({
  isOpen,
  onClose,
  plants,
  onWaterPlant,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [preferences, setPreferences] = useState<ReminderPreferences>(getReminderPreferences);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPermission(getNotificationPermissionState());
      setPreferences(getReminderPreferences());
      setStatusMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const plantStatuses: PlantWateringStatus[] = plants.map(calculatePlantWateringStatus);
  const duePlants = plantStatuses.filter((s) => s.isDue);
  const upcomingPlants = plantStatuses
    .filter((s) => !s.isDue)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const handleRequestPermission = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === "granted") {
      const updated = { ...preferences, enabled: true };
      setPreferences(updated);
      saveReminderPreferences(updated);
      setStatusMessage({
        text: "Browser notifications successfully enabled! You'll receive prompts for thirsty plants.",
        type: "success",
      });
    } else if (result === "denied") {
      setStatusMessage({
        text: "Notifications were blocked in your browser settings. Please click the padlock icon in your address bar to allow notifications.",
        type: "error",
      });
    }
  };

  const handleToggleEnabled = () => {
    if (!preferences.enabled && permission !== "granted") {
      handleRequestPermission();
      return;
    }
    const updated = { ...preferences, enabled: !preferences.enabled };
    setPreferences(updated);
    saveReminderPreferences(updated);
  };

  const handleToggleSound = () => {
    const updated = { ...preferences, soundEnabled: !preferences.soundEnabled };
    setPreferences(updated);
    saveReminderPreferences(updated);
  };

  const handleTimeChange = (time: string) => {
    const updated = { ...preferences, dailyTime: time };
    setPreferences(updated);
    saveReminderPreferences(updated);
  };

  const handleSendTest = () => {
    if (permission !== "granted") {
      handleRequestPermission();
      return;
    }
    const sent = sendTestWateringNotification();
    if (sent) {
      setStatusMessage({
        text: "Test notification sent! Look for the FloraGuide alert on your screen.",
        type: "success",
      });
    } else {
      setStatusMessage({
        text: "Could not send test notification. Check your browser permissions.",
        type: "error",
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-950/70 backdrop-blur-xs animate-in fade-in overflow-y-auto">
      <div className="bg-[#faf9f5] dark:bg-stone-900 text-stone-900 dark:text-stone-100 rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl border border-stone-200 dark:border-stone-800 my-auto relative space-y-5 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-200/80 dark:border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-800 text-white flex items-center justify-center shadow-md">
              <BellRing className="w-5 h-5 text-teal-100" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-lg sm:text-xl text-stone-900 dark:text-stone-100">
                Watering Reminders
              </h2>
              <p className="text-2xs sm:text-xs text-stone-500 dark:text-stone-400">
                Browser notifications and scheduled hydration rhythms
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-stone-200/60 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 flex items-center justify-center text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Message */}
        {statusMessage && (
          <div
            className={`p-3 rounded-2xl text-xs flex items-center gap-2.5 ${
              statusMessage.type === "success"
                ? "bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 border border-teal-200 dark:border-teal-800"
                : statusMessage.type === "error"
                ? "bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800"
                : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
            }`}
          >
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span className="flex-1 text-2xs sm:text-xs font-medium">{statusMessage.text}</span>
          </div>
        )}

        {/* Permission & Settings Banner */}
        <div className="bg-white dark:bg-stone-800/80 rounded-2xl p-4 border border-stone-200/90 dark:border-stone-700 shadow-2xs space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100 dark:border-stone-700/60">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-3 h-3 rounded-full ${
                  permission === "granted" && preferences.enabled
                    ? "bg-teal-700 animate-pulse"
                    : permission === "denied"
                    ? "bg-rose-700"
                    : "bg-amber-700"
                }`}
              />
              <div>
                <div className="font-semibold text-xs sm:text-sm text-stone-900 dark:text-white">
                  Browser Notifications:{" "}
                  <span
                    className={
                      permission === "granted"
                        ? "text-teal-800 dark:text-teal-300 font-bold"
                        : permission === "denied"
                        ? "text-rose-800 dark:text-rose-300 font-bold"
                        : "text-amber-800 dark:text-amber-300 font-bold"
                    }
                  >
                    {permission === "granted"
                      ? preferences.enabled
                        ? "Active"
                        : "Paused"
                      : permission === "denied"
                      ? "Blocked in Browser"
                      : "Permission Required"}
                  </span>
                </div>
                <p className="text-3xs text-stone-500 dark:text-stone-400">
                  {permission === "granted"
                    ? "Gentle desktop alerts arrive when any specimen requires moisture."
                    : permission === "denied"
                    ? "Notifications were disallowed. Enable in browser site settings to receive reminders."
                    : "Grant browser permission to receive watering alerts even when tabs are closed."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {permission !== "granted" ? (
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  className="px-3.5 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Enable Reminders</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleEnabled}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    preferences.enabled
                      ? "bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-300"
                      : "bg-teal-800 text-white hover:bg-teal-900"
                  }`}
                >
                  {preferences.enabled ? (
                    <>
                      <BellOff className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </>
                  )}
                </button>
              )}

              {permission === "granted" && (
                <button
                  type="button"
                  onClick={handleSendTest}
                  title="Send a sample notification to test"
                  className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-300 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Send className="w-3 h-3" />
                  <span className="hidden sm:inline">Test Alert</span>
                </button>
              )}
            </div>
          </div>

          {/* Preferences Sub-row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200/60 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-stone-500" />
                <span className="text-2xs font-medium text-stone-700 dark:text-stone-300">Daily Alert Time:</span>
              </div>
              <input
                type="time"
                value={preferences.dailyTime || "09:00"}
                onChange={(e) => handleTimeChange(e.target.value)}
                className="bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-2 py-0.5 text-xs text-stone-800 dark:text-stone-200 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200/60 dark:border-stone-800">
              <div className="flex items-center gap-2">
                {preferences.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-stone-400" />
                )}
                <span className="text-2xs font-medium text-stone-700 dark:text-stone-300">Chime Sound:</span>
              </div>
              <button
                type="button"
                onClick={handleToggleSound}
                className={`text-2xs font-bold px-2.5 py-1 rounded-lg cursor-pointer ${
                  preferences.soundEnabled
                    ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                    : "bg-stone-200 text-stone-600 dark:bg-stone-700 dark:text-stone-400"
                }`}
              >
                {preferences.soundEnabled ? "Enabled" : "Muted"}
              </button>
            </div>
          </div>
        </div>

        {/* Due Plants Section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Needs Water Today ({duePlants.length})</span>
            </h3>
            {duePlants.length > 0 && (
              <span className="text-3xs text-rose-700 dark:text-rose-400 font-semibold uppercase tracking-wider">
                Immediate Attention
              </span>
            )}
          </div>

          {duePlants.length === 0 ? (
            <div className="p-4 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-900/40 text-center space-y-1">
              <CheckCircle2 className="w-6 h-6 text-teal-700 dark:text-teal-400 mx-auto" />
              <p className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                All plants are hydrated and happy!
              </p>
              <p className="text-3xs text-stone-500 dark:text-stone-400">
                No specimens currently require watering. Check upcoming schedule below.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin pr-1">
              {duePlants.map(({ plant, statusLabel, isOverdue }) => (
                <div
                  key={plant.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                    isOverdue
                      ? "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900"
                      : "bg-amber-50/60 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={plant.imageUrl}
                      alt={plant.nickname}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-stone-200/50 dark:border-stone-700"
                    />
                    <div className="truncate">
                      <div className="font-serif font-bold text-xs sm:text-sm text-stone-900 dark:text-white truncate">
                        {plant.nickname}
                      </div>
                      <div className="text-3xs text-stone-500 dark:text-stone-400 truncate">
                        {plant.plantData?.commonName} · {plant.location || "Indoor"}
                      </div>
                      <span
                        className={`inline-block mt-0.5 text-3xs px-2 py-0.5 rounded-full font-bold ${
                          isOverdue
                            ? "bg-rose-200/80 text-rose-900 dark:bg-rose-900 dark:text-rose-200"
                            : "bg-amber-200/80 text-amber-900 dark:bg-amber-900 dark:text-amber-200"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onWaterPlant(plant.id)}
                    className="px-3 py-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold shrink-0 transition-transform active:scale-95 shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Droplets className="w-3.5 h-3.5 text-teal-200" />
                    <span>Watered</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Schedule */}
        <div className="space-y-2">
          <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-stone-500" />
            <span>Upcoming Watering Schedule</span>
          </h3>

          <div className="bg-white dark:bg-stone-800/60 rounded-2xl p-3 border border-stone-200/80 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-700/60 text-xs max-h-40 overflow-y-auto scrollbar-thin">
            {upcomingPlants.length === 0 ? (
              <p className="text-3xs text-stone-400 italic py-2 text-center">No other plants logged.</p>
            ) : (
              upcomingPlants.map(({ plant, daysRemaining, intervalDays }) => (
                <div key={plant.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-2 h-2 rounded-full bg-teal-700 shrink-0" />
                    <span className="font-semibold text-stone-800 dark:text-stone-200 truncate">
                      {plant.nickname}
                    </span>
                    <span className="text-3xs text-stone-400 hidden sm:inline">
                      ({plant.plantData?.commonName})
                    </span>
                  </div>
                  <span className="text-3xs font-medium text-stone-600 dark:text-stone-400 shrink-0 bg-stone-100 dark:bg-stone-700/80 px-2 py-0.5 rounded-md">
                    Due in {daysRemaining} day{daysRemaining === 1 ? "" : "s"} · Every {intervalDays}d
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
