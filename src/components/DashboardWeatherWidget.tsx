import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Cloud,
  CloudSun,
  Sun,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudFog,
  Droplets,
  Thermometer,
  AlertTriangle,
  ShieldCheck,
  MapPin,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  X,
  Compass,
  Info,
  ArrowRight,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useWeather } from "../context/WeatherContext";
import { useLanguage } from "../context/LanguageContext";
import { SavedPlant } from "../types";
import { formatTemperature } from "../utils/weatherHelper";

interface DashboardWeatherWidgetProps {
  onSelectPlant?: (plant: SavedPlant) => void;
  savedPlants?: SavedPlant[];
}

export const DashboardWeatherWidget: React.FC<DashboardWeatherWidgetProps> = ({
  onSelectPlant,
  savedPlants = [],
}) => {
  const {
    weather,
    isLoading,
    isLocating,
    error,
    clearError,
    tempUnit,
    toggleTempUnit,
    gardenRisks,
    requestGeolocation,
    searchCity,
    refreshWeather,
    locationSource,
  } = useWeather();

  const { t } = useLanguage();

  const [isCitySearchOpen, setIsCitySearchOpen] = useState(false);
  const [cityInput, setCityInput] = useState("");
  const [showAffectedPlants, setShowAffectedPlants] = useState(false);

  // Weather Icon helper
  const getWeatherIcon = (code: number, isDay: boolean) => {
    if (code === 0 || code === 1) {
      return isDay ? <Sun className="w-8 h-8 text-amber-500" /> : <Sun className="w-8 h-8 text-amber-400" />;
    }
    if (code === 2 || code === 3) {
      return <CloudSun className="w-8 h-8 text-sky-500" />;
    }
    if ([45, 48].includes(code)) {
      return <CloudFog className="w-8 h-8 text-stone-400" />;
    }
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) {
      return <CloudRain className="w-8 h-8 text-blue-500" />;
    }
    if ([71, 73, 75, 77, 85, 86].includes(code)) {
      return <CloudSnow className="w-8 h-8 text-indigo-300" />;
    }
    if ([95, 96, 99].includes(code)) {
      return <CloudLightning className="w-8 h-8 text-purple-500" />;
    }
    return <Cloud className="w-8 h-8 text-stone-400" />;
  };

  const handleCitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityInput.trim()) return;
    await searchCity(cityInput.trim());
    setCityInput("");
    setIsCitySearchOpen(false);
  };

  const quickCities = [
    { name: "Miami", label: "Miami 🏖️" },
    { name: "Phoenix", label: "Phoenix 🌵" },
    { name: "London", label: "London 🌧️" },
    { name: "Oslo", label: "Oslo ❄️" },
    { name: "Tokyo", label: "Tokyo 🌸" },
  ];

  const currentTemp = weather?.current?.temperature ?? 20;
  const currentHumidity = weather?.current?.humidity ?? 50;

  // Humidity classification
  const getHumidityBadge = (hum: number) => {
    if (hum < 32) return { label: t("weather.dryAir", "Critically Dry Air"), color: "text-amber-700 bg-amber-100 dark:bg-amber-950/80 dark:text-amber-300" };
    if (hum <= 65) return { label: t("weather.idealHumidity", "Ideal Comfort Range"), color: "text-emerald-700 bg-emerald-100 dark:bg-emerald-950/80 dark:text-emerald-300" };
    if (hum <= 80) return { label: t("weather.highHumidity", "Moderate/High"), color: "text-teal-700 bg-teal-100 dark:bg-teal-950/80 dark:text-teal-300" };
    return { label: t("weather.excessiveHumidity", "Excessive Humidity"), color: "text-rose-700 bg-rose-100 dark:bg-rose-950/80 dark:text-rose-300" };
  };

  const humidityInfo = getHumidityBadge(currentHumidity);

  const hasExtremeRisk = gardenRisks.overallStatus === "extreme";
  const hasWarningRisk = gardenRisks.overallStatus === "warning";
  const hasAdvisoryRisk = gardenRisks.overallStatus === "advisory";
  const hasAnyThreat = hasExtremeRisk || hasWarningRisk;

  return (
    <div className="space-y-3">
      {/* 1. HIGH-VISIBILITY EXTREME WEATHER & HUMIDITY ALERT BANNER */}
      {hasAnyThreat && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: -5 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className={`rounded-3xl p-4 sm:p-5 border-2 shadow-sm relative overflow-hidden ${
            hasExtremeRisk
              ? "bg-rose-50/95 dark:bg-rose-950/40 border-rose-500/80 text-rose-950 dark:text-rose-100"
              : "bg-amber-50/95 dark:bg-amber-950/40 border-amber-500/80 text-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 relative z-10">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                  hasExtremeRisk
                    ? "bg-rose-600 text-white animate-pulse"
                    : "bg-amber-500 text-white"
                }`}
              >
                <AlertTriangle className="w-5 h-5 stroke-[2.5]" />
              </div>

              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-3xs uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-full ${
                      hasExtremeRisk
                        ? "bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-100"
                        : "bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100"
                    }`}
                  >
                    {hasExtremeRisk
                      ? t("weather.extremeAlertBadge", "Extreme Weather Threat")
                      : t("weather.careAdvisoryBadge", "Plant Care Advisory")}
                  </span>
                  {weather?.location && (
                    <span className="text-2xs font-semibold opacity-75 truncate">
                      {weather.location.name} ({formatTemperature(currentTemp, tempUnit)}, {currentHumidity}% RH)
                    </span>
                  )}
                </div>

                <h3 className="font-serif font-bold text-sm sm:text-base leading-snug">
                  {gardenRisks.primaryAlert?.title || t("weather.climateAlertTitle", "Atmospheric Stress Alert")}
                </h3>
                <p className="text-xs opacity-90 leading-relaxed max-w-2xl">
                  {gardenRisks.primaryAlert?.description ||
                    t("weather.climateAlertDesc", "Current conditions exceed safe tolerances for your plants.")}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            {gardenRisks.risks.length > 0 && (
              <button
                onClick={() => setShowAffectedPlants(!showAffectedPlants)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs ${
                  hasExtremeRisk
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-amber-600 hover:bg-amber-700 text-white"
                }`}
              >
                <span>
                  {showAffectedPlants
                    ? t("weather.hideAffectedPlants", "Hide Details")
                    : t("weather.viewAffectedPlants", "View {count} Affected Plants").replace(
                        "{count}",
                        String(gardenRisks.totalAtRisk)
                      )}
                </span>
                {showAffectedPlants ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            )}
          </div>

          {/* General Climate Alert Recommendations */}
          {gardenRisks.generalAlerts.length > 0 && !showAffectedPlants && (
            <div className="mt-3 pt-3 border-t border-rose-200/60 dark:border-rose-900/60 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold flex items-center gap-1 text-rose-900 dark:text-rose-200">
                <Info className="w-3.5 h-3.5 shrink-0" />
                {t("weather.recommendedAction", "Immediate Care:")}
              </span>
              <span className="opacity-90">{gardenRisks.generalAlerts[0].recommendation}</span>
            </div>
          )}

          {/* Expandable Breakdown of Plants at Risk */}
          <AnimatePresence>
            {showAffectedPlants && gardenRisks.risks.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
                className="mt-4 pt-3 border-t border-stone-200/60 dark:border-stone-800 space-y-2.5"
              >
                <div className="text-2xs font-bold uppercase tracking-wider opacity-75">
                  {t("weather.vulnerablePlantsList", "Plants Vulnerable to Current Climate Conditions:")}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {gardenRisks.risks.map((risk) => {
                    const matchedPlant = savedPlants.find((p) => p.id === risk.plantId);
                    return (
                      <div
                        key={`${risk.plantId}-${risk.type}`}
                        onClick={() => matchedPlant && onSelectPlant && onSelectPlant(matchedPlant)}
                        className={`p-3 rounded-2xl border transition-all ${
                          risk.severity === "extreme"
                            ? "bg-rose-100/70 dark:bg-rose-950/70 border-rose-300 dark:border-rose-800"
                            : "bg-amber-100/70 dark:bg-amber-950/70 border-amber-300 dark:border-amber-800"
                        } ${matchedPlant && onSelectPlant ? "cursor-pointer hover:shadow-xs" : ""}`}
                      >
                        <div className="flex items-start gap-2.5">
                          {risk.imageUrl ? (
                            <img
                              src={risk.imageUrl}
                              alt={risk.nickname}
                              className="w-10 h-10 rounded-xl object-cover border border-white/40 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-stone-200 dark:bg-stone-800 flex items-center justify-center shrink-0">
                              <Thermometer className="w-5 h-5 text-stone-600" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <h4 className="text-xs font-bold truncate text-stone-900 dark:text-stone-100">
                                {risk.nickname}{" "}
                                <span className="font-normal opacity-70">({risk.commonName})</span>
                              </h4>
                              <span
                                className={`text-3xs font-extrabold uppercase px-1.5 py-0.5 rounded-md shrink-0 ${
                                  risk.severity === "extreme"
                                    ? "bg-rose-600 text-white"
                                    : "bg-amber-600 text-white"
                                }`}
                              >
                                {risk.type === "cold_freeze"
                                  ? "Cold Threat"
                                  : risk.type === "extreme_heat"
                                  ? "Heat Stress"
                                  : risk.type === "low_humidity"
                                  ? "Dry Air"
                                  : "Humidity Risk"}
                              </span>
                            </div>

                            <p className="text-2xs opacity-85 leading-snug">{risk.message}</p>

                            <div className="bg-white/80 dark:bg-stone-900/80 rounded-lg p-1.5 text-2xs space-y-0.5 border border-black/5 dark:border-white/5">
                              <div className="flex items-center justify-between text-3xs font-medium opacity-80">
                                <span>Safe Range: {risk.safeRange}</span>
                                <span>Current: {risk.currentValue}</span>
                              </div>
                              <p className="text-emerald-800 dark:text-emerald-300 font-semibold">
                                💡 {risk.recommendation}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* 2. MAIN CLIMATE CARD & WEATHER DASHBOARD WIDGET */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
        className="bg-white/90 dark:bg-stone-900/90 backdrop-blur-md rounded-3xl p-5 border border-stone-200/80 dark:border-stone-800 shadow-xs space-y-4"
      >
        {/* Top Bar: Title, Location Badge, & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                <span>{t("weather.widgetTitle", "Local Plant Climate Watch")}</span>
                {locationSource === "geolocation" && (
                  <span className="text-3xs font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">
                    GPS
                  </span>
                )}
              </h3>
              <p className="text-2xs text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span className="font-medium truncate max-w-[200px] sm:max-w-xs">
                  {weather ? weather.location.name : t("weather.noLocationSet", "Locating...")}
                </span>
                {weather?.location?.country && <span className="opacity-70">({weather.location.country})</span>}
              </p>
            </div>
          </div>

          {/* Quick Action Controls */}
          <div className="flex items-center gap-1.5">
            {/* Geolocation Button */}
            <button
              onClick={requestGeolocation}
              disabled={isLocating || isLoading}
              title={t("weather.locateMeTooltip", "Update weather with your device's GPS geolocation")}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 text-2xs font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Compass className={`w-3.5 h-3.5 ${isLocating ? "animate-spin text-emerald-600" : ""}`} />
              <span className="hidden sm:inline">
                {isLocating ? t("weather.locating", "Locating...") : t("weather.locateMe", "Locate Me")}
              </span>
            </button>

            {/* Search City Button */}
            <button
              onClick={() => setIsCitySearchOpen(!isCitySearchOpen)}
              className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-2xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Search city manually"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("weather.cityBtn", "City")}</span>
            </button>

            {/* Temperature Unit Toggle (°C / °F) */}
            <button
              onClick={toggleTempUnit}
              className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-2xs font-bold transition-colors cursor-pointer"
              title="Toggle Celsius / Fahrenheit"
            >
              °{tempUnit}
            </button>

            {/* Refresh Button */}
            <button
              onClick={refreshWeather}
              disabled={isLoading}
              className="p-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh weather"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Inline City Search Modal / Drawer */}
        <AnimatePresence>
          {isCitySearchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2 pt-1 border-t border-stone-100 dark:border-stone-800"
            >
              <form onSubmit={handleCitySubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder={t("weather.cityPlaceholder", "Enter city or region (e.g. Barcelona, Chicago)...")}
                    className="w-full px-3 py-2 pl-8 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    autoFocus
                  />
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-3" />
                </div>
                <button
                  type="submit"
                  disabled={isLoading || !cityInput.trim()}
                  className="px-3 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isLoading ? "..." : t("weather.search", "Search")}
                </button>
                <button
                  type="button"
                  onClick={() => setIsCitySearchOpen(false)}
                  className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              {/* Quick test city pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-3xs text-stone-400 font-medium">Quick switch:</span>
                {quickCities.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      searchCity(c.name);
                      setIsCitySearchOpen(false);
                    }}
                    className="text-3xs px-2 py-0.5 rounded-lg bg-stone-100 hover:bg-emerald-100 dark:bg-stone-800 dark:hover:bg-emerald-950 text-stone-700 dark:text-stone-300 transition-colors cursor-pointer"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error Notice */}
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={clearError} className="text-rose-600 dark:text-rose-400 hover:opacity-75">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Weather Metrics Grid */}
        {weather ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Metric 1: Temperature & Sky Condition */}
            <div className="p-3.5 rounded-2xl bg-[#fbf9f5] dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/60 flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-3xs uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-emerald-600" />
                  {t("weather.temperature", "Temperature")}
                </span>
                <div className="text-2xl font-serif font-bold text-stone-900 dark:text-white">
                  {formatTemperature(currentTemp, tempUnit)}
                </div>
                <p className="text-2xs text-stone-600 dark:text-stone-300 font-medium">
                  {weather.current.weatherDescription}
                </p>
              </div>

              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-stone-800 flex items-center justify-center shrink-0 border border-amber-100 dark:border-stone-700">
                {getWeatherIcon(weather.current.weatherCode, weather.current.isDay)}
              </div>
            </div>

            {/* Metric 2: Atmospheric Humidity with Target Bar */}
            <div className="p-3.5 rounded-2xl bg-[#fbf9f5] dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/60 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-3xs uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-teal-600" />
                  {t("weather.humidity", "Humidity")}
                </span>
                <span className={`text-3xs font-bold px-1.5 py-0.2 rounded-md ${humidityInfo.color}`}>
                  {humidityInfo.label}
                </span>
              </div>

              <div className="text-2xl font-serif font-bold text-stone-900 dark:text-white">
                {currentHumidity}%
              </div>

              {/* Progress bar indicating 40-70% sweet spot */}
              <div className="space-y-1">
                <div className="w-full h-1.5 bg-stone-200 dark:bg-stone-700 rounded-full overflow-hidden relative">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      currentHumidity < 32
                        ? "bg-amber-500"
                        : currentHumidity <= 70
                        ? "bg-emerald-500"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${Math.min(100, Math.max(5, currentHumidity))}%` }}
                  />
                </div>
                <div className="flex justify-between text-3xs text-stone-400">
                  <span>Dry 0%</span>
                  <span className="text-emerald-600 font-bold">Ideal 45-65%</span>
                  <span>100% Wet</span>
                </div>
              </div>
            </div>

            {/* Metric 3: Garden Compatibility & 48h Forecast */}
            <div className="p-3.5 rounded-2xl bg-[#fbf9f5] dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/60 flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-3xs uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400">
                  {t("weather.gardenSafety", "Garden Status")}
                </span>
                {!hasAnyThreat ? (
                  <span className="inline-flex items-center gap-1 text-3xs font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-md">
                    <ShieldCheck className="w-3 h-3" />
                    {t("weather.statusSafe", "Safe Zone")}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 text-3xs font-bold px-2 py-0.5 rounded-md ${
                      hasExtremeRisk ? "text-rose-700 bg-rose-100 dark:bg-rose-950 dark:text-rose-300" : "text-amber-700 bg-amber-100 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    {gardenRisks.totalAtRisk} {t("weather.atRisk", "At Risk")}
                  </span>
                )}
              </div>

              <div className="text-xs text-stone-700 dark:text-stone-300 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-2xs text-stone-500">48h Rain Probability:</span>
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    {weather.forecast?.maxPrecipitationProbability48h ?? 0}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-2xs text-stone-500">48h Temp Range:</span>
                  <span className="font-semibold">
                    {formatTemperature(weather.forecast?.minTemp48h ?? currentTemp, tempUnit)} -{" "}
                    {formatTemperature(weather.forecast?.maxTemp48h ?? currentTemp, tempUnit)}
                  </span>
                </div>
              </div>

              {!hasAnyThreat && (
                <p className="text-3xs text-emerald-700 dark:text-emerald-400 font-medium">
                  ✓ {t("weather.optimalComfortDesc", "Current temperature and humidity are optimal for plant growth.")}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center space-y-2">
            <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin mx-auto" />
            <p className="text-xs text-stone-500">
              {t("weather.fetchingLocalConditions", "Fetching local weather for your garden...")}
            </p>
          </div>
        )}
      </motion.div>
    </div>
  );
};
