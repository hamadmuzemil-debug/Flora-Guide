import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Droplets,
  X,
  MapPin,
  CloudRain,
  CloudSun,
  AlertCircle,
  Loader2,
  Search,
  CheckCircle2,
  Info,
  Calendar,
} from "lucide-react";
import { PlantData, WeatherData } from "../types";
import { fetchLiveWeather } from "../utils/weatherHelper";
import { useLanguage } from "../context/LanguageContext";

interface WateringCalculatorProps {
  isOpen: boolean;
  onClose: () => void;
  plantContext?: PlantData | null;
}

export const WateringCalculator: React.FC<WateringCalculatorProps> = ({
  isOpen,
  onClose,
  plantContext,
}) => {
  const { t } = useLanguage();
  const [plantType, setPlantType] = useState<"tropical" | "foliage" | "succulent" | "herb">(
    plantContext?.plantType?.toLowerCase().includes("succulent")
      ? "succulent"
      : "foliage"
  );
  const [potSize, setPotSize] = useState<"small" | "medium" | "large">("medium");
  const [potMaterial, setPotMaterial] = useState<"terracotta" | "plastic" | "ceramic">("plastic");
  const [lightLevel, setLightLevel] = useState<"low" | "medium" | "bright" | "direct">("bright");
  const [season, setSeason] = useState<"summer" | "spring_fall" | "winter">("spring_fall");

  // Weather state
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [isLoadingWeather, setIsLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [cityInput, setCityInput] = useState("");
  const [hasRequestedLocation, setHasRequestedLocation] = useState(false);

  if (!isOpen) return null;

  // Fetch weather using Geolocation (only triggered on user click)
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setWeatherError("Geolocation is not supported by your browser.");
      return;
    }

    setHasRequestedLocation(true);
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
          setWeatherError(err?.message || "Could not retrieve weather for your current location.");
        } finally {
          setIsLoadingWeather(false);
        }
      },
      (geoError) => {
        console.warn("Geolocation permission error:", geoError);
        setIsLoadingWeather(false);
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setWeatherError("Location access was denied. You can enter your city manually instead.");
        } else {
          setWeatherError("Unable to obtain your location coordinates. Please try manual city search.");
        }
      },
      { timeout: 10000, enableHighAccuracy: false }
    );
  };

  // Fetch weather by City name
  const handleSearchCity = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cityInput.trim()) return;

    setHasRequestedLocation(true);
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

  // Calculate watering formula
  const calculateWatering = () => {
    let baseDays = 7;

    if (plantType === "succulent") baseDays += 10;
    else if (plantType === "tropical") baseDays -= 2;
    else if (plantType === "herb") baseDays -= 3;

    if (potSize === "small") baseDays -= 2;
    else if (potSize === "large") baseDays += 4;

    if (potMaterial === "terracotta") baseDays -= 2;
    else if (potMaterial === "ceramic") baseDays += 1;

    if (lightLevel === "direct") baseDays -= 2;
    else if (lightLevel === "low") baseDays += 3;

    if (season === "summer") baseDays -= 2;
    else if (season === "winter") baseDays += 4;

    if (weather) {
      if (weather.current.temperature > 28) baseDays -= 1;
      if (weather.current.humidity > 70) baseDays += 1;
    }

    const minDays = Math.max(2, baseDays - 1);
    const maxDays = Math.max(minDays + 2, baseDays + 2);

    return { minDays, maxDays };
  };

  const { minDays, maxDays } = calculateWatering();

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-stone-200 space-y-6 my-8 max-h-[90vh] overflow-y-auto"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-stone-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center border border-emerald-200 shadow-xs">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-stone-900 text-lg">
                {t("calc.title", "Precision Watering Calculator")}
              </h3>
              <p className="text-xs text-stone-500 font-sans">
                {t("calc.subtitle", "Calculate exact hydration schedules based on pot volume, soil drainage, and live weather.")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-2xl transition-colors"
            aria-label="Close calculator"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Weather Integration Box */}
        <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-800 flex items-center gap-1.5 font-serif">
              <CloudSun className="w-4 h-4 text-emerald-700" />
              Live Climate & Weather Adjustment (Optional)
            </span>
            {weather && (
              <span className="px-2.5 py-0.5 rounded-full text-3xs font-mono font-semibold bg-emerald-100 text-emerald-900">
                {weather.location.name}: {weather.current.temperature}°C, {weather.current.humidity}% Humidity
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={isLoadingWeather}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-stone-800 border border-stone-300 text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              {isLoadingWeather ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" /> : <MapPin className="w-3.5 h-3.5 text-emerald-700" />}
              <span>Use My Location</span>
            </button>

            <form onSubmit={handleSearchCity} className="flex-1 flex items-center gap-2 min-w-[200px]">
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Or enter city name (e.g. London, Tokyo)..."
                className="flex-1 text-xs px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-900 bg-white"
              />
              <button
                type="submit"
                disabled={isLoadingWeather || !cityInput.trim()}
                className="px-3 py-2 bg-emerald-900 hover:bg-emerald-950 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {weatherError && (
            <p className="text-3xs text-rose-700 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" />
              {weatherError}
            </p>
          )}
        </div>

        {/* Calculator Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          {/* Plant Type */}
          <div className="space-y-1.5">
            <label className="font-semibold text-stone-700">{t("calc.plantType", "Plant Specimen Type")}</label>
            <select
              value={plantType}
              onChange={(e: any) => setPlantType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900 text-xs font-medium text-stone-900 notranslate"
              translate="no"
            >
              <option value="tropical" translate="no">Tropical Foliage (Monstera, Fiddle Leaf)</option>
              <option value="foliage" translate="no">Standard Houseplant (Pothos, Philodendron)</option>
              <option value="succulent" translate="no">Succulent / Cacti (Drought tolerant)</option>
              <option value="herb" translate="no">Herb / Moisture Lover (Basil, Mint)</option>
            </select>
          </div>

          {/* Pot Size */}
          <div className="space-y-1.5">
            <label className="font-semibold text-stone-700">{t("calc.potSize", "Pot Size")}</label>
            <select
              value={potSize}
              onChange={(e: any) => setPotSize(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900 text-xs font-medium text-stone-900 notranslate"
              translate="no"
            >
              <option value="small" translate="no">Small (under 4 inches)</option>
              <option value="medium" translate="no">Medium (4 to 8 inches)</option>
              <option value="large" translate="no">Large (over 8 inches)</option>
            </select>
          </div>

          {/* Pot Material */}
          <div className="space-y-1.5">
            <label className="font-semibold text-stone-700">{t("calc.potMaterial", "Pot Material")}</label>
            <select
              value={potMaterial}
              onChange={(e: any) => setPotMaterial(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900 text-xs font-medium text-stone-900 notranslate"
              translate="no"
            >
              <option value="terracotta" translate="no">Terracotta (Dries out fast)</option>
              <option value="plastic" translate="no">Plastic / Nursery Pot (Retains moisture)</option>
              <option value="ceramic" translate="no">Glazed Ceramic (Moderate retention)</option>
            </select>
          </div>

          {/* Sunlight Exposure */}
          <div className="space-y-1.5">
            <label className="font-semibold text-stone-700">{t("calc.lightLevel", "Sunlight Exposure")}</label>
            <select
              value={lightLevel}
              onChange={(e: any) => setLightLevel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900 text-xs font-medium text-stone-900 notranslate"
              translate="no"
            >
              <option value="low" translate="no">Low Light / North Window</option>
              <option value="medium" translate="no">Medium / Indirect Ambient</option>
              <option value="bright" translate="no">Bright Indirect / East or West Window</option>
              <option value="direct" translate="no">Direct Sun / South Window</option>
            </select>
          </div>
        </div>

        {/* Season Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-stone-700">{t("calc.season", "Current Season")}</label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSeason("spring_fall")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                season === "spring_fall"
                  ? "bg-emerald-900 text-white border-emerald-900 shadow-xs"
                  : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
              }`}
            >
              Spring / Autumn
            </button>
            <button
              type="button"
              onClick={() => setSeason("summer")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                season === "summer"
                  ? "bg-emerald-900 text-white border-emerald-900 shadow-xs"
                  : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
              }`}
            >
              Summer (High Heat)
            </button>
            <button
              type="button"
              onClick={() => setSeason("winter")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                season === "winter"
                  ? "bg-emerald-900 text-white border-emerald-900 shadow-xs"
                  : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
              }`}
            >
              Winter (Dormant)
            </button>
          </div>
        </div>

        {/* Calculation Result Banner */}
        <div className="bg-emerald-900/5 rounded-2xl p-6 border border-emerald-800/20 text-center space-y-2">
          <span className="text-xs font-mono font-semibold text-emerald-800 tracking-wider uppercase">
            {t("calc.result", "Calculated Watering Interval")}
          </span>
          <div className="text-3xl sm:text-4xl font-serif font-bold text-stone-900">
            {minDays} – {maxDays} <span className="text-lg font-sans text-stone-600 font-normal">days</span>
          </div>
          <p className="text-xs text-stone-500 font-sans">
            Always verify soil moisture 2 inches deep before watering to prevent root rot.
          </p>
        </div>
      </motion.div>
    </div>
  );
};
