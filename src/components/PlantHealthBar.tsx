import React from "react";
import { Heart, AlertTriangle, CheckCircle2, TrendingDown } from "lucide-react";

interface PlantHealthBarProps {
  healthScore: number; // 0 to 100
  showLabel?: boolean;
  size?: "sm" | "md" | "lg";
}

export const PlantHealthBar: React.FC<PlantHealthBarProps> = ({
  healthScore,
  showLabel = true,
  size = "md",
}) => {
  // Clamp between 0 and 100
  const score = Math.max(0, Math.min(100, healthScore));

  let colorClass = "from-emerald-500 to-teal-400";
  let bgTrack = "bg-emerald-100/60";
  let badgeBg = "bg-emerald-100 text-emerald-800 border-emerald-300";
  let statusText = "Thriving";

  if (score < 50) {
    colorClass = "from-rose-600 to-pink-500";
    bgTrack = "bg-rose-100/80";
    badgeBg = "bg-rose-100 text-rose-800 border-rose-300";
    statusText = "Needs Attention";
  } else if (score < 80) {
    colorClass = "from-amber-500 to-yellow-400";
    bgTrack = "bg-amber-100/80";
    badgeBg = "bg-amber-100 text-amber-800 border-amber-300";
    statusText = "Fair Condition";
  }

  const heightClass =
    size === "sm" ? "h-1.5" : size === "lg" ? "h-3" : "h-2";

  return (
    <div className="w-full space-y-1">
      {showLabel && (
        <div className="flex items-center justify-between text-2xs sm:text-xs font-semibold">
          <div className="flex items-center gap-1 text-stone-700">
            {score < 50 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            ) : (
              <Heart className="w-3.5 h-3.5 text-emerald-600 fill-emerald-100" />
            )}
            <span>Plant Health:</span>
            <span className="font-bold text-stone-900">{statusText}</span>
          </div>

          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${badgeBg}`}
          >
            {score}%
          </span>
        </div>
      )}

      {/* Health Progress Bar */}
      <div className={`w-full ${bgTrack} rounded-full overflow-hidden p-0.5 border border-stone-200/50 shadow-inner`}>
        <div
          className={`h-full rounded-full bg-gradient-to-r ${colorClass} transition-all duration-500 shadow-xs`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
};
