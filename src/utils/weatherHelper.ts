import { WeatherData, SavedPlant } from "../types";

export interface ParsedPlantTempRange {
  minC: number;
  maxC: number;
  minF: number;
  maxF: number;
  isParsed: boolean;
  rawIdeal: string;
  rawMin: string;
}

export interface ParsedPlantHumidityRange {
  minHumidity: number;
  maxHumidity: number;
  isParsed: boolean;
  rawString: string;
}

export type RiskSeverity = "extreme" | "warning" | "advisory";
export type RiskThreatType =
  | "cold_freeze"
  | "extreme_heat"
  | "low_humidity"
  | "high_humidity"
  | "frost_forecast"
  | "heavy_rain";

export interface PlantWeatherRisk {
  plantId: string;
  nickname: string;
  commonName: string;
  imageUrl: string;
  location?: string;
  severity: RiskSeverity;
  type: RiskThreatType;
  title: string;
  message: string;
  recommendation: string;
  currentValue: string;
  safeRange: string;
  diffAmount?: number;
}

export interface GardenGeneralAlert {
  severity: RiskSeverity;
  type: RiskThreatType;
  title: string;
  message: string;
  recommendation: string;
}

export interface GardenWeatherRiskSummary {
  overallStatus: "extreme" | "warning" | "advisory" | "optimal";
  extremeCount: number;
  warningCount: number;
  advisoryCount: number;
  totalAtRisk: number;
  risks: PlantWeatherRisk[];
  generalAlerts: GardenGeneralAlert[];
  primaryAlert: {
    title: string;
    description: string;
    severity: RiskSeverity;
  } | null;
}

/**
 * Parses plant temperature strings such as:
 * - "65°F - 85°F (18°C - 29°C)"
 * - "18°C - 27°C"
 * - "60°F - 80°F"
 * - "Minimum 50°F (10°C)"
 */
export function parsePlantTemperatureRange(
  idealTempStr?: string,
  minTempStr?: string
): ParsedPlantTempRange {
  const ideal = idealTempStr || "";
  const minT = minTempStr || "";
  const combined = `${ideal} ${minT}`;

  let minC: number | null = null;
  let maxC: number | null = null;

  // 1. Try finding Celsius pattern: e.g. "18°C - 29°C" or "(18°C - 29°C)" or "18-29°C"
  const cRangeMatch = combined.match(/(\d+(?:\.\d+)?)\s*°?C\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*°?C/i);
  if (cRangeMatch) {
    minC = parseFloat(cRangeMatch[1]);
    maxC = parseFloat(cRangeMatch[2]);
  } else {
    // Check single Celsius values
    const cMatches = Array.from(combined.matchAll(/(\d+(?:\.\d+)?)\s*°?C/gi)).map((m) =>
      parseFloat(m[1])
    );
    if (cMatches.length >= 2) {
      minC = Math.min(...cMatches);
      maxC = Math.max(...cMatches);
    } else if (cMatches.length === 1) {
      minC = cMatches[0];
      maxC = cMatches[0] + 10;
    }
  }

  // 2. If Celsius wasn't found, try Fahrenheit
  if (minC === null || maxC === null) {
    const fRangeMatch = combined.match(/(\d+(?:\.\d+)?)\s*°?F\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*°?F/i);
    if (fRangeMatch) {
      const minFVal = parseFloat(fRangeMatch[1]);
      const maxFVal = parseFloat(fRangeMatch[2]);
      minC = Math.round(((minFVal - 32) * 5) / 9);
      maxC = Math.round(((maxFVal - 32) * 5) / 9);
    } else {
      const fMatches = Array.from(combined.matchAll(/(\d+(?:\.\d+)?)\s*°?F/gi)).map((m) =>
        parseFloat(m[1])
      );
      if (fMatches.length >= 2) {
        const minFVal = Math.min(...fMatches);
        const maxFVal = Math.max(...fMatches);
        minC = Math.round(((minFVal - 32) * 5) / 9);
        maxC = Math.round(((maxFVal - 32) * 5) / 9);
      } else if (fMatches.length === 1) {
        const minFVal = fMatches[0];
        minC = Math.round(((minFVal - 32) * 5) / 9);
        maxC = minC + 10;
      }
    }
  }

  // Also check explicit minTemp string if minC was not derived or minTemp is lower
  if (minT) {
    const minMatchC = minT.match(/(\d+(?:\.\d+)?)\s*°?C/i);
    if (minMatchC) {
      const explicitMinC = parseFloat(minMatchC[1]);
      if (minC === null || explicitMinC < minC) {
        minC = explicitMinC;
      }
    } else {
      const minMatchF = minT.match(/(\d+(?:\.\d+)?)\s*°?F/i);
      if (minMatchF) {
        const explicitMinC = Math.round(((parseFloat(minMatchF[1]) - 32) * 5) / 9);
        if (minC === null || explicitMinC < minC) {
          minC = explicitMinC;
        }
      }
    }
  }

  // Default fallback if text had non-standard format
  const resolvedMinC = minC !== null ? minC : 15;
  const resolvedMaxC = maxC !== null ? maxC : 28;

  return {
    minC: resolvedMinC,
    maxC: resolvedMaxC,
    minF: Math.round((resolvedMinC * 9) / 5 + 32),
    maxF: Math.round((resolvedMaxC * 9) / 5 + 32),
    isParsed: minC !== null || maxC !== null,
    rawIdeal: ideal,
    rawMin: minT,
  };
}

/**
 * Parses plant humidity strings such as:
 * - "50-70%"
 * - "Above 60%"
 * - "40% - 60%"
 * - "High (60-80%)"
 */
export function parsePlantHumidityRange(humidityStr?: string): ParsedPlantHumidityRange {
  const raw = humidityStr || "";
  if (!raw.trim()) {
    return { minHumidity: 40, maxHumidity: 70, isParsed: false, rawString: "" };
  }

  // Range pattern like "50-70%" or "50% - 70%" or "50 to 70%"
  const rangeMatch = raw.match(/(\d{1,3})\s*(?:%|\s)?\s*(?:-|to)\s*(\d{1,3})\s*%/i);
  if (rangeMatch) {
    const minH = parseInt(rangeMatch[1], 10);
    const maxH = parseInt(rangeMatch[2], 10);
    return {
      minHumidity: Math.min(minH, maxH),
      maxHumidity: Math.max(minH, maxH),
      isParsed: true,
      rawString: raw,
    };
  }

  // Above pattern: "Above 60%", "> 50%", "60%+"
  const aboveMatch = raw.match(/(?:>|above|over|higher than)\s*(\d{1,3})%?/i) || raw.match(/(\d{1,3})%\s*\+/i);
  if (aboveMatch) {
    const minH = parseInt(aboveMatch[1], 10);
    return { minHumidity: minH, maxHumidity: 100, isParsed: true, rawString: raw };
  }

  // Below pattern: "< 40%", "below 45%"
  const belowMatch = raw.match(/(?:<|below|under|lower than)\s*(\d{1,3})%?/i);
  if (belowMatch) {
    const maxH = parseInt(belowMatch[1], 10);
    return { minHumidity: 15, maxHumidity: maxH, isParsed: true, rawString: raw };
  }

  // Single percentage
  const singleMatch = raw.match(/(\d{1,3})%/);
  if (singleMatch) {
    const val = parseInt(singleMatch[1], 10);
    return {
      minHumidity: Math.max(15, val - 10),
      maxHumidity: Math.min(100, val + 15),
      isParsed: true,
      rawString: raw,
    };
  }

  return { minHumidity: 40, maxHumidity: 70, isParsed: false, rawString: raw };
}

/**
 * Evaluates live weather against the user's saved plants to generate comprehensive
 * actionable risk warnings for extreme temperatures and humidity.
 */
export function evaluateGardenWeatherRisks(
  weather: WeatherData | null,
  plants: SavedPlant[]
): GardenWeatherRiskSummary {
  if (!weather || !weather.current) {
    return {
      overallStatus: "optimal",
      extremeCount: 0,
      warningCount: 0,
      advisoryCount: 0,
      totalAtRisk: 0,
      risks: [],
      generalAlerts: [],
      primaryAlert: null,
    };
  }

  const currentTemp = weather.current.temperature;
  const currentHumidity = weather.current.humidity;
  const forecastMinTemp = weather.forecast?.minTemp48h ?? currentTemp;
  const forecastMaxTemp = weather.forecast?.maxTemp48h ?? currentTemp;
  const totalRain48h = weather.forecast?.totalPrecipitation48h ?? 0;

  const risks: PlantWeatherRisk[] = [];
  const generalAlerts: GardenGeneralAlert[] = [];

  // 1. General Atmospheric Conditions Assessment
  // Severe Cold / Freezing alert
  if (currentTemp <= 3) {
    generalAlerts.push({
      severity: "extreme",
      type: "cold_freeze",
      title: "Hard Frost & Freezing Warning",
      message: `Local outdoor temperature has reached ${currentTemp}°C (${Math.round((currentTemp * 9) / 5 + 32)}°F). Tropical and tender houseplants risk cell rupture and death.`,
      recommendation: "Move all potted plants indoors away from window drafts immediately. Do not saturate soil in freezing air.",
    });
  } else if (forecastMinTemp <= 3 && currentTemp > 3) {
    generalAlerts.push({
      severity: "warning",
      type: "frost_forecast",
      title: "Upcoming 48-Hour Freeze Warning",
      message: `Temperatures are forecast to drop down to ${forecastMinTemp}°C in the next 48 hours.`,
      recommendation: "Prepare to shelter outdoor containers and move sensitive plants to a protected indoor space.",
    });
  }

  // Extreme Heatwave alert
  if (currentTemp >= 33) {
    generalAlerts.push({
      severity: "extreme",
      type: "extreme_heat",
      title: "Extreme Heatwave & Thermal Stress",
      message: `Intense heatwave at ${currentTemp}°C (${Math.round((currentTemp * 9) / 5 + 32)}°F) causes rapid soil desiccation and leaf thermal scorch.`,
      recommendation: "Provide shade from midday sun, mist humidity-loving foliage, and verify soil moisture morning and evening.",
    });
  } else if (forecastMaxTemp >= 33 && currentTemp < 33) {
    generalAlerts.push({
      severity: "advisory",
      type: "extreme_heat",
      title: "High Heat Expected Ahead",
      message: `Temperatures will climb up to ${forecastMaxTemp}°C over the next 48 hours.`,
      recommendation: "Ensure plants are well-watered before the heat peaks.",
    });
  }

  // Extreme Humidity Alerts
  if (currentHumidity <= 28) {
    generalAlerts.push({
      severity: "warning",
      type: "low_humidity",
      title: "Critically Dry Air Alert",
      message: `Relative humidity has fallen to ${currentHumidity}%. Tropical foliage plants will experience rapid transpiration, leaf margin browning, and spider mite risk.`,
      recommendation: "Run a room humidifier, mist foliage gently, or group plants together on moist pebble trays.",
    });
  } else if (currentHumidity >= 88) {
    generalAlerts.push({
      severity: "advisory",
      type: "high_humidity",
      title: "High Atmospheric Humidity Alert",
      message: `Air humidity is very high at ${currentHumidity}%. Soil will take substantially longer to dry out, increasing root rot risks.`,
      recommendation: "Increase room ventilation and hold off on watering until the topsoil dries.",
    });
  }

  // Heavy Rain / Downpour Alert
  if (totalRain48h >= 25 || weather.current.precipitation >= 5) {
    generalAlerts.push({
      severity: "advisory",
      type: "heavy_rain",
      title: "Heavy Rainfall Alert",
      message: `Significant precipitation (${totalRain48h}mm forecast) can waterlog potted plants without adequate drainage.`,
      recommendation: "Move outdoor succulents and poorly draining pots under a covered patio or eaves.",
    });
  }

  // 2. Plant-by-Plant Evaluation
  plants.forEach((plant) => {
    const tempRange = parsePlantTemperatureRange(
      plant.plantData?.careInstructions?.humidityAndTemperature?.idealTemp,
      plant.plantData?.careInstructions?.humidityAndTemperature?.minTemp
    );
    const humRange = parsePlantHumidityRange(
      plant.plantData?.careInstructions?.humidityAndTemperature?.humidityRange
    );

    // Plant Cold Shock Check
    if (currentTemp < 4) {
      risks.push({
        plantId: plant.id,
        nickname: plant.nickname,
        commonName: plant.plantData?.commonName || plant.nickname,
        imageUrl: plant.imageUrl,
        location: plant.location,
        severity: "extreme",
        type: "cold_freeze",
        title: "Cold Freeze Threat",
        message: `${plant.nickname} is exposed to ${currentTemp}°C, well below its safe minimum of ${tempRange.minC}°C. Risk of cell freezing and root collapse.`,
        recommendation: "Relocate indoors immediately to a warm area (above 16°C). Avoid cold drafts.",
        currentValue: `${currentTemp}°C`,
        safeRange: `Min ${tempRange.minC}°C (${tempRange.minF}°F)`,
        diffAmount: Math.round((tempRange.minC - currentTemp) * 10) / 10,
      });
    } else if (currentTemp < tempRange.minC) {
      const diff = Math.round((tempRange.minC - currentTemp) * 10) / 10;
      const isSevere = diff >= 4;
      risks.push({
        plantId: plant.id,
        nickname: plant.nickname,
        commonName: plant.plantData?.commonName || plant.nickname,
        imageUrl: plant.imageUrl,
        location: plant.location,
        severity: isSevere ? "extreme" : "warning",
        type: "cold_freeze",
        title: "Below Safe Temperature",
        message: `${plant.nickname} is ${diff}°C below its minimum safe temperature (${tempRange.minC}°C). Growth will halt and leaves may yellow or drop.`,
        recommendation: "Move to a warmer spot away from uninsulated windows and air conditioning drafts.",
        currentValue: `${currentTemp}°C`,
        safeRange: `${tempRange.minC}°C - ${tempRange.maxC}°C`,
        diffAmount: diff,
      });
    }

    // Plant Heatwave Check
    if (currentTemp > tempRange.maxC) {
      const diff = Math.round((currentTemp - tempRange.maxC) * 10) / 10;
      const isSevere = currentTemp >= 34 || diff >= 5;
      risks.push({
        plantId: plant.id,
        nickname: plant.nickname,
        commonName: plant.plantData?.commonName || plant.nickname,
        imageUrl: plant.imageUrl,
        location: plant.location,
        severity: isSevere ? "extreme" : "warning",
        type: "extreme_heat",
        title: "High Heat & Scorch Risk",
        message: `${plant.nickname} is ${diff}°C above its maximum tolerance (${tempRange.maxC}°C). Risk of leaf crisping, wilting, and thermal stress.`,
        recommendation: "Filter direct sunlight with sheer curtains, ensure soil does not dry to bone, and mist foliage.",
        currentValue: `${currentTemp}°C`,
        safeRange: `${tempRange.minC}°C - ${tempRange.maxC}°C`,
        diffAmount: diff,
      });
    }

    // Plant Humidity Check: Critically Low
    if (currentHumidity < humRange.minHumidity) {
      const diff = humRange.minHumidity - currentHumidity;
      // Trigger if plant prefers high humidity or current humidity is noticeably dry
      if (humRange.minHumidity >= 45 || currentHumidity <= 32) {
        const isSevere = currentHumidity <= 28 && humRange.minHumidity >= 50;
        risks.push({
          plantId: plant.id,
          nickname: plant.nickname,
          commonName: plant.plantData?.commonName || plant.nickname,
          imageUrl: plant.imageUrl,
          location: plant.location,
          severity: isSevere ? "warning" : "advisory",
          type: "low_humidity",
          title: "Low Humidity Stress",
          message: `Current humidity (${currentHumidity}%) is lower than ${plant.nickname}'s ideal range (${humRange.minHumidity}% - ${humRange.maxHumidity}%). Causes brown leaf tips.`,
          recommendation: "Place on a water & pebble tray, use an ultrasonic room humidifier, or cluster with other plants.",
          currentValue: `${currentHumidity}%`,
          safeRange: `${humRange.minHumidity}% - ${humRange.maxHumidity}%`,
          diffAmount: diff,
        });
      }
    }

    // Plant Humidity Check: Excessively High for Succulents / Cacti
    const isSucculent =
      plant.plantData?.family?.toLowerCase().includes("cact") ||
      plant.plantData?.family?.toLowerCase().includes("crassul") ||
      plant.plantData?.plantType?.toLowerCase().includes("succulent") ||
      plant.plantData?.plantType?.toLowerCase().includes("cactus");

    if (currentHumidity >= 80 && isSucculent) {
      risks.push({
        plantId: plant.id,
        nickname: plant.nickname,
        commonName: plant.plantData?.commonName || plant.nickname,
        imageUrl: plant.imageUrl,
        location: plant.location,
        severity: "warning",
        type: "high_humidity",
        title: "Damp Air & Rot Risk",
        message: `${plant.nickname} is an arid/succulent plant exposed to excessive humidity (${currentHumidity}%). High fungal and stem rot vulnerability.`,
        recommendation: "Ensure excellent air movement, withhold watering, and avoid enclosed humid terrariums.",
        currentValue: `${currentHumidity}%`,
        safeRange: "Dry to moderate (< 50%)",
      });
    }
  });

  // Sort risks: extreme first, then warning, then advisory
  const severityScore = { extreme: 3, warning: 2, advisory: 1 };
  risks.sort((a, b) => severityScore[b.severity] - severityScore[a.severity]);

  const extremeCount = risks.filter((r) => r.severity === "extreme").length + generalAlerts.filter((g) => g.severity === "extreme").length;
  const warningCount = risks.filter((r) => r.severity === "warning").length + generalAlerts.filter((g) => g.severity === "warning").length;
  const advisoryCount = risks.filter((r) => r.severity === "advisory").length + generalAlerts.filter((g) => g.severity === "advisory").length;
  const totalAtRisk = new Set(risks.map((r) => r.plantId)).size;

  let overallStatus: "extreme" | "warning" | "advisory" | "optimal" = "optimal";
  if (extremeCount > 0) overallStatus = "extreme";
  else if (warningCount > 0) overallStatus = "warning";
  else if (advisoryCount > 0) overallStatus = "advisory";

  // Formulate primary banner alert
  let primaryAlert: { title: string; description: string; severity: RiskSeverity } | null = null;
  if (extremeCount > 0) {
    const firstExtreme = risks.find((r) => r.severity === "extreme") || generalAlerts.find((g) => g.severity === "extreme");
    primaryAlert = {
      title: firstExtreme?.title || "Extreme Weather Danger",
      description:
        totalAtRisk > 0
          ? `${totalAtRisk} plant${totalAtRisk > 1 ? "s" : ""} at severe risk from current weather conditions (${weather.location.name}: ${currentTemp}°C, ${currentHumidity}% humidity).`
          : `Dangerous weather conditions detected in ${weather.location.name} (${currentTemp}°C, ${currentHumidity}% humidity). Protect sensitive plants.`,
      severity: "extreme",
    };
  } else if (warningCount > 0) {
    const firstWarn = risks.find((r) => r.severity === "warning") || generalAlerts.find((g) => g.severity === "warning");
    primaryAlert = {
      title: firstWarn?.title || "Weather Care Advisory",
      description:
        totalAtRisk > 0
          ? `${totalAtRisk} plant${totalAtRisk > 1 ? "s" : ""} need climate attention in ${weather.location.name} (${currentTemp}°C, ${currentHumidity}% humidity).`
          : `Local weather alert in ${weather.location.name}: ${firstWarn?.message || "Check outdoor plants."}`,
      severity: "warning",
    };
  }

  return {
    overallStatus,
    extremeCount,
    warningCount,
    advisoryCount,
    totalAtRisk,
    risks,
    generalAlerts,
    primaryAlert,
  };
}

/**
 * Utility to convert Celsius to Fahrenheit
 */
export function celsiusToFahrenheit(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}

/**
 * Format temperature with unit
 */
export function formatTemperature(c: number, unit: "C" | "F"): string {
  if (unit === "F") {
    return `${celsiusToFahrenheit(c)}°F`;
  }
  return `${Math.round(c * 10) / 10}°C`;
}

/**
 * Legacy direct fetcher for backwards compatibility
 */
export async function fetchLiveWeather(
  params: { lat?: number; lon?: number; city?: string }
): Promise<WeatherData> {
  const searchParams = new URLSearchParams();
  if (params.lat !== undefined && params.lon !== undefined) {
    searchParams.set("lat", String(params.lat));
    searchParams.set("lon", String(params.lon));
  }
  if (params.city) {
    searchParams.set("city", params.city);
  }

  const res = await fetch(`/api/weather?${searchParams.toString()}`);
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(errData?.error || `Weather request failed (${res.status})`);
  }

  const data = await res.json();
  if (!data.success || !data.weather) {
    throw new Error(data.error || "Invalid weather response format");
  }

  return data.weather as WeatherData;
}
