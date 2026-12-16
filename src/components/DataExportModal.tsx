import React, { useState, useRef } from "react";
import {
  X,
  Download,
  Upload,
  Share2,
  FileSpreadsheet,
  FileText,
  Printer,
  CheckCircle2,
  AlertCircle,
  Copy,
  ExternalLink,
  Sprout,
  Database,
  RefreshCw,
} from "lucide-react";
import { SavedPlant } from "../types";
import {
  exportGardenToJSON,
  exportGardenToCSV,
  parseGardenJSONFile,
  shareGardenCollection,
} from "../utils/gardenExport";

interface DataExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  plants: SavedPlant[];
  onImportPlants: (importedPlants: SavedPlant[], mode: "merge" | "replace") => void;
}

export const DataExportModal: React.FC<DataExportModalProps> = ({
  isOpen,
  onClose,
  plants,
  onImportPlants,
}) => {
  const [importStatus, setImportStatus] = useState<{
    text: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleExportJSON = () => {
    exportGardenToJSON(plants);
    setImportStatus({
      text: "Garden backup downloaded as JSON successfully.",
      type: "success",
    });
  };

  const handleExportCSV = () => {
    exportGardenToCSV(plants);
    setImportStatus({
      text: "Plant inventory exported as CSV successfully.",
      type: "success",
    });
  };

  const handleShareGarden = async () => {
    const result = await shareGardenCollection(plants);
    if (result.success) {
      setShareFeedback(
        result.method === "share"
          ? "Shared garden overview!"
          : "📋 Copied garden summary to clipboard!"
      );
      setTimeout(() => setShareFeedback(null), 3000);
    }
  };

  const handlePrintReport = () => {
    window.print();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setImportStatus(null);

    try {
      const imported = await parseGardenJSONFile(file);
      onImportPlants(imported, "merge");
      setImportStatus({
        text: `Successfully imported ${imported.length} botanical specimens into your garden!`,
        type: "success",
      });
    } catch (err: any) {
      setImportStatus({
        text: err?.message || "Failed to parse garden backup file. Please select a valid FloraGuide JSON backup.",
        type: "error",
      });
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-950/70 backdrop-blur-xs animate-in fade-in overflow-y-auto">
      <div className="bg-[#faf9f5] dark:bg-stone-900 text-stone-900 dark:text-stone-100 rounded-3xl max-w-xl w-full p-5 sm:p-7 shadow-2xl border border-stone-200 dark:border-stone-800 my-auto relative space-y-5 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-200/80 dark:border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-800 text-white flex items-center justify-center shadow-md">
              <Database className="w-5 h-5 text-teal-100" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-lg sm:text-xl text-stone-900 dark:text-stone-100">
                Garden Data & Export
              </h2>
              <p className="text-2xs sm:text-xs text-stone-500 dark:text-stone-400">
                Backup, export spreadsheets, restore records, or share your collection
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

        {/* Status Notification */}
        {importStatus && (
          <div
            className={`p-3 rounded-2xl text-xs flex items-center gap-2.5 ${
              importStatus.type === "success"
                ? "bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 border border-teal-200 dark:border-teal-800"
                : "bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800"
            }`}
          >
            {importStatus.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span className="flex-1 text-2xs sm:text-xs font-medium">{importStatus.text}</span>
          </div>
        )}

        {/* Share Feedback Toast */}
        {shareFeedback && (
          <div className="p-2.5 rounded-xl bg-teal-800 text-white text-xs font-semibold text-center animate-in fade-in">
            {shareFeedback}
          </div>
        )}

        {/* Export Options Grid */}
        <div className="space-y-3">
          <div className="text-2xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Export & Backup Options ({plants.length} Specimens Logged)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* JSON Full Backup */}
            <button
              type="button"
              onClick={handleExportJSON}
              className="p-4 rounded-2xl bg-white dark:bg-stone-800 hover:bg-teal-50/50 dark:hover:bg-stone-750 border border-stone-200 dark:border-stone-700/80 transition-all text-left flex flex-col justify-between group cursor-pointer shadow-2xs"
            >
              <div className="flex items-center justify-between w-full mb-2">
                <div className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <Download className="w-4 h-4 text-stone-400 group-hover:text-teal-700 transition-colors" />
              </div>
              <div>
                <div className="font-serif font-bold text-xs sm:text-sm text-stone-900 dark:text-white">
                  Full Botanical Backup (.json)
                </div>
                <p className="text-3xs text-stone-500 dark:text-stone-400 mt-1">
                  Complete archive with photos, growth history, notes, and watering cycles.
                </p>
              </div>
            </button>

            {/* CSV Spreadsheet Export */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="p-4 rounded-2xl bg-white dark:bg-stone-800 hover:bg-teal-50/50 dark:hover:bg-stone-750 border border-stone-200 dark:border-stone-700/80 transition-all text-left flex flex-col justify-between group cursor-pointer shadow-2xs"
            >
              <div className="flex items-center justify-between w-full mb-2">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <Download className="w-4 h-4 text-stone-400 group-hover:text-amber-700 transition-colors" />
              </div>
              <div>
                <div className="font-serif font-bold text-xs sm:text-sm text-stone-900 dark:text-white">
                  Inventory Sheet (.csv)
                </div>
                <p className="text-3xs text-stone-500 dark:text-stone-400 mt-1">
                  Spreadsheet format suitable for Excel, Numbers, or Google Sheets inventory.
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Sharing & Printing */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Social / Direct Share */}
          <button
            type="button"
            onClick={handleShareGarden}
            className="p-3 rounded-2xl bg-stone-100/80 dark:bg-stone-800 hover:bg-stone-200/80 dark:hover:bg-stone-700 border border-stone-200/80 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>Share Garden Overview</span>
          </button>

          {/* Print Botanical Plates */}
          <button
            type="button"
            onClick={handlePrintReport}
            className="p-3 rounded-2xl bg-stone-100/80 dark:bg-stone-800 hover:bg-stone-200/80 dark:hover:bg-stone-700 border border-stone-200/80 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-stone-600 dark:text-stone-400" />
            <span>Print Botanical Cards</span>
          </button>
        </div>

        {/* Restore / Import Backup Section */}
        <div className="pt-3 border-t border-stone-200/80 dark:border-stone-800 space-y-2.5">
          <div className="text-2xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Restore / Import Collection
          </div>

          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-dashed border-stone-300 dark:border-stone-700 text-center space-y-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".json"
              className="hidden"
              id="import-backup-file-input"
            />
            <label
              htmlFor="import-backup-file-input"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              {isImporting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{isImporting ? "Processing Backup..." : "Upload JSON Backup File"}</span>
            </label>
            <p className="text-3xs text-stone-500 dark:text-stone-400">
              Select any previous FloraGuide JSON backup to restore or merge specimens without overwriting existing entries.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
