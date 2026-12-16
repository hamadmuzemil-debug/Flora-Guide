import { WeatherData } from "../types";

const WEATHER_CACHE_KEY = "floraguide_weather_cache_v2";
const LOCATION_STORAGE_KEY = "floraguide_user_location_v2";
const TEMP_UNIT_KEY = "floraguide_temp_unit_v2";
const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes

export interface StoredLocation {
  lat?: number;
  lon?: number;
  city?: string;
  name?: string;
  source: "geolocation" | "city" | "default";
  timestamp: number;
}

export interface CachedWeather {
  data: WeatherData;
  timestamp: number;
}

/**
 * Weather Service: handles geolocation retrieval, storage, caching,
 * and fetching weather from the backend /api/weather endpoint.
 */
class WeatherService {
  /**
   * Prompts the browser for current geolocation coordinates.
   */
  public async getGeolocationCoordinates(timeoutMs: number = 8000): Promise<{ lat: number; lon: number }> {
    if (typeof window === "undefined" || !navigator.geolocation) {
      throw new Error("Geolocation is not supported by your browser or device.");
    }

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
          });
        },
        (error) => {
          switch (error.code) {
            case error.PERMISSION_DENIED:
              reject(new Error("Location permission was denied. You can search for your city instead."));
              break;
            case error.POSITION_UNAVAILABLE:
              reject(new Error("Location information is currently unavailable. Please try manual city search."));
              break;
            case error.TIMEOUT:
              reject(new Error("Location request timed out. Please try again or search manually."));
              break;
            default:
              reject(new Error(error.message || "Failed to determine your geolocation."));
          }
        },
        {
          enableHighAccuracy: false,
          timeout: timeoutMs,
          maximumAge: 10 * 60 * 1000, // accept cached position up to 10 minutes old
        }
      );
    });
  }

  /**
   * Fetch weather data given latitude and longitude coordinates.
   */
  public async fetchByCoordinates(lat: number, lon: number): Promise<WeatherData> {
    const url = `/api/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
    const res = await fetch(url);
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error || `Weather request failed with status ${res.status}`);
    }
    const result = await res.json();
    if (!result.success || !result.weather) {
      throw new Error(result.error || "Invalid response format from weather service");
    }

    // Cache the result
    this.saveCachedWeather(result.weather);
    this.saveStoredLocation({
      lat,
      lon,
      name: result.weather.location.name,
      source: "geolocation",
      timestamp: Date.now(),
    });

    return result.weather as WeatherData;
  }

  /**
   * Fetch weather data given a city or region name.
   */
  public async fetchByCity(city: string): Promise<WeatherData> {
    const trimmed = city.trim();
    if (!trimmed) {
      throw new Error("City name cannot be empty");
    }

    const url = `/api/weather?city=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url);
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error || `Could not find weather data for "${city}"`);
    }
    const result = await res.json();
    if (!result.success || !result.weather) {
      throw new Error(result.error || "Invalid response format from weather service");
    }

    // Cache the result
    this.saveCachedWeather(result.weather);
    this.saveStoredLocation({
      city: trimmed,
      name: result.weather.location.name,
      lat: result.weather.location.latitude,
      lon: result.weather.location.longitude,
      source: "city",
      timestamp: Date.now(),
    });

    return result.weather as WeatherData;
  }

  /**
   * Automatically acquire weather based on best available method:
   * 1. If bypassCache is false and recent cache is valid, returns cached.
   * 2. If stored geolocation or city exists, fetches for it.
   * 3. Attempts geolocation prompt.
   * 4. Fallback default location if geolocation is denied/unavailable.
   */
  public async getAutoWeather(forceRefresh: boolean = false): Promise<WeatherData> {
    if (!forceRefresh) {
      const cached = this.getCachedWeather();
      if (cached) return cached;
    }

    const storedLoc = this.getStoredLocation();
    if (storedLoc) {
      if (storedLoc.lat !== undefined && storedLoc.lon !== undefined) {
        return this.fetchByCoordinates(storedLoc.lat, storedLoc.lon);
      }
      if (storedLoc.city) {
        return this.fetchByCity(storedLoc.city);
      }
    }

    // Try geolocation
    try {
      const coords = await this.getGeolocationCoordinates(6000);
      return await this.fetchByCoordinates(coords.lat, coords.lon);
    } catch {
      // Default fallback location (e.g., London or mild temperate zone)
      return await this.fetchByCity("London");
    }
  }

  /**
   * Retrieves cached weather data from localStorage if still fresh.
   */
  public getCachedWeather(): WeatherData | null {
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (!raw) return null;
      const parsed: CachedWeather = JSON.parse(raw);
      if (Date.now() - parsed.timestamp < CACHE_TTL_MS && parsed.data) {
        return parsed.data;
      }
    } catch (e) {
      console.warn("Failed to read weather cache:", e);
    }
    return null;
  }

  /**
   * Saves weather data into localStorage cache.
   */
  public saveCachedWeather(data: WeatherData): void {
    try {
      const entry: CachedWeather = {
        data,
        timestamp: Date.now(),
      };
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(entry));
    } catch (e) {
      console.warn("Failed to cache weather data:", e);
    }
  }

  /**
   * Retrieves stored user location preferences.
   */
  public getStoredLocation(): StoredLocation | null {
    try {
      const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as StoredLocation;
    } catch {
      return null;
    }
  }

  /**
   * Saves user location preference.
   */
  public saveStoredLocation(loc: StoredLocation): void {
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
    } catch (e) {
      console.warn("Failed to save location preference:", e);
    }
  }

  /**
   * Temperature unit preference ('C' or 'F').
   */
  public getTempUnit(): "C" | "F" {
    try {
      const u = localStorage.getItem(TEMP_UNIT_KEY);
      if (u === "F" || u === "C") return u;
    } catch {}
    return "C";
  }

  public setTempUnit(unit: "C" | "F"): void {
    try {
      localStorage.setItem(TEMP_UNIT_KEY, unit);
    } catch {}
  }
}

export const weatherService = new WeatherService();
