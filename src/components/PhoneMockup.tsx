import React from "react";
import {
  Camera,
  Droplets,
  Sun,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Wifi,
  Battery,
  Signal,
  ChevronRight,
  Zap,
  RefreshCw,
  FileText,
  Heart,
  Sliders,
  Check,
  Search,
  Maximize2,
  Info,
} from "lucide-react";
import botanicalLogoImg from "../assets/images/botanical_logo_1787673159081.jpg";

interface PhoneMockupProps {
  variant?: "identify" | "upload" | "scanning" | "care" | "garden" | "chat";
  screenshotUrl?: string;
  className?: string;
  size?: "xs" | "sm" | "md" | "lg";
}

export function PhoneMockup({
  variant = "identify",
  screenshotUrl,
  className = "",
  size = "md",
}: PhoneMockupProps) {
  const sizeClasses = {
    xs: "w-[195px] h-[375px]",
    sm: "w-[250px] h-[510px]",
    md: "w-[285px] h-[580px]",
    lg: "w-[325px] h-[660px]",
  }[size];

  const outerRadius = size === "xs" ? "rounded-[34px] p-[6px]" : "rounded-[46px] p-[9px]";
  const innerRadius = size === "xs" ? "rounded-[28px]" : "rounded-[38px]";

  return (
    <div
      className={`relative mx-auto bg-stone-950 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6)] border-[3px] sm:border-[4px] border-stone-800 ring-1 ring-white/15 select-none transition-all duration-300 ${outerRadius} ${sizeClasses} ${className}`}
    >
      {/* Outer Phone Hardware Details: Subtle Antenna Bands & Side Buttons */}
      <div className="absolute -left-[6px] top-24 h-8 w-[3px] rounded-l-md bg-stone-700 shadow-xs" />
      <div className="absolute -left-[6px] top-36 h-12 w-[3px] rounded-l-md bg-stone-700 shadow-xs" />
      <div className="absolute -left-[6px] top-52 h-12 w-[3px] rounded-l-md bg-stone-700 shadow-xs" />
      <div className="absolute -right-[6px] top-32 h-16 w-[3px] rounded-r-md bg-stone-700 shadow-xs" />

      {/* Screen Frame with Precise Rounded Corners */}
      <div className={`relative h-full w-full overflow-hidden bg-stone-900 flex flex-col shadow-inner border border-stone-800/80 ${innerRadius}`}>
        {/* Dynamic Island Pill with Lens Flare & Status Bar */}
        <div className="absolute top-0 inset-x-0 h-9 z-30 flex items-center justify-between px-5 text-white/90 pointer-events-none">
          {/* Time */}
          <span className="text-[11px] font-semibold tracking-tight">9:41</span>

          {/* Dynamic Island */}
          <div className="h-[20px] w-[86px] bg-black rounded-full border border-stone-800/80 flex items-center justify-between px-2 shadow-md">
            <div className="w-2.5 h-2.5 rounded-full bg-stone-900/90 border border-emerald-500/30 flex items-center justify-center">
              <div className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <div className="w-2 h-2 rounded-full bg-stone-900 border border-stone-800" />
          </div>

          {/* Status Icons */}
          <div className="flex items-center gap-1 text-[10px] text-stone-300">
            <Signal className="w-2.5 h-2.5" />
            <Wifi className="w-2.5 h-2.5" />
            <div className="flex items-center gap-0.5">
              <span className="text-[8px] font-bold">88%</span>
              <Battery className="w-3 h-3 text-emerald-400 fill-emerald-400" />
            </div>
          </div>
        </div>

        {/* If custom screenshot provided */}
        {screenshotUrl ? (
          <img
            src={screenshotUrl}
            alt="App Screenshot"
            className="w-full h-full object-cover pt-8"
          />
        ) : (
          /* Ultra-Modern High-Fidelity UI Interface */
          <div className="flex-1 flex flex-col pt-8 bg-stone-950 text-stone-100 overflow-hidden relative">
            {/* Standard Modern App Header matching the website's logo exactly */}
            <div className="px-3.5 py-2 bg-stone-900/90 backdrop-blur-md border-b border-stone-800/80 flex items-center justify-between z-20">
              <div className="flex items-center gap-2">
                {/* Website botanical logo container */}
                <div className="w-7 h-7 rounded-xl border border-emerald-500/30 shadow-xs overflow-hidden bg-[#f4f3ed] p-0.5 flex items-center justify-center shrink-0">
                  <img
                    src={botanicalLogoImg}
                    alt="FloraGuide Botanical Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-serif font-bold text-xs text-white tracking-tight">FloraGuide</span>
                  <span className="text-[9px] text-stone-400 font-medium">· Field Journal</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-medium text-emerald-400">Live Lens</span>
              </div>
            </div>

            {/* SCREEN VIEW CONTENT BY VARIANT */}
            <div className="flex-1 overflow-hidden relative flex flex-col">
              {/* ============================================================
                  VARIANT 1: IDENTIFY (Hero Phone Flagship Viewfinder)
                 ============================================================ */}
              {variant === "identify" && (
                <div className="relative flex-1 flex flex-col bg-stone-950">
                  {/* High-res plant camera background with rich foliage */}
                  <div className="absolute inset-0 z-0">
                    <img
                      src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?q=80&w=800&auto=format&fit=crop"
                      alt="Monstera Foliage"
                      className="w-full h-full object-cover brightness-95 contrast-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/20 to-black/40" />
                  </div>

                  {/* Viewfinder Target Reticle with Glowing Corner Brackets */}
                  <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-4">
                    {/* Top camera mode indicator */}
                    <div className="absolute top-3 inset-x-0 flex justify-center">
                      <div className="px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-white/10 text-[9px] font-medium text-stone-200 flex items-center gap-1.5 shadow-sm">
                        <Camera className="w-3 h-3 text-emerald-400" />
                        <span>Macro Leaf Focus</span>
                      </div>
                    </div>

                    {/* Precision Laser Bounding Box */}
                    <div className="relative w-44 h-44 rounded-2xl border border-emerald-400/40 flex items-center justify-center">
                      {/* Corner Brackets */}
                      <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
                      <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
                      <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
                      <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-emerald-400" />

                      {/* Moving Laser Scanner */}
                      <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_8px_#34d399] animate-laser-scan" />

                      {/* Floating Target Pin */}
                      <div className="px-2.5 py-1 rounded-lg bg-emerald-950/80 backdrop-blur-md border border-emerald-400/50 text-[10px] font-bold text-emerald-300 shadow-xl flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>High Match</span>
                      </div>
                    </div>
                  </div>

                  {/* Floating Result Card at Bottom */}
                  <div className="relative z-10 p-3 pt-0">
                    <div className="bg-stone-900/90 backdrop-blur-xl border border-white/10 rounded-2xl p-3 text-white shadow-2xl space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-[9px] font-semibold uppercase tracking-wider text-emerald-400">
                            Identified Taxon
                          </span>
                          <h4 className="font-serif font-bold text-sm text-white leading-tight">
                            Monstera Deliciosa
                          </h4>
                          <p className="text-[10px] text-stone-400 italic">Swiss Cheese Plant • Araceae</p>
                        </div>
                        <div className="text-emerald-400 text-[10px] font-semibold">
                          Thriving Leaf
                        </div>
                      </div>

                      {/* Clinical Vitals Quick Grid */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
                        <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                          <div className="flex items-center justify-center gap-1 text-[9px] text-sky-400 font-bold">
                            <Droplets className="w-2.5 h-2.5" /> Water
                          </div>
                          <span className="text-[10px] font-extrabold text-stone-200">7-9 Days</span>
                        </div>
                        <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                          <div className="flex items-center justify-center gap-1 text-[9px] text-amber-400 font-bold">
                            <Sun className="w-2.5 h-2.5" /> Light
                          </div>
                          <span className="text-[10px] font-extrabold text-stone-200">Indirect</span>
                        </div>
                        <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                          <div className="flex items-center justify-center gap-1 text-[9px] text-emerald-400 font-bold">
                            <ShieldCheck className="w-2.5 h-2.5" /> Pests
                          </div>
                          <span className="text-[10px] font-extrabold text-emerald-300">Clean</span>
                        </div>
                      </div>

                      {/* Action Button */}
                      <button className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 text-white font-bold text-xs shadow-md shadow-emerald-900/30 flex items-center justify-center gap-1.5 active:scale-98 transition-transform">
                        <Camera className="w-3.5 h-3.5" />
                        <span>View Full Care Guide</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  VARIANT 2: UPLOAD (Step 1: Capture & Lens Quality)
                 ============================================================ */}
              {variant === "upload" && (
                <div className="relative flex-1 flex flex-col bg-stone-950 p-3 space-y-2.5">
                  {/* Camera Viewfinder View with Calathea Specimen */}
                  <div className="relative flex-1 rounded-2xl overflow-hidden border border-stone-800 shadow-md">
                    <img
                      src="https://images.unsplash.com/photo-1545241047-6083a3684587?q=80&w=800&auto=format&fit=crop"
                      alt="Calathea Leaf in Focus"
                      className="w-full h-full object-cover"
                    />
                    {/* Camera 3x3 Grid Overlay */}
                    <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                      <div className="border-r border-b border-white/20" />
                      <div className="border-r border-b border-white/20" />
                      <div className="border-b border-white/20" />
                      <div className="border-r border-b border-white/20" />
                      <div className="border-r border-b border-white/20 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full border border-amber-400/80 animate-ping" />
                      </div>
                      <div className="border-b border-white/20" />
                      <div className="border-r border-white/20" />
                      <div className="border-r border-white/20" />
                      <div />
                    </div>

                    {/* Top Quality Badge */}
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-[9px] font-bold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                      <span>HD Optical Clarity • Macro 1x</span>
                    </div>

                    {/* Focus Details Tag */}
                    <div className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-xl bg-stone-900/85 backdrop-blur-md border border-white/10 text-white flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span className="text-[10px] font-bold">Foliage Specimen Detected</span>
                      </div>
                      <span className="text-[9px] text-stone-400">ISO 100 • 24mm</span>
                    </div>
                  </div>

                  {/* Camera Controls & Gallery Strip */}
                  <div className="bg-stone-900/90 rounded-2xl p-2.5 border border-stone-800 space-y-2">
                    <div className="flex items-center justify-between px-2 text-[10px] font-bold text-stone-400">
                      <span className="text-emerald-400 font-extrabold">CAMERA ROLL</span>
                      <span>RECENT LEAVES (4)</span>
                    </div>

                    {/* Thumbnail strip */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <div className="aspect-square rounded-lg overflow-hidden border-2 border-emerald-500 relative">
                        <img
                          src="https://images.unsplash.com/photo-1545241047-6083a3684587?q=80&w=200&auto=format&fit=crop"
                          alt="Thumb"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-emerald-600/30 flex items-center justify-center">
                          <Check className="w-3 h-3 text-white font-black" />
                        </div>
                      </div>
                      <div className="aspect-square rounded-lg overflow-hidden border border-stone-800 opacity-60">
                        <img
                          src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?q=80&w=200&auto=format&fit=crop"
                          alt="Thumb"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="aspect-square rounded-lg overflow-hidden border border-stone-800 opacity-60">
                        <img
                          src="https://images.unsplash.com/photo-1599685315640-9ceab2f58944?q=80&w=200&auto=format&fit=crop"
                          alt="Thumb"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="aspect-square rounded-lg bg-stone-800 border border-stone-700 flex flex-col items-center justify-center text-stone-400">
                        <Camera className="w-3.5 h-3.5" />
                        <span className="text-[7px] font-bold mt-0.5">Snap</span>
                      </div>
                    </div>

                    {/* Big Action Shutter */}
                    <button className="w-full py-2 rounded-xl bg-emerald-600 text-white font-semibold text-xs shadow-md flex items-center justify-center gap-1.5 active:scale-98">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Examine Leaf Specimen</span>
                    </button>
                  </div>
                </div>
              )}

              {/* ============================================================
                  VARIANT 3: SCANNING (Step 2: Neural Botanical Diagnostic)
                 ============================================================ */}
              {variant === "scanning" && (
                <div className="relative flex-1 flex flex-col bg-stone-950 p-3 space-y-2.5">
                  {/* Holographic Diagnostic Viewport */}
                  <div className="relative flex-1 rounded-2xl overflow-hidden border border-emerald-500/40 bg-emerald-950/30 flex flex-col items-center justify-center p-3 shadow-inner">
                    <img
                      src="https://images.unsplash.com/photo-1599685315640-9ceab2f58944?q=80&w=800&auto=format&fit=crop"
                      alt="Fiddle Leaf Fig Leaf"
                      className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-luminosity filter contrast-125"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-stone-950/60 via-transparent to-stone-950/80" />

                    {/* Animated Spectral Scan Line */}
                    <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#10b981] animate-laser-scan" />

                    {/* Clinical Feature Bounding Tags */}
                    <div className="relative z-10 w-full space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="px-2 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-emerald-400/40 text-[9px] text-emerald-300 font-bold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                          <span>Chlorophyll: 98.4% Normal</span>
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <div className="px-2 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-sky-400/40 text-[9px] text-sky-300 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5 text-sky-400" />
                          <span>No Fungal Spores</span>
                        </div>
                      </div>

                      <div className="flex justify-start">
                        <div className="px-2 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-amber-400/40 text-[9px] text-amber-300 font-bold flex items-center gap-1">
                          <AlertCircle className="w-2.5 h-2.5 text-amber-400" />
                          <span>Stomata Transpiration: Active</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botanical Herbarium Cross-Match Panel */}
                  <div className="bg-stone-900/90 rounded-2xl p-3 border border-stone-800 space-y-2 text-stone-100">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-stone-300">Herbarium Cross-Match</span>
                      <span className="text-[10px] font-semibold text-emerald-400">Taxon Verified</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-stone-800 rounded-full h-1.5 overflow-hidden relative">
                      <div className="bg-emerald-500 h-full w-[92%] rounded-full" />
                    </div>

                    <div className="pt-1 flex items-center justify-between text-[9px] text-stone-400">
                      <span>Species: Ficus lyrata</span>
                      <span>Family: Moraceae</span>
                    </div>

                    <div className="bg-emerald-950/60 border border-emerald-500/30 rounded-xl p-2 text-[9px] text-emerald-200 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Foliage healthy. No active fungal or pest stress detected.</span>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  VARIANT 4: CARE (Step 3: Clinical Care Dashboard)
                 ============================================================ */}
              {variant === "care" && (
                <div className="relative flex-1 flex flex-col bg-stone-950 p-3 space-y-2.5 overflow-y-auto no-scrollbar">
                  {/* Plant Profile Card */}
                  <div className="bg-stone-900/90 rounded-2xl p-2.5 border border-stone-800 flex items-center gap-2.5">
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-emerald-500/30 shrink-0">
                      <img
                        src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?q=80&w=300&auto=format&fit=crop"
                        alt="Monstera"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h4 className="font-serif font-bold text-xs text-white truncate">Monstera Deliciosa</h4>
                        <span className="text-[8px] font-black px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                          THRIVING
                        </span>
                      </div>
                      <p className="text-[9px] text-stone-400">Next watering in 3 days</p>
                      <div className="w-full bg-stone-800 rounded-full h-1 mt-1">
                        <div className="bg-sky-400 h-full w-2/3 rounded-full" />
                      </div>
                    </div>
                  </div>

                  {/* Care Matrix Cards */}
                  <div className="grid grid-cols-2 gap-2">
                    {/* Watering */}
                    <div className="bg-stone-900/90 rounded-xl p-2.5 border border-stone-800 space-y-1">
                      <div className="flex items-center justify-between text-sky-400 text-[10px] font-bold">
                        <span className="flex items-center gap-1">
                          <Droplets className="w-3 h-3" /> Water
                        </span>
                        <span className="text-[8px] bg-sky-950 px-1.5 py-0.5 rounded-full border border-sky-800">
                          48% Soil
                        </span>
                      </div>
                      <div className="font-extrabold text-xs text-white">Every 7 Days</div>
                      <p className="text-[8px] text-stone-400">Top-soak when 2in dry</p>
                    </div>

                    {/* Sunlight */}
                    <div className="bg-stone-900/90 rounded-xl p-2.5 border border-stone-800 space-y-1">
                      <div className="flex items-center justify-between text-amber-400 text-[10px] font-bold">
                        <span className="flex items-center gap-1">
                          <Sun className="w-3 h-3" /> Sunlight
                        </span>
                        <span className="text-[8px] bg-amber-950 px-1.5 py-0.5 rounded-full border border-amber-800">
                          850 FC
                        </span>
                      </div>
                      <div className="font-extrabold text-xs text-white">Bright Indirect</div>
                      <p className="text-[8px] text-stone-400">East-facing window</p>
                    </div>
                  </div>

                  {/* Botanical Prescription Banner */}
                  <div className="bg-gradient-to-r from-emerald-900/70 via-teal-900/70 to-emerald-950/70 rounded-xl p-2.5 border border-emerald-500/30 text-emerald-200 space-y-1">
                    <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                      <span className="flex items-center gap-1">
                        <FileText className="w-3 h-3" /> Care Prescription
                      </span>
                      <span>Export Ready</span>
                    </div>
                    <p className="text-[9px] leading-relaxed text-stone-300">
                      Rotate 90° fortnightly for even fenestration. Mist aerial roots twice weekly.
                    </p>
                  </div>

                  {/* Quick Action Button */}
                  <button className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md flex items-center justify-center gap-1.5 active:scale-98">
                    <Droplets className="w-3.5 h-3.5 text-sky-300" />
                    <span>Mark as Watered Today 💧</span>
                  </button>
                </div>
              )}

              {/* ============================================================
                  VARIANT 5: GARDEN (My Green Sanctuary)
                 ============================================================ */}
              {variant === "garden" && (
                <div className="relative flex-1 flex flex-col bg-stone-950 p-3 space-y-2 overflow-y-auto no-scrollbar">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-serif font-bold text-xs text-white">My Garden</h4>
                      <p className="text-[8px] text-stone-400">4 Indoor Specimens Synced</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[9px] font-bold border border-emerald-500/30">
                      All Healthy
                    </span>
                  </div>

                  {/* Plant Card 1 */}
                  <div className="bg-stone-900/90 rounded-xl p-2 border border-stone-800 flex items-center gap-2">
                    <img
                      src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?q=80&w=150&auto=format&fit=crop"
                      alt="Monstera"
                      className="w-9 h-9 rounded-lg object-cover"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">Living Room Monstera</div>
                      <div className="text-[8px] text-sky-400">Water in 2 days</div>
                    </div>
                    <div className="w-6 h-6 rounded-full bg-sky-950 border border-sky-700 flex items-center justify-center text-sky-300 text-[9px] font-bold">
                      💧
                    </div>
                  </div>

                  {/* Plant Card 2 */}
                  <div className="bg-stone-900/90 rounded-xl p-2 border border-stone-800 flex items-center gap-2">
                    <img
                      src="https://images.unsplash.com/photo-1545241047-6083a3684587?q=80&w=150&auto=format&fit=crop"
                      alt="Calathea"
                      className="w-9 h-9 rounded-lg object-cover"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">Pinstripe Calathea</div>
                      <div className="text-[8px] text-emerald-400">Watered today</div>
                    </div>
                    <div className="w-6 h-6 rounded-full bg-emerald-950 border border-emerald-700 flex items-center justify-center text-emerald-300 text-[9px] font-bold">
                      ✓
                    </div>
                  </div>

                  {/* Plant Card 3 */}
                  <div className="bg-stone-900/90 rounded-xl p-2 border border-stone-800 flex items-center gap-2">
                    <img
                      src="https://images.unsplash.com/photo-1599685315640-9ceab2f58944?q=80&w=150&auto=format&fit=crop"
                      alt="Fiddle Leaf"
                      className="w-9 h-9 rounded-lg object-cover"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">Fiddle Leaf Fig</div>
                      <div className="text-[8px] text-amber-400">Fertilizer in 5 days</div>
                    </div>
                    <div className="w-6 h-6 rounded-full bg-amber-950 border border-amber-700 flex items-center justify-center text-amber-300 text-[9px] font-bold">
                      🌿
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  VARIANT 6: CHAT (AI Botanist Conversation)
                 ============================================================ */}
              {variant === "chat" && (
                <div className="relative flex-1 flex flex-col bg-stone-950 p-2.5 justify-between">
                  <div className="space-y-2">
                    {/* Bot Message */}
                    <div className="flex items-start gap-1.5">
                      <div className="w-5 h-5 rounded-md overflow-hidden bg-[#f4f3ed] p-0.5 shrink-0 border border-emerald-500/40">
                        <img
                          src={botanicalLogoImg}
                          alt="FloraGuide"
                          className="w-full h-full object-cover rounded-sm"
                        />
                      </div>
                      <div className="bg-stone-900 border border-stone-800 text-stone-200 rounded-2xl rounded-tl-sm p-2 text-[9px] shadow-sm max-w-[85%] leading-relaxed">
                        Hello! I inspected your plant scan. Your Monstera has healthy root pressure, but increasing ambient humidity to 55% will help new leaf splits unfurl cleanly! 🌿
                      </div>
                    </div>

                    {/* User Reply */}
                    <div className="bg-emerald-600 text-white rounded-2xl rounded-tr-sm p-2 text-[9px] shadow-sm max-w-[80%] ml-auto leading-relaxed">
                      Should I mist the leaves in the morning?
                    </div>

                    {/* Bot Second Reply */}
                    <div className="flex items-start gap-1.5">
                      <div className="w-5 h-5 rounded-md overflow-hidden bg-[#f4f3ed] p-0.5 shrink-0 border border-emerald-500/40">
                        <img
                          src={botanicalLogoImg}
                          alt="FloraGuide"
                          className="w-full h-full object-cover rounded-sm"
                        />
                      </div>
                      <div className="bg-stone-900 border border-stone-800 text-stone-200 rounded-2xl rounded-tl-sm p-2 text-[9px] shadow-sm max-w-[85%] leading-relaxed">
                        Yes! Morning misting gives moisture time to evaporate before nightfall, preventing fungal issues. ✨
                      </div>
                    </div>
                  </div>

                  {/* Chat Input Bar */}
                  <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800 flex items-center justify-between text-[9px] text-stone-400">
                    <span className="px-2">Ask FloraGuide Botanist...</span>
                    <div className="w-5 h-5 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                      ↑
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Screen Safe-Area Home Indicator */}
            <div className="py-1.5 bg-stone-900/90 backdrop-blur-md flex items-center justify-center border-t border-stone-800/60 z-20">
              <div className="w-24 h-1 bg-stone-500 rounded-full" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
