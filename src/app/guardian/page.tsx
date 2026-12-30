"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Eye, Loader2 } from "lucide-react";
import { isGuardianVisionEnabled } from "@/lib/guardian/config";
import { guardianBridge } from "@/lib/guardian/bridge";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import ModulePageHeader from "@/components/ModulePageHeader";

const GuardianWorkspace = dynamic(
  () => import("@/components/guardian/GuardianWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-64 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
          Loading Guardian Vision workspace…
        </span>
      </div>
    ),
  },
);

export default function GuardianPage() {
  const enabled = isGuardianVisionEnabled();
  const isOpen = useGuardianStore((s) => s.isOpen);

  useEffect(() => {
    if (!enabled) return;
    guardianBridge.activateDashboard();
    if (!useGuardianStore.getState().isOpen) {
      useGuardianStore.getState().openInspector({ tab: "planner" });
    }
  }, [enabled]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            Guardian Vision is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set{" "}
            <code className="font-mono text-xs">NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION=true</code>{" "}
            to enable blind-spot and camera coverage inspection.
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
      <ModulePageHeader moduleId="guardian" />

      {isOpen ? (
        <GuardianWorkspace />
      ) : (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Guardian Vision inspector closed</h2>
            <p className="text-xs text-slate-600">
              Re-open the coverage planner or live camera signal health monitor.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => useGuardianStore.getState().openInspector({ tab: "planner" })}
              className="btn-primary !text-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              Re-open Guardian Vision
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
