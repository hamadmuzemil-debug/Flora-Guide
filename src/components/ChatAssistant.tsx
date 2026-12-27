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
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { ChatMessage, PlantData } from "../types";
import { useLanguage } from "../context/LanguageContext";
import { useSubscription } from "../context/SubscriptionContext";
import { speakBotanicalText, stopSpeaking, VoiceGender } from "../utils/speechVoice";

interface ChatAssistantProps {
  activePlant: PlantData | null;
}

interface PromptSuggestion {
  icon: React.ReactNode;
  title: string;
  query: string;
}

export const ChatAssistant: React.FC<ChatAssistantProps> = ({
  activePlant,
}) => {
  const { t, language } = useLanguage();
  const { isPremium, remaining, limits, getAuthHeaders, openUpgradeModal, refreshStatus } =
    useSubscription();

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
    scrollToBottom();
  }, [messages, isLoading]);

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
    if (textToSend.trim().length > 2000) {
      const lenErr: ChatMessage = {
        id: `err-${Date.now()}`,
        role: "model",
        text: "Please keep your message under 2,000 characters so we can respond quickly and accurately.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, lenErr]);
      return;
    }

    const submittedDraft = textToSend.trim();
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: submittedDraft,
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
      const historyPayload = newHistory.slice(-10).map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const authHeaders = await getAuthHeaders();

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          message: submittedDraft,
          history: historyPayload,
          plantContext: activePlant || null,
          persona: "botanist",
          modelSpeed: "balanced",
          language,
        }),
      });

      const data = await res.json();
      if (res.status === 402 || data?.code === "FREE_LIMIT_REACHED") {
        openUpgradeModal("chat");
        throw new Error(data.error || "Daily free botanical chat limit reached.");
      }
      if (!res.ok) {
        if (res.status === 503 || data?.retryable) {
          setInput(submittedDraft);
        }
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
        text: `**Consultation Notice:** ${err.message || "Unable to reach the botanical consultation server. Your draft has been kept—please try again."}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      refreshStatus();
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

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col min-h-[calc(100vh-140px)] py-4 sm:py-6 space-y-6">
      {/* Formal Header */}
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
      </div>

      {/* ================= FORMAL CHATBOT PAGE ================= */}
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

            <div className="flex flex-wrap items-center justify-center gap-2 text-3xs text-stone-400 mt-2 font-sans tabular-nums">
              <span>
                Press Enter to send. Use Shift+Enter for new line.
              </span>
              {!isPremium && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {remaining.chat} of {limits.chat} free messages left today
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => openUpgradeModal("chat")}
                    className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Upgrade
                  </button>
                </>
              )}
            </div>
          </div>
      </div>
    </div>
  );
};
