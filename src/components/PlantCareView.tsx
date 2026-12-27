import React, { useState, useEffect } from "react";
import {
  Sun,
  Droplets,
  Layers,
  Thermometer,
  FlaskConical,
  BookOpen,
  ShieldAlert,
  ShieldCheck,
  CheckSquare,
  Square,
  AlertTriangle,
  Scissors,
  Share2,
  BookmarkPlus,
  MessageSquare,
  Stethoscope,
  Info,
  Calendar,
  Calculator,
  ChevronDown,
  ChevronUp,
  Heart,
  Check,
  Download,
  MapPin,
  CloudSun,
  Loader2,
  Search,
  CloudRain,
  AlertCircle,
  Volume2,
  VolumeX,
  Shuffle,
  Sparkles,
  Image as ImageIcon,
} from "lucide-react";
import { PlantData, PlantPersonality, WeatherData } from "../types";
import { generatePlantCarePdf } from "../utils/pdfGenerator";
import { useLanguage } from "../context/LanguageContext";
import { fetchLiveWeather, parsePlantTemperatureRange } from "../utils/weatherHelper";
import { speakBotanicalText, stopSpeaking, isVoiceEnabled, setVoiceEnabled, VoiceGender } from "../utils/speechVoice";
import {
  generatePlantName,
  generatePlantPersonality,
  PLANT_ROOMS,
} from "../utils/plantFun";

interface PlantCareViewProps {
  plant: PlantData;
  imageUrl: string;
  onSaveToGarden: (
    nickname: string,
    wateringInterval: number,
    extras?: { room: string; personality: PlantPersonality }
  ) => void;
  isSaved: boolean;
  onOpenChatWithPlant: () => void;
  onOpenDoctorWithPlant: () => void;
  onOpenCalculator: () => void;
  onOpenReportCard?: (personality: PlantPersonality, nickname: string, room: string) => void;
}

export const PlantCareView: React.FC<PlantCareViewProps> = ({
  plant,
  imageUrl,
  onSaveToGarden,
  isSaved,
  onOpenChatWithPlant,
  onOpenDoctorWithPlant,
  onOpenCalculator,
  onOpenReportCard,
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<"care" | "problems" | "propagation" | "checklist">("care");
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [nickname, setNickname] = useState(plant.commonName || "My Green Friend");
  const [intervalDays, setIntervalDays] = useState<number>(7);
  const [selectedRoom, setSelectedRoom] = useState<string>("Living Room");
  const [nameSeed, setNameSeed] = useState<number>(0);
  const [personalitySeed, setPersonalitySeed] = useState<number>(0);
  const [personality, setPersonality] = useState<PlantPersonality>(() =>
    generatePlantPersonality(plant, 0)
  );
  const [checkedTasks, setCheckedTasks] = useState<Record<number, boolean>>({});
  const [expandedProblem, setExpandedProblem] = useState<number | null>(0);
  const [copiedSuccess, setCopiedSuccess] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  useEffect(() => {
    setNickname(plant.commonName || "My Green Friend");
    setPersonality(generatePlantPersonality(plant, 0));
    setNameSeed(0);
    setPersonalitySeed(0);
  }, [plant.commonName, plant.scientificName]);

  const handleShuffleName = () => {
    const next = nameSeed + 1;
    setNameSeed(next);
    setNickname(generatePlantName(plant, next));
  };

  const handleShufflePersonality = () => {
    const next = personalitySeed + 1;
    setPersonalitySeed(next);
    setPersonality(generatePlantPersonality(plant, next));
  };
  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => isVoiceEnabled());
  const [isSpeakingCare, setIsSpeakingCare] = useState(false);
  const [speechGender, setSpeechGender] = useState<VoiceGender>(() => {
    try {
      return localStorage.getItem("floraguide_voice_preference") === "male" ? "male" : "female";
    } catch {
      return "female";
    }
  });

  useEffect(() => {
    const handleVoiceSync = (e: any) => {
      if (typeof e.detail?.enabled === "boolean") {
        setVoiceEnabledState(e.detail.enabled);
        if (!e.detail.enabled) {
          setIsSpeakingCare(false);
        }
      }
    };
    window.addEventListener("floraguide_voice_toggled", handleVoiceSync);
    return () => window.removeEventListener("floraguide_voice_toggled", handleVoiceSync);
  }, []);

  const handleToggleSpeech = () => {
    if (isSpeakingCare) {
      stopSpeaking();
      setIsSpeakingCare(false);
    } else {
      if (!isVoiceEnabled()) {
        setVoiceEnabled(true);
        setVoiceEnabledState(true);
      }
      const summaryText = `${plant.commonName}, scientifically named ${plant.scientificName}. Light requirement: ${plant.careInstructions?.light?.level || "indirect light"}. Watering recommendation: ${plant.careInstructions?.watering?.frequency || "water when soil is dry"}. Soil type: ${plant.careInstructions?.soil?.idealSoilMix || "well draining soil"}. Toxicity note: ${plant.toxicity?.toxicToCats ? "Toxic to cats" : "Safe for cats"} and ${plant.toxicity?.toxicToDogs ? "Toxic to dogs" : "Safe for dogs"}.`;
      setIsSpeakingCare(true);
      const success = speakBotanicalText(
        summaryText,
        speechGender,
        () => setIsSpeakingCare(false),
        () => setIsSpeakingCare(false)
      );
      if (!success) {
        setIsSpeakingCare(false);
      }
    }
  };

  const handleVoiceToggle = () => {
    const nextGender: VoiceGender = speechGender === "female" ? "male" : "female";
    setSpeechGender(nextGender);
    try {
      localStorage.setItem("floraguide_voice_preference", nextGender);
    } catch {}
    if (isSpeakingCare) {
      stopSpeaking();
      setIsSpeakingCare(false);
    }
  };

  // Weather & Local Conditions state
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [isLoadingWeather, setIsLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [cityInput, setCityInput] = useState("");

  const handleDownloadPdf = () => {
    try {
      setIsDownloadingPdf(true);
      generatePlantCarePdf(plant, imageUrl);
    } catch (err) {
      console.error("PDF generation failed:", err);
    } finally {
      setTimeout(() => setIsDownloadingPdf(false), 1000);
    }
  };

  // Weather Geolocation
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setWeatherError("Geolocation is not supported by your browser.");
      return;
    }

    setIsLoadingWeather(true);
    setWeatherError(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const data = await fetchLiveWeather({ lat: latitude, lon: longitude });
          setWeather(data);
        } catch (err: any) {
          console.warn("Weather fetch error by coords:", err);
          setWeatherError(err?.message || "Could not retrieve weather for your location.");
        } finally {
          setIsLoadingWeather(false);
        }
      },
      (geoError) => {
        console.warn("Geolocation permission error:", geoError);
        setIsLoadingWeather(false);
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setWeatherError("Location permission denied. Use manual city search.");
        } else {
          setWeatherError("Unable to acquire location. Please try manual city search.");
        }
      },
      { timeout: 10000, enableHighAccuracy: false }
    );
  };

  // Weather City Search
  const handleSearchCity = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cityInput.trim()) return;

    setIsLoadingWeather(true);
    setWeatherError(null);

    try {
      const data = await fetchLiveWeather({ city: cityInput.trim() });
      setWeather(data);
      setCityInput("");
    } catch (err: any) {
      console.warn("Weather fetch error by city:", err);
      setWeatherError(err?.message || `Could not find weather data for "${cityInput}".`);
    } finally {
      setIsLoadingWeather(false);
    }
  };

  // Temperature compatibility calculation
  const parsedRange = parsePlantTemperatureRange(
    plant.careInstructions?.humidityAndTemperature?.idealTemp,
    plant.careInstructions?.humidityAndTemperature?.minTemp
  );

  const currentTempC = weather?.current?.temperature ?? null;
  const isTooCold = currentTempC !== null && currentTempC < parsedRange.minC;
  const isTooHot = currentTempC !== null && currentTempC > parsedRange.maxC;
  const isTempUnsafe = isTooCold || isTooHot;

  // Toggle checklist item
  const toggleTask = (index: number) => {
    setCheckedTasks((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  // Export / Copy Care Guide
  const handleCopyGuide = async () => {
    const text = `🌿 ${plant.commonName} (${plant.scientificName}) Care Guide
Family: ${plant.family}
Difficulty: ${plant.difficultyLevel}

☀️ Light: ${plant.careInstructions?.light?.level} (${plant.careInstructions?.light?.hoursPerDay})
💧 Water: ${plant.careInstructions?.watering?.frequency}
🪴 Soil: ${plant.careInstructions?.soil?.idealSoilMix}
🌡️ Temp & Humidity: ${plant.careInstructions?.humidityAndTemperature?.idealTemp} | ${plant.careInstructions?.humidityAndTemperature?.humidityRange}
🧪 Fertilizer: ${plant.careInstructions?.fertilizing?.frequency}

🐾 Toxicity: Cats: ${plant.toxicity?.toxicToCats ? "Toxic ⚠️" : "Safe ✅"} | Dogs: ${plant.toxicity?.toxicToDogs ? "Toxic ⚠️" : "Safe ✅"}
Trivia: ${plant.botanicalTrivia || "Enjoy growing this beautiful species!"}`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `FloraGuide · ${plant.commonName}`,
          text,
          url: window.location.href,
        });
        setCopiedSuccess(true);
        setTimeout(() => setCopiedSuccess(false), 2000);
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSuccess(true);
      setTimeout(() => setCopiedSuccess(false), 2000);
    } catch {}
  };

  const handleSaveConfirm = () => {
    onSaveToGarden(nickname, intervalDays, {
      room: selectedRoom,
      personality,
    });
    setShowSaveModal(false);
  };

  const getHealthBadge = (status: string) => {
    const s = status?.toLowerCase() || "";
    if (s.includes("healthy")) {
      return {
        label: "Vigorous & Healthy",
        color: "bg-emerald-100 text-emerald-800 border-emerald-300",
        icon: ShieldCheck,
      };
    } else if (s.includes("mild") || s.includes("attention")) {
      return {
        label: status || "Needs Attention",
        color: "bg-amber-100 text-amber-800 border-amber-300",
        icon: AlertTriangle,
      };
    } else {
      return {
        label: status || "Distress Detected",
        color: "bg-rose-100 text-rose-800 border-rose-300",
        icon: ShieldAlert,
      };
    }
  };

  const healthBadgeInfo = getHealthBadge(plant.healthAssessment?.status);

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 py-4 sm:py-6 px-3.5 sm:px-6 pb-28 sm:pb-12">
      {/* Top Hero Banner */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-0">
          {/* Plant Photo */}
          <div className="md:col-span-5 h-72 md:h-auto relative bg-stone-100">
            <img
              src={imageUrl}
              alt={plant.commonName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-stone-900/80 text-white backdrop-blur-xs shadow-xs">
                {plant.plantType || "Houseplant"}
              </span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-600/90 text-white backdrop-blur-xs shadow-xs">
                {plant.difficultyLevel}
              </span>
            </div>
            <div className="absolute bottom-3 left-3 right-3 bg-white/90 backdrop-blur-md rounded-xl p-2.5 border border-white/40 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-3xs text-stone-500 font-medium uppercase tracking-wider block">
                  Identification Match
                </span>
                <div className="flex items-center gap-2">
                  <div className="w-20 bg-stone-200 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-emerald-600 h-2 rounded-full"
                      style={{ width: `${Math.min(100, plant.confidenceScore || 90)}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-emerald-800">{plant.confidenceScore}%</span>
                </div>
              </div>
              <span className="text-3xs text-stone-600 text-right max-w-[140px] truncate">
                {plant.confidenceSummary || "Taxonomically confirmed"}
              </span>
            </div>
          </div>

          {/* Plant Details & Primary Meta */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 leading-tight">
                    {plant.commonName}
                  </h1>
                  <p className="text-sm sm:text-base italic text-emerald-800 font-medium">
                    {plant.scientificName}
                  </p>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 ${healthBadgeInfo.color}`}>
                  <healthBadgeInfo.icon className="w-3.5 h-3.5" />
                  <span>{healthBadgeInfo.label}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-stone-600">
                <span className="px-2.5 py-1 rounded-md bg-stone-100 font-medium">
                  Family: <strong className="text-stone-800">{plant.family}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-md bg-stone-100 font-medium">
                  Growth: <strong className="text-stone-800">{plant.growthRate}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-md bg-stone-100 font-medium">
                  Max Size: <strong className="text-stone-800">{plant.maxSize}</strong>
                </span>
              </div>

              {plant.alternateNames && plant.alternateNames.length > 0 && (
                <p className="text-xs text-stone-500">
                  Also known as: <span className="text-stone-700">{plant.alternateNames.join(", ")}</span>
                </p>
              )}

              {/* Toxicity Badges */}
              <div className="pt-2 border-t border-stone-100">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-stone-700">Toxicity Status:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span
                    className={`text-2xs font-semibold px-2.5 py-1 rounded-full border ${
                      plant.toxicity?.toxicToCats
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    🐱 Cats: {plant.toxicity?.toxicToCats ? "Toxic" : "Pet Safe"}
                  </span>
                  <span
                    className={`text-2xs font-semibold px-2.5 py-1 rounded-full border ${
                      plant.toxicity?.toxicToDogs
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    🐶 Dogs: {plant.toxicity?.toxicToDogs ? "Toxic" : "Pet Safe"}
                  </span>
                  <span
                    className={`text-2xs font-semibold px-2.5 py-1 rounded-full border ${
                      plant.toxicity?.toxicToHumans
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    👤 Humans: {plant.toxicity?.toxicToHumans ? "Mild Irritant" : "Non-Toxic"}
                  </span>
                </div>
                {plant.toxicity?.details && (
                  <p className="text-3xs text-stone-500 mt-1.5 leading-normal">
                    {plant.toxicity.details}
                  </p>
                )}
                {(plant.safetyNote || plant.edibilityWarning || plant.confidenceScore < 85) && (
                  <div
                    className={`mt-2 p-2.5 rounded-xl border text-3xs leading-relaxed space-y-1 ${
                      plant.confidenceScore < 85
                        ? "bg-amber-50 border-amber-300 text-amber-950"
                        : "bg-stone-50 border-stone-200 text-stone-700"
                    }`}
                  >
                    <p>
                      <strong>Pets &amp; Children:</strong>{" "}
                      {plant.safetyNote ||
                        "Confirm exact species identity with a vet, pediatrician, or poison-control resource before allowing pets or young children near this plant."}
                    </p>
                    <p>
                      <strong>Edibility:</strong>{" "}
                      {plant.edibilityWarning ||
                        "Never consume any plant based on photo identification alone."}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap gap-2.5 pt-4 border-t border-stone-100">
              <button
                id="save-to-garden-btn"
                onClick={() => setShowSaveModal(true)}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  isSaved
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                }`}
              >
                {isSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Saved in My Garden</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Save to My Garden</span>
                  </>
                )}
              </button>

              <button
                id="ask-ai-botanist-btn"
                onClick={onOpenChatWithPlant}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 transition-colors flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                <span>Ask AI About This Plant</span>
              </button>

              <button
                id="open-watering-calculator-btn"
                onClick={onOpenCalculator}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors flex items-center gap-1.5"
              >
                <Calculator className="w-3.5 h-3.5 text-teal-700" />
                <span>Watering Calculator</span>
              </button>

              <button
                id="download-care-guide-pdf-btn"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors flex items-center gap-1.5 shadow-xs"
                title="Download Comprehensive Care Manual as PDF"
              >
                <Download className={`w-3.5 h-3.5 text-emerald-700 ${isDownloadingPdf ? "animate-bounce" : ""}`} />
                <span>{isDownloadingPdf ? "Generating PDF..." : "Download Care Guide (PDF)"}</span>
              </button>

              <button
                id="copy-care-guide-btn"
                onClick={handleCopyGuide}
                className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Share Care Guide or Copy to Clipboard"
              >
                {copiedSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Shared / Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-teal-700" />
                    <span>Share Guide</span>
                  </>
                )}
              </button>

              {onOpenReportCard && (
                <button
                  type="button"
                  id="open-report-card-btn"
                  onClick={() => onOpenReportCard(personality, nickname, selectedRoom)}
                  className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Create a shareable image card for Instagram or TikTok"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-amber-700" />
                  <span>Report Card</span>
                </button>
              )}

              {/* Spoken Botanist Voice Button (Female & Male Voice) */}
              <div className="flex items-center gap-1 bg-teal-50/70 border border-teal-200/80 rounded-xl p-0.5">
                <button
                  type="button"
                  id="listen-care-guide-btn"
                  onClick={handleToggleSpeech}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSpeakingCare
                      ? "bg-teal-800 text-white shadow-xs"
                      : "text-teal-900 hover:bg-teal-100/80"
                  }`}
                  title="Read care instructions out loud"
                >
                  {isSpeakingCare ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-teal-200 animate-pulse" />
                      <span>Stop Voice</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-teal-700" />
                      <span>Listen Aloud</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleVoiceToggle}
                  className="px-2 py-2 rounded-lg text-2xs font-bold text-teal-800 hover:bg-teal-100/80 transition-colors cursor-pointer border-l border-teal-200/60"
                  title="Switch between Eleanor (Female) and Julian (Male) voice"
                >
                  {speechGender === "female" ? "🌸 Eleanor" : "🌿 Julian"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Local Conditions & Climate Safety Panel (Requirement 3) */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
              <CloudSun className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-stone-900 text-base">
                Local Conditions & Plant Climate Safety
              </h2>
              <p className="text-2xs text-stone-500">
                Live microclimate comparison with {plant.commonName}'s tolerance thresholds
              </p>
            </div>
          </div>

          {/* Quick Location Fetchers */}
          <div className="flex items-center gap-2">
            <button
              id="local-conditions-use-location-btn"
              type="button"
              onClick={handleUseMyLocation}
              disabled={isLoadingWeather}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-2xs transition-colors flex items-center gap-1.5 shrink-0"
            >
              {isLoadingWeather ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Locating...</span>
                </>
              ) : (
                <>
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Use my location</span>
                </>
              )}
            </button>

            <form onSubmit={handleSearchCity} className="flex gap-1">
              <input
                id="local-conditions-city-input"
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="City (e.g. Austin)"
                className="w-32 sm:w-40 px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoadingWeather || !cityInput.trim()}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-stone-200 hover:bg-stone-300 disabled:opacity-40 text-stone-700 transition-colors"
                title="Search City"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Graceful Weather Error State */}
        {weatherError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{weatherError}</span>
          </div>
        )}

        {/* Unsafe Temperature Warning Alert (Requirement 3: High-visibility Alert) */}
        {weather && isTempUnsafe && (
          <div
            id="unsafe-weather-warning-card"
            className="bg-rose-50 border-2 border-rose-500/80 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2.5"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <span className="text-3xs uppercase tracking-wider font-bold text-rose-800 block">
                  Climate Tolerance Alert
                </span>
                <h3 className="font-serif font-bold text-rose-950 text-sm sm:text-base">
                  Warning: Current outdoor conditions are unsafe for this plant. Move it to a protected area.
                </h3>
              </div>
            </div>

            <div className="bg-white/80 rounded-xl p-3 border border-rose-200 text-xs text-rose-900 space-y-1">
              <p>
                Current local temperature in <strong>{weather.location.name}</strong> is{" "}
                <strong className="text-rose-700">
                  {weather.current.temperature}°C ({Math.round((weather.current.temperature * 9) / 5 + 32)}°F)
                </strong>
                , which violates {plant.commonName}'s safe range of{" "}
                <strong>
                  {parsedRange.minC}°C - {parsedRange.maxC}°C ({parsedRange.minF}°F - {parsedRange.maxF}°F)
                </strong>
                .
              </p>
              <p className="text-2xs text-rose-800">
                {isTooCold
                  ? `🥶 Threat: Risk of cell freezing, root shutdown, and severe cold shock (current temp is ${Math.round((parsedRange.minC - (weather.current.temperature ?? 0)) * 10) / 10}°C below safe minimum).`
                  : `🔥 Threat: Risk of heat scorch, rapid dehydration, and leaf desiccation (current temp is ${Math.round(((weather.current.temperature ?? 0) - parsedRange.maxC) * 10) / 10}°C above safe maximum).`}
              </p>
            </div>
          </div>
        )}

        {/* Safe Temperature Confirmation when conditions are optimal */}
        {weather && !isTempUnsafe && (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="text-xs text-emerald-950">
              <span className="font-bold block">Conditions are within safe tolerance!</span>
              <span>
                Current temperature in {weather.location.name} ({weather.current.temperature}°C) is comfortable for {plant.commonName} (ideal range: {parsedRange.minC}°C - {parsedRange.maxC}°C).
              </span>
            </div>
          </div>
        )}

        {/* Live Weather Metrics Grid */}
        {weather ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <div className="flex items-center justify-between text-2xs text-stone-500 mb-1">
                <span>Local Temperature</span>
                <Thermometer className="w-3.5 h-3.5 text-teal-600" />
              </div>
              <div className="text-lg font-bold text-stone-900">
                {weather.current.temperature}°C
              </div>
              <span className="text-3xs text-stone-500 block">
                {Math.round((weather.current.temperature * 9) / 5 + 32)}°F • {weather.current.weatherDescription}
              </span>
            </div>

            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <div className="flex items-center justify-between text-2xs text-stone-500 mb-1">
                <span>Local Humidity</span>
                <Droplets className="w-3.5 h-3.5 text-teal-600" />
              </div>
              <div className="text-lg font-bold text-stone-900">
                {weather.current.humidity}%
              </div>
              <span className="text-3xs text-stone-500 block">
                Plant target: {plant.careInstructions?.humidityAndTemperature?.humidityRange || "40-60%"}
              </span>
            </div>

            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <div className="flex items-center justify-between text-2xs text-stone-500 mb-1">
                <span>Species Minimum</span>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="text-lg font-bold text-stone-900">
                {parsedRange.minC}°C
              </div>
              <span className="text-3xs text-stone-500 block">
                {parsedRange.minF}°F safe threshold
              </span>
            </div>

            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <div className="flex items-center justify-between text-2xs text-stone-500 mb-1">
                <span>Species Ideal Range</span>
                <Sun className="w-3.5 h-3.5 text-amber-600" />
              </div>
              <div className="text-sm font-bold text-stone-900 truncate">
                {parsedRange.minC}° - {parsedRange.maxC}°C
              </div>
              <span className="text-3xs text-stone-500 block truncate">
                {parsedRange.minF}° - {parsedRange.maxF}°F
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-teal-50/40 rounded-xl p-3.5 border border-teal-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-stone-700">
              <CloudSun className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                Click <strong>"Use my location"</strong> or type your city above to check live temperature safety and watering forecasts.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Visual Health Assessment Alert Box */}
      {plant.healthAssessment && (
        <div className="bg-emerald-50/50 border border-emerald-200/80 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-emerald-700" />
              <h2 className="font-serif font-bold text-emerald-950 text-sm">
                Botanical Leaf Health Examination
              </h2>
            </div>
            <button
              onClick={onOpenDoctorWithPlant}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 hover:underline"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Run Emergency Leaf Checkup →
            </button>
          </div>

          <p className="text-xs text-stone-700 leading-relaxed">
            {plant.healthAssessment.leafCondition}
          </p>

          {plant.healthAssessment.visibleIssues && plant.healthAssessment.visibleIssues.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {plant.healthAssessment.visibleIssues.map((issue, idx) => (
                <span
                  key={idx}
                  className="text-2xs font-medium px-2.5 py-1 rounded-md bg-white border border-emerald-200 text-stone-700 flex items-center gap-1"
                >
                  <Info className="w-3 h-3 text-emerald-600" />
                  {issue}
                </span>
              ))}
            </div>
          )}

          {plant.healthAssessment.recoverySteps && plant.healthAssessment.recoverySteps.length > 0 && (
            <div className="bg-white/80 rounded-xl p-3 border border-emerald-100 space-y-1">
              <span className="text-3xs font-bold text-emerald-900 uppercase tracking-wider block">
                Immediate Action Steps:
              </span>
              <ul className="text-xs text-stone-700 list-disc list-inside space-y-0.5">
                {plant.healthAssessment.recoverySteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Tabs Navigation for Detailed Care - Spacious and relaxed */}
      <div className="border-b border-stone-200 dark:border-stone-800 flex items-center gap-2 sm:gap-3 overflow-x-auto no-scrollbar scroll-smooth py-2 px-1">
        <button
          onClick={() => setActiveTab("care")}
          className={`px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "care"
              ? "border-emerald-600 text-emerald-800 bg-white shadow-2xs"
              : "border-transparent text-stone-500 hover:text-stone-800 hover:bg-stone-50"
          }`}
        >
          <Droplets className="w-4 h-4 text-teal-600" />
          <span>Core Care Requirements</span>
        </button>

        <button
          onClick={() => setActiveTab("propagation")}
          className={`px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "propagation"
              ? "border-emerald-600 text-emerald-800 bg-white shadow-2xs"
              : "border-transparent text-stone-500 hover:text-stone-800 hover:bg-stone-50"
          }`}
        >
          <Scissors className="w-4 h-4 text-emerald-600" />
          <span>Propagation & Repotting</span>
        </button>

        <button
          onClick={() => setActiveTab("problems")}
          className={`px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "problems"
              ? "border-emerald-600 text-emerald-800 bg-white shadow-2xs"
              : "border-transparent text-stone-500 hover:text-stone-800 hover:bg-stone-50"
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>Common Problems & Fixes</span>
        </button>

        <button
          onClick={() => setActiveTab("checklist")}
          className={`px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "checklist"
              ? "border-emerald-600 text-emerald-800 bg-white shadow-2xs"
              : "border-transparent text-stone-500 hover:text-stone-800 hover:bg-stone-50"
          }`}
        >
          <CheckSquare className="w-4 h-4 text-emerald-600" />
          <span>Interactive Care Checklist</span>
        </button>
      </div>

      {/* Tab 1: Core Care Cards */}
      {activeTab === "care" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Light Exposure */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-sm">Sunlight & Exposure</h3>
                <p className="text-2xs text-stone-500">{plant.careInstructions?.light?.hoursPerDay || "6-8 hours"}</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                <span className="font-semibold text-stone-800 block">Level:</span>
                <span className="text-emerald-800 font-medium">{plant.careInstructions?.light?.level}</span>
              </div>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-800">Placement:</strong> {plant.careInstructions?.light?.placementTips}
              </p>
              {plant.careInstructions?.light?.avoid && (
                <p className="text-rose-700 bg-rose-50/70 p-2 rounded-lg text-2xs">
                  <strong>Avoid:</strong> {plant.careInstructions.light.avoid}
                </p>
              )}
            </div>
          </div>

          {/* Watering */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center">
                <Droplets className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-sm">Watering & Moisture</h3>
                <p className="text-2xs text-stone-500">Moisture target: {plant.careInstructions?.watering?.moistureLevel}</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-teal-50/50 border border-teal-100">
                <span className="font-semibold text-stone-800 block">Frequency:</span>
                <span className="text-teal-900 font-medium">{plant.careInstructions?.watering?.frequency}</span>
              </div>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-800">Method:</strong> {plant.careInstructions?.watering?.method}
              </p>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-800">Winter dormancy:</strong> {plant.careInstructions?.watering?.winterAdjustment}
              </p>
              {plant.careInstructions?.watering?.waterType && (
                <p className="text-stone-500 text-2xs italic">
                  Water quality: {plant.careInstructions.watering.waterType}
                </p>
              )}
            </div>
          </div>

          {/* Soil & Drainage */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-stone-100 border border-stone-300 text-stone-700 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-sm">Soil & Drainage Mix</h3>
                <p className="text-2xs text-stone-500">pH: {plant.careInstructions?.soil?.phRange || "6.0 - 7.0"}</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <p className="text-stone-700 leading-relaxed">
                <strong className="text-stone-900">Recommended Recipe:</strong> {plant.careInstructions?.soil?.idealSoilMix}
              </p>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-900">Drainage:</strong> {plant.careInstructions?.soil?.drainageImportance}
              </p>
            </div>
          </div>

          {/* Temperature & Humidity */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                <Thermometer className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-sm">Climate & Humidity</h3>
                <p className="text-2xs text-stone-500">Target: {plant.careInstructions?.humidityAndTemperature?.humidityRange}</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded-lg bg-stone-50 border border-stone-100">
                  <span className="text-3xs text-stone-500 block">Ideal Temp</span>
                  <span className="font-semibold text-stone-800">{plant.careInstructions?.humidityAndTemperature?.idealTemp}</span>
                </div>
                <div className="p-2 rounded-lg bg-stone-50 border border-stone-100">
                  <span className="text-3xs text-stone-500 block">Minimum Temp</span>
                  <span className="font-semibold text-rose-700">{plant.careInstructions?.humidityAndTemperature?.minTemp}</span>
                </div>
              </div>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-800">Humidity Tips:</strong> {plant.careInstructions?.humidityAndTemperature?.humidityTips}
              </p>
            </div>
          </div>

          {/* Fertilizer & Nutrients */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                <FlaskConical className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-sm">Fertilizer & Nutrition</h3>
                <p className="text-2xs text-stone-500">{plant.careInstructions?.fertilizing?.frequency}</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <p className="text-stone-700 leading-relaxed">
                <strong className="text-stone-900">Fertilizer Type:</strong> {plant.careInstructions?.fertilizing?.type}
              </p>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-900">Dormant Season:</strong> {plant.careInstructions?.fertilizing?.winterRule}
              </p>
            </div>
          </div>

          {/* Leaf Cleaning & Pruning */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <Scissors className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-sm">Grooming & Leaf Care</h3>
                <p className="text-2xs text-stone-500">Hygiene & maintenance</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <p className="text-stone-700 leading-relaxed">
                <strong className="text-stone-900">Pruning:</strong> {plant.careInstructions?.pruningAndCleaning?.pruningTips}
              </p>
              <p className="text-stone-600 leading-relaxed">
                <strong className="text-stone-900">Leaf Cleaning:</strong> {plant.careInstructions?.pruningAndCleaning?.leafCleaning}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Propagation & Repotting */}
      {activeTab === "propagation" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Scissors className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-base">How to Propagate</h3>
                <p className="text-xs text-stone-500">Best Season: {plant.careInstructions?.propagation?.bestSeason}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="font-semibold text-stone-800 block mb-1">Supported Methods:</span>
                <div className="flex flex-wrap gap-1.5">
                  {plant.careInstructions?.propagation?.bestMethods?.map((m, i) => (
                    <span key={i} className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 font-medium border border-emerald-200">
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-stone-50 rounded-xl p-3.5 border border-stone-200 space-y-1.5">
                <span className="font-bold text-stone-900 block text-xs">Step-by-Step Guide:</span>
                <p className="text-stone-700 leading-relaxed whitespace-pre-line">
                  {plant.careInstructions?.propagation?.stepByStep}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-stone-900 text-base">Repotting & Root Space</h3>
                <p className="text-xs text-stone-500">{plant.careInstructions?.repotting?.frequency}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-teal-50/40 rounded-xl border border-teal-100">
                <strong className="text-teal-950 block">Pot Sizing Rule:</strong>
                <span className="text-teal-800">{plant.careInstructions?.repotting?.potSizeRecommendation}</span>
              </div>

              <div className="space-y-1.5">
                <span className="font-semibold text-stone-800 block">Signs Repotting is Needed:</span>
                <ul className="space-y-1">
                  {plant.careInstructions?.repotting?.signsNeeded?.map((sign, i) => (
                    <li key={i} className="flex items-center gap-2 text-stone-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>{sign}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Common Problems Diagnostic Matrix */}
      {activeTab === "problems" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <h3 className="font-serif font-bold text-stone-900 text-base">Troubleshooting & Diagnosis</h3>
              <p className="text-xs text-stone-500">Common symptoms, underlying triggers, and remedies</p>
            </div>
            <button
              onClick={onOpenDoctorWithPlant}
              className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors flex items-center gap-1.5"
            >
              <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
              <span>Diagnose My Leaf</span>
            </button>
          </div>

          <div className="space-y-3">
            {plant.commonProblems && plant.commonProblems.length > 0 ? (
              plant.commonProblems.map((prob, idx) => {
                const isOpen = expandedProblem === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-stone-200 overflow-hidden transition-all"
                  >
                    <button
                      onClick={() => setExpandedProblem(isOpen ? null : idx)}
                      className="w-full p-4 text-left flex items-center justify-between bg-stone-50/60 hover:bg-stone-100/80 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="font-semibold text-xs text-stone-900">{prob.symptom}</span>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-stone-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-stone-500" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="p-4 bg-white border-t border-stone-200 space-y-2.5 text-xs">
                        <div>
                          <span className="font-semibold text-stone-800">Probable Cause:</span>
                          <p className="text-stone-600 mt-0.5">{prob.probableCause}</p>
                        </div>
                        <div className="bg-emerald-50/50 p-3 rounded-lg border border-emerald-100">
                          <span className="font-semibold text-emerald-900 block">Recommended Solution:</span>
                          <p className="text-emerald-800 mt-0.5">{prob.solution}</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-stone-500 italic">No specific common problems recorded for this plant.</p>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Interactive Care Checklist */}
      {activeTab === "checklist" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <h3 className="font-serif font-bold text-stone-900 text-base">Weekly Care Routine Checklist</h3>
              <p className="text-xs text-stone-500">Track your weekly maintenance tasks for {plant.commonName}</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              {Object.values(checkedTasks).filter(Boolean).length} / {plant.quickChecklist?.length || 4} Completed
            </span>
          </div>

          <div className="space-y-2.5">
            {plant.quickChecklist && plant.quickChecklist.length > 0 ? (
              plant.quickChecklist.map((task, i) => {
                const isChecked = !!checkedTasks[i];
                return (
                  <div
                    key={i}
                    onClick={() => toggleTask(i)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                      isChecked
                        ? "bg-emerald-50/60 border-emerald-200 text-emerald-900 line-through opacity-75"
                        : "bg-stone-50/60 hover:bg-stone-100 border-stone-200 text-stone-800"
                    }`}
                  >
                    <span className="text-xs font-medium">{task}</span>
                    {isChecked ? (
                      <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-5 h-5 text-stone-400 shrink-0" />
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-stone-500 italic">No checklist items generated.</p>
            )}
          </div>
        </div>
      )}

      {/* Botanical Folklore & Trivia */}
      {plant.botanicalTrivia && (
        <div className="bg-stone-900 text-stone-100 rounded-2xl p-6 shadow-sm flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="font-serif font-bold text-white text-sm">Botanical Heritage & Trivia</h4>
            <p className="text-xs text-stone-300 leading-relaxed">{plant.botanicalTrivia}</p>
          </div>
        </div>
      )}

      {/* Save Plant Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
              <BookmarkPlus className="w-5 h-5 text-emerald-600" />
              <h3 className="font-serif font-bold text-stone-900 text-base">Add to My Green Journal</h3>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Plant Nickname
                  </label>
                  <button
                    type="button"
                    onClick={handleShuffleName}
                    className="text-2xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>Suggest Name</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g. Milo, Fernie, Duchess Dew"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Plant Personality Generator Preview */}
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-3xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    {personality.archetype}
                  </span>
                  <button
                    type="button"
                    onClick={handleShufflePersonality}
                    className="text-2xs font-semibold text-emerald-800 dark:text-emerald-300 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Re-roll Vibe</span>
                  </button>
                </div>
                <p className="font-serif font-bold text-stone-900 dark:text-white text-sm">
                  “{personality.title}”
                </p>
                <p className="text-2xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  {personality.tagline}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Home Room
                  </label>
                  <select
                    value={selectedRoom}
                    onChange={(e) => setSelectedRoom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    {PLANT_ROOMS.map((room) => (
                      <option key={room} value={room}>
                        {room}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Water Every (Days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(Number(e.target.value) || 7)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-3xs text-stone-500 dark:text-stone-400">
                Recommended for this species: {plant.careInstructions?.watering?.frequency}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveConfirm}
                className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs"
              >
                Save Plant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
