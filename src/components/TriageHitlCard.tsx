"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Check, CheckCircle2, ShieldAlert, Stethoscope, X } from "lucide-react";
import type { ClinicalDecision, PendingClinicalAction } from "@/lib/agent/protocol";

export default function TriageHitlCard({
  p,
  decision,
  onDecide,
}: {
  p: PendingClinicalAction;
  decision?: ClinicalDecision;
  onDecide: (d: ClinicalDecision) => void;
}) {
  const isCritical = p.risk === "critical";

  if (decision) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0.7, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className={`rounded-xl border p-3 text-xs ${
          decision.approved
            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
            : "border-slate-200 bg-slate-50 text-slate-500"
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          {decision.approved ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <X className="h-4 w-4 text-slate-400" />
          )}
          <span className={decision.approved ? "text-slate-900" : "line-through"}>{p.title}</span>
        </div>
        <div className="mt-1 text-[11px] opacity-90">
          {decision.approved
            ? "Authorized · Nurse dispatched, 3D scene synced, & FNV-1a audit chained."
            : decision.markSleepingSafe
              ? "Marked Checked (Sleeping Safe) · Eyes-closed timer reset."
              : "Dismissed by Frontdesk Nurse."}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className={`rounded-xl border p-3.5 ${
        isCritical
          ? "code-blue-pulse border-rose-400 bg-rose-50"
          : p.risk === "high"
            ? "border-orange-300 bg-orange-50"
            : "border-amber-300 bg-amber-50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">
          <ShieldAlert className="h-3.5 w-3.5" />
          HITL Clinical Gate
        </span>
        <span
          className={`chip border ${
            isCritical
              ? "border-rose-300 bg-rose-100 text-rose-800"
              : p.risk === "high"
                ? "border-orange-300 bg-orange-100 text-orange-800"
                : "border-amber-300 bg-amber-100 text-amber-800"
          }`}
        >
          {isCritical && <AlertTriangle className="h-2.5 w-2.5" />}
          {p.risk} acuity
        </span>
      </div>

      <div className="mt-1.5 font-display text-sm font-bold text-slate-900">{p.title}</div>
      <div className="text-[11px] text-slate-600">{p.target}</div>

      <div className="mt-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[10.5px] text-slate-800">
        <strong className="text-sky-700">CV Biometrics:</strong> {p.evidence}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-slate-700">{p.reasoning}</p>

      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg border border-slate-200 bg-white p-2">
          <div className="text-[9.5px] uppercase text-slate-500">Est. Nurse Arrival</div>
          <div className="font-mono text-sm font-bold text-sky-700">
            {p.estimatedResponseSec}s
          </div>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-2">
          <div className="text-[9.5px] uppercase text-emerald-700">Time Saved vs Manual</div>
          <div className="font-mono text-sm font-bold text-emerald-700">
            +{p.timeSavedSec}s
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          onClick={() => onDecide({ toolUseId: p.toolUseId, approved: true })}
          className={`${isCritical ? "btn-danger" : "btn-primary"} flex-1 !py-2 text-xs`}
        >
          {p.action.tool === "draft_sleeping_wellness_check" ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Confirm Wellness Check
            </>
          ) : (
            <>
              <Stethoscope className="h-3.5 w-3.5" />
              Dispatch Nurse → Doctor
            </>
          )}
        </button>
        <button
          onClick={() =>
            onDecide({ toolUseId: p.toolUseId, approved: false, markSleepingSafe: true })
          }
          className="btn-emerald !px-2.5 !py-2 text-xs"
          title="Patient is sleeping safely"
        >
          Mark Checked
        </button>
      </div>
    </motion.div>
  );
}
