import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { Shield, X, Lock, MapPin, HardDrive, Cpu, CheckCircle2 } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ isOpen, onClose }) => {
  const { t } = useLanguage();

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white dark:bg-stone-900 rounded-[32px] border border-stone-200 dark:border-stone-800 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6 relative transition-colors"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-xs">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-heading font-bold text-stone-900 dark:text-white">
                  {t("privacy.title", "Privacy & Data Disclosure")}
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 font-sans">
                  {t("privacy.subtitle", "Transparent handling of your botanical data")}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="space-y-6 text-stone-700 dark:text-stone-300 text-xs sm:text-sm font-sans leading-relaxed">
            <p className="text-stone-600 dark:text-stone-300">
              At <strong className="text-emerald-700 dark:text-emerald-400 font-bold">FloraGuide</strong>, we respect your privacy and believe in absolute transparency about how your data and photos are processed. Here is how your information is handled:
            </p>

            <div className="space-y-4">
              {/* Section 1: AI Analysis */}
              <div className="p-4 bg-emerald-50/70 dark:bg-stone-800/80 border border-emerald-200/80 dark:border-stone-700 rounded-2xl space-y-2">
                <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-300 font-bold">
                  <Cpu className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>1. Plant Photos & AI Analysis</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  When you upload or capture a photo of a plant or leaf, the image is transmitted securely to AI vision providers solely to perform botanical identification and health diagnostics. These images are not stored permanently on remote servers beyond the immediate diagnostic session.
                </p>
              </div>

              {/* Section 2: Local Storage */}
              <div className="p-4 bg-amber-50/70 dark:bg-stone-800/80 border border-amber-200/80 dark:border-stone-700 rounded-2xl space-y-2">
                <div className="flex items-center gap-2.5 text-amber-950 dark:text-amber-300 font-bold">
                  <HardDrive className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>2. "My Garden" & Local Persistence</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  Any plants you save to <strong className="text-stone-800 dark:text-stone-100">My Garden</strong>, notes, custom watering schedules, and care logs are stored directly inside your browser's <strong className="text-stone-800 dark:text-stone-100">localStorage</strong> or synced securely to your personal account when signed in.
                </p>
              </div>

              {/* Section 3: Weather & Location */}
              <div className="p-4 bg-sky-50/70 dark:bg-stone-800/80 border border-sky-200/80 dark:border-stone-700 rounded-2xl space-y-2">
                <div className="flex items-center gap-2.5 text-sky-950 dark:text-sky-300 font-bold">
                  <MapPin className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                  <span>3. Location & Weather Data</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  If you choose to use localized weather-based plant care alerts, your coordinates are sent only to the public weather API to retrieve current conditions. Your location is never logged, stored, or shared.
                </p>
              </div>

              {/* Section 4: Security */}
              <div className="p-4 bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 rounded-2xl space-y-2">
                <div className="flex items-center gap-2.5 text-stone-900 dark:text-stone-100 font-bold">
                  <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>4. Security Hardening</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  Our service is protected with robust security headers, rate-limiting safeguards against abuse, CORS controls, and strict HTTPS protocols to ensure safe browsing.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-3xs text-stone-400 dark:text-stone-500">
              <span>FloraGuide Privacy Standard v1.0</span>
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> 100% Private & User-Controlled
              </span>
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-2">
            <button
              onClick={onClose}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-heading font-bold rounded-2xl shadow-md transition-all text-xs sm:text-sm cursor-pointer"
            >
              {t("privacy.close", "Got it, thanks!")}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
