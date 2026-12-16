import React from "react";
import {
  LayoutDashboard,
  Sprout,
  Camera,
  Stethoscope,
  MessageSquare,
  Settings,
  Bell,
} from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

export type NavTabType =
  | "home"
  | "dashboard"
  | "reminders"
  | "identify"
  | "care"
  | "garden"
  | "chat"
  | "doctor"
  | "settings";

interface MobileBottomNavProps {
  activeTab: NavTabType;
  setActiveTab: (tab: NavTabType) => void;
  onOpenQuickScan: () => void;
  onOpenSettings?: () => void;
  onOpenReminders?: () => void;
  dueCount?: number;
  savedCount: number;
  isLanding?: boolean;
  onHome?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenQuickScan,
  onOpenSettings,
  onOpenReminders,
  dueCount = 0,
  savedCount,
  isLanding = false,
  onHome,
}) => {
  const { t } = useLanguage();
  const isHome = isLanding || activeTab === "home";

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-2 sm:p-4 pointer-events-none sm:hidden">
      <div className="max-w-md mx-auto pointer-events-auto bg-white/95 dark:bg-[#171c19]/95 backdrop-blur-xl border border-stone-200/90 dark:border-stone-800 shadow-2xl rounded-full px-3 py-2 flex items-center justify-between relative transition-colors">
        {/* 1. Dashboard Tab */}
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-all cursor-pointer ${
            !isHome && activeTab === "dashboard"
              ? "text-emerald-700 dark:text-emerald-400 font-bold scale-105"
              : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 font-medium"
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px]">{t("bottomNav.dashboard", "Dashboard")}</span>
        </button>

        {/* 2. My Plants / Garden Tab */}
        <button
          onClick={() => setActiveTab("garden")}
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-all relative cursor-pointer ${
            !isHome && activeTab === "garden"
              ? "text-emerald-700 dark:text-emerald-400 font-bold scale-105"
              : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 font-medium"
          }`}
        >
          <Sprout className="w-5 h-5" />
          <span className="text-[10px]">{t("bottomNav.plants", "Plants")}</span>
          {savedCount > 0 && (
            <span className="absolute -top-1 right-2 w-3.5 h-3.5 rounded-full bg-amber-400 text-amber-950 text-[8px] font-black flex items-center justify-center">
              {savedCount}
            </span>
          )}
        </button>

        {/* 3. CENTER FLOATING ACTION BUTTON (FAB) - CAMERA DIAGNOSIS */}
        <div className="relative -top-5 shrink-0 px-1">
          <button
            onClick={onOpenQuickScan}
            className="w-14 h-14 rounded-full bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-400 text-white shadow-xl shadow-emerald-600/40 border-4 border-white dark:border-stone-900 flex items-center justify-center hover:scale-110 active:scale-95 transition-all cursor-pointer group"
            title={t("bottomNav.scanTitle", "Snap Photo & Identify")}
          >
            <Camera className="w-6 h-6 group-hover:rotate-12 transition-transform" />
          </button>
        </div>

        {/* 4. Watering & Care Reminders Tab */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("reminders");
            if (onOpenReminders) onOpenReminders();
          }}
          className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-all cursor-pointer active:scale-95 ${
            !isHome && activeTab === "reminders"
              ? "text-teal-700 dark:text-teal-400 font-bold scale-105"
              : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 font-medium"
          }`}
          title={t("bottomNav.reminders", "Watering & Care Reminders")}
          aria-label="Watering Reminders"
        >
          <div className="relative">
            <Bell className="w-5 h-5" />
            {dueCount > 0 && (
              <span className="absolute -top-1 -right-1.5 w-4 h-4 bg-teal-800 text-white rounded-full text-[9px] font-black flex items-center justify-center shadow-xs">
                {dueCount}
              </span>
            )}
          </div>
          <span className="text-[10px]">{t("bottomNav.reminders", "Reminders")}</span>
        </button>

        {/* 5. Chat / Settings Tab */}
        <button
          onClick={() => {
            if (onOpenSettings) onOpenSettings();
            else setActiveTab("chat");
          }}
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-all cursor-pointer ${
            !isHome && (activeTab === "chat" || activeTab === "settings")
              ? "text-amber-600 dark:text-amber-400 font-bold scale-105"
              : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 font-medium"
          }`}
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-[10px]">{t("bottomNav.chat", "Chat")}</span>
        </button>
      </div>
    </div>
  );
};
