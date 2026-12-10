"use client";

import Link from "next/link";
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
  Lock,
  LogIn,
  LogOut,
  Settings2,
  Smartphone,
  Volume2,
  VolumeX,
} from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { lastRemoteSnapshotAt, useWardStore } from "@/store/useWardStore";
import { setAlarmMuted, unlockAudio } from "@/lib/medicalAudio";
import { AuthProvider, useAuth } from "./AuthProvider";
import SettingsModal from "./SettingsModal";

const DASHBOARD_LINKS = [
  { href: "/dashboard", label: "Command Center", icon: LayoutDashboard },
  { href: "/analytics", label: "Clinical Analytics", icon: BarChart3 },
  { href: "/nurse", label: "Nurse Station", icon: Smartphone },
];

const LANDING_ANCHORS = [
  { href: "/#tour", label: "3D Tour" },
  { href: "/#capabilities", label: "Capabilities" },
  { href: "/#how-it-works", label: "Clinical Pipeline" },
  { href: "/#impact", label: "Safety Impact" },
  { href: "/#privacy", label: "Zero-Video Privacy" },
];

function BrandMark({ href, compact = false }: { href: string; compact?: boolean }) {
  return (
    <Link
      href={href}
      aria-label="AegisMed Vision AI home"
      className="group flex shrink-0 items-center gap-2 font-display text-sm font-bold tracking-tight text-white"
    >
      <span className="relative grid h-8 w-8 place-items-center rounded-xl border border-[#00F0FF]/60 bg-[#061529] text-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.38)] transition-transform duration-200 group-hover:scale-105">
        <Activity className="h-4 w-4" />
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#FF0055] shadow-[0_0_8px_#FF0055]" />
      </span>
      <span className={compact ? "hidden sm:inline" : ""}>
        Aegis<span className="text-[#00F0FF] glow-cyan">Med</span>{" "}
        <span className="font-mono text-[11px] font-semibold text-[#B537F2]">NEON</span>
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
      <Link href="/login" className="btn-ghost !px-2.5 !py-1 !text-[11px]">
        <LogIn className="h-3.5 w-3.5 text-[#00F0FF]" />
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
        className="flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-[#071124] px-2 py-1 text-left transition-colors hover:border-[#00F0FF]"
      >
        {user.picture ? (
          <img
            src={user.picture}
            alt={user.name}
            referrerPolicy="no-referrer"
            className="h-6 w-6 rounded-full object-cover ring-1 ring-[#00F0FF]/60"
          />
        ) : (
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[#00F0FF]/20 text-[10px] font-bold text-[#00F0FF]">
            {initials || "DR"}
          </span>
        )}
        <span className="hidden max-w-[120px] truncate text-xs font-semibold text-cyan-100 sm:inline">
          {user.name}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-cyan-300/70" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            className="panel absolute right-0 mt-2 w-60 p-2"
          >
            <div className="border-b border-cyan-400/15 px-2.5 py-2">
              <div className="truncate text-xs font-bold text-white">{user.name}</div>
              <div className="truncate text-[11px] text-slate-400">{user.email}</div>
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#00FF9D]/35 bg-[#00FF9D]/12 px-2 py-0.5 text-[10px] font-bold text-[#00FF9D]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00FF9D]" />
                {user.mode === "firebase" ? "Firebase Auth Verified" : "Judge Demo Session"}
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-300 hover:bg-cyan-400/10 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#00F0FF]" />
                Public 3D Hospital Tour
              </Link>
              <button
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#FF5C93] hover:bg-[#FF0055]/15"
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
    <header className="sticky top-0 z-40 h-14 border-b border-cyan-400/20 bg-[#040814]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <BrandMark href="/" />

        {!isLogin ? (
          <>
            <nav aria-label="Landing sections" className="hidden items-center gap-1 md:flex">
              {LANDING_ANCHORS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-cyan-400/10 hover:text-[#00F0FF]"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <ClinicianAccountChip />
              <Link href="/dashboard" className="btn-primary !px-3.5 !py-2 text-xs">
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Command Center</span>
                <span className="sm:hidden">Launch</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </>
        ) : (
          <Link href="/" className="btn-ghost !px-3.5 !py-2 text-xs">
            <ArrowLeft className="h-3.5 w-3.5 text-[#00F0FF]" />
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

  const codeBlueCount = useWardStore(
    (s) => s.seats.filter((seat) => seat.status === "CRITICAL_FAINT").length,
  );
  const openTasks = useWardStore((s) => s.nurseTasks.filter((tk) => !tk.completed).length);
  const settings = useWardStore((s) => s.settings);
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

  // Unlock browser Web Audio on first user click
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
    <div className="neon-cyber-grid min-h-screen bg-[#03060D] text-slate-100">
      <header className="sticky top-0 z-40 h-14 border-b border-cyan-400/25 bg-[#040916]/90 backdrop-blur-2xl shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
        <div className="mx-auto flex h-full max-w-[1620px] items-center gap-2.5 px-4">
          <BrandMark href="/dashboard" compact={path === "/nurse"} />

          <Link
            href="/"
            title="Return to Public 3D Hospital Tour"
            className="hidden items-center gap-1 rounded-lg border border-cyan-400/25 bg-[#071124] px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition-colors hover:border-[#00F0FF] hover:text-white xl:inline-flex"
          >
            <ArrowLeft className="h-3 w-3 text-[#00F0FF]" />
            3D Tour
          </Link>

          <nav
            aria-label="Clinical Workspace"
            className="flex flex-1 items-center gap-1 overflow-x-auto"
          >
            <div className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/20 bg-[#050B18] p-1">
              {DASHBOARD_LINKS.map(({ href, label, icon: Icon }) => {
                const active = path === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    prefetch={true}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      active ? "text-[#00F0FF]" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="neon-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg border border-[#00F0FF]/55 bg-[#00F0FF]/16 shadow-[0_0_16px_rgba(0,240,255,0.3)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10 hidden md:inline">{label}</span>
                    {href === "/nurse" && nurseBadge > 0 && (
                      <span className="relative z-10 flex items-center gap-0.5 rounded-full bg-[#FF0055] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white shadow-[0_0_12px_#FF0055]">
                        {codeBlueCount > 0 && <AlertTriangle className="h-2.5 w-2.5" />}
                        {nurseBadge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>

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
                ? "border-[#FFB800]/65 bg-[#FFB800]/16 text-[#FFB800] shadow-[0_0_12px_rgba(255,184,0,0.28)]"
                : "border-cyan-400/35 bg-[#00F0FF]/12 text-[#00F0FF]"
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
              !settings.audioMuted ? "!border-[#00FF9D]/45 !text-[#00FF9D]" : "!text-slate-400"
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
            className="btn-ghost hidden !h-8 !px-2 font-mono !text-[10.5px] font-bold text-[#00F0FF] sm:inline-flex"
          >
            {settings.paLanguage === "en-US" ? "PA:EN" : "PA:ID"}
          </button>

          <div className="hidden items-center lg:flex">
            <span
              className="chip border border-[#00FF9D]/35 bg-[#00FF9D]/10 text-[#00FF9D]"
              title="Zero-Video Privacy: MediaPipe runs 100% locally in-browser."
            >
              <Lock className="h-3 w-3" />
              Zero-Video Edge
            </span>
          </div>

          <button
            className="btn-ghost !h-8 !w-8 !rounded-xl !p-0"
            onClick={() => setSettingsOpen(true)}
            aria-label="Clinical Settings"
            title="Clinical Thresholds & Policy Settings"
          >
            <Settings2 className="h-4 w-4 text-[#00F0FF]" />
          </button>

          <ClinicianAccountChip />
        </div>
      </header>

      <main className="relative z-10">{children}</main>

      <AnimatePresence>
        {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}

function ShellRouter({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const isLanding = path === "/";
  const isLogin = path === "/login";

  useEffect(() => {
    if (!isLanding) return;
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
  }, [isLanding]);

  if (isLanding || isLogin) {
    return (
      <div className="min-h-screen bg-[#03060D] text-slate-100">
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
        <ShellRouter>{children}</ShellRouter>
      </AuthProvider>
    </MotionConfig>
  );
}
