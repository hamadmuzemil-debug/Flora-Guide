import React, { useState } from "react";
import { LogIn, LogOut, Cloud, CloudCheck, Loader2, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSubscription } from "../context/SubscriptionContext";

export const UserAuthWidget: React.FC = () => {
  const { user, loading, isSigningIn, signInWithGoogle, logout, authError } = useAuth();
  const { isPremium, planName, remaining, limits, openUpgradeModal } = useSubscription();
  const [showDropdown, setShowDropdown] = useState(false);

  if (loading) {
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 text-xs">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span className="hidden sm:inline">Syncing...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative">
        <button
          id="google-signin-btn"
          onClick={() => signInWithGoogle()}
          disabled={isSigningIn}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 border border-stone-200 dark:border-stone-700 font-semibold text-xs transition-all shadow-xs active:scale-95 disabled:opacity-50 cursor-pointer"
          title="Sign in with Google to sync your garden data with Firestore"
        >
          {isSigningIn ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
          ) : (
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.27V6.58H1.25A11.95 11.95 0 0 0 0 12c0 1.92.45 3.74 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
          )}
          <span className="hidden sm:inline">Sign In</span>
        </button>
        {authError && (
          <div className="absolute right-0 top-full mt-1 w-48 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-3xs shadow-md z-50">
            {authError}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        id="user-profile-menu-btn"
        onClick={() => setShowDropdown((prev) => !prev)}
        className="flex items-center gap-1.5 p-1 sm:px-2 sm:py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800 transition-all cursor-pointer"
        title="Account & Cloud Sync"
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || "User"}
            className="w-6 h-6 rounded-full object-cover border border-emerald-500/30"
          />
        ) : (
          <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
            {(user.displayName || user.email || "U")[0].toUpperCase()}
          </div>
        )}
        <div className="hidden md:flex flex-col text-left">
          <span className="text-xs font-bold text-stone-800 dark:text-stone-100 truncate max-w-[100px]">
            {user.displayName?.split(" ")[0] || "Botanist"}
          </span>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-0.5">
            <Cloud className="w-2.5 h-2.5" />
            Synced
          </span>
        </div>
      </button>

      {/* Dropdown Menu */}
      {showDropdown && (
        <div
          id="user-profile-dropdown"
          className="absolute right-0 top-full mt-2 w-64 p-3 bg-white dark:bg-stone-900 rounded-2xl shadow-xl border border-stone-200 dark:border-stone-800 z-50 text-stone-800 dark:text-stone-100"
        >
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-stone-100 dark:border-stone-800">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || "User"}
                className="w-9 h-9 rounded-full object-cover border border-emerald-400"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold">
                {(user.displayName || user.email || "U")[0].toUpperCase()}
              </div>
            )}
            <div className="overflow-hidden">
              <p className="text-xs font-bold truncate">{user.displayName || "Botanist"}</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">{user.email}</p>
            </div>
          </div>

          <div className="py-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-stone-600 dark:text-stone-300">
              <span className="flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-emerald-500" />
                Firestore Storage
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                Active
              </span>
            </div>
            <div className="flex items-center justify-between text-stone-600 dark:text-stone-300">
              <span>Membership</span>
              <span
                className={`font-bold text-[11px] ${
                  isPremium
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {isPremium ? planName : "Free Tier"}
              </span>
            </div>
            {!isPremium && (
              <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums pt-0.5">
                Today: {remaining.identify}/{limits.identify} scans · {remaining.doctor}/{limits.doctor} doctor · {remaining.chat}/{limits.chat} chat
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setShowDropdown(false);
                openUpgradeModal();
              }}
              className="w-full py-1.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              {isPremium ? "Manage Membership" : "Upgrade / Verify Whop"}
            </button>
          </div>

          <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
            <button
              id="user-logout-btn"
              onClick={() => {
                setShowDropdown(false);
                logout();
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 font-bold text-xs transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
