import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Bell,
  BellRing,
  BellOff,
  Droplets,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Volume2,
  VolumeX,
  Plus,
  Search,
  Sprout,
  Send,
  Leaf,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { SavedPlant } from "../types";
import { useLanguage } from "../context/LanguageContext";
import {
  calculatePlantWateringStatus,
  getNotificationPermissionState,
  requestNotificationPermission,
  sendTestWateringNotification,
  getReminderPreferences,
  saveReminderPreferences,
  ReminderPreferences,
  PlantWateringStatus,
} from "../services/wateringReminders";

interface RemindersSectionProps {
  plants: SavedPlant[];
  onWaterPlant: (plantId: string) => Promise<void> | void;
  onSelectPlant?: (plant: SavedPlant) => void;
  onAddNewPlant?: () => void;
  onLoadStarterPlants?: () => void;
  onUpdatePlantInterval?: (plantId: string, newInterval: number) => void;
}

export const RemindersSection: React.FC<RemindersSectionProps> = ({
  plants,
  onWaterPlant,
  onSelectPlant,
  onAddNewPlant,
  onLoadStarterPlants,
  onUpdatePlantInterval,
}) => {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<"all" | "overdue" | "due-today" | "upcoming">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [wateredFeedbackId, setWateredFeedbackId] = useState<string | null>(null);
  const [testNotificationSent, setTestNotificationSent] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() =>
    getNotificationPermissionState()
  );
  const [preferences, setPreferences] = useState<ReminderPreferences>(getReminderPreferences);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);

  useEffect(() => {
    setPermission(getNotificationPermissionState());
  }, []);

  const handleRequestPermission = async () => {
    const res = await requestNotificationPermission();
    setPermission(res);
    setPreferences(getReminderPreferences());
  };

  const handleSendTestNotification = () => {
    const sent = sendTestWateringNotification();
    setTestNotificationSent(sent);
    setTimeout(() => setTestNotificationSent(false), 3500);
  };

  const handleToggleSound = () => {
    const updated = { ...preferences, soundEnabled: !preferences.soundEnabled };
    setPreferences(updated);
    saveReminderPreferences(updated);
  };

  const handleTimeChange = (newTime: string) => {
    const updated = { ...preferences, dailyTime: newTime };
    setPreferences(updated);
    saveReminderPreferences(updated);
  };

  const handleWaterClick = async (plantId: string) => {
    setWateredFeedbackId(plantId);
    await onWaterPlant(plantId);
    setTimeout(() => {
      setWateredFeedbackId((prev) => (prev === plantId ? null : prev));
    }, 2200);
  };

  // Compute status for all plants
  const plantStatuses: PlantWateringStatus[] = plants.map(calculatePlantWateringStatus);

  const overdueCount = plantStatuses.filter((s) => s.isOverdue).length;
  const dueTodayCount = plantStatuses.filter((s) => s.daysRemaining === 0).length;
  const upcomingCount = plantStatuses.filter((s) => s.daysRemaining > 0).length;

  const filteredStatuses = plantStatuses.filter((item) => {
    const matchesSearch =
      item.plant.nickname.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.plant.plantData?.commonName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.plant.location?.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (filter === "overdue") return item.isOverdue;
    if (filter === "due-today") return item.daysRemaining === 0;
    if (filter === "upcoming") return item.daysRemaining > 0;
    return true;
  });

  // Sort: overdue first, then due today, then soonest upcoming
  filteredStatuses.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-24 sm:pb-16 px-3 sm:px-6">
      {/* 1. Header Banner with Distinct Notification Icon */}
      <div className="bg-gradient-to-br from-[#122e23] via-[#16382b] to-[#1d4536] text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-emerald-800/40 relative overflow-hidden">
        {/* Soft Decorative Water Droplet / Notification glow */}
        <div className="absolute -right-10 -bottom-10 w-52 h-52 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-4 right-6 opacity-10 text-emerald-300 pointer-events-none">
          <Droplets className="w-36 h-36" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-400/30">
              <BellRing className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
              <span>{t("reminders.badge", "Care & Hydration Schedules")}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white tracking-tight flex items-center gap-3">
              <span className="p-2 rounded-2xl bg-teal-800/80 border border-teal-500/40 text-teal-200 shadow-md">
                <Bell className="w-6 h-6" />
              </span>
              <span>{t("reminders.title", "Watering & Care Reminders")}</span>
            </h1>
            <p className="text-xs sm:text-sm text-stone-300 max-w-xl leading-relaxed">
              {t(
                "reminders.subtitle",
                "Never miss a watering rhythm. Monitor hydration timelines, overdue tasks, and receive gentle browser alerts tailored to each houseplant."
              )}
            </p>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex items-center gap-2 sm:gap-3 bg-stone-900/60 backdrop-blur-md p-2 rounded-2xl border border-white/10 shrink-0">
            <div className="px-3 py-2 rounded-xl bg-white/5 text-center">
              <div className="text-xs text-stone-400 font-medium">Overdue</div>
              <div
                className={`text-base font-bold font-serif ${
                  overdueCount > 0 ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                {overdueCount}
              </div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div className="px-3 py-2 rounded-xl bg-white/5 text-center">
              <div className="text-xs text-stone-400 font-medium">Today</div>
              <div
                className={`text-base font-bold font-serif ${
                  dueTodayCount > 0 ? "text-amber-300" : "text-stone-300"
                }`}
              >
                {dueTodayCount}
              </div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div className="px-3 py-2 rounded-xl bg-white/5 text-center">
              <div className="text-xs text-stone-400 font-medium">Upcoming</div>
              <div className="text-base font-bold font-serif text-teal-300">
                {upcomingCount}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Notification System Controls & Push Alert Bar */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/90 dark:border-stone-800 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-inner ${
              permission === "granted"
                ? "bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                : permission === "denied"
                ? "bg-rose-50 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800"
                : "bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
            }`}
          >
            {permission === "granted" ? (
              <BellRing className="w-5 h-5" />
            ) : permission === "denied" ? (
              <BellOff className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                Browser Notification Alerts
              </h3>
              <span
                className={`text-3xs font-extrabold uppercase px-2 py-0.5 rounded-full ${
                  permission === "granted"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                    : permission === "denied"
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                }`}
              >
                {permission === "granted"
                  ? "Active"
                  : permission === "denied"
                  ? "Disallowed"
                  : "Not Enabled"}
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {permission === "granted"
                ? `Daily reminders scheduled at ${preferences.dailyTime} (Sound: ${
                    preferences.soundEnabled ? "On" : "Off"
                  })`
                : permission === "denied"
                ? "Notifications were blocked in site settings. Allow them in your browser to get alerts."
                : "Enable notifications to get daily prompts when any specimen needs hydration."}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {permission !== "granted" ? (
            <button
              onClick={handleRequestPermission}
              className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Enable Browser Alerts</span>
            </button>
          ) : (
            <>
              <button
                onClick={handleSendTestNotification}
                className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Send a sample notification to your device right now"
              >
                <Send className="w-3 h-3 text-teal-800 dark:text-teal-400" />
                <span>{testNotificationSent ? "Alert Sent! ✓" : "Test Alert"}</span>
              </button>

              <button
                onClick={handleToggleSound}
                className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-colors cursor-pointer"
                title={preferences.soundEnabled ? "Sound enabled. Click to mute." : "Sound muted. Click to enable sound."}
              >
                {preferences.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-teal-800 dark:text-teal-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-stone-400" />
                )}
              </button>

              <button
                onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  showSettingsDrawer
                    ? "bg-teal-800 text-white"
                    : "bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300"
                }`}
                title="Configure reminder time & preferences"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Optional Preferences Drawer */}
      <AnimatePresence>
        {showSettingsDrawer && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700/80 p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <span className="font-bold text-stone-900 dark:text-white">Preferred Reminder Time</span>
                <p className="text-stone-500 text-2xs">When daily watering notifications should be triggered</p>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-800 dark:text-teal-400" />
                <input
                  type="time"
                  value={preferences.dailyTime}
                  onChange={(e) => handleTimeChange(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Filters - Spacious and touch-friendly */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth">
          <button
            onClick={() => setFilter("all")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              filter === "all"
                ? "bg-teal-800 text-white shadow-xs"
                : "bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-850"
            }`}
          >
            <span>All Plants</span>
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-3xs font-black bg-black/15 dark:bg-white/15">
              {plants.length}
            </span>
          </button>

          <button
            onClick={() => setFilter("overdue")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              filter === "overdue"
                ? "bg-rose-600 text-white shadow-xs"
                : "bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-850"
            }`}
          >
            <span>Overdue</span>
            {overdueCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-3xs font-black bg-rose-500 text-white">
                {overdueCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setFilter("due-today")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              filter === "due-today"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-850"
            }`}
          >
            <span>Due Today</span>
            {dueTodayCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-3xs font-black bg-amber-500 text-white">
                {dueTodayCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setFilter("upcoming")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              filter === "upcoming"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-850"
            }`}
          >
            <span>Upcoming</span>
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-3xs font-black bg-black/15 dark:bg-white/15">
              {upcomingCount}
            </span>
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by nickname or plant..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs text-stone-900 dark:text-white placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
        </div>
      </div>

      {/* 4. Plant Reminders Grid / Empty State */}
      {plants.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 sm:p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-800 dark:text-teal-400 flex items-center justify-center mx-auto shadow-inner">
            <Sprout className="w-8 h-8" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-serif font-bold text-stone-900 dark:text-white">
              No Plants in Your Journal Yet
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Add your houseplants to start calculating automated watering intervals, tracking soil hydration, and receiving reminders.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {onAddNewPlant && (
              <button
                onClick={onAddNewPlant}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Identify & Add Plant</span>
              </button>
            )}
            {onLoadStarterPlants && (
              <button
                onClick={onLoadStarterPlants}
                className="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Load Sample Houseplants</span>
              </button>
            )}
          </div>
        </div>
      ) : filteredStatuses.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="font-serif font-bold text-stone-900 dark:text-white text-base">
            All Caught Up!
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            No plants matched the current filter ({filter}). All hydration requirements are in good standing.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredStatuses.map((item) => {
            const plant = item.plant;
            const isJustWatered = wateredFeedbackId === plant.id;

            return (
              <motion.div
                key={plant.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-white dark:bg-stone-900 rounded-2xl border p-4 sm:p-5 shadow-xs transition-all relative overflow-hidden flex flex-col justify-between gap-4 ${
                  item.isOverdue
                    ? "border-rose-300/80 dark:border-rose-900/60 bg-rose-50/20 dark:bg-rose-950/10"
                    : item.daysRemaining === 0
                    ? "border-amber-300/80 dark:border-amber-900/60 bg-amber-50/20 dark:bg-amber-950/10"
                    : "border-stone-200/90 dark:border-stone-800"
                }`}
              >
                {/* Status indicator bar on left border */}
                <div
                  className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                    item.isOverdue
                      ? "bg-rose-500"
                      : item.daysRemaining === 0
                      ? "bg-amber-500"
                      : "bg-teal-500"
                  }`}
                />

                <div className="flex items-start gap-3.5 pl-1.5">
                  {/* Plant Photo */}
                  <div
                    onClick={() => onSelectPlant && onSelectPlant(plant)}
                    className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0 border border-stone-200 dark:border-stone-700 cursor-pointer group"
                    title="View Plant Profile"
                  >
                    <img
                      src={plant.imageUrl}
                      alt={plant.nickname}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>

                  {/* Plant Information */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4
                          onClick={() => onSelectPlant && onSelectPlant(plant)}
                          className="font-serif font-bold text-stone-900 dark:text-white text-base truncate hover:text-teal-700 cursor-pointer"
                        >
                          {plant.nickname}
                        </h4>
                        <p className="text-2xs text-stone-500 italic truncate">
                          {plant.plantData?.scientificName || plant.plantData?.commonName}
                        </p>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`text-3xs font-extrabold uppercase px-2.5 py-1 rounded-full shrink-0 flex items-center gap-1 ${
                          item.isOverdue
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200"
                            : item.daysRemaining === 0
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                            : "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200"
                        }`}
                      >
                        <Droplets className="w-3 h-3" />
                        <span>{item.statusLabel}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-3xs text-stone-500 dark:text-stone-400 pt-0.5">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>Every {plant.wateringIntervalDays || 7} days</span>
                      </span>
                      {plant.location && <span>• {plant.location}</span>}
                    </div>
                  </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2 pl-1.5">
                  <div className="text-3xs text-stone-400">
                    Last watered:{" "}
                    <strong className="text-stone-600 dark:text-stone-300">
                      {plant.lastWateredDate
                        ? new Date(plant.lastWateredDate).toLocaleDateString([], {
                            month: "short",
                            day: "numeric",
                          })
                        : "Never"}
                    </strong>
                  </div>

                  <button
                    onClick={() => handleWaterClick(plant.id)}
                    disabled={isJustWatered}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs ${
                      isJustWatered
                        ? "bg-emerald-600 text-white"
                        : "bg-teal-800 hover:bg-teal-700 text-white active:scale-95"
                    }`}
                  >
                    {isJustWatered ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 animate-bounce" />
                        <span>Watered Today!</span>
                      </>
                    ) : (
                      <>
                        <Droplets className="w-3.5 h-3.5 text-teal-200" />
                        <span>Water Now</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
