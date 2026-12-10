"use client";

import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  BarChart3,
  Bot,
  Camera,
  CheckCircle2,
  Compass,
  Eye,
  HeartPulse,
  Home,
  Layers,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Tag,
} from "lucide-react";
import { selectLiveWardMetrics, useWardStore } from "@/store/useWardStore";
import { wardEngine } from "@/lib/wardEngine";
import { getStatusMeta } from "@/lib/status";
import { SeatInspector, StatusLegend, SurgeTourControl, TourEventFeed } from "./TourPanels";

const HospitalDiorama = dynamic(() => import("./HospitalDiorama"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#03060D]">
      <div className="flex items-center gap-2.5 rounded-full border border-cyan-400/40 bg-[#060D1E]/90 px-4 py-2 text-xs font-semibold text-cyan-200 shadow-[0_0_24px_rgba(0,240,255,0.25)] backdrop-blur-md">
        <span className="h-2 w-2 animate-ping rounded-full bg-[#00F0FF]" />
        Initializing High-Neon 3D Hospital Waiting Room…
      </div>
    </div>
  ),
});

interface StationDef {
  id: number;
  short: string;
  badge: string;
  headline: string;
  body: string;
  icon: typeof Home;
  defaultRoofOpen: boolean;
}

const STATIONS: StationDef[] = [
  {
    id: 0,
    short: "Overview",
    badge: "01 · High-Neon Patient-Safety Twin",
    headline: "Zero silent collapses in hospital waiting rooms.",
    body: "Wall-mounted smart cameras analyze faces, blink cadence (EAR), pain grimaces, and syncope slumps 100% locally in-browser—alerting Frontdesk Nurses in under 2 seconds.",
    icon: Home,
    defaultRoofOpen: false,
  },
  {
    id: 1,
    short: "Edge AI",
    badge: "02 · MediaPipe Face + Pose Telemetry",
    headline: "Every seat watched. Zero raw video uploaded.",
    body: "The roof lifts onto Seats A1–A4 & B1–B4: glowing holographic status halos illuminate the waiting room floor while our Phone-Lookdown Guard prevents false alarms.",
    icon: Camera,
    defaultRoofOpen: true,
  },
  {
    id: 2,
    short: "Code Blue",
    badge: "03 · Instant Syncope / Faint Detection",
    headline: "Spot fainting in 2 seconds—without waiting 5m.",
    body: "When closed eyes (EAR < 0.18) combine with a sudden lateral head slump (≥ 28°), Seat A4 triggers a Hyper Crimson Code Blue strobe, siren, and bilingual Voice PA.",
    icon: HeartPulse,
    defaultRoofOpen: true,
  },
  {
    id: 3,
    short: "ER Path",
    badge: "04 · Guided Emergency Room Transfer",
    headline: "Illuminated neon pathways straight to the Doctor.",
    body: "Glowing floor strips guide Rapid-Response Nurses from the Frontdesk Console directly to distressed seats and into the Emergency / Doctor Treatment Bay.",
    icon: Stethoscope,
    defaultRoofOpen: true,
  },
  {
    id: 4,
    short: "Frontdesk",
    badge: "05 · Nurse Triage Console & HITL Gate",
    headline: "AI spots distress. Nurses rush the patient in.",
    body: "High-acuity alerts lock onto the Frontdesk Console with full biometric evidence & Gemini Flash SBAR reports. Approve below to dispatch a 3D nurse to Seat A4 live.",
    icon: ShieldCheck,
    defaultRoofOpen: true,
  },
  {
    id: 5,
    short: "Analytics",
    badge: "06 · Synchronized Clinical Telemetry",
    headline: "4 synchronized modes. One clinical truth.",
    body: "2D Simulation, Demo Hospital CCTV, Live Clinical Camera, and this 3D Digital Twin share live Zustand, BroadcastChannel, and Firebase RTDB telemetry.",
    icon: BarChart3,
    defaultRoofOpen: true,
  },
];

const AUTO_TOUR_MS = 7000;

function detectWebGL(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function NeonIsometricFallback({ roofOpen }: { roofOpen: boolean }) {
  const seats = useWardStore((s) => s.seats);
  return (
    <div className="grid h-full w-full place-items-center bg-[#03060D] p-6">
      <svg viewBox="0 0 900 520" className="max-h-[70vh] w-full max-w-4xl select-none">
        <polygon points="450,60 810,240 450,430 90,240" fill="#070E20" stroke="#00F0FF" strokeWidth="2" />
        <line x1="450" y1="360" x2="620" y2="180" stroke="#FF0055" strokeWidth="5" strokeDasharray="8 6" />
        {!roofOpen ? (
          <text x="450" y="245" textAnchor="middle" fill="#00F0FF" fontSize="22" fontWeight="800">
            AEGISMED HIGH-NEON WAITING ROOM
          </text>
        ) : (
          seats.map((seat, i) => {
            const col = i % 4;
            const row = Math.floor(i / 4);
            const cx = 290 + col * 105 + (row === 1 ? 30 : -20);
            const cy = 205 + row * 95 + (col - 1.5) * 14;
            const meta = getStatusMeta(seat.status);
            return (
              <g key={seat.id}>
                <rect x={cx - 38} y={cy - 22} width={76} height={44} rx={10} fill="#0A1429" stroke={meta.hex} strokeWidth={2.5} />
                <text x={cx} y={cy - 2} textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">
                  {seat.label}
                </text>
                <text x={cx} y={cy + 13} textAnchor="middle" fill={meta.hex} fontSize="9" fontWeight="700">
                  {meta.shortLabel}
                </text>
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export default function DioramaClientWrapper() {
  const [station, setStation] = useState(0);
  const [roofOverride, setRoofOverride] = useState<boolean | null>(null);
  const [autoTour, setAutoTour] = useState(false);
  const [orbitEnabled, setOrbitEnabled] = useState(false);
  const [resetTick, setResetTick] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [webglOk, setWebglOk] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  const seats = useWardStore((s) => s.seats);
  const dispatches = useWardStore((s) => s.dispatches);
  const audit = useWardStore((s) => s.audit);
  const kpis = useWardStore((s) => s.kpis);
  const tourDispatchApproved = useWardStore((s) => s.tourDispatchApproved);
  const dispatchNurseToSeat = useWardStore((s) => s.dispatchNurseToSeat);

  useEffect(() => {
    setWebglOk(detectWebGL());
    wardEngine.attachPassive();
  }, []);

  useEffect(() => {
    if (!autoTour || !visible) return;
    const id = setTimeout(() => {
      setRoofOverride(null);
      setStation((s) => (s + 1) % STATIONS.length);
    }, AUTO_TOUR_MS);
    return () => clearTimeout(id);
  }, [autoTour, station, visible]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let onScreen = true;
    const update = () => setVisible(onScreen && !document.hidden);
    const io = new IntersectionObserver(
      ([e]) => {
        onScreen = e.intersectionRatio > 0.15;
        update();
      },
      { threshold: [0, 0.15, 0.5] },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const selectSeat = useCallback((id: string) => {
    setAutoTour(false);
    setRoofOverride(true);
    setSelected((cur) => (cur === id ? null : id));
  }, []);

  const closeSeat = useCallback(() => {
    setSelected(null);
    setRoofOverride(null);
  }, []);

  const goStation = useCallback((idx: number) => {
    setAutoTour(false);
    setOrbitEnabled(false);
    setRoofOverride(null);
    setSelected(null);
    setStation(idx);
  }, []);

  const currentStation = STATIONS[station];
  const roofOpen = roofOverride !== null ? roofOverride : currentStation.defaultRoofOpen;
  const metrics = useMemo(
    () =>
      selectLiveWardMetrics({
        ...useWardStore.getState(),
        seats,
        dispatches,
        audit,
        kpis,
      }),
    [seats, dispatches, audit, kpis],
  );
  const seatA4 = seats.find((s) => s.id === "A4");

  const telemetryPill = useMemo(() => {
    if (station === 0) {
      return `${metrics.occupied}/${metrics.totalSeats} seats monitored · ${metrics.codeBlueCount} Code Blue · ${metrics.painCount} Pain · ${metrics.sleepingCount} Sleeping`;
    }
    if (station === 1) {
      return `MediaPipe Face + Pose · 60 FPS Edge HUD · ${kpis.falsePositivesSuppressed} phone lookdowns filtered`;
    }
    if (station === 2 && seatA4) {
      return `Seat A4 · Tilt ${seatA4.metrics.headTiltDeg.toFixed(1)}° · EAR ${seatA4.metrics.ear.toFixed(2)} · Status ${seatA4.status}`;
    }
    if (station === 3) {
      return `Avg Nurse Response ${metrics.avgResponseSec}s · ${dispatches.length} ER transfers logged`;
    }
    if (station === 4) {
      return tourDispatchApproved
        ? `Dispatched · 3D Nurse en route to Seat A4 · Audit #${audit.length}`
        : `Awaiting Frontdesk Dispatch · Seat A4 Code Blue Priority ESI-1`;
    }
    return `Response SLA ${metrics.slaCompliancePct}% · 4 Live Modes Synced via BroadcastChannel + RTDB`;
  }, [station, metrics, kpis.falsePositivesSuppressed, seatA4, dispatches.length, tourDispatchApproved, audit.length]);

  return (
    <div
      id="tour"
      ref={rootRef}
      className="relative h-[calc(100dvh-3.5rem)] min-h-[640px] max-h-[960px] w-full overflow-hidden border-b border-cyan-400/25 bg-[#03060D] text-slate-100"
    >
      {/* Full-Stage High-Neon 3D Canvas */}
      <div className="absolute inset-0">
        {webglOk ? (
          <WebGLErrorBoundary fallback={<NeonIsometricFallback roofOpen={roofOpen} />}>
            <HospitalDiorama
              station={station}
              roofOpen={roofOpen}
              resetTick={resetTick}
              showLabels={showLabels}
              focusSeatId={selected}
              onSelectSeat={selectSeat}
              orbitEnabled={orbitEnabled}
              active={visible}
            />
          </WebGLErrorBoundary>
        ) : (
          <NeonIsometricFallback roofOpen={roofOpen} />
        )}
      </div>

      {/* Top-Left Legend & Hint */}
      <div className="pointer-events-none absolute left-5 top-4 z-20 hidden flex-col items-start gap-1.5 lg:flex">
        <StatusLegend />
        <span className="rounded-full border border-cyan-400/20 bg-[#050C1C]/80 px-3 py-0.5 text-[10.5px] text-cyan-200/80 backdrop-blur-md">
          Click any 3D seat to inspect biometrics · Toggle OrbitControls bottom-right
        </span>
      </div>

      {/* Top-Right Telemetry Strip + Live Surge Control + Event Feed */}
      <div className="pointer-events-none absolute right-5 top-4 z-20 hidden flex-col items-end gap-2 sm:flex">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-cyan-400/35 bg-[#050C1C]/90 px-3.5 py-1.5 text-[11px] font-semibold text-cyan-100 shadow-[0_0_20px_rgba(0,240,255,0.16)] backdrop-blur-xl">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#00FF9D]" />
          <span>High-Neon 3D Waiting Room Twin</span>
          <span className="text-cyan-500/50">·</span>
          <span className="font-mono text-[#00F0FF]">{metrics.slaCompliancePct}% SLA</span>
        </div>

        {metrics.codeBlueCount > 0 && (
          <Link
            href="/dashboard"
            className="code-blue-pulse pointer-events-auto flex items-center gap-1.5 rounded-full border border-[#FF0055] bg-[#360318]/92 px-3.5 py-1 text-[11px] font-bold text-[#FF85AE]"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-[#FF0055]" />
            {metrics.codeBlueCount} CODE BLUE FAINT ALERT
          </Link>
        )}

        <SurgeTourControl />
        {!selected && <TourEventFeed onPick={selectSeat} />}
      </div>

      {/* Clickable Seat Biometric Inspector */}
      <AnimatePresence>
        {selected && (
          <div className="absolute inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-[156px] sm:w-[335px]">
            <SeatInspector seatId={selected} onClose={closeSeat} dashboardHref="/dashboard" />
          </div>
        )}
      </AnimatePresence>

      {/* Station 5 Interactive Live HITL Code Blue Dispatch Card */}
      <AnimatePresence>
        {station === 4 && !selected && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="absolute bottom-20 right-5 z-30 w-[calc(100vw-2.5rem)] max-w-[355px] rounded-2xl border border-[#FF0055]/65 bg-[#080B1C]/95 p-4 shadow-[0_0_32px_rgba(255,0,85,0.28)] backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FF5C93]">
                <Bot className="h-3.5 w-3.5" />
                Live Frontdesk Dispatch Gate
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  tourDispatchApproved
                    ? "border border-[#00FF9D]/45 bg-[#00FF9D]/15 text-[#00FF9D]"
                    : "border border-[#FF0055]/60 bg-[#FF0055]/20 text-[#FF85AE]"
                }`}
              >
                {tourDispatchApproved ? "Dispatched" : "Code Blue · Ready"}
              </span>
            </div>
            <div className="mt-2 font-display text-sm font-bold text-white">
              Rush Nurse → Seat A4 (Bring to Doctor)
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              MediaPipe locked lateral head slump{" "}
              <span className="font-mono font-bold text-[#FF5C93]">
                {seatA4?.metrics.headTiltDeg.toFixed(1) ?? "36.4"}°
              </span>{" "}
              with closed eyes{" "}
              <span className="font-mono font-bold text-[#FFB800]">
                EAR {seatA4?.metrics.ear.toFixed(2) ?? "0.09"}
              </span>{" "}
              sustained ≥2.0s.
            </p>
            {tourDispatchApproved ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#00FF9D]/45 bg-[#00FF9D]/12 px-3 py-2 text-xs font-semibold text-[#00FF9D]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                3D Nurse dispatched · Guiding patient to Doctor Bay
              </div>
            ) : (
              <button
                onClick={() =>
                  dispatchNurseToSeat("A4", {
                    actor: "frontdesk",
                    escortToDoctor: true,
                    note: "Frontdesk confirmed Code Blue at Seat A4 — rapid transfer to Doctor Bay.",
                  })
                }
                className="btn-danger mt-3 w-full !py-2.5 text-xs font-bold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Dispatch Nurse / Bring to Doctor
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-Left Storytelling Card + 6-Station Horizontal Dock */}
      <div
        className={`absolute bottom-5 left-4 z-30 w-[calc(100vw-2rem)] max-w-[420px] flex-col gap-2.5 sm:left-8 ${
          selected ? "hidden sm:flex" : "flex"
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={station}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24 }}
            className="panel neon-sweep-border p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#00F0FF]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00F0FF] shadow-[0_0_8px_#00F0FF]" />
                {currentStation.badge}
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-400">
                {station + 1} / {STATIONS.length}
              </span>
            </div>

            {autoTour && (
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-cyan-950">
                <motion.div
                  key={`prog-${station}`}
                  className="h-full rounded-full bg-gradient-to-r from-[#00F0FF] to-[#B537F2]"
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: AUTO_TOUR_MS / 1000, ease: "linear" }}
                />
              </div>
            )}

            <h1 className="mt-2 font-display text-xl font-bold leading-snug tracking-tight text-white sm:text-[22px]">
              {currentStation.headline}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
              {currentStation.body}
            </p>

            <div className="mt-3 flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-[#040914] px-3 py-1.5 text-[11px] text-cyan-200">
              <Compass className="h-3.5 w-3.5 shrink-0 text-[#00F0FF]" />
              <span className="truncate font-mono text-[10.5px]">{telemetryPill}</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link href="/dashboard" className="btn-primary flex-1 !rounded-full !py-2.5 text-xs">
                <span>Open Command Center</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                onClick={() => goStation((station + 1) % STATIONS.length)}
                className="btn-ghost !rounded-full !px-4 !py-2.5 text-xs"
              >
                {station === STATIONS.length - 1 ? "Restart Tour" : "Next Station →"}
              </button>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Horizontal 6-Station Switcher Icon Dock */}
        <div
          role="tablist"
          aria-label="3D Hospital Tour Stations"
          className="grid grid-cols-6 gap-1.5 rounded-2xl border border-cyan-400/25 bg-[#050C1C]/90 p-1.5 shadow-[0_0_25px_rgba(0,240,255,0.14)] backdrop-blur-xl"
        >
          {STATIONS.map((s) => {
            const Icon = s.icon;
            const active = station === s.id;
            return (
              <button
                key={s.id}
                role="tab"
                aria-selected={active}
                onClick={() => goStation(s.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-bold transition-all active:scale-95 ${
                  active
                    ? "bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_14px_rgba(0,240,255,0.35)] ring-1 ring-[#00F0FF]/60"
                    : "text-slate-400 hover:bg-cyan-400/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{s.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-Center Scroll Prompt */}
      <a
        href="#capabilities"
        className="absolute bottom-5 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-cyan-400/30 bg-[#050C1C]/90 px-3.5 py-2 text-[11px] font-semibold text-cyan-200 backdrop-blur-xl hover:border-[#00F0FF] hover:text-white xl:inline-flex"
      >
        <span>Explore Clinical Architecture</span>
        <ArrowDown className="h-3.5 w-3.5 text-[#00F0FF]" />
      </a>

      {/* Bottom-Right Micro Controls (Auto-Tour, Free Orbit, Roof Cutaway, Labels, Reset) */}
      <div className="absolute bottom-5 right-5 z-30 hidden items-center gap-2 sm:flex">
        <button
          onClick={() => setAutoTour((v) => !v)}
          title={autoTour ? "Pause Auto-Tour" : "Play Auto-Tour"}
          className={`grid h-10 w-10 place-items-center rounded-full border backdrop-blur-xl transition-all active:scale-95 ${
            autoTour
              ? "border-[#00F0FF] bg-[#00F0FF]/25 text-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.45)]"
              : "border-cyan-400/30 bg-[#050C1C]/90 text-slate-200 hover:border-[#00F0FF]"
          }`}
        >
          {autoTour ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          onClick={() => {
            setAutoTour(false);
            setRoofOverride(true);
            setOrbitEnabled((v) => !v);
          }}
          title={orbitEnabled ? "Return to Station Camera" : "Enable 360° Orbit Controls"}
          className={`grid h-10 w-10 place-items-center rounded-full border backdrop-blur-xl transition-all active:scale-95 ${
            orbitEnabled
              ? "border-[#B537F2] bg-[#B537F2]/25 text-[#E4B8FF] shadow-[0_0_16px_rgba(181,55,242,0.5)]"
              : "border-cyan-400/30 bg-[#050C1C]/90 text-slate-200 hover:border-[#00F0FF]"
          }`}
        >
          <Orbit className="h-4 w-4" />
        </button>
        <button
          onClick={() => setRoofOverride(!roofOpen)}
          title={roofOpen ? "Close Roof" : "Open Roof Cutaway"}
          className={`grid h-10 w-10 place-items-center rounded-full border backdrop-blur-xl transition-all active:scale-95 ${
            roofOpen
              ? "border-[#00FF9D]/60 bg-[#00FF9D]/18 text-[#00FF9D]"
              : "border-cyan-400/30 bg-[#050C1C]/90 text-slate-200 hover:border-[#00F0FF]"
          }`}
        >
          <Layers className="h-4 w-4" />
        </button>
        <button
          onClick={() => setShowLabels((v) => !v)}
          title={showLabels ? "Hide 3D Biometric Pills" : "Show 3D Biometric Pills"}
          className={`grid h-10 w-10 place-items-center rounded-full border backdrop-blur-xl transition-all active:scale-95 ${
            showLabels
              ? "border-[#00F0FF]/55 bg-[#050C1C]/95 text-[#00F0FF]"
              : "border-cyan-400/20 bg-[#050C1C]/70 text-slate-500"
          }`}
        >
          <Tag className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            setAutoTour(false);
            setOrbitEnabled(false);
            setRoofOverride(null);
            setSelected(null);
            setResetTick((n) => n + 1);
          }}
          title="Reset Camera"
          className="grid h-10 w-10 place-items-center rounded-full border border-cyan-400/30 bg-[#050C1C]/90 text-slate-200 backdrop-blur-xl hover:border-[#00F0FF] hover:text-white active:scale-95"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Embedded High-Neon Interactive 3D Waiting Room Scene for Mode 4 inside Command Center (/dashboard).
 * Supports full OrbitControls, clickable 3D seats, real-time cross-mode sync, and instant scenario injection.
 */
export function DashboardScene3D() {
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const seats = useWardStore((s) => s.seats);
  const [showLabels, setShowLabels] = useState(true);
  const [roofOpen, setRoofOpen] = useState(true);
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    setWebglOk(detectWebGL());
  }, []);

  const focused = seats.find((s) => s.id === selectedSeatId) ?? seats[0];
  const meta = getStatusMeta(focused.status);

  return (
    <div className="space-y-3">
      {/* Interactive 3D Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="chip border border-[#B537F2]/50 bg-[#B537F2]/18 text-[#E4B8FF]">
            <Orbit className="h-3 w-3" />
            Drag to Orbit · Scroll to Zoom · Click Seat
          </span>
          <span className="font-mono text-xs text-cyan-200">
            Focused: <strong className="text-white">{focused.label}</strong>{" "}
            <span style={{ color: meta.hex }}>({meta.shortLabel})</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setRoofOpen((v) => !v)}
            className="btn-ghost !px-2.5 !py-1 !text-[11px]"
          >
            <Layers className="h-3.5 w-3.5 text-[#00F0FF]" />
            {roofOpen ? "Hide Roof" : "Show Roof"}
          </button>
          <button
            onClick={() => setShowLabels((v) => !v)}
            className="btn-ghost !px-2.5 !py-1 !text-[11px]"
          >
            <Eye className="h-3.5 w-3.5 text-[#00FF9D]" />
            {showLabels ? "Labels On" : "Labels Off"}
          </button>
        </div>
      </div>

      {/* Interactive 3D Stage */}
      <div className="relative h-[470px] w-full overflow-hidden rounded-2xl border border-cyan-400/40 bg-[#03060D] shadow-[0_0_32px_rgba(0,240,255,0.16)] sm:h-[520px]">
        {webglOk ? (
          <WebGLErrorBoundary fallback={<NeonIsometricFallback roofOpen={roofOpen} />}>
            <HospitalDiorama
              roofOpen={roofOpen}
              showLabels={showLabels}
              focusSeatId={selectedSeatId}
              onSelectSeat={(id) => selectSeat(id)}
              orbitEnabled={true}
              active={true}
            />
          </WebGLErrorBoundary>
        ) : (
          <NeonIsometricFallback roofOpen={roofOpen} />
        )}

        {/* Top-Left Legend Overlay */}
        <div className="pointer-events-none absolute left-3 top-3 z-20">
          <StatusLegend />
        </div>

        {/* Bottom-Left Quick Scenario Injector for Clicked 3D Seat */}
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-400/35 bg-[#050C1C]/90 px-3 py-2 text-[11px] backdrop-blur-xl">
          <div className="flex items-center gap-2 font-mono">
            <Activity className="h-3.5 w-3.5 text-[#00F0FF]" />
            <span className="font-bold text-white">{focused.label}</span>
            <span className="text-slate-400">
              EAR <b className="text-[#00F0FF]">{focused.metrics.ear.toFixed(2)}</b> · Tilt{" "}
              <b className="text-white">{focused.metrics.headTiltDeg.toFixed(1)}°</b> · Pain{" "}
              <b className="text-[#FF8533]">{focused.metrics.painScore}%</b>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "trigger_sleeping")}
              className="rounded-lg border border-[#FFB800]/50 bg-[#FFB800]/15 px-2 py-0.5 font-semibold text-[#FFB800] hover:bg-[#FFB800]/25"
            >
              Sleeping
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "trigger_pain")}
              className="rounded-lg border border-[#FF5E00]/50 bg-[#FF5E00]/15 px-2 py-0.5 font-semibold text-[#FF8533] hover:bg-[#FF5E00]/25"
            >
              Pain
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "trigger_faint")}
              className="rounded-lg border border-[#FF0055]/65 bg-[#FF0055]/20 px-2 py-0.5 font-bold text-[#FF5C93] hover:bg-[#FF0055]/35"
            >
              Code Blue
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "dispatch_nurse")}
              className="rounded-lg border border-[#B537F2]/65 bg-[#B537F2]/20 px-2 py-0.5 font-bold text-[#E4B8FF] hover:bg-[#B537F2]/35"
            >
              Dispatch Nurse
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
