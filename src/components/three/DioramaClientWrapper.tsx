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
  LayoutDashboard,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Stethoscope,
  Tag,
} from "lucide-react";
import { selectLiveWardMetrics, useWardStore } from "@/store/useWardStore";
import { wardEngine } from "@/lib/wardEngine";
import { getStatusMeta } from "@/lib/status";
import type { HeroDemoPhase } from "./WardCharacters";
import { SeatInspector, StatusLegend, SurgeTourControl, TourEventFeed } from "./TourPanels";
import { reportWebGLVisibility, subscribeWebGLOwner } from "./webglVisibilityArbiter";
import { isGuardianVisionEnabled } from "@/lib/guardian/config";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { isEmergencyCommandEnabled } from "@/lib/emergency/config";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";

const HospitalDiorama = dynamic(() => import("./HospitalDiorama"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#DDE8F2]">
      <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-700 shadow-md">
        <span className="h-2 w-2 rounded-full bg-sky-500" />
        Initializing 3D Hospital Waiting Room…
      </div>
    </div>
  ),
});

interface StationDef {
  id: number;
  stepLabel: string;
  eyebrow: string;
  headline: string;
  body: string;
  icon: typeof Home;
  defaultRoofOpen: boolean;
}

const STATIONS: StationDef[] = [
  {
    id: 0,
    stepLabel: "1. Campus Aerial",
    eyebrow: "WATCHGUARD HOSPITAL · LIVE 3D CAMPUS",
    headline: "AI cameras that catch fainting in waiting rooms in under 2 seconds.",
    body: "Explore our 3-story WatchGuard Hospital campus and step inside the waiting pavilion—detecting silent syncope and acute pain locally with zero video uploaded.",
    icon: Home,
    defaultRoofOpen: false,
  },
  {
    id: 1,
    stepLabel: "2. Entrance",
    eyebrow: "STAGE 2 · ARCHITECTURAL PAVILION",
    headline: "Panoramic emergency intake built for continuous patient safety.",
    body: "From ambulance bay arrival to waiting room seating, WatchGuard monitors every chair at 60 FPS while keeping raw camera video strictly inside the browser.",
    icon: Camera,
    defaultRoofOpen: false,
  },
  {
    id: 2,
    stepLabel: "3. Waiting Room",
    eyebrow: "STAGE 3 · WAITING ROOM",
    headline: "8 monitored seats synced live with Frontdesk & ER Bay.",
    body: "Cardiology Priority (A1–A4) and General Observation (B1–B4) link directly to wall-mounted Edge AI dome cameras and the Frontdesk Triage Console.",
    icon: LayoutDashboard,
    defaultRoofOpen: false,
  },
  {
    id: 3,
    stepLabel: "4. Phone Guard",
    eyebrow: "STAGE 4 · FALSE-ALARM SUPPRESSION",
    headline: "Wall cameras spot real distress—never normal phone use.",
    body: "Seat B1 looks down at a smartphone while blinking normally (EAR 0.28). WatchGuard classifies downward glance as Phone Guard Safe so nurses never get false alarms.",
    icon: Eye,
    defaultRoofOpen: false,
  },
  {
    id: 4,
    stepLabel: "5. Seat A4 Alert",
    eyebrow: "STAGE 5 · 2-SECOND SYNCOPE & DISPATCH",
    headline: "Silent fainting triggers Code Blue and dispatches the triage nurse.",
    body: "Closed eyes (EAR < 0.18) paired with a sudden sideways slump (≥ 28°) escalates Seat A4 in 2.0s and lights the floor route for the incoming triage nurse.",
    icon: HeartPulse,
    defaultRoofOpen: false,
  },
];

const AUTO_TOUR_MS = 7000;

interface ScrollBeatCopy {
  tag: string;
  title: string;
  body: string;
  metric: string;
}

const SCROLL_BEAT_CARDS: Record<number, ScrollBeatCopy> = {
  3: {
    tag: "01 · INTERIOR PAVILION ARRIVAL",
    title: "Inside the WatchGuard Waiting Room.",
    body: "Eight monitored seats link directly to wall-mounted Edge AI dome cameras, the Frontdesk Triage Console, and the Emergency Doctor Bay.",
    metric: "8 SEATS LIVE · 60 FPS EDGE VISION",
  },
  4: {
    tag: "02 · PHONE-LOOKDOWN GUARD · SEAT B1",
    title: "Filters normal smartphone use automatically.",
    body: "Seat B1 looks down while maintaining natural blink cadence (EAR 0.28). WatchGuard suppresses false alarms while keeping active tracking locked.",
    metric: "SEAT B1 · EAR 0.28 · FILTERED SAFE",
  },
  5: {
    tag: "03 · CODE BLUE SYNCOPE & DISPATCH · SEAT A4",
    title: "Silent fainting caught in under 2 seconds.",
    body: "Closed eyes combined with a sudden 36° sideways slump triggers Code Blue instantly and dispatches the Frontdesk nurse along the illuminated route.",
    metric: "SEAT A4 · TILT 36.4° · NURSE EN ROUTE",
  },
};

function beatForProgress(p: number): number {
  if (p <= 0.004) return -1;
  if (p < 0.08) return 0;
  if (p < 0.2) return 1;
  if (p < 0.3) return 2;
  if (p < 0.54) return 3;
  if (p < 0.76) return 4;
  return 5;
}

function detectWebGL(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2"));
  } catch {
    return false;
  }
}

function NeonIsometricFallback({
  roofOpen,
  onSelect,
}: {
  roofOpen: boolean;
  onSelect?: (seatId: string) => void;
}) {
  const seats = useWardStore((s) => s.seats);
  return (
    <div className="grid h-full w-full place-items-center bg-[#DDE8F2] p-6">
      <svg viewBox="0 0 900 520" className="max-h-[70vh] w-full max-w-4xl select-none">
        <polygon points="450,60 810,240 450,430 90,240" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
        <line x1="450" y1="360" x2="620" y2="180" stroke="#E11D48" strokeWidth="5" strokeDasharray="8 6" />
        {!roofOpen ? (
          <text x="450" y="245" textAnchor="middle" fill="#0369A1" fontSize="22" fontWeight="800">
            WATCHGUARD HOSPITAL WAITING ROOM
          </text>
        ) : (
          seats.map((seat, i) => {
            const col = i % 4;
            const row = Math.floor(i / 4);
            const cx = 290 + col * 105 + (row === 1 ? 30 : -20);
            const cy = 205 + row * 95 + (col - 1.5) * 14;
            const meta = getStatusMeta(seat.status);
            return (
              <g
                key={seat.id}
                role={onSelect ? "button" : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-label={seat.label}
                onClick={() => onSelect?.(seat.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect?.(seat.id);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <rect
                  x={cx - 38}
                  y={cy - 22}
                  width={76}
                  height={44}
                  rx={10}
                  fill="#FFFFFF"
                  stroke={meta.hex}
                  strokeWidth={2.5}
                />
                <text x={cx} y={cy - 2} textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">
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
  const [showDetails, setShowDetails] = useState(false);
  const [labelOverride, setLabelOverride] = useState<boolean | null>(null);
  const [meshOverride, setMeshOverride] = useState<boolean | null>(null);
  const aiMesh = meshOverride ?? (!orbitEnabled && !roofOverride && station >= 3);
  const [webglOk, setWebglOk] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);
  const [hudUnlocked, setHudUnlocked] = useState(false);
  const [canvasHovered, setCanvasHovered] = useState(false);
  const [heroDemoPhase, setHeroDemoPhase] = useState<HeroDemoPhase>("slump");
  const [scrollBeat, setScrollBeat] = useState(-1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef(0);
  const zoomBarRef = useRef<HTMLDivElement>(null);

  const seats = useWardStore((s) => s.seats);
  const dispatches = useWardStore((s) => s.dispatches);
  const audit = useWardStore((s) => s.audit);
  const kpis = useWardStore((s) => s.kpis);

  const dispatchNurseToSeat = useWardStore((s) => s.dispatchNurseToSeat);

  useEffect(() => {
    setWebglOk(detectWebGL());
    wardEngine.attachPassive();
    if (typeof window !== "undefined") {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
  }, []);

  // Zero-reflow passive scroll listener driving scrollProgressRef (ZERO React setState per scroll tick!)
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let trackTop = 0;
    let scrollable = 1;
    let lastBeat = -1;

    const measure = () => {
      const rect = track.getBoundingClientRect();
      trackTop = rect.top + window.scrollY;
      scrollable = Math.max(1, rect.height - window.innerHeight);
    };

    const sync = () => {
      const raw = (window.scrollY - trackTop) / scrollable;
      const clamped = Math.min(1, Math.max(0, raw));
      scrollProgressRef.current = clamped;
      if (zoomBarRef.current) {
        zoomBarRef.current.style.transform = `scaleX(${clamped.toFixed(4)})`;
      }
      const nextBeat = beatForProgress(clamped);
      if (nextBeat !== lastBeat) {
        lastBeat = nextBeat;
        setScrollBeat(nextBeat);
      }
    };

    const onResize = () => {
      measure();
      sync();
    };
    measure();
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const inScrollZoom = scrollBeat >= 0;

  // Auto-Play 6-Second Hero Loop on initial load (pauses immediately during scroll zoom!)
  useEffect(() => {
    if (hudUnlocked || station !== 0 || !visible || inScrollZoom) {
      setHeroDemoPhase(null);
      return;
    }

    let cancelled = false;
    const timers: number[] = [];

    const runCycle = () => {
      if (cancelled) return;
      setHeroDemoPhase("slump");
      timers.push(window.setTimeout(() => !cancelled && setHeroDemoPhase("alert"), 2000));
      timers.push(window.setTimeout(() => !cancelled && setHeroDemoPhase("dispatch"), 3600));
      timers.push(window.setTimeout(() => !cancelled && setHeroDemoPhase("calm"), 5400));
      timers.push(window.setTimeout(() => !cancelled && runCycle(), 6000));
    };

    runCycle();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [hudUnlocked, station, visible, inScrollZoom]);

  useEffect(() => {
    if (!autoTour || !visible || inScrollZoom) return;
    const id = setTimeout(() => {
      setRoofOverride(null);
      setStation((s) => (s + 1) % STATIONS.length);
    }, AUTO_TOUR_MS);
    return () => clearTimeout(id);
  }, [autoTour, station, visible, inScrollZoom]);

  // Strict mutual-exclusion WebGL gate (rootMargin: 0px) — NEVER renders simultaneously with AI Vision Guide!
  useEffect(() => {
    const el = trackRef.current ?? rootRef.current;
    if (!el) return;
    let ownsWebGL = true;
    const update = () => setVisible(ownsWebGL && !document.hidden);

    const unsub = subscribeWebGLOwner((owner) => {
      ownsWebGL = owner === "hospital";
      update();
    });

    const io = new IntersectionObserver(
      ([e]) => {
        reportWebGLVisibility("hospital", e.isIntersecting ? e.intersectionRatio : 0);
      },
      { rootMargin: "0px", threshold: [0, 0.05, 0.25, 0.5, 0.75, 1] },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      unsub();
      io.disconnect();
      reportWebGLVisibility("hospital", 0);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const selectSeat = useCallback(
    (id: string) => {
      setHudUnlocked(true);
      setAutoTour(false);
      if (!orbitEnabled) setRoofOverride(false);
      setShowDetails(false);
      useWardStore.getState().selectSeat(id);
      setSelected((cur) => (cur === id ? null : id));
    },
    [orbitEnabled],
  );

  const closeSeat = useCallback(() => {
    setSelected(null);
    if (!orbitEnabled) setRoofOverride(null);
  }, [orbitEnabled]);

  const goStation = useCallback((idx: number) => {
    if (idx > 0) setHudUnlocked(true);
    setAutoTour(false);
    setOrbitEnabled(false);
    setRoofOverride(null);
    setShowDetails(false);
    setSelected(null);
    setStation(idx);
  }, []);

  const handleWatchLiveFaintAlert = useCallback(() => {
    setHudUnlocked(true);
    setAutoTour(false);
    setOrbitEnabled(false);
    setRoofOverride(false);
    setSelected(null);
    setShowDetails(false);
    wardEngine.triggerScenario("A4", "trigger_faint");
    setStation(4); // Jump smoothly to 5. Seat A4 Emergency Focus
  }, []);

  const currentStation = STATIONS[station] ?? STATIONS[0];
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
  const seatB1 = seats.find((s) => s.id === "B1");
  const seatA4 = seats.find((s) => s.id === "A4");

  const tourDispatchApproved = seatA4?.status === "DISPATCHED";
  const showLabels =
    labelOverride ?? (inScrollZoom ? scrollBeat >= 4 : roofOpen || station >= 3 || !!selected);
  const statusPillText = useMemo(() => {
    if (station === 0) {
      return `3-Story Campus · ${metrics.occupied} Seats Live · 0 Video Uploaded`;
    }
    if (station === 1) {
      return `WatchGuard Pavilion · 3 Ambulances Active · 60 FPS Edge AI`;
    }
    if (station === 2) {
      return `Zone A & B · ${metrics.slaCompliancePct}% Response SLA · Click Any Seat`;
    }
    if (station === 3 && seatB1) {
      return `Seat B1 · EAR ${seatB1.metrics.ear.toFixed(2)} · ${seatB1.postureContext === "LOOKING_DOWN_PHONE" ? "Phone Guard · " : ""}${getStatusMeta(seatB1.status).shortLabel}`;
    }
    if (seatA4) {
      return `Seat A4 · ${getStatusMeta(seatA4.status).shortLabel} · EAR ${seatA4.metrics.ear.toFixed(2)} · Tilt ${seatA4.metrics.headTiltDeg.toFixed(0)}°`;
    }
    return `${metrics.slaCompliancePct}% Response SLA · 4 Modes Synced Live`;
  }, [station, metrics, seatA4, seatB1]);

  const minimalMode = !hudUnlocked && station === 0 && !selected && !orbitEnabled && scrollBeat < 0;
  const activeScrollCard = SCROLL_BEAT_CARDS[scrollBeat];

  return (
    <section id="tour" ref={trackRef} className="relative h-[420vh] w-full bg-[#DDE8F2] text-slate-900">
      <div
        ref={rootRef}
        onMouseEnter={() => setCanvasHovered(true)}
        onMouseLeave={() => setCanvasHovered(false)}
        style={{ contain: "layout paint" }}
        className="sticky top-14 h-[calc(100dvh-3.5rem)] min-h-[304px] w-full overflow-hidden border-b border-slate-200 bg-[#DDE8F2]"
      >
        {/* Subtle Scroll-Zoom Progress Hairline (visible only while gliding through the zoom track) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-0 right-0 top-0 z-40 h-[2px] bg-slate-900/10 transition-opacity duration-200 ${
            inScrollZoom ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            ref={zoomBarRef}
            style={{ transform: "scaleX(0)" }}
            className="h-full w-full origin-left bg-sky-600 will-change-transform"
          />
        </div>

        {/* Full-Stage Bright Architectural 3D Hospital Campus & Waiting Room */}
        <div className="absolute inset-0">
          {webglOk === null ? null : webglOk ? (
            <WebGLErrorBoundary fallback={<NeonIsometricFallback roofOpen onSelect={selectSeat} />}>
              <HospitalDiorama
                station={station}
                roofOpen={roofOpen}
                resetTick={resetTick}
                showLabels={showLabels}
                focusSeatId={inScrollZoom ? null : selected}
                onSelectSeat={!inScrollZoom && (station >= 2 || roofOpen) ? selectSeat : undefined}
                orbitEnabled={orbitEnabled}
                enableZoom={orbitEnabled}
                active={visible}
                heroDemoPhase={minimalMode ? heroDemoPhase : null}
                minimalMode={minimalMode}
                aiMeshOverride={aiMesh}
                scrollProgressRef={scrollProgressRef}
                inScrollZoom={inScrollZoom}
                scrollBeat={scrollBeat}
                scrollInside={scrollBeat >= 4}
                reducedMotion={reducedMotion}
              />
            </WebGLErrorBoundary>
          ) : (
            <NeonIsometricFallback roofOpen onSelect={selectSeat} />
          )}
        </div>

        {/* Cinematic Scroll-Zoom Top-Right Telemetry Indicator (Pure CSS opacity — zero Framer spring over WebGL!) */}
        <div
          className={`pointer-events-none absolute right-5 top-4 z-30 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 font-mono text-[10.5px] font-bold text-slate-800 shadow-sm transition-opacity duration-200 ${
            inScrollZoom ? "opacity-100" : "opacity-0"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-sky-600" />
          <span>
            {scrollBeat <= 0
              ? "CAMPUS ESTABLISHING SHOT"
              : scrollBeat === 1
                ? "COURTYARD APPROACH"
                : scrollBeat === 2
                  ? "ENTERING WAITING PAVILION"
                  : scrollBeat === 3
                    ? "INTERIOR WAITING ROOM"
                    : scrollBeat === 4
                      ? "PHONE-LOOKDOWN FILTER · B1"
                      : "CODE BLUE & NURSE DISPATCH · A4"}
          </span>
        </div>

        {/* Interior Chapter Card (Pure CSS transition — zero JS spring overhead over live WebGL!) */}
        {activeScrollCard && (
          <div className="pointer-events-auto absolute bottom-3 left-14 z-30 w-[calc(100%-4.25rem)] max-w-[392px] rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg transition-opacity duration-200 lg:left-16">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-sky-700">
              {activeScrollCard.tag}
            </div>
            <h2 className="mt-1 font-display text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              {activeScrollCard.title}
            </h2>
            <p className="mt-1 hidden text-xs leading-relaxed text-slate-600 xl:block">
              {activeScrollCard.body}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="font-mono text-[10px] font-bold tabular-nums text-slate-700">
                {activeScrollCard.metric}
              </span>
              {scrollBeat === 5 && (
                <Link href="/dashboard" className="btn-primary !rounded-lg !px-3 !py-1.5 text-[11px]">
                  <span>Command Center</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Subtle Canvas Hover / Interactive Hint (Zero developer jargon) */}
        <AnimatePresence>
          {(canvasHovered || orbitEnabled) && !hudUnlocked && !inScrollZoom && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-none absolute left-1/2 top-4 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm xl:inline-flex"
            >
              <Orbit className="h-3.5 w-3.5 text-sky-600" />
              <span>Scroll to enter · Choose a camera below</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progressive Disclosure: Top-Left Status Legend (Hidden on initial load & during scroll zoom) */}
        <AnimatePresence>
          {showDetails && !selected && !inScrollZoom && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28 }}
              className="pointer-events-none absolute left-5 top-4 z-20 hidden flex-col items-start gap-1.5 lg:flex"
            >
              <StatusLegend />
              <span className="rounded-full border border-slate-200 bg-white/92 px-3 py-0.5 text-[10.5px] font-medium text-slate-600 shadow-sm">
                Choose a seat to inspect live vitals
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progressive Disclosure: Top-Right Live Telemetry + Surge Controls (Hidden until interaction & during scroll zoom) */}
        <AnimatePresence>
          {showDetails && !selected && !inScrollZoom && (
            <motion.div
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.3 }}
              className="pointer-events-none absolute right-5 top-4 z-20 hidden flex-col items-end gap-2 lg:flex"
            >
              <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200 bg-white/94 px-3.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-md">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>3D Waiting Room Twin</span>
                <span className="text-slate-300">·</span>
                <span className="font-mono font-bold text-sky-700">{metrics.slaCompliancePct}% SLA</span>
              </div>

              {metrics.codeBlueCount > 0 && (
                <Link
                  href="/dashboard"
                  className="code-blue-pulse pointer-events-auto flex items-center gap-1.5 rounded-full border border-rose-400 bg-rose-600 px-3.5 py-1 text-[11px] font-bold text-white shadow-md"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {metrics.codeBlueCount} CODE BLUE FAINT ALERT
                </Link>
              )}

              <SurgeTourControl />
              {!selected && <TourEventFeed onPick={selectSeat} />}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Clickable Seat Biometric Inspector */}
        <AnimatePresence>
          {selected && !inScrollZoom && (
            <div className="absolute inset-x-3 bottom-3 z-40 max-h-[75%] overflow-auto sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-[12%] sm:w-[310px]">
              <SeatInspector seatId={selected} onClose={closeSeat} dashboardHref="/dashboard" />
            </div>
          )}
        </AnimatePresence>

        {/* Stage 5 (Seat A4 Emergency): Interactive Frontdesk Dispatch Gate */}
        <AnimatePresence>
          {station === 4 &&
            !orbitEnabled &&
            !roofOpen &&
            !selected &&
            !inScrollZoom &&
            (seatA4?.status === "CRITICAL_FAINT" || tourDispatchApproved) && (
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                className={`absolute bottom-24 right-3 z-30 ${showDetails ? "max-lg:hidden" : ""} w-[calc(100%-1.5rem)] rounded-2xl border border-rose-300 bg-white/96 px-3 pb-3 shadow-xl lg:bottom-20 lg:right-5 lg:w-[308px] lg:p-4`}
              >
                <div className="hidden lg:block">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-600">
                      <Bot className="h-3.5 w-3.5" />
                      Frontdesk Nurse Dispatch
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        tourDispatchApproved
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      {tourDispatchApproved ? "Nurse En Route" : "10s SLA Ready"}
                    </span>
                  </div>
                  <div className="mt-2 font-display text-sm font-bold text-slate-900">
                    {tourDispatchApproved ? "Seat A4 · Escort to ER Bay" : "Send nurse to Seat A4"}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Sideways head slump{" "}
                    <span className="font-mono font-bold text-rose-600">
                      {seatA4?.metrics.headTiltDeg.toFixed(0) ?? "36"}°
                    </span>{" "}
                    detected with closed eyes.
                  </p>
                </div>
                {tourDispatchApproved ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Nurse dispatched · Guiding patient to ER Bay
                  </div>
                ) : (
                  <button
                    onClick={() =>
                      dispatchNurseToSeat("A4", {
                        actor: "frontdesk",
                        escortToDoctor: true,
                        note: "Frontdesk confirmed Faint Alert at Seat A4 — rapid transfer to Doctor Bay.",
                      })
                    }
                    className="btn-danger mt-3 w-full !py-2.5 text-xs font-bold"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Dispatch Nurse to Seat A4
                  </button>
                )}
              </motion.div>
            )}
        </AnimatePresence>

        {!inScrollZoom && !selected && (
          <div
            className={`absolute left-3 z-40 flex items-center gap-2 sm:left-5 ${showDetails ? "top-3 lg:top-24" : "top-4"}`}
          >
            <button
              aria-expanded={showDetails}
              onClick={() => setShowDetails((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-[11px] font-bold text-slate-800 shadow-md hover:border-sky-500"
            >
              <Compass className="h-4 w-4 text-sky-600" />
              {showDetails ? "Close details" : "Tour details"}
            </button>
            {!showDetails && station === 0 && (
              <button
                onClick={handleWatchLiveFaintAlert}
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-700 px-3 py-2 text-[11px] font-bold text-white shadow-md hover:bg-sky-800"
              >
                <HeartPulse className="h-4 w-4" />
                Watch Live Faint Alert
              </button>
            )}
          </div>
        )}
        {/* Bottom-Left Hero Story Card + Streamlined 5-Step Storyboard Tour Bar (Fades out cleanly before entrance zoom) */}
        <div
          className={`absolute bottom-3 left-14 z-30 w-[calc(100%-4rem)] max-w-[400px] flex-col gap-2.5 transition-opacity duration-200 sm:bottom-5 sm:left-16 lg:max-w-[440px] ${
            selected && !inScrollZoom ? "hidden" : "flex"
          } ${inScrollZoom ? "pointer-events-none opacity-0" : "opacity-100"}`}
        >
          <AnimatePresence mode="wait">
            {showDetails && (
              <motion.div
                key={station}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24 }}
                className="panel max-h-[48dvh] overflow-auto p-4 shadow-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-sky-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                    {currentStation.eyebrow}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-slate-500">
                    {station + 1} / {STATIONS.length}
                  </span>
                </div>

                {autoTour && (
                  <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      key={`prog-${station}`}
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-violet-500"
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: AUTO_TOUR_MS / 1000, ease: "linear" }}
                    />
                  </div>
                )}

                <h1 className="mt-2 font-display text-xl font-bold leading-snug tracking-tight text-slate-900 sm:text-[22px]">
                  {currentStation.headline}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                  {currentStation.body}
                </p>

                {/* Compact Dynamic Live Status Pill */}
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-700">
                  <Compass className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                  <span className="truncate font-mono text-[10.5px] font-semibold">{statusPillText}</span>
                </div>

                {/* Station-Specific High-Clarity CTAs */}
                {station === 0 ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleWatchLiveFaintAlert}
                      className="btn-primary flex-1 !rounded-full !py-2.5 text-xs"
                    >
                      <HeartPulse className="h-3.5 w-3.5" />
                      <span>Watch Live Faint Alert</span>
                    </button>
                    <Link
                      href="/dashboard"
                      className="btn-ghost !rounded-full !px-4 !py-2.5 text-xs font-bold"
                    >
                      <span>Open Dashboard →</span>
                    </Link>
                  </div>
                ) : station === 4 ? (
                  <div className="mt-3 space-y-2.5">
                    {/* Inline Seat A4 Clinical State Switcher */}
                    <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                      {[
                        {
                          label: "Safe",
                          ev: "spawn_safe" as const,
                          active: seatA4?.status === "SAFE",
                          cls: "bg-emerald-600 text-white",
                        },
                        {
                          label: "Sleeping",
                          ev: "trigger_sleeping" as const,
                          active: seatA4?.status === "SLEEPING_WARNING",
                          cls: "bg-amber-500 text-white",
                        },
                        {
                          label: "Pain",
                          ev: "trigger_pain" as const,
                          active: seatA4?.status === "PAIN_DISTRESS",
                          cls: "bg-orange-600 text-white",
                        },
                        {
                          label: "Code Blue",
                          ev: "trigger_faint" as const,
                          active: seatA4?.status === "CRITICAL_FAINT",
                          cls: "bg-rose-600 text-white",
                        },
                      ].map((item) => (
                        <button
                          key={item.label}
                          onClick={() => wardEngine.triggerScenario("A4", item.ev)}
                          className={`rounded-lg py-1.5 text-[10.5px] font-bold transition-colors ${
                            item.active ? item.cls : "text-slate-600 hover:bg-white hover:text-slate-900"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Link href="/dashboard" className="btn-primary !rounded-xl !px-2.5 !py-2 text-[11px]">
                        <LayoutDashboard className="h-3.5 w-3.5" />
                        <span>Dashboard</span>
                      </Link>
                      <Link href="/analytics" className="btn-ghost !rounded-xl !px-2.5 !py-2 text-[11px]">
                        <BarChart3 className="h-3.5 w-3.5 text-violet-600" />
                        <span>Analytics</span>
                      </Link>
                      <Link href="/nurse" className="btn-ghost !rounded-xl !px-2.5 !py-2 text-[11px]">
                        <Smartphone className="h-3.5 w-3.5 text-rose-600" />
                        <span>Nurse</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link href="/dashboard" className="btn-primary flex-1 !rounded-full !py-2.5 text-xs">
                      <span>Open Dashboard</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      onClick={() => goStation((station + 1) % STATIONS.length)}
                      className="btn-ghost !rounded-full !px-4 !py-2.5 text-xs"
                    >
                      Next Step →
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Streamlined 5-Step Storyboard Tour Bar */}
          <div
            role="tablist"
            aria-label="5-Step Hospital AI Storyboard"
            className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-lg"
          >
            {STATIONS.map((s) => {
              const Icon = s.icon;
              const active = station === s.id;
              const labelBody = s.stepLabel.replace(/^\d+\.\s*/, "");
              return (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => goStation(s.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-2 text-center transition-all active:scale-95 ${
                    active
                      ? "bg-sky-600 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`font-mono text-[9px] font-extrabold ${active ? "text-sky-100" : "text-sky-600"}`}
                    >
                      {s.id + 1}
                    </span>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[9.5px] font-bold leading-tight">{labelBody}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom-Center Scroll Prompt -> Glide smoothly inside the Hospital or jump to AI Vision Guide */}
        <a
          href="#how-it-works"
          className="absolute bottom-5 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-2 text-[11px] font-semibold text-slate-700 shadow-md hover:border-sky-400 hover:text-sky-700 xl:inline-flex"
        >
          <span>{inScrollZoom ? "Skip to AI Vision Guide" : "Scroll to Enter Hospital"}</span>
          <ArrowDown className="h-3.5 w-3.5 text-sky-600" />
        </a>

        {/* Progressive Disclosure: Bottom-Right Camera Controls (Hidden during scroll zoom so controls never conflict) */}
        <div
          className={`absolute right-3 z-30 flex items-center gap-2 transition-opacity duration-200 lg:bottom-5 lg:right-5 max-lg:top-16 ${
            inScrollZoom || !!selected || (showDetails && !hudUnlocked)
              ? "pointer-events-none opacity-0"
              : "opacity-100"
          }`}
        >
          {!webglOk ? null : !hudUnlocked ? (
            <button
              onClick={() => {
                setHudUnlocked(true);
                setRoofOverride(true);
                setOrbitEnabled(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/94 px-3.5 py-2 text-[11px] font-semibold text-slate-700 shadow-md transition-colors hover:border-sky-400 hover:text-sky-700"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-600" />
              <span>Interactive Controls</span>
            </button>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2"
            >
              <button
                onClick={() => {
                  setOrbitEnabled(false);
                  setRoofOverride(null);
                  setAutoTour((v) => !v);
                }}
                title={autoTour ? "Pause Guided Tour" : "Play Guided Tour"}
                className={`grid h-10 w-10 place-items-center rounded-full border shadow-md transition-all active:scale-95 ${
                  autoTour
                    ? "border-sky-600 bg-sky-600 text-white"
                    : "border-slate-200 bg-white/95 text-slate-700 hover:border-sky-400"
                }`}
              >
                {autoTour ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                onClick={() => {
                  setAutoTour(false);
                  setRoofOverride(orbitEnabled ? null : true);
                  setOrbitEnabled((v) => !v);
                }}
                title={orbitEnabled ? "Return to Guided View" : "Drag to Rotate 3D View"}
                className={`grid h-10 w-10 place-items-center rounded-full border shadow-md transition-all active:scale-95 ${
                  orbitEnabled
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-slate-200 bg-white/95 text-slate-700 hover:border-sky-400"
                }`}
              >
                <Orbit className="h-4 w-4" />
              </button>
              <button
                onClick={() => setRoofOverride(!roofOpen)}
                title={roofOpen ? "Show Exterior Roof" : "Cutaway Interior View"}
                className={`grid h-10 w-10 place-items-center rounded-full border shadow-md transition-all active:scale-95 ${
                  roofOpen
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white/95 text-slate-700 hover:border-sky-400"
                }`}
              >
                <Layers className="h-4 w-4" />
              </button>
              <button
                onClick={() => setMeshOverride(!aiMesh)}
                title={aiMesh ? "Hide AI Skeleton Mesh" : "Show AI Skeleton Mesh"}
                className={`grid h-10 w-10 place-items-center rounded-full border shadow-md transition-all active:scale-95 ${
                  aiMesh
                    ? "border-cyan-400 bg-cyan-50 text-cyan-700"
                    : "border-slate-200 bg-white/95 text-slate-700 hover:border-sky-400"
                }`}
              >
                <Eye className="h-4 w-4" />
              </button>
              <button
                onClick={() => setLabelOverride(!showLabels)}
                title={showLabels ? "Hide 3D Callouts" : "Show 3D Callouts"}
                className={`grid h-10 w-10 place-items-center rounded-full border shadow-md transition-all active:scale-95 ${
                  showLabels
                    ? "border-sky-300 bg-sky-50 text-sky-700"
                    : "border-slate-200 bg-white/80 text-slate-400"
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
                  setLabelOverride(null);
                  setMeshOverride(null);
                  setResetTick((n) => n + 1);
                }}
                title="Reset Camera"
                className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-md hover:border-sky-400 hover:text-sky-700 active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Embedded Interactive 3D Waiting Room Scene for Mode 4 inside Command Center (/dashboard).
 * Supports full OrbitControls, clickable 3D seats, real-time cross-mode sync, and instant scenario injection.
 */
export function DashboardScene3D() {
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const seats = useWardStore((s) => s.seats);
  const guardianEnabled = isGuardianVisionEnabled();
  const guardian3DOverlayActive = useGuardianStore((s) => (guardianEnabled ? s.show3DOverlay : false));
  const emergencyEnabled = isEmergencyCommandEnabled();
  const emergencyFocusSeatId = useEmergencyStore((s) => {
    if (!emergencyEnabled) return null;
    if (s.demo.active) {
      return (
        s.demo.episodes.find((e) => e.episodeToken === s.demo.focusedEpisodeToken)?.seatId ?? null
      );
    }
    if (s.live.viewMode !== "expanded") return null;
    return (
      s.live.episodes.find((e) => e.episodeToken === s.live.focusedEpisodeToken)?.seatId ?? null
    );
  });
  const [showLabels, setShowLabels] = useState(true);
  const [aiMesh, setAiMesh] = useState(true);
  const [roofOpen, setRoofOpen] = useState(true);
  const [webglOk, setWebglOk] = useState<boolean | null>(null);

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
          <span className="chip border border-violet-200 bg-violet-50 text-violet-700">
            <Orbit className="h-3 w-3" />
            Drag to Rotate · Scroll to Zoom · Click Seat
          </span>
          <span className="font-mono text-xs text-slate-600">
            Selected seat: <strong className="text-slate-900">{focused.label}</strong>{" "}
            <span style={{ color: meta.hex }}>({meta.shortLabel})</span>
          </span>
          {emergencyFocusSeatId && emergencyFocusSeatId !== selectedSeatId && (
            <span className="chip border border-rose-200 bg-rose-50 font-mono text-rose-800">
              Command focus: Seat {emergencyFocusSeatId}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button onClick={() => setAiMesh((v) => !v)} className="btn-ghost !px-2.5 !py-1 !text-[11px]">
            <Activity className="h-3.5 w-3.5 text-cyan-600" />
            {aiMesh ? "AI Mesh On" : "AI Mesh Off"}
          </button>
          <button onClick={() => setRoofOpen((v) => !v)} className="btn-ghost !px-2.5 !py-1 !text-[11px]">
            <Layers className="h-3.5 w-3.5 text-sky-600" />
            {roofOpen ? "Show Exterior" : "Cutaway View"}
          </button>
          <button onClick={() => setShowLabels((v) => !v)} className="btn-ghost !px-2.5 !py-1 !text-[11px]">
            <Eye className="h-3.5 w-3.5 text-emerald-600" />
            {showLabels ? "Labels On" : "Labels Off"}
          </button>
        </div>
      </div>

      {/* Interactive 3D Stage */}
      <div className="relative h-[470px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#DDE8F2] shadow-inner sm:h-[520px]">
        {webglOk === null ? null : webglOk ? (
          <WebGLErrorBoundary fallback={<NeonIsometricFallback roofOpen onSelect={selectSeat} />}>
            <HospitalDiorama
              roofOpen={roofOpen}
              showLabels={showLabels}
              focusSeatId={selectedSeatId}
              onSelectSeat={(id) => selectSeat(id)}
              orbitEnabled={true}
              enableZoom={true}
              active={true}
              minimalMode={false}
              aiMeshOverride={aiMesh}
              enableGuardianOverlay={guardianEnabled}
              enableEmergencyOverlay={emergencyEnabled}
            />
          </WebGLErrorBoundary>
        ) : (
          <NeonIsometricFallback roofOpen onSelect={selectSeat} />
        )}

        {/* Top-Left Legend Overlay */}
        <div className="pointer-events-none absolute left-3 top-3 z-20">
          <StatusLegend />
        </div>

        {/* Persistent Simulation Marker when Guardian 3D Coverage Overlay is Active */}
        {guardianEnabled && guardian3DOverlayActive && (
          <div className="pointer-events-none absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-white/95 px-2.5 py-1 font-mono text-[10px] font-bold text-teal-800 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
            SIMULATION · Virtual coverage overlay
          </div>
        )}

        {/* Bottom-Left Quick Scenario Injector for Clicked 3D Seat */}
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-md">
          <div className="flex items-center gap-2 font-mono">
            <Activity className="h-3.5 w-3.5 text-sky-600" />
            <span className="font-bold text-slate-900">{focused.label}</span>
            <span className="text-slate-600">
              EAR <b className="text-sky-700">{focused.metrics.ear.toFixed(2)}</b> · Tilt{" "}
              <b className="text-slate-900">{focused.metrics.headTiltDeg.toFixed(1)}°</b> · Pain{" "}
              <b className="text-orange-600">{focused.metrics.painScore}%</b>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "spawn_safe")}
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Safe
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "trigger_sleeping")}
              className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-100"
            >
              Sleeping
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "trigger_pain")}
              className="rounded-lg border border-orange-300 bg-orange-50 px-2 py-0.5 font-semibold text-orange-800 hover:bg-orange-100"
            >
              Pain Alert
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "trigger_faint")}
              className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-700 hover:bg-rose-100"
            >
              Code Blue
            </button>
            <button
              onClick={() => wardEngine.triggerScenario(focused.id, "dispatch_nurse")}
              className="rounded-lg border border-violet-300 bg-violet-50 px-2 py-0.5 font-bold text-violet-800 hover:bg-violet-100"
            >
              Dispatch Nurse
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
