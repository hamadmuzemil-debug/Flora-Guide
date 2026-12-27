import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Navbar, NavTabType } from "./components/Navbar";
import { ImageUploader } from "./components/ImageUploader";
import { PlantCareView } from "./components/PlantCareView";
import { ChatAssistant } from "./components/ChatAssistant";
import { MyGarden } from "./components/MyGarden";
import { PlantDoctorModal } from "./components/PlantDoctorModal";
import { PlantDoctorView } from "./components/PlantDoctorView";
import { WateringCalculator } from "./components/WateringCalculator";
import { LandingHero } from "./components/LandingHero";
import { PrivacyModal } from "./components/PrivacyModal";
import { DashboardView } from "./components/DashboardView";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { SettingsModal } from "./components/SettingsModal";
import { GrowthTrackerModal } from "./components/GrowthTrackerModal";
import { RecycleBinModal } from "./components/RecycleBinModal";
import { WateringRemindersModal } from "./components/WateringRemindersModal";
import { RemindersSection } from "./components/RemindersSection";
import { DataExportModal } from "./components/DataExportModal";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { PWAInstallPrompt } from "./components/PWAInstallPrompt";
import { getDuePlants, checkAndTriggerDueReminders } from "./services/wateringReminders";
import { PlantData, PlantPersonality, SavedPlant, GrowthLogEntry } from "./types";
import { calculateWateringStreakOnWater, generatePlantPersonality } from "./utils/plantFun";
import { PlantReportCardModal } from "./components/PlantReportCardModal";
import { STARTER_SAVED_PLANTS } from "./data/starterPlants";
import { LanguageProvider, useLanguage } from "./context/LanguageContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SubscriptionProvider, useSubscription } from "./context/SubscriptionContext";
import { WeatherProvider } from "./context/WeatherContext";
import { CloudSyncBanner } from "./components/CloudSyncBanner";
import { PremiumUpgradeModal } from "./components/PremiumUpgradeModal";
import { OwnerBetaDashboardModal } from "./components/OwnerBetaDashboardModal";
import {
  subscribeToPlants,
  subscribeToRecycledPlants,
  savePlantToFirestore,
  updatePlantInFirestore,
  deletePlantToRecycleBinInFirestore,
  restorePlantFromRecycleBinInFirestore,
  permanentlyDeleteRecycledPlantInFirestore,
  emptyRecycleBinInFirestore,
  batchMigrateLocalPlantsToFirestore,
} from "./utils/firestoreGarden";
import { AlertCircle, CheckCircle2, Stethoscope, Sprout, Trash2 } from "lucide-react";
import botanicalBg from "./assets/images/botanical_bg_texture_1787668946554.jpg";
import translucentLeafBg from "./assets/images/translucent_leaf_bg_1787669198874.jpg";

const STORAGE_KEY = "floraguide_saved_plants_v1";
const RECYCLE_KEY = "floraguide_recycled_plants_v1";
const SESSION_INTERACTED_KEY = "floraguide_session_interacted";

function FloraGuideMain() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { getAuthHeaders, openUpgradeModal, refreshStatus } = useSubscription();
  const [showLanding, setShowLanding] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<NavTabType>("home");
  const [activePlant, setActivePlant] = useState<PlantData | null>(null);
  const [activePlantImage, setActivePlantImage] = useState<string | null>(null);
  const [isLoadingIdentification, setIsLoadingIdentification] = useState(false);

  const [savedPlants, setSavedPlants] = useState<SavedPlant[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("botanica_saved_plants_v1");
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });

  const [recycledPlants, setRecycledPlants] = useState<SavedPlant[]>(() => {
    try {
      const recycled = localStorage.getItem(RECYCLE_KEY);
      if (recycled !== null) {
        const parsed = JSON.parse(recycled);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });

  const [isBetaStatsOpen, setIsBetaStatsOpen] = useState(false);

  // Real-time Firestore sync when authenticated
  useEffect(() => {
    if (!user) return;

    // Listen to user's saved plants in Firestore
    const unsubPlants = subscribeToPlants(
      user.uid,
      (firestorePlants) => {
        // If Firestore has no plants yet but user had local starter/saved plants, migrate them to cloud
        if (firestorePlants.length === 0 && savedPlants.length > 0) {
          batchMigrateLocalPlantsToFirestore(user.uid, savedPlants);
        } else if (firestorePlants.length > 0) {
          setSavedPlants(firestorePlants);
        }
      },
      (err) => console.error("Firestore plants sync error:", err)
    );

    // Listen to user's recycled plants in Firestore
    const unsubRecycled = subscribeToRecycledPlants(
      user.uid,
      (firestoreRecycled) => {
        setRecycledPlants(firestoreRecycled);
      },
      (err) => console.error("Firestore recycled plants sync error:", err)
    );

    return () => {
      unsubPlants();
      unsubRecycled();
    };
  }, [user]);

  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [isDoctorModalOpen, setIsDoctorModalOpen] = useState(false);
  const [isCalculatorModalOpen, setIsCalculatorModalOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isRemindersModalOpen, setIsRemindersModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [growthTrackerPlant, setGrowthTrackerPlant] = useState<SavedPlant | null>(null);
  const [reportCardPlant, setReportCardPlant] = useState<SavedPlant | null>(null);

  // Computed due plants count for watering notification badge
  const dueWateringCount = getDuePlants(savedPlants).length;

  // Background check for watering reminders
  useEffect(() => {
    if (savedPlants.length > 0) {
      checkAndTriggerDueReminders(savedPlants);
    }
  }, [savedPlants]);

  const handleWaterPlantDirect = async (plantId: string) => {
    const todayStr = new Date().toISOString().split("T")[0];
    let feedback = "Plant marked as watered today!";
    const updated = savedPlants.map((p) => {
      if (p.id !== plantId) return p;
      const streak = calculateWateringStreakOnWater(p);
      feedback = streak.wasAlreadyWateredToday
        ? `Already watered today (${streak.wateringStreak}-water streak).`
        : streak.wasOnTime
        ? `Watered on time! ${streak.wateringStreak}-water streak.`
        : "Watered today — new care streak started!";
      return {
        ...p,
        lastWateredDate: todayStr,
        wateringStreak: streak.wateringStreak,
        bestWateringStreak: streak.bestWateringStreak,
        lastOnTimeWateredDate: streak.lastOnTimeWateredDate,
        wateringHistory: streak.wateringHistory,
      };
    });
    setSavedPlants(updated);

    const plantToUpdate = updated.find((p) => p.id === plantId);
    if (user && plantToUpdate) {
      await updatePlantInFirestore(user.uid, plantToUpdate);
    }
    setToastMessage({ text: feedback, type: "success" });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleUpdatePlantInterval = async (plantId: string, newInterval: number) => {
    const updated = savedPlants.map((p) =>
      p.id === plantId ? { ...p, wateringIntervalDays: newInterval } : p
    );
    setSavedPlants(updated);

    const plantToUpdate = updated.find((p) => p.id === plantId);
    if (user && plantToUpdate) {
      await updatePlantInFirestore(user.uid, plantToUpdate);
    }
    setToastMessage({ text: `Watering interval updated to ${newInterval} days!`, type: "success" });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleImportPlants = async (importedPlants: SavedPlant[], mode: "merge" | "replace") => {
    let newList: SavedPlant[];
    if (mode === "replace") {
      newList = importedPlants;
    } else {
      const existingIds = new Set(savedPlants.map((p) => p.id));
      const uniqueImported = importedPlants.filter((p) => !existingIds.has(p.id));
      newList = [...savedPlants, ...uniqueImported];
    }
    setSavedPlants(newList);
    if (user) {
      await batchMigrateLocalPlantsToFirestore(user.uid, newList);
    }
    setToastMessage({
      text: `Successfully imported ${importedPlants.length} plants into your garden!`,
      type: "success",
    });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const dismissLanding = () => {
    setShowLanding(false);
    try {
      sessionStorage.setItem(SESSION_INTERACTED_KEY, "true");
    } catch {
      // ignore
    }
  };

  const handleGoHome = () => {
    setShowLanding(true);
    setActiveTab("home");
  };

  const handleTabChange = (tab: NavTabType) => {
    if (tab === "home") {
      handleGoHome();
    } else {
      dismissLanding();
      setActiveTab(tab);
    }
  };

  // Sync saved plants to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedPlants));
    } catch (err) {
      console.error("Failed to persist saved plants:", err);
    }
  }, [savedPlants]);

  // Sync recycled plants to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(RECYCLE_KEY, JSON.stringify(recycledPlants));
    } catch (err) {
      console.error("Failed to persist recycled plants:", err);
    }
  }, [recycledPlants]);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Plant Identification Handler
  const handleIdentify = async (payload: {
    base64: string;
    mimeType: string;
    notes: string;
    language?: string;
  }) => {
    dismissLanding();
    setIsLoadingIdentification(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/identify-plant", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          imageBase64: payload.base64,
          mimeType: payload.mimeType,
          notes: payload.notes,
          language: payload.language,
        }),
      });

      const json = await res.json();
      if (res.status === 402 || json?.code === "FREE_LIMIT_REACHED") {
        openUpgradeModal("identify");
        throw new Error(json.error || "Daily free plant identification limit reached.");
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Plant identification failed. Please try a clearer photo.");
      }

      if (json.data && json.data.isPlant === false) {
        const notPlantText = json.data.notPlantMessage || "This is not a plant. Please upload a clear photo of a plant, leaf, or flower.";
        showToast(notPlantText, "error");
        throw new Error(notPlantText);
      }

      setActivePlant(json.data);
      setActivePlantImage(payload.base64);
      setActiveTab("care");
      showToast(`Successfully identified: ${json.data.commonName || "Plant"}`);
    } catch (err: any) {
      console.error("Identification error:", err);
      if (!err.message?.includes("couldn't detect a plant")) {
        showToast(err.message || "Failed to identify plant. Please try again.", "error");
      }
      throw err;
    } finally {
      setIsLoadingIdentification(false);
      refreshStatus();
    }
  };

  // Save Plant to Garden
  const handleSaveToGarden = (
    nickname: string,
    wateringInterval: number,
    extras?: { room: string; personality: PlantPersonality }
  ) => {
    if (!activePlant || !activePlantImage) return;

    const assignedRoom = extras?.room || "Living Room";
    const assignedPersonality = extras?.personality || generatePlantPersonality(activePlant);
    const todayKey = new Date().toISOString().split("T")[0];

    const newPlant: SavedPlant = {
      id: `plant_${Date.now()}`,
      nickname: nickname || activePlant.commonName,
      plantData: activePlant,
      imageUrl: activePlantImage,
      dateAdded: new Date().toISOString(),
      lastWateredDate: new Date().toISOString(),
      wateringIntervalDays: wateringInterval || 7,
      location: assignedRoom,
      room: assignedRoom,
      personality: assignedPersonality,
      wateringStreak: 1,
      bestWateringStreak: 1,
      lastOnTimeWateredDate: todayKey,
      wateringHistory: [todayKey],
      healthScore: 95,
      growthLogs: [
        {
          id: `log_init_${Date.now()}`,
          date: todayKey,
          heightCm: 25,
          leafCount: 8,
          notes: "Added to My Garden collection.",
        },
      ],
    };

    setSavedPlants((prev) => [newPlant, ...prev]);
    if (user) {
      savePlantToFirestore(user.uid, newPlant);
    }
    showToast(`Added "${newPlant.nickname}" (${assignedPersonality.title}) to ${assignedRoom}!`);
  };

  // Update a plant's assigned room
  const handleUpdatePlantRoom = (plantId: string, room: string) => {
    setSavedPlants((prev) =>
      prev.map((p) => {
        if (p.id !== plantId) return p;
        const updated: SavedPlant = { ...p, room, location: room };
        if (reportCardPlant?.id === plantId) {
          setReportCardPlant(updated);
        }
        if (user) {
          updatePlantInFirestore(user.uid, updated);
        }
        return updated;
      })
    );
    showToast(`Moved plant to ${room}.`);
  };

  // Update a plant's nickname & personality (from report card modal or garden)
  const handleUpdatePlantPersonality = (
    plantId: string,
    nickname: string,
    personality: PlantPersonality
  ) => {
    const isSavedInList = savedPlants.some((p) => p.id === plantId);
    if (!isSavedInList) {
      setReportCardPlant((prev) =>
        prev && prev.id === plantId ? { ...prev, nickname, personality } : prev
      );
      return;
    }

    setSavedPlants((prev) =>
      prev.map((p) => {
        if (p.id !== plantId) return p;
        const updated: SavedPlant = { ...p, nickname, personality };
        if (reportCardPlant?.id === plantId) {
          setReportCardPlant(updated);
        }
        if (user) {
          updatePlantInFirestore(user.uid, updated);
        }
        return updated;
      })
    );
  };

  // Add Growth Log Handler
  const handleAddGrowthLog = (
    plantId: string,
    log: { date: string; heightCm: number; leafCount: number; notes?: string; photoUrl?: string }
  ) => {
    const newEntry: GrowthLogEntry = {
      id: `log_${Date.now()}`,
      ...log,
    };

    setSavedPlants((prev) =>
      prev.map((p) => {
        if (p.id === plantId) {
          const updatedLogs = [...(p.growthLogs || []), newEntry];
          const updatedPlant = { ...p, growthLogs: updatedLogs };
          if (growthTrackerPlant && growthTrackerPlant.id === plantId) {
            setGrowthTrackerPlant(updatedPlant);
          }
          if (user) {
            updatePlantInFirestore(user.uid, updatedPlant);
          }
          return updatedPlant;
        }
        return p;
      })
    );
    showToast("Growth measurement logged successfully! 📈");
  };

  // Delete Growth Log Handler
  const handleDeleteGrowthLog = (plantId: string, logId: string) => {
    setSavedPlants((prev) =>
      prev.map((p) => {
        if (p.id === plantId) {
          const updatedLogs = (p.growthLogs || []).filter((l) => l.id !== logId);
          const updatedPlant = { ...p, growthLogs: updatedLogs };
          if (growthTrackerPlant && growthTrackerPlant.id === plantId) {
            setGrowthTrackerPlant(updatedPlant);
          }
          if (user) {
            updatePlantInFirestore(user.uid, updatedPlant);
          }
          return updatedPlant;
        }
        return p;
      })
    );
    showToast("Growth entry removed.");
  };

  // Check if active plant is already in garden
  const isCurrentPlantSaved = !!(
    activePlant &&
    savedPlants.some(
      (p) =>
        p.plantData.commonName === activePlant.commonName ||
        p.plantData.scientificName === activePlant.scientificName
    )
  );

  // Water Plant Handler (updates care streak)
  const handleWaterPlant = (plantId: string) => {
    let feedback = "Plant marked as watered today!";
    setSavedPlants((prev) =>
      prev.map((p) => {
        if (p.id === plantId) {
          const streak = calculateWateringStreakOnWater(p);
          feedback = streak.wasAlreadyWateredToday
            ? `Already watered today (${streak.wateringStreak}-water streak).`
            : streak.wasOnTime
            ? `Watered on time! ${streak.wateringStreak}-water streak.`
            : "Watered today — new care streak started!";
          const updated: SavedPlant = {
            ...p,
            lastWateredDate: new Date().toISOString(),
            wateringStreak: streak.wateringStreak,
            bestWateringStreak: streak.bestWateringStreak,
            lastOnTimeWateredDate: streak.lastOnTimeWateredDate,
            wateringHistory: streak.wateringHistory,
          };
          if (user) {
            updatePlantInFirestore(user.uid, updated);
          }
          return updated;
        }
        return p;
      })
    );
    showToast(feedback);
  };

  // Fertilize Plant Handler
  const handleFertilizePlant = (plantId: string) => {
    setSavedPlants((prev) =>
      prev.map((p) => {
        if (p.id === plantId) {
          const updated = { ...p, lastFertilizedDate: new Date().toISOString() };
          if (user) {
            updatePlantInFirestore(user.uid, updated);
          }
          return updated;
        }
        return p;
      })
    );
    showToast("Plant fertilized! 🌿 Nutrient log updated.");
  };

  // Delete Plant Handler (Moves plant to Recycle Bin)
  const handleDeletePlant = (plantId: string) => {
    const plantToDelete = savedPlants.find((p) => p.id === plantId);
    if (!plantToDelete) return;

    setSavedPlants((prev) => prev.filter((p) => p.id !== plantId));
    setRecycledPlants((prev) => [plantToDelete, ...prev]);

    if (user) {
      deletePlantToRecycleBinInFirestore(user.uid, plantToDelete);
    }

    showToast(
      `Moved "${plantToDelete.nickname}" to Recycle Bin. You can restore it anytime!`
    );
  };

  // Restore Plant from Recycle Bin back to Garden
  const handleRestorePlant = (plantId: string) => {
    const plantToRestore = recycledPlants.find((p) => p.id === plantId);
    if (!plantToRestore) return;

    setRecycledPlants((prev) => prev.filter((p) => p.id !== plantId));
    setSavedPlants((prev) => [plantToRestore, ...prev]);

    if (user) {
      restorePlantFromRecycleBinInFirestore(user.uid, plantToRestore);
    }

    showToast(`Restored "${plantToRestore.nickname}" back to My Garden! 🌿`);
  };

  // Permanently Delete Plant from Recycle Bin
  const handlePermanentDeletePlant = (plantId: string) => {
    const plantToDelete = recycledPlants.find((p) => p.id === plantId);
    setRecycledPlants((prev) => prev.filter((p) => p.id !== plantId));

    if (user) {
      permanentlyDeleteRecycledPlantInFirestore(user.uid, plantId);
    }

    showToast(`Permanently deleted "${plantToDelete?.nickname || "plant"}".`);
  };

  // Empty Recycle Bin
  const handleEmptyRecycleBin = () => {
    const ids = recycledPlants.map((p) => p.id);
    setRecycledPlants([]);

    if (user && ids.length > 0) {
      emptyRecycleBinInFirestore(user.uid, ids);
    }

    showToast("Recycle Bin emptied.");
  };

  // Load Sample Starter Plants
  const handleLoadStarterPlants = () => {
    setSavedPlants(STARTER_SAVED_PLANTS);
    if (user) {
      batchMigrateLocalPlantsToFirestore(user.uid, STARTER_SAVED_PLANTS);
    }
    showToast("Loaded sample plants into My Garden!");
  };

  // Select Plant from Garden to View
  const handleSelectFromGarden = (plant: SavedPlant) => {
    dismissLanding();
    setActivePlant(plant.plantData);
    setActivePlantImage(plant.imageUrl);
    setActiveTab("care");
  };

  return (
    <WeatherProvider savedPlants={savedPlants}>
      <div className="min-h-screen bg-stone-100/80 dark:bg-[#0f1311] text-stone-900 dark:text-stone-100 font-sans flex flex-col relative overflow-x-hidden selection:bg-emerald-200 selection:text-emerald-900 transition-colors duration-200">
      {/* Translucent Leaf Background & Subtle Wallpaper Texture */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none">
        {/* Fine Botanical Linen Texture */}
        <img
          src={botanicalBg}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover opacity-[0.05] dark:opacity-[0.03] mix-blend-multiply dark:mix-blend-screen filter contrast-125"
        />

        {/* Translucent Backlit Monstera Leaf Background Image */}
        <div className="absolute -top-12 -right-16 w-[45rem] max-w-[80vw] h-[45rem] opacity-[0.14] md:opacity-[0.18] dark:opacity-[0.06] mix-blend-multiply dark:mix-blend-screen rounded-full blur-[1px] transform rotate-12 scale-110 transition-all">
          <img
            src={translucentLeafBg}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover rounded-full mask-gradient"
          />
        </div>

        {/* Floating Secondary Translucent Leaf Accent (Bottom-Left) */}
        <div className="absolute -bottom-24 -left-20 w-[38rem] max-w-[70vw] h-[38rem] opacity-[0.10] md:opacity-[0.14] dark:opacity-[0.05] mix-blend-multiply dark:mix-blend-screen rounded-full transform -rotate-45 scale-105 pointer-events-none">
          <img
            src={translucentLeafBg}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover rounded-full"
          />
        </div>
      </div>

      {/* Navigation Bar & Offline Status Banner */}
      <div className="relative z-10 flex flex-col flex-1">
        <OfflineIndicator />
        <Navbar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          hasActivePlant={!!activePlant}
          activePlantName={activePlant?.commonName}
          savedCount={savedPlants.length}
          onHome={handleGoHome}
          isLanding={showLanding || activeTab === "home"}
          onOpenReminders={() => handleTabChange("reminders")}
          onOpenExport={() => setIsExportModalOpen(true)}
          onOpenBetaStats={() => setIsBetaStatsOpen(true)}
          dueWateringCount={dueWateringCount}
        />

        {/* Cloud Sync Persistence Banner */}
        <CloudSyncBanner />

        {/* Main Content Area */}
        <main className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 ${showLanding || activeTab === "home" ? "py-2 sm:py-3 lg:py-2.5" : "py-6"}`}>
        {/* Toast Notification */}
        {toastMessage && (
          <div
            className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2.5 transition-all animate-in fade-in slide-in-from-top-4 ${
              toastMessage.type === "success"
                ? "bg-emerald-900 text-emerald-50 border-emerald-700"
                : "bg-rose-900 text-rose-50 border-rose-700"
            }`}
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Landing Page (Shown on initial visit before first user interaction or when user navigates to Home) */}
        {showLanding || activeTab === "home" ? (
          <LandingHero
            onGetStarted={() => {
              handleTabChange("identify");
            }}
            onExploreFeatures={() => {
              const el = document.getElementById("features-section");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            onOpenDoctor={() => {
              handleTabChange("doctor");
              setIsDoctorModalOpen(true);
            }}
            onNavigateTab={(tab) => {
              handleTabChange(tab as NavTabType);
              if (tab === "doctor") {
                setIsDoctorModalOpen(true);
              }
            }}
          />
        ) : (
          <AnimatePresence mode="wait">
            {/* View 0: Mobile Dashboard (Matching image.png) */}
            {activeTab === "dashboard" && (
              <motion.div
                key="tab-dashboard"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <DashboardView
                  savedPlants={savedPlants}
                  onStartDiagnosis={() => setActiveTab("identify")}
                  onOpenDoctor={() => setIsDoctorModalOpen(true)}
                  onSelectPlant={handleSelectFromGarden}
                  onAddPlant={() => setActiveTab("identify")}
                  onOpenReminders={() => handleTabChange("reminders")}
                  onNavigateToGarden={() => setActiveTab("garden")}
                  onOpenGrowthTracker={(plant) => setGrowthTrackerPlant(plant)}
                  onLoadStarterPlants={handleLoadStarterPlants}
                />
              </motion.div>
            )}

            {/* View 1: Dedicated Plant Reminders Section */}
            {activeTab === "reminders" && (
              <motion.div
                key="tab-reminders"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <RemindersSection
                  plants={savedPlants}
                  onWaterPlant={handleWaterPlantDirect}
                  onSelectPlant={handleSelectFromGarden}
                  onAddNewPlant={() => handleTabChange("identify")}
                  onLoadStarterPlants={handleLoadStarterPlants}
                  onUpdatePlantInterval={handleUpdatePlantInterval}
                />
              </motion.div>
            )}

            {/* View 2: Identify Plant */}
            {activeTab === "identify" && (
              <motion.div
                key="tab-identify"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <ImageUploader
                  onIdentify={handleIdentify}
                  isLoading={isLoadingIdentification}
                />
              </motion.div>
            )}

            {/* View 3: Plant Care Guide */}
            {activeTab === "care" && activePlant && (
              <motion.div
                key="tab-care"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <PlantCareView
                  plant={activePlant}
                  imageUrl={activePlantImage || ""}
                  onSaveToGarden={handleSaveToGarden}
                  isSaved={isCurrentPlantSaved}
                  onOpenChatWithPlant={() => setActiveTab("chat")}
                  onOpenDoctorWithPlant={() => setIsDoctorModalOpen(true)}
                  onOpenCalculator={() => setIsCalculatorModalOpen(true)}
                  onOpenReportCard={(personality, nickname, room) => {
                    const existing = savedPlants.find(
                      (p) =>
                        p.plantData.commonName === activePlant.commonName ||
                        p.plantData.scientificName === activePlant.scientificName
                    );
                    if (existing) {
                      setReportCardPlant({
                        ...existing,
                        personality: existing.personality || personality,
                      });
                    } else {
                      setReportCardPlant({
                        id: `preview_${Date.now()}`,
                        nickname: nickname || activePlant.commonName,
                        plantData: activePlant,
                        imageUrl: activePlantImage || "",
                        dateAdded: new Date().toISOString(),
                        lastWateredDate: new Date().toISOString(),
                        wateringIntervalDays: 7,
                        location: room,
                        room,
                        personality,
                        healthScore: 95,
                        wateringStreak: 0,
                        bestWateringStreak: 0,
                      });
                    }
                  }}
                />
              </motion.div>
            )}

            {/* View 4: My Green Journal */}
            {activeTab === "garden" && (
              <motion.div
                key="tab-garden"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <MyGarden
                  savedPlants={savedPlants}
                  onSelectPlant={handleSelectFromGarden}
                  onWaterPlant={handleWaterPlant}
                  onFertilizePlant={handleFertilizePlant}
                  onDeletePlant={handleDeletePlant}
                  onAddNewPlantClick={() => setActiveTab("identify")}
                  onOpenGrowthTracker={(plant) => setGrowthTrackerPlant(plant)}
                  onLoadStarterPlants={handleLoadStarterPlants}
                  onOpenReminders={() => handleTabChange("reminders")}
                  onOpenExport={() => setIsExportModalOpen(true)}
                  onUpdatePlantRoom={handleUpdatePlantRoom}
                  onOpenReportCard={(plant) => setReportCardPlant(plant)}
                />
              </motion.div>
            )}

            {/* View 4: AI Botanist Chat */}
            {activeTab === "chat" && (
              <motion.div
                key="tab-chat"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <ChatAssistant activePlant={activePlant} />
              </motion.div>
            )}

            {/* View 5: Standalone Plant Doctor Tab */}
            {activeTab === "doctor" && (
              <motion.div
                key="tab-doctor"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <PlantDoctorView initialImage={activePlantImage || undefined} />
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Plant Doctor Modal */}
      <PlantDoctorModal
        isOpen={isDoctorModalOpen}
        onClose={() => setIsDoctorModalOpen(false)}
        initialImage={activePlantImage}
      />

      {/* Watering Calculator Modal */}
      <WateringCalculator
        isOpen={isCalculatorModalOpen}
        onClose={() => setIsCalculatorModalOpen(false)}
        plantContext={activePlant}
      />

      {/* Privacy Disclosure Modal */}
      <PrivacyModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        onOpenPrivacy={() => setIsPrivacyModalOpen(true)}
        onOpenReminders={() => handleTabChange("reminders")}
        onOpenExport={() => setIsExportModalOpen(true)}
      />

      {/* Watering Reminders Modal */}
      <WateringRemindersModal
        isOpen={isRemindersModalOpen}
        onClose={() => setIsRemindersModalOpen(false)}
        plants={savedPlants}
        onWaterPlant={handleWaterPlantDirect}
      />

      {/* Garden Data & Export Modal */}
      <DataExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        plants={savedPlants}
        onImportPlants={handleImportPlants}
      />

      {/* PWA Install Prompt Banner */}
      <PWAInstallPrompt />

      {/* Growth Tracker Modal with Recharts Visual Graph */}
      <GrowthTrackerModal
        plant={growthTrackerPlant}
        isOpen={!!growthTrackerPlant}
        onClose={() => setGrowthTrackerPlant(null)}
        onAddGrowthLog={handleAddGrowthLog}
        onDeleteGrowthLog={handleDeleteGrowthLog}
      />

      {/* Recycle Bin Modal */}
      <RecycleBinModal
        isOpen={isRecycleBinOpen}
        onClose={() => setIsRecycleBinOpen(false)}
        recycledPlants={recycledPlants}
        onRestorePlant={handleRestorePlant}
        onPermanentDeletePlant={handlePermanentDeletePlant}
        onEmptyRecycleBin={handleEmptyRecycleBin}
      />

      {/* Shareable Plant Report Card Modal */}
      <PlantReportCardModal
        plant={reportCardPlant}
        isOpen={!!reportCardPlant}
        onClose={() => setReportCardPlant(null)}
        onUpdatePersonality={handleUpdatePlantPersonality}
      />

      {/* Premium Membership & Whop Checkout Modal */}
      <PremiumUpgradeModal />

      {/* Owner-Only Private Beta Cost & Reliability Dashboard */}
      <OwnerBetaDashboardModal
        isOpen={isBetaStatsOpen}
        onClose={() => setIsBetaStatsOpen(false)}
      />

      {/* Floating Recycle Bin Button at Bottom Corner */}
      <div className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40">
        <button
          onClick={() => setIsRecycleBinOpen(true)}
          className="relative p-3.5 sm:p-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white shadow-xl hover:shadow-2xl transition-all cursor-pointer border border-stone-700 flex items-center justify-center group active:scale-95"
          title="Open Recycle Bin"
          aria-label="Open Recycle Bin"
        >
          <Trash2 className="w-5 h-5 text-rose-400 group-hover:scale-110 transition-transform" />
          {recycledPlants.length > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-500 text-white font-mono text-[10px] font-extrabold flex items-center justify-center border-2 border-stone-900 shadow-sm animate-pulse">
              {recycledPlants.length}
            </span>
          )}
        </button>
      </div>

      {/* Mobile Floating Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onOpenQuickScan={() => {
          handleTabChange("identify");
        }}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        onOpenReminders={() => handleTabChange("reminders")}
        dueCount={dueWateringCount}
        savedCount={savedPlants.length}
        isLanding={showLanding || activeTab === "home"}
        onHome={handleGoHome}
      />

      {/* Footer */}
      <footer className="mt-auto border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-[#171c19] py-6 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-emerald-500" />
            <span className="font-serif font-semibold text-stone-800 dark:text-white">FloraGuide</span>
            <span className="text-stone-500 dark:text-stone-400">{t("footer.rights", "— Precision Botanical Intelligence")}</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsPrivacyModalOpen(true)}
              className="text-xs text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300 font-medium underline underline-offset-4 cursor-pointer transition-colors"
            >
              Privacy & Data Disclosure
            </button>
            <span className="text-stone-300 dark:text-stone-700">|</span>
            <p className="text-3xs text-stone-400 dark:text-stone-500">
              {t("footer.models", "Powered by Flora Guide Botanical Intelligence")}
            </p>
          </div>
        </div>
      </footer>
      </div>
    </div>
    </WeatherProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <SubscriptionProvider>
            <FloraGuideMain />
          </SubscriptionProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

