"use client";

import React, { useEffect, useState, useSyncExternalStore, Suspense } from "react";
import { STARTER_PASSWORD, useAuthStore } from "@/store/useAuthStore";
import Sidebar from "@/components/layout/Sidebar";
import LoginPage from "@/app/login/page";
import AuthScreen from "@/components/AuthScreen";
import BrandMark from "@/components/BrandMark";
import ChangePasswordForm from "@/components/ChangePasswordForm";
import { useEstimateStore } from "@/store/useEstimateStore";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";

const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

const RATES_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const RATES_CHECK_MS = 30 * 60 * 1000;

/** While prices are on Auto, refreshes them on opening and then every 6 hours. */
function useAutoRates(enabled: boolean) {
  const rateMode = useEstimateStore((state) => state.rateMode);
  const rateCity = useEstimateStore((state) => state.rateCity);
  useEffect(() => {
    if (!enabled || rateMode !== "auto") return;
    const refreshIfOld = () => {
      const { live, fetchLiveRates } = useEstimateStore.getState();
      const age = live?.city === rateCity ? Date.now() - Date.parse(live.fetchedAt) : Infinity;
      if (age > RATES_MAX_AGE_MS) void fetchLiveRates();
    };
    refreshIfOld();
    const timer = setInterval(refreshIfOld, RATES_CHECK_MS);
    return () => clearInterval(timer);
  }, [enabled, rateMode, rateCity]);
}

/** Picks up changes saved in another tab, so one tab never overwrites the other's work. */
function useTabSync() {
  useEffect(() => {
    const stores = [useEstimateStore, useAuthStore];
    const onStorage = (event: StorageEvent) => {
      const changed = stores.find((store) => store.persist.getOptions().name === event.key);
      if (changed && event.newValue) void changed.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
}

function useIsMounted() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export default function AppContent({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const mustChangePassword = useAuthStore(
    (state) =>
      state.user?.mustChangePassword ||
      // Signed in before passwords were protected, and still on the starter one.
      state.registeredUsers.some((u) => u.email === state.user?.email && u.password === STARTER_PASSWORD)
  );
  const logout = useAuthStore((state) => state.logout);
  const isMounted = useIsMounted();
  useAutoRates(isMounted && isAuthenticated);
  useTabSync();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  // Route guarding and redirection
  useEffect(() => {
    if (isMounted) {
      if (!isAuthenticated && pathname !== "/login") {
        router.replace("/login");
      } else if (isAuthenticated && pathname === "/login") {
        router.replace("/");
      }
    }
  }, [isMounted, isAuthenticated, pathname, router]);

  if (!isMounted) {
    // Render blank background during server-to-client hydration to prevent flashes
    return <div className="min-h-screen bg-[#fbf7ee]" />;
  }

  // If not authenticated, render LoginPage directly (route guard will redirect URL next frame)
  if (!isAuthenticated) {
    return <LoginPage />;
  }

  if (mustChangePassword) {
    return (
      <AuthScreen title="Set your own password" subtitle="The starter password is not safe to keep. Choose a new one to continue.">
        <ChangePasswordForm tone="light" />
        <button type="button" onClick={logout} className="w-full mt-4 h-11 text-sm font-medium text-slate-600 hover:text-navy">
          Sign out
        </button>
      </AuthScreen>
    );
  }

  // If user is authenticated but visiting /login, show blank during transition to /
  if (pathname === "/login") {
    return <div className="min-h-screen bg-slate-50/50" />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50/50">
      {/* Mobile Top Header */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-navy text-white flex items-center justify-between px-4 z-40 md:hidden border-b border-navy/20">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsMobileMenuOpen(true)}
            className="text-white hover:bg-white/10"
          >
            <Menu className="w-6 h-6" />
          </Button>
          <div className="flex items-center gap-2">
            <BrandMark className="w-9 h-9 rounded-lg" />
            <span className="font-bold tracking-tight">Velon Cost Estimator</span>
          </div>
        </div>
      </header>

      {/* Sidebar Layout - slide in on mobile, fixed left column on desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-navy text-white transform transition-transform duration-300 ease-in-out md:translate-x-0 ${
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        } md:fixed md:inset-y-0 md:left-0 md:z-30`}
      >
        <Suspense fallback={<div className="w-full h-full bg-navy" />}>
          <Sidebar onCloseMobile={() => setIsMobileMenuOpen(false)} />
        </Suspense>
      </aside>

      {/* Backdrop overlay for mobile drawer */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-navy/40 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Main Content Pane */}
      <main className="flex-1 min-w-0 min-h-screen pt-20 px-4 pb-8 md:pt-8 md:px-8 md:pl-72">
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
