import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Droplets,
  BookOpen,
  Trash2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  PlusCircle,
  Sprout,
  Heart,
  Clock,
  Camera,
  TrendingUp,
  Ruler,
  Zap,
  FlaskConical,
  Bell,
  Share2,
  Database,
  Search,
  X,
} from "lucide-react";
import { SavedPlant } from "../types";
import {
  getWateringStatus,
  getFertilizingStatus,
  formatDate,
} from "../utils/imageHelper";
import { useLanguage } from "../context/LanguageContext";
import { PlantHealthBar } from "./PlantHealthBar";
import { sharePlantCareCard } from "../utils/gardenExport";

interface MyGardenProps {
  savedPlants: SavedPlant[];
  onSelectPlant: (plant: SavedPlant) => void;
  onWaterPlant: (plantId: string) => void;
  onFertilizePlant?: (plantId: string) => void;
  onDeletePlant: (plantId: string) => void;
  onAddNewPlantClick: () => void;
  onOpenGrowthTracker?: (plant: SavedPlant) => void;
  onLoadStarterPlants?: () => void;
  onOpenReminders?: () => void;
  onOpenExport?: () => void;
}

export const MyGarden: React.FC<MyGardenProps> = ({
  savedPlants,
  onSelectPlant,
  onWaterPlant,
  onFertilizePlant,
  onDeletePlant,
  onAddNewPlantClick,
  onOpenGrowthTracker,
  onLoadStarterPlants,
  onOpenReminders,
  onOpenExport,
}) => {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<"all" | "needs-water" | "fertilizing">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sharedToast, setSharedToast] = useState<string | null>(null);

  const handleShareCard = async (e: React.MouseEvent, plant: SavedPlant) => {
    e.stopPropagation();
    const result = await sharePlantCareCard(plant);
    if (result.success) {
      setSharedToast(
        result.method === "share"
          ? `Shared care guide for ${plant.nickname}!`
          : `📋 Care guide for "${plant.nickname}" copied to clipboard!`
      );
      setTimeout(() => setSharedToast(null), 3000);
    }
  };

  const getPlantHealth = (p: SavedPlant) => {
    if (typeof p.healthScore === "number") return p.healthScore;
    const lastWatered = new Date(p.lastWateredDate).getTime();
    const daysAgo = Math.floor((Date.now() - lastWatered) / (1000 * 60 * 60 * 24));
    const interval = p.wateringIntervalDays || 7;
    let score = 100 - Math.min(80, Math.max(0, (daysAgo - interval) * 15));
    if (daysAgo > interval + 3) score = 25;
    return score;
  };

  const filteredPlants = savedPlants.filter((plant) => {
    // 1. Search Query Filter (Nickname, Species Name / Scientific Name, Common Name)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchNickname = plant.nickname?.toLowerCase().includes(q);
      const matchCommon = plant.plantData?.commonName?.toLowerCase().includes(q);
      const matchScientific = plant.plantData?.scientificName?.toLowerCase().includes(q);
      const matchSpecies = plant.plantData?.family?.toLowerCase().includes(q);
      if (!matchNickname && !matchCommon && !matchScientific && !matchSpecies) {
        return false;
      }
    }

    // 2. Tab Filter
    const wStatus = getWateringStatus(plant.lastWateredDate, plant.wateringIntervalDays);
    const fStatus = getFertilizingStatus(
      plant.lastFertilizedDate,
      plant.fertilizingIntervalDays || 30,
      plant.plantData?.careInstructions?.fertilizing?.type
    );

    if (filter === "needs-water") {
      return wStatus.daysLeft <= 0;
    }
    if (filter === "fertilizing") {
      return fStatus.isDue;
    }
    return true;
  });

  const needsWaterCount = savedPlants.filter(
    (p) => getWateringStatus(p.lastWateredDate, p.wateringIntervalDays).daysLeft <= 0
  ).length;

  const needsFertilizingPlants = savedPlants.filter(
    (p) =>
      getFertilizingStatus(
        p.lastFertilizedDate,
        p.fertilizingIntervalDays || 30,
        p.plantData?.careInstructions?.fertilizing?.type
      ).isDue
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-6xl mx-auto space-y-6 sm:space-y-8 py-4 sm:py-6 px-3.5 sm:px-6 pb-28 sm:pb-12"
    >
      {/* Top Header & Stats Summary */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <h1 className="font-serif font-bold text-stone-900 text-2xl sm:text-3xl tracking-tight">
              {t("garden.title", "My Green Journal")}
            </h1>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
              {savedPlants.length} {t("garden.plantsCount", "Plants")}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-stone-600 font-sans leading-relaxed max-w-xl">
            Track hydration, plant species fertilization schedules, health scores, and visual growth progression graphs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {onOpenReminders && (
            <button
              type="button"
              onClick={onOpenReminders}
              className="px-3.5 py-2.5 rounded-2xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              title="Browser Watering Reminders"
            >
              <Bell className="w-3.5 h-3.5 text-teal-700" />
              <span>Reminders</span>
            </button>
          )}

          {onOpenExport && (
            <button
              type="button"
              onClick={onOpenExport}
              className="px-3.5 py-2.5 rounded-2xl bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              title="Export, Backup & Share Collection"
            >
              <Database className="w-3.5 h-3.5 text-stone-600" />
              <span>Export & Backup</span>
            </button>
          )}

          {needsWaterCount > 0 && (
            <div className="px-3.5 py-2 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold flex items-center gap-2 shadow-xs">
              <Droplets className="w-4 h-4 text-amber-700 animate-pulse" />
              <span>
                {needsWaterCount} {t("garden.needsWater", "plants need water")}
              </span>
            </div>
          )}

          {needsFertilizingPlants.length > 0 && (
            <div className="px-3.5 py-2 rounded-2xl bg-purple-50 border border-purple-300 text-purple-950 text-xs font-semibold flex items-center gap-2 shadow-xs">
              <FlaskConical className="w-4 h-4 text-purple-700 animate-pulse" />
              <span>
                {needsFertilizingPlants.length} need plant food
              </span>
            </div>
          )}

          <button
            id="add-plant-to-garden-btn"
            onClick={onAddNewPlantClick}
            className="px-5 py-2.5 sm:py-3 rounded-2xl bg-emerald-900 hover:bg-emerald-950 text-white text-xs sm:text-sm font-semibold shadow-md flex items-center gap-2 transition-all active:scale-98 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-emerald-300" />
            <span>{t("garden.addPlant", "Identify & Add New")}</span>
          </button>
        </div>
      </div>

      {/* Shared Feedback Toast */}
      {sharedToast && (
        <div className="p-3 rounded-2xl bg-teal-800 text-white text-xs font-semibold text-center shadow-lg animate-in fade-in">
          {sharedToast}
        </div>
      )}

      {/* FERTILIZATION CARE PROFILE ALERT SYSTEM BANNER */}
      {needsFertilizingPlants.length > 0 && (
        <div className="bg-gradient-to-r from-purple-950 via-slate-900 to-stone-900 text-white rounded-3xl p-5 shadow-lg border border-purple-800/40 space-y-3 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-400/40 text-purple-200 flex items-center justify-center shrink-0">
                <FlaskConical className="w-5 h-5 text-purple-300" />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-white flex items-center gap-2">
                  <span>Species Feeding Alerts</span>
                  <span className="text-3xs text-purple-300 font-medium">
                    · {needsFertilizingPlants.length} Due
                  </span>
                </h2>
                <p className="text-xs text-purple-200/90 font-sans">
                  Species care profiles recommend feeding during active growing seasons.
                </p>
              </div>
            </div>

            <button
              onClick={() => setFilter("fertilizing")}
              className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs shadow-sm transition-colors shrink-0 cursor-pointer"
            >
              View Feeding Tab
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {needsFertilizingPlants.map((plant) => {
              const fert = plant.plantData?.careInstructions?.fertilizing;
              return (
                <div
                  key={plant.id}
                  className="p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 text-xs space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-100 truncate">
                        {plant.nickname}
                      </span>
                      <span className="text-3xs text-purple-200 font-medium">
                        {fert?.frequency || "Monthly"}
                      </span>
                    </div>
                    <p className="text-3xs text-purple-200/80 italic line-clamp-1">
                      {fert?.type || "Balanced plant liquid food"}
                    </p>
                  </div>

                  {onFertilizePlant && (
                    <button
                      onClick={() => onFertilizePlant(plant.id)}
                      className="w-full py-1.5 px-3 bg-purple-500/30 hover:bg-purple-500 text-white font-semibold text-3xs rounded-xl transition-all flex items-center justify-center gap-1.5 border border-purple-300/30 cursor-pointer"
                    >
                      <Sprout className="w-3 h-3 text-purple-200" />
                      <span>Fertilize {plant.nickname} Now</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search Bar & Filter Tabs */}
      {savedPlants.length > 0 && (
        <div className="space-y-3 border-b border-stone-200 pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Bar */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search collection by nickname or species..."
                className="w-full text-xs sm:text-sm pl-10 pr-9 py-2.5 rounded-2xl bg-white border border-stone-200/90 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 text-stone-800 placeholder:text-stone-400 shadow-2xs transition-all"
                aria-label="Search plants by nickname or species"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-0.5 rounded-full transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <button
                onClick={() => setFilter("all")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  filter === "all"
                    ? "bg-stone-900 text-white shadow-xs"
                    : "text-stone-600 hover:bg-stone-100 bg-stone-50"
                }`}
              >
                {t("garden.filterAll", "All Plants")} ({savedPlants.length})
              </button>
              <button
                onClick={() => setFilter("needs-water")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  filter === "needs-water"
                    ? "bg-amber-700 text-white shadow-xs"
                    : "text-stone-600 hover:bg-stone-100 bg-stone-50"
                }`}
              >
                <Droplets className="w-3.5 h-3.5" />
                <span>
                  {t("garden.filterNeedsWater", "Needs Water")} ({needsWaterCount})
                </span>
              </button>
              <button
                onClick={() => setFilter("fertilizing")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  filter === "fertilizing"
                    ? "bg-purple-800 text-white shadow-xs"
                    : "text-purple-800 hover:bg-purple-50 bg-purple-50/60"
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5 text-purple-600" />
                <span>
                  Feeding Due ({needsFertilizingPlants.length})
                </span>
              </button>
            </div>
          </div>

          {/* Active Search Result Pill Indicator */}
          {searchQuery && (
            <div className="flex items-center justify-between text-xs text-stone-500 pt-1">
              <span>
                Found <strong className="text-stone-800">{filteredPlants.length}</strong> matching plants for <span className="font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">"{searchQuery}"</span>
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-3xs text-emerald-700 hover:underline font-semibold cursor-pointer"
              >
                Reset Search
              </button>
            </div>
          )}
        </div>
      )}

      {/* Plant Grid or Empty State */}
      {savedPlants.length === 0 ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-8 sm:p-12 text-center space-y-5 shadow-sm">
          <div className="w-20 h-20 rounded-3xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto shadow-inner border border-emerald-200">
            <Sprout className="w-10 h-10" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="font-serif font-bold text-stone-900 text-xl">
              {t("garden.emptyTitle", "Your garden journal is empty")}
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 font-sans leading-relaxed">
              Upload or snap a photo of any plant to identify it, get full care guidelines, and save it here. Or load sample plants to explore!
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onAddNewPlantClick}
              className="px-6 py-3 rounded-2xl bg-emerald-900 hover:bg-emerald-950 text-white text-xs sm:text-sm font-semibold shadow-md inline-flex items-center gap-2 transition-all cursor-pointer"
            >
              <Camera className="w-4 h-4 text-emerald-300" />
              <span>{t("identify.submit", "Identify First Plant")}</span>
            </button>
            {onLoadStarterPlants && (
              <button
                onClick={onLoadStarterPlants}
                className="px-5 py-3 rounded-2xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs sm:text-sm font-semibold transition-all cursor-pointer"
              >
                Load Sample Plants
              </button>
            )}
          </div>
        </div>
      ) : filteredPlants.length === 0 ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-12 text-center space-y-3 shadow-sm">
          {searchQuery ? (
            <>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
                <Search className="w-6 h-6" />
              </div>
              <h4 className="font-serif font-bold text-stone-900 text-base">
                No plants found for "{searchQuery}"
              </h4>
              <p className="text-xs text-stone-500 font-sans max-w-sm mx-auto">
                No matching plant nicknames, common names, or species found in your collection. Try a different search term.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold cursor-pointer transition-colors"
              >
                Clear Search
              </button>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
              <h4 className="font-serif font-bold text-stone-900 text-base">
                All plants are nourished!
              </h4>
              <p className="text-xs text-stone-500 font-sans">
                None of your plants currently require care under this tab.
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlants.map((plant) => {
            const waterStatus = getWateringStatus(
              plant.lastWateredDate,
              plant.wateringIntervalDays
            );
            const fertStatus = getFertilizingStatus(
              plant.lastFertilizedDate,
              plant.fertilizingIntervalDays || 30,
              plant.plantData?.careInstructions?.fertilizing?.type
            );
            const healthScore = getPlantHealth(plant);
            const latestLog =
              plant.growthLogs && plant.growthLogs.length > 0
                ? plant.growthLogs[plant.growthLogs.length - 1]
                : null;
            const fertProfile = plant.plantData?.careInstructions?.fertilizing;

            return (
              <div
                key={plant.id}
                onClick={() => onSelectPlant(plant)}
                className="bg-white rounded-3xl border border-stone-200/90 hover:border-emerald-600 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col group cursor-pointer"
              >
                {/* Plant Image Header */}
                <div className="relative h-48 w-full bg-stone-100 overflow-hidden">
                  <img
                    src={plant.imageUrl}
                    alt={plant.nickname}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent opacity-80" />

                  {/* Watering & Feeding Status Overlay Badges */}
                  <div className="absolute top-3 left-3 space-y-1.5">
                    <span
                      className={`px-3 py-1 rounded-full text-3xs font-semibold backdrop-blur-md border flex items-center gap-1.5 shadow-md ${
                        waterStatus.daysLeft <= 0
                          ? "bg-amber-900/90 text-amber-100 border-amber-700"
                          : "bg-emerald-950/80 text-emerald-100 border-emerald-700"
                      }`}
                    >
                      <Droplets className="w-3 h-3" />
                      {waterStatus.daysLeft <= 0
                        ? `Watering Due`
                        : `${waterStatus.daysLeft}d until water`}
                    </span>

                    <span
                      className={`px-3 py-1 rounded-full text-3xs font-semibold backdrop-blur-md border flex items-center gap-1.5 shadow-md ${
                        fertStatus.isDue
                          ? "bg-purple-900/90 text-purple-100 border-purple-600"
                          : "bg-stone-900/80 text-stone-200 border-stone-700"
                      }`}
                    >
                      <FlaskConical className="w-3 h-3 text-purple-300" />
                      {fertStatus.statusText}
                    </span>
                  </div>

                  {/* Share & Delete Buttons */}
                  <button
                    type="button"
                    onClick={(e) => handleShareCard(e, plant)}
                    className="absolute top-3 right-12 p-2 bg-stone-950/70 hover:bg-teal-900 text-white rounded-full transition-colors backdrop-blur-md shadow-md cursor-pointer"
                    title="Share care card or copy summary"
                    aria-label="Share plant care"
                  >
                    <Share2 className="w-3.5 h-3.5 text-teal-300" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (
                        confirm(`Remove "${plant.nickname}" from your garden journal?`)
                      ) {
                        onDeletePlant(plant.id);
                      }
                    }}
                    className="absolute top-3 right-3 p-2 bg-stone-950/70 hover:bg-rose-900 text-white rounded-full transition-colors backdrop-blur-md shadow-md cursor-pointer"
                    aria-label="Delete plant"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <h3 className="font-serif font-bold text-base truncate drop-shadow-sm">
                      {plant.nickname}
                    </h3>
                    <p className="text-xs text-stone-300 italic font-sans truncate drop-shadow-sm">
                      {plant.plantData.commonName}
                    </p>
                  </div>
                </div>

                {/* Card Body & Actions */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  {/* HEALTH BAR DISPLAY */}
                  <PlantHealthBar healthScore={healthScore} size="md" />

                  {/* SPECIES CARE PROFILE FERTILIZING BOX */}
                  <div className="p-3 rounded-2xl bg-purple-50/70 border border-purple-200/80 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-purple-950 font-bold">
                      <span className="flex items-center gap-1">
                        <FlaskConical className="w-3.5 h-3.5 text-purple-700" />
                        Species Feeding Profile
                      </span>
                      <span className="text-3xs font-semibold text-purple-700">
                        {fertProfile?.frequency || "Monthly"}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-700 font-medium">
                      <strong className="text-stone-900">Type:</strong>{" "}
                      {fertProfile?.type || "Diluted liquid plant fertilizer"}
                    </p>
                    {fertProfile?.winterRule && (
                      <p className="text-3xs text-purple-800 italic">
                        ❄️ Winter Care: {fertProfile.winterRule}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs text-stone-600 font-sans">
                    <div className="flex items-center justify-between">
                      <span className="text-stone-500">Last Watered:</span>
                      <span className="font-medium text-stone-800">
                        {formatDate(plant.lastWateredDate)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-stone-500">Last Fertilized:</span>
                      <span className="font-medium text-purple-900 font-mono">
                        {plant.lastFertilizedDate
                          ? formatDate(plant.lastFertilizedDate)
                          : "Not yet fed"}
                      </span>
                    </div>

                    {/* Latest Growth Stats */}
                    {latestLog && (
                      <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-50/60 border border-emerald-200/50">
                        <span className="text-emerald-900 font-bold flex items-center gap-1">
                          <Ruler className="w-3.5 h-3.5 text-emerald-600" />
                          Growth Stats:
                        </span>
                        <span className="font-mono font-bold text-emerald-950">
                          {latestLog.heightCm} cm • {latestLog.leafCount} leaves
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions Row */}
                  <div className="pt-3 border-t border-stone-100 space-y-2">
                    {onOpenGrowthTracker && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenGrowthTracker(plant);
                        }}
                        className="w-full py-2 px-3 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 border border-teal-200 cursor-pointer"
                      >
                        <TrendingUp className="w-3.5 h-3.5 text-teal-700" />
                        <span>Growth Tracker Graph</span>
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onWaterPlant(plant.id);
                        }}
                        className="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 border border-emerald-200 cursor-pointer"
                      >
                        <Droplets className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Water</span>
                      </button>

                      {onFertilizePlant && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onFertilizePlant(plant.id);
                          }}
                          className="py-2.5 px-3 bg-purple-100 hover:bg-purple-200 text-purple-950 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 border border-purple-300 cursor-pointer shadow-xs"
                        >
                          <FlaskConical className="w-3.5 h-3.5 text-purple-700" />
                          <span>Fertilize</span>
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => onSelectPlant(plant)}
                      className="w-full py-2 px-3 bg-stone-900 hover:bg-stone-950 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-emerald-300" />
                      <span>{t("garden.viewManual", "Manual")}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
