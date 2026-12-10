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
            ? "border-[#00FF9D]/45 bg-[#00FF9D]/10 text-[#9EFFD6]"
            : "border-cyan-400/20 bg-[#040914] text-slate-400"
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          {decision.approved ? (
            <CheckCircle2 className="h-4 w-4 text-[#00FF9D]" />
          ) : (
            <X className="h-4 w-4 text-slate-400" />
          )}
          <span className={decision.approved ? "text-white" : "line-through"}>{p.title}</span>
        </div>
        <div className="mt-1 text-[11px] opacity-85">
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
          ? "code-blue-pulse border-[#FF0055] bg-[#2D0518]/85"
          : p.risk === "high"
            ? "border-[#FF5E00]/75 bg-[#2A1105]/80"
            : "border-[#FFB800]/65 bg-[#241A04]/80"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#00F0FF]">
          <ShieldAlert className="h-3.5 w-3.5" />
          HITL Clinical Gate
        </span>
        <span
          className={`chip border ${
            isCritical
              ? "border-[#FF0055]/70 bg-[#FF0055]/25 text-[#FF85AE]"
              : p.risk === "high"
                ? "border-[#FF5E00]/60 bg-[#FF5E00]/20 text-[#FFA066]"
                : "border-[#FFB800]/60 bg-[#FFB800]/20 text-[#FFD147]"
          }`}
        >
          {isCritical && <AlertTriangle className="h-2.5 w-2.5" />}
          {p.risk} acuity
        </span>
      </div>

      <div className="mt-1.5 font-display text-sm font-bold text-white">{p.title}</div>
      <div className="text-[11px] text-slate-300">{p.target}</div>

      <div className="mt-2 rounded-lg border border-cyan-400/25 bg-[#040A17]/90 px-2.5 py-1.5 font-mono text-[10.5px] text-cyan-200">
        <strong>CV Biometrics:</strong> {p.evidence}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{p.reasoning}</p>

      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg border border-cyan-400/20 bg-[#040914] p-2">
          <div className="text-[9.5px] uppercase text-slate-400">Est. Nurse Arrival</div>
          <div className="font-mono text-sm font-bold text-[#00F0FF]">
            {p.estimatedResponseSec}s
          </div>
        </div>
        <div className="rounded-lg border border-[#00FF9D]/30 bg-[#00FF9D]/10 p-2">
          <div className="text-[9.5px] uppercase text-[#00FF9D]">Time Saved vs Manual</div>
          <div className="font-mono text-sm font-bold text-[#00FF9D]">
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
