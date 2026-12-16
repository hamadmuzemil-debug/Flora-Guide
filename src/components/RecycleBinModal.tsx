import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { Trash2, RotateCcw, X, AlertTriangle, RefreshCw, Sprout } from "lucide-react";
import { SavedPlant } from "../types";
import { useLanguage } from "../context/LanguageContext";

interface RecycleBinModalProps {
  isOpen: boolean;
  onClose: () => void;
  recycledPlants: SavedPlant[];
  onRestorePlant: (plantId: string) => void;
  onPermanentDeletePlant: (plantId: string) => void;
  onEmptyRecycleBin: () => void;
}

export const RecycleBinModal: React.FC<RecycleBinModalProps> = ({
  isOpen,
  onClose,
  recycledPlants,
  onRestorePlant,
  onPermanentDeletePlant,
  onEmptyRecycleBin,
}) => {
  const { t } = useLanguage();

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl max-w-xl w-full overflow-hidden flex flex-col max-h-[85vh] transition-colors"
        >
          {/* Header */}
          <div className="p-5 sm:p-6 bg-stone-900 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-stone-800 text-stone-200 flex items-center justify-center border border-stone-700 shrink-0">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h2 className="text-lg font-serif font-bold flex items-center gap-2">
                  <span>{t("bin.title", "Recycle Bin")}</span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-xs">
                    {recycledPlants.length}
                  </span>
                </h2>
                <p className="text-xs text-stone-400">
                  {t("bin.subtitle", "Restore accidentally deleted plants or remove them permanently.")}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-white rounded-xl hover:bg-stone-800 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
            {recycledPlants.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-500 flex items-center justify-center mx-auto border border-stone-200 dark:border-stone-700">
                  <Trash2 className="w-8 h-8 opacity-50" />
                </div>
                <h3 className="font-serif font-bold text-stone-800 dark:text-white text-base">
                  {t("bin.emptyTitle", "Recycle Bin is empty")}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs mx-auto leading-relaxed">
                  {t("bin.emptyDesc", "When you delete plants from your garden, they will be kept here so you can restore them anytime.")}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between pb-2 border-b border-stone-100 dark:border-stone-800">
                  <span className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                    {t("bin.itemsCount", `Recycled Items (${recycledPlants.length})`).replace("{count}", String(recycledPlants.length))}
                  </span>
                  <button
                    onClick={onEmptyRecycleBin}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t("bin.emptyBinBtn", "Empty Bin")}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {recycledPlants.map((plant) => (
                    <div
                      key={plant.id}
                      className="p-3.5 bg-stone-50 dark:bg-stone-800/80 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 flex items-center justify-between gap-3 hover:border-stone-300 dark:hover:border-stone-600 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={plant.imageUrl}
                          alt={plant.nickname}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-xl object-cover shrink-0 border border-stone-200 dark:border-stone-700"
                        />
                        <div className="min-w-0">
                          <h4 className="font-serif font-bold text-stone-900 dark:text-white text-sm truncate">
                            {plant.nickname}
                          </h4>
                          <p className="text-xs text-stone-500 dark:text-stone-400 italic truncate">
                            {plant.plantData?.commonName || "Unknown Specimen"}
                          </p>
                          <span className="inline-block mt-1 text-[10px] text-stone-400 dark:text-stone-500 font-medium">
                            {t("bin.deletedFromGarden", "Deleted from My Garden")}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Restore Button */}
                        <button
                          onClick={() => onRestorePlant(plant.id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-emerald-900 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                          title="Restore plant to garden"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span className="hidden sm:inline">{t("bin.restore", "Restore")}</span>
                        </button>

                        {/* Permanent Delete Button */}
                        <button
                          onClick={() => {
                            if (confirm(`Permanently delete "${plant.nickname}"? This action cannot be undone.`)) {
                              onPermanentDeletePlant(plant.id);
                            }
                          }}
                          className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 transition-colors cursor-pointer"
                          title="Delete permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end shrink-0">
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 dark:hover:bg-stone-600 text-stone-800 dark:text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {t("common.close", "Close")}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
