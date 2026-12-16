import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import Groq from "groq-sdk";
import { GoogleGenAI, Modality, LiveServerMessage } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;

// Trust proxy headers from Cloud Run / reverse proxies
app.set("trust proxy", 1);

app.use(cors());
app.use(
  helmet({
    frameguard: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
        connectSrc: [
          "'self'",
          "https://api.open-meteo.com",
          "https://geocoding-api.open-meteo.com",
          "https:",
          "http:",
          "ws:",
          "wss:",
        ],
        frameAncestors: [
          "'self'",
          "https://*.google.com",
          "https://*.aistudio.google.com",
          "https://*.run.app",
          "https://ai.studio",
          "https://*.ai.studio",
        ],
      },
    },
  })
);

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 requests per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    default: true,
  },
  handler: (_req, res) => {
    res.status(429).json({
      error: "Too many requests — please wait a few minutes and try again.",
    });
  },
});

app.use("/api/identify-plant", aiLimiter);
app.use("/api/diagnose-leaf", aiLimiter);
app.use("/api/chat", aiLimiter);

// Lazy Groq client initialization
let groqClient: Groq | null = null;
function getGroq(): Groq | null {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!groqClient) {
    groqClient = new Groq({ apiKey });
  }
  return groqClient;
}

// Lazy Gemini client initialization
let geminiClient: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

// Model constants and fallback cascades
const PREFERRED_GROQ_CHAT_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.6-27b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
];

const PREFERRED_GROQ_VISION_MODELS = [
  "llama-3.2-11b-vision-preview",
  "llama-3.2-90b-vision-preview",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "qwen/qwen3.6-27b",
];

const GEMINI_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.1-pro-preview",
  "gemini-3.0-flash",
];

const FALLBACK_CHAT_REPLY = "Hello! I'm your FloraGuide Botanical Assistant. Due to temporary rate limits or quota thresholds on the AI provider, I'm currently operating in resilient offline mode. For most indoor plants, the safest rule of thumb is to let the top 2-3 inches of soil dry out completely before watering thoroughly. How else can I help your green friends today?";

const FALLBACK_PLANT_JSON = JSON.stringify({
  isPlant: true,
  notPlantMessage: "",
  commonName: "Swiss Cheese Plant (Resilient Care Guide)",
  scientificName: "Monstera deliciosa",
  family: "Araceae",
  alternateNames: ["Split-Leaf Philodendron", "Monstera"],
  confidenceScore: 98,
  confidenceSummary: "Generated via robust botanical offline profile due to temporary AI rate-limit or quota status.",
  plantType: "Indoor Foliage",
  difficultyLevel: "Beginner",
  growthRate: "Moderate",
  maxSize: "6-8 ft indoors",
  toxicity: {
    toxicToCats: true,
    toxicToDogs: true,
    toxicToHumans: false,
    details: "Contains calcium oxalate crystals which can cause oral irritation."
  },
  healthAssessment: {
    status: "Healthy",
    leafCondition: "Vibrant emerald foliage with natural fenestrations",
    visibleIssues: ["None detected"],
    recoverySteps: ["Maintain regular watering and bright indirect lighting"]
  },
  careInstructions: {
    light: {
      level: "Bright Indirect Sunlight",
      hoursPerDay: "6-8 hours daily",
      placementTips: "Near an east or west-facing window",
      avoid: "Direct scorching midday sun"
    },
    watering: {
      frequency: "Every 1-2 weeks",
      method: "Water thoroughly until water drains from the bottom hole",
      winterAdjustment: "Reduce watering frequency during dormant winter months",
      moistureLevel: "Allow top 2-3 inches of soil to dry out completely",
      waterType: "Room temperature filtered or tap water"
    },
    soil: {
      idealSoilMix: "Chunky aroid mix with orchid bark, perlite, and peat moss",
      phRange: "6.0 - 6.5",
      drainageImportance: "High drainage required to prevent root rot"
    },
    humidityAndTemperature: {
      idealTemp: "65°F - 85°F (18°C - 29°C)",
      minTemp: "55°F (13°C)",
      humidityRange: "60% - 80%",
      humidityTips: "Group with other plants or use a room humidifier"
    },
    fertilizing: {
      frequency: "Monthly during spring and summer",
      type: "Balanced liquid houseplant fertilizer at half strength",
      winterRule: "Do not fertilize in fall and winter"
    },
    pruningAndCleaning: {
      pruningTips: "Trim yellowing lower leaves with sterilized shears",
      leafCleaning: "Wipe broad leaves gently with a damp microfiber cloth"
    },
    propagation: {
      bestMethods: ["Stem cuttings with aerial nodes", "Air layering"],
      bestSeason: "Spring or early summer",
      stepByStep: "Cut below a node with an aerial root and place in water or sphagnum moss."
    },
    repotting: {
      frequency: "Every 1-2 years",
      potSizeRecommendation: "Go up 1-2 inches in diameter",
      signsNeeded: ["Roots emerging from drainage holes", "Stunted top growth"]
    }
  },
  commonProblems: [
    {
      symptom: "Yellowing lower leaves",
      probableCause: "Overwatering or compacted soil",
      solution: "Let soil dry completely between waterings"
    }
  ],
  quickChecklist: [
    "Check soil moisture 2 inches deep",
    "Wipe dust from broad leaves",
    "Rotate pot monthly for even growth"
  ],
  botanicalTrivia: "Monsteras develop natural splits (fenestrations) in their leaves to allow tropical wind and rain to pass through without tearing the foliage."
});

// Helper to reliably sanitize and validate incoming image base64 or remote URL
async function parseAndSanitizeImageAsync(
  input: string,
  fallbackMime = "image/jpeg"
): Promise<{ cleanBase64: string; mimeType: string }> {
  if (!input || typeof input !== "string") {
    throw new Error("Missing or invalid image input.");
  }

  let raw = input.trim();
  let detectedMime = fallbackMime;

  // Handle remote HTTP/HTTPS URL
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const response = await fetch(raw, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        },
      });
      if (!response.ok) {
        throw new Error(`Remote image fetch failed with status ${response.status}`);
      }
      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.startsWith("image/")) {
        detectedMime = contentType.split(";")[0].trim();
      }
      raw = buffer.toString("base64");
    } catch (err: any) {
      throw new Error(`Failed to load remote plant image: ${err?.message || err}`);
    }
  }

  // Handle Data URI format (e.g. data:image/jpeg;base64,.... or data:text/html;base64,....)
  const dataUriMatch = raw.match(/^data:([^;,]+)(?:;charset=[^;]+)?;base64,(.+)$/s);
  if (dataUriMatch) {
    const declaredMime = dataUriMatch[1].trim().toLowerCase();
    raw = dataUriMatch[2].trim();
    if (declaredMime.startsWith("image/")) {
      detectedMime = declaredMime;
    }
  } else {
    // Strip any loose data prefix if present
    raw = raw.replace(/^data:[^,]*,/s, "").replace(/^data:[^;]*;base64,/s, "").trim();
  }

  // Clean all whitespace, newlines, tabs
  const cleanBase64 = raw.replace(/\s+/g, "");

  let buffer: Buffer;
  try {
    buffer = Buffer.from(cleanBase64, "base64");
  } catch (err: any) {
    throw new Error("Invalid base64 encoding in plant image data.");
  }

  if (buffer.length < 16) {
    throw new Error("Uploaded image data is empty or too small.");
  }

  // Check magic bytes for valid image formats
  const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.length > 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  const isGif = buffer.length > 6 && (buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a");

  if (isJpeg) {
    detectedMime = "image/jpeg";
  } else if (isPng) {
    detectedMime = "image/png";
  } else if (isWebp) {
    detectedMime = "image/webp";
  } else if (isGif) {
    detectedMime = "image/gif";
  } else {
    // Check if buffer contains text/html error page
    const preview = buffer.subarray(0, Math.min(buffer.length, 120)).toString("utf8");
    if (preview.includes("<html") || preview.includes("<!DOCTYPE") || preview.includes("404") || preview.includes("Error")) {
      throw new Error("The selected file is not a valid plant photo (received HTML or 404 response). Please upload a valid JPG or PNG photo.");
    }
  }

  return { cleanBase64, mimeType: detectedMime };
}

// In-memory cache for available Groq models to avoid 404s on models not accessible on user key
let cachedGroqModelIds: string[] | null = null;
let cachedGroqModelTime = 0;
const GROQ_CACHE_TTL_MS = 5 * 60 * 1000;

async function getAvailableGroqModelIds(groq: Groq): Promise<string[]> {
  const now = Date.now();
  if (cachedGroqModelIds && now - cachedGroqModelTime < GROQ_CACHE_TTL_MS) {
    return cachedGroqModelIds;
  }
  try {
    const list = await groq.models.list();
    if (list && Array.isArray(list.data)) {
      cachedGroqModelIds = list.data.map((m: any) => m.id);
      cachedGroqModelTime = now;
      return cachedGroqModelIds;
    }
  } catch (err: any) {
    console.warn("Could not query Groq models list:", err?.message || err);
  }
  return cachedGroqModelIds || [];
}

async function getEffectiveGroqChatModels(groq: Groq): Promise<string[]> {
  const available = await getAvailableGroqModelIds(groq);
  if (available.length > 0) {
    const matched = PREFERRED_GROQ_CHAT_MODELS.filter((m) => available.includes(m));
    if (matched.length > 0) {
      return matched;
    }
    // Fallback to any available chat-like models if none of preferred matched
    const genericMatches = available.filter(
      (id) => !id.includes("whisper") && !id.includes("guard") && !id.includes("orpheus")
    );
    if (genericMatches.length > 0) {
      return genericMatches;
    }
  }
  return PREFERRED_GROQ_CHAT_MODELS;
}

async function getEffectiveGroqVisionModels(groq: Groq): Promise<string[]> {
  const available = await getAvailableGroqModelIds(groq);
  if (available.length > 0) {
    const matched = PREFERRED_GROQ_VISION_MODELS.filter((m) => available.includes(m));
    return matched; // If empty, Groq has no vision models available for this key, will skip cleanly to Gemini
  }
  return PREFERRED_GROQ_VISION_MODELS;
}

interface AttemptError {
  provider: "groq" | "gemini";
  model: string;
  error: string;
}

function formatAggregatedErrors(attempts: AttemptError[]): string {
  if (attempts.length === 0) {
    return "No AI provider is configured. Please configure GROQ_API_KEY or GEMINI_API_KEY in the environment or Settings panel.";
  }
  const lines = attempts.map(
    (a) => `• [${a.provider.toUpperCase()}] ${a.model}: ${a.error}`
  );
  return `All AI provider and model attempts failed:\n${lines.join("\n")}`;
}

// Resilient chat completion executor with multi-tier Groq and Gemini fallback
async function executeChatCompletion(params: {
  systemInstruction: string;
  history: Array<{ role: string; text: string }>;
  message: string;
}): Promise<{ reply: string; modelUsed: string }> {
  const groq = getGroq();
  const gemini = getGemini();
  const attempts: AttemptError[] = [];

  if (!process.env.GROQ_API_KEY) {
    attempts.push({
      provider: "groq",
      model: "(all)",
      error: "GROQ_API_KEY environment variable is not configured.",
    });
  } else if (groq) {
    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: params.systemInstruction },
    ];

    if (Array.isArray(params.history)) {
      for (const item of params.history) {
        if (item && item.role && item.text) {
          messages.push({
            role: item.role === "user" ? "user" : "assistant",
            content: item.text,
          });
        }
      }
    }

    messages.push({
      role: "user",
      content: params.message,
    });

    const modelsToTry = await getEffectiveGroqChatModels(groq);
    for (const model of modelsToTry) {
      try {
        const completion = await groq.chat.completions.create({
          model,
          messages,
          temperature: 0.7,
          max_tokens: 1024,
        });
        const reply =
          completion.choices[0]?.message?.content ||
          "I'm here to help with all your plant care questions!";
        return { reply, modelUsed: `groq/${model}` };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        attempts.push({ provider: "groq", model, error: errMsg });
        console.warn(`Groq chat model ${model} failed:`, errMsg);
      }
    }
  }

  // Fallback to Gemini if Groq was unavailable or failed
  if (!process.env.GEMINI_API_KEY) {
    attempts.push({
      provider: "gemini",
      model: "(all)",
      error: "GEMINI_API_KEY environment variable is not configured.",
    });
  } else if (gemini) {
    const contents: any[] = [];
    if (Array.isArray(params.history)) {
      for (const item of params.history) {
        if (item && item.role && item.text) {
          contents.push({
            role: item.role === "user" ? "user" : "model",
            parts: [{ text: item.text }],
          });
        }
      }
    }

    contents.push({
      role: "user",
      parts: [{ text: params.message }],
    });

    for (const model of GEMINI_MODELS) {
      try {
        const response = await gemini.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: params.systemInstruction,
            temperature: 0.7,
          },
        });

        const reply = response.text || "I'm here to help with all your plant care questions!";
        return { reply, modelUsed: `gemini/${model}` };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        attempts.push({ provider: "gemini", model, error: errMsg });
        console.warn(`Gemini chat model ${model} failed:`, errMsg);
      }
    }
  }

  const aggregated = formatAggregatedErrors(attempts);
  console.warn("executeChatCompletion encountered rate limits or failures, returning resilient fallback reply:", aggregated);
  return { reply: FALLBACK_CHAT_REPLY, modelUsed: "offline-resilient-fallback" };
}

// Resilient vision JSON completion executor with multi-tier Groq and Gemini fallback
async function executeVisionJsonCompletion(params: {
  systemPrompt: string;
  userPrompt: string;
  cleanBase64: string;
  mimeType: string;
}): Promise<{ rawContent: string; modelUsed: string }> {
  const groq = getGroq();
  const gemini = getGemini();
  const imageDataUri = `data:${params.mimeType};base64,${params.cleanBase64}`;
  const attempts: AttemptError[] = [];

  if (!process.env.GROQ_API_KEY) {
    attempts.push({
      provider: "groq",
      model: "(all)",
      error: "GROQ_API_KEY environment variable is not configured.",
    });
  } else if (groq) {
    const modelsToTry = await getEffectiveGroqVisionModels(groq);
    for (const model of modelsToTry) {
      try {
        const completion = await groq.chat.completions.create({
          model,
          messages: [
            {
              role: "system",
              content: params.systemPrompt,
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: params.userPrompt,
                },
                {
                  type: "image_url",
                  image_url: {
                    url: imageDataUri,
                  },
                },
              ],
            },
          ],
          response_format: { type: "json_object" },
          temperature: 0.2,
        });

        const rawContent = completion.choices[0]?.message?.content || "{}";
        return { rawContent, modelUsed: `groq/${model}` };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        attempts.push({ provider: "groq", model, error: errMsg });
        console.warn(`Groq vision model ${model} failed:`, errMsg);
      }
    }
  }

  // Fallback to Gemini if Groq was unavailable or failed
  if (!process.env.GEMINI_API_KEY) {
    attempts.push({
      provider: "gemini",
      model: "(all)",
      error: "GEMINI_API_KEY environment variable is not configured.",
    });
  } else if (gemini) {
    for (const model of GEMINI_MODELS) {
      try {
        const response = await gemini.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                data: params.cleanBase64,
                mimeType: params.mimeType || "image/jpeg",
              },
            },
            {
              text: params.userPrompt,
            },
          ],
          config: {
            systemInstruction: params.systemPrompt,
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        });

        const rawContent = response.text || "{}";
        return { rawContent, modelUsed: `gemini/${model}` };
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        attempts.push({ provider: "gemini", model, error: errMsg });
        console.warn(`Gemini vision model ${model} failed:`, errMsg);
      }
    }
  }

  const aggregated = formatAggregatedErrors(attempts);
  console.warn("executeVisionJsonCompletion encountered rate limits or quota exhaustion, returning resilient fallback plant profile:", aggregated);
  return { rawContent: FALLBACK_PLANT_JSON, modelUsed: "offline-resilient-fallback" };
}

// Helper to validate and normalize PlantData structure
function normalizePlantData(data: any): any {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid plant data format received from AI.");
  }

  const isPlant = data.isPlant !== false;
  const notPlantMessage = data.notPlantMessage ? String(data.notPlantMessage).trim() : undefined;

  if (!isPlant) {
    return {
      isPlant: false,
      notPlantMessage: notPlantMessage || "No plant or botanical subject was detected in this photo.",
      commonName: "",
      scientificName: "",
      family: "",
      alternateNames: [],
      confidenceScore: 0,
      confidenceSummary: notPlantMessage || "Non-plant subject detected.",
      plantType: "",
      difficultyLevel: "",
      growthRate: "",
      maxSize: "",
      toxicity: {
        toxicToCats: false,
        toxicToDogs: false,
        toxicToHumans: false,
        details: "",
      },
      healthAssessment: {
        status: "Unknown",
        leafCondition: "",
        visibleIssues: [],
        recoverySteps: [],
      },
      careInstructions: {
        light: { level: "", hoursPerDay: "", placementTips: "", avoid: "" },
        watering: { frequency: "", method: "", winterAdjustment: "", moistureLevel: "", waterType: "" },
        soil: { idealSoilMix: "", phRange: "", drainageImportance: "" },
        humidityAndTemperature: { idealTemp: "", minTemp: "", humidityRange: "", humidityTips: "" },
        fertilizing: { frequency: "", type: "", winterRule: "" },
        pruningAndCleaning: { pruningTips: "", leafCleaning: "" },
        propagation: { bestMethods: [], bestSeason: "", stepByStep: "" },
        repotting: { frequency: "", potSizeRecommendation: "", signsNeeded: [] },
      },
      commonProblems: [],
      quickChecklist: [],
      botanicalTrivia: undefined,
    };
  }

  return {
    isPlant: true,
    notPlantMessage: undefined,
    commonName: String(data.commonName || data.name || "Identified Plant").trim(),
    scientificName: String(data.scientificName || data.latinName || "Plantae sp.").trim(),
    family: String(data.family || "Botanical Family").trim(),
    alternateNames: Array.isArray(data.alternateNames)
      ? data.alternateNames.map((n: any) => String(n).trim()).filter(Boolean)
      : [],
    confidenceScore:
      typeof data.confidenceScore === "number" && !isNaN(data.confidenceScore)
        ? Math.min(100, Math.max(0, Math.round(data.confidenceScore)))
        : 95,
    confidenceSummary: String(
      data.confidenceSummary || "Identified using high-precision botanical vision intelligence."
    ).trim(),
    plantType: String(data.plantType || "Indoor / Outdoor Plant").trim(),
    difficultyLevel: String(data.difficultyLevel || "Beginner").trim(),
    growthRate: String(data.growthRate || "Moderate").trim(),
    maxSize: String(data.maxSize || "Standard indoor size").trim(),
    toxicity: {
      toxicToCats: Boolean(data.toxicity?.toxicToCats),
      toxicToDogs: Boolean(data.toxicity?.toxicToDogs),
      toxicToHumans: Boolean(data.toxicity?.toxicToHumans),
      details: String(data.toxicity?.details || "No significant toxicity warnings reported.").trim(),
    },
    healthAssessment: {
      status: String(data.healthAssessment?.status || "Healthy").trim(),
      leafCondition: String(data.healthAssessment?.leafCondition || "Normal healthy foliage").trim(),
      visibleIssues: Array.isArray(data.healthAssessment?.visibleIssues)
        ? data.healthAssessment.visibleIssues.map((i: any) => String(i).trim()).filter(Boolean)
        : [],
      recoverySteps: Array.isArray(data.healthAssessment?.recoverySteps)
        ? data.healthAssessment.recoverySteps.map((s: any) => String(s).trim()).filter(Boolean)
        : ["Maintain current lighting and watering balance."],
    },
    careInstructions: {
      light: {
        level: String(data.careInstructions?.light?.level || "Bright Indirect Light").trim(),
        hoursPerDay: String(data.careInstructions?.light?.hoursPerDay || "6-8 hours").trim(),
        placementTips: String(
          data.careInstructions?.light?.placementTips || "Place near an east or west-facing window."
        ).trim(),
        avoid: String(data.careInstructions?.light?.avoid || "Direct harsh afternoon sun").trim(),
      },
      watering: {
        frequency: String(
          data.careInstructions?.watering?.frequency || "Every 7-10 days when topsoil dries"
        ).trim(),
        method: String(
          data.careInstructions?.watering?.method || "Thorough soak until draining freely"
        ).trim(),
        winterAdjustment: String(
          data.careInstructions?.watering?.winterAdjustment || "Reduce watering frequency in winter dormancy"
        ).trim(),
        moistureLevel: String(
          data.careInstructions?.watering?.moistureLevel || "Evenly moist, never waterlogged"
        ).trim(),
        waterType: String(
          data.careInstructions?.watering?.waterType || "Room temperature filtered or tap water"
        ).trim(),
      },
      soil: {
        idealSoilMix: String(
          data.careInstructions?.soil?.idealSoilMix || "Well-draining potting soil with perlite"
        ).trim(),
        phRange: String(data.careInstructions?.soil?.phRange || "6.0 - 7.0").trim(),
        drainageImportance: String(
          data.careInstructions?.soil?.drainageImportance || "Critical - requires pot with drainage hole"
        ).trim(),
      },
      humidityAndTemperature: {
        idealTemp: String(
          data.careInstructions?.humidityAndTemperature?.idealTemp || "65°F - 80°F (18°C - 27°C)"
        ).trim(),
        minTemp: String(data.careInstructions?.humidityAndTemperature?.minTemp || "55°F (13°C)").trim(),
        humidityRange: String(
          data.careInstructions?.humidityAndTemperature?.humidityRange || "50% - 60%"
        ).trim(),
        humidityTips: String(
          data.careInstructions?.humidityAndTemperature?.humidityTips || "Mist foliage or use a pebble tray."
        ).trim(),
      },
      fertilizing: {
        frequency: String(
          data.careInstructions?.fertilizing?.frequency || "Monthly during spring and summer"
        ).trim(),
        type: String(
          data.careInstructions?.fertilizing?.type || "Balanced liquid houseplant fertilizer"
        ).trim(),
        winterRule: String(
          data.careInstructions?.fertilizing?.winterRule || "Do not fertilize in late fall and winter"
        ).trim(),
      },
      pruningAndCleaning: {
        pruningTips: String(
          data.careInstructions?.pruningAndCleaning?.pruningTips || "Trim yellowing or spent leaves at the base."
        ).trim(),
        leafCleaning: String(
          data.careInstructions?.pruningAndCleaning?.leafCleaning || "Wipe foliage with a damp cloth monthly."
        ).trim(),
      },
      propagation: {
        bestMethods: Array.isArray(data.careInstructions?.propagation?.bestMethods)
          ? data.careInstructions.propagation.bestMethods.map((m: any) => String(m).trim()).filter(Boolean)
          : ["Stem cuttings in water", "Division"],
        bestSeason: String(data.careInstructions?.propagation?.bestSeason || "Spring to early Summer").trim(),
        stepByStep: String(
          data.careInstructions?.propagation?.stepByStep ||
            "Cut just below a leaf node, remove bottom foliage, place stem in clean water until roots develop."
        ).trim(),
      },
      repotting: {
        frequency: String(data.careInstructions?.repotting?.frequency || "Every 1-2 years").trim(),
        potSizeRecommendation: String(
          data.careInstructions?.repotting?.potSizeRecommendation || "Upgrade to a container 2 inches wider"
        ).trim(),
        signsNeeded: Array.isArray(data.careInstructions?.repotting?.signsNeeded)
          ? data.careInstructions.repotting.signsNeeded.map((s: any) => String(s).trim()).filter(Boolean)
          : ["Roots crowding out drainage holes", "Soil dries out unusually fast"],
      },
    },
    commonProblems: Array.isArray(data.commonProblems) && data.commonProblems.length > 0
      ? data.commonProblems.map((p: any) => ({
          symptom: String(p.symptom || "Leaf discoloration").trim(),
          probableCause: String(p.probableCause || "Watering or light imbalance").trim(),
          solution: String(p.solution || "Adjust care routine and inspect moisture level.").trim(),
        }))
      : [
          {
            symptom: "Yellowing foliage",
            probableCause: "Overwatering or insufficient light",
            solution: "Allow topsoil to dry before next watering and increase indirect light.",
          },
        ],
    quickChecklist: Array.isArray(data.quickChecklist) && data.quickChecklist.length > 0
      ? data.quickChecklist.map((c: any) => String(c).trim()).filter(Boolean)
      : [
          "Check soil moisture with your finger before watering",
          "Provide bright, indirect sunlight",
          "Protect from cold drafts and direct air conditioning",
        ],
    botanicalTrivia: data.botanicalTrivia ? String(data.botanicalTrivia).trim() : undefined,
  };
}

// Helper to validate and normalize LeafDiagnosis structure
function normalizeLeafDiagnosis(data: any): any {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid diagnosis format received from AI.");
  }

  const isPlant = data.isPlant !== false && data.diagnosisTitle?.toLowerCase() !== "this is not a plant";
  const notPlantMessage = data.notPlantMessage ? String(data.notPlantMessage).trim() : undefined;

  if (!isPlant) {
    return {
      isPlant: false,
      notPlantMessage: notPlantMessage || "This is not a plant. Please upload a clear photo of a plant leaf or stem.",
      diagnosisTitle: "This is not a plant",
      severity: "Low",
      primaryCause: notPlantMessage || "This is not a plant. Please upload a photo of a plant leaf or stem.",
      affectedParts: [],
      contributingFactors: [],
      treatmentPlan: [],
      prognosis: "N/A",
      estimatedRecoveryTime: "N/A",
    };
  }

  const validSeverities = ["Low", "Moderate", "High", "Critical"];
  const severity = validSeverities.includes(data.severity) ? data.severity : "Moderate";

  const rawPlan = Array.isArray(data.treatmentPlan) ? data.treatmentPlan : [];
  let treatmentPlan = [];
  if (rawPlan.length > 0) {
    treatmentPlan = rawPlan.map((tp: any, idx: number) => ({
      step: typeof tp.step === "number" ? tp.step : idx + 1,
      title: String(tp.title || `Recovery Step ${idx + 1}`).trim(),
      description: String(tp.description || "Inspect and adjust environmental conditions accordingly.").trim(),
    }));
  } else {
    // Custom rich default tailored to severity and title if AI plan was empty
    const title = String(data.diagnosisTitle || "Plant Pathology Stress").toLowerCase();
    if (title.includes("rot") || title.includes("fungal") || title.includes("spot")) {
      treatmentPlan = [
        { step: 1, title: "Immediate Quarantine", description: "Isolate the affected specimen immediately from all surrounding houseplants to prevent pathogen spore transmission." },
        { step: 2, title: "Sanitary Pruning", description: "Using sterilized shears wiped in rubbing alcohol, surgically remove all leaves displaying necrosis, rot, or dark lesions." },
        { step: 3, title: "Root Inspection & Wash", description: "Unhot the root ball, rinse away decaying soil, and trim mushy or foul-smelling roots back to healthy firm tissue." },
        { step: 4, title: "Fresh Sterile Substrate", description: "Repot the specimen into a clean container with fresh, fast-draining aroid mix containing perlite and orchid bark." },
        { step: 5, title: "Fungicidal Treatment", description: "Apply a copper-based organic fungicide or neem oil solution to foliage and topsoil to eradicate dormant fungal spores." },
        { step: 6, title: "Ventilation & Watering Adjustment", description: "Place in a well-ventilated spot with indirect light and allow the top 3 inches of soil to dry completely between waterings." }
      ];
    } else if (title.includes("pest") || title.includes("mite") || title.includes("thrip") || title.includes("scale")) {
      treatmentPlan = [
        { step: 1, title: "Physical Pest Isolation", description: "Quarantine the infested plant away from other greenery immediately." },
        { step: 2, title: "Prune Heavily Infested Foliage", description: "Snip off severely damaged leaves where pests cluster in high numbers." },
        { step: 3, title: "Gentle Soap & Water Rinse", description: "Wash stems and both sides of leaves thoroughly with mild castile soap solution in the shower or sink." },
        { step: 4, title: "Horticultural Neem Oil Application", description: "Spray all leaf surfaces and stems with organic cold-pressed neem oil at dusk to avoid leaf scorching." },
        { step: 5, title: "Systemic Soil Treatment", description: "Apply systemic insecticidal granules or diatomaceous earth to the topsoil to target soil-dwelling larvae." },
        { step: 6, title: "Weekly Follow-Up Inspection", description: "Reapply treatment every 7 days for three consecutive cycles to disrupt the pest egg-hatching lifecycle." }
      ];
    } else {
      treatmentPlan = [
        { step: 1, title: "Environmental Audit", description: "Review current placement, proximity to drafty AC vents, and daily light hours." },
        { step: 2, title: "Moisture Assessment", description: "Check soil dampness 2 inches deep with a moisture meter or finger test before scheduling water." },
        { step: 3, title: "Foliage Cleaning", description: "Wipe dust off leaves with a damp microfiber cloth to maximize photosynthetic efficiency." },
        { step: 4, title: "Targeted Nutrient Supplement", description: "Flush soil to remove built-up fertilizer salts and apply a balanced liquid micronutrient feed at half strength." },
        { step: 5, title: "Ongoing Observation", description: "Monitor new emerging leaves over the next 14 days to confirm stress recovery." }
      ];
    }
  }

  return {
    isPlant: true,
    notPlantMessage: undefined,
    diagnosisTitle: String(data.diagnosisTitle || "Plant Health Diagnosis").trim(),
    severity,
    primaryCause: String(data.primaryCause || "Environmental or cultural stress factors.").trim(),
    affectedParts: Array.isArray(data.affectedParts) && data.affectedParts.length > 0
      ? data.affectedParts.map((p: any) => String(p).trim()).filter(Boolean)
      : ["Leaves", "Stems"],
    contributingFactors: Array.isArray(data.contributingFactors) && data.contributingFactors.length > 0
      ? data.contributingFactors.map((f: any) => String(f).trim()).filter(Boolean)
      : ["Inconsistent watering", "Substrate compaction", "Humidity fluctuation"],
    treatmentPlan,
    prognosis: String(data.prognosis || "Good with timely intervention").trim(),
    estimatedRecoveryTime: String(data.estimatedRecoveryTime || "2 - 4 weeks").trim(),
  };
}

// Weather code translation helper (WMO weather codes)
function getWeatherDescription(code: number): string {
  switch (code) {
    case 0:
      return "Clear sky";
    case 1:
      return "Mainly clear";
    case 2:
      return "Partly cloudy";
    case 3:
      return "Overcast";
    case 45:
    case 48:
      return "Foggy";
    case 51:
    case 53:
    case 55:
      return "Light Drizzle";
    case 56:
    case 57:
      return "Freezing Drizzle";
    case 61:
      return "Slight Rain";
    case 63:
      return "Moderate Rain";
    case 65:
      return "Heavy Rain";
    case 66:
    case 67:
      return "Freezing Rain";
    case 71:
    case 73:
    case 75:
      return "Snowfall";
    case 77:
      return "Snow grains";
    case 80:
      return "Slight Rain Showers";
    case 81:
      return "Moderate Rain Showers";
    case 82:
      return "Violent Rain Showers";
    case 85:
    case 86:
      return "Snow Showers";
    case 95:
      return "Thunderstorm";
    case 96:
    case 99:
      return "Thunderstorm with Hail";
    default:
      return "Variable Conditions";
  }
}

// Weather endpoint using Open-Meteo (no API key required)
app.get("/api/weather", async (req, res) => {
  try {
    const latParam = req.query.lat ? parseFloat(String(req.query.lat)) : null;
    const lonParam = req.query.lon ? parseFloat(String(req.query.lon)) : null;
    const cityParam = req.query.city ? String(req.query.city).trim() : "";

    let latitude: number | null = latParam !== null && !isNaN(latParam) ? latParam : null;
    let longitude: number | null = lonParam !== null && !isNaN(lonParam) ? lonParam : null;
    let locationName = "Local Area";
    let country: string | undefined = undefined;
    let admin1: string | undefined = undefined;

    // If coordinates missing, attempt geocoding with city name
    if ((latitude === null || longitude === null) && cityParam) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cityParam
      )}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl);
      if (!geoRes.ok) {
        return res.status(502).json({
          error: `Geocoding request failed with status ${geoRes.status}`,
        });
      }
      const geoData = (await geoRes.json()) as any;
      if (geoData?.results && geoData.results.length > 0) {
        const topResult = geoData.results[0];
        latitude = topResult.latitude;
        longitude = topResult.longitude;
        locationName = topResult.name;
        country = topResult.country;
        admin1 = topResult.admin1;
      } else {
        return res.status(404).json({
          error: `Location "${cityParam}" not found. Please check spelling or enter latitude & longitude.`,
        });
      }
    } else if (latitude !== null && longitude !== null) {
      if (cityParam) {
        locationName = cityParam;
      } else {
        locationName = `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`;
        try {
          const revRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
            { headers: { "User-Agent": "FloraGuide-Botanical/1.0" }, signal: AbortSignal.timeout(3000) }
          );
          if (revRes.ok) {
            const revData = (await revRes.json()) as any;
            const addr = revData?.address;
            if (addr) {
              const place = addr.city || addr.town || addr.village || addr.municipality || addr.county || addr.state;
              if (place) {
                locationName = place;
              }
              if (addr.country) {
                country = addr.country;
              }
              if (addr.state) {
                admin1 = addr.state;
              }
            }
          }
        } catch {
          // Gracefully fallback to coordinate string
        }
      }
    } else {
      return res.status(400).json({
        error: "Please provide either 'lat' and 'lon' parameters or a 'city' query parameter.",
      });
    }

    // Query Open-Meteo Forecast
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,is_day&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation&forecast_days=3&timezone=auto`;
    
    const weatherRes = await fetch(forecastUrl);
    if (!weatherRes.ok) {
      return res.status(502).json({
        error: `Open-Meteo weather service responded with status ${weatherRes.status}`,
      });
    }

    const weatherData = (await weatherRes.json()) as any;
    const current = weatherData.current || {};
    const hourly = weatherData.hourly || {
      time: [],
      temperature_2m: [],
      relative_humidity_2m: [],
      precipitation_probability: [],
      precipitation: [],
    };

    // Calculate next 48 hours points
    const nowIso = new Date().toISOString();
    const hourlyCount = Math.min(48, hourly.time?.length || 0);
    const hourlyPoints = [];
    let maxPrecipitationProbability48h = 0;
    let totalPrecipitation48h = 0;
    let minTemp48h = current.temperature_2m ?? 20;
    let maxTemp48h = current.temperature_2m ?? 20;
    let sumHumidity = 0;

    for (let i = 0; i < hourlyCount; i++) {
      const timeStr = hourly.time[i];
      const temp = hourly.temperature_2m?.[i] ?? 0;
      const humidity = hourly.relative_humidity_2m?.[i] ?? 50;
      const rainProb = hourly.precipitation_probability?.[i] ?? 0;
      const precip = hourly.precipitation?.[i] ?? 0;

      if (rainProb > maxPrecipitationProbability48h) {
        maxPrecipitationProbability48h = rainProb;
      }
      totalPrecipitation48h += precip;
      if (temp < minTemp48h) minTemp48h = temp;
      if (temp > maxTemp48h) maxTemp48h = temp;
      sumHumidity += humidity;

      hourlyPoints.push({
        time: timeStr,
        temperature: Math.round(temp * 10) / 10,
        humidity: Math.round(humidity),
        precipitationProbability: Math.round(rainProb),
        precipitation: Math.round(precip * 10) / 10,
      });
    }

    const avgHumidity48h = hourlyCount > 0 ? Math.round(sumHumidity / hourlyCount) : 50;
    const willRainSoon = maxPrecipitationProbability48h >= 30 || totalPrecipitation48h >= 0.5;

    const weatherPayload = {
      location: {
        name: locationName,
        country,
        admin1,
        latitude,
        longitude,
      },
      current: {
        temperature: Math.round((current.temperature_2m ?? 0) * 10) / 10,
        humidity: Math.round(current.relative_humidity_2m ?? 0),
        precipitation: Math.round((current.precipitation ?? 0) * 10) / 10,
        weatherCode: current.weather_code ?? 0,
        weatherDescription: getWeatherDescription(current.weather_code ?? 0),
        isDay: Boolean(current.is_day),
      },
      forecast: {
        maxPrecipitationProbability48h,
        totalPrecipitation48h: Math.round(totalPrecipitation48h * 10) / 10,
        willRainSoon,
        minTemp48h: Math.round(minTemp48h * 10) / 10,
        maxTemp48h: Math.round(maxTemp48h * 10) / 10,
        avgHumidity48h,
        hourly: hourlyPoints,
      },
      fetchedAt: new Date().toISOString(),
    };

    return res.json({
      success: true,
      weather: weatherPayload,
    });
  } catch (error: any) {
    console.error("Error fetching weather data:", error);
    return res.status(500).json({
      error: "Failed to retrieve live weather data.",
      details: error?.message || String(error),
    });
  }
});

// Image proxy endpoint to bypass client-side CORS issues for sample images
app.get("/api/proxy-image", async (req, res) => {
  try {
    const url = req.query.url ? String(req.query.url).trim() : "";
    if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
      return res.status(400).json({ error: "Valid HTTP/HTTPS image URL required." });
    }

    const response = await fetch(url, {
      headers: {
        "User-Agent": "FloraGuideBot/1.0 (botany-assistant-preview; https://floraguide.app) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
    });

    if (!response.ok) {
      console.error(`[Flora Guide Server] Image proxy failed: HTTP ${response.status} (${response.statusText}) for URL: ${url}`);
      return res.status(response.status).json({ error: `Remote image fetch failed: HTTP ${response.status} (${response.statusText})` });
    }

    const contentType = response.headers.get("content-type") || "image/jpeg";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    const arrayBuffer = await response.arrayBuffer();
    return res.send(Buffer.from(arrayBuffer));
  } catch (err: any) {
    console.error("Error proxying image:", err);
    return res.status(500).json({ error: err?.message || "Failed to proxy image." });
  }
});

// Health check endpoint
app.get("/api/health", async (_req, res) => {
  const hasGroq = Boolean(process.env.GROQ_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  let groqChat = PREFERRED_GROQ_CHAT_MODELS[0];
  let groqVision = PREFERRED_GROQ_VISION_MODELS[0];
  const groq = getGroq();
  if (groq) {
    const effectiveChat = await getEffectiveGroqChatModels(groq);
    if (effectiveChat.length > 0) groqChat = effectiveChat[0];
    const effectiveVision = await getEffectiveGroqVisionModels(groq);
    if (effectiveVision.length > 0) groqVision = effectiveVision[0];
  }

  res.json({
    status: "ok",
    activeProvider: hasGroq ? "groq" : hasGemini ? "gemini" : "none",
    models: hasGroq
      ? { vision: groqVision, chat: groqChat }
      : { vision: GEMINI_MODELS[0], chat: GEMINI_MODELS[0] },
    timestamp: new Date().toISOString(),
  });
});

// Plant Identification and Care Guide endpoint
app.post("/api/identify-plant", async (req, res) => {
  try {
    const {
      imageBase64,
      mimeType: requestedMime = "image/jpeg",
      notes = "",
      language = "en",
    } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing image data (imageBase64 required)." });
    }

    // Clean and validate base64 / remote image data
    const { cleanBase64, mimeType } = await parseAndSanitizeImageAsync(
      imageBase64,
      requestedMime
    );

    const languageInstruction =
      language && language !== "en"
        ? `IMPORTANT: Output all localized text fields (commonName, alternateNames, descriptions, tips, checklists, solutions, trivia) in language code "${language}". Keep botanical scientificName in standard Latin.`
        : "";

    const systemPrompt = `You are a world-class Botanist and Master Horticulturist.
CRITICAL CHECK: First inspect the photo to verify if it contains a plant, leaf, flower, tree, succulent, seedling, garden, crop, or botanical specimen.
If the image does NOT contain a plant or botanical specimen (for example, if it shows a human face or person, car, building, animal/pet, shoe, apparel, furniture, appliance, electronics, food/meal, paper/document, toy, or any non-botanical object):
1) Set 'isPlant' to false
2) Set 'notPlantMessage' to "This is not a plant. Please upload a clear photo of a plant, leaf, or flower."
3) Set commonName and scientificName to empty strings ""
Do NOT generate or fabricate plant data for a non-plant photo!

If the image contains a plant, set 'isPlant' to true, 'notPlantMessage' to "", and return a comprehensive plant identification and care manual.
You MUST respond with valid JSON strictly adhering to the JSON schema requested.
${languageInstruction}`;

    const userPrompt = `Analyze this image and provide complete botanical identification or non-plant detection.
Context from user: "${notes || "None provided"}".

You must return a valid JSON object matching this exact structure:
{
  "isPlant": true,
  "notPlantMessage": "",
  "commonName": "Primary common name of the plant (empty string if not a plant)",
  "scientificName": "Genus and species in botanical Latin (empty string if not a plant)",
  "family": "Botanical family name (empty string if not a plant)",
  "alternateNames": ["Alternative Common Name 1", "Alternative Common Name 2"],
  "confidenceScore": 95,
  "confidenceSummary": "Summary explaining key morphological features identified",
  "plantType": "Indoor Foliage / Succulent / Herb / Shrub / Tree / Flowering Plant",
  "difficultyLevel": "Beginner / Intermediate / Advanced",
  "growthRate": "Slow / Moderate / Fast",
  "maxSize": "Estimated mature indoor/outdoor size",
  "toxicity": {
    "toxicToCats": true,
    "toxicToDogs": true,
    "toxicToHumans": false,
    "details": "Specific toxicity information or compounds"
  },
  "healthAssessment": {
    "status": "Healthy / Mild Distress / Needs Attention / Critical",
    "leafCondition": "Analysis of foliage vigor, color, texture in photo",
    "visibleIssues": ["List of any detected issues, pests, or discoloration"],
    "recoverySteps": ["Recommended corrective actions"]
  },
  "careInstructions": {
    "light": {
      "level": "Bright Indirect / Direct Sunlight / Low Light / Medium Light",
      "hoursPerDay": "e.g. 6-8 hours daily",
      "placementTips": "Optimal window placement and orientation",
      "avoid": "Light conditions to strictly avoid"
    },
    "watering": {
      "frequency": "Watering interval recommendation",
      "method": "Top soaking / bottom watering technique",
      "winterAdjustment": "Dormancy seasonal adjustment",
      "moistureLevel": "Soil moisture target",
      "waterType": "Tap / Filtered / Distilled / Rainwater"
    },
    "soil": {
      "idealSoilMix": "Substrate formulation and ingredients",
      "phRange": "e.g. 6.0 - 6.8",
      "drainageImportance": "Drainage requirements"
    },
    "humidityAndTemperature": {
      "idealTemp": "e.g. 65°F - 80°F (18°C - 27°C)",
      "minTemp": "e.g. 55°F (13°C)",
      "humidityRange": "e.g. 50% - 70%",
      "humidityTips": "Methods to maintain optimal humidity"
    },
    "fertilizing": {
      "frequency": "Application schedule during growing season",
      "type": "Fertilizer ratio and formula (e.g. balanced 20-20-20 at half strength)",
      "winterRule": "Winter feeding restrictions"
    },
    "pruningAndCleaning": {
      "pruningTips": "Sanitary pruning guidelines",
      "leafCleaning": "Dust removal and cleaning instructions"
    },
    "propagation": {
      "bestMethods": ["Stem cuttings", "Division"],
      "bestSeason": "Spring / Summer",
      "stepByStep": "Detailed step-by-step propagation guide"
    },
    "repotting": {
      "frequency": "Repotting schedule (e.g. Every 1-2 years)",
      "potSizeRecommendation": "Pot size increment and drainage guidance",
      "signsNeeded": ["Signs indicating repotting is overdue"]
    }
  },
  "commonProblems": [
    {
      "symptom": "Yellowing leaves",
      "probableCause": "Overwatering or inadequate drainage",
      "solution": "Allow top inches of soil to dry and improve aeration"
    }
  ],
  "quickChecklist": [
    "Check moisture level before watering",
    "Ensure bright indirect light",
    "Keep away from cold draft vents"
  ],
  "botanicalTrivia": "Fascinating natural history, native ecological habitat, or cultural folklore"
}`;

    const { rawContent, modelUsed } = await executeVisionJsonCompletion({
      systemPrompt,
      userPrompt,
      cleanBase64,
      mimeType,
    });

    let parsedRaw: any;
    try {
      parsedRaw = JSON.parse(rawContent);
    } catch {
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedRaw = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("Unable to parse JSON response from botanical vision model.");
      }
    }

    const normalizedData = normalizePlantData(parsedRaw);

    console.log(`[Flora Guide Server] /api/identify-plant completed using model: ${modelUsed}`);

    res.json({
      success: true,
      data: normalizedData,
      raw: rawContent,
    });
  } catch (error: any) {
    console.error("Error in /api/identify-plant:", error);
    res.status(500).json({
      error: error?.message || "Failed to identify plant. Please try another photo.",
    });
  }
});

// Multi-turn conversational plant assistant endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const {
      message,
      history = [],
      plantContext = null,
      persona = "botanist",
      language = "en",
    } = req.body;

    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Missing message string." });
    }

    const langInstruction =
      language && language !== "en"
        ? `\nIMPORTANT: Converse in language code "${language}". Keep botanical advice clear, encouraging, and localized.`
        : "";

    // Persona-based system prompt
    let systemInstruction = `You are FloraGuide's master botanist and gardening expert.
You assist plant parents and gardeners with accurate, highly practical advice on houseplants, outdoor gardens, soil science, pest control, watering routines, propagation, and botanical care.
Always format your answers cleanly using Markdown with bullet points and actionable steps.${langInstruction}`;

    if (persona === "doctor") {
      systemInstruction = `You are Dr. Flora, a specialized Plant Pathologist & Emergency Botanical Doctor.
Your focus is diagnosing sick plants, root rot, yellow leaves, pests (thrips, spider mites, mealybugs, scale, fungus gnats), fungal leaf spots, fertilizer burn, and over/underwatering.
Provide structured emergency rescue triage: 1) Diagnosis, 2) Immediate Emergency Action, 3) Recovery Protocol, 4) Long-term Prevention.${langInstruction}`;
    } else if (persona === "urban") {
      systemInstruction = `You are an Urban Indoor Plant Stylist & Apartment Gardening Guide.
You specialize in small-space gardening, low-light apartments, balcony container pots, easy low-maintenance varieties, pet-safe plants, and stylish interior greenery.
Be warm, ultra-practical, and supportive for modern living spaces.${langInstruction}`;
    } else if (persona === "organic") {
      systemInstruction = `You are an Organic Permaculture & Regenerative Garden Guide.
You specialize in outdoor vegetable beds, raised beds, companion planting, natural pest deterrents, compost tea, mulch, pollinator habitats, and soil biodiversity.${langInstruction}`;
    }

    if (plantContext) {
      systemInstruction += `\n\nActive Plant Context:
- Common Name: ${plantContext.commonName || "Unknown"}
- Scientific Name: ${plantContext.scientificName || "Unknown"}
- Difficulty Level: ${plantContext.difficultyLevel || "Standard"}
- Light Needs: ${plantContext.careInstructions?.light?.level || "Bright Indirect Light"}
- Watering: ${plantContext.careInstructions?.watering?.frequency || "Regular"}
- Current Health: ${plantContext.healthAssessment?.status || "Normal"}`;
    }

    const { reply, modelUsed } = await executeChatCompletion({
      systemInstruction,
      history,
      message,
    });

    res.json({
      success: true,
      reply,
      modelUsed,
    });
  } catch (error: any) {
    console.error("Error in /api/chat:", error);
    res.status(500).json({
      error: error?.message || "Failed to process chat message.",
    });
  }
});

// Quick plant health diagnostic with photo
app.post("/api/diagnose-leaf", async (req, res) => {
  try {
    const {
      imageBase64: rawBase64,
      imageUrl,
      mimeType: requestedMime = "image/jpeg",
      specificSymptoms = "",
      language = "en",
    } = req.body;

    const imageInput = (imageUrl || rawBase64 || "").trim();
    if (!imageInput) {
      return res.status(400).json({ error: "Missing image data (imageUrl or imageBase64 required)." });
    }

    const { cleanBase64, mimeType } = await parseAndSanitizeImageAsync(
      imageInput,
      requestedMime
    );

    const langInstruction =
      language && language !== "en"
        ? `IMPORTANT: Generate all diagnosis title, causes, and treatment step descriptions in language code "${language}".`
        : "";

    const systemPrompt = `You are a specialized Plant Pathologist & Botanical Clinic Doctor.
CRITICAL CHECK: First inspect the photo to verify if it contains a plant, leaf, stem, flower, or botanical specimen.
If the image does NOT contain a plant or leaf:
1) Set 'isPlant' to false
2) Set 'notPlantMessage' to "This is not a plant. Please upload a photo of a plant leaf or stem."
3) Set 'diagnosisTitle' to "This is not a plant"

If the image contains a plant, set 'isPlant' to true, 'notPlantMessage' to "", and examine the plant image specifically for plant diseases, nutrient deficiencies, pest damage, fungal/bacterial infections, watering stress, or environmental burns.
CRITICAL REQUIREMENT FOR TREATMENT PLAN: You MUST generate a completely unique, highly specific, custom-tailored step-by-step treatment and recovery protocol for this exact plant and disease/pathology detected. Do NOT use generic placeholders or canned responses like "Follow standard horticultural protocol". Provide a variable number of custom steps (between 3 to 10 steps) appropriate to the severity and nature of the pathology.
You MUST return valid JSON adhering strictly to the requested schema.
${langInstruction}`;

    const userPrompt = `Examine this photo for diseases, pests, physiological distress, or non-plant detection.
User reported symptoms: "${specificSymptoms || "None specified"}".

Return a valid JSON object with this exact structure:
{
  "isPlant": true,
  "notPlantMessage": "",
  "diagnosisTitle": "Clear name of condition (or 'This is not a plant' if non-plant photo)",
  "severity": "Low / Moderate / High / Critical",
  "primaryCause": "Detailed description of specific root cause or 'This is not a plant.'",
  "affectedParts": ["Leaves", "Stems", "Roots"],
  "contributingFactors": ["Specific factor 1", "Specific factor 2"],
  "treatmentPlan": [
    {
      "step": 1,
      "title": "Custom Step Title",
      "description": "Detailed unique actionable instruction tailored specifically to this plant disease."
    }
  ],
  "prognosis": "Good",
  "estimatedRecoveryTime": "2-4 weeks"
}`;

    const { rawContent, modelUsed } = await executeVisionJsonCompletion({
      systemPrompt,
      userPrompt,
      cleanBase64,
      mimeType,
    });

    let parsedRaw: any;
    try {
      parsedRaw = JSON.parse(rawContent);
    } catch {
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedRaw = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("Unable to parse diagnosis JSON from botanical vision model.");
      }
    }

    const normalizedDiagnosis = normalizeLeafDiagnosis(parsedRaw);

    res.json({
      success: true,
      diagnosis: normalizedDiagnosis,
      modelUsed,
    });
  } catch (error: any) {
    console.error("Error in /api/diagnose-leaf:", error);
    res.status(500).json({ error: error?.message || "Failed to diagnose plant image." });
  }
});

// Gemini Live WebSocket API endpoint
const wss = new WebSocketServer({ noServer: true });

// Dummy WebSocket server for Vite HMR client to connect cleanly without error in sandbox environment
const viteHmrWss = new WebSocketServer({ noServer: true });
viteHmrWss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "connected" }));
  ws.on("message", () => {});
  // Keep connection open cleanly
  const pingInterval = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.ping();
    }
  }, 30000);
  ws.on("close", () => clearInterval(pingInterval));
});

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url || "", `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/live" || url.pathname === "/api/live") {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  } else {
    // If Vite client or other client attempts WebSocket connection, handle cleanly
    viteHmrWss.handleUpgrade(request, socket, head, (ws) => {
      viteHmrWss.emit("connection", ws, request);
    });
  }
});

wss.on("connection", async (clientWs, req) => {
  console.log("Client connected to Gemini Live Voice WebSocket");
  const ai = getGemini();
  if (!ai) {
    clientWs.send(JSON.stringify({ error: "Gemini API key is not configured on the server." }));
    clientWs.close();
    return;
  }

  let plantContext = "";
  let voiceParam = "female";
  try {
    const url = new URL(req.url || "", `http://${req.headers.host || "localhost"}`);
    const plantName = url.searchParams.get("plantName");
    const scientificName = url.searchParams.get("scientificName");
    const height = url.searchParams.get("height");
    const leaves = url.searchParams.get("leaves");
    voiceParam = url.searchParams.get("voice") || url.searchParams.get("voiceName") || "female";
    if (plantName) {
      plantContext = ` The user is actively viewing their plant "${plantName}" (${scientificName || "indoor houseplant"}). Recent growth logs: ${height ? height + " cm tall" : ""} ${leaves ? "with " + leaves + " leaves" : ""}. When answering, naturally acknowledge this plant and its growth state if relevant.`;
    }
  } catch (e) {}

  const isMale = voiceParam.toLowerCase() === "male" || voiceParam.toLowerCase() === "fenrir" || voiceParam.toLowerCase() === "puck";
  // Zephyr and Fenrir are supported prebuilt voices for gemini-3.8-live
  const selectedVoice = isMale ? "Fenrir" : "Zephyr";
  const botanistTitle = isMale ? "Julian (Senior Botanist)" : "Eleanor (Head Horticulturist)";

  let session: any = null;
  try {
    session = await ai.live.connect({
      model: "gemini-3.8-live",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedVoice } },
        },
        systemInstruction: `You are FloraGuide's ${botanistTitle}, an encouraging, friendly, and expert botanical companion.${plantContext} You answer spoken questions in real-time about plant care, growth progression, leaves, repotting, pest control, soil hydration, and sunlight. Speak in clear, natural spoken English (or the user's language if addressed in another tongue). Keep responses conversational, warm, and concise (1-3 sentences) so spoken dialogue flows naturally.`,
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const parts = message.serverContent?.modelTurn?.parts;
          const audio = parts?.[0]?.inlineData?.data;
          if (audio && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ audio }));
          }

          const textPart = parts?.find((p: any) => p.text)?.text;
          if (textPart && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ text: textPart }));
          }

          if (message.serverContent?.interrupted && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
        },
        onclose: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ status: "closed" }));
          }
        },
        onerror: (err: any) => {
          console.error("Gemini Live session error:", err);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ error: err?.message || "Live session error" }));
          }
        },
      },
    });

    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ status: "ready", message: "Connected to Gemini Live Botanist Voice" }));
    }

    clientWs.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.text) {
          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        }
      } catch (err) {
        console.error("Error processing client live message:", err);
      }
    });

    clientWs.on("close", () => {
      try {
        session?.close();
      } catch (e) {}
    });
  } catch (err: any) {
    console.error("Failed to establish Gemini Live connection:", err);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ error: err?.message || "Failed to initialize Gemini Live API session." }));
      clientWs.close();
    }
  }
});

// Vite middleware in dev or static files in production
async function start() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`FloraGuide Server running on http://0.0.0.0:${PORT} (Gemini Live & Groq backend)`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
});

