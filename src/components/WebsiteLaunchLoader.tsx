"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity, CheckCircle2, ShieldCheck } from "lucide-react";

const BOOT_STAGES = [
  { pct: 32, label: "Initializing MediaPipe Edge Vision..." },
  { pct: 72, label: "Calibrating 3D Hospital Digital Twin..." },
  { pct: 100, label: "Clinical Telemetry Ready" },
];

/**
 * Plays a crisp, bright-clinical splash animation once whenever a user opens
 * the website URL (fresh load / refresh), while the 3D scene warms up underneath.
 * Never re-triggers on internal dashboard or tab navigation.
 */
export default function WebsiteLaunchLoader() {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(true);
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    if (prefersReduced) {
      setStageIdx(2);
      const t = window.setTimeout(() => setVisible(false), 320);
      return () => window.clearTimeout(t);
    }

    const t1 = window.setTimeout(() => setStageIdx(1), 420);
    const t2 = window.setTimeout(() => setStageIdx(2), 920);
    const t3 = window.setTimeout(() => setVisible(false), 1320);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [prefersReduced]);

  const stage = BOOT_STAGES[stageIdx];
  const isReady = stageIdx === BOOT_STAGES.length - 1;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="website-launch-loader"
          role="status"
          aria-live="polite"
          aria-label="Loading AegisMed Vision AI"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            y: -28,
            transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
          }}
          className="neon-cyber-grid fixed inset-0 z-[100] grid place-items-center bg-[#F1F5F9] px-4"
        >
          {/* Top Full-Width Clinical Progress Sweep */}
          <motion.div
            initial={{ scaleX: 0.05 }}
            animate={{ scaleX: stage.pct / 100 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-0 right-0 top-0 h-[3px] origin-left bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500"
          />

          {/* Centered Bright Clinical MedTech Launch Card */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-[400px] overflow-hidden rounded-3xl border border-sky-200/90 bg-white/96 p-7 text-center shadow-[0_24px_70px_rgba(15,23,42,0.12)] backdrop-blur-xl"
          >
            {/* Pulsing Sonar Clinical Brand Emblem */}
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.82, opacity: 0.6 }}
                animate={{ scale: 1.65, opacity: 0 }}
                transition={{ duration: 1.15, repeat: Infinity, ease: "easeOut" }}
                className="absolute inset-0 rounded-2xl border-2 border-sky-400"
              />
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.85, opacity: 0.45 }}
                animate={{ scale: 1.4, opacity: 0 }}
                transition={{ duration: 1.15, delay: 0.35, repeat: Infinity, ease: "easeOut" }}
                className="absolute inset-0 rounded-2xl border border-violet-400"
              />
              <span className="relative grid h-14 w-14 place-items-center rounded-2xl border border-sky-200 bg-sky-50 text-sky-600 shadow-xs">
                <Activity className="h-7 w-7" />
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
              </span>
            </div>

            {/* Brand Title */}
            <div className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900">
              Aegis<span className="text-sky-600">Med</span>{" "}
              <span className="rounded-md bg-sky-100 px-1.5 py-0.5 align-middle font-mono text-xs font-bold text-sky-800">
                AI
              </span>
            </div>
            <div className="mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
              Hospital Waiting Room Patient-Safety &amp; Triage
            </div>

            {/* Live Sweeping SVG ECG Heartbeat Trace */}
            <div className="mx-auto mt-5 h-12 w-64 overflow-hidden">
              <svg viewBox="0 0 260 46" className="h-full w-full" fill="none">
                <path
                  d="M0 25 H56 L68 25 L76 15 L84 32 L95 4 L106 41 L115 25 H156 L166 17 L174 30 L185 9 L195 37 L203 25 H260"
                  stroke="#E2E8F0"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <motion.path
                  d="M0 25 H56 L68 25 L76 15 L84 32 L95 4 L106 41 L115 25 H156 L166 17 L174 30 L185 9 L195 37 L203 25 H260"
                  stroke="url(#aegis-boot-ecg)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0.04 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                />
                <defs>
                  <linearGradient
                    id="aegis-boot-ecg"
                    x1="0"
                    y1="0"
                    x2="260"
                    y2="0"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#0284C7" />
                    <stop offset="52%" stopColor="#7C3AED" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            {/* Progress Bar + Live Stage Readout */}
            <div className="mt-4">
              <div className="flex items-center justify-between font-mono text-[10.5px]">
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    isReady ? "text-emerald-700" : "text-slate-600"
                  }`}
                >
                  {isReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                  )}
                  {stage.label}
                </span>
                <span className="font-bold tabular-nums text-sky-700">{stage.pct}%</span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <motion.div
                  initial={{ scaleX: 0.08 }}
                  animate={{ scaleX: stage.pct / 100 }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500"
                />
              </div>
            </div>

            {/* Zero-Video Privacy Badge */}
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-[10px] font-bold text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              Zero-Video Edge Privacy · 100% Local CV
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
