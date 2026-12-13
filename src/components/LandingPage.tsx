"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  EyeOff,
  FileCheck2,
  HeartPulse,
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
import { CLINICAL_BASELINE, summarizeSafetyImpact } from "@/lib/clinicalMath";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const CHAPTERS = [
  { id: "tour", label: "3D Tour" },
  { id: "capabilities", label: "Capabilities" },
  { id: "how-it-works", label: "Pipeline" },
  { id: "impact", label: "Impact" },
  { id: "privacy", label: "Privacy" },
  { id: "access", label: "Access" },
];

const RIBBON_SPECS = [
  "MEDIAPIPE FACE + POSE · 60 FPS",
  "ZERO-VIDEO EDGE PRIVACY · 0 BYTES",
  "INSTANT 2.0s CODE BLUE SYNCOPE",
  "PHONE-LOOKDOWN FALSE-ALARM GUARD",
  "GEMINI 2.5 FLASH SBAR COPILOT",
  "FIREBASE RTDB + BROADCAST SYNC",
  "3D WAITING ROOM DIGITAL TWIN",
];

const CORE_PILLARS = [
  {
    eyebrow: "01 · MediaPipe Clinical Edge Vision",
    title: "Every waiting seat gains a 60 FPS safety sentinel",
    desc: "MediaPipe FaceLandmarker (with Blendshapes) and PoseLandmarker run 100% locally in the browser to monitor blink cadence (EAR), lateral head roll, torso slump, pain grimaces, and chest clutching.",
    icon: Camera,
    accent: "text-sky-600",
    barColor: "bg-sky-500",
    points: [
      "Phone-Lookdown Anti-False-Positive Filter keeps normal browsing SAFE",
      "Judge Time-Warp toggle: Real Hospital 5m (300s) vs. Judge Demo 5s",
      "4 Synchronized Modes: 2D Sim, Demo CCTV, Live Camera & 3D Twin",
    ],
  },
  {
    eyebrow: "02 · Instant Code Blue & Pain Triage",
    title: "Detect silent fainting in 2 seconds—not 5 minutes",
    desc: "When closed eyes (EAR < 0.18) combine with a sudden head slump (≥ 28°) for ≥ 2 seconds, AegisMed fires a Code Blue alert, Web Audio siren, and bilingual EN/ID Voice PA.",
    icon: HeartPulse,
    accent: "text-rose-600",
    barColor: "bg-rose-500",
    points: [
      "4-tier clinical acuity: SAFE, SLEEPING, PAIN DISTRESS & CODE BLUE",
      "Zero-Video Privacy Blueprint Wireframe masks patient identity on-screen",
      "Clear 3D floor pathways guide rapid transfers to the Doctor Door",
    ],
  },
  {
    eyebrow: "03 · Gemini Flash HITL Nurse Copilot",
    title: "AI drafts SBAR handoffs. Nurses command care.",
    desc: "Gemini 2.5 Flash synthesizes live biometric readings into structured SBAR Clinical Handoff Reports and queues priority nurse dispatches behind one-tap Frontdesk verification.",
    icon: Bot,
    accent: "text-violet-600",
    barColor: "bg-violet-500",
    points: [
      "Automatic fallback clinical rule engine works with zero API keys",
      "Firebase RTDB (0ms status push / 1.5s heartbeat) + BroadcastChannel",
      "Tamper-evident FNV-1a hash-chained clinical incident audit trail",
    ],
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Local Edge Camera Capture",
    detail:
      "Connect a webcam, mobile rear camera, pre-recorded waiting room CCTV clip, or the 2D clinical surge simulator. Raw pixels never leave the browser.",
    tag: "MediaPipe · GPU/WASM",
    dot: "bg-sky-500",
  },
  {
    step: "02",
    title: "Biometric Clinical Analyzer",
    detail:
      "Computes Eye Aspect Ratio (EAR), cervical head roll angle, torso slump ratio, facial pain blendshapes, and ambient luminance at 60 FPS.",
    tag: "EAR · Tilt · Grimace",
    dot: "bg-cyan-500",
  },
  {
    step: "03",
    title: "Gemini Flash Triage & SBAR",
    detail:
      "Ranks acute emergencies across Seats A1–B4, drafts ESI-1/ESI-2 nurse dispatches, and generates instant SBAR physician handoff briefings.",
    tag: "Gemini 2.5 Flash · HITL",
    dot: "bg-violet-500",
  },
  {
    step: "04",
    title: "Multi-Device Nurse Dispatch",
    detail:
      "Synchronizes Frontdesk Command Center, 3D Digital Twin, Analytics, and Mobile Nurse Station over Firebase RTDB and BroadcastChannel.",
    tag: "Firebase RTDB · Zustand",
    dot: "bg-emerald-500",
  },
];

const CLINICAL_STATES = [
  { name: "SAFE", hex: "#059669", desc: "EAR ≥ 0.18 · Upright · Phone Guard OK" },
  { name: "SLEEPING", hex: "#D97706", desc: "Eyes closed ≥ 5m (5s Demo) · Check-In" },
  { name: "PAIN DISTRESS", hex: "#EA580C", desc: "Grimace ≥ 62% or Chest/Head Clutch" },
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
    desc: "Interactive clinical charts comparing Manual vs. AegisMed AI detection latency, Code Blue SLA compliance, and cumulative nurse triage minutes saved.",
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

  const ribbonRef = useRef<HTMLDivElement>(null);
  const pipelineRef = useRef<HTMLDivElement>(null);
  const impactRef = useRef<HTMLElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);

  // 1. Global smooth top scroll-progress hairline
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const next = v > 0.08;
    setShowRail((prev) => (prev === next ? prev : next));
  });

  // Track active section cleanly via IntersectionObserver for the floating chapter rail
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

  // 2. Scroll-scrubbed horizontal telemetry ribbon below 3D Hero
  const { scrollYProgress: ribbonProgress } = useScroll({
    target: ribbonRef,
    offset: ["start end", "end start"],
  });
  const ribbonX = useTransform(ribbonProgress, [0, 1], [90, -180]);

  // 3. Scroll-scrubbed animated pipeline conduit line (Step 01 -> Step 04)
  const { scrollYProgress: pipelineProgress } = useScroll({
    target: pipelineRef,
    offset: ["start 0.85", "center 0.45"],
  });
  const pipelineBeam = useSpring(pipelineProgress, {
    stiffness: 150,
    damping: 26,
    restDelta: 0.001,
  });

  // 4. Dual-depth parallax on Impact section right KPI stack
  const { scrollYProgress: impactProgress } = useScroll({
    target: impactRef,
    offset: ["start end", "end start"],
  });
  const impactParallaxY = useSpring(
    useTransform(impactProgress, [0, 1], [34, -26]),
    { stiffness: 120, damping: 24 },
  );

  // 5. Cinematic scroll-linked scale-up on Portal Access CTA card
  const { scrollYProgress: ctaProgress } = useScroll({
    target: ctaRef,
    offset: ["start 0.94", "center 0.65"],
  });
  const ctaScale = useSpring(useTransform(ctaProgress, [0, 1], [0.94, 1]), {
    stiffness: 160,
    damping: 26,
  });
  const ctaOpacity = useTransform(ctaProgress, [0, 0.7], [0.65, 1]);

  const impact = useMemo(
    () => summarizeSafetyImpact({ seats: seatCount, dailyPatients }),
    [seatCount, dailyPatients],
  );

  const aiBarPct = Math.max(
    4,
    Math.min(18, Math.round((impact.avgAiLatencySec / Math.max(1, impact.avgManualLatencySec)) * 100)),
  );

  return (
    <div className="relative bg-[#F1F5F9] text-slate-900">
      {/* Top GPU-Accelerated Scroll Progress Beam */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress }}
        className="pointer-events-none fixed left-0 right-0 top-14 z-40 h-[3px] origin-left bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500 shadow-[0_1px_8px_rgba(2,132,199,0.45)]"
      />

      {/* Floating Minimal Section Chapter Rail (Compact dot rail on xl/1440px, labeled on 2xl+) */}
      <motion.nav
        aria-label="Landing page sections"
        initial={false}
        animate={{
          opacity: showRail ? 1 : 0,
          x: showRail ? 0 : 24,
          pointerEvents: showRail ? "auto" : "none",
        }}
        transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        className="fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1.5 rounded-full border border-slate-200/90 bg-white/92 p-1.5 shadow-lg backdrop-blur-md xl:flex 2xl:right-5 2xl:rounded-2xl 2xl:p-2"
      >
        {CHAPTERS.map((ch) => {
          const active = activeChapter === ch.id;
          return (
            <a
              key={ch.id}
              href={`#${ch.id}`}
              aria-label={ch.label}
              title={ch.label}
              className={`group relative flex items-center justify-center rounded-full p-1.5 text-[10.5px] font-semibold transition-colors 2xl:justify-end 2xl:gap-2 2xl:rounded-xl 2xl:px-2.5 2xl:py-1.5 ${
                active ? "text-sky-700" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="chapter-pill"
                  transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-full bg-sky-50 ring-1 ring-sky-200 2xl:rounded-xl"
                />
              )}
              <span className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-lg border border-slate-200 bg-white/95 px-2 py-0.5 text-[10.5px] font-semibold text-slate-800 shadow-md group-hover:block 2xl:hidden">
                {ch.label}
              </span>
              <span className="relative hidden 2xl:inline">{ch.label}</span>
              <span
                className={`relative rounded-full transition-all duration-200 ${
                  active
                    ? "h-4 w-1.5 bg-sky-600 2xl:h-1.5 2xl:w-1.5 2xl:scale-125"
                    : "h-1.5 w-1.5 bg-slate-300 group-hover:bg-slate-600"
                }`}
              />
            </a>
          );
        })}
      </motion.nav>

      {/* 1. Interactive Bright 3D Hospital Waiting Room Architectural Tour */}
      <DioramaClientWrapper />

      {/* Scroll-Scrubbed Clinical Telemetry Ribbon bridging 3D Hero -> Capabilities */}
      <div
        ref={ribbonRef}
        aria-hidden="true"
        className="relative overflow-hidden border-b border-slate-200 bg-slate-900 py-3 text-slate-200"
      >
        <motion.div
          style={{ x: ribbonX }}
          className="flex w-max items-center gap-8 whitespace-nowrap font-mono text-[11px] font-semibold tracking-[0.14em] will-change-transform"
        >
          {[...RIBBON_SPECS, ...RIBBON_SPECS].map((spec, idx) => (
            <span key={idx} className="inline-flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              <span>{spec}</span>
            </span>
          ))}
        </motion.div>
      </div>

      {/* 2. Clinical Capabilities & Architecture */}
      <section
        id="capabilities"
        className="scroll-mt-16 border-b border-slate-200 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-700">
                <Sparkles className="h-3.5 w-3.5" />
                Clinical Edge-AI Architecture
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Modern hospital waiting room safety, engineered for real patient emergencies.
              </h2>
            </motion.div>
            <motion.p
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT_EXPO }}
              className="text-sm leading-relaxed text-slate-600 sm:text-[15px]"
            >
              Crowded outpatient and ER waiting rooms leave vulnerable patients unseen between
              check-in and physician call. AegisMed monitors ocular closure, acute pain expressions,
              and syncope collapse continuously at 60 FPS so Frontdesk nurses intervene in seconds.
            </motion.p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Video Egress", value: "0 Bytes", sub: "100% browser edge CV", cls: "text-emerald-700", bar: "bg-emerald-500" },
              { label: "Syncope Trigger", value: "2.0 sec", sub: "EAR < 0.18 + Tilt ≥ 28°", cls: "text-rose-600", bar: "bg-rose-500" },
              { label: "HUD Frame Rate", value: "60 FPS", sub: "Decoupled rAF canvas", cls: "text-sky-700", bar: "bg-sky-500" },
              { label: "Cloud Sync", value: "0ms / 1.5s", sub: "RTDB + BroadcastChannel", cls: "text-violet-700", bar: "bg-violet-500" },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 22, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: idx * 0.07, ease: EASE_OUT_EXPO }}
                whileHover={{ y: -3, transition: { duration: 0.18 } }}
                className="panel relative overflow-hidden p-4"
              >
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ duration: 0.65, delay: 0.12 + idx * 0.08, ease: EASE_OUT_EXPO }}
                  className={`absolute left-0 right-0 top-0 h-[3px] origin-left ${item.bar}`}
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

          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {CORE_PILLARS.map(({ eyebrow, title, desc, icon: Icon, accent, barColor, points }, idx) => (
              <motion.article
                key={title}
                initial={{ opacity: 0, y: 32, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.52, delay: idx * 0.1, ease: EASE_OUT_EXPO }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="panel group relative flex flex-col justify-between overflow-hidden p-6"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 top-0 h-[3px] origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100 ${barColor}`}
                />
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-sky-700">
                      {eyebrow}
                    </span>
                    <motion.span
                      initial={{ scale: 0.8, rotate: -8 }}
                      whileInView={{ scale: 1, rotate: 0 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.45, delay: 0.12 + idx * 0.1, ease: EASE_OUT_EXPO }}
                      className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-slate-50 transition-colors group-hover:border-sky-200 group-hover:bg-sky-50"
                    >
                      <Icon className={`h-5 w-5 ${accent}`} />
                    </motion.span>
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-slate-900">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
                </div>

                <ul className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-700">
                  {points.map((pt, pIdx) => (
                    <motion.li
                      key={pt}
                      initial={{ opacity: 0, x: -10 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{
                        duration: 0.35,
                        delay: 0.18 + idx * 0.08 + pIdx * 0.06,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="flex items-start gap-2"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{pt}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Clinical Pipeline & 5-State Patient Safety FSM */}
      <section
        id="how-it-works"
        className="neon-cyber-grid scroll-mt-16 border-b border-slate-200 bg-[#F1F5F9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            className="max-w-2xl"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700">
              <Cpu className="h-3.5 w-3.5" />
              End-to-End Clinical Pipeline
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              From waiting room camera landmarks to bedside nurse arrival in seconds.
            </h2>
          </motion.div>

          {/* Scroll-Scrubbed Telemetry Conduit Line + 4 Choreographed Pipeline Steps */}
          <div ref={pipelineRef} className="relative mt-10">
            {/* Desktop Horizontal Scroll-Drawn Conduit Beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[12%] right-[12%] top-7 hidden h-[3px] overflow-hidden rounded-full bg-slate-200 lg:block"
            >
              <motion.div
                style={{ scaleX: pipelineBeam }}
                className="h-full w-full origin-left bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500 will-change-transform"
              />
            </div>

            <div className="relative grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {PIPELINE_STEPS.map((item, idx) => (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 30, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.48, delay: idx * 0.1, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4, transition: { duration: 0.18 } }}
                  className="panel flex flex-col justify-between p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 font-mono text-xs font-bold text-sky-700">
                        <span className={`h-2.5 w-2.5 rounded-full ${item.dot} ring-4 ring-white`} />
                        STEP {item.step}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.detail}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* 5-State Clinical Finite State Machine */}
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            className="panel mt-8 p-5 sm:p-6"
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
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {CLINICAL_STATES.map((st, idx) => (
                <motion.div
                  key={st.name}
                  initial={{ opacity: 0, y: 18, scale: 0.95 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -3, transition: { duration: 0.16 } }}
                  className="rounded-xl border bg-slate-50 p-3 shadow-2xs"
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
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* 3 Synchronized Operational Modules */}
          <div className="mt-10">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.48, ease: EASE_OUT_EXPO }}
              className="flex flex-wrap items-center justify-between gap-3"
            >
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
            </motion.div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {WORKSPACE_MODULES.map(({ icon: Icon, route, title, desc }, idx) => (
                <motion.div
                  key={route}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.48, delay: idx * 0.09, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4, transition: { duration: 0.18 } }}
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
                      <h4 className="mt-4 font-display text-base font-bold text-slate-900">{title}</h4>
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
              initial={{ opacity: 0, x: -24 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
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
                visual frontdesk checks ({CLINICAL_BASELINE.manualDetectionSec}s avg lag) against
                AegisMed Edge-AI ({CLINICAL_BASELINE.aiDetectionSec}s instant detection).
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

            {/* Right KPI Cards glide with subtle scroll-linked vertical parallax */}
            <motion.div
              style={{ y: impactParallaxY }}
              className="grid gap-4 will-change-transform sm:grid-cols-2"
            >
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.52, ease: EASE_OUT_EXPO }}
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
                  {impact.avgManualLatencySec}s manual observation → {impact.avgAiLatencySec}s with AegisMed Edge-AI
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
                      <span>AegisMed Edge-AI (60 FPS)</span>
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
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.48, delay: 0.08, ease: EASE_OUT_EXPO }}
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
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.48, delay: 0.16, ease: EASE_OUT_EXPO }}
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
            </motion.div>
          </div>
        </div>
      </section>

      {/* 5. Zero-Video Privacy & Governance */}
      <section
        id="privacy"
        className="scroll-mt-16 border-b border-slate-200 bg-[#F1F5F9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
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
                initial={{ opacity: 0, y: 28, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.48, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                whileHover={{ y: -4, transition: { duration: 0.18 } }}
                className="panel group relative overflow-hidden p-5"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 top-0 h-[3px] origin-left scale-x-0 bg-emerald-500 transition-transform duration-300 group-hover:scale-x-100"
                />
                <motion.span
                  initial={{ scale: 0.8 }}
                  whileInView={{ scale: 1 }}
                  viewport={{ once: true, amount: 0.35 }}
                  transition={{ duration: 0.4, delay: 0.1 + idx * 0.08, ease: EASE_OUT_EXPO }}
                  className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 transition-colors group-hover:bg-emerald-100"
                >
                  <Icon className="h-5 w-5" />
                </motion.span>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Portal Access CTA (Scroll-Linked Scale-Up Spotlight) */}
      <section id="access" className="scroll-mt-16 bg-white py-20 sm:py-24">
        <div ref={ctaRef} className="mx-auto max-w-[1120px] px-4 sm:px-6">
          <motion.div
            style={{ scale: ctaScale, opacity: ctaOpacity }}
            className="panel relative overflow-hidden border-sky-200 bg-sky-50/40 p-8 will-change-transform sm:p-12"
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
                  Ready to monitor your hospital waiting room with AegisMed AI?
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
            Aegis<span className="text-sky-600">Med</span> Vision AI
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#tour" className="hover:text-sky-700">3D Tour</a>
            <a href="#capabilities" className="hover:text-sky-700">Capabilities</a>
            <a href="#how-it-works" className="hover:text-sky-700">Pipeline</a>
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
