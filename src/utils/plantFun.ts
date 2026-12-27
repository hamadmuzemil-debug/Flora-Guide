import { PlantData, PlantPersonality, SavedPlant, ToxicityInfo } from "../types";

// ============================================================
// 1. Direct Camera / File Upload Compression & Validation
// ============================================================

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const TARGET_DATA_URL_MAX_CHARS = 320_000; // Fits safely under Firestore 500KB rule & 1MB doc limit

export async function compressImageFile(
  file: File,
  maxDim = 960,
  initialQuality = 0.78
): Promise<{ dataUrl: string; mimeType: string }> {
  if (!file || !file.type || !ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
    throw new Error("Please choose a JPEG, PNG, WebP, or GIF photo.");
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("Photo is too large (max 15 MB). Please pick a smaller image.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read this image file. Try another photo."));
      el.src = objectUrl;
    });

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) {
      throw new Error("Invalid image dimensions.");
    }

    let scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
    let quality = initialQuality;
    let dataUrl = "";

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Your browser could not process this photo.");
    }

    for (let attempt = 0; attempt < 4; attempt++) {
      const w = Math.max(1, Math.round(srcWidth * scale));
      const h = Math.max(1, Math.round(srcHeight * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= TARGET_DATA_URL_MAX_CHARS) {
        break;
      }
      quality = Math.max(0.5, quality - 0.12);
      scale = scale * 0.82;
    }

    return { dataUrl, mimeType: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// ============================================================
// 2. Room, Light Level & Pet-Safety Helpers
// ============================================================

export const PLANT_ROOMS = [
  "Living Room",
  "Bedroom",
  "Kitchen",
  "Bathroom",
  "Office",
  "Balcony / Patio",
  "Hallway",
  "Other",
] as const;

export type PlantRoom = (typeof PLANT_ROOMS)[number];

export type LightBucket = "low" | "medium" | "bright" | "direct";

export const LIGHT_BUCKET_LABELS: Record<LightBucket, string> = {
  low: "Low Light",
  medium: "Medium Light",
  bright: "Bright Indirect",
  direct: "Direct Sun",
};

export function inferRoomFromLocation(location?: string): PlantRoom {
  if (!location) return "Living Room";
  const lower = location.toLowerCase();
  if (lower.includes("bed")) return "Bedroom";
  if (lower.includes("kitchen") || lower.includes("pantry")) return "Kitchen";
  if (lower.includes("bath") || lower.includes("shower")) return "Bathroom";
  if (lower.includes("office") || lower.includes("desk") || lower.includes("study")) return "Office";
  if (
    lower.includes("balcon") ||
    lower.includes("patio") ||
    lower.includes("outdoor") ||
    lower.includes("porch") ||
    lower.includes("garden") ||
    lower.includes("deck")
  ) {
    return "Balcony / Patio";
  }
  if (lower.includes("hall") || lower.includes("entry") || lower.includes("foyer")) return "Hallway";
  if (lower.includes("living") || lower.includes("sunroom") || lower.includes("studio")) {
    return "Living Room";
  }
  return "Living Room";
}

export function resolvePlantRoom(plant: Pick<SavedPlant, "room" | "location">): string {
  if (plant.room && plant.room.trim()) return plant.room.trim();
  return inferRoomFromLocation(plant.location);
}

export function classifyLightNeed(lightLevel?: string): LightBucket {
  const s = (lightLevel || "").toLowerCase();
  const hasDirectSun = /\bdirect\b/.test(s) || s.includes("full sun") || s.includes("high sun");
  if (hasDirectSun && (!s.includes("indirect") || s.includes("partial sun"))) {
    return "direct";
  }
  if (s.includes("partial sun")) return "direct";
  if (s.includes("low") || s.includes("shade") || s.includes("dim")) return "low";
  if (s.includes("medium") || s.includes("moderate")) return "medium";
  if (s.includes("bright") || s.includes("indirect") || s.includes("filtered")) return "bright";
  return "medium";
}

export interface PetSafetyInfo {
  isCatSafe: boolean;
  isDogSafe: boolean;
  isPetSafe: boolean;
  status: "pet-safe" | "cat-only" | "dog-only" | "caution";
  label: string;
  shortLabel: string;
}

export function getPetSafetyInfo(toxicity?: ToxicityInfo): PetSafetyInfo {
  const isCatSafe = !toxicity?.toxicToCats;
  const isDogSafe = !toxicity?.toxicToDogs;
  const isPetSafe = isCatSafe && isDogSafe;

  if (isPetSafe) {
    return {
      isCatSafe: true,
      isDogSafe: true,
      isPetSafe: true,
      status: "pet-safe",
      label: "Safe for cats & dogs",
      shortLabel: "Pet-safe",
    };
  }
  if (isCatSafe && !isDogSafe) {
    return {
      isCatSafe: true,
      isDogSafe: false,
      isPetSafe: false,
      status: "cat-only",
      label: "Cat-safe · Toxic to dogs",
      shortLabel: "Cat-safe only",
    };
  }
  if (!isCatSafe && isDogSafe) {
    return {
      isCatSafe: false,
      isDogSafe: true,
      isPetSafe: false,
      status: "dog-only",
      label: "Dog-safe · Toxic to cats",
      shortLabel: "Dog-safe only",
    };
  }
  return {
    isCatSafe: false,
    isDogSafe: false,
    isPetSafe: false,
    status: "caution",
    label: "Keep away from cats & dogs",
    shortLabel: "Pet caution",
  };
}

export interface RoomSummaryItem {
  room: string;
  count: number;
  petSafeCount: number;
  cautionCount: number;
  lowLightCount: number;
  brightCount: number;
}

export function getRoomSummary(plants: SavedPlant[]): RoomSummaryItem[] {
  const map = new Map<string, RoomSummaryItem>();
  plants.forEach((plant) => {
    const room = resolvePlantRoom(plant);
    const existing = map.get(room) || {
      room,
      count: 0,
      petSafeCount: 0,
      cautionCount: 0,
      lowLightCount: 0,
      brightCount: 0,
    };
    existing.count += 1;
    const pet = getPetSafetyInfo(plant.plantData?.toxicity);
    if (pet.isPetSafe) {
      existing.petSafeCount += 1;
    } else {
      existing.cautionCount += 1;
    }
    const light = classifyLightNeed(plant.plantData?.careInstructions?.light?.level);
    if (light === "low" || light === "medium") {
      existing.lowLightCount += 1;
    } else {
      existing.brightCount += 1;
    }
    map.set(room, existing);
  });

  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

// ============================================================
// 3. Plant Personality & Name Generator
// ============================================================

const NAMES_TROPICAL = [
  "Milo",
  "Fernie",
  "Ziggy",
  "Pebble",
  "Clover",
  "Mossy",
  "Sora",
  "Luna",
  "Sprout",
  "Olive",
  "Marlowe",
  "Bramble",
  "Kai",
  "Wren",
  "Linden",
];

const NAMES_DRAMATIC = [
  "Duchess Dew",
  "Velvet Diva",
  "Lord Leafington",
  "Madame Mist",
  "Drama Llama",
  "Sir Droopsalot",
  "Countess Curl",
  "Baroness Bloom",
  "Picasso Leaf",
  "Cleo",
];

const NAMES_DESERT = [
  "Prickles",
  "Spike",
  "Dune",
  "Sunny",
  "Agave Joe",
  "Pebbles",
  "Canyon",
  "Sol",
  "Nopal",
  "Biscuit",
];

const NAMES_PET_SAFE = [
  "Pip",
  "Mochi",
  "Honey",
  "Peanut",
  "Willow",
  "Daisy",
  "Basil",
  "Bean",
  "Toby",
  "Juniper",
];

const NAMES_TRAILING = [
  "Cascade",
  "Tangle",
  "Vinnie",
  "Rapunzel",
  "Ivy Lee",
  "Drifter",
  "Ribbon",
  "Grove",
  "Zephyr",
  "Whisper",
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generatePlantName(plantData: PlantData, seedOffset = 0): string {
  const combined = `${plantData?.commonName || ""} ${plantData?.scientificName || ""} ${
    plantData?.plantType || ""
  } ${plantData?.family || ""}`.toLowerCase();

  let pool = NAMES_TROPICAL;
  if (combined.includes("cactus") || combined.includes("succulent") || combined.includes("aloe") || combined.includes("agave")) {
    pool = NAMES_DESERT;
  } else if (combined.includes("calathea") || combined.includes("maranta") || combined.includes("ficus") || combined.includes("fiddle")) {
    pool = NAMES_DRAMATIC;
  } else if (combined.includes("vine") || combined.includes("pothos") || combined.includes("ivy") || combined.includes("trailing") || combined.includes("philodendron")) {
    pool = NAMES_TRAILING;
  } else if (!plantData?.toxicity?.toxicToCats && !plantData?.toxicity?.toxicToDogs) {
    pool = NAMES_PET_SAFE;
  }

  const base = hashString(plantData?.scientificName || plantData?.commonName || "flora");
  return pool[(base + seedOffset) % pool.length];
}

const PERSONALITY_ARCHETYPES: PlantPersonality[] = [
  {
    title: "The Sun-Chasing Optimist",
    archetype: "Solar Enthusiast",
    tagline: "Lives for golden-hour window light and thrives on steady mornings.",
    vibe: "Bright · Social · Easygoing",
  },
  {
    title: "The Cozy Introvert",
    archetype: "Shade Lounger",
    tagline: "Happy in a quiet corner with soft light and zero fuss.",
    vibe: "Calm · Low-light · Chill",
  },
  {
    title: "The Humidity Diva",
    archetype: "Spa Connoisseur",
    tagline: "Will dramatically curl a leaf if the air gets dry—filtered water only, darling.",
    vibe: "Lush · Sensitive · Iconic",
  },
  {
    title: "The Stoic Desert Nomad",
    archetype: "Minimalist Survivor",
    tagline: "Forgives you when you forget watering week. Thrives on bright sun and patience.",
    vibe: "Resilient · Dry · Chill",
  },
  {
    title: "The Gentle Roommate",
    archetype: "Pet-Safe Sweetheart",
    tagline: "Zero drama and safe around curious paws, whiskers, and naps on the sofa.",
    vibe: "Safe · Warm · Friendly",
  },
  {
    title: "The Canopy Showstopper",
    archetype: "Living Sculpture",
    tagline: "Grows bold architectural leaves that steal every photo in the room.",
    vibe: "Bold · Statement · Vigorous",
  },
  {
    title: "The Easygoing Climber",
    archetype: "Shelf Explorer",
    tagline: "Quietly reaches for every sunlit inch and looks great trailing off a bookcase.",
    vibe: "Trailing · Adventurous · Relaxed",
  },
  {
    title: "The Sensitive Artist",
    archetype: "Rhythm Keeper",
    tagline: "Prefers consistent watering rituals and rewards patience with glossy new shoots.",
    vibe: "Thoughtful · Structured · Rewarding",
  },
];

export function generatePlantPersonality(plantData: PlantData, seedOffset = 0): PlantPersonality {
  if (seedOffset > 0) {
    const idx =
      (hashString(plantData?.commonName || "plant") + seedOffset) %
      PERSONALITY_ARCHETYPES.length;
    return PERSONALITY_ARCHETYPES[idx];
  }

  const combined = `${plantData?.commonName || ""} ${plantData?.scientificName || ""} ${
    plantData?.plantType || ""
  }`.toLowerCase();
  const light = classifyLightNeed(plantData?.careInstructions?.light?.level);
  const humidity = (plantData?.careInstructions?.humidityAndTemperature?.humidityRange || "").toLowerCase();
  const difficulty = (plantData?.difficultyLevel || "").toLowerCase();
  const isPetSafe = !plantData?.toxicity?.toxicToCats && !plantData?.toxicity?.toxicToDogs;

  if (
    combined.includes("cactus") ||
    combined.includes("succulent") ||
    combined.includes("snake") ||
    combined.includes("sansevieria") ||
    combined.includes("zz")
  ) {
    return PERSONALITY_ARCHETYPES[3]; // Stoic Desert Nomad
  }
  if (combined.includes("calathea") || combined.includes("fern") || humidity.includes("70") || humidity.includes("80")) {
    return PERSONALITY_ARCHETYPES[2]; // Humidity Diva
  }
  if (combined.includes("vine") || combined.includes("pothos") || combined.includes("trailing") || combined.includes("ivy")) {
    return PERSONALITY_ARCHETYPES[6]; // Easygoing Climber
  }
  if (combined.includes("monstera") || combined.includes("fiddle") || combined.includes("ficus") || combined.includes("palm")) {
    return PERSONALITY_ARCHETYPES[5]; // Canopy Showstopper
  }
  if (isPetSafe) {
    return PERSONALITY_ARCHETYPES[4]; // Gentle Roommate
  }
  if (light === "low") {
    return PERSONALITY_ARCHETYPES[1]; // Cozy Introvert
  }
  if (light === "direct") {
    return PERSONALITY_ARCHETYPES[0]; // Sun-Chasing Optimist
  }
  if (difficulty.includes("advanced") || difficulty.includes("intermediate")) {
    return PERSONALITY_ARCHETYPES[7]; // Sensitive Artist
  }
  return PERSONALITY_ARCHETYPES[0];
}

export function getPlantPersonality(plant: SavedPlant): PlantPersonality {
  if (plant.personality?.title) return plant.personality;
  return generatePlantPersonality(plant.plantData);
}

// ============================================================
// 4. Watering Care Streak Calculator
// ============================================================

function toDateKey(date: Date | string): string {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date;
  }
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) {
    return new Date().toISOString().split("T")[0];
  }
  return d.toISOString().split("T")[0];
}

function diffDaysBetweenKeys(aKey: string, bKey: string): number {
  const a = new Date(`${aKey}T00:00:00.000Z`).getTime();
  const b = new Date(`${bKey}T00:00:00.000Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export interface StreakUpdateResult {
  wateringStreak: number;
  bestWateringStreak: number;
  lastOnTimeWateredDate: string;
  wateringHistory: string[];
  wasOnTime: boolean;
  wasAlreadyWateredToday: boolean;
}

export function calculateWateringStreakOnWater(
  plant: SavedPlant,
  nowDate: Date = new Date()
): StreakUpdateResult {
  const todayKey = toDateKey(nowDate);
  const existingHistory = Array.isArray(plant.wateringHistory) ? plant.wateringHistory : [];
  const prevStreak = typeof plant.wateringStreak === "number" ? plant.wateringStreak : 0;
  const prevBest = typeof plant.bestWateringStreak === "number" ? plant.bestWateringStreak : prevStreak;

  // Same-day repeat watering doesn't double-count the streak
  if (plant.lastOnTimeWateredDate === todayKey || existingHistory.includes(todayKey)) {
    const keptStreak = Math.max(1, prevStreak);
    return {
      wateringStreak: keptStreak,
      bestWateringStreak: Math.max(prevBest, keptStreak),
      lastOnTimeWateredDate: todayKey,
      wateringHistory: existingHistory.slice(-30),
      wasOnTime: true,
      wasAlreadyWateredToday: true,
    };
  }

  const interval = Math.max(1, plant.wateringIntervalDays || 7);
  const lastKey = plant.lastWateredDate ? toDateKey(plant.lastWateredDate) : null;
  // Grace window: +1 day past due date counts as on time
  const isOnTime = !lastKey || diffDaysBetweenKeys(lastKey, todayKey) <= interval + 1;

  const nextStreak = isOnTime ? Math.max(0, prevStreak) + 1 : 1;
  const nextBest = Math.max(prevBest, nextStreak);
  const nextHistory = [...existingHistory.filter((d) => d !== todayKey), todayKey].slice(-30);

  return {
    wateringStreak: nextStreak,
    bestWateringStreak: nextBest,
    lastOnTimeWateredDate: todayKey,
    wateringHistory: nextHistory,
    wasOnTime: isOnTime,
    wasAlreadyWateredToday: false,
  };
}

export interface GardenStreakSummary {
  totalActiveStreaks: number;
  bestStreak: number;
  plantsOnStreakCount: number;
  topStreakPlant: SavedPlant | null;
}

export function getGardenStreakSummary(plants: SavedPlant[]): GardenStreakSummary {
  let totalActiveStreaks = 0;
  let bestStreak = 0;
  let plantsOnStreakCount = 0;
  let topStreakPlant: SavedPlant | null = null;

  for (const p of plants) {
    const current = typeof p.wateringStreak === "number" ? p.wateringStreak : 0;
    const best = typeof p.bestWateringStreak === "number" ? p.bestWateringStreak : current;
    if (current > 0) {
      totalActiveStreaks += current;
      plantsOnStreakCount += 1;
    }
    if (best > bestStreak) {
      bestStreak = best;
    }
    if (!topStreakPlant || current > (topStreakPlant.wateringStreak || 0)) {
      if (current > 0) {
        topStreakPlant = p;
      }
    }
  }

  return {
    totalActiveStreaks,
    bestStreak,
    plantsOnStreakCount,
    topStreakPlant,
  };
}
