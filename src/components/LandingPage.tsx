"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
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

const CORE_PILLARS = [
  {
    eyebrow: "01 · MediaPipe Clinical Edge Vision",
    title: "Every waiting seat gains a 60 FPS safety sentinel",
    desc: "MediaPipe FaceLandmarker (with Blendshapes) and PoseLandmarker run 100% locally in the browser to monitor blink cadence (EAR), lateral head roll, torso slump, pain grimaces, and chest clutching.",
    icon: Camera,
    accent: "text-sky-600",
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
  },
  {
    step: "02",
    title: "Biometric Clinical Analyzer",
    detail:
      "Computes Eye Aspect Ratio (EAR), cervical head roll angle, torso slump ratio, facial pain blendshapes, and ambient luminance at 60 FPS.",
    tag: "EAR · Tilt · Grimace",
  },
  {
    step: "03",
    title: "Gemini Flash Triage & SBAR",
    detail:
      "Ranks acute emergencies across Seats A1–B4, drafts ESI-1/ESI-2 nurse dispatches, and generates instant SBAR physician handoff briefings.",
    tag: "Gemini 2.5 Flash · HITL",
  },
  {
    step: "04",
    title: "Multi-Device Nurse Dispatch",
    detail:
      "Synchronizes Frontdesk Command Center, 3D Digital Twin, Analytics, and Mobile Nurse Station over Firebase RTDB and BroadcastChannel.",
    tag: "Firebase RTDB · Zustand",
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

  const impact = useMemo(
    () => summarizeSafetyImpact({ seats: seatCount, dailyPatients }),
    [seatCount, dailyPatients],
  );

  return (
    <div className="bg-[#F1F5F9] text-slate-900">
      {/* 1. Interactive Bright 3D Hospital Waiting Room Architectural Tour */}
      <DioramaClientWrapper />

      {/* 2. Clinical Capabilities & Architecture */}
      <section
        id="capabilities"
        className="scroll-mt-16 border-b border-slate-200 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-700">
                <Sparkles className="h-3.5 w-3.5" />
                Clinical Edge-AI Architecture
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Modern hospital waiting room safety, engineered for real patient emergencies.
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              Crowded outpatient and ER waiting rooms leave vulnerable patients unseen between
              check-in and physician call. AegisMed monitors ocular closure, acute pain expressions,
              and syncope collapse continuously at 60 FPS so Frontdesk nurses intervene in seconds.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Video Egress", value: "0 Bytes", sub: "100% browser edge CV", cls: "text-emerald-700" },
              { label: "Syncope Trigger", value: "2.0 sec", sub: "EAR < 0.18 + Tilt ≥ 28°", cls: "text-rose-600" },
              { label: "HUD Frame Rate", value: "60 FPS", sub: "Decoupled rAF canvas", cls: "text-sky-700" },
              { label: "Cloud Sync", value: "0ms / 1.5s", sub: "RTDB + BroadcastChannel", cls: "text-violet-700" },
            ].map((item) => (
              <div key={item.label} className="panel p-4">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-slate-500">
                  {item.label}
                </div>
                <div className={`mt-1.5 font-display text-2xl font-bold ${item.cls}`}>
                  {item.value}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {CORE_PILLARS.map(({ eyebrow, title, desc, icon: Icon, accent, points }, idx) => (
              <motion.article
                key={title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="panel flex flex-col justify-between p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-sky-700">
                      {eyebrow}
                    </span>
                    <span className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-slate-50">
                      <Icon className={`h-5 w-5 ${accent}`} />
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-slate-900">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
                </div>

                <ul className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-700">
                  {points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{pt}</span>
                    </li>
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
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700">
              <Cpu className="h-3.5 w-3.5" />
              End-to-End Clinical Pipeline
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              From waiting room camera landmarks to bedside nurse arrival in seconds.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((item) => (
              <div key={item.step} className="panel flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-sky-700">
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
              </div>
            ))}
          </div>

          {/* 5-State Clinical Finite State Machine */}
          <div className="panel mt-8 p-5 sm:p-6">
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
              {CLINICAL_STATES.map((st) => (
                <div
                  key={st.name}
                  className="rounded-xl border bg-slate-50 p-3"
                  style={{ borderColor: `${st.hex}45` }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: st.hex }}
                    />
                    <span className="font-mono text-[11px] font-bold text-slate-900">{st.name}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{st.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Synchronized Operational Modules */}
          <div className="mt-10">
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

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {WORKSPACE_MODULES.map(({ icon: Icon, route, title, desc }) => (
                <Link
                  key={route}
                  href={route}
                  className="panel group flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:border-sky-300"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="grid h-10 w-10 place-items-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600 group-hover:bg-sky-100">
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
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive Patient-Safety & Nurse Response Impact Calculator */}
      <section
        id="impact"
        className="scroll-mt-16 border-b border-slate-200 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div>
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
                    <span className="font-mono text-sm font-bold text-sky-700">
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
                    <span className="font-mono text-sm font-bold text-emerald-700">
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
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="panel border-sky-200 bg-sky-50/40 p-6 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.12em] text-sky-700">
                    Emergency Detection Acceleration
                  </span>
                  <span className="chip border border-rose-200 bg-rose-50 text-rose-700">
                    <Zap className="h-3 w-3" />
                    Code Blue Ready
                  </span>
                </div>
                <div className="mt-3 font-display text-4xl font-bold tracking-tight text-sky-700 sm:text-5xl">
                  {impact.speedMultiplier}× Faster Detection
                </div>
                <div className="mt-2 font-mono text-xs text-slate-600">
                  {impact.avgManualLatencySec}s manual observation → {impact.avgAiLatencySec}s with AegisMed Edge-AI
                </div>
              </div>

              <div className="panel p-5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Code Blue SLA Compliance
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-emerald-700">
                    {impact.avgAiSlaPct}%
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    vs {impact.avgManualSlaPct}% manual
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Instant alerts keep rapid-response arrival inside the 30-second clinical SLA.
                </p>
              </div>

              <div className="panel p-5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Critical Events Caught Early
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-violet-700">
                    +{impact.criticalEventsCaughtMonthly}
                  </span>
                  <span className="font-mono text-xs text-slate-500">/ month</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Reclaims ~{impact.nurseMinsSavedPerDay} nurse triage minutes per shift.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Zero-Video Privacy & Governance */}
      <section
        id="privacy"
        className="scroll-mt-16 border-b border-slate-200 bg-[#F1F5F9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
              <Lock className="h-3.5 w-3.5" />
              Zero-Video Privacy &amp; Clinical Governance
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Patient dignity and HIPAA privacy built into every frame.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PRIVACY_PILLARS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="panel p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Portal Access CTA */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
          <div className="panel relative overflow-hidden border-sky-200 bg-sky-50/40 p-8 sm:p-12">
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
          </div>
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
