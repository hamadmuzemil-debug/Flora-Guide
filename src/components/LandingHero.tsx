import React, { useRef, useState, useEffect } from "react";
import { motion } from "motion/react";
import {
  Camera,
  HeartHandshake,
  Stethoscope,
  MessageSquare,
  Calculator,
  FileDown,
  ArrowRight,
  ShieldCheck,
  Sprout,
  CheckCircle2,
  ChevronDown,
  Leaf,
  Bell,
} from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import { PhoneMockup } from "./PhoneMockup";
import botanicalBg from "../assets/images/botanical_bg_texture_1787668946554.jpg";
import translucentLeafBg from "../assets/images/translucent_leaf_bg_1787669198874.jpg";

interface LandingHeroProps {
  onGetStarted: () => void;
  onExploreFeatures: () => void;
  onOpenDoctor: () => void;
  onNavigateTab?: (tab: "identify" | "care" | "garden" | "chat" | "doctor" | "reminders") => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  onGetStarted,
  onExploreFeatures,
  onOpenDoctor,
  onNavigateTab,
}) => {
  const { t } = useLanguage();
  const heroRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<string>("hero-section");

  const sections = [
    { id: "hero-section", label: t("landing.nav.overview", "Overview") },
    { id: "how-it-works", label: t("landing.nav.how", "How It Works") },
    { id: "features-section", label: t("landing.nav.features", "Clinical Modules") },
    { id: "cta-section", label: t("landing.nav.start", "Get Started") },
  ];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  useEffect(() => {
    const sectionIds = ["hero-section", "how-it-works", "features-section", "cta-section"];
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 200;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el && el.offsetTop <= scrollPosition) {
          setActiveSection(sectionIds[i]);
          break;
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-16 lg:space-y-20 selection:bg-coral-200 selection:text-stone-900 relative">
      {/* Floating Desktop Section Quick-Navigator */}
      <div className="hidden lg:flex fixed right-3 xl:right-6 top-1/2 -translate-y-1/2 z-40 flex-col gap-1.5 bg-stone-900/80 dark:bg-black/80 backdrop-blur-md p-1.5 rounded-full border border-white/10 shadow-2xl">
        {sections.map((sec) => {
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              onClick={() => scrollToSection(sec.id)}
              className="group relative flex items-center justify-center p-2 rounded-full cursor-pointer transition-colors"
              title={sec.label}
              aria-label={sec.label}
            >
              <span
                className={`block rounded-full transition-all duration-300 ${
                  isActive
                    ? "w-3 h-3 bg-[#ff6b6b] ring-2 ring-rose-400/40 shadow-sm"
                    : "w-2 h-2 bg-white/40 group-hover:bg-white/80 group-hover:scale-125"
                }`}
              />
              {/* Tooltip on hover */}
              <span className="absolute right-9 px-2.5 py-1 rounded-lg bg-stone-900 text-white text-[11px] font-semibold whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-lg border border-white/10">
                {sec.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* 1. Asymmetric Viewport-Fitted Hero with Phone Mockup */}
      <div
        id="hero-section"
        ref={heroRef}
        className="relative overflow-hidden rounded-[28px] sm:rounded-[36px] bg-[#101815] text-white shadow-2xl border border-white/10 flex items-center min-h-[480px] lg:h-[calc(100vh-6rem)] lg:min-h-[500px] lg:max-h-[680px] xl:max-h-[720px] 2xl:max-h-[760px] scroll-mt-16"
      >
        {/* Organic botanical background textures */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
          <img
            src={botanicalBg}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover opacity-[0.08] mix-blend-overlay filter contrast-125"
          />
          <div className="absolute -right-24 -bottom-24 w-[36rem] h-[36rem] opacity-[0.16] pointer-events-none transform -rotate-12">
            <img
              src={translucentLeafBg}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover rounded-full mix-blend-screen"
            />
          </div>
        </div>

        <div className="relative z-10 w-full h-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center p-6 sm:p-10 lg:p-6 xl:p-8 2xl:p-10">
          {/* Asymmetric text content off-center */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5 lg:space-y-3.5 xl:space-y-4.5 text-left">
            {/* Clean editorial kicker (zero-pill discipline) */}
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-emerald-400 uppercase">
              <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{t("landing.eyebrow", "The Living Field Guide & Cultivation Companion")}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-3xl xl:text-4xl 2xl:text-5xl font-serif font-bold tracking-tight text-white leading-[1.14]">
              {t("landing.title", "Know your plants by name. Help them thrive in your light.")}
            </h1>

            <p className="text-sm sm:text-base lg:text-xs xl:text-sm 2xl:text-base text-stone-300 leading-relaxed font-sans max-w-lg xl:max-w-xl">
              {t(
                "landing.subtitle",
                "A gentle handbook for curious growers. Diagnose leaf distress, find each plant's natural watering rhythm, and build a lasting garden journal."
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 xl:pt-2">
              <button
                id="landing-hero-get-started-btn"
                onClick={onGetStarted}
                className="px-6 py-3 lg:px-5 lg:py-2.5 xl:px-7 xl:py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs xl:text-sm shadow-lg shadow-emerald-950/40 transition-all flex items-center gap-2 group active:scale-98 cursor-pointer"
              >
                <Camera className="w-4 h-4 xl:w-5 xl:h-5 text-white" />
                <span>{t("landing.getStarted", "Identify a Plant")}</span>
                <ArrowRight className="w-3.5 h-3.5 xl:w-4 xl:h-4 group-hover:translate-x-1.5 transition-transform" />
              </button>

              <button
                id="landing-hero-explore-features-btn"
                onClick={onExploreFeatures}
                className="px-5 py-3 lg:px-4 lg:py-2.5 xl:px-6 xl:py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs xl:text-sm font-semibold transition-all backdrop-blur-md cursor-pointer"
              >
                {t("landing.exploreFeatures", "Explore Care Guides")}
              </button>
            </div>

            {/* Quick trust metrics: Clean unboxed metadata strip */}
            <div className="pt-3 xl:pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2 xl:gap-3 text-stone-300 text-[11px] xl:text-xs font-medium">
              <div className="flex items-center gap-2 bg-white/5 p-2 xl:p-2.5 rounded-xl border border-white/10">
                <CheckCircle2 className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-emerald-400 shrink-0" />
                <span>{t("landing.trust1", "300,000+ Documented Taxa")}</span>
              </div>
              <div className="flex items-center gap-2 bg-white/5 p-2 xl:p-2.5 rounded-xl border border-white/10">
                <ShieldCheck className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-sky-400 shrink-0" />
                <span>{t("landing.trust2", "Pet Toxicity Reference")}</span>
              </div>
              <div className="flex items-center gap-2 bg-white/5 p-2 xl:p-2.5 rounded-xl border border-white/10">
                <FileDown className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-400 shrink-0" />
                <span>{t("landing.trust3", "Printable Field Sheets")}</span>
              </div>
            </div>
          </div>

          {/* Asymmetric phone mockup in hero, viewport-scaled on laptop */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end items-center relative h-full">
            <div className="relative transform lg:scale-[0.80] xl:scale-[0.88] 2xl:scale-95 origin-center lg:origin-right transition-transform duration-500 hover:rotate-0 lg:rotate-1 drop-shadow-2xl">
              <PhoneMockup variant="identify" size="md" />
            </div>
          </div>
        </div>

        {/* Quick jump arrow to next section */}
        <button
          onClick={() => scrollToSection("how-it-works")}
          className="hidden lg:flex absolute bottom-2.5 left-1/2 -translate-x-1/2 items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 hover:text-white text-[11px] font-medium backdrop-blur-md transition-all cursor-pointer group"
          title="Scroll to How It Works"
        >
          <span>{t("landing.nav.how", "How It Works")}</span>
          <ChevronDown className="w-3 h-3 group-hover:translate-y-0.5 transition-transform" />
        </button>
      </div>

      {/* 2. How it Works Section with Compact Phone Mockup Visuals in Steps */}
      <section
        id="how-it-works"
        className="lg:min-h-[calc(100vh-5.5rem)] flex flex-col justify-center scroll-mt-16 space-y-6 lg:space-y-8 text-center max-w-6xl mx-auto"
      >
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="space-y-2"
        >
          <p className="text-xs font-semibold tracking-wider text-emerald-800 dark:text-emerald-400 uppercase">
            {t("landing.howBadge", "Three Mindful Steps")}
          </p>
          <h2 className="text-2xl sm:text-4xl lg:text-3xl xl:text-4xl font-serif font-bold text-stone-900 dark:text-stone-100">
            {t("landing.howItWorks", "How FloraGuide Works")}
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 max-w-xl mx-auto font-sans">
            {t("landing.howSubtitle", "From a single leaf photograph to confident, seasonal plant care.")}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 text-left">
          {[
            {
              step: "1",
              title: t("landing.step1.title", "1. Capture or Select"),
              desc: t("landing.step1.desc", "Take a clear photograph of any leaf, stem, or bloom with your phone camera or file upload."),
              badgeBg: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800",
              cardBg: "bg-stone-50/80 dark:bg-stone-900 border-stone-200/80 dark:border-stone-800",
              mockupVariant: "upload" as const,
            },
            {
              step: "2",
              title: t("landing.step2.title", "2. Botanical Examination"),
              desc: t("landing.step2.desc", "FloraGuide inspects leaf color, surface pathology, light orientation, and natural genus characteristics."),
              badgeBg: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800",
              cardBg: "bg-stone-50/80 dark:bg-stone-900 border-stone-200/80 dark:border-stone-800",
              mockupVariant: "scanning" as const,
            },
            {
              step: "3",
              title: t("landing.step3.title", "3. Seasonal Care Rhythms"),
              desc: t("landing.step3.desc", "Receive tailored watering intervals, humidity guides, repotting cues, and printable reference sheets."),
              badgeBg: "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800",
              cardBg: "bg-stone-50/80 dark:bg-stone-900 border-stone-200/80 dark:border-stone-800",
              mockupVariant: "care" as const,
            },
          ].map((item, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className={`rounded-[26px] sm:rounded-[30px] border ${item.cardBg} p-5 sm:p-6 shadow-xs space-y-4 relative overflow-hidden hover:shadow-md transition-all group flex flex-col justify-between`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className={`w-10 h-10 rounded-xl ${item.badgeBg} flex items-center justify-center font-heading font-bold text-lg shadow-inner`}>
                    {item.step}
                  </div>
                  <span className="text-3xs font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">Step 0{item.step}</span>
                </div>
                <h3 className="font-heading font-bold text-stone-900 dark:text-stone-100 text-lg">
                  {item.title}
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed font-sans line-clamp-3">
                  {item.desc}
                </p>
              </div>

              {/* Compact Embedded Phone Mockup Window for each step */}
              <div className="pt-2 flex justify-center">
                <div className="h-44 sm:h-48 lg:h-40 xl:h-48 w-full max-w-[210px] overflow-hidden rounded-[20px] bg-stone-950 border border-stone-800/80 shadow-inner flex justify-center relative group-hover:scale-102 transition-transform">
                  <div className="transform scale-[0.80] origin-top pt-1 pointer-events-none">
                    <PhoneMockup variant={item.mockupVariant} size="xs" />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-stone-950 via-stone-950/60 to-transparent pointer-events-none" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. Bento-Grid Style Features Section with Mixed Card Sizes */}
      <section
        id="features-section"
        className="lg:min-h-[calc(100vh-5.5rem)] flex flex-col justify-center scroll-mt-16 space-y-6 lg:space-y-8"
      >
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center space-y-2 max-w-2xl mx-auto"
        >
          <p className="text-xs font-semibold tracking-wider text-emerald-800 dark:text-emerald-400 uppercase">
            {t("landing.modulesBadge", "Botanical Field Toolkit")}
          </p>
          <h2 className="text-2xl sm:text-4xl lg:text-3xl xl:text-4xl font-serif font-bold text-stone-900 dark:text-stone-100">
            {t("landing.features.title", "Everything Your Home Garden Needs to Flourish")}
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-sans">
            {t("landing.features.subtitle", "Taxonomic field manuals, leaf diagnostic care, and thoughtful tracking.")}
          </p>
        </motion.div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Card 1: Botanical Plant ID (Large Span 2 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            onClick={() => onNavigateTab ? onNavigateTab("identify") : onGetStarted()}
            role="button"
            tabIndex={0}
            className="md:col-span-2 bg-gradient-to-br from-[#1b3b2f] to-[#122820] text-white rounded-[26px] p-6 shadow-md border border-emerald-900/40 relative overflow-hidden flex flex-col justify-between group cursor-pointer hover:shadow-xl hover:-translate-y-0.5 active:scale-[0.99] transition-all"
          >
            <div className="space-y-3 relative z-10">
              <div className="w-10 h-10 rounded-xl bg-white/15 text-white flex items-center justify-center shadow-xs">
                <Camera className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-xl text-white">
                {t("landing.feat.identify.title", "Botanical Identification")}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed max-w-md">
                {t("landing.feat.identify.desc", "Identify over 300,000+ species with binomial Latin nomenclature, family taxonomy, light tolerances, and toxicity flags.")}
              </p>
            </div>
            <div className="pt-4 relative z-10 flex items-center gap-1.5 text-xs font-semibold text-emerald-300 group-hover:text-white transition-colors">
              <span>{t("landing.exploreId", "Identify a Specimen")}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </motion.div>

          {/* Card 2: Leaf Doctor Clinic */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.08 }}
            onClick={() => onNavigateTab ? onNavigateTab("doctor") : onOpenDoctor()}
            role="button"
            tabIndex={0}
            className="md:col-span-1 lg:col-span-2 bg-gradient-to-br from-[#7d3b2b] to-[#542116] text-white rounded-[26px] p-6 shadow-md border border-rose-950/40 relative overflow-hidden flex flex-col justify-between group cursor-pointer hover:shadow-xl hover:-translate-y-0.5 active:scale-[0.99] transition-all"
          >
            <div className="space-y-3 relative z-10">
              <div className="w-10 h-10 rounded-xl bg-white/15 text-white flex items-center justify-center shadow-xs">
                <Stethoscope className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-xl text-white">
                {t("landing.feat.doctor.title", "Leaf Health & Clinic")}
              </h3>
              <p className="text-xs sm:text-sm text-rose-100/90 leading-relaxed">
                {t("landing.feat.doctor.desc", "Inspect chlorosis, root rot risks, sap-sucking pests, and fertilizer burns with restorative organic protocols.")}
              </p>
            </div>
            <div className="pt-4 relative z-10 flex items-center gap-1.5 text-xs font-semibold text-rose-200 group-hover:text-white transition-colors">
              <span>{t("landing.diagnoseLeaf", "Examine Leaf Health")}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </motion.div>

          {/* Card 3: My Green Journal */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.16 }}
            onClick={() => onNavigateTab ? onNavigateTab("garden") : onGetStarted()}
            role="button"
            tabIndex={0}
            className="bg-white dark:bg-stone-900 rounded-[26px] border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-3 hover:border-emerald-500 dark:hover:border-emerald-500 hover:shadow-md hover:-translate-y-0.5 transition-all active:scale-[0.99] cursor-pointer flex flex-col justify-between group"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-xs">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                {t("landing.feat.garden.title", "My Garden Journal")}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed font-sans">
                {t("landing.feat.garden.desc", "Track your indoor specimens, log watering timestamps, and monitor upcoming seasonal care.")}
              </p>
            </div>
            <div className="pt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <span>{t("landing.viewGarden", "Open Garden")}</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
            </div>
          </motion.div>

          {/* Card 4: AI Botanist Chat */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.22 }}
            onClick={() => onNavigateTab ? onNavigateTab("chat") : onGetStarted()}
            role="button"
            tabIndex={0}
            className="bg-white dark:bg-stone-900 rounded-[26px] border border-stone-200/80 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-3 hover:border-amber-600/60 dark:hover:border-amber-600/60 hover:shadow-md hover:-translate-y-0.5 transition-all active:scale-[0.99] cursor-pointer flex flex-col justify-between group"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center justify-center shadow-xs border border-amber-200/60 dark:border-amber-800">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                {t("landing.feat.chat.title", "Botanical Consultation")}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed font-sans">
                {t("landing.feat.chat.desc", "Direct dialogue with specialized botanical advisors: Horticulturist, Soil Specialist, or Jungle Stylist.")}
              </p>
            </div>
            <div className="pt-3 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <span>{t("landing.chatWithAi", "Ask a Question")}</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
            </div>
          </motion.div>

          {/* Card 5: Watering Calculator & Reminders */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.28 }}
            onClick={() => onNavigateTab ? onNavigateTab("reminders") : onGetStarted()}
            role="button"
            tabIndex={0}
            className="bg-white dark:bg-stone-900 rounded-[26px] border border-stone-200/80 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-3 hover:border-teal-600/60 dark:hover:border-teal-600/60 hover:shadow-md hover:-translate-y-0.5 transition-all active:scale-[0.99] cursor-pointer flex flex-col justify-between group"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 flex items-center justify-center shadow-xs border border-teal-200/60 dark:border-teal-800">
                <Bell className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                {t("landing.feat.calc.title", "Watering Reminders")}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed font-sans">
                {t("landing.feat.calc.desc", "Calibrate moisture needs, schedule browser notifications, and track upcoming hydration rhythms.")}
              </p>
            </div>
            <div className="pt-3 flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
              <span>{t("landing.calcWater", "Open Reminders")}</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
            </div>
          </motion.div>

          {/* Card 6: PDF Manual Export */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.34 }}
            onClick={() => onNavigateTab ? onNavigateTab("garden") : onGetStarted()}
            role="button"
            tabIndex={0}
            className="bg-white dark:bg-stone-900 rounded-[26px] border border-stone-200/80 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-3 hover:border-emerald-600/60 dark:hover:border-emerald-600/60 hover:shadow-md hover:-translate-y-0.5 transition-all active:scale-[0.99] cursor-pointer flex flex-col justify-between group"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shadow-xs border border-emerald-200/60 dark:border-emerald-800">
                <FileDown className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                {t("landing.feat.pdf.title", "Printable Field Sheets")}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed font-sans">
                {t("landing.feat.pdf.desc", "Generate clean botanical care documents to keep by your pots or share with a plant sitter.")}
              </p>
            </div>
            <div className="pt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <span>{t("landing.exportPdf", "Print Manual")}</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. Bottom Botanical Invitation Section */}
      <motion.section
        id="cta-section"
        initial={{ opacity: 0, scale: 0.98 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="lg:min-h-[calc(100vh-8rem)] flex flex-col justify-center scroll-mt-16 bg-[#162720] text-white rounded-[28px] sm:rounded-[36px] p-8 sm:p-12 lg:p-10 xl:p-14 text-center space-y-6 shadow-2xl relative overflow-hidden border border-emerald-900/40"
      >
        {/* Subtle botanical texture overlay */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.07] overflow-hidden select-none">
          <img
            src={botanicalBg}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover mix-blend-overlay filter contrast-125"
          />
        </div>

        <div className="relative z-10 w-14 h-14 rounded-2xl bg-emerald-950/80 border border-emerald-500/30 text-emerald-300 flex items-center justify-center mx-auto shadow-lg">
          <Sprout className="w-7 h-7" />
        </div>
        <div className="relative z-10 space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-4xl lg:text-3xl xl:text-4xl font-serif font-bold text-white tracking-tight">
            {t("landing.cta.title", "Give every leaf in your home the care it deserves.")}
          </h2>
          <p className="text-xs sm:text-sm text-stone-300 font-sans">
            {t("landing.cta.subtitle", "Start with a simple photo. Build custom watering schedules and cultivate a living personal garden journal.")}
          </p>
        </div>
        <div>
          <button
            id="landing-cta-start-identification-btn"
            onClick={onGetStarted}
            className="relative z-10 px-8 py-3.5 lg:px-9 lg:py-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-sm sm:text-base shadow-xl shadow-emerald-950/50 transition-all inline-flex items-center gap-2.5 active:scale-98 cursor-pointer"
          >
            <Camera className="w-5 h-5 text-white" />
            <span>{t("landing.ctaBtn", "Begin with Your First Plant")}</span>
          </button>
        </div>
      </motion.section>
    </div>
  );
};
