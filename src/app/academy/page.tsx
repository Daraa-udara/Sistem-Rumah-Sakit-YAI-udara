"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GraduationCap, Loader2 } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { isAlertStatus } from "@/lib/status";
import { isAcademyEnabled } from "@/lib/academy/config";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";
import ModulePageHeader from "@/components/ModulePageHeader";

const AcademyWorkspace = dynamic(
  () => import("@/components/academy/AcademyWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-64 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Loading WatchGuard Academy…
        </span>
      </div>
    ),
  },
);

export default function AcademyPage() {
  const router = useRouter();
  const enabled = isAcademyEnabled();
  const isOpen = useAcademyStore((s) => s.isOpen);
  const seats = useWardStore((s) => s.seats);
  const activeAlerts = seats.filter((s) => isAlertStatus(s.status)).length;

  useEffect(() => {
    if (!enabled) return;
    if (!useAcademyStore.getState().isOpen) {
      useAcademyStore.getState().openAcademy();
    }
  }, [enabled]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            WatchGuard Academy is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set <code className="font-mono text-xs">NEXT_PUBLIC_WATCHGUARD_ACADEMY=true</code> to
            enable Emergency Training Mode.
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
      <ModulePageHeader moduleId="academy" />

      {isOpen ? (
        <AcademyWorkspace
          liveWardAlertCount={activeAlerts}
          onReturnToWard={() => router.push("/dashboard")}
        />
      ) : (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Academy workspace paused</h2>
            <p className="text-xs text-slate-600">
              Re-open WatchGuard Academy to practice shifts, review decisions, or retry branches.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => useAcademyStore.getState().openAcademy()}
              className="btn-primary !text-xs"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Re-open Academy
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
