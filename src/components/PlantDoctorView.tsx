import React, { useState, useEffect } from "react";
import {
  Stethoscope,
  Link2,
  X,
  AlertCircle,
  Activity,
  RefreshCw,
  Sparkles,
  CheckCircle,
  CheckCircle2,
  HelpCircle,
  ImageIcon,
} from "lucide-react";
import { motion } from "framer-motion";
import { LeafDiagnosis } from "../types";
import { urlToBase64 } from "../utils/imageHelper";
import { useLanguage } from "../context/LanguageContext";
import { SAMPLE_PLANTS, SamplePlantItem } from "../data/samplePlants";

export const SAMPLE_DOCTOR_IMAGE_LINKS = [
  {
    id: "monstera-yellowing",
    name: "Monstera Yellow Halo",
    url: "https://images.unsplash.com/photo-1614594975525-e45190c55d0b?w=600&auto=format&fit=crop&q=60",
    symptom: "Yellowing leaf halo, suspected moisture & fungal stress",
  },
  {
    id: "fiddle-brown-edges",
    name: "Fiddle Leaf Brown Edges",
    url: "https://images.unsplash.com/photo-1597055181300-e3633a917c9c?w=600&auto=format&fit=crop&q=60",
    symptom: "Crispy dark edges and leaf drop from humidity shifts",
  },
  {
    id: "rose-powdery-mildew",
    name: "Powdery Mildew Coating",
    url: "https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?w=600&auto=format&fit=crop&q=60",
    symptom: "White powdery fungal coating on foliage",
  },
  {
    id: "pothos-root-rot",
    name: "Pothos Bacterial Spot",
    url: "https://images.unsplash.com/photo-1600411833196-7c1f6b1a8b90?w=600&auto=format&fit=crop&q=60",
    symptom: "Dark water-soaked lesions across leaf surface",
  },
];

interface PlantDoctorViewProps {
  initialImage?: string;
  isModal?: boolean;
  onClose?: () => void;
}

export const PlantDoctorView: React.FC<PlantDoctorViewProps> = ({
  initialImage,
  isModal = false,
  onClose,
}) => {
  const { t, language } = useLanguage();
  const [imageUrl, setImageUrl] = useState<string>(initialImage || "");
  const [inputUrl, setInputUrl] = useState<string>(initialImage || "");
  const [symptoms, setSymptoms] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [diagnosis, setDiagnosis] = useState<LeafDiagnosis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialImage) {
      setImageUrl(initialImage);
      setInputUrl(initialImage);
      setImageLoadError(false);
    }
  }, [initialImage]);

  const handleApplyUrl = (urlToSet: string, defaultSymptom?: string) => {
    const trimmed = urlToSet.trim();
    setInputUrl(trimmed);
    setImageUrl(trimmed);
    setImageLoadError(false);
    setError(null);
    setDiagnosis(null);
    if (defaultSymptom) {
      setSymptoms(defaultSymptom);
    }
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

  const handleSelectSample = async (sample: SamplePlantItem) => {
    if (isLoading || loadingSampleId) return;
    setLoadingSampleId(sample.id);
    handleApplyUrl(sample.imageUrl, `Evaluating ${sample.name} foliage health & vital signs`);
    
    // Auto-scroll to preview on mobile
    const previewEl = document.getElementById("doctor-specimen-preview");
    if (previewEl) {
      previewEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    setLoadingSampleId(null);
  };

  const handleDiagnose = async () => {
    const activeUrl = (imageUrl || inputUrl).trim();
    if (!activeUrl) {
      setError("Please provide an image link (URL) of the plant leaf or specimen.");
      return;
    }

    if (!activeUrl.startsWith("http://") && !activeUrl.startsWith("https://") && !activeUrl.startsWith("data:image/")) {
      setError("Please enter a valid HTTP or HTTPS image link (e.g. https://example.com/leaf.jpg)");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Send image URL directly to the backend proxy / diagnosis handler to avoid browser CORS fetch errors
      const res = await fetch("/api/diagnose-leaf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: activeUrl,
          imageBase64: activeUrl,
          specificSymptoms: symptoms,
          language,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze leaf pathology.");
      }

      if (data.diagnosis && data.diagnosis.isPlant === false) {
        const notPlantMsg =
          data.diagnosis.notPlantMessage ||
          "This image link does not appear to show a plant. Please provide an image link of a plant leaf or stem.";
        setError(notPlantMsg);
        setDiagnosis(null);
        return;
      }

      setDiagnosis(data.diagnosis);

      // Scroll to diagnosis result
      setTimeout(() => {
        const resultEl = document.getElementById("doctor-diagnosis-result");
        if (resultEl) {
          resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
    } catch (err: any) {
      console.warn("Diagnosis warning:", err);
      setError(
        err?.message ||
          "Could not analyze plant image from this link. Please ensure the link is publicly accessible or try one of the sample images below."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity?.toLowerCase()) {
      case "critical":
        return "bg-rose-100 text-rose-900 border-rose-300";
      case "high":
        return "bg-amber-100 text-amber-900 border-amber-300";
      case "moderate":
        return "bg-yellow-100 text-yellow-900 border-yellow-300";
      default:
        return "bg-emerald-100 text-emerald-900 border-emerald-300";
    }
  };

  return (
    <div className={`space-y-8 ${isModal ? "p-1" : "max-w-4xl mx-auto py-4 sm:py-6"}`}>
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100 shadow-xs shrink-0">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-serif font-bold text-stone-900 text-lg sm:text-2xl">
              {t("doctor.title", "Plant Doctor & Health Clinic")}
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 font-sans mt-0.5">
              Examine foliage, diagnose pathogens, nutrient deficiencies & recovery remedies using image links or sample specimens.
            </p>
          </div>
        </div>

        {isModal && onClose && (
          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-2xl transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Main Diagnostic Input Card */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 shadow-xs space-y-6">
        {/* Link Input Bar */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-stone-700 flex items-center justify-between font-sans">
            <span className="flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-rose-600" />
              <span>Plant Specimen Image Link (URL Only)</span>
            </span>
            <span className="text-3xs text-stone-400 font-normal">Direct public image link (JPG, PNG, WEBP)</span>
          </label>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="url"
                value={inputUrl}
                onChange={(e) => {
                  setInputUrl(e.target.value);
                  if (e.target.value.trim() !== imageUrl) {
                    setImageUrl(e.target.value.trim());
                    setImageLoadError(false);
                    setError(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyUrl(inputUrl);
                  }
                }}
                placeholder="Paste direct plant photo URL (e.g. https://images.unsplash.com/...)"
                className="w-full text-xs sm:text-sm pl-4 pr-10 py-3.5 rounded-2xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 bg-white font-mono shadow-xs"
              />
              {inputUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setInputUrl("");
                    setImageUrl("");
                    setImageLoadError(false);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
                  title="Clear link"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handlePasteClipboard}
              className="px-4 py-3.5 rounded-2xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold shrink-0 transition-colors cursor-pointer"
              title="Paste link from clipboard"
            >
              Paste Link
            </button>
          </div>
        </div>

        {/* Specimen Preview HUD Frame */}
        <div
          id="doctor-specimen-preview"
          className={`relative rounded-3xl border-2 transition-all overflow-hidden ${
            imageUrl
              ? "border-rose-500/70 bg-stone-900/5 shadow-inner"
              : "border-dashed border-stone-300 bg-stone-50/70"
          } p-6 sm:p-8 text-center flex flex-col items-center justify-center min-h-[260px]`}
        >
          {imageUrl ? (
            <div className="w-full flex flex-col items-center space-y-4">
              <div className="relative group max-w-md w-full h-64 sm:h-72 rounded-2xl overflow-hidden shadow-xl border-2 border-rose-600 bg-stone-950 flex items-center justify-center">
                <img
                  src={imageUrl}
                  alt="Clinical Specimen Preview"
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
                      Please ensure the URL points to a valid public image or choose a sample image below.
                    </p>
                  </div>
                )}

                {/* Laser scan line when diagnosing */}
                {isLoading && (
                  <div className="absolute inset-x-0 h-1.5 bg-gradient-to-r from-transparent via-rose-400 to-transparent shadow-[0_0_20px_#F43F5E] animate-laser-scan z-30 pointer-events-none" />
                )}

                {/* Corner HUD markers */}
                <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-rose-400 pointer-events-none" />
                <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-rose-400 pointer-events-none" />
                <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-rose-400 pointer-events-none" />
                <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-rose-400 pointer-events-none" />

                {!isLoading && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl("");
                      setInputUrl("");
                    }}
                    className="absolute top-3 right-3 p-2 bg-stone-900/80 hover:bg-stone-900 text-white rounded-full transition-all shadow-lg backdrop-blur-md z-20 cursor-pointer"
                    aria-label="Remove image link"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {!imageLoadError && (
                  <div className="absolute bottom-3 left-3 px-3 py-1 bg-stone-950/80 text-rose-300 text-xs font-mono rounded-lg backdrop-blur-md flex items-center gap-2 border border-rose-500/30 z-20">
                    <CheckCircle2 className="w-3.5 h-3.5 text-rose-400" />
                    {isLoading ? "PATHOLOGY EVALUATION IN PROGRESS..." : "SPECIMEN LOADED"}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 max-w-md py-4">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto shadow-inner">
                <Link2 className="w-7 h-7" />
              </div>
              <p className="text-base font-serif font-bold text-stone-900">
                Accepts Image Links (URL) Only
              </p>
              <p className="text-xs text-stone-500 font-sans leading-relaxed">
                Paste any plant leaf link in the box above, or choose any of the <strong>sample images from Identify Plants</strong> below to test instant clinical diagnosis!
              </p>
            </div>
          )}
        </div>

        {/* Symptoms Context */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-stone-700 flex items-center justify-between font-sans">
            <span className="flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-stone-400" />
              <span>{t("doctor.symptomsLabel", "Observed Symptoms & Environment (Optional)")}</span>
            </span>
            <span className="text-3xs text-stone-400 font-normal">e.g. yellowing tips, soft stems, indoor humidity</span>
          </label>
          <input
            type="text"
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder={t(
              "doctor.symptomsPlaceholder",
              "e.g. Yellow lower leaves, crispy brown edges, damp potting soil..."
            )}
            className="w-full text-xs sm:text-sm px-4 py-3 rounded-2xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 bg-white shadow-xs font-sans"
          />
        </div>

        {/* Error notification */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Diagnose Action Button */}
        <button
          id="doctor-diagnose-submit-btn"
          type="button"
          disabled={!imageUrl || isLoading}
          onClick={handleDiagnose}
          className={`w-full py-4 px-6 rounded-2xl font-serif font-bold text-sm shadow-xl transition-all flex items-center justify-center gap-3 cursor-pointer ${
            !imageUrl || isLoading
              ? "bg-stone-200 text-stone-400 cursor-not-allowed shadow-none"
              : "bg-rose-700 hover:bg-rose-800 text-white shadow-rose-900/25 active:scale-[0.99]"
          }`}
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-5 h-5 animate-spin text-rose-200" />
              <span>{t("doctor.diagnosing", "Examining Leaf Pathology...")}</span>
            </>
          ) : (
            <>
              <Stethoscope className="w-5 h-5 text-rose-200" />
              <span>{t("doctor.diagnoseBtn", "Run Clinical Leaf Diagnosis")}</span>
            </>
          )}
        </button>
      </div>

      {/* SAMPLE SPECIMEN IMAGE LINKS FROM IDENTIFY PLANTS (Prominent Visual Grid) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-serif font-bold text-stone-900">
                Sample Images from Identify Plants
              </h2>
              <p className="text-xs text-stone-500">
                Click any specimen below to load its image link into Plant Doctor for clinical health evaluation:
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {SAMPLE_PLANTS.map((sample) => {
            const isCurrentSelected = imageUrl === sample.imageUrl;

            return (
              <div
                key={sample.id}
                id={`doctor-sample-${sample.id}`}
                onClick={() => handleSelectSample(sample)}
                className={`group cursor-pointer bg-white rounded-2xl border transition-all flex flex-col relative overflow-hidden shadow-xs hover:shadow-md ${
                  isCurrentSelected
                    ? "ring-2 ring-emerald-600 border-emerald-600"
                    : "border-stone-200 hover:border-emerald-500"
                }`}
              >
                <div className="h-32 sm:h-36 w-full overflow-hidden bg-stone-100 relative">
                  <img
                    src={sample.imageUrl}
                    alt={sample.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 rounded-t-2xl"
                  />
                  {isCurrentSelected && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-3xs font-bold flex items-center gap-1 shadow-sm">
                      <CheckCircle className="w-3 h-3" /> Selected
                    </div>
                  )}
                </div>
                <div className="p-3.5 flex items-center justify-between bg-white">
                  <span className="font-bold text-xs text-stone-900 truncate group-hover:text-emerald-700">
                    {sample.name}
                  </span>
                  <span className="text-3xs font-semibold text-emerald-700 shrink-0 ml-2 group-hover:underline">
                    Load in Doctor →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SICK LEAF PATHOLOGY SPECIMENS (Targeted Disease Testing) */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-rose-600" />
          </div>
          <div>
            <h2 className="text-base font-serif font-bold text-stone-900">
              Diseased Leaf Pathology Test Specimens
            </h2>
            <p className="text-xs text-stone-500">
              Pre-selected samples with known leaf disorders, fungal infections, and moisture stress:
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {SAMPLE_DOCTOR_IMAGE_LINKS.map((sample) => {
            const isCurrentSelected = imageUrl === sample.url;

            return (
              <div
                key={sample.id}
                onClick={() => handleApplyUrl(sample.url, sample.symptom)}
                className={`group cursor-pointer bg-white rounded-2xl border p-3.5 transition-all flex items-center gap-3.5 shadow-xs hover:shadow-md cursor-pointer ${
                  isCurrentSelected
                    ? "ring-2 ring-rose-500 border-rose-500 bg-rose-50/20"
                    : "border-stone-200 hover:border-rose-400"
                }`}
              >
                <img
                  src={sample.url}
                  alt={sample.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover shrink-0 shadow-2xs group-hover:scale-105 transition-transform"
                />
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-stone-900 truncate group-hover:text-rose-700">
                      {sample.name}
                    </span>
                    <span className="text-3xs text-rose-600 font-semibold shrink-0">Test Leaf →</span>
                  </div>
                  <p className="text-3xs text-stone-500 line-clamp-2 leading-relaxed">
                    {sample.symptom}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clinical Diagnosis Results Card */}
      {diagnosis && (
        <motion.div
          id="doctor-diagnosis-result"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 shadow-md space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-100 gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-lg">
                  {t("doctor.resultTitle", "Clinical Leaf Diagnosis Result")}
                </h3>
                <p className="text-xs text-stone-500 font-sans">
                  Pathology evaluation generated from optical specimen
                </p>
              </div>
            </div>
            <span
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border self-start sm:self-auto ${getSeverityBadge(
                diagnosis.severity
              )}`}
            >
              {t("doctor.severity", "Severity:")} {diagnosis.severity}
            </span>
          </div>

          <div className="space-y-5 text-xs sm:text-sm">
            {/* Primary Cause */}
            <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200/80 space-y-1">
              <span className="font-bold text-stone-900 block text-xs tracking-wider uppercase text-rose-800">
                {t("doctor.primaryCause", "Primary Root Cause & Diagnosis:")}
              </span>
              <p className="text-stone-800 font-sans leading-relaxed text-sm sm:text-base font-semibold">
                {diagnosis.primaryCause}
              </p>
            </div>

            {/* Affected Parts */}
            {diagnosis.affectedParts && diagnosis.affectedParts.length > 0 && (
              <div className="space-y-1.5">
                <span className="font-bold text-stone-700 block text-xs">
                  {t("doctor.affectedParts", "Affected Botanical Structures:")}
                </span>
                <div className="flex flex-wrap gap-2">
                  {diagnosis.affectedParts.map((part, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-xl bg-stone-100 border border-stone-200 text-stone-700 text-xs font-medium"
                    >
                      {part}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Step-by-Step Treatment & Recovery Protocol */}
            {diagnosis.treatmentPlan && diagnosis.treatmentPlan.length > 0 && (
              <div className="space-y-3 pt-2">
                <span className="font-serif font-bold text-stone-900 block text-base">
                  {t("doctor.treatmentProtocol", "Step-by-Step Recovery & Treatment Protocol:")}
                </span>
                <div className="space-y-2.5">
                  {diagnosis.treatmentPlan.map((step) => (
                    <div
                      key={step.step}
                      className="bg-stone-50 p-4 rounded-2xl border border-stone-200/80 space-y-1"
                    >
                      <div className="flex items-center gap-2.5 font-bold text-emerald-900 text-xs sm:text-sm">
                        <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs shrink-0">
                          {step.step}
                        </span>
                        <span>{step.title}</span>
                      </div>
                      <p className="text-stone-600 text-xs sm:text-sm pl-8.5 font-sans leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Prognosis */}
            {diagnosis.prognosis && (
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs sm:text-sm gap-2">
                <div className="text-emerald-950 font-sans">
                  <strong>{t("doctor.prognosis", "Prognosis:")}</strong> {diagnosis.prognosis}
                </div>
                {diagnosis.estimatedRecoveryTime && (
                  <span className="font-mono font-bold text-emerald-800 bg-white px-3 py-1 rounded-xl border border-emerald-200 shrink-0 self-start sm:self-auto">
                    Est: {diagnosis.estimatedRecoveryTime}
                  </span>
                )}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
};
