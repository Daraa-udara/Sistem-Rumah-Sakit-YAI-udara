"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Loader2, TrendingUp } from "lucide-react";
import { isOracleEnabled } from "@/lib/oracle/config";
import { oracleBridge } from "@/lib/oracle/bridge";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import ModulePageHeader from "@/components/ModulePageHeader";

const OracleWorkspace = dynamic(
  () => import("@/components/oracle/OracleWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-64 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
          Loading WatchGuard Oracle workspace…
        </span>
      </div>
    ),
  },
);

export default function OraclePage() {
  const enabled = isOracleEnabled();
  const isOpen = useOracleStore((s) => s.isOpen);

  useEffect(() => {
    if (!enabled) return;
    oracleBridge.activateDashboard();
    if (!useOracleStore.getState().isOpen) {
      useOracleStore.getState().openOracle({ seatId: "A3", openExample: true });
    }
  }, [enabled]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            WatchGuard Oracle is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set <code className="font-mono text-xs">NEXT_PUBLIC_WATCHGUARD_ORACLE=true</code> to
            enable patient trend intelligence.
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
      <ModulePageHeader moduleId="oracle" />

      {isOpen ? (
        <OracleWorkspace />
      ) : (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Oracle workspace closed</h2>
            <p className="text-xs text-slate-600">
              Re-open the 10-minute Seat A3 vs. Seat B1 trend comparison or inspect live seats.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                useOracleStore.getState().openOracle({ seatId: "A3", openExample: true })
              }
              className="btn-primary !text-xs"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Open Oracle Trends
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
