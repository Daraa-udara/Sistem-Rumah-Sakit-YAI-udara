"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BarChart3,
  Bot,
  Camera,
  Flame,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import GoogleSignInButton from "./GoogleSignInButton";
import { useAuth } from "./AuthProvider";
import { FIREBASE_PROJECT_ID } from "@/lib/firebase";

const MODULES = [
  {
    icon: Camera,
    title: "4-Mode Edge Clinical Vision",
    desc: "Switch between 2D Surge Sim, Demo Hospital CCTV, Live Webcam & 3D Waiting Room Twin.",
  },
  {
    icon: Bot,
    title: "Gemini Flash Triage Copilot",
    desc: "Automated clinical acuity ranking, SBAR handoff reports, and 1-tap Nurse HITL dispatch.",
  },
  {
    icon: BarChart3,
    title: "Clinical Response Analytics",
    desc: "Benchmark Manual vs. AegisMed AI detection speed and Code Blue SLA compliance.",
  },
  {
    icon: Smartphone,
    title: "Synced Mobile Nurse Station",
    desc: "Real-time Firebase RTDB & BroadcastChannel alerts for bedside Code Blue escalation.",
  },
];

export default function LoginView({ callbackUrl }: { callbackUrl: string }) {
  const { signInDemo } = useAuth();
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="neon-cyber-grid relative min-h-[calc(100dvh-3.5rem)] overflow-hidden bg-[#F1F5F9] px-4 py-10 sm:px-6 lg:py-16">
      <div className="relative mx-auto grid max-w-5xl items-center gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Hospital Frontdesk Portal
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Enter the live{" "}
              <span className="text-sky-600">Patient-Safety Command Center</span>.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
              Sign in with Google via Firebase Authentication or jump straight in with Instant Judge
              Demo Access—all 4 clinical monitoring modes run seamlessly out of the box.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {MODULES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="panel p-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h2 className="font-display text-xs font-bold text-slate-900">{title}</h2>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="chip border border-emerald-200 bg-emerald-50 text-emerald-700">
              <Lock className="h-3 w-3" />
              Zero-Video Edge Privacy
            </span>
            <Link href="/" className="font-semibold text-sky-700 hover:text-sky-900">
              Explore the 3D Waiting Room Tour →
            </Link>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="panel p-6 shadow-xl sm:p-8"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="chip border border-amber-200 bg-amber-50 text-amber-800">
              <Flame className="h-3 w-3" />
              Firebase · {FIREBASE_PROJECT_ID}
            </span>
            <span className="font-mono text-[11px] text-slate-500">→ {callbackUrl}</span>
          </div>

          <h2 className="mt-4 font-display text-2xl font-bold text-slate-900">Clinician Sign In</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Authenticate as a Frontdesk Triage Nurse or launch an instant Judge Demo session.
          </p>

          {err && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{err}</span>
            </div>
          )}

          <div className="mt-6 space-y-3">
            <GoogleSignInButton
              callbackUrl="/dashboard"
              label="Continue with Google"
              className="w-full"
              onError={setErr}
            />
            <button
              type="button"
              onClick={() => void signInDemo(callbackUrl)}
              className="btn-emerald w-full !py-3 text-sm"
            >
              <Sparkles className="h-4 w-4" />
              Enter Instant Judge Demo Session
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
