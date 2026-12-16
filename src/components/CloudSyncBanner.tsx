import React, { useState } from "react";
import { Cloud, CheckCircle2, X, ArrowRight, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export const CloudSyncBanner: React.FC = () => {
  const { user, signInWithGoogle, isSigningIn } = useAuth();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  if (user) {
    return null; // When logged in, navbar already shows sync status cleanly
  }

  return (
    <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white px-3 sm:px-4 py-2 text-xs flex items-center justify-between shadow-xs transition-all">
      <div className="flex items-center gap-2 flex-1 min-w-0 pr-2">
        <span className="p-1 rounded-full bg-white/20 shrink-0">
          <Cloud className="w-3.5 h-3.5 text-white" />
        </span>
        <p className="truncate font-medium">
          <span className="font-bold">Cloud Persistence:</span> Sign in with Google to sync your plants & care logs with Firestore!
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => signInWithGoogle()}
          disabled={isSigningIn}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-emerald-800 font-bold text-xs hover:bg-emerald-50 transition-colors shadow-xs cursor-pointer active:scale-95"
        >
          <span>Sign In</span>
          <ArrowRight className="w-3 h-3" />
        </button>
        <button
          onClick={() => setDismissed(true)}
          className="p-1 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
