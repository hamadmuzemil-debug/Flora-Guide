import React, { useEffect, useState } from "react";
import { X, Download, Share2, Copy, Check, Shuffle, Loader2, Sparkles } from "lucide-react";
import { PlantPersonality, SavedPlant } from "../types";
import {
  buildReportCardCaption,
  renderPlantReportCard,
  ReportCardFormat,
} from "../utils/reportCardGenerator";
import { generatePlantName, generatePlantPersonality } from "../utils/plantFun";

interface PlantReportCardModalProps {
  plant: SavedPlant | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdatePersonality?: (plantId: string, nickname: string, personality: PlantPersonality) => void;
}

export const PlantReportCardModal: React.FC<PlantReportCardModalProps> = ({
  plant,
  isOpen,
  onClose,
  onUpdatePersonality,
}) => {
  const [format, setFormat] = useState<ReportCardFormat>("story");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [filename, setFilename] = useState("floraguide-report-card.png");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [rerollCount, setRerollCount] = useState(0);

  useEffect(() => {
    if (!isOpen || !plant) return;
    let cancelled = false;
    setIsGenerating(true);
    setError(null);

    renderPlantReportCard(plant, format)
      .then((res) => {
        if (cancelled) return;
        setPreviewUrl(res.dataUrl);
        setCardBlob(res.blob);
        setFilename(res.filename);
      })
      .catch((err: any) => {
        if (cancelled) return;
        console.error("Report card render error:", err);
        setError(err?.message || "Could not generate report card image.");
      })
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, plant, format, plant?.nickname, plant?.personality?.title, plant?.wateringStreak, plant?.room]);

  if (!isOpen || !plant) return null;

  const caption = buildReportCardCaption(plant);

  const handleDownload = () => {
    if (!cardBlob) return;
    const url = URL.createObjectURL(cardBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setShareFeedback("PNG saved — ready to post to Instagram or TikTok.");
    setTimeout(() => setShareFeedback(null), 3500);
  };

  const handleShare = async () => {
    if (!cardBlob) return;
    const file = new File([cardBlob], filename, { type: "image/png" });

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: `${plant.nickname} · FloraGuide Report Card`,
          text: caption,
          files: [file],
        });
        setShareFeedback("Shared!");
        setTimeout(() => setShareFeedback(null), 2500);
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    // Fallback: download PNG and copy caption
    handleDownload();
    try {
      await navigator.clipboard.writeText(caption);
      setShareFeedback("PNG downloaded and caption copied to clipboard.");
      setTimeout(() => setShareFeedback(null), 3500);
    } catch {
      // Keep download feedback
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleShufflePersonality = () => {
    if (!onUpdatePersonality) return;
    const nextSeed = rerollCount + 1;
    setRerollCount(nextSeed);
    const nextPersonality = generatePlantPersonality(plant.plantData, nextSeed);
    onUpdatePersonality(plant.id, plant.nickname, nextPersonality);
  };

  const handleShuffleName = () => {
    if (!onUpdatePersonality) return;
    const nextSeed = rerollCount + 1;
    setRerollCount(nextSeed);
    const nextName = generatePlantName(plant.plantData, nextSeed);
    const currentPersonality = plant.personality || generatePlantPersonality(plant.plantData);
    onUpdatePersonality(plant.id, nextName, currentPersonality);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#121614] border border-stone-200 dark:border-stone-800 rounded-3xl max-w-4xl w-full shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-200 dark:border-stone-800">
          <div>
            <h2 className="font-serif font-bold text-stone-900 dark:text-white text-lg">
              Shareable Plant Report Card
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Export a ready-to-post PNG for Instagram Stories, Reels, or TikTok
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            aria-label="Close report card"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 p-5 sm:p-6">
          {/* Left: Live Card Preview */}
          <div className="md:col-span-7 flex flex-col items-center justify-center bg-stone-100 dark:bg-stone-900/70 rounded-2xl p-4 min-h-[340px]">
            {isGenerating ? (
              <div className="flex flex-col items-center gap-2 text-stone-600 dark:text-stone-300 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-600 dark:text-emerald-400" />
                <span>Rendering high-res report card…</span>
              </div>
            ) : error ? (
              <div className="text-center text-xs text-rose-700 dark:text-rose-400 p-4">
                {error}
              </div>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt={`${plant.nickname} report card preview`}
                className={`rounded-xl shadow-lg object-contain ${
                  format === "story" ? "max-h-[460px] w-auto" : "max-h-[380px] w-auto"
                }`}
              />
            ) : null}
          </div>

          {/* Right: Controls */}
          <div className="md:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Format Toggle */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                  Card Format
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-stone-800/80">
                  <button
                    type="button"
                    onClick={() => setFormat("story")}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      format === "story"
                        ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs"
                        : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
                    }`}
                  >
                    9:16 Story / TikTok
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat("square")}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      format === "square"
                        ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs"
                        : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
                    }`}
                  >
                    1:1 Feed Post
                  </button>
                </div>
              </div>

              {/* Quick Personalize Controls */}
              {onUpdatePersonality && (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                    Customize Vibe
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleShuffleName}
                      className="py-2 px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>New Name</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShufflePersonality}
                      className="py-2 px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>New Vibe</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Ready-to-post caption */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Suggested Caption
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCaption ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCaption ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-800 text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                  {caption}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2">
              {shareFeedback && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 text-xs font-medium text-center">
                  {shareFeedback}
                </div>
              )}

              <button
                type="button"
                disabled={isGenerating || !cardBlob}
                onClick={handleShare}
                className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Image</span>
              </button>

              <button
                type="button"
                disabled={isGenerating || !cardBlob}
                onClick={handleDownload}
                className="w-full py-2.5 px-4 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-50 text-stone-800 dark:text-stone-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG ({format === "story" ? "1080×1920" : "1080×1080"})</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
