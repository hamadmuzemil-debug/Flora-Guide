export interface ToxicityInfo {
  toxicToCats: boolean;
  toxicToDogs: boolean;
  toxicToHumans: boolean;
  details: string;
}

export interface HealthAssessment {
  status: "Healthy" | "Mild Distress" | "Needs Attention" | "Critical" | string;
  leafCondition: string;
  visibleIssues: string[];
  recoverySteps: string[];
}

export interface LightCare {
  level: string;
  hoursPerDay: string;
  placementTips: string;
  avoid: string;
}

export interface WateringCare {
  frequency: string;
  method: string;
  winterAdjustment: string;
  moistureLevel: string;
  waterType: string;
}

export interface SoilCare {
  idealSoilMix: string;
  phRange: string;
  drainageImportance: string;
}

export interface TempHumidityCare {
  idealTemp: string;
  minTemp: string;
  humidityRange: string;
  humidityTips: string;
}

export interface FertilizingCare {
  frequency: string;
  type: string;
  winterRule: string;
}

export interface PruningCare {
  pruningTips: string;
  leafCleaning: string;
}

export interface PropagationCare {
  bestMethods: string[];
  bestSeason: string;
  stepByStep: string;
}

export interface RepottingCare {
  frequency: string;
  potSizeRecommendation: string;
  signsNeeded: string[];
}

export interface CareInstructions {
  light: LightCare;
  watering: WateringCare;
  soil: SoilCare;
  humidityAndTemperature: TempHumidityCare;
  fertilizing: FertilizingCare;
  pruningAndCleaning: PruningCare;
  propagation: PropagationCare;
  repotting: RepottingCare;
}

export interface PlantProblem {
  symptom: string;
  probableCause: string;
  solution: string;
}

export interface PlantData {
  isPlant?: boolean;
  notPlantMessage?: string;
  commonName: string;
  scientificName: string;
  family: string;
  alternateNames?: string[];
  confidenceScore: number;
  confidenceSummary?: string;
  plantType: string;
  difficultyLevel: "Beginner" | "Intermediate" | "Advanced" | string;
  growthRate: string;
  maxSize: string;
  toxicity: ToxicityInfo;
  healthAssessment: HealthAssessment;
  careInstructions: CareInstructions;
  commonProblems: PlantProblem[];
  quickChecklist: string[];
  botanicalTrivia?: string;
  safetyNote?: string;
  edibilityWarning?: string;
}

export interface GrowthLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  heightCm: number; // in cm
  leafCount: number;
  notes?: string;
  photoUrl?: string;
}

export interface PlantPersonality {
  title: string;
  archetype: string;
  tagline: string;
  vibe: string;
}

export interface SavedPlant {
  id: string;
  nickname: string;
  plantData: PlantData;
  imageUrl: string;
  dateAdded: string;
  lastWateredDate: string;
  wateringIntervalDays: number;
  lastFertilizedDate?: string;
  fertilizingIntervalDays?: number;
  location: string;
  room?: string;
  personality?: PlantPersonality;
  wateringStreak?: number;
  bestWateringStreak?: number;
  lastOnTimeWateredDate?: string;
  wateringHistory?: string[]; // YYYY-MM-DD, capped at 30 recent dates
  notes?: string;
  healthScore?: number; // 0 to 100
  growthLogs?: GrowthLogEntry[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: string;
}

export type ChatPersona = "botanist" | "doctor" | "urban" | "organic";
export type ModelSpeed = "fast" | "balanced" | "deep";

export interface LeafDiagnosis {
  isPlant?: boolean;
  notPlantMessage?: string;
  diagnosisTitle: string;
  severity: "Low" | "Moderate" | "High" | "Critical";
  primaryCause: string;
  affectedParts: string[];
  contributingFactors: string[];
  treatmentPlan: Array<{
    step: number;
    title: string;
    description: string;
  }>;
  prognosis: string;
  estimatedRecoveryTime: string;
  confidence?: "low" | "medium" | "high";
  possibleCauses?: string[];
  supportingEvidence?: string[];
  needsMoreInfo?: boolean;
  followUpQuestions?: string[];
  safetyNote?: string;
}

export interface WeatherCurrent {
  temperature: number; // in Celsius
  humidity: number; // in %
  precipitation: number; // in mm
  weatherCode: number;
  weatherDescription: string;
  isDay: boolean;
}

export interface WeatherHourlyPoint {
  time: string;
  temperature: number;
  humidity: number;
  precipitationProbability: number;
  precipitation: number;
}

export interface WeatherForecastSummary {
  maxPrecipitationProbability48h: number;
  totalPrecipitation48h: number;
  willRainSoon: boolean; // >30% rain chance
  minTemp48h: number;
  maxTemp48h: number;
  avgHumidity48h: number;
  hourly: WeatherHourlyPoint[];
}

export interface WeatherData {
  location: {
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
  };
  current: WeatherCurrent;
  forecast: WeatherForecastSummary;
  fetchedAt: string;
}
