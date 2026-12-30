"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { History, Loader2 } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { isRewindEnabled } from "@/lib/rewind/config";
import { rewindBridge } from "@/lib/rewind/bridge";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import ModulePageHeader from "@/components/ModulePageHeader";

const RewindWorkspace = dynamic(
  () => import("@/components/rewind/RewindWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-64 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          Loading WatchGuard Rewind workspace…
        </span>
      </div>
    ),
  },
);

export default function RewindPage() {
  const enabled = isRewindEnabled();
  const isOpen = useRewindStore((s) => s.isOpen);

  useEffect(() => {
    if (!enabled) return;
    rewindBridge.activateDashboard(useWardStore.getState().seats);
    const st = useRewindStore.getState();
    if (!st.isOpen) {
      if (st.incidents.length > 0) {
        st.openIncident(st.incidents[0].id, 0);
      } else {
        st.openExample("a4_example", 0);
      }
    }
  }, [enabled]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            WatchGuard Rewind is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set <code className="font-mono text-xs">NEXT_PUBLIC_WATCHGUARD_REWIND=true</code> to
            enable incident replay.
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
      <ModulePageHeader moduleId="rewind" />

      {isOpen ? (
        <RewindWorkspace />
      ) : (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Rewind player paused</h2>
            <p className="text-xs text-slate-600">
              Re-open an incident replay or load the 30-second synthetic faint example.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => useRewindStore.getState().openExample("a4_example", 0)}
              className="btn-primary !text-xs"
            >
              <History className="h-3.5 w-3.5" />
              Open 30s Replay Example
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
