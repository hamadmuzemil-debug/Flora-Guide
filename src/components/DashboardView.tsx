import React from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Bell,
  ChevronRight,
  Plus,
  Sprout,
  Zap,
  TrendingDown,
  Camera,
  TrendingUp,
  CheckCircle2,
  Flame,
  ShieldCheck,
} from "lucide-react";
import { SavedPlant } from "../types";
import { useLanguage } from "../context/LanguageContext";
import { PlantHealthBar } from "./PlantHealthBar";
import { DashboardWeatherWidget } from "./DashboardWeatherWidget";
import { STARTER_SAVED_PLANTS } from "../data/starterPlants";
import { getWateringStatus, getFertilizingStatus } from "../utils/imageHelper";
import { getGardenStreakSummary, getPetSafetyInfo, resolvePlantRoom } from "../utils/plantFun";
import botanicalLogoImg from "../assets/images/botanical_logo_1787673159081.jpg";

interface DashboardViewProps {
  savedPlants: SavedPlant[];
  onStartDiagnosis: () => void;
  onOpenDoctor: () => void;
  onSelectPlant: (plant: SavedPlant) => void;
  onAddPlant: () => void;
  onOpenReminders?: () => void;
  onNavigateToGarden?: () => void;
  onOpenGrowthTracker?: (plant: SavedPlant) => void;
  onLoadStarterPlants?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  savedPlants,
  onStartDiagnosis,
  onOpenDoctor,
  onSelectPlant,
  onAddPlant,
  onOpenReminders,
  onNavigateToGarden,
  onOpenGrowthTracker,
  onLoadStarterPlants,
}) => {
  const { t } = useLanguage();

  // Dynamic Greeting based on current time of day
  const hour = new Date().getHours();
  const greeting =
    hour >= 5 && hour < 12
      ? t("dash.greetingMorning", "Good morning! ☀️")
      : hour >= 12 && hour < 17
      ? t("dash.greetingAfternoon", "Good afternoon! 🌿")
      : hour >= 17 && hour < 22
      ? t("dash.greetingEvening", "Good evening! 🌙")
      : t("dash.greetingNight", "Good late evening! ✨");

  const activePlantsList = savedPlants || [];

  // Calculate health score helper
  const getPlantHealth = (p: SavedPlant) => {
    if (typeof p.healthScore === "number") return p.healthScore;
    const lastWatered = new Date(p.lastWateredDate).getTime();
    const daysAgo = Math.floor((Date.now() - lastWatered) / (1000 * 60 * 60 * 24));
    const interval = p.wateringIntervalDays || 7;
    let score = 100 - Math.min(80, Math.max(0, (daysAgo - interval) * 15));
    if (daysAgo > interval + 3) score = 25;
    return score;
  };

  // Compute dynamic overdue tasks across all active plants
  const overdueTasks: { plantNickname: string; task: string; type: "water" | "fertilize" | "health" }[] = [];

  activePlantsList.forEach((plant) => {
    const wStatus = getWateringStatus(plant.lastWateredDate, plant.wateringIntervalDays);
    if (wStatus.daysLeft <= 0) {
      overdueTasks.push({
        plantNickname: plant.nickname,
        task: `${plant.nickname}: ${t("dash.needsWater", "Needs water")}`,
        type: "water",
      });
    }

    const fStatus = getFertilizingStatus(
      plant.lastFertilizedDate,
      plant.fertilizingIntervalDays || 30,
      plant.plantData?.careInstructions?.fertilizing?.type
    );
    if (fStatus.isDue) {
      overdueTasks.push({
        plantNickname: plant.nickname,
        task: `${plant.nickname}: Plant food due (${fStatus.statusText})`,
        type: "fertilize",
      });
    }

    const health = getPlantHealth(plant);
    if (health < 50) {
      overdueTasks.push({
        plantNickname: plant.nickname,
        task: `${plant.nickname}: Needs health check (${health}%)`,
        type: "health",
      });
    }
  });

  const totalOverdueCount = overdueTasks.length;
  const streakSummary = getGardenStreakSummary(activePlantsList);
  const petSafeCount = activePlantsList.filter(
    (p) => getPetSafetyInfo(p.plantData?.toxicity).isPetSafe
  ).length;

  return (
    <div className="space-y-6 pb-28 sm:pb-12 max-w-xl md:max-w-4xl lg:max-w-6xl mx-auto px-3.5 sm:px-6">
      {/* TOP SECTION GRID FOR TABLET/DESKTOP */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
        {/* 1. TOP GREETING HEADER CARD */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="bg-gradient-to-r from-[#fae8d8]/90 via-[#f8eedb]/80 to-[#e8f5e9]/90 dark:from-stone-900 dark:via-stone-900 dark:to-stone-950 backdrop-blur-md rounded-3xl p-5 sm:p-6 border border-amber-200/50 dark:border-stone-800 shadow-sm flex items-center justify-between relative overflow-hidden"
        >
          <div className="space-y-2 z-10">
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-stone-900 dark:text-white tracking-tight">
              {greeting}
            </h1>

            {/* Dynamic Warning / Status Pill */}
            {activePlantsList.length === 0 ? (
              <div
                onClick={onAddPlant}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-stone-200/60 dark:bg-stone-800/80 border-l-4 border-emerald-500 text-stone-700 dark:text-stone-300 text-xs font-medium cursor-pointer hover:bg-stone-300/60 dark:hover:bg-stone-700/80 transition-colors"
                title="Add your first plant to your Green Journal"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-300 font-bold text-3xs flex items-center justify-center shrink-0">
                  +
                </span>
                <span>{t("dash.noPlantsPill", "No plants in your journal yet — Tap to add one")}</span>
              </div>
            ) : totalOverdueCount > 0 ? (
              <div
                onClick={onOpenReminders || onNavigateToGarden}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 dark:bg-amber-950/40 border-l-4 border-amber-500 text-stone-800 dark:text-stone-200 text-xs font-medium cursor-pointer hover:bg-amber-500/20 transition-colors"
                title="View watering & care reminders"
              >
                <span className="w-5 h-5 rounded-full bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100 font-bold text-3xs flex items-center justify-center shrink-0">
                  {totalOverdueCount}
                </span>
                <span>
                  {totalOverdueCount === 1
                    ? t("dash.taskNeedsAttention", "1 care task needs attention")
                    : t("dash.tasksNeedAttention", `${totalOverdueCount} care tasks need attention`).replace("{count}", String(totalOverdueCount))}
                </span>
              </div>
            ) : (
              <div
                onClick={onOpenReminders || onNavigateToGarden}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 dark:bg-emerald-950/40 border-l-4 border-emerald-500 text-stone-800 dark:text-stone-200 text-xs font-medium cursor-pointer hover:bg-emerald-50/20 transition-colors"
                title="View watering schedule & reminders"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 font-bold text-3xs flex items-center justify-center shrink-0">
                  ✓
                </span>
                <span>{t("dash.allPlantsHealthy", `All ${activePlantsList.length} plants healthy and up-to-date`).replace("{count}", String(activePlantsList.length))}</span>
              </div>
            )}
          </div>

          {/* Mascot / Plant Avatar Icon on Right */}
          <div
            onClick={onNavigateToGarden}
            className="relative shrink-0 cursor-pointer hover:scale-105 transition-transform"
            title="Open My Garden"
          >
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-tr from-emerald-100 to-amber-100 dark:from-emerald-950 dark:to-stone-800 p-1 shadow-xs border border-emerald-300/40 dark:border-emerald-700/40 flex items-center justify-center overflow-hidden bg-[#f4f3ed] dark:bg-stone-800">
              <img
                src={botanicalLogoImg}
                alt="FloraGuide Botanical Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
          </div>
        </motion.div>

        {/* 2. DYNAMIC OVERDUE REMINDERS CARD */}
        {activePlantsList.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            onClick={onAddPlant}
            className="bg-[#fbf9f5] dark:bg-stone-900 rounded-3xl p-5 border border-stone-200/80 dark:border-stone-800 shadow-xs flex items-center justify-between gap-3 cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-600 transition-all active:scale-[0.99] relative overflow-hidden h-full"
          >
            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-emerald-500 rounded-l-3xl" />

            <div className="flex items-center gap-3 pl-2 min-w-0">
              <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Sprout className="w-5 h-5" />
              </div>

              <div className="min-w-0">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">{t("dash.gardenEmptyTitle", "Your Garden is Empty")}</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 font-medium truncate">
                  {t("dash.gardenEmptyDesc", "No plants added yet. Snap a photo to identify or add one!")}
                </p>
              </div>
            </div>

            <div className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4 stroke-[3]" />
            </div>
          </motion.div>
        ) : totalOverdueCount > 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            onClick={onOpenReminders || onNavigateToGarden}
            className="bg-[#fef6ee] dark:bg-stone-900 rounded-3xl p-5 border border-amber-200/80 dark:border-stone-800 shadow-xs flex items-center justify-between gap-3 cursor-pointer hover:border-amber-400 dark:hover:border-amber-500 transition-all active:scale-[0.99] relative overflow-hidden h-full"
            title="Open Watering & Care Reminders"
          >
            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-amber-500 rounded-l-3xl" />

            <div className="flex items-center gap-3 pl-2 min-w-0">
              <div className="relative shrink-0">
                <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Bell className="w-5 h-5" />
                </div>
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center border border-white">
                  {totalOverdueCount}
                </span>
              </div>

              <div className="min-w-0">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">{t("dash.overdueReminders", "Overdue Reminders")}</h3>
                <p className="text-xs text-stone-600 dark:text-stone-300 font-medium truncate">
                  {overdueTasks[0].task}
                  {totalOverdueCount > 1 ? ` (+${totalOverdueCount - 1} more)` : ""}
                </p>
              </div>
            </div>

            <div className="w-7 h-7 rounded-full bg-amber-100 dark:bg-stone-800 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
              <ChevronRight className="w-4 h-4" />
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            onClick={onOpenReminders || onNavigateToGarden}
            className="bg-emerald-50/80 dark:bg-stone-900 rounded-3xl p-5 border border-emerald-200/80 dark:border-stone-800 shadow-xs flex items-center justify-between gap-3 cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-600 transition-all active:scale-[0.99] relative overflow-hidden h-full"
            title="Open Watering & Care Reminders"
          >
            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-emerald-500 rounded-l-3xl" />

            <div className="flex items-center gap-3 pl-2 min-w-0">
              <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>

              <div className="min-w-0">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">{t("dash.noOverdueReminders", "No Overdue Reminders")}</h3>
                <p className="text-xs text-stone-600 dark:text-stone-300 font-medium truncate">
                  {t("dash.noOverdueDesc", `All care tasks are caught up! Your ${activePlantsList.length} plants are thriving.`).replace("{count}", String(activePlantsList.length))}
                </p>
              </div>
            </div>

            <div className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-stone-800 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ChevronRight className="w-4 h-4" />
            </div>
          </motion.div>
        )}
      </div>

      {/* 2.5 LOCAL WEATHER & EXTREME CLIMATE WARNING WIDGET */}
      <DashboardWeatherWidget onSelectPlant={onSelectPlant} savedPlants={savedPlants} />

      {/* 3. HERO "QUICK PLANT DIAGNOSIS" CARD */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="bg-gradient-to-br from-[#e8f5e9]/90 via-[#e0f2f1]/80 to-[#f1f8e9]/90 dark:from-emerald-950/80 dark:via-stone-900 dark:to-teal-950/80 rounded-3xl p-6 border border-emerald-200/60 dark:border-emerald-800/40 shadow-md relative overflow-hidden space-y-4 group"
      >
        {/* Soft Background Leaf Watermark */}
        <div className="absolute -right-6 -bottom-6 w-40 h-40 bg-emerald-600/5 rounded-full blur-xl pointer-events-none" />

        <div className="space-y-2 relative z-10">
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-emerald-950 dark:text-emerald-200 tracking-tight">
            {t("dash.quickDiagTitle", "Quick Plant Diagnosis")}
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed font-medium">
            {t("dash.quickDiagSub", "Snap photos and get AI-powered insights in seconds")}
          </p>
        </div>

        {/* Unboxed Metadata Strip */}
        <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-medium relative z-10">
          <span>{t("dash.instantResults", "Instant Camera Diagnosis")}</span>
          <span aria-hidden="true">·</span>
          <span>{t("dash.aiPowered", "Botanical Herbarium Data")}</span>
        </div>

        {/* Start Diagnosis Button */}
        <button
          onClick={onStartDiagnosis}
          className="w-full py-3.5 px-5 rounded-2xl bg-[#388e3c] hover:bg-[#2e7d32] text-white text-sm font-bold shadow-md shadow-emerald-800/20 flex items-center justify-between group/btn transition-all active:scale-[0.98] cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-white" />
            </div>
            <span>{t("dash.startDiagnosis", "Start Diagnosis")}</span>
          </div>
          <ArrowRight className="w-5 h-5 group-hover/btn:translate-x-1 transition-transform" />
        </button>
      </motion.div>

      {/* 4. MY GARDEN SECTION - FULLY CLICKABLE WITH HEALTH BARS */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
        className="bg-white/90 dark:bg-stone-900 backdrop-blur-md rounded-3xl p-5 border border-stone-200/80 dark:border-stone-800 shadow-sm space-y-4"
      >
        {/* Header Row (Clickable) */}
        <div className="flex items-center justify-between">
          <div
            onClick={onNavigateToGarden}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-full border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform">
              <Sprout className="w-4.5 h-4.5" />
            </div>
            <h3 className="text-lg font-serif font-bold text-stone-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-400 transition-colors">
              {t("dash.myGarden", "My Garden")}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onAddPlant}
              className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/60 hover:bg-emerald-200 dark:hover:bg-emerald-800 text-emerald-700 dark:text-emerald-200 flex items-center justify-center transition-colors cursor-pointer"
              title="Add New Plant"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
            </button>
            <button
              onClick={onNavigateToGarden}
              className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors cursor-pointer"
              title="View All in My Garden"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Subtle Streak & Pet-Safety Summary */}
        {activePlantsList.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400 tabular-nums border-t border-stone-100 dark:border-stone-800 pt-3">
            <span className="inline-flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                <strong className="text-stone-900 dark:text-white">{streakSummary.bestStreak}</strong>{" "}
                best watering streak
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong className="text-stone-900 dark:text-white">{petSafeCount}</strong>/
                {activePlantsList.length} pet-safe
              </span>
            </span>
          </div>
        )}

        {/* Clickable Plants List or Empty State */}
        {activePlantsList.length === 0 ? (
          <div className="p-6 sm:p-8 text-center bg-[#fbf9f5] dark:bg-stone-900/60 rounded-3xl border border-stone-200/80 dark:border-stone-800 space-y-4 shadow-2xs">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center mx-auto border border-emerald-200 dark:border-emerald-800 shadow-2xs">
              <Sprout className="w-7 h-7 text-emerald-700 dark:text-emerald-400" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h4 className="font-serif font-bold text-stone-900 dark:text-white text-base">{t("dash.gardenEmptyTitle", "Your Garden is Empty")}</h4>
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                {t("dash.emptyGardenFullDesc", "You haven't added any plants yet! Identify your first plant by snapping a photo, or load sample plants to test the app.")}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                onClick={onAddPlant}
                className="px-4 py-2.5 rounded-xl bg-emerald-900 dark:bg-emerald-700 hover:bg-emerald-950 dark:hover:bg-emerald-600 text-white text-xs font-bold shadow-xs inline-flex items-center gap-2 cursor-pointer transition-all"
              >
                <Plus className="w-4 h-4 text-emerald-300" />
                <span>{t("dash.identifyFirstPlant", "Identify First Plant")}</span>
              </button>
              {onLoadStarterPlants && (
                <button
                  onClick={onLoadStarterPlants}
                  className="px-4 py-2.5 rounded-xl bg-stone-200/80 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  {t("dash.loadStarterPlants", "Load Starter Plants")}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activePlantsList.map((plant) => {
              const healthScore = getPlantHealth(plant);

              return (
                <div
                  key={plant.id}
                  onClick={() => onSelectPlant(plant)}
                  className="p-3.5 rounded-2xl bg-stone-50/90 dark:bg-stone-800/80 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 border border-stone-200/70 dark:border-stone-700 hover:border-emerald-400 transition-all space-y-2.5 cursor-pointer group active:scale-[0.99] shadow-2xs"
                >
                  {/* Top Row: Avatar & Info */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-full p-0.5 border-2 ${
                          healthScore < 50 ? "border-rose-500" : "border-emerald-500"
                        } shrink-0 overflow-hidden shadow-2xs`}
                      >
                        <img
                          src={plant.imageUrl}
                          alt={plant.nickname}
                          className="w-full h-full object-cover rounded-full group-hover:scale-110 transition-transform"
                        />
                      </div>

                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-stone-900 dark:text-white truncate group-hover:text-emerald-900 dark:group-hover:text-emerald-400">
                          {plant.nickname}
                        </h4>
                        <p className="text-xs text-stone-500 dark:text-stone-400 italic truncate">
                          {plant.plantData.commonName} · {resolvePlantRoom(plant)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onOpenGrowthTracker && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenGrowthTracker(plant);
                          }}
                          className="p-1.5 rounded-xl bg-emerald-100/80 dark:bg-emerald-950 hover:bg-emerald-200 text-emerald-800 dark:text-emerald-300 transition-colors"
                          title="Growth Tracker Graph"
                        >
                          <TrendingUp className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors" />
                    </div>
                  </div>

                  {/* VISUAL HEALTH BAR */}
                  <div className="pt-1 border-t border-stone-200/50 dark:border-stone-700">
                    <PlantHealthBar healthScore={healthScore} size="sm" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
};
