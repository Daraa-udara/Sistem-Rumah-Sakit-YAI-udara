"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FlaskConical, Loader2 } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { isAlertStatus } from "@/lib/status";
import { isHospitalSandboxEnabled } from "@/lib/sandbox/config";
import { useSandboxStore } from "@/lib/sandbox/useSandboxStore";
import ModulePageHeader from "@/components/ModulePageHeader";

const SandboxWorkspace = dynamic(
  () => import("@/components/sandbox/SandboxWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-64 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Loading Hospital Sandbox simulator…
        </span>
      </div>
    ),
  },
);

export default function SandboxPage() {
  const router = useRouter();
  const enabled = isHospitalSandboxEnabled();
  const isOpen = useSandboxStore((s) => s.isOpen);
  const activeAlerts = useWardStore(
    (s) => s.seats.filter((seat) => isAlertStatus(seat.status)).length,
  );

  useEffect(() => {
    if (!enabled) return;
    if (!useSandboxStore.getState().isOpen) {
      useSandboxStore.getState().openSandbox();
    }
  }, [enabled]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            Hospital Sandbox is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX=true
            </code>{" "}
            to enable the what-if simulator.
          </p>
          <Link href="/dashboard" className="btn-primary inline-flex !text-xs">
            Return to Command Center
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1560px] space-y-4 p-3.5 pb-16 md:p-5">
      <ModulePageHeader moduleId="sandbox" />

      {isOpen ? (
        <SandboxWorkspace
          liveAlertCount={activeAlerts}
          onReturnToWard={() => router.push("/dashboard")}
        />
      ) : (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Hospital Sandbox paused</h2>
            <p className="text-xs text-slate-600">
              Re-open the simulator to compare staffing, doctor bays, camera outages, and 3D room layouts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => useSandboxStore.getState().openSandbox()}
              className="btn-primary !text-xs"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Re-open Hospital Sandbox
            </button>
            <Link href="/modules" className="btn-ghost !text-xs">
              All AI Modules
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
