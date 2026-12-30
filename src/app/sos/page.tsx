"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ExternalLink,
  Hand,
  Inbox,
  Loader2,
  QrCode,
  RotateCcw,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { subscribeSosStaffFeed, useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import ModulePageHeader from "@/components/ModulePageHeader";
import SosStaffInbox from "@/components/sos/SosStaffInbox";

const SosQrCardsManager = dynamic(
  () => import("@/components/sos/SosQrCardsManager"),
  {
    ssr: false,
    loading: () => (
      <div className="panel grid h-48 place-items-center text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
          Loading QR Card Generator &amp; Print Sheet…
        </span>
      </div>
    ),
  },
);

export default function SilentSosPage() {
  const enabled = isSilentSosEnabled();
  const locations = useSosStaffStore((s) => s.locations);
  const resetDemoQueue = useSosStaffStore((s) => s.resetDemoQueue);
  const refreshLocations = useSosStaffStore((s) => s.refreshLocations);

  const [activeTab, setActiveTab] = useState<"demo" | "queue" | "qr">("demo");
  const [previewSeat, setPreviewSeat] = useState<"B3" | "A2">("B3");
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const unsub = subscribeSosStaffFeed({ autoDemoRole: "frontdesk" });
    void refreshLocations();
    return unsub;
  }, [enabled, refreshLocations]);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1440px] p-4 md:p-6">
        <div className="panel p-8 text-center space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900">
            Silent SOS is disabled
          </h1>
          <p className="text-sm text-slate-600">
            Set <code className="font-mono text-xs">NEXT_PUBLIC_WATCHGUARD_SILENT_SOS=true</code>{" "}
            in local development to enable Silent SOS.
          </p>
          <Link href="/dashboard" className="btn-primary inline-flex !text-xs">
            Return to Command Center
          </Link>
        </div>
      </div>
    );
  }

  const b3Loc = locations.find((l) => l.seatId === "B3");
  const a2Loc = locations.find((l) => l.seatId === "A2");
  const previewLoc = previewSeat === "B3" ? b3Loc : a2Loc;

  const handleReset = async () => {
    const ok = await resetDemoQueue();
    setResetFeedback(ok ? "Synthetic demo SOS queue cleared." : "Authorize staff first to reset queue.");
    setTimeout(() => setResetFeedback(null), 2500);
  };

  return (
    <div className="mx-auto max-w-[1560px] space-y-4 p-3.5 pb-16 md:p-5">
      <ModulePageHeader moduleId="sos" />

      {/* Clean Sub-Navigation Bar */}
      <div
        data-sos-no-print="true"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "demo" as const, label: "Try Silent SOS (Phone + Staff)", icon: Sparkles },
              { id: "queue" as const, label: "Live Request Queue", icon: Inbox },
              { id: "qr" as const, label: "Patient Help Codes & Print Sheet", icon: QrCode },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-sos-page-tab={id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === id
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <a
            href="/nurse"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost !py-1.5 !text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
            Open Nurse Station Tab
          </a>
          <button
            type="button"
            onClick={() => void handleReset()}
            className="btn-ghost !py-1.5 !text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            Reset Demo Queue
          </button>
        </div>
      </div>

      {resetFeedback && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900">
          {resetFeedback}
        </div>
      )}

      {/* TAB 1: Side-by-Side Real Phone + Real Frontdesk Queue Demo */}
      {activeTab === "demo" && (
        <div className="grid gap-4 lg:grid-cols-[410px_minmax(0,1fr)]" data-sos-demo-view="true">
          {/* Real Patient Phone Route inside an isolated phone frame */}
          <div className="panel p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-teal-700" />
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-800">
                  Real Patient Phone (Local Example)
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                {(["B3", "A2"] as const).map((sid) => (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => setPreviewSeat(sid)}
                    className={`rounded-md px-2 py-0.5 cursor-pointer ${
                      previewSeat === sid ? "bg-white text-teal-800 shadow-2xs" : "text-slate-600"
                    }`}
                  >
                    Seat {sid}
                  </button>
                ))}
              </div>
            </div>

            {previewLoc ? (
              <>
                <div className="overflow-hidden rounded-[26px] border-[6px] border-slate-900 bg-slate-100 shadow-lg">
                  <iframe
                    key={previewLoc.tag}
                    src={`/help/${previewLoc.tag}`}
                    title={`Patient Help Phone Preview for ${previewLoc.seatId}`}
                    className="h-[680px] w-full bg-[#F1F5F9]"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="font-mono">/help/{previewLoc.tag}</span>
                  <a
                    href={`/help/${previewLoc.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-teal-700 hover:underline"
                  >
                    Open standalone tab
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </>
            ) : (
              <div className="grid h-[420px] place-items-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                Authorize local staff session on the right to load seat QR links.
              </div>
            )}
          </div>

          {/* Real Frontdesk Staff Queue right beside the phone */}
          <div className="space-y-4">
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-xs text-teal-950 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <Hand className="h-4 w-4 text-teal-700" />
                Two-Way Live Handoff Walkthrough (Real Server Routes)
              </div>
              <p className="leading-relaxed">
                1) On the phone (Seat B3), switch to <strong>ID</strong> and tap{" "}
                <strong>Saya perlu bantuan untuk berkomunikasi</strong>. 2) Press{" "}
                <strong>Acknowledge B3</strong> on the right — watch the phone update automatically. 3) Tap{" "}
                <strong>Saya perlu bantuan sekarang</strong> to escalate to an <strong>URGENT UPDATE</strong> requiring a fresh acknowledgement. 4) Take, mark responding, and close!
              </p>
            </div>

            <SosStaffInbox variant="full" defaultDemoRole="frontdesk" />
          </div>
        </div>
      )}

      {/* TAB 2: Full Request Queue */}
      {activeTab === "queue" && <SosStaffInbox variant="full" defaultDemoRole="frontdesk" />}

      {/* TAB 3: Patient Help Codes & Printable A4 Sheet */}
      {activeTab === "qr" && <SosQrCardsManager />}
    </div>
  );
}
