import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Send,
  Sparkles,
  User,
  Trash2,
  Volume2,
  VolumeX,
  Copy,
  Check,
  Link2,
  X,
  Stethoscope,
  Droplets,
  Scissors,
  ShieldCheck,
  MessageSquare,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  PhoneOff,
  AlertCircle,
  CornerDownLeft,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { ChatMessage, PlantData } from "../types";
import { useLanguage } from "../context/LanguageContext";
import { speakBotanicalText, stopSpeaking, VoiceGender } from "../utils/speechVoice";
import { LiveVoiceSession, LiveVoiceState, LiveVoicePlantContext } from "../services/liveVoiceService";

interface ChatAssistantProps {
  activePlant: PlantData | null;
  initialMode?: "text" | "voice";
}

interface PromptSuggestion {
  icon: React.ReactNode;
  title: string;
  query: string;
}

export const ChatAssistant: React.FC<ChatAssistantProps> = ({
  activePlant,
  initialMode = "text",
}) => {
  const { t, language } = useLanguage();

  const [mode, setMode] = useState<"text" | "voice">(initialMode);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  // ================= TEXT CONSULTATION STATE =================
  const initialWelcomeText = activePlant
    ? `Welcome to your formal botanical consultation for **${activePlant.commonName}** (*${activePlant.scientificName}*).\n\nI am prepared to assist you with diagnosis of foliage symptoms, seasonal irrigation schedules, substrate and repotting formulations, or scientific propagation protocols.`
    : `Welcome to FloraGuide Botanical Intelligence.\n\nI provide formal horticultural guidance on houseplants, pathology diagnosis, soil chemistry, hydration regimens, lighting parameters, and botanical care. How may I assist your garden today?`;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      role: "model",
      text: initialWelcomeText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const [input, setInput] = useState("");
  const [imageLinkInput, setImageLinkInput] = useState("");
  const [showImageLinkBar, setShowImageLinkBar] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voiceAudioEnabled, setVoiceAudioEnabled] = useState<boolean>(true);

  const [speechGender, setSpeechGender] = useState<VoiceGender>(() => {
    try {
      return localStorage.getItem("floraguide_voice_preference") === "male" ? "male" : "female";
    } catch {
      return "female";
    }
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea to prevent awkward scrolling
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(Math.max(scrollHeight, 46), 160)}px`;
    }
  }, [input]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (mode === "text") {
      scrollToBottom();
    }
  }, [messages, isLoading, mode]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleSpeakMessage = (msgId: string, text: string) => {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
    } else {
      stopSpeaking();
      setSpeakingMsgId(msgId);
      speakBotanicalText(
        text,
        speechGender,
        () => setSpeakingMsgId(null),
        () => setSpeakingMsgId(null)
      );
    }
  };

  const suggestions: PromptSuggestion[] = activePlant
    ? [
        {
          icon: <Stethoscope className="w-4 h-4 text-rose-600" />,
          title: "Symptom & Pathology Triage",
          query: `Examine the potential causes for leaf chlorosis, curling, or browning on my ${activePlant.commonName}.`,
        },
        {
          icon: <Droplets className="w-4 h-4 text-teal-600" />,
          title: "Hydration & Illumination Regimen",
          query: `Formulate a precise watering frequency, soil moisture test, and foot-candle lighting range for ${activePlant.commonName}.`,
        },
        {
          icon: <Scissors className="w-4 h-4 text-emerald-600" />,
          title: "Sanitary Propagation Protocol",
          query: `Provide a step-by-step horticultural propagation guide for ${activePlant.commonName} including rooting medium.`,
        },
        {
          icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
          title: "Toxicity & Companion Safety",
          query: `Assess the ASPCA toxicity classification of ${activePlant.commonName} regarding felines and canines.`,
        },
      ]
    : [
        {
          icon: <Stethoscope className="w-4 h-4 text-rose-600" />,
          title: "Diagnose Leaf Discoloration",
          query: "What physiological factors cause lower houseplant leaves to turn pale yellow while upper foliage remains green?",
        },
        {
          icon: <Droplets className="w-4 h-4 text-teal-600" />,
          title: "Substrate Hydration Principles",
          query: "Compare bottom watering versus traditional irrigation for indoor tropicals, and explain how to prevent anaerobic root rot.",
        },
        {
          icon: <Scissors className="w-4 h-4 text-emerald-600" />,
          title: "Water Propagation Protocols",
          query: "What are the scientific best practices for rooting aroid cuttings in water, including node placement and rooting hormones?",
        },
        {
          icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
          title: "Pet-Safe Indoor Flora",
          query: "List the top low-maintenance indoor tropical specimens verified non-toxic to cats and dogs with optimal care parameters.",
        },
      ];

  const handleSend = async (customText?: string) => {
    let textToSend = customText || input;
    if (!textToSend.trim() && !imageLinkInput.trim()) return;

    if (imageLinkInput.trim()) {
      textToSend = `${textToSend ? textToSend.trim() + "\n\n" : ""}Specimen Image Link: ${imageLinkInput.trim()}`;
    }

    if (!textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInput("");
    setImageLinkInput("");
    setShowImageLinkBar(false);
    setIsLoading(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = "46px";
    }

    try {
      const historyPayload = newHistory.map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: textToSend.trim(),
          history: historyPayload,
          plantContext: activePlant || null,
          persona: "botanist",
          modelSpeed: "balanced",
          language,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to retrieve botanical consultation response.");
      }

      const botMsg: ChatMessage = {
        id: `model-${Date.now()}`,
        role: "model",
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, botMsg]);

      if (voiceAudioEnabled) {
        speakBotanicalText(data.reply, speechGender);
      }
    } catch (err: any) {
      console.error("Chat error:", err);
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: "model",
        text: `⚠️ **Consultation Notice:** ${err.message || "Unable to reach the botanical consultation server. Please check network connectivity."}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    stopSpeaking();
    setSpeakingMsgId(null);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "model",
        text: initialWelcomeText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
  };

  // ================= FLORA VOICE LIVE STUDIO STATE =================
  const [voiceState, setVoiceState] = useState<LiveVoiceState>("disconnected");
  const [volume, setVolume] = useState<number>(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [transcripts, setTranscripts] = useState<Array<{ text: string; time: string }>>([]);
  const [voiceTextInput, setVoiceTextInput] = useState("");
  const liveSessionRef = useRef<LiveVoiceSession | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  // Initialize Live Voice Studio when switching to "voice" mode
  useEffect(() => {
    if (mode !== "voice") {
      if (liveSessionRef.current) {
        liveSessionRef.current.disconnect();
        liveSessionRef.current = null;
      }
      setVoiceState("disconnected");
      return;
    }

    const context: LiveVoicePlantContext = activePlant
      ? {
          plantName: activePlant.commonName,
          scientificName: activePlant.scientificName,
          voice: speechGender,
        }
      : {
          voice: speechGender,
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
        setVoiceError(err);
      },
      onMicNotice: (notice) => {
        setMicNotice(notice);
        if (notice) {
          setIsMuted(true);
        }
      },
    });

    liveSessionRef.current = session;
    session.connect(context);

    return () => {
      session.disconnect();
      liveSessionRef.current = null;
    };
  }, [mode, activePlant, speechGender]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcripts]);

  const handleToggleMute = async () => {
    if (liveSessionRef.current) {
      if (isMuted && !liveSessionRef.current.hasMediaStream()) {
        const granted = await liveSessionRef.current.requestMicrophone();
        if (granted) {
          setIsMuted(false);
          setMicNotice(null);
        } else {
          setIsMuted(true);
        }
      } else {
        const muted = liveSessionRef.current.toggleMute();
        setIsMuted(muted);
      }
    }
  };

  const handleSendVoiceText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voiceTextInput.trim() || !liveSessionRef.current) return;
    liveSessionRef.current.sendTextMessage(voiceTextInput.trim());
    setTranscripts((prev) => [
      ...prev,
      {
        text: `You: "${voiceTextInput.trim()}"`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setVoiceTextInput("");
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col min-h-[calc(100vh-140px)] py-4 sm:py-6 space-y-6">
      {/* Formal Header & Mode Switcher */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center border border-emerald-100 shadow-xs shrink-0">
            <Sparkles className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif font-bold text-stone-900 text-lg sm:text-xl">
                {t("nav.gardeningChat", "Botanical Consultation")}
              </h1>
              {activePlant && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-3xs font-semibold">
                  {activePlant.commonName}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 font-sans mt-0.5">
              Precision botanical advice, leaf pathology triage, and care regimens.
            </p>
          </div>
        </div>

        {/* Clean Mode Switcher Tabs */}
        <div className="flex items-center p-1 bg-stone-100 rounded-2xl border border-stone-200/80 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode("text")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              mode === "text"
                ? "bg-white text-stone-900 shadow-xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
            <span>Text Consultation</span>
          </button>

          <button
            type="button"
            onClick={() => setMode("voice")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              mode === "voice"
                ? "bg-emerald-800 text-white shadow-xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
            <span>FloraVoice Live</span>
          </button>
        </div>
      </div>

      {/* ================= MODE 1: FORMAL CHATBOT PAGE ================= */}
      {mode === "text" && (
        <div className="flex-1 flex flex-col bg-white rounded-3xl border border-stone-200 shadow-xs overflow-hidden">
          {/* Subtle Action Subheader */}
          <div className="flex items-center justify-between px-6 py-3 border-b border-stone-100 text-xs text-stone-500 bg-stone-50/50">
            <span className="font-sans font-medium text-3xs uppercase tracking-wider text-stone-400">
              Dialogue Record
            </span>

            <div className="flex items-center gap-3">
              {/* Speaker Audio Toggle */}
              <button
                type="button"
                onClick={() => setVoiceAudioEnabled((prev) => !prev)}
                className={`flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  voiceAudioEnabled ? "text-emerald-700" : "text-stone-400"
                }`}
                title={voiceAudioEnabled ? "Audio reading enabled" : "Audio reading disabled"}
              >
                {voiceAudioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span className="text-3xs hidden sm:inline">{voiceAudioEnabled ? "Read Aloud On" : "Muted"}</span>
              </button>

              <span className="text-stone-300">|</span>

              {/* Reset Conversation Button */}
              <button
                type="button"
                onClick={clearChat}
                className="flex items-center gap-1.5 text-stone-400 hover:text-rose-600 text-xs font-medium transition-colors cursor-pointer"
                title="Reset conversation"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="text-3xs hidden sm:inline">Reset</span>
              </button>
            </div>
          </div>

          {/* Conversation Stream */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 min-h-[380px] max-h-[580px]">
            {/* Suggestions cards shown when only initial welcome message exists */}
            {messages.length <= 1 && (
              <div className="py-6 space-y-6 max-w-2xl mx-auto text-center">
                <div className="space-y-1.5">
                  <h2 className="text-xl sm:text-2xl font-serif font-bold text-stone-900">
                    How may I assist your botanical care?
                  </h2>
                  <p className="text-xs text-stone-500 font-sans max-w-md mx-auto">
                    Select a formal clinical inquiry below or compose your specific botanical prompt:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {suggestions.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSend(item.query)}
                      className="group p-4 rounded-2xl border border-stone-200 bg-stone-50/40 hover:bg-emerald-50/40 hover:border-emerald-400 transition-all shadow-3xs flex flex-col justify-between space-y-2 text-left cursor-pointer active:scale-[0.99]"
                    >
                      <div className="p-2 w-fit rounded-xl bg-white border border-stone-200/80 group-hover:border-emerald-200 transition-colors">
                        {item.icon}
                      </div>
                      <div>
                        <h3 className="font-serif font-bold text-stone-900 text-xs sm:text-sm group-hover:text-emerald-900">
                          {item.title}
                        </h3>
                        <p className="text-3xs text-stone-500 line-clamp-2 mt-0.5 font-sans leading-relaxed">
                          {item.query}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Message Thread */}
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 sm:gap-4 ${
                    isUser ? "flex-row-reverse" : "flex-row"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-3xs ${
                      isUser
                        ? "bg-stone-900 text-white"
                        : "bg-emerald-800 text-white border border-emerald-700"
                    }`}
                  >
                    {isUser ? <User className="w-4 h-4" /> : <Sparkles className="w-4 h-4 text-emerald-200" />}
                  </div>

                  <div className={`max-w-2xl sm:max-w-3xl space-y-1.5 ${isUser ? "text-right" : "text-left"}`}>
                    <div
                      className={`rounded-2xl px-5 py-3.5 text-xs sm:text-sm leading-relaxed ${
                        isUser
                          ? "bg-stone-900 text-white rounded-tr-xs shadow-xs"
                          : "bg-stone-50/90 text-stone-900 border border-stone-200/80 rounded-tl-xs shadow-xs"
                      }`}
                    >
                      <div className="markdown-body prose prose-stone max-w-none prose-sm font-sans">
                        <ReactMarkdown>{msg.text}</ReactMarkdown>
                      </div>
                    </div>

                    {!isUser && (
                      <div className="flex items-center gap-2.5 pl-2 text-3xs text-stone-400">
                        <span>{msg.timestamp}</span>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg.id, msg.text)}
                          className="hover:text-emerald-700 flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>Listen</span>
                        </button>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.text)}
                          className="hover:text-emerald-700 flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-600">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {isUser && (
                      <div className="pr-2 text-3xs text-stone-400 font-mono">
                        {msg.timestamp}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-800 text-white flex items-center justify-center shrink-0 animate-pulse">
                  <Sparkles className="w-4 h-4 text-emerald-200" />
                </div>
                <div className="bg-stone-50 border border-stone-200 rounded-2xl rounded-tl-xs px-5 py-3.5 text-xs text-stone-600 flex items-center gap-3">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 animate-bounce delay-150" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 animate-bounce delay-300" />
                  </span>
                  <span>Formulating botanical consultation...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Prompt Box Footer (Non-scrollable, sleek modern container like Gemini/ChatGPT) */}
          <div className="p-4 sm:p-5 bg-white border-t border-stone-100">
            {/* Optional Image Link Drawer */}
            <AnimatePresence>
              {showImageLinkBar && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mb-2.5 p-2 bg-stone-50 rounded-2xl border border-stone-200 flex items-center gap-2"
                >
                  <Link2 className="w-4 h-4 text-emerald-700 shrink-0 ml-1" />
                  <input
                    type="url"
                    value={imageLinkInput}
                    onChange={(e) => setImageLinkInput(e.target.value)}
                    placeholder="Attach public image link (https://...)"
                    className="flex-1 text-xs font-mono px-2 py-1 bg-transparent focus:outline-none"
                  />
                  {imageLinkInput && (
                    <button
                      type="button"
                      onClick={() => setImageLinkInput("")}
                      className="p-1 text-stone-400 hover:text-stone-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowImageLinkBar(false)}
                    className="p-1 text-stone-400 hover:text-stone-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Clean Prompt Capsule */}
            <div className="relative rounded-2xl border border-stone-300 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/15 bg-white transition-all shadow-xs p-2 sm:p-2.5 flex items-end gap-2">
              <button
                type="button"
                onClick={() => setShowImageLinkBar((prev) => !prev)}
                className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                  showImageLinkBar || imageLinkInput
                    ? "bg-emerald-100 text-emerald-800"
                    : "text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                }`}
                title="Attach image link"
              >
                <Link2 className="w-4 h-4" />
              </button>

              {imageLinkInput && !showImageLinkBar && (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-3xs font-mono max-w-[140px] truncate shrink-0">
                  <span className="truncate">{imageLinkInput}</span>
                  <button
                    type="button"
                    onClick={() => setImageLinkInput("")}
                    className="hover:text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Dynamic Auto-Expanding Textarea (No horizontal scrollbar, natural expansion) */}
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={1}
                placeholder={
                  activePlant
                    ? `Ask anything about your ${activePlant.commonName}...`
                    : "Ask FloraGuide anything about houseplants, soil chemistry, diseases, or propagation..."
                }
                disabled={isLoading}
                className="flex-1 text-xs sm:text-sm px-2 py-1.5 bg-transparent focus:outline-none text-stone-900 placeholder:text-stone-400 font-sans resize-none overflow-y-auto leading-relaxed max-h-40"
              />

              {/* Formal Send Button */}
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={(!input.trim() && !imageLinkInput.trim()) || isLoading}
                className="w-9 h-9 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-stone-200 text-white flex items-center justify-center shrink-0 transition-all disabled:opacity-40 active:scale-95 cursor-pointer shadow-xs"
                title="Send consultation prompt (Enter)"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <p className="text-3xs text-stone-400 text-center mt-2 font-sans">
              Press Enter to send. Use Shift+Enter for new line. Botanical guidance should be verified for agricultural crops.
            </p>
          </div>
        </div>
      )}

      {/* ================= MODE 2: FORMAL FLORA VOICE LIVE STUDIO (PAGE, NOT AN OVERLAY) ================= */}
      {mode === "voice" && (
        <div className="flex-1 flex flex-col bg-gradient-to-b from-stone-900 to-stone-950 text-white rounded-3xl border border-stone-800 p-6 sm:p-9 shadow-xl space-y-6">
          {/* Studio Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-800 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-emerald-400 animate-pulse" />
                <h2 className="font-serif font-bold text-lg sm:text-xl text-white">
                  FloraVoice Live Studio
                </h2>
                <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800">
                  Gemini 3.8 Live API
                </span>
              </div>
              <p className="text-xs text-stone-400 mt-0.5">
                Spoken botanical conversation in real-time. Speak out loud to ask questions or discuss your plants.
              </p>
            </div>

            {/* Botanist Persona Selection */}
            <div className="flex items-center gap-1.5 p-1 bg-stone-900/90 rounded-2xl border border-stone-800 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setSpeechGender("female");
                  try {
                    localStorage.setItem("floraguide_voice_preference", "female");
                  } catch {}
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  speechGender === "female"
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "text-stone-400 hover:text-white"
                }`}
              >
                Eleanor (Female)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpeechGender("male");
                  try {
                    localStorage.setItem("floraguide_voice_preference", "male");
                  } catch {}
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  speechGender === "male"
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "text-stone-400 hover:text-white"
                }`}
              >
                Julian (Male)
              </button>
            </div>
          </div>

          {/* Central Acoustic Orb & Live State */}
          <div className="py-8 flex flex-col items-center justify-center space-y-5">
            <div className="relative flex items-center justify-center">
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
                className="absolute w-44 h-44 rounded-full bg-emerald-500/20 blur-md pointer-events-none"
              />

              <div
                className={`w-28 h-28 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 relative z-10 ${
                  voiceState === "speaking"
                    ? "bg-gradient-to-tr from-emerald-500 via-teal-400 to-emerald-300 shadow-emerald-500/40 ring-4 ring-emerald-400/50"
                    : voiceState === "listening"
                    ? isMuted
                      ? "bg-stone-800 shadow-stone-900/60 ring-2 ring-stone-700"
                      : "bg-gradient-to-tr from-emerald-700 to-teal-600 shadow-emerald-950/60 ring-4 ring-emerald-500/30"
                    : "bg-stone-800 ring-2 ring-amber-500/40"
                }`}
              >
                {voiceState === "speaking" ? (
                  <Volume2 className="w-12 h-12 text-stone-950 animate-bounce" />
                ) : isMuted ? (
                  <MicOff className="w-12 h-12 text-stone-500" />
                ) : voiceState === "connecting" ? (
                  <RefreshCw className="w-10 h-10 text-amber-400 animate-spin" />
                ) : (
                  <Mic
                    className={`w-12 h-12 text-white transition-transform ${
                      volume > 0.1 ? "scale-110 text-emerald-200" : ""
                    }`}
                  />
                )}
              </div>
            </div>

            <div className="text-center space-y-1">
              <span
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold ${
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
                    : "Listening — Speak out loud..."
                  : voiceState === "connecting"
                  ? "Connecting to Gemini 3.8 Live API..."
                  : "Studio Ready"}
              </span>

              <p className="text-3xs text-stone-400 max-w-sm mx-auto font-sans">
                Real-time low-latency voice streaming. Ask about yellowing leaves, lighting, or watering needs.
              </p>
            </div>
          </div>

          {/* Non-blocking Notice Banner */}
          {micNotice && (
            <div className="p-3 rounded-2xl bg-amber-950/60 border border-amber-800 text-amber-200 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MicOff className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-2xs">{micNotice}</span>
              </div>
              <button
                type="button"
                onClick={handleToggleMute}
                className="px-3 py-1 bg-amber-800 hover:bg-amber-700 text-white rounded-lg text-3xs font-bold shrink-0 cursor-pointer"
              >
                Grant Mic
              </button>
            </div>
          )}

          {voiceError && (
            <div className="p-3 rounded-2xl bg-rose-950/70 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="text-2xs">{voiceError}</span>
            </div>
          )}

          {/* Real-time Conversation Log Stream */}
          <div className="bg-stone-950/70 rounded-2xl p-4 border border-stone-800/80 space-y-2 max-h-48 overflow-y-auto text-xs">
            <div className="flex items-center justify-between text-3xs font-mono uppercase text-stone-500 pb-1 border-b border-stone-800">
              <span>Studio Dialogue Log</span>
              <span>{transcripts.length} exchanges</span>
            </div>

            {transcripts.length === 0 ? (
              <p className="text-2xs text-stone-500 italic py-3 text-center font-sans">
                Say "Hello Botanist, how is my plant doing?" or enter a question below!
              </p>
            ) : (
              transcripts.map((t, idx) => (
                <div key={idx} className="flex items-start gap-2 text-2xs py-1">
                  <span className="text-3xs text-stone-500 font-mono shrink-0">{t.time}</span>
                  <p className="text-stone-300 font-sans leading-relaxed">{t.text}</p>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Voice Studio Controls (Microphone Button & Typed Input Backup) */}
          <div className="pt-2 border-t border-stone-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Mic Toggle Button */}
            <button
              type="button"
              onClick={handleToggleMute}
              className={`w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                isMuted
                  ? "bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-500/40"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-500/40"
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4 text-white" /> : <Mic className="w-4 h-4 text-white animate-pulse" />}
              <span>{isMuted ? "Unmute Mic (Currently OFF)" : "Mic is LIVE (Click to Mute)"}</span>
            </button>

            {/* Quick Typed Backup Input in Studio */}
            <form
              onSubmit={handleSendVoiceText}
              className="w-full sm:flex-1 max-w-md flex items-center gap-2 bg-stone-900 rounded-xl px-3 py-1.5 border border-stone-800"
            >
              <input
                type="text"
                value={voiceTextInput}
                onChange={(e) => setVoiceTextInput(e.target.value)}
                placeholder="Type question to send to spoken session..."
                className="flex-1 bg-transparent text-xs text-white placeholder:text-stone-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!voiceTextInput.trim()}
                className="p-1.5 bg-emerald-700 disabled:opacity-40 text-white rounded-lg cursor-pointer transition-colors"
                title="Send text to spoken session"
              >
                <CornerDownLeft className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
