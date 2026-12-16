import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Radio,
  Send,
  Sprout,
  AlertCircle,
  HelpCircle,
  RefreshCw,
  PhoneCall,
  PhoneOff,
  User,
} from "lucide-react";
import { LiveVoiceSession, LiveVoiceState, LiveVoicePlantContext } from "../services/liveVoiceService";
import { SavedPlant } from "../types";

interface LiveBotanistVoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  plant?: SavedPlant | null;
}

export const LiveBotanistVoiceModal: React.FC<LiveBotanistVoiceModalProps> = ({
  isOpen,
  onClose,
  plant,
}) => {
  const [voiceState, setVoiceState] = useState<LiveVoiceState>("disconnected");
  const [volume, setVolume] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [transcripts, setTranscripts] = useState<Array<{ text: string; time: string }>>([]);
  const [textInput, setTextInput] = useState("");
  const [selectedVoice, setSelectedVoice] = useState<"female" | "male">(() => {
    try {
      const saved = localStorage.getItem("floraguide_voice_preference");
      return saved === "male" ? "male" : "female";
    } catch {
      return "female";
    }
  });

  const sessionRef = useRef<LiveVoiceSession | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Suggested conversational questions tailored to plant
  const suggestedQuestions = plant
    ? [
        `How is ${plant.nickname}'s growth rate?`,
        `Tips to encourage new leaf unfurling?`,
        `When should I repot ${plant.nickname}?`,
        `How to protect from dry room air?`,
      ]
    : [
        "How do I know if my plant needs water?",
        "Why are my houseplant leaves turning yellow?",
        "What are the best indoor plants for low light?",
        "How do I propagate cuttings in water?",
      ];

  const handleVoiceChange = (newVoice: "female" | "male") => {
    setSelectedVoice(newVoice);
    try {
      localStorage.setItem("floraguide_voice_preference", newVoice);
    } catch {}
  };

  useEffect(() => {
    if (!isOpen) {
      if (sessionRef.current) {
        sessionRef.current.disconnect();
        sessionRef.current = null;
      }
      setVoiceState("disconnected");
      setTranscripts([]);
      setErrorMessage(null);
      setMicNotice(null);
      return;
    }

    const context: LiveVoicePlantContext = plant
      ? {
          plantName: plant.nickname,
          scientificName: plant.plantData?.scientificName || plant.plantData?.commonName,
          height:
            plant.growthLogs && plant.growthLogs.length > 0
              ? plant.growthLogs[plant.growthLogs.length - 1].heightCm
              : undefined,
          leaves:
            plant.growthLogs && plant.growthLogs.length > 0
              ? plant.growthLogs[plant.growthLogs.length - 1].leafCount
              : undefined,
          voice: selectedVoice,
        }
      : {
          voice: selectedVoice,
        };

    const session = new LiveVoiceSession({
      onStateChange: (state) => {
        setVoiceState(state);
      },
      onVolume: (vol) => {
        setVolume(vol);
      },
      onTranscript: (text) => {
        setTranscripts((prev) => [
          ...prev,
          {
            text,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      },
      onError: (err) => {
        setErrorMessage(err);
      },
      onMicNotice: (notice) => {
        setMicNotice(notice);
        if (notice) {
          setIsMuted(true);
        }
      },
    });

    sessionRef.current = session;
    session.connect(context);

    return () => {
      session.disconnect();
      sessionRef.current = null;
    };
  }, [isOpen, plant, selectedVoice]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcripts]);

  if (!isOpen) return null;

  const handleToggleMute = async () => {
    if (sessionRef.current) {
      if (isMuted && !sessionRef.current.hasMediaStream()) {
        const granted = await sessionRef.current.requestMicrophone();
        if (granted) {
          setIsMuted(false);
          setMicNotice(null);
        } else {
          setIsMuted(true);
        }
      } else {
        const muted = sessionRef.current.toggleMute();
        setIsMuted(muted);
      }
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || !sessionRef.current) return;
    sessionRef.current.sendTextMessage(textInput.trim());
    setTranscripts((prev) => [
      ...prev,
      {
        text: `You: "${textInput.trim()}"`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setTextInput("");
  };

  const handleAskSuggestion = (question: string) => {
    if (!sessionRef.current) return;
    sessionRef.current.sendTextMessage(question);
    setTranscripts((prev) => [
      ...prev,
      {
        text: `You: "${question}"`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-950/80 backdrop-blur-md animate-in fade-in overflow-y-auto">
      <div className="bg-gradient-to-b from-stone-900 to-stone-950 text-white rounded-3xl max-w-xl w-full p-5 sm:p-7 shadow-2xl border border-stone-800 my-auto relative space-y-5 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-800 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-700 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-950/40 border border-emerald-500/30">
              <Radio className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif font-bold text-lg sm:text-xl text-white">
                  FloraVoice Live
                </h2>
                <span className="text-3xs text-emerald-400 font-medium hidden sm:inline">
                  · Spoken Audio Consult
                </span>
              </div>
              <p className="text-2xs text-stone-400">
                {plant
                  ? `Live audio consult for ${plant.nickname} (${plant.plantData.commonName})`
                  : "Conversational botanical guidance with spoken voice"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-stone-800 hover:bg-stone-700 flex items-center justify-center text-stone-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Voice Character Selection (Female / Male) */}
        <div className="bg-stone-900/90 rounded-2xl p-2 border border-stone-800/80 relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 px-2 text-2xs text-stone-300 font-medium">
            <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Botanist Voice Persona:</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-950/70 rounded-xl border border-stone-800/60">
            <button
              type="button"
              onClick={() => handleVoiceChange("female")}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                selectedVoice === "female"
                  ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/40"
                  : "text-stone-400 hover:text-stone-200 hover:bg-stone-800/60"
              }`}
            >
              <span>🌸</span>
              <span>Eleanor (Female)</span>
            </button>
            <button
              type="button"
              onClick={() => handleVoiceChange("male")}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                selectedVoice === "male"
                  ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/40"
                  : "text-stone-400 hover:text-stone-200 hover:bg-stone-800/60"
              }`}
            >
              <span>🌿</span>
              <span>Julian (Male)</span>
            </button>
          </div>
        </div>

        {/* Central Audio Visualizer Orb */}
        <div className="py-6 flex flex-col items-center justify-center relative z-10 space-y-4">
          <div className="relative flex items-center justify-center">
            {/* Outer animated pulsation rings */}
            <motion.div
              animate={{
                scale: voiceState === "speaking" ? [1, 1.35, 1] : 1 + volume * 0.45,
                opacity: voiceState === "speaking" ? [0.4, 0.8, 0.4] : 0.2 + volume * 0.6,
              }}
              transition={{
                duration: voiceState === "speaking" ? 1.4 : 0.15,
                repeat: voiceState === "speaking" ? Infinity : 0,
                ease: "easeInOut",
              }}
              className="absolute w-36 h-36 rounded-full bg-emerald-500/20 blur-md pointer-events-none"
            />
            <motion.div
              animate={{
                scale: voiceState === "speaking" ? [1.1, 1.5, 1.1] : 1 + volume * 0.65,
                opacity: voiceState === "speaking" ? [0.2, 0.5, 0.2] : 0.15 + volume * 0.4,
              }}
              transition={{
                duration: voiceState === "speaking" ? 1.4 : 0.15,
                repeat: voiceState === "speaking" ? Infinity : 0,
                ease: "easeInOut",
              }}
              className="absolute w-44 h-44 rounded-full bg-teal-500/15 blur-lg pointer-events-none"
            />

            {/* Core Orb */}
            <div
              className={`w-24 h-24 rounded-full flex items-center justify-center shadow-xl transition-all duration-300 relative z-10 ${
                voiceState === "speaking"
                  ? "bg-gradient-to-tr from-emerald-500 via-teal-400 to-emerald-300 shadow-emerald-500/40 ring-4 ring-emerald-400/50"
                  : voiceState === "listening"
                  ? isMuted
                    ? "bg-stone-800 shadow-stone-900/60 ring-2 ring-stone-700"
                    : "bg-gradient-to-tr from-emerald-700 to-teal-600 shadow-emerald-950/60 ring-4 ring-emerald-500/30"
                  : voiceState === "connecting"
                  ? "bg-stone-800 shadow-stone-900 ring-2 ring-amber-500/50 animate-pulse"
                  : "bg-stone-800"
              }`}
            >
              {voiceState === "speaking" ? (
                <Volume2 className="w-10 h-10 text-stone-950 animate-bounce" />
              ) : isMuted ? (
                <MicOff className="w-10 h-10 text-stone-500" />
              ) : voiceState === "connecting" ? (
                <RefreshCw className="w-8 h-8 text-amber-400 animate-spin" />
              ) : (
                <Mic
                  className={`w-10 h-10 text-white transition-transform ${
                    volume > 0.1 ? "scale-110 text-emerald-200" : ""
                  }`}
                />
              )}
            </div>
          </div>

          {/* Voice State Badge */}
          <div className="text-center space-y-1">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                voiceState === "speaking"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : voiceState === "listening"
                  ? isMuted
                    ? "bg-stone-800 text-stone-400 border border-stone-700"
                    : "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                  : voiceState === "connecting"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-stone-800 text-stone-400 border border-stone-700"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  voiceState === "speaking"
                    ? "bg-emerald-400 animate-ping"
                    : voiceState === "listening"
                    ? isMuted
                      ? "bg-stone-500"
                      : "bg-teal-400 animate-pulse"
                    : "bg-amber-400 animate-spin"
                }`}
              />
              {voiceState === "speaking"
                ? "Botanist is answering..."
                : voiceState === "listening"
                ? isMuted
                  ? "Microphone Muted"
                  : "Listening — Speak naturally..."
                : voiceState === "connecting"
                ? "Connecting to Gemini Live API..."
                : "Disconnected"}
            </span>

            <p className="text-3xs text-stone-400 max-w-xs mx-auto">
              Real-time conversational voice session via Gemini 3.8 Live. Ask any botanical or growth question out loud.
            </p>
          </div>
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <div className="p-3 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="flex-1 text-2xs">{errorMessage}</span>
          </div>
        )}

        {/* Microphone Status Notice (Non-blocking) */}
        {micNotice && (
          <div className="p-3 rounded-2xl bg-amber-950/50 border border-amber-800/70 text-amber-200 text-xs flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <MicOff className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-2xs">{micNotice}</span>
            </div>
            <button
              type="button"
              onClick={handleToggleMute}
              className="px-2.5 py-1 bg-amber-800 hover:bg-amber-700 text-white rounded-lg text-3xs font-bold shrink-0 transition-colors cursor-pointer"
            >
              Grant Mic
            </button>
          </div>
        )}

        {/* Transcripts Bubble Box */}
        <div className="bg-stone-950/60 rounded-2xl p-3.5 border border-stone-800 space-y-2 max-h-36 overflow-y-auto scrollbar-thin text-xs">
          <div className="flex items-center justify-between text-3xs font-bold uppercase tracking-wider text-stone-500 pb-1 border-b border-stone-800/80">
            <span>Live Conversation Log</span>
            <span>{transcripts.length} exchanges</span>
          </div>

          {transcripts.length === 0 ? (
            <p className="text-2xs text-stone-500 italic py-2 text-center">
              Say "Hello FloraGuide, how is my plant doing?" or choose a prompt below!
            </p>
          ) : (
            <div className="space-y-2">
              {transcripts.map((t, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="flex items-center justify-between text-3xs text-stone-400">
                    <span className="font-semibold text-emerald-400">
                      {t.text.startsWith("You:") ? "You" : "Botanist Voice"}
                    </span>
                    <span>{t.time}</span>
                  </div>
                  <p className="text-2xs text-stone-200 leading-relaxed font-sans bg-stone-900/80 p-2 rounded-xl border border-stone-800/60">
                    {t.text}
                  </p>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>

        {/* Quick Suggestion Chips */}
        <div className="space-y-1.5">
          <div className="text-3xs font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1">
            <HelpCircle className="w-3 h-3 text-emerald-400" />
            <span>Suggested Conversation Starters:</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {suggestedQuestions.map((q, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleAskSuggestion(q)}
                className="text-3xs px-2.5 py-1 rounded-xl bg-stone-800/80 hover:bg-emerald-950/80 hover:border-emerald-600 border border-stone-700/80 text-stone-300 hover:text-emerald-200 transition-colors cursor-pointer"
              >
                "{q}"
              </button>
            ))}
          </div>
        </div>

        {/* Text Input Hybrid Option */}
        <form onSubmit={handleSendText} className="flex gap-2 relative z-10">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Or type a question for Botanist Voice..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-800 text-xs text-white placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
          />
          <button
            type="submit"
            disabled={!textInput.trim()}
            className="px-3.5 py-2.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Bottom Control Bar */}
        <div className="pt-2 border-t border-stone-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={handleToggleMute}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs ${
                isMuted
                  ? "bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-500/40"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-500/40"
              }`}
              title={isMuted ? "Microphone is MUTED (Click to speak)" : "Microphone is LIVE & LISTENING (Click to mute)"}
            >
              {isMuted ? <MicOff className="w-4 h-4 text-white" /> : <Mic className="w-4 h-4 text-white animate-pulse" />}
              <span>{isMuted ? "Unmute Mic (OFF)" : "Mic Live (ON)"}</span>
            </button>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-md shadow-rose-950/50"
          >
            <PhoneOff className="w-4 h-4" />
            <span>End Voice Session</span>
          </button>
        </div>
      </div>
    </div>
  );
};
