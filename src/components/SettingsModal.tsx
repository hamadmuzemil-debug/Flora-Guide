import React, { useState, useEffect } from "react";
import { X, Globe, Moon, Sun, Bell, Shield, Heart, Sprout, Mic, Volume2, VolumeX, Database, Download } from "lucide-react";
import { useLanguage, LANGUAGE_NAMES, SupportedLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { isVoiceEnabled, setVoiceEnabled } from "../utils/speechVoice";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPrivacy: () => void;
  onOpenReminders?: () => void;
  onOpenExport?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onOpenPrivacy,
  onOpenReminders,
  onOpenExport,
}) => {
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => isVoiceEnabled());
  const [selectedVoice, setSelectedVoice] = useState<"female" | "male">(() => {
    try {
      const saved = localStorage.getItem("floraguide_voice_preference");
      return saved === "male" ? "male" : "female";
    } catch {
      return "female";
    }
  });

  useEffect(() => {
    const handleVoiceSync = (e: any) => {
      if (typeof e.detail?.enabled === "boolean") {
        setVoiceEnabledState(e.detail.enabled);
      }
    };
    window.addEventListener("floraguide_voice_toggled", handleVoiceSync);
    return () => window.removeEventListener("floraguide_voice_toggled", handleVoiceSync);
  }, []);

  const handleToggleVoiceMaster = () => {
    const nextVal = !voiceEnabled;
    setVoiceEnabledState(nextVal);
    setVoiceEnabled(nextVal);
  };

  const handleVoiceChange = (v: "female" | "male") => {
    setSelectedVoice(v);
    try {
      localStorage.setItem("floraguide_voice_preference", v);
    } catch {}
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-800 space-y-6 relative overflow-hidden transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-stone-100 dark:border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-stone-900 dark:text-white text-lg">
                {t("settings.title", "App Settings")}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {t("settings.subtitle", "FloraGuide Mobile Preferences")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 flex items-center justify-center text-stone-500 dark:text-stone-300 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Settings Options */}
        <div className="space-y-4 text-xs font-medium text-stone-700 dark:text-stone-300">
          {/* Theme Switcher */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {theme === "dark" ? (
                <Moon className="w-4 h-4 text-amber-400" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
              <div>
                <p className="font-bold text-stone-900 dark:text-white">{t("settings.appearance", "Appearance")}</p>
                <p className="text-[10px] text-stone-500 dark:text-stone-400">
                  {theme === "dark" ? t("settings.darkActive", "Dark Theme Active") : t("settings.lightActive", "Light Theme Active")}
                </p>
              </div>
            </div>
            <button
              onClick={toggleTheme}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-700 border border-stone-200 dark:border-stone-600 font-bold text-xs text-stone-800 dark:text-white shadow-2xs cursor-pointer hover:bg-stone-100 dark:hover:bg-stone-600 transition-colors"
            >
              {theme === "dark" ? t("settings.lightMode", "Switch to Light") : t("settings.darkMode", "Switch to Dark")}
            </button>
          </div>

          {/* Language Selection */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-bold text-stone-900 dark:text-white">{t("settings.language", "Language")}</span>
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="bg-white dark:bg-stone-700 border border-stone-200 dark:border-stone-600 rounded-xl px-2.5 py-1 text-xs font-semibold text-stone-800 dark:text-white focus:outline-none notranslate"
              translate="no"
            >
              {Object.entries(LANGUAGE_NAMES).map(([code, info]) => (
                <option key={code} value={code} translate="no">
                  {`${info.flag} ${info.label}`}
                </option>
              ))}
            </select>
          </div>

          {/* Master Voice Audio Toggle */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {voiceEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-rose-500 dark:text-rose-400" />
              )}
              <div>
                <p className="font-bold text-stone-900 dark:text-white">Voice Audio & Speech</p>
                <p className="text-[10px] text-stone-500 dark:text-stone-400">
                  {voiceEnabled ? "Voice is ON (Read aloud & spoken assistant)" : "Voice is TURNED OFF (Muted)"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleVoiceMaster}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs shadow-2xs cursor-pointer transition-colors ${
                voiceEnabled
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
              }`}
            >
              {voiceEnabled ? "Turn Off Voice" : "Turn On Voice"}
            </button>
          </div>

          {/* Voice Persona Selection (only active if voice is enabled) */}
          <div className={`p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between transition-opacity ${!voiceEnabled ? "opacity-50" : ""}`}>
            <div className="flex items-center gap-2.5">
              <Mic className="w-4 h-4 text-teal-800 dark:text-teal-400" />
              <div>
                <p className="font-bold text-stone-900 dark:text-white">Botanist Voice Persona</p>
                <p className="text-[10px] text-stone-500 dark:text-stone-400">
                  {selectedVoice === "female" ? "🌸 Eleanor (Female)" : "🌿 Julian (Male)"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 bg-white dark:bg-stone-700 p-1 rounded-xl border border-stone-200 dark:border-stone-600">
              <button
                type="button"
                disabled={!voiceEnabled}
                onClick={() => handleVoiceChange("female")}
                className={`px-2 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer ${
                  selectedVoice === "female"
                    ? "bg-teal-800 text-white shadow-2xs"
                    : "text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-600"
                }`}
              >
                Female
              </button>
              <button
                type="button"
                disabled={!voiceEnabled}
                onClick={() => handleVoiceChange("male")}
                className={`px-2 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer ${
                  selectedVoice === "male"
                    ? "bg-teal-800 text-white shadow-2xs"
                    : "text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-600"
                }`}
              >
                Male
              </button>
            </div>
          </div>

          {/* Watering Reminders Schedule */}
          {onOpenReminders && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReminders();
              }}
              className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 hover:bg-stone-100 dark:hover:bg-stone-700/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-teal-800 dark:text-teal-400" />
                <div>
                  <p className="font-bold text-stone-900 dark:text-white">Watering Reminders</p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">Configure browser alerts & schedules</p>
                </div>
              </div>
              <span className="text-stone-400 dark:text-stone-500 font-bold">→</span>
            </button>
          )}

          {/* Garden Data & Backup Export */}
          {onOpenExport && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenExport();
              }}
              className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 hover:bg-stone-100 dark:hover:bg-stone-700/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Database className="w-4 h-4 text-teal-800 dark:text-teal-400" />
                <div>
                  <p className="font-bold text-stone-900 dark:text-white">Garden Data Export & Backup</p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">Download JSON, CSV, or restore backup</p>
                </div>
              </div>
              <span className="text-stone-400 dark:text-stone-500 font-bold">→</span>
            </button>
          )}

          {/* Privacy Policy */}
          <button
            onClick={() => {
              onClose();
              onOpenPrivacy();
            }}
            className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/80 hover:bg-stone-100 dark:hover:bg-stone-700/80 border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span className="font-bold text-stone-900 dark:text-white">{t("settings.privacyDisclosure", "Privacy & Data Disclosure")}</span>
            </div>
            <span className="text-stone-400 dark:text-stone-500 font-bold">→</span>
          </button>
        </div>

        {/* Version Footer */}
        <div className="pt-2 text-center text-[11px] text-stone-400 dark:text-stone-500 space-y-1">
          <p className="font-semibold text-stone-600 dark:text-stone-400">FloraGuide Botanical AI v2.4</p>
          <p>{t("settings.footerSub", "Precision AI Plant Identification & Care Manual")}</p>
        </div>
      </div>
    </div>
  );
};
