"use client";

import { memo, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { History, Link2, ShieldCheck, ShieldX } from "lucide-react";
import { useWardStore, verifyAuditChain } from "@/store/useWardStore";
import { formatClock } from "@/lib/clinicalMath";
import { isRewindEnabled } from "@/lib/rewind/config";
import { useRewindStore } from "@/lib/rewind/useRewindStore";

const ACTOR_TONE: Record<string, string> = {
  agent: "border border-violet-200 bg-violet-50 text-violet-700",
  frontdesk: "border border-sky-200 bg-sky-50 text-sky-700",
  nurse: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  system: "border border-slate-200 bg-slate-100 text-slate-600",
};

function ClinicalAuditLog() {
  const [tab, setTab] = useState<"audit" | "dispatches" | "events">("audit");
  const auditLog = useWardStore((s) => s.audit);
  const dispatches = useWardStore((s) => s.dispatches);
  const events = useWardStore((s) => s.events);
  const rewindEnabled = isRewindEnabled();
  const rewindIncidents = useRewindStore((s) => (rewindEnabled ? s.incidents : null));
  const openRewindIncident = useRewindStore((s) => s.openIncident);
  const valid = useMemo(() => verifyAuditChain(auditLog), [auditLog]);

  const { avgResp, totalSaved } = useMemo(
    () => ({
      avgResp: dispatches.length
        ? Math.round(dispatches.reduce((a, d) => a + d.responseSec, 0) / dispatches.length)
        : 0,
      totalSaved: dispatches.reduce((a, d) => a + d.savedSec, 0),
    }),
    [dispatches],
  );

  return (
    <section className="panel p-4">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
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
                  active ? "text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="audit-neon-tab"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-sky-600 shadow-xs"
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
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-300 bg-rose-50 text-rose-700"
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
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px]"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-500">#{e.seq}</span>
                    <span className={`chip !px-1.5 !py-0 !text-[8.5px] ${ACTOR_TONE[e.actor]}`}>
                      {e.actor}
                    </span>
                    <span className="truncate font-semibold text-slate-900">{e.action}</span>
                    <span
                      suppressHydrationWarning
                      className="ml-auto shrink-0 font-mono text-[10px] text-slate-500"
                    >
                      {new Date(e.wall).toLocaleTimeString("en-GB")}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-700">{e.detail}</div>
                  <div className="mt-1 flex items-center gap-1 font-mono text-[9px] text-slate-500">
                    <Link2 className="h-2.5 w-2.5 text-emerald-600" />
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
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    Avg Response Time
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-700">
                    {avgResp}s
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-700">
                    Clinical Time Saved
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700">
                    +{totalSaved}s
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {[...dispatches].reverse().map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate text-slate-800">{d.label}</span>
                    <span className="font-mono font-semibold text-sky-700">{d.responseSec}s</span>
                    <span className="font-mono font-bold text-emerald-700">+{d.savedSec}s</span>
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
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700"
                >
                  <span className="text-slate-500">{formatClock(e.t)}</span>
                  <span className="font-bold text-slate-900">{e.seatLabel}</span>
                  <span
                    className={
                      e.kind === "CODE_BLUE_FAINT"
                        ? "font-bold text-rose-600"
                        : e.kind === "PAIN_ALERT"
                          ? "font-bold text-orange-600"
                          : e.kind === "SLEEPING_ALERT"
                            ? "font-bold text-amber-700"
                            : "font-semibold text-sky-700"
                    }
                  >
                    {e.kind}
                  </span>
                  {e.responseSec !== undefined && (
                    <span className="ml-auto font-semibold text-emerald-700">{e.responseSec}s</span>
                  )}
                  {rewindEnabled &&
                    rewindIncidents &&
                    (() => {
                      const matched = rewindIncidents.find((inc) => inc.correlatedEventId === e.id);
                      if (!matched) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => openRewindIncident(matched.id, window.scrollY)}
                          className="ml-auto inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-sans text-[10px] font-bold text-sky-800 hover:bg-sky-100"
                        >
                          <History className="h-3 w-3 text-sky-600" />
                          Replay incident
                        </button>
                      );
                    })()}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

export default memo(ClinicalAuditLog);
