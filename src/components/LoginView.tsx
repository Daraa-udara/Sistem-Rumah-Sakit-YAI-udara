"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BarChart3,
  Bot,
  Camera,
  Flame,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import GoogleSignInButton from "./GoogleSignInButton";
import { useAuth } from "./AuthProvider";
import { FIREBASE_PROJECT_ID } from "@/lib/firebase";

const SEAT_OPTIONS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"];

const MODULES = [
  {
    icon: Camera,
    title: "4-Mode Edge Clinical Vision",
    desc: "Switch between 2D Surge Sim, Demo Hospital CCTV, Live Webcam & 3D Hospital Campus Twin.",
  },
  {
    icon: Bot,
    title: "Gemini Flash Triage Copilot",
    desc: "Automated clinical acuity ranking, SBAR handoff reports, and 1-tap Nurse HITL dispatch.",
  },
  {
    icon: BarChart3,
    title: "Clinical Response Analytics",
    desc: "Benchmark Manual vs. WatchGuard AI detection speed and Code Blue SLA compliance.",
  },
  {
    icon: Smartphone,
    title: "Mobile CCTV & Nurse Sync",
    desc: "Pair any phone via QR as a Zero-Video camera node synced over Firebase RTDB & BroadcastChannel.",
  },
];

export default function LoginView({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const { signInDemo } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const [deviceMode, setDeviceMode] = useState<"frontdesk" | "camera">("frontdesk");
  const [cameraSeat, setCameraSeat] = useState("A4");

  const launchCameraNode = () => {
    router.push(`/camera?seat=${cameraSeat}`);
  };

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
              WatchGuard Dual-Role Hospital Portal
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Enter the live{" "}
              <span className="text-sky-600">Patient-Safety Command Center</span>.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
              Choose your device role below—operate the Frontdesk Command Center or deploy this device as a live Zero-Video CCTV Camera Node bound to any waiting seat.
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
              Explore the 3D Hospital Campus Tour →
            </Link>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="panel p-6 shadow-xl sm:p-7"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="chip border border-amber-200 bg-amber-50 text-amber-800">
              <Flame className="h-3 w-3" />
              Firebase · {FIREBASE_PROJECT_ID}
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {deviceMode === "frontdesk" ? callbackUrl : `/camera?seat=${cameraSeat}`}
            </span>
          </div>

          {/* Device Mode Selector: Frontdesk Command Center vs Smart CCTV Camera Node */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setDeviceMode("frontdesk")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                deviceMode === "frontdesk"
                  ? "bg-white text-sky-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Frontdesk Console</span>
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode("camera")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                deviceMode === "camera"
                  ? "bg-white text-sky-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Smart CCTV Node</span>
            </button>
          </div>

          {/* Competition Judge Express Pass */}
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Competition Judge Express Pass (No Credentials Needed)
            </div>
            {deviceMode === "camera" && (
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">Target Waiting Seat</label>
                <select
                  value={cameraSeat}
                  onChange={(e) => setCameraSeat(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-900"
                >
                  {SEAT_OPTIONS.map((id) => (
                    <option key={id} value={id}>
                      Seat {id}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void signInDemo(callbackUrl)}
                className="btn-emerald w-full !py-2.5 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Enter Frontdesk Demo
              </button>
              <button
                type="button"
                onClick={launchCameraNode}
                className="btn-primary w-full !py-2.5 text-xs"
              >
                <Camera className="h-3.5 w-3.5" />
                Launch CCTV Node ({cameraSeat})
              </button>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-200 pt-5">
            <h2 className="font-display text-lg font-bold text-slate-900">Hospital Staff SSO</h2>
            <p className="mt-1 text-xs text-slate-600">
              Authenticate with Google via Firebase Authentication to unlock staff session metadata.
            </p>

            {err && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{err}</span>
              </div>
            )}

            <div className="mt-3.5">
              <GoogleSignInButton
                callbackUrl={deviceMode === "camera" ? `/camera?seat=${cameraSeat}` : "/dashboard"}
                label="Continue with Google SSO"
                className="w-full"
                onError={setErr}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
