import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import {
  Link2,
  Camera,
  Upload,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sprout,
  ShieldAlert,
  Activity,
  Sparkles,
} from "lucide-react";
import { SAMPLE_PLANTS, SamplePlantItem } from "../data/samplePlants";
import { urlToBase64 } from "../utils/imageHelper";
import { compressImageFile } from "../utils/plantFun";
import { useLanguage } from "../context/LanguageContext";
import { useSubscription } from "../context/SubscriptionContext";

interface ImageUploaderProps {
  onIdentify: (imageData: { base64: string; mimeType: string; notes: string; language?: string }) => Promise<void>;
  isLoading: boolean;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({ onIdentify, isLoading }) => {
  const { t, language } = useLanguage();
  const { isPremium, remaining, limits, openUpgradeModal } = useSubscription();
  const [imageUrl, setImageUrl] = useState<string>("");
  const [inputUrl, setInputUrl] = useState<string>("");
  const [imageLoadError, setImageLoadError] = useState(false);
  const [notes, setNotes] = useState("");
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const [nonPlantAlert, setNonPlantAlert] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState<number>(0);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoSourceLabel, setPhotoSourceLabel] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>, sourceLabel: string) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same photo again triggers onChange
    e.target.value = "";
    if (!file) return;

    setIsProcessingPhoto(true);
    setSampleError(null);
    setNonPlantAlert(null);
    setImageLoadError(false);

    try {
      const { dataUrl } = await compressImageFile(file, 960, 0.78);
      setImageUrl(dataUrl);
      setInputUrl("");
      setPhotoSourceLabel(sourceLabel);
    } catch (err: any) {
      setSampleError(err?.message || "Could not load photo. Please try a JPEG, PNG, or WebP image.");
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  // Cycling loading step messages
  useEffect(() => {
    let interval: any;
    if (isLoading) {
      setLoadingStep(0);
      interval = setInterval(() => {
        setLoadingStep((prev) => (prev < 3 ? prev + 1 : prev));
      }, 1400);
    }
    return () => clearInterval(interval);
  }, [isLoading]);

  const loadingMessages = [
    "Examining leaf venation, shape, and growth habit...",
    "Consulting botanical taxonomy & species database...",
    "Evaluating foliage health, vigor, and pathology...",
    "Formulating clinical watering, soil, and light manual...",
  ];

  const handleApplyUrl = (newUrl: string) => {
    const trimmed = newUrl.trim();
    setInputUrl(trimmed);
    setImageUrl(trimmed);
    setImageLoadError(false);
    setSampleError(null);
    setNonPlantAlert(null);
    setPhotoSourceLabel(null);
  };

  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.startsWith("http")) {
          handleApplyUrl(text);
          return;
        }
      }
    } catch {
      // Clipboard access denied or unsupported
    }
  };

  // Sample plant select
  const handleSelectSample = async (sample: SamplePlantItem) => {
    if (loadingSampleId || isLoading) return;
    setSampleError(null);
    setNonPlantAlert(null);
    setLoadingSampleId(sample.id);
    handleApplyUrl(sample.imageUrl);

    try {
      const base64 = await urlToBase64(sample.imageUrl);
      setNotes(`Sample specimen: ${sample.name}`);

      await onIdentify({
        base64,
        mimeType: sample.imageUrl.endsWith(".png") ? "image/png" : "image/jpeg",
        notes: `Sample specimen: ${sample.name}`,
        language,
      });
    } catch (err: any) {
      console.error(`[Flora Guide] Error loading sample plant (${sample.name}):`, err);
      setSampleError("Could not load sample from link. Please provide another image link.");
      setTimeout(() => {
        setSampleError((prev) => (prev === "Could not load sample from link. Please provide another image link." ? null : prev));
      }, 6000);

      if (err?.message && err.message.includes("couldn't detect a plant")) {
        setNonPlantAlert(err.message);
      }
    } finally {
      setLoadingSampleId(null);
    }
  };

  // Submit identification
  const handleSubmit = async () => {
    const activeUrl = (imageUrl || inputUrl).trim();
    if (!activeUrl) return;

    if (!activeUrl.startsWith("http://") && !activeUrl.startsWith("https://") && !activeUrl.startsWith("data:image/")) {
      setSampleError("Please enter a valid HTTP or HTTPS image link (e.g., https://example.com/plant.jpg)");
      return;
    }

    setNonPlantAlert(null);
    setSampleError(null);

    try {
      const base64 = await urlToBase64(activeUrl);
      const mime = activeUrl.endsWith(".png") ? "image/png" : "image/jpeg";

      await onIdentify({
        base64,
        mimeType: mime,
        notes,
        language,
      });
    } catch (err: any) {
      console.error("[Flora Guide] Identification error:", err);
      if (err?.message && (err.message.toLowerCase().includes("not a plant") || err.message.includes("couldn't detect"))) {
        setNonPlantAlert(err.message);
      } else {
        setSampleError(
          err?.message?.includes("Invalid image type") || err?.message?.includes("Failed to fetch")
            ? "Could not fetch image from this link. Please ensure it is a public, direct image URL."
            : err?.message || "Failed to identify plant from this image link."
        );
      }
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-6xl mx-auto space-y-6 sm:space-y-10 py-4 sm:py-6 px-3.5 sm:px-6 pb-28 sm:pb-12"
    >
      {/* Top Header */}
      <div className="text-center max-w-2xl mx-auto space-y-2 sm:space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold shadow-3xs">
          <Activity className="w-3.5 h-3.5 text-emerald-700 animate-pulse" />
          <span>Clinical Botanical Diagnostic Suite</span>
        </div>
        <h1 className="text-2xl sm:text-5xl font-heading font-bold text-stone-900 tracking-tight">
          {t("identify.title", "Identify Any Plant in Seconds")}
        </h1>
        <p className="text-xs sm:text-base text-stone-600 leading-relaxed font-sans">
          Snap a photo with your camera, upload from your gallery, or paste a plant image link for instant taxonomy and care instructions.
        </p>
      </div>

      {/* Main Specimen Identification Card */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl sm:rounded-[36px] border border-stone-200/90 dark:border-stone-800 shadow-xl p-4 sm:p-10 space-y-6 sm:space-y-8 relative overflow-hidden">
        {/* Non-Plant Detection Warning Banner */}
        {nonPlantAlert && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            id="non-plant-detection-alert"
            className="p-4 sm:p-5 bg-rose-50 border-2 border-rose-300 rounded-2xl text-rose-950 text-xs sm:text-sm flex items-start justify-between gap-4 shadow-sm relative z-10"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-rose-950 text-sm">This is not a plant</p>
                <p className="text-xs text-rose-900/90 leading-relaxed">{nonPlantAlert}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNonPlantAlert(null)}
              className="p-1.5 text-rose-800 hover:text-rose-950 hover:bg-rose-100 rounded-xl transition-colors shrink-0"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}

        {/* Sample / URL error banner */}
        {sampleError && (
          <div
            id="sample-image-error-alert"
            className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-900 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-xs relative z-10"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <p className="font-bold text-rose-950">{sampleError}</p>
            </div>
            <button
              type="button"
              onClick={() => setSampleError(null)}
              className="p-1 text-rose-700 hover:text-rose-900 hover:bg-rose-100 rounded-xl transition-colors shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Direct Camera & Photo Upload Bar */}
        <div className="space-y-3 relative z-10">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelected(e, "Camera Photo")}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => handleFileSelected(e, "Uploaded Photo")}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              id="identify-take-photo-btn"
              type="button"
              disabled={isLoading || isProcessingPhoto}
              onClick={() => cameraInputRef.current?.click()}
              className="py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>{isProcessingPhoto ? "Processing photo…" : "Take Photo"}</span>
            </button>

            <button
              id="identify-upload-photo-btn"
              type="button"
              disabled={isLoading || isProcessingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="py-3.5 px-5 rounded-2xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700 disabled:opacity-60 text-stone-800 dark:text-stone-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Upload from Device</span>
            </button>
          </div>
        </div>

        {/* Link Input Bar */}
        <div className="space-y-2 relative z-10">
          <label className="block text-xs font-bold text-stone-700 flex items-center justify-between font-sans">
            <span className="flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-emerald-700" />
              <span>Or Paste an Image Link (URL)</span>
            </span>
            <span className="text-3xs text-stone-400 font-normal">HTTP / HTTPS direct image links</span>
          </label>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative flex-1">
              <input
                type="url"
                value={inputUrl}
                onChange={(e) => {
                  setInputUrl(e.target.value);
                  if (e.target.value.trim() !== imageUrl) {
                    setImageUrl(e.target.value.trim());
                    setImageLoadError(false);
                    setSampleError(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyUrl(inputUrl);
                  }
                }}
                placeholder="https://images.unsplash.com/... or any plant photo link"
                className="w-full text-xs sm:text-sm pl-4 pr-10 py-3.5 rounded-2xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent bg-white shadow-xs font-mono"
              />
              {inputUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setInputUrl("");
                    setImageUrl("");
                    setImageLoadError(false);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-1"
                  title="Clear link"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handlePasteClipboard}
              className="px-4 py-3.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs sm:text-sm font-semibold rounded-2xl transition-colors shrink-0"
              title="Paste link from clipboard"
            >
              Paste Link
            </button>
          </div>
        </div>

        {/* Specimen Preview Container */}
        <div
          id="specimen-link-preview-frame"
          className={`relative z-10 rounded-[28px] border-2 transition-all overflow-hidden ${
            imageUrl
              ? "border-emerald-500/70 bg-stone-900/5 shadow-inner"
              : "border-dashed border-stone-300 bg-stone-50/70"
          } p-6 sm:p-10 text-center flex flex-col items-center justify-center min-h-[300px]`}
        >
          {loadingSampleId ? (
            <div className="w-full flex flex-col items-center justify-center space-y-4 py-12">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shadow-inner">
                <RefreshCw className="w-8 h-8 animate-spin text-emerald-700" />
              </div>
              <div className="space-y-1 text-center">
                <p className="text-sm font-bold text-stone-900">Loading sample specimen...</p>
                <p className="text-xs text-stone-500">Preparing optical stream for diagnostic evaluation</p>
              </div>
            </div>
          ) : imageUrl ? (
            <div className="w-full flex flex-col items-center space-y-5">
              {/* Diagnostic HUD Frame */}
              <div className="relative group max-w-md w-full h-72 sm:h-80 rounded-2xl overflow-hidden shadow-xl border-2 border-emerald-600 bg-stone-950 flex items-center justify-center">
                <img
                  src={imageUrl}
                  alt="Clinical Specimen"
                  referrerPolicy="no-referrer"
                  crossOrigin="anonymous"
                  onError={() => setImageLoadError(true)}
                  onLoad={() => setImageLoadError(false)}
                  className={`w-full h-full object-cover transition-all ${isLoading ? "brightness-90 contrast-105" : ""} ${
                    imageLoadError ? "hidden" : "block"
                  }`}
                />

                {imageLoadError && (
                  <div className="p-6 text-center text-rose-300 space-y-2">
                    <AlertCircle className="w-8 h-8 mx-auto text-rose-400" />
                    <p className="text-sm font-semibold">Unable to load image from this link</p>
                    <p className="text-xs text-rose-200/80">
                      Please ensure the URL points to a valid public image (JPG, PNG, WEBP).
                    </p>
                  </div>
                )}

                {/* Pulsing Green Scan-Line Animation */}
                {isLoading && (
                  <div className="absolute inset-x-0 h-1.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_20px_#10B981] animate-laser-scan z-30 pointer-events-none" />
                )}

                {/* HUD Corners */}
                <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-emerald-400 pointer-events-none" />
                <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-emerald-400 pointer-events-none" />
                <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-emerald-400 pointer-events-none" />
                <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-emerald-400 pointer-events-none" />

                {!isLoading && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setImageUrl("");
                      setInputUrl("");
                      setPhotoSourceLabel(null);
                    }}
                    className="absolute top-3 right-3 p-2 bg-stone-900/80 hover:bg-stone-900 text-white rounded-full transition-all shadow-lg backdrop-blur-md z-20"
                    aria-label="Remove image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {!imageLoadError && (
                  <div className="absolute bottom-3 left-3 px-3 py-1 bg-stone-950/80 text-emerald-300 text-xs font-mono rounded-lg backdrop-blur-md flex items-center gap-2 border border-emerald-500/30 z-20">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    {isLoading
                      ? "DIAGNOSTIC SCAN IN PROGRESS..."
                      : photoSourceLabel
                      ? `${photoSourceLabel.toUpperCase()} READY`
                      : "IMAGE LINK READY"}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 max-w-md">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto shadow-3xs">
                <Camera className="w-8 h-8" />
              </div>
              <p className="text-base sm:text-lg font-heading font-bold text-stone-900">
                Snap, Upload, or Paste a Link
              </p>
              <p className="text-xs text-stone-500 font-sans leading-relaxed">
                Use your phone camera or upload a photo for instant plant identification, paste a direct image URL, or pick a sample specimen below.
              </p>
            </div>
          )}
        </div>

        {/* Optional Context Notes Input */}
        <div className="space-y-2 relative z-10">
          <label className="block text-xs font-bold text-stone-700 flex items-center justify-between font-sans">
            <span className="flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-stone-400" />
              {t("identify.notesLabel", "Plant Context & Symptoms (Optional)")}
            </span>
            <span className="text-3xs text-stone-400 font-normal">e.g. indoor lighting, leaf discoloration, watering schedule</span>
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("identify.notesPlaceholder", "e.g. Indoor potted monstera, watering weekly, noticed yellow margins...")}
            className="w-full text-xs sm:text-sm px-4 py-3 rounded-2xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent bg-white shadow-xs font-sans"
          />
        </div>

        {/* Submit Clinical Identification Action Button */}
        <div className="pt-2 relative z-10">
          <button
            id="identify-plant-submit-btn"
            type="button"
            disabled={!imageUrl || isLoading}
            onClick={handleSubmit}
            className={`w-full py-4 px-6 rounded-2xl font-heading font-bold text-sm shadow-xl transition-all flex items-center justify-center gap-3 ${
              !imageUrl || isLoading
                ? "bg-stone-200 text-stone-400 cursor-not-allowed shadow-none"
                : "bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/25 active:scale-[0.99] scale-100"
            }`}
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin text-white" />
                <span>{t("identify.submitting", "Examining botanical features...")}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5 text-emerald-200" />
                <span>{t("identify.submit", "Identify Plant & View Care Guide")}</span>
              </>
            )}
          </button>

          {!isPremium && (
            <div className="flex items-center justify-center gap-2 text-xs text-stone-500 dark:text-stone-400 mt-3 tabular-nums">
              <span>
                {remaining.identify} of {limits.identify} free plant scans remaining today
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openUpgradeModal("identify")}
                className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer whitespace-nowrap"
              >
                See plans
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Loading Step Indicator */}
        {isLoading && (
          <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-5 text-center space-y-2 relative z-10">
            <div className="flex items-center justify-center gap-2 text-emerald-900 dark:text-emerald-300 font-semibold text-xs tracking-wider uppercase">
              <Sprout className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Examining Specimen</span>
            </div>
            <p className="text-xs text-stone-700 dark:text-stone-300 font-sans italic">
              {loadingMessages[loadingStep]}
            </p>
          </div>
        )}
      </div>

      {/* Quick Try Sample Specimen Links Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-heading font-bold text-stone-900">
              Sample Specimen Image Links
            </h2>
            <span className="text-xs text-stone-500 hidden sm:inline">
              Click any sample link to test clinical AI diagnosis:
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {SAMPLE_PLANTS.map((sample) => {
            const isThisLoading = loadingSampleId === sample.id;
            const isAnyLoading = Boolean(loadingSampleId);
            const isCurrentSelected = imageUrl === sample.imageUrl;

            return (
              <div
                key={sample.id}
                id={`sample-plant-${sample.id}`}
                onClick={() => handleSelectSample(sample)}
                className={`group cursor-pointer bg-white rounded-2xl border transition-all flex flex-col relative overflow-hidden shadow-xs hover:shadow-md ${
                  isCurrentSelected
                    ? "ring-2 ring-emerald-600 border-emerald-600"
                    : "border-stone-200 hover:border-emerald-500"
                } ${isThisLoading ? "bg-emerald-50/20" : ""} ${
                  isAnyLoading && !isThisLoading ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                {isThisLoading && (
                  <div className="absolute inset-0 bg-stone-950/80 backdrop-blur-xs flex flex-col items-center justify-center text-white z-20 p-2 space-y-1.5">
                    <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
                    <span className="text-xs font-bold text-emerald-200">Analyzing...</span>
                  </div>
                )}

                <div className="h-32 sm:h-36 w-full overflow-hidden bg-stone-100 relative">
                  <img
                    src={sample.imageUrl}
                    alt={sample.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 rounded-t-2xl"
                  />
                </div>
                <div className="p-3.5 flex items-center justify-between bg-white">
                  <span className="font-bold text-xs text-stone-900 truncate group-hover:text-emerald-700">
                    {sample.name}
                  </span>
                  <span className="text-3xs font-semibold text-emerald-700 shrink-0 ml-2 group-hover:underline">
                    {isThisLoading ? "Scanning..." : "Test Link →"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
};
