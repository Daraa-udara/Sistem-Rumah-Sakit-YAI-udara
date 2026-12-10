"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Flag,
  Hand,
  ListTree,
  Loader2,
  PauseCircle,
  Send,
  Sparkles,
  Wrench,
} from "lucide-react";
import type {
  ClinicalAgentResponse,
  ClinicalDecision,
  PendingClinicalAction,
  TraceKind,
  TraceStep,
  WardSnapshot,
} from "@/lib/agent/protocol";
import { useWardStore } from "@/store/useWardStore";
import TriageHitlCard from "./TriageHitlCard";

const PRESETS = [
  "Run Waiting Room Safety Audit: prioritize Code Blue fainting & acute pain seats",
  "Check sleeping patients past 5-minute threshold and dispatch wellness checks",
  "Evaluate Cardiology Priority Zone A seats for immediate physician escalation",
];

const TRACE_ICON: Record<TraceKind, { icon: typeof Bot; tone: string }> = {
  goal: { icon: Flag, tone: "text-white" },
  plan: { icon: ListTree, tone: "text-[#00F0FF]" },
  thought: { icon: BrainCircuit, tone: "text-[#D48BFF]" },
  tool_call: { icon: Wrench, tone: "text-cyan-300" },
  tool_result: { icon: ChevronRight, tone: "text-slate-300" },
  hitl_request: { icon: PauseCircle, tone: "text-[#FFB800]" },
  hitl_decision: { icon: Hand, tone: "text-[#00FF9D]" },
  final: { icon: CheckCircle2, tone: "text-[#00FF9D]" },
  error: { icon: CircleAlert, tone: "text-[#FF5C93]" },
};

function TraceRow({ s }: { s: TraceStep }) {
  const [open, setOpen] = useState(s.kind === "plan" || s.kind === "thought" || s.kind === "final");
  const { icon: Icon, tone } = TRACE_ICON[s.kind];
  const expandable = Boolean(s.detail || s.data);

  return (
    <motion.li
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative pl-6"
    >
      <span className="absolute left-0 top-0.5 grid h-4 w-4 place-items-center">
        <Icon className={`h-3.5 w-3.5 ${tone}`} />
      </span>
      <button
        onClick={() => expandable && setOpen((v) => !v)}
        className={`text-left text-[11px] font-semibold leading-snug ${tone} ${
          expandable ? "hover:underline" : "cursor-default"
        }`}
      >
        <span className="mr-1.5 rounded bg-cyan-400/12 px-1 py-0.5 font-mono text-[9px] uppercase text-cyan-300">
          {s.kind.replace("_", " ")}
        </span>
        {s.title}
      </button>
      <AnimatePresence initial={false}>
        {open && s.detail && (
          <motion.pre
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-1.5 overflow-hidden whitespace-pre-wrap rounded-xl border border-cyan-400/18 bg-[#040914] p-2.5 font-sans text-[11px] leading-relaxed text-slate-300"
          >
            {s.detail}
          </motion.pre>
        )}
        {open && s.data !== undefined && (
          <motion.pre
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-1.5 max-h-36 overflow-auto rounded-xl border border-cyan-400/15 bg-[#040914] p-2 font-mono text-[10px] text-cyan-200/85"
          >
            {JSON.stringify(s.data, null, 2)}
          </motion.pre>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

export default function TriageCopilotPanel() {
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState<string | null>(null);
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const [pending, setPending] = useState<PendingClinicalAction[]>([]);
  const [decisions, setDecisions] = useState<Record<string, ClinicalDecision>>({});
  const listRef = useRef<HTMLOListElement>(null);

  const dispatchNurseToSeat = useWardStore((s) => s.dispatchNurseToSeat);
  const markSeatCheckedSleeping = useWardStore((s) => s.markSeatCheckedSleeping);
  const appendAudit = useWardStore((s) => s.appendAudit);

  const buildSnapshot = (): WardSnapshot => {
    const s = useWardStore.getState();
    return {
      capturedAt: new Date().toISOString(),
      source: s.source,
      timeWarpMode: s.settings.timeWarpMode,
      seats: s.seats.map((seat) => ({
        id: seat.id,
        label: seat.label,
        zone: seat.zone,
        zoneLabel: seat.zoneLabel,
        patientCode: seat.patientCode,
        chiefComplaint: seat.chiefComplaint,
        status: seat.status,
        postureContext: seat.postureContext,
        metrics: seat.metrics,
        aiTriageNote: seat.aiTriageNote,
      })),
      nurses: s.nurses,
      kpis: s.kpis,
    };
  };

  const runAudit = async (customGoal: string) => {
    if (busy) return;
    setBusy(true);
    setTrace([]);
    setPending([]);
    setDecisions({});
    appendAudit("frontdesk", "clinical_agent_audit", customGoal || "Waiting Room Patient-Safety Audit");

    try {
      const res = await fetch("/api/triage-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: customGoal, snapshot: buildSnapshot() }),
      });
      const json = (await res.json()) as ClinicalAgentResponse;
      if (!res.ok || !Array.isArray(json.trace)) {
        throw new Error(json.error || "Clinical agent failed");
      }
      setEngine(json.engine);
      for (const step of json.trace) {
        setTrace((prev) => [...prev, step]);
        requestAnimationFrame(() =>
          listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
        );
        await new Promise((r) => setTimeout(r, 95));
      }
      setPending(json.pending ?? []);
    } catch (err) {
      setTrace([
        {
          id: `err-${Date.now()}`,
          kind: "error",
          title: "Clinical agent unreachable",
          detail: err instanceof Error ? err.message : String(err),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = (p: PendingClinicalAction, d: ClinicalDecision) => {
    const seatId = p.action.input.seat_id;
    if (d.approved) {
      if (p.action.tool === "draft_sleeping_wellness_check") {
        markSeatCheckedSleeping(seatId, "agent");
      } else {
        dispatchNurseToSeat(seatId, { actor: "agent", escortToDoctor: true });
      }
    } else if (d.markSleepingSafe) {
      markSeatCheckedSleeping(seatId, "frontdesk");
    }

    setDecisions((prev) => ({ ...prev, [p.toolUseId]: d }));
    setTrace((prev) => [
      ...prev,
      {
        id: `dec-${Date.now()}-${p.toolUseId}`,
        kind: "hitl_decision",
        title: d.approved
          ? `Authorized & Dispatched: ${p.title}`
          : `Marked Safe / Checked: ${p.title}`,
      },
    ]);
  };

  const openPending = pending.filter((p) => !decisions[p.toolUseId]).length;

  return (
    <section className="panel flex flex-col p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="panel-title flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-xl border border-[#B537F2]/60 bg-[#B537F2]/20 text-[#E4B8FF] shadow-[0_0_14px_rgba(181,55,242,0.35)]">
            <Bot className="h-3.5 w-3.5" />
          </span>
          Gemini Clinical Triage Copilot
        </h2>
        {engine && (
          <span className="chip border border-[#B537F2]/45 bg-[#B537F2]/16 text-[#E4B8FF]">
            {engine}
          </span>
        )}
      </div>

      <button
        className="btn-primary mb-2 w-full !py-2.5 text-xs"
        disabled={busy}
        onClick={() => void runAudit("")}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00F0FF]" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-[#00F0FF]" />
        )}
        Run Waiting Room Patient-Safety Audit
      </button>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void runAudit(goal);
        }}
      >
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Ask Copilot to triage waiting bays…"
          maxLength={400}
          className="min-w-0 flex-1 rounded-xl border border-cyan-400/25 bg-[#040914] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#00F0FF]"
        />
        <button className="btn-ghost !px-2.5" disabled={busy || !goal.trim()} aria-label="Send clinical goal">
          <Send className="h-3.5 w-3.5 text-[#00F0FF]" />
        </button>
      </form>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p}
            disabled={busy}
            onClick={() => {
              setGoal(p);
              void runAudit(p);
            }}
            className="rounded-lg border border-cyan-400/18 bg-[#040914] px-2 py-1 text-left text-[10.5px] leading-snug text-slate-300 transition-colors hover:border-[#00F0FF]/55 hover:text-white disabled:opacity-40"
          >
            {p}
          </button>
        ))}
      </div>

      <AnimatePresence>
        {openPending > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#FFB800]/55 bg-[#FFB800]/14 px-3 py-2 text-xs font-bold text-[#FFD147]"
          >
            <PauseCircle className="h-4 w-4 shrink-0" />
            HITL Gate Active · {openPending} clinical dispatch{openPending > 1 ? "es" : ""} awaiting Nurse confirmation
          </motion.div>
        )}
      </AnimatePresence>

      {pending.length > 0 && (
        <div className="mt-2.5 space-y-2.5">
          {pending.map((p) => (
            <TriageHitlCard
              key={p.toolUseId}
              p={p}
              decision={decisions[p.toolUseId]}
              onDecide={(d) => handleDecision(p, d)}
            />
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-cyan-400/15 pt-3">
        <span className="panel-title">Clinical Reasoning &amp; Tool Trace</span>
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00F0FF]" />}
      </div>

      <ol ref={listRef} className="mt-2.5 max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
        {trace.length === 0 && !busy && (
          <li className="rounded-xl border border-cyan-400/15 bg-[#040914] p-2.5 text-[11px] leading-relaxed text-slate-400">
            Click <strong className="text-cyan-200">Run Waiting Room Patient-Safety Audit</strong> to let Gemini Flash inspect all 8 seats, rank clinical acuity, and draft nurse dispatches for Frontdesk confirmation.
          </li>
        )}
        {trace.map((s) => (
          <TraceRow key={s.id} s={s} />
        ))}
      </ol>
    </section>
  );
}
