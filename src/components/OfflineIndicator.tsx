import React, { useState, useEffect } from "react";
import { WifiOff, Wifi, Sprout } from "lucide-react";

export const OfflineIndicator: React.FC = () => {
  const [isOffline, setIsOffline] = useState(() => {
    return typeof navigator !== "undefined" ? !navigator.onLine : false;
  });
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setShowReconnected(true);
      const timer = setTimeout(() => setShowReconnected(false), 4000);
      return () => clearTimeout(timer);
    };

    const handleOffline = () => {
      setIsOffline(true);
      setShowReconnected(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (!isOffline && !showReconnected) return null;

  if (showReconnected) {
    return (
      <div className="bg-teal-900 text-teal-100 text-xs px-4 py-2 flex items-center justify-center gap-2 shadow-xs transition-all animate-in fade-in slide-in-from-top-2 border-b border-teal-800">
        <Wifi className="w-3.5 h-3.5 text-teal-300" />
        <span className="font-semibold text-2xs sm:text-xs">
          Connection restored — Cloud sync and live botanical services active.
        </span>
      </div>
    );
  }

  return (
    <div className="bg-amber-900/90 text-amber-100 text-xs px-4 py-2.5 flex items-center justify-between gap-3 shadow-md border-b border-amber-800 animate-in fade-in slide-in-from-top-2">
      <div className="flex items-center gap-2 max-w-4xl mx-auto">
        <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
        <span className="font-medium text-2xs sm:text-xs">
          <strong className="font-bold">Offline Botanical Mode:</strong> You are currently offline. Your saved plants, journal entries, and cached care guides remain fully accessible.
        </span>
      </div>
    </div>
  );
};
