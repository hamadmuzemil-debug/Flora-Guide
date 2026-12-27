import React, { useRef, useState, useEffect } from "react";
import {
  Sprout,
  BookOpen,
  HeartHandshake,
  MessageSquare,
  Stethoscope,
  Camera,
  Globe,
  LayoutDashboard,
  Home,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Bell,
  Database,
  Volume2,
  VolumeX,
  BarChart3,
} from "lucide-react";
import { useLanguage, LANGUAGE_NAMES, SupportedLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { useSubscription } from "../context/SubscriptionContext";
import { useAuth } from "../context/AuthContext";
import { OWNER_EMAIL } from "../utils/firestoreAdminMetrics";
import { UserAuthWidget } from "./UserAuthWidget";
import { isVoiceEnabled, setVoiceEnabled } from "../utils/speechVoice";
import botanicalLogoImg from "../assets/images/botanical_logo_1787673159081.jpg";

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

interface NavbarProps {
  activeTab: NavTabType;
  setActiveTab: (tab: NavTabType) => void;
  hasActivePlant: boolean;
  activePlantName?: string;
  savedCount: number;
  onHome?: () => void;
  isLanding?: boolean;
  onOpenReminders?: () => void;
  onOpenExport?: () => void;
  onOpenBetaStats?: () => void;
  dueWateringCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  hasActivePlant,
  activePlantName,
  savedCount,
  onHome,
  isLanding = false,
  onOpenReminders,
  onOpenExport,
  onOpenBetaStats,
  dueWateringCount = 0,
}) => {
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { isPremium, openUpgradeModal } = useSubscription();
  const { user } = useAuth();
  const isOwner = Boolean(
    user?.emailVerified && (user?.email || "").toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
  const navScrollRef = useRef<HTMLDivElement>(null);
  const [voiceOn, setVoiceOn] = useState<boolean>(() => isVoiceEnabled());

  useEffect(() => {
    const handleVoiceToggleEvent = (e: any) => {
      if (typeof e.detail?.enabled === "boolean") {
        setVoiceOn(e.detail.enabled);
      }
    };
    window.addEventListener("floraguide_voice_toggled", handleVoiceToggleEvent);
    return () => window.removeEventListener("floraguide_voice_toggled", handleVoiceToggleEvent);
  }, []);

  const handleToggleVoiceMaster = () => {
    const nextState = !voiceOn;
    setVoiceOn(nextState);
    setVoiceEnabled(nextState);
  };

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollButtons = () => {
    const el = navScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  };

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    checkScrollButtons();
    el.addEventListener("scroll", checkScrollButtons, { passive: true });
    window.addEventListener("resize", checkScrollButtons);
    return () => {
      el.removeEventListener("scroll", checkScrollButtons);
      window.removeEventListener("resize", checkScrollButtons);
    };
  }, [activeTab, hasActivePlant]);

  // Smoothly center the active tab in view whenever activeTab changes
  useEffect(() => {
    if (!navScrollRef.current) return;
    const activeEl = navScrollRef.current.querySelector<HTMLElement>(`#nav-tab-${activeTab}`);
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
    const timer = setTimeout(checkScrollButtons, 250);
    return () => clearTimeout(timer);
  }, [activeTab]);


  const scrollNav = (direction: "left" | "right") => {
    if (navScrollRef.current) {
      const scrollAmount = direction === "left" ? -180 : 180;
      navScrollRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  // Enable mouse-wheel / trackpad horizontal scrolling across tabs
  const handleNavWheel = (e: React.WheelEvent<HTMLElement>) => {
    if (navScrollRef.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      navScrollRef.current.scrollLeft += e.deltaY;
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-stone-200/80 dark:border-stone-800 shadow-xs transition-colors">
      <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-16 gap-1.5 sm:gap-3">
          {/* Brand Logo & Name */}
          <div
            id="brand-logo-button"
            onClick={() => {
              if (onHome) onHome();
              setActiveTab("home");
            }}
            className={`flex items-center gap-2 sm:gap-2.5 cursor-pointer group shrink-0 px-2 py-1.5 rounded-2xl transition-all ${
              isLanding || activeTab === "home"
                ? "bg-emerald-50 dark:bg-emerald-950/60 ring-2 ring-emerald-500/40 shadow-xs"
                : "hover:bg-stone-100 dark:hover:bg-stone-800"
            }`}
            title="FloraGuide Home"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl border border-emerald-800/20 dark:border-emerald-600/30 shadow-xs group-hover:scale-105 transition-transform overflow-hidden bg-[#f4f3ed] dark:bg-stone-800 p-0.5 flex items-center justify-center">
              <img
                src={botanicalLogoImg}
                alt="FloraGuide Botanical Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-xl"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-serif font-bold text-base sm:text-lg lg:text-xl text-stone-900 dark:text-white tracking-tight">
                  FloraGuide
                </span>
                <span className="text-3xs text-stone-400 dark:text-stone-500 font-medium hidden 2xl:inline" aria-hidden="true">
                  · Botanical Companion
                </span>
              </div>
              <p className="text-3xs text-stone-500 dark:text-stone-400 hidden 2xl:block">
                {t("nav.description", "Field Guide, Care Manual & Garden Journal")}
              </p>
            </div>
          </div>

          {/* Horizontally Scrollable Navigation Tabs - Spacious, Non-Packed, and Touch-Friendly */}
          <div className="flex-1 min-w-0 mx-0.5 sm:mx-1 relative flex items-center group/nav">
            {/* Left Edge Gradient Fade & Scroll Indicator */}
            {canScrollLeft && (
              <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-white dark:from-stone-900 to-transparent pointer-events-none z-10" />
            )}

            {/* Scroll Left Button */}
            {canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollNav("left")}
                className="absolute left-0 z-20 p-1 rounded-full bg-white/90 dark:bg-stone-800/90 shadow-md border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:scale-105 active:scale-95 transition-all cursor-pointer"
                title="Scroll navigation left"
                aria-label="Scroll navigation left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <nav
              ref={navScrollRef}
              id="scrollable-navbar-tabs"
              onWheel={handleNavWheel}
              className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar scroll-smooth py-2 px-3 whitespace-nowrap w-full"
            >
              {/* Home / Landing Tab */}
              <button
                id="nav-tab-home"
                onClick={() => {
                  if (onHome) onHome();
                  setActiveTab("home");
                }}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                  isLanding || activeTab === "home"
                    ? "bg-emerald-700 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>{t("nav.home", "Home")}</span>
              </button>

              {/* Dashboard Tab */}
              <button
                id="nav-tab-dashboard"
                onClick={() => setActiveTab("dashboard")}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                  !isLanding && activeTab === "dashboard"
                    ? "bg-emerald-700 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>{t("nav.dashboard", "Dashboard")}</span>
              </button>

              {/* Identify Tab */}
              <button
                id="nav-tab-identify"
                onClick={() => setActiveTab("identify")}
                title="Identify Plant with Camera"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                  !isLanding && activeTab === "identify"
                    ? "bg-rose-600 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>
                  <span className="hidden xl:inline">{t("nav.identifyFull", "Identify ")}</span>
                  <span>{t("nav.identify", "Identify")}</span>
                </span>
              </button>

              {/* Care Guide Tab */}
              {hasActivePlant && (
                <button
                  id="nav-tab-care"
                  onClick={() => setActiveTab("care")}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                    !isLanding && activeTab === "care"
                      ? "bg-sky-600 text-white shadow-xs scale-102"
                      : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>
                    {activePlantName ? `${activePlantName.slice(0, 12)}…` : t("nav.careGuide", "Care Guide")}
                  </span>
                </button>
              )}

              {/* My Garden Tab */}
              <button
                id="nav-tab-garden"
                onClick={() => setActiveTab("garden")}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all relative shrink-0 cursor-pointer ${
                  !isLanding && activeTab === "garden"
                    ? "bg-emerald-600 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>
                  <span className="hidden xl:inline">{t("nav.myGardenPrefix", "My ")}</span>
                  <span>{t("nav.myGarden", "Garden")}</span>
                </span>
                {savedCount > 0 && (
                  <span className="px-1.5 py-0.2 text-3xs font-black rounded-full bg-amber-300 text-amber-950 shadow-xs">
                    {savedCount}
                  </span>
                )}
              </button>

              {/* Reminders Tab with Notification Icon & Count Badge */}
              <button
                id="nav-tab-reminders"
                onClick={() => {
                  setActiveTab("reminders");
                  if (onOpenReminders) onOpenReminders();
                }}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all relative shrink-0 cursor-pointer ${
                  !isLanding && activeTab === "reminders"
                    ? "bg-teal-700 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
                title={dueWateringCount > 0 ? `${dueWateringCount} plants due for care` : "Care & Watering Reminders"}
              >
                <Bell className="w-4 h-4 shrink-0" />
                <span>{t("nav.reminders", "Reminders")}</span>
                {dueWateringCount > 0 && (
                  <span className="px-1.5 py-0.2 text-3xs font-black rounded-full bg-teal-900 text-white shadow-xs animate-pulse">
                    {dueWateringCount}
                  </span>
                )}
              </button>

              {/* Plant Doctor Tab */}
              <button
                id="nav-tab-doctor"
                onClick={() => setActiveTab("doctor")}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                  !isLanding && activeTab === "doctor"
                    ? "bg-violet-600 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <Stethoscope className="w-4 h-4 shrink-0" />
                <span>
                  <span className="hidden xl:inline">{t("nav.plantDoctorPrefix", "Plant ")}</span>
                  <span>{t("nav.plantDoctor", "Doctor")}</span>
                </span>
              </button>

              {/* Gardening Chat Tab */}
              <button
                id="nav-tab-chat"
                onClick={() => setActiveTab("chat")}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                  !isLanding && activeTab === "chat"
                    ? "bg-amber-600 text-white shadow-xs scale-102"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>
                  <span className="hidden xl:inline">{t("nav.gardeningChatPrefix", "Garden ")}</span>
                  <span>{t("nav.gardeningChat", "Chat")}</span>
                </span>
              </button>
            </nav>

            {/* Right Edge Gradient Fade & Scroll Indicator */}
            {canScrollRight && (
              <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white dark:from-stone-900 to-transparent pointer-events-none z-10" />
            )}

            {/* Scroll Right Button */}
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollNav("right")}
                className="absolute right-0 z-20 p-1 rounded-full bg-white/90 dark:bg-stone-800/90 shadow-md border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:scale-105 active:scale-95 transition-all cursor-pointer"
                title="Scroll navigation right"
                aria-label="Scroll navigation right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right Action Controls: Streamlined to maximize horizontal space */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Garden Data Export Trigger */}
            {onOpenExport && (
              <button
                type="button"
                onClick={onOpenExport}
                className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-colors cursor-pointer shadow-3xs text-xs font-semibold"
                title="Backup and Export Garden Collection"
                aria-label="Export Garden Data"
              >
                <Database className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
                <span>Export</span>
              </button>
            )}

            {/* Master Read-Aloud Speaker Toggle - Distinctive Green (ON) vs Crimson (OFF) */}
            <button
              type="button"
              onClick={handleToggleVoiceMaster}
              className={`p-1.5 sm:p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center ${
                voiceOn
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs ring-1 ring-emerald-500/50"
                  : "bg-rose-500 hover:bg-rose-600 text-white shadow-xs ring-1 ring-rose-400/50"
              }`}
              title={voiceOn ? "Speaker read-aloud is ON (Click to mute)" : "Speaker read-aloud is OFF / MUTED (Click to enable)"}
              aria-label={voiceOn ? "Turn off speaker read-aloud" : "Turn on speaker read-aloud"}
            >
              {voiceOn ? (
                <Volume2 className="w-4 h-4 text-white" />
              ) : (
                <VolumeX className="w-4 h-4 text-white" />
              )}
            </button>

            {/* Dark Mode Toggle */}
            <button
              id="theme-mode-toggle-btn"
              onClick={toggleTheme}
              className="p-1.5 sm:p-2 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors cursor-pointer shadow-3xs"
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle Theme"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400 animate-in spin-in-90 duration-200" />
              ) : (
                <Moon className="w-4 h-4 text-stone-600 animate-in spin-in-90 duration-200" />
              )}
            </button>

            {/* Compact Language Selector */}
            <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200/80 dark:hover:bg-stone-700 rounded-xl px-1.5 sm:px-2 py-1.5 transition-colors shadow-3xs">
              <Globe className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 shrink-0" />
              <select
                id="language-switcher"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="bg-transparent text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer focus:outline-none uppercase notranslate"
                translate="no"
                aria-label="Change Language"
              >
                {Object.entries(LANGUAGE_NAMES).map(([code, info]) => (
                  <option key={code} value={code} className="dark:bg-stone-900 dark:text-stone-100 normal-case" translate="no">
                    {`${info.flag} ${code.toUpperCase()}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Premium Membership Button */}
            <button
              id="navbar-upgrade-btn"
              type="button"
              onClick={() => openUpgradeModal()}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isPremium
                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                  : "bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs"
              }`}
            >
              {isPremium ? "Premium" : "Upgrade"}
            </button>

            {/* Owner-Only Private Beta Stats Button */}
            {isOwner && onOpenBetaStats && (
              <button
                id="navbar-owner-stats-btn"
                type="button"
                onClick={onOpenBetaStats}
                className="p-1.5 sm:p-2 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer"
                title="Beta Cost & Reliability Dashboard"
                aria-label="Open Beta Cost & Reliability Dashboard"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
            )}

            {/* Google Authentication & Profile Widget */}
            <UserAuthWidget />
          </div>
        </div>
      </div>
    </header>
  );
};
