import React, { useState, useRef, useEffect } from "react";
import {
  X,
  TrendingUp,
  Plus,
  Trash2,
  Calendar,
  Ruler,
  Sprout,
  FileText,
  BarChart2,
  CheckCircle2,
  Camera,
  Image as ImageIcon,
  RotateCcw,
  FlipHorizontal,
  Maximize2,
  Mic,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { SavedPlant, GrowthLogEntry } from "../types";
import { LiveBotanistVoiceModal } from "./LiveBotanistVoiceModal";

interface GrowthTrackerModalProps {
  plant: SavedPlant | null;
  isOpen: boolean;
  onClose: () => void;
  onAddGrowthLog: (
    plantId: string,
    log: { date: string; heightCm: number; leafCount: number; notes?: string; photoUrl?: string }
  ) => void;
  onDeleteGrowthLog: (plantId: string, logId: string) => void;
}

export const GrowthTrackerModal: React.FC<GrowthTrackerModalProps> = ({
  plant,
  isOpen,
  onClose,
  onAddGrowthLog,
  onDeleteGrowthLog,
}) => {
  if (!isOpen || !plant) return null;

  const logs = plant.growthLogs || [];

  // Form states
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [heightCm, setHeightCm] = useState<string>(
    logs.length > 0 ? String(logs[logs.length - 1].heightCm + 2) : "25"
  );
  const [leafCount, setLeafCount] = useState<string>(
    logs.length > 0 ? String(logs[logs.length - 1].leafCount + 1) : "8"
  );
  const [notes, setNotes] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<"both" | "height" | "leaves">("both");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Camera states
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Live Voice Modal state
  const [isLiveVoiceOpen, setIsLiveVoiceOpen] = useState(false);

  // Lightbox preview for photos
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; title: string; date: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Start Camera
  const startCamera = async (facingMode: "environment" | "user" = cameraFacingMode) => {
    setCameraError(null);
    stopCamera();

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      mediaStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraActive(true);
    } catch (err: any) {
      console.warn("Camera access error:", err);
      // Fallback without facingMode if rejected
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
        mediaStreamRef.current = fallbackStream;
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          await videoRef.current.play();
        }
        setIsCameraActive(true);
      } catch (fallbackErr: any) {
        setCameraError(fallbackErr?.message || "Unable to access camera. Please check browser permissions.");
        setIsCameraActive(false);
      }
    }
  };

  // Stop Camera
  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  // Capture frame from camera
  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const videoWidth = video.videoWidth || 640;
    const videoHeight = video.videoHeight || 480;

    // Scale down to max 800px to maintain crisp quality while keeping document lightweight
    const maxDim = 800;
    let targetWidth = videoWidth;
    let targetHeight = videoHeight;

    if (videoWidth > maxDim || videoHeight > maxDim) {
      if (videoWidth > videoHeight) {
        targetWidth = maxDim;
        targetHeight = Math.round((videoHeight * maxDim) / videoWidth);
      } else {
        targetHeight = maxDim;
        targetWidth = Math.round((videoWidth * maxDim) / videoHeight);
      }
    }

    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);

    setPhotoUrl(dataUrl);
    stopCamera();
  };

  // Toggle front/back camera
  const toggleCameraFacing = () => {
    const nextMode = cameraFacingMode === "environment" ? "user" : "environment";
    setCameraFacingMode(nextMode);
    startCamera(nextMode);
  };

  // Handle file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Clean up camera on unmount or modal close
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Format log data for Recharts
  const chartData = [...logs]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((log) => {
      const d = new Date(log.date);
      const dateFormatted = isNaN(d.getTime())
        ? log.date
        : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

      return {
        id: log.id,
        rawDate: log.date,
        dateFormatted,
        Height: log.heightCm,
        "Leaf Count": log.leafCount,
        notes: log.notes,
        hasPhoto: Boolean(log.photoUrl),
      };
    });

  const latestLog = logs.length > 0 ? logs[logs.length - 1] : null;
  const initialLog = logs.length > 0 ? logs[0] : null;

  const totalGrowthCm =
    latestLog && initialLog ? latestLog.heightCm - initialLog.heightCm : 0;
  const totalLeafGain =
    latestLog && initialLog ? latestLog.leafCount - initialLog.leafCount : 0;
  const totalPhotosCount = logs.filter((l) => l.photoUrl).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHeight = parseFloat(heightCm);
    const parsedLeaves = parseInt(leafCount, 10);

    if (isNaN(parsedHeight) || parsedHeight < 0) {
      alert("Please enter a valid height in cm.");
      return;
    }
    if (isNaN(parsedLeaves) || parsedLeaves < 0) {
      alert("Please enter a valid leaf count.");
      return;
    }

    setIsSubmitting(true);
    onAddGrowthLog(plant.id, {
      date,
      heightCm: parsedHeight,
      leafCount: parsedLeaves,
      notes: notes.trim() || undefined,
      photoUrl: photoUrl || undefined,
    });

    setNotes("");
    setPhotoUrl(null);
    setIsSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-900/70 backdrop-blur-md animate-in fade-in overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl border border-stone-200 my-auto relative space-y-6 max-h-[92vh] overflow-y-auto scrollbar-thin">
        {/* Hidden Canvas for Frame Processing */}
        <canvas ref={canvasRef} className="hidden" />


        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-stone-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 border border-emerald-300/60 shadow-xs">
              <TrendingUp className="w-6 h-6 text-emerald-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif font-bold text-stone-900 text-xl sm:text-2xl">
                  Growth Tracker
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-3xs font-bold border border-emerald-300">
                  {plant.nickname}
                </span>
              </div>
              <p className="text-xs text-stone-500 italic">
                {plant.plantData.commonName} ({plant.plantData.scientificName})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Voice API Button */}
            <button
              onClick={() => setIsLiveVoiceOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-800 to-teal-800 hover:from-emerald-900 hover:to-teal-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Talk with Botanist Voice via Gemini Live API"
            >
              <Mic className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
              <span className="hidden sm:inline">Botanist Voice</span>
            </button>

            <button
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-500 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Growth Stats Overview Bar */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-center space-y-0.5">
            <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
              Current Height
            </p>
            <p className="text-lg font-black text-emerald-950 font-mono">
              {latestLog ? `${latestLog.heightCm} cm` : "--"}
            </p>
            {totalGrowthCm > 0 && (
              <p className="text-[10px] font-semibold text-emerald-700">
                +{totalGrowthCm} cm total
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-teal-50/80 border border-teal-200 text-center space-y-0.5">
            <p className="text-[10px] font-bold text-teal-800 uppercase tracking-wider">
              Total Leaves
            </p>
            <p className="text-lg font-black text-teal-950 font-mono">
              {latestLog ? `${latestLog.leafCount} leaves` : "--"}
            </p>
            {totalLeafGain > 0 && (
              <p className="text-[10px] font-semibold text-teal-700">
                +{totalLeafGain} new leaves
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-center space-y-0.5">
            <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
              Logged Records
            </p>
            <p className="text-lg font-black text-amber-950 font-mono">
              {logs.length} entries
            </p>
            <p className="text-[10px] font-semibold text-amber-700">
              📸 {totalPhotosCount} photos
            </p>
          </div>
        </div>

        {/* Recharts Visual Graph */}
        <div className="bg-stone-50/90 rounded-2xl p-4 border border-stone-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-emerald-700" />
              <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                Growth Progression Graph
              </h3>
            </div>

            {/* Metric Selector Pills */}
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-stone-200 text-3xs font-bold">
              <button
                type="button"
                onClick={() => setSelectedMetric("both")}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  selectedMetric === "both"
                    ? "bg-emerald-800 text-white shadow-3xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Both Metrics
              </button>
              <button
                type="button"
                onClick={() => setSelectedMetric("height")}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  selectedMetric === "height"
                    ? "bg-emerald-800 text-white shadow-3xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Height (cm)
              </button>
              <button
                type="button"
                onClick={() => setSelectedMetric("leaves")}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  selectedMetric === "leaves"
                    ? "bg-emerald-800 text-white shadow-3xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Leaf Count
              </button>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-stone-500 italic">
              No growth logs recorded yet. Add your first measurement below!
            </div>
          ) : (
            <div className="h-60 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="colorHeight" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorLeaves" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis
                    dataKey="dateFormatted"
                    tick={{ fontSize: 11, fill: "#78716c" }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#78716c" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1c1917",
                      borderColor: "#292524",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                      padding: "8px 12px",
                      boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.3)",
                    }}
                    formatter={(value: any, name: any) => [
                      name === "Height" ? `${value} cm` : `${value} leaves`,
                      name,
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                  />

                  {(selectedMetric === "both" || selectedMetric === "height") && (
                    <Area
                      type="monotone"
                      dataKey="Height"
                      stroke="#059669"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorHeight)"
                    />
                  )}

                  {(selectedMetric === "both" || selectedMetric === "leaves") && (
                    <Area
                      type="monotone"
                      dataKey="Leaf Count"
                      stroke="#0284c7"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorLeaves)"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Log New Measurement Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-emerald-50/50 rounded-2xl p-4 border border-emerald-200/80 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-800" />
              <h3 className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                Log New Measurement & Photo
              </h3>
            </div>
            <span className="text-3xs text-emerald-800 font-semibold bg-emerald-100/80 px-2 py-0.5 rounded-full border border-emerald-300/40">
              Camera Enabled
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {/* Date */}
            <div className="space-y-1">
              <label className="font-semibold text-stone-700 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl font-medium text-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            {/* Height (cm) */}
            <div className="space-y-1">
              <label className="font-semibold text-stone-700 flex items-center gap-1">
                <Ruler className="w-3.5 h-3.5 text-emerald-700" />
                Height (cm)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                required
                placeholder="e.g. 35"
                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl font-medium text-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
              />
            </div>

            {/* Leaf Count */}
            <div className="space-y-1">
              <label className="font-semibold text-stone-700 flex items-center gap-1">
                <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                Leaf Count
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={leafCount}
                onChange={(e) => setLeafCount(e.target.value)}
                required
                placeholder="e.g. 12"
                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl font-medium text-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
              />
            </div>
          </div>

          {/* Notes input */}
          <div className="space-y-1 text-xs">
            <label className="font-semibold text-stone-700 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-emerald-700" />
              Growth Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. New glossy leaf opening, stem thickened after fertilizing"
              className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          {/* CAMERA PHOTO CAPTURE SECTION */}
          <div className="space-y-2 pt-1 border-t border-emerald-200/60">
            <label className="font-semibold text-stone-700 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                Growth Progress Photo Link (URL Only)
              </span>
              <span className="text-3xs text-stone-500 font-normal">
                Direct image link (JPG, PNG, WebP)
              </span>
            </label>

            {/* Camera Viewfinder */}
            {isCameraActive && (
              <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-emerald-500 shadow-md">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-56 sm:h-64 object-cover"
                />

                {/* Overlaid Grid / Framing Guide */}
                <div className="absolute inset-0 pointer-events-none border border-white/20 grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-white/10" />
                  <div className="border-r border-b border-white/10" />
                  <div className="border-b border-white/10" />
                  <div className="border-r border-b border-white/10" />
                  <div className="border-r border-b border-white/10" />
                  <div className="border-b border-white/10" />
                  <div className="border-r border-white/10" />
                  <div className="border-r border-white/10" />
                  <div className="border-white/10" />
                </div>

                {/* Camera Top Controls */}
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleCameraFacing}
                    className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer"
                    title="Flip Camera"
                  >
                    <FlipHorizontal className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer"
                    title="Close Camera"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Camera Bottom Shutter Control */}
                <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="w-14 h-14 rounded-full bg-white border-4 border-emerald-600 shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    title="Snap Photo"
                  >
                    <div className="w-10 h-10 rounded-full bg-emerald-600" />
                  </button>
                </div>
              </div>
            )}

            {/* Camera Error Notice */}
            {cameraError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-2xs">
                {cameraError}
              </div>
            )}

            {/* Captured Photo Preview or Action Buttons */}
            {!isCameraActive && (
              <>
                {photoUrl ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white border border-emerald-300/80 shadow-2xs">
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-stone-200">
                      <img
                        src={photoUrl}
                        alt="Captured growth"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: photoUrl,
                            title: `New measurement photo for ${plant.nickname}`,
                            date,
                          })
                        }
                        className="absolute bottom-1 right-1 p-1 rounded-md bg-black/60 text-white"
                        title="View photo"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Photo Attached</span>
                      </div>
                      <p className="text-3xs text-stone-500 truncate">
                        Ready to save with this growth log entry
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startCamera()}
                        className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-2xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retake</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoUrl(null)}
                        className="p-1.5 rounded-xl hover:bg-rose-50 text-stone-400 hover:text-rose-600 transition-colors cursor-pointer"
                        title="Remove photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="url"
                        value={photoUrl || ""}
                        onChange={(e) => setPhotoUrl(e.target.value.trim() || null)}
                        placeholder="Paste plant growth image link (https://...)"
                        className="w-full text-xs pl-3 pr-8 py-2 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white font-mono"
                      />
                      {photoUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoUrl(null)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                          title="Clear link"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (navigator.clipboard?.readText) {
                            const text = await navigator.clipboard.readText();
                            if (text?.startsWith("http")) setPhotoUrl(text.trim());
                          }
                        } catch {}
                      }}
                      className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold shrink-0"
                    >
                      Paste
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isCameraActive}
            className="w-full py-3 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>Save Growth Record {photoUrl ? "with Photo" : ""}</span>
          </button>
        </form>

        {/* Growth Logs History List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
              Logged Measurement & Photo History
            </h3>
            <span className="text-3xs font-semibold text-stone-500">
              {logs.length} logged records
            </span>
          </div>

          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <p className="text-xs text-stone-400 italic text-center py-4">
                No growth measurements recorded yet.
              </p>
            ) : (
              [...logs]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 flex items-center justify-between gap-3 text-xs hover:border-emerald-300 transition-all shadow-3xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Photo Thumbnail if exists */}
                      {log.photoUrl ? (
                        <div
                          onClick={() =>
                            setLightboxPhoto({
                              url: log.photoUrl!,
                              title: `${plant.nickname} on ${log.date}`,
                              date: log.date,
                            })
                          }
                          className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-emerald-300/60 shadow-3xs cursor-pointer group"
                          title="Click to view full photo"
                        >
                          <img
                            src={log.photoUrl}
                            alt={`Growth on ${log.date}`}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                          />
                          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Maximize2 className="w-3.5 h-3.5 text-white" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-stone-200/60 flex items-center justify-center shrink-0 text-stone-400">
                          <Ruler className="w-5 h-5 text-stone-400" />
                        </div>
                      )}

                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-stone-200/90 font-mono font-bold text-stone-800 text-[10px]">
                            {log.date}
                          </span>
                          <span className="font-bold text-emerald-900">
                            {log.heightCm} cm
                          </span>
                          <span className="text-stone-300">•</span>
                          <span className="font-bold text-teal-800">
                            {log.leafCount} leaves
                          </span>
                          {log.photoUrl && (
                            <span className="px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-800 text-3xs font-semibold">
                              📸 Photo
                            </span>
                          )}
                        </div>
                        {log.notes && (
                          <p className="text-stone-600 text-[11px] italic truncate">
                            "{log.notes}"
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => onDeleteGrowthLog(plant.id, log.id)}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      title="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>

      {/* LIGHTBOX MODAL FOR GROWTH PHOTOS */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-stone-900 text-white rounded-3xl p-4 max-w-lg w-full space-y-3 border border-stone-800 shadow-2xl relative"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-white">{lightboxPhoto.title}</h4>
                <p className="text-2xs text-stone-400 font-mono">{lightboxPhoto.date}</p>
              </div>
              <button
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-full bg-stone-800 text-stone-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden max-h-[70vh] bg-black flex items-center justify-center">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.title}
                className="w-full h-full object-contain max-h-[65vh]"
              />
            </div>
          </div>
        </div>
      )}

      {/* GEMINI LIVE VOICE MODAL */}
      <LiveBotanistVoiceModal
        isOpen={isLiveVoiceOpen}
        onClose={() => setIsLiveVoiceOpen(false)}
        plant={plant}
      />
    </div>
  );
};
