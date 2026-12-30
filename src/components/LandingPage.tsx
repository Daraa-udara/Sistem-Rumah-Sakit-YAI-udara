"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Cpu,
  EyeOff,
  FileCheck2,
  KeyRound,
  LayoutDashboard,
  Lock,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import DioramaClientWrapper from "@/components/three/DioramaClientWrapper";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import { useAuth } from "@/components/AuthProvider";
import { summarizeSafetyImpact } from "@/lib/clinicalMath";

const LandingMathShowcase = dynamic(
  () => import("@/components/MathInspector").then((m) => ({ default: m.LandingMathShowcase })),
  { ssr: false },
);

const ClinicalScrollGuide = dynamic(
  () => import("@/components/three/ClinicalScrollGuide"),
  {
    ssr: false,
    loading: () => (
      <section
        id="how-it-works"
        className="grid h-screen w-full place-items-center border-y border-slate-200 bg-[#F4F8FC]"
      >
        <div className="rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-xs font-semibold text-slate-600 shadow-xs">
          Preparing AI Vision Guide…
        </div>
      </section>
    ),
  },
);

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const CHAPTERS = [
  { id: "tour", label: "3D Tour" },
  { id: "how-it-works", label: "AI Vision Guide" },
  { id: "capabilities", label: "Specs" },
  { id: "impact", label: "Impact" },
  { id: "privacy", label: "Privacy" },
  { id: "access", label: "Access" },
];

const CLINICAL_STATES = [
  { name: "SAFE", hex: "#059669", desc: "EAR ≥ 0.18 · Upright · Phone Guard OK" },
  { name: "SLEEPING", hex: "#D97706", desc: "Eyes closed ≥ 5m (5s Demo) · Check-In" },
  { name: "PAIN ALERT", hex: "#EA580C", desc: "Grimace ≥ 62% or Chest/Head Clutch" },
  { name: "CODE BLUE", hex: "#E11D48", desc: "Eyes closed + Tilt ≥ 28° for ≥ 2s" },
  { name: "DISPATCHED", hex: "#7C3AED", desc: "Nurse rushing patient → Doctor Bay" },
];

const WORKSPACE_MODULES = [
  {
    icon: LayoutDashboard,
    route: "/dashboard",
    title: "Frontdesk Command Center",
    desc: "Switch live across 2D Simulation, Demo Hospital CCTV, Live Camera, and Interactive 3D Waiting Room with real-time biometric telemetry & Gemini HITL.",
  },
  {
    icon: BarChart3,
    route: "/analytics",
    title: "Clinical Response Analytics",
    desc: "Interactive clinical charts comparing Manual vs. WatchGuard AI detection latency, Code Blue SLA compliance, and cumulative nurse triage minutes saved.",
  },
  {
    icon: Smartphone,
    route: "/nurse",
    title: "Mobile Nurse Station Queue",
    desc: "Zone-filtered bedside triage queue prioritizing Code Blue fainting, Acute Pain escalations, and Sleeping Wellness Checks with 1-tap completion.",
  },
];

const PRIVACY_PILLARS = [
  {
    icon: EyeOff,
    title: "Zero-Video Privacy Wireframe",
    desc: "Toggle one switch to replace raw video with a clean clinical blueprint grid showing ONLY biometric mesh and skeletal posture vectors.",
  },
  {
    icon: ShieldCheck,
    title: "No Biometric Identity Stored",
    desc: "Zero facial recognition or video cloud upload. Only compact ~450-byte anonymous telemetry JSON (EAR, Tilt °, Pain %) syncs to Frontdesk.",
  },
  {
    icon: FileCheck2,
    title: "FNV-1a Clinical Audit Chain",
    desc: "Every Code Blue trigger, nurse dispatch, wellness check, and threshold adjustment is hash-chained in an immutable clinical audit trail.",
  },
  {
    icon: KeyRound,
    title: "Firebase Auth & Demo Ready",
    desc: "Supports hospital Google Sign-In via Firebase Authentication alongside zero-friction instant demo access for live competition judging.",
  },
];

export default function LandingPage() {
  const { authenticated, user, signInDemo } = useAuth();
  const [seatCount, setSeatCount] = useState(16);
  const [dailyPatients, setDailyPatients] = useState(240);
  const [activeChapter, setActiveChapter] = useState("tour");
  const [showRail, setShowRail] = useState(false);

  const impactRef = useRef<HTMLElement>(null);
  const progressBeamRef = useRef<HTMLDivElement>(null);

  // Zero-reflow passive scroll listener for top progress hairline & rail visibility (caches maxScroll!)
  useEffect(() => {
    let raf = 0;
    let maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const measure = () => {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    const update = () => {
      raf = 0;
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      if (progressBeamRef.current) {
        progressBeamRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      const next = ratio > 0.06;
      setShowRail((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      onScroll();
    };
    update();
    const ro = new ResizeObserver(measure);
    ro.observe(document.documentElement);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    const els = CHAPTERS.map((c) => document.getElementById(c.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveChapter(entry.target.id);
          }
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const impact = useMemo(
    () => summarizeSafetyImpact({ seats: seatCount, dailyPatients }),
    [seatCount, dailyPatients],
  );

  const aiBarPct = Math.max(
    4,
    Math.min(18, Math.round((impact.avgAiLatencySec / Math.max(1, impact.avgManualLatencySec)) * 100)),
  );

  const inDarkScrollGuide = activeChapter === "how-it-works";

  return (
    <div className="relative bg-[#F1F5F9] text-slate-900">
      {/* Top GPU-Accelerated Scroll Progress Beam (hidden during ClinicalScrollGuide to avoid double progress rails) */}
      <div
        ref={progressBeamRef}
        aria-hidden="true"
        style={{ transform: "scaleX(0)", opacity: inDarkScrollGuide ? 0 : 1 }}
        className="pointer-events-none fixed left-0 right-0 top-14 z-40 h-[3px] origin-left bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500 transition-opacity duration-200 will-change-transform"
      />

      {/* Floating Minimal Section Chapter Rail (2xl+ screens only, hidden during scroll guide) */}
      <motion.nav
        aria-label="Landing page sections"
        initial={false}
        animate={{
          opacity: showRail && !inDarkScrollGuide ? 1 : 0,
          x: showRail && !inDarkScrollGuide ? 0 : 24,
          pointerEvents: showRail && !inDarkScrollGuide ? "auto" : "none",
        }}
        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
        className="fixed right-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-lg 2xl:flex"
      >
        {CHAPTERS.map((ch) => {
          const active = activeChapter === ch.id;
          return (
            <a
              key={ch.id}
              href={`#${ch.id}`}
              aria-label={ch.label}
              title={ch.label}
              className={`group relative flex items-center justify-end gap-2 rounded-xl px-2.5 py-1.5 text-[10.5px] font-semibold transition-colors ${
                active ? "text-sky-700" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="chapter-pill"
                  transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-sky-50 ring-1 ring-sky-200"
                />
              )}
              <span className="relative">{ch.label}</span>
              <span
                className={`relative h-1.5 w-1.5 rounded-full transition-all duration-200 ${
                  active ? "scale-125 bg-sky-600" : "bg-slate-300 group-hover:bg-slate-600"
                }`}
              />
            </a>
          );
        })}
      </motion.nav>

      {/* 1. Interactive Bright 3D Hospital Waiting Room Digital Twin Tour */}
      <DioramaClientWrapper />

      {/* 2. 6-Chapter Obsidian Clinical Blueprint Scroll-Driven Guided Animation */}
      <ClinicalScrollGuide />

      {/* 3. Condensed Clinical Architecture Specs, 5-State FSM & Synchronized Workspace Modules */}
      <section
        id="capabilities"
        style={{ contentVisibility: "auto", containIntrinsicSize: "1px 780px", contain: "layout paint" }}
        className="neon-cyber-grid scroll-mt-16 border-b border-slate-200 bg-[#F1F5F9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-700">
                <Cpu className="h-3.5 w-3.5" />
                Clinical System Specs &amp; Architecture
              </span>
              <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Built for real hospital throughput—zero video cloud egress.
              </h2>
            </motion.div>
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
              className="text-sm leading-relaxed text-slate-600"
            >
              MediaPipe FaceLandmarker + PoseLandmarker initialize strictly inside the Command Center
              camera modes so the landing experience stays instant while bedside triage syncs over{" "}
              <span className="font-semibold text-slate-800">
                BroadcastChannel (instant local) + Firebase RTDB (1.5s cloud sync)
              </span>
              .
            </motion.p>
          </div>

          {/* 4-Card Technical Spec Strip */}
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: "Video Egress",
                value: "0 Bytes",
                sub: "100% browser edge landmarks",
                cls: "text-emerald-700",
                bar: "bg-emerald-500",
              },
              {
                label: "Syncope Trigger",
                value: "2.0 sec",
                sub: "EAR < 0.18 + Tilt ≥ 28°",
                cls: "text-rose-600",
                bar: "bg-rose-500",
              },
              {
                label: "HUD Frame Rate",
                value: "60 FPS",
                sub: "Decoupled rAF canvas",
                cls: "text-sky-700",
                bar: "bg-sky-500",
              },
              {
                label: "Cloud Sync",
                value: "Instant local / 1.5s RTDB",
                sub: "BroadcastChannel + Firebase RTDB",
                cls: "text-violet-700 !text-lg sm:!text-xl leading-tight",
                bar: "bg-violet-500",
              },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 18, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.42, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                whileHover={{ y: -3, transition: { duration: 0.16 } }}
                className="panel relative overflow-hidden p-4"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 top-0 h-[3px] ${item.bar}`}
                />
                <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-slate-500">
                  {item.label}
                </div>
                <div className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${item.cls}`}>
                  {item.value}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{item.sub}</div>
              </motion.div>
            ))}
          </div>

          {/* Compact 5-State Patient-Safety Finite State Machine */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.48, ease: EASE_OUT_EXPO }}
            className="panel mt-6 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-sky-600" />
                <span className="font-display text-sm font-bold text-slate-900">
                  Real-Time Patient-Safety State Machine
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Phone-Lookdown Guard · 5m/5s Time-Warp · Instant 2s Faint Escalation
              </span>
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {CLINICAL_STATES.map((st) => (
                <div
                  key={st.name}
                  className="rounded-xl border bg-slate-50 p-3"
                  style={{ borderColor: `${st.hex}45` }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        st.name === "CODE BLUE" ? "animate-pulse" : ""
                      }`}
                      style={{ backgroundColor: st.hex }}
                    />
                    <span className="font-mono text-[11px] font-bold text-slate-900">{st.name}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{st.desc}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Deterministic KaTeX Clinical Vision Equations Showcase */}
          <LandingMathShowcase />

          {/* 3 Synchronized Operational Modules */}
          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Synchronized Multi-Mode Clinical Workspace
                </h3>
                <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                  Jump directly into any synchronized operational view—all 4 modes work out of the box.
                </p>
              </div>
              <Link href="/dashboard" className="btn-primary !px-4 !py-2.5 text-xs">
                <span>Launch Command Center</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {WORKSPACE_MODULES.map(({ icon: Icon, route, title, desc }, idx) => (
                <motion.div
                  key={route}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4, transition: { duration: 0.16 } }}
                >
                  <Link
                    href={route}
                    className="panel group flex h-full flex-col justify-between p-5 transition-colors hover:border-sky-300"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600 transition-colors group-hover:bg-sky-100">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700">
                          {route}
                        </span>
                      </div>
                      <h4 className="mt-3.5 font-display text-base font-bold text-slate-900">{title}</h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
                    </div>
                    <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-sky-700">
                      <span>Open module</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive Patient-Safety & Nurse Response Impact Calculator (Dual-Depth Parallax) */}
      <section
        id="impact"
        ref={impactRef}
        className="scroll-mt-16 border-b border-slate-200 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5" />
                Clinical Safety &amp; Response Model
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Quantify your waiting room’s emergency response speed-up.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Adjust waiting room seating capacity and daily patient volume. Compares manual
                visual frontdesk checks ({impact.avgManualLatencySec}s avg lag) against AegisMed
                Edge-AI ({impact.avgAiLatencySec}s end-to-end: 2.0s trigger + instant alert).
              </p>

              <div className="panel mt-7 space-y-5 p-5">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <label htmlFor="impact-seats" className="text-slate-700">
                      Monitored Waiting Seats
                    </label>
                    <span className="font-mono text-sm font-bold tabular-nums text-sky-700">
                      {seatCount} seats
                    </span>
                  </div>
                  <input
                    id="impact-seats"
                    type="range"
                    min={8}
                    max={48}
                    step={4}
                    value={seatCount}
                    onChange={(e) => setSeatCount(Number(e.target.value))}
                    className="neon-slider mt-2.5 w-full"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <label htmlFor="impact-patients" className="text-slate-700">
                      Daily Outpatient / ER Waiting Volume
                    </label>
                    <span className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                      {dailyPatients} patients/day
                    </span>
                  </div>
                  <input
                    id="impact-patients"
                    type="range"
                    min={60}
                    max={600}
                    step={20}
                    value={dailyPatients}
                    onChange={(e) => setDailyPatients(Number(e.target.value))}
                    className="neon-slider mt-2.5 w-full"
                  />
                </div>
              </div>
            </motion.div>

            {/* Right KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              <motion.div
                initial={{ opacity: 0, y: 22, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                className="panel border-sky-200 bg-sky-50/40 p-6 sm:col-span-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.12em] text-sky-700">
                    Emergency Detection Acceleration
                  </span>
                  <span className="chip border border-rose-200 bg-rose-50 text-rose-700">
                    <Zap className="h-3 w-3" />
                    Code Blue Ready
                  </span>
                </div>
                <div className="mt-3 font-display text-4xl font-bold tracking-tight tabular-nums text-sky-700 sm:text-5xl">
                  {impact.speedMultiplier}× Faster Detection
                </div>
                <div className="mt-2 font-mono text-xs tabular-nums text-slate-600">
                  {impact.avgManualLatencySec}s manual observation → {impact.avgAiLatencySec}s end-to-end (2.0s trigger + instant alert)
                </div>

                {/* Animated Comparative Latency Bars */}
                <div className="mt-4 space-y-2 border-t border-sky-200/70 pt-3.5 text-[11px]">
                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-slate-500">
                      <span>Manual Visual Checks</span>
                      <span className="tabular-nums">{impact.avgManualLatencySec}s</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200/80">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        whileInView={{ scaleX: 1 }}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={{ duration: 0.85, ease: EASE_OUT_EXPO }}
                        className="h-full w-full origin-left rounded-full bg-slate-400"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between font-mono font-semibold text-sky-700">
                      <span>WatchGuard Edge-AI (2.0s trigger + instant alert)</span>
                      <span className="tabular-nums">{impact.avgAiLatencySec}s</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-sky-100">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        whileInView={{ scaleX: 1 }}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={{ duration: 0.65, delay: 0.15, ease: EASE_OUT_EXPO }}
                        style={{ width: `${aiBarPct}%` }}
                        className="h-full origin-left rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT_EXPO }}
                className="panel p-5"
              >
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Code Blue SLA Compliance
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold tabular-nums text-emerald-700">
                    {impact.avgAiSlaPct}%
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    vs {impact.avgManualSlaPct}% manual
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Instant alerts keep rapid-response arrival inside the 30-second clinical SLA.
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: 0.14, ease: EASE_OUT_EXPO }}
                className="panel p-5"
              >
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Critical Events Caught Early
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold tabular-nums text-violet-700">
                    +{impact.criticalEventsCaughtMonthly}
                  </span>
                  <span className="font-mono text-xs text-slate-500">/ month</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Reclaims ~{impact.nurseMinsSavedPerDay} nurse triage minutes per shift.
                </p>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Zero-Video Privacy & Governance */}
      <section
        id="privacy"
        style={{ contentVisibility: "auto", containIntrinsicSize: "1px 540px" }}
        className="scroll-mt-16 border-b border-slate-200 bg-[#F1F5F9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="max-w-2xl"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
              <Lock className="h-3.5 w-3.5" />
              Zero-Video Privacy &amp; Clinical Governance
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Patient dignity and HIPAA privacy built into every frame.
            </h2>
          </motion.div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PRIVACY_PILLARS.map(({ icon: Icon, title, desc }, idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 22, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: idx * 0.07, ease: EASE_OUT_EXPO }}
                whileHover={{ y: -4, transition: { duration: 0.16 } }}
                className="panel group relative overflow-hidden p-5"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 top-0 h-[3px] origin-left scale-x-0 bg-emerald-500 transition-transform duration-300 group-hover:scale-x-100"
                />
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 transition-colors group-hover:bg-emerald-100">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Portal Access CTA */}
      <section
        id="access"
        style={{ contentVisibility: "auto", containIntrinsicSize: "1px 420px" }}
        className="scroll-mt-16 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="panel relative overflow-hidden border-sky-200 bg-sky-50/40 p-8 sm:p-12"
          >
            <motion.span
              aria-hidden="true"
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.9, ease: EASE_OUT_EXPO }}
              className="absolute left-0 right-0 top-0 h-[3px] origin-left bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500"
            />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Hospital Triage Command Access
                </span>
                <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                  Ready to monitor your hospital waiting room with WatchGuard AI?
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  Test all 4 synchronized modes immediately: 2D Surge Simulation, real pre-recorded
                  Hospital CCTV clips, Live Webcam with Zero-Video Wireframe, and the 3D Waiting
                  Room Digital Twin.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-md">
                {authenticated && user ? (
                  <div className="space-y-4">
                    <div className="text-sm font-bold text-slate-900">{user.name}</div>
                    <div className="text-xs text-slate-500">{user.email}</div>
                    <Link href="/dashboard" className="btn-primary w-full !py-3 text-sm">
                      <LayoutDashboard className="h-4 w-4" />
                      Enter Clinical Command Center
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-slate-900">Clinician Portal Sign-In</div>
                    <GoogleSignInButton
                      callbackUrl="/dashboard"
                      label="Continue with Google"
                      className="w-full"
                    />
                    <button
                      type="button"
                      onClick={() => void signInDemo("/dashboard")}
                      className="btn-emerald w-full !py-2.5 text-xs"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Instant Judge Demo Access (No Login Needed)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-[#F8FAFC] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2 font-display font-bold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-600">
              <Activity className="h-3.5 w-3.5" />
            </span>
            Watch<span className="text-sky-600">Guard</span> Hospital AI
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#tour" className="hover:text-sky-700">3D Tour</a>
            <a href="#how-it-works" className="hover:text-sky-700">AI Vision Guide</a>
            <a href="#capabilities" className="hover:text-sky-700">Specs</a>
            <Link href="/dashboard" className="font-semibold text-sky-700">Command Center</Link>
          </div>
          <div className="font-mono text-[11px] text-slate-500">
            MediaPipe Edge CV · 3D Digital Twin · Zero-Video Privacy
          </div>
        </div>
      </footer>
    </div>
  );
}
