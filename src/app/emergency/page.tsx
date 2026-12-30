"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Loader2, Play, ShieldAlert } from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { isEmergencyCommandEnabled } from "@/lib/emergency/config";
import { emergencyBridge } from "@/lib/emergency/bridge";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";
import EmergencyMinimizedBar from "@/components/emergency/EmergencyMinimizedBar";
import ModulePageHeader from "@/components/ModulePageHeader";

const EmergencyCommandPanel = dynamic(
  () => import("@/components/emergency/EmergencyCommandPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-64 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
          Loading Emergency Command Mode…
        </span>
      </div>
    ),
  },
);

export default function EmergencyPage() {
  const enabled = isEmergencyCommandEnabled();
  const expanded = useEmergencyStore(
    (s) => s.demo.active || s.live.viewMode === "expanded",
  );
  const liveCount = useEmergencyStore((s) => s.live.episodes.length);

  useEffect(() => {
    if (!enabled) return;
    wardEngine.start();
    emergencyBridge.activateDashboard();
    useEmergencyStore.getState().refreshOwnership();
    const st = useEmergencyStore.getState();
    if (!st.demo.active && st.live.viewMode !== "expanded") {
      if (st.live.episodes.length > 0) {
        st.openCommandPanel();
      } else {
        st.startTwoEmergencyDemo();
      }
    }
  }, [enabled]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            Emergency Command Mode is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND=true
            </code>{" "}
            to enable Emergency Command Mode.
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
      <ModulePageHeader moduleId="emergency" />

      <EmergencyMinimizedBar />

      {expanded ? (
        <EmergencyCommandPanel />
      ) : (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {liveCount > 0
                ? `${liveCount} active ward Code Blue alert${liveCount > 1 ? "s" : ""} ready for Command View`
                : "Emergency Command workspace ready"}
            </h2>
            <p className="text-xs text-slate-600">
              Open live Code Blue response or launch the guided simultaneous Seat A4 + Seat B2 emergency drill.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {liveCount > 0 && (
              <button
                type="button"
                onClick={() => useEmergencyStore.getState().openCommandPanel()}
                className="btn-danger !text-xs"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Open Live Emergency Command
              </button>
            )}
            <button
              type="button"
              onClick={() => useEmergencyStore.getState().startTwoEmergencyDemo()}
              className="btn-primary !text-xs"
            >
              <Play className="h-3.5 w-3.5" />
              Try Two Emergencies (A4 + B2)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
