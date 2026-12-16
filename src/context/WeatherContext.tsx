import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { WeatherData, SavedPlant } from "../types";
import { weatherService, StoredLocation } from "../services/weatherService";
import { evaluateGardenWeatherRisks, GardenWeatherRiskSummary } from "../utils/weatherHelper";

export interface WeatherContextType {
  weather: WeatherData | null;
  isLoading: boolean;
  isLocating: boolean;
  error: string | null;
  clearError: () => void;
  tempUnit: "C" | "F";
  toggleTempUnit: () => void;
  gardenRisks: GardenWeatherRiskSummary;
  requestGeolocation: () => Promise<void>;
  searchCity: (city: string) => Promise<void>;
  refreshWeather: () => Promise<void>;
  hasLocation: boolean;
  locationSource: "geolocation" | "city" | "default" | null;
}

const WeatherContext = createContext<WeatherContextType | undefined>(undefined);

interface WeatherProviderProps {
  children: React.ReactNode;
  savedPlants?: SavedPlant[];
}

export const WeatherProvider: React.FC<WeatherProviderProps> = ({ children, savedPlants = [] }) => {
  const [weather, setWeather] = useState<WeatherData | null>(() => weatherService.getCachedWeather());
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [tempUnit, setTempUnitState] = useState<"C" | "F">(() => weatherService.getTempUnit());
  const [locationSource, setLocationSource] = useState<"geolocation" | "city" | "default" | null>(() => {
    const loc = weatherService.getStoredLocation();
    return loc ? loc.source : null;
  });

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const toggleTempUnit = useCallback(() => {
    setTempUnitState((prev) => {
      const next = prev === "C" ? "F" : "C";
      weatherService.setTempUnit(next);
      return next;
    });
  }, []);

  // Fetch using browser geolocation
  const requestGeolocation = useCallback(async () => {
    setIsLocating(true);
    setIsLoading(true);
    setError(null);
    try {
      const coords = await weatherService.getGeolocationCoordinates(8000);
      const data = await weatherService.fetchByCoordinates(coords.lat, coords.lon);
      setWeather(data);
      setLocationSource("geolocation");
    } catch (err: any) {
      console.warn("Geolocation weather error:", err);
      setError(err?.message || "Failed to retrieve local weather from your device's location.");
    } finally {
      setIsLocating(false);
      setIsLoading(false);
    }
  }, []);

  // Fetch by city name
  const searchCity = useCallback(async (city: string) => {
    if (!city || !city.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await weatherService.fetchByCity(city.trim());
      setWeather(data);
      setLocationSource("city");
    } catch (err: any) {
      console.warn("City weather error:", err);
      setError(err?.message || `Could not find weather for "${city}".`);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Refresh current location weather
  const refreshWeather = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const stored = weatherService.getStoredLocation();
      if (stored) {
        if (stored.lat !== undefined && stored.lon !== undefined) {
          const data = await weatherService.fetchByCoordinates(stored.lat, stored.lon);
          setWeather(data);
          return;
        }
        if (stored.city) {
          const data = await weatherService.fetchByCity(stored.city);
          setWeather(data);
          return;
        }
      }
      // If no stored location, try auto
      const autoData = await weatherService.getAutoWeather(true);
      setWeather(autoData);
    } catch (err: any) {
      console.warn("Weather refresh error:", err);
      setError(err?.message || "Failed to refresh weather data.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Auto-init on mount if no cached weather exists
  useEffect(() => {
    if (!weather) {
      const stored = weatherService.getStoredLocation();
      if (stored) {
        refreshWeather();
      } else {
        // Try gentle geolocation acquisition or fallback
        if (navigator.geolocation) {
          // Check permissions query if supported to avoid unexpected prompt
          if (navigator.permissions && navigator.permissions.query) {
            navigator.permissions
              .query({ name: "geolocation" as PermissionName })
              .then((result) => {
                if (result.state === "granted") {
                  requestGeolocation();
                } else if (result.state === "prompt") {
                  // Pre-load default or wait for user action
                  weatherService.fetchByCity("London").then((d) => {
                    setWeather(d);
                    setLocationSource("default");
                  }).catch(() => {});
                }
              })
              .catch(() => {
                weatherService.fetchByCity("London").then((d) => {
                  setWeather(d);
                  setLocationSource("default");
                }).catch(() => {});
              });
          } else {
            weatherService.fetchByCity("London").then((d) => {
              setWeather(d);
              setLocationSource("default");
            }).catch(() => {});
          }
        }
      }
    }
  }, [weather, refreshWeather, requestGeolocation]);

  // Compute garden risks whenever weather or saved plants change
  const gardenRisks = useMemo<GardenWeatherRiskSummary>(() => {
    return evaluateGardenWeatherRisks(weather, savedPlants);
  }, [weather, savedPlants]);

  const value = useMemo(
    () => ({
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
      hasLocation: Boolean(weather),
      locationSource,
    }),
    [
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
    ]
  );

  return <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>;
};

export const useWeather = (): WeatherContextType => {
  const context = useContext(WeatherContext);
  if (!context) {
    throw new Error("useWeather must be used within a WeatherProvider");
  }
  return context;
};
