"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link2, ShieldCheck, ShieldX } from "lucide-react";
import { useWardStore, verifyAuditChain } from "@/store/useWardStore";
import { formatClock } from "@/lib/clinicalMath";

const ACTOR_TONE: Record<string, string> = {
  agent: "border border-[#B537F2]/50 bg-[#B537F2]/18 text-[#E4B8FF]",
  frontdesk: "border border-[#00F0FF]/45 bg-[#00F0FF]/14 text-[#00F0FF]",
  nurse: "border border-[#00FF9D]/45 bg-[#00FF9D]/14 text-[#00FF9D]",
  system: "border border-slate-500/35 bg-slate-800/70 text-slate-300",
};

export default function ClinicalAuditLog() {
  const [tab, setTab] = useState<"audit" | "dispatches" | "events">("audit");
  const auditLog = useWardStore((s) => s.audit);
  const dispatches = useWardStore((s) => s.dispatches);
  const events = useWardStore((s) => s.events);
  const valid = useMemo(() => verifyAuditChain(auditLog), [auditLog]);

  const avgResp = dispatches.length
    ? Math.round(dispatches.reduce((a, d) => a + d.responseSec, 0) / dispatches.length)
    : 0;
  const totalSaved = dispatches.reduce((a, d) => a + d.savedSec, 0);

  return (
    <section className="panel p-4">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1 rounded-xl border border-cyan-400/20 bg-[#050B18] p-1">
          {(
            [
              ["audit", `Audit (${auditLog.length})`],
              ["dispatches", `Dispatches (${dispatches.length})`],
              ["events", "Events"],
            ] as const
          ).map(([k, label]) => {
            const active = tab === k;
            return (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`relative rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  active ? "text-[#03060D]" : "text-slate-400 hover:text-white"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="audit-neon-tab"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#00F0FF] shadow-[0_0_12px_rgba(0,240,255,0.6)]"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {tab === "audit" && (
          <span
            className={`chip ml-auto border ${
              valid
                ? "border-[#00FF9D]/45 bg-[#00FF9D]/14 text-[#00FF9D]"
                : "border-[#FF0055]/60 bg-[#FF0055]/20 text-[#FF85AE]"
            }`}
            title="Tamper-evident FNV-1a clinical hash chain"
          >
            {valid ? <ShieldCheck className="h-3 w-3" /> : <ShieldX className="h-3 w-3" />}
            {valid ? "chain verified" : "chain broken"}
          </span>
        )}
      </div>

      <div className="max-h-72 overflow-y-auto pr-1">
        <AnimatePresence mode="wait">
          {tab === "audit" && (
            <motion.ul
              key="audit"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="space-y-1.5"
            >
              {[...auditLog].reverse().map((e) => (
                <li
                  key={e.seq}
                  className="rounded-xl border border-cyan-400/15 bg-[#040A17]/90 px-2.5 py-2 text-[11px]"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-500">#{e.seq}</span>
                    <span className={`chip !px-1.5 !py-0 !text-[8.5px] ${ACTOR_TONE[e.actor]}`}>
                      {e.actor}
                    </span>
                    <span className="truncate font-semibold text-white">{e.action}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-500">
                      {new Date(e.wall).toLocaleTimeString("en-GB")}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-300">{e.detail}</div>
                  <div className="mt-1 flex items-center gap-1 font-mono text-[9px] text-slate-500">
                    <Link2 className="h-2.5 w-2.5 text-[#00FF9D]" />
                    {e.prevHash} → {e.hash}
                  </div>
                </li>
              ))}
            </motion.ul>
          )}

          {tab === "dispatches" && (
            <motion.div
              key="dispatches"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
            >
              <div className="mb-2.5 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-cyan-400/25 bg-[#040A17] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Avg Response Time
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#00F0FF] glow-cyan">
                    {avgResp}s
                  </div>
                </div>
                <div className="rounded-xl border border-[#00FF9D]/30 bg-[#00FF9D]/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#00FF9D]">
                    Clinical Time Saved
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#00FF9D]">
                    +{totalSaved}s
                  </div>
                </div>
              </div>
              <div className="divide-y divide-cyan-400/12 text-xs">
                {[...dispatches].reverse().map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate text-slate-200">{d.label}</span>
                    <span className="font-mono text-[#00F0FF]">{d.responseSec}s</span>
                    <span className="font-mono font-bold text-[#00FF9D]">+{d.savedSec}s</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {tab === "events" && (
            <motion.ul
              key="events"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="space-y-1.5 font-mono text-[10.5px]"
            >
              {events.slice(0, 50).map((e) => (
                <li
                  key={e.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-400/15 bg-[#040A17] px-2.5 py-1.5 text-slate-300"
                >
                  <span className="text-slate-500">{formatClock(e.t)}</span>
                  <span className="font-bold text-white">{e.seatLabel}</span>
                  <span
                    className={
                      e.kind === "CODE_BLUE_FAINT"
                        ? "font-bold text-[#FF0055]"
                        : e.kind === "PAIN_ALERT"
                          ? "font-bold text-[#FF5E00]"
                          : e.kind === "SLEEPING_ALERT"
                            ? "font-bold text-[#FFB800]"
                            : "text-[#00F0FF]"
                    }
                  >
                    {e.kind}
                  </span>
                  {e.responseSec !== undefined && (
                    <span className="ml-auto text-[#00FF9D]">{e.responseSec}s</span>
                  )}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
