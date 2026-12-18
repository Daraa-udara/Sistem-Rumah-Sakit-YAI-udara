"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  ChevronDown,
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  QrCode,
  Radio,
  Settings2,
  Smartphone,
  Volume2,
  VolumeX,
} from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { lastRemoteSnapshotAt, useWardStore } from "@/store/useWardStore";
import { setAlarmMuted, unlockAudio } from "@/lib/medicalAudio";
import { AuthProvider, useAuth } from "./AuthProvider";
import WebsiteLaunchLoader from "./WebsiteLaunchLoader";

const SettingsModal = dynamic(() => import("./SettingsModal"), { ssr: false });
const QrPairingModal = dynamic(() => import("./QrPairingModal"), { ssr: false });

const DASHBOARD_LINKS = [
  { href: "/dashboard", label: "Command Center", icon: LayoutDashboard },
  { href: "/analytics", label: "Clinical Analytics", icon: BarChart3 },
  { href: "/nurse", label: "Nurse Station", icon: Smartphone },
];

const LANDING_ANCHORS = [
  { href: "/#tour", label: "3D Tour" },
  { href: "/#how-it-works", label: "AI Vision Guide" },
  { href: "/#capabilities", label: "Specs" },
  { href: "/#impact", label: "Safety Impact" },
  { href: "/#privacy", label: "Zero-Video Privacy" },
];

function BrandMark({ href, compact = false }: { href: string; compact?: boolean }) {
  return (
    <Link
      href={href}
      aria-label="WatchGuard Hospital AI home"
      className="group flex shrink-0 items-center gap-2 font-display text-sm font-bold tracking-tight text-slate-900"
    >
      <span className="relative grid h-8 w-8 place-items-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600 shadow-2xs transition-colors duration-150 group-hover:border-sky-300 group-hover:bg-sky-100">
        <Activity className="h-4 w-4" />
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
      </span>
      <span className={compact ? "hidden sm:inline" : ""}>
        Watch<span className="text-sky-600">Guard</span>{" "}
        <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
          AI
        </span>
      </span>
    </Link>
  );
}

function ClinicianAccountChip() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  if (!user) {
    return (
      <Link href="/login" className="btn-ghost shrink-0 whitespace-nowrap !px-2.5 !py-1 !text-[11px]">
        <LogIn className="h-3.5 w-3.5 shrink-0 text-sky-600" />
        <span className="hidden sm:inline">Sign In</span>
      </Link>
    );
  }

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1 text-left shadow-2xs transition-colors hover:border-sky-300"
      >
        {user.picture ? (
          <img
            src={user.picture}
            alt={user.name}
            referrerPolicy="no-referrer"
            className="h-6 w-6 rounded-full object-cover ring-1 ring-sky-300"
          />
        ) : (
          <span className="grid h-6 w-6 place-items-center rounded-full bg-sky-100 text-[10px] font-bold text-sky-700">
            {initials || "DR"}
          </span>
        )}
        <span className="hidden max-w-[190px] truncate text-xs font-semibold text-slate-800 sm:inline">
          {user.name}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            className="panel absolute right-0 mt-2 w-60 p-2 shadow-lg"
          >
            <div className="border-b border-slate-200 px-2.5 py-2">
              <div className="truncate text-xs font-bold text-slate-900">{user.name}</div>
              <div className="truncate text-[11px] text-slate-500">{user.email}</div>
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {user.mode === "firebase" ? "Firebase Auth Verified" : "Judge Demo Session"}
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-sky-600" />
                Public 3D Hospital Tour
              </Link>
              <button
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PublicLandingHeader({ isLogin }: { isLogin: boolean }) {
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-slate-200 bg-white/98 shadow-2xs">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <BrandMark href="/" />

        {!isLogin ? (
          <>
            <nav aria-label="Landing sections" className="hidden items-center gap-1 md:flex">
              {LANDING_ANCHORS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-sky-50 hover:text-sky-700"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <ClinicianAccountChip />
              <Link href="/dashboard" className="btn-primary shrink-0 whitespace-nowrap !px-3.5 !py-2 text-xs">
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Command Center</span>
                <span className="sm:hidden">Launch</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            </div>
          </>
        ) : (
          <Link href="/" className="btn-ghost !px-3.5 !py-2 text-xs">
            <ArrowLeft className="h-3.5 w-3.5 text-sky-600" />
            Back to 3D Hospital Tour
          </Link>
        )}
      </div>
    </header>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const codeBlueCount = useWardStore(
    (s) => s.seats.filter((seat) => seat.status === "CRITICAL_FAINT").length,
  );
  const openTasks = useWardStore((s) => s.nurseTasks.filter((tk) => !tk.completed).length);
  const settings = useWardStore((s) => s.settings);
  const syncTransport = useWardStore((s) => s.syncTransport);
  const updateSettings = useWardStore((s) => s.updateSettings);

  useEffect(() => {
    wardEngine.attachPassive();
    if (path === "/dashboard") {
      wardEngine.start();
      wardEngine.restoreAfterTour();
      return;
    }
    const t = setTimeout(() => {
      if (!wardEngine.active && Date.now() - lastRemoteSnapshotAt() > 900) {
        wardEngine.start();
      }
    }, 900);
    return () => clearTimeout(t);
  }, [path]);

  // Unlock browser Web Audio on first user click & keep persisted mute setting synced
  useEffect(() => {
    setAlarmMuted(settings.audioMuted);
  }, [settings.audioMuted]);

  useEffect(() => {
    const onGesture = () => unlockAudio();
    window.addEventListener("pointerdown", onGesture, { once: true });
    return () => window.removeEventListener("pointerdown", onGesture);
  }, []);

  const nurseBadge = codeBlueCount + openTasks;

  const toggleMute = () => {
    const next = !settings.audioMuted;
    setAlarmMuted(next);
    updateSettings({ audioMuted: next });
  };

  return (
    <div className="neon-cyber-grid min-h-screen bg-[#F1F5F9] text-slate-900">
      <header className="sticky top-0 z-40 h-14 border-b border-slate-200 bg-white/98 shadow-2xs">
        <div className="mx-auto flex h-full max-w-[1620px] items-center gap-2.5 px-4">
          <BrandMark href="/dashboard" compact={path === "/nurse"} />

          <Link
            href="/"
            title="Return to Public 3D Hospital Tour"
            className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 xl:inline-flex"
          >
            <ArrowLeft className="h-3 w-3 text-sky-600" />
            3D Tour
          </Link>

          <nav
            aria-label="Clinical Workspace"
            className="flex flex-1 items-center gap-1 overflow-x-auto"
          >
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {DASHBOARD_LINKS.map(({ href, label, icon: Icon }) => {
                const active = path === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    prefetch={true}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      active ? "text-sky-700" : "text-slate-600 hover:text-slate-950"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="neon-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg border border-sky-200 bg-white shadow-xs"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10 hidden md:inline">{label}</span>
                    {href === "/nurse" && nurseBadge > 0 && (
                      <span className="relative z-10 flex items-center gap-0.5 rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                        {codeBlueCount > 0 && <AlertTriangle className="h-2.5 w-2.5" />}
                        {nurseBadge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* Cloud / Local Sync Pill */}
          <span className="hidden items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[10px] font-bold text-emerald-700 2xl:inline-flex">
            <Radio className="h-3 w-3" />
            {syncTransport === "FIREBASE_RTDB" ? "FIREBASE LIVE" : "LOCAL SANDBOX"}
          </span>

          {/* Pair Mobile CCTV (QR) Button */}
          <button
            onClick={() => setQrOpen(true)}
            title="Pair a phone as a remote Zero-Video CCTV Camera Node via QR code"
            className="hidden items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-mono text-[10.5px] font-bold text-sky-700 transition-colors hover:bg-sky-100 lg:inline-flex"
          >
            <QrCode className="h-3.5 w-3.5" />
            Pair CCTV
          </button>

          {/* Global Judge Time-Warp Quick Pill */}
          <button
            onClick={() =>
              updateSettings({
                timeWarpMode: settings.timeWarpMode === "JUDGE_5S" ? "REAL_5M" : "JUDGE_5S",
              })
            }
            title="Toggle Real Hospital 5m vs Judge Demo 5s Eyes-Closed Timer"
            className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-[10.5px] font-bold transition-all md:inline-flex ${
              settings.timeWarpMode === "JUDGE_5S"
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
            }`}
          >
            <Clock className="h-3 w-3" />
            {settings.timeWarpMode === "JUDGE_5S" ? "JUDGE 5s" : "REAL 5m"}
          </button>

          {/* Audio Siren + Bilingual PA Language Quick Controls */}
          <button
            onClick={toggleMute}
            title={settings.audioMuted ? "Unmute Clinical Alarms & Voice PA" : "Mute Alarms"}
            className={`btn-ghost !h-8 !px-2 !text-[10.5px] ${
              !settings.audioMuted
                ? "!border-emerald-300 !bg-emerald-50 !text-emerald-700"
                : "!text-slate-500"
            }`}
          >
            {settings.audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() =>
              updateSettings({
                paLanguage: settings.paLanguage === "en-US" ? "id-ID" : "en-US",
              })
            }
            title="Switch Voice PA Language (English / Bahasa Indonesia)"
            className="btn-ghost hidden !h-8 !px-2 font-mono !text-[10.5px] font-bold !text-sky-700 sm:inline-flex"
          >
            {settings.paLanguage === "en-US" ? "PA:EN" : "PA:ID"}
          </button>

          <button
            className="btn-ghost !h-8 !w-8 !rounded-xl !p-0"
            onClick={() => setSettingsOpen(true)}
            aria-label="Clinical Settings"
            title="Clinical Thresholds & Policy Settings"
          >
            <Settings2 className="h-4 w-4 text-sky-700" />
          </button>

          <ClinicianAccountChip />
        </div>
      </header>

      <main className="relative z-10">{children}</main>

      <AnimatePresence>
        {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
        {qrOpen && <QrPairingModal onClose={() => setQrOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}

function ShellRouter({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [isCameraDeepLink, setIsCameraDeepLink] = useState(false);
  const isLanding = path === "/";
  const isLogin = path === "/login";
  const isCameraRoute = path === "/camera";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setIsCameraDeepLink(params.get("mode") === "camera");
  }, [path]);

  useEffect(() => {
    if (!isLanding || isCameraDeepLink) return;
    wardEngine.attachPassive();
    if (wardEngine.active) {
      wardEngine.startTourPreview();
      return;
    }
    const t = setTimeout(() => {
      if (!wardEngine.active && Date.now() - lastRemoteSnapshotAt() > 900) {
        wardEngine.startTourPreview();
      }
    }, 900);
    return () => clearTimeout(t);
  }, [isLanding, isCameraDeepLink]);

  if (isCameraRoute || (isLanding && isCameraDeepLink)) {
    return <main className="relative z-10">{children}</main>;
  }

  if (isLanding || isLogin) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] text-slate-900">
        <PublicLandingHeader isLogin={isLogin} />
        <main className="relative z-10">{children}</main>
      </div>
    );
  }

  return <DashboardShell>{children}</DashboardShell>;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <WebsiteLaunchLoader />
        <ShellRouter>{children}</ShellRouter>
      </AuthProvider>
    </MotionConfig>
  );
}
