/**
 * Botanical Text-to-Speech Engine
 * Provides dual voice personas (Eleanor - Female, Julian - Male) using the Web Speech Synthesis API.
 */

export type VoiceGender = "female" | "male";

export interface VoiceOption {
  id: VoiceGender;
  name: string;
  subtitle: string;
  avatar: string;
}

export const BOTANIST_VOICES: VoiceOption[] = [
  {
    id: "female",
    name: "Eleanor",
    subtitle: "Warm & Gentle Horticulturist (Female)",
    avatar: "🌸",
  },
  {
    id: "male",
    name: "Julian",
    subtitle: "Resonant & Observant Botanist (Male)",
    avatar: "🌿",
  },
];

const VOICE_ENABLED_KEY = "floraguide_voice_enabled";

export function isVoiceEnabled(): boolean {
  try {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(VOICE_ENABLED_KEY);
      if (stored === "false") return false;
      return true;
    }
  } catch {
    // fallback
  }
  return true;
}

export function setVoiceEnabled(enabled: boolean): void {
  try {
    if (typeof window !== "undefined") {
      localStorage.setItem(VOICE_ENABLED_KEY, enabled ? "true" : "false");
      if (!enabled) {
        stopSpeaking();
      }
      // Dispatch a custom event so UI components can react instantly across the app
      window.dispatchEvent(new CustomEvent("floraguide_voice_toggled", { detail: { enabled } }));
    }
  } catch (err) {
    console.error("Failed to persist voice preference:", err);
  }
}

let currentUtterance: SpeechSynthesisUtterance | null = null;

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    currentUtterance = null;
  }
}

export function isSpeaking(): boolean {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    return window.speechSynthesis.speaking;
  }
  return false;
}

export function speakBotanicalText(
  text: string,
  gender: VoiceGender = "female",
  onEnd?: () => void,
  onError?: (err: any) => void
): boolean {
  if (!isVoiceEnabled()) {
    console.info("Voice is currently turned off by user preference.");
    return false;
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    console.warn("Speech synthesis is not supported in this browser environment.");
    return false;
  }

  // Cancel any previous speech
  window.speechSynthesis.cancel();

  // Strip markdown formatting for cleaner audio reading
  const cleanText = text
    .replace(/[*#_`~\[\]]/g, "")
    .replace(/\n+/g, " ")
    .trim();

  if (!cleanText) return false;

  const utterance = new SpeechSynthesisUtterance(cleanText);
  currentUtterance = utterance;

  const voices = window.speechSynthesis.getVoices();

  // Pick suitable voice based on gender preference and browser availability
  if (voices.length > 0) {
    const englishVoices = voices.filter((v) => v.lang.startsWith("en"));
    const candidateList = englishVoices.length > 0 ? englishVoices : voices;

    if (gender === "female") {
      // Look for known female voice names in browser synthesis
      const femaleCandidate = candidateList.find(
        (v) =>
          /female|samantha|victoria|karen|zira|susan|cynthia|moira|tessa|fiona|veena|hazel|jenny/i.test(v.name)
      );
      if (femaleCandidate) {
        utterance.voice = femaleCandidate;
      } else {
        utterance.pitch = 1.1; // Warm, slightly higher pitch
      }
    } else {
      // Look for known male voice names
      const maleCandidate = candidateList.find(
        (v) =>
          /male|daniel|george|david|alex|fred|oliver|arthur|guy|james|mark|rishi/i.test(v.name)
      );
      if (maleCandidate) {
        utterance.voice = maleCandidate;
      } else {
        utterance.pitch = 0.85; // Deeper, resonant pitch
      }
    }
  }

  utterance.rate = 0.95; // Slightly paced for natural botanical storytelling

  utterance.onend = () => {
    currentUtterance = null;
    if (onEnd) onEnd();
  };

  utterance.onerror = (e) => {
    currentUtterance = null;
    if (onError) onError(e);
  };

  window.speechSynthesis.speak(utterance);
  return true;
}
