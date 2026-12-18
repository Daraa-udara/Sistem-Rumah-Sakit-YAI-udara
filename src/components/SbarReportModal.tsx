"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Copy, FileText, Loader2, Printer, Sparkles, X } from "lucide-react";
import type { SbarReport, SeatState } from "@/lib/types";

export default function SbarReportModal({
  seat,
  onClose,
}: {
  seat: SeatState;
  onClose: () => void;
}) {
  const [report, setReport] = useState<SbarReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch("/api/triage-agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "sbar",
        incident: {
          seatId: seat.id,
          zoneLabel: seat.zoneLabel,
          patientCode: seat.patientCode,
          status: seat.status,
          metrics: seat.metrics,
        },
      }),
    })
      .then((r) => r.json() as Promise<{ report?: SbarReport }>)
      .then((data) => {
        if (alive && data.report) setReport(data.report);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [seat, onClose]);

  const copySbar = async () => {
    if (!report) return;
    const text = `[WATCHGUARD SBAR CLINICAL HANDOFF]\nPriority: ${report.priorityCode}\nSeat: ${seat.label} (${seat.patientCode})\n\nS - SITUATION:\n${report.situation}\n\nB - BACKGROUND:\n${report.background}\n\nA - ASSESSMENT:\n${report.assessment}\n\nR - RECOMMENDATION:\n${report.recommendation}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="sbar-print-backdrop fixed inset-0 z-50 grid place-items-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="SBAR Clinical Handoff Report"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="sbar-print-sheet panel max-h-[88dvh] w-full max-w-xl overflow-y-auto p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-violet-200 bg-violet-50 text-violet-600">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                SBAR Clinical Handoff · {seat.label}
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                Patient {seat.patientCode} · {seat.zoneLabel}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost !h-8 !w-8 !p-0" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="grid place-items-center gap-2 py-12 text-xs text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-sky-600" />
            Synthesizing Gemini 2.5 Flash SBAR Handoff from Edge Biometrics…
          </div>
        ) : report ? (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
              <span className="font-mono font-extrabold text-rose-700">
                {report.priorityCode}
              </span>
              <span className="chip border border-violet-200 bg-violet-50 text-violet-700">
                <Sparkles className="h-3 w-3" />
                {report.poweredBy}
              </span>
            </div>

            {[
              { k: "S · SITUATION", v: report.situation, accent: "text-sky-700" },
              { k: "B · BACKGROUND", v: report.background, accent: "text-violet-700" },
              { k: "A · BIOMETRIC ASSESSMENT", v: report.assessment, accent: "text-amber-700" },
              { k: "R · CLINICAL RECOMMENDATION", v: report.recommendation, accent: "text-emerald-700" },
            ].map((sec) => (
              <div
                key={sec.k}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className={`font-mono text-[10px] font-bold uppercase tracking-wider ${sec.accent}`}>
                  {sec.k}
                </div>
                <p className="mt-1 leading-relaxed text-slate-800">{sec.v}</p>
              </div>
            ))}

            <div className="sbar-no-print flex flex-wrap justify-end gap-2 pt-2">
              <button onClick={() => void copySbar()} className="btn-ghost">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied SBAR" : "Copy Handoff Text"}
              </button>
              <button onClick={() => window.print()} className="btn-ghost">
                <Printer className="h-3.5 w-3.5 text-sky-600" />
                Print / Export PDF
              </button>
              <button onClick={onClose} className="btn-primary">
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-500">
            Could not generate SBAR report right now.
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
