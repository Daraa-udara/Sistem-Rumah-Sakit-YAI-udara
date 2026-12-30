"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Flame,
  Moon,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { sendWardCommand, useWardStore } from "@/store/useWardStore";
import { formatClock } from "@/lib/clinicalMath";
import { isAlertStatus, sortSeatsByUrgency } from "@/lib/status";
import { isSilentSosEnabled } from "@/lib/sos/config";
import SosStaffInbox from "@/components/sos/SosStaffInbox";
import type { SeatState } from "@/lib/types";

export default function NurseStationPage() {
  const seats = useWardStore((s) => s.seats);
  const clock = useWardStore((s) => s.clock);
  const nurses = useWardStore((s) => s.nurses);
  const nurseTasks = useWardStore((s) => s.nurseTasks);

  const [zone, setZone] = useState<"ALL" | "A" | "B">("ALL");
  const [completedLog, setCompletedLog] = useState<string[]>([]);

  const alertSeats = useMemo(
    () =>
      sortSeatsByUrgency(seats).filter(
        (s) => isAlertStatus(s.status) && (zone === "ALL" || s.zone === zone),
      ),
    [seats, zone],
  );

  const openHitlTasks = useMemo(
    () => nurseTasks.filter((tk) => !tk.completed && (zone === "ALL" || tk.zone === zone)),
    [nurseTasks, zone],
  );

  const codeBlueCount = alertSeats.filter((s) => s.status === "CRITICAL_FAINT").length;
  const painCount = alertSeats.filter((s) => s.status === "PAIN_DISTRESS").length;
  const sleepCount = alertSeats.filter((s) => s.status === "SLEEPING_WARNING").length;

  const handleDispatchDoctor = (seat: SeatState) => {
    sendWardCommand({
      kind: "scenario",
      seatId: seat.id,
      event: "dispatch_nurse",
      actor: "nurse",
    });
    setCompletedLog((prev) =>
      [`${seat.label} (${seat.patientCode}) · Rushed to Doctor Bay`, ...prev].slice(0, 8),
    );
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([40, 30, 40]);
  };

  const handleMarkChecked = (seat: SeatState) => {
    sendWardCommand({
      kind: "scenario",
      seatId: seat.id,
      event: "mark_checked",
      actor: "nurse",
    });
    setCompletedLog((prev) =>
      [`${seat.label} (${seat.patientCode}) · Verified Safe / Sleeping`, ...prev].slice(0, 8),
    );
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(25);
  };

  const handleCompleteTask = (taskId: string, title: string) => {
    sendWardCommand({ kind: "complete_task", taskId });
    setCompletedLog((prev) => [title, ...prev].slice(0, 8));
  };

  return (
    <div className="mx-auto max-w-md space-y-3.5 p-3.5 pb-20">
      {/* Mobile-First Nurse Station Header */}
      <div className="panel p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="panel-title">Mobile Nurse Station · Live Sync</div>
            <h1 className="mt-0.5 font-display text-xl font-bold text-slate-900">
              Bedside Triage Queue
            </h1>
          </div>
          <div className="flex gap-1.5 text-center text-[10px] font-bold">
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-700">
              <div className="font-mono text-base font-extrabold leading-none">{codeBlueCount}</div>
              <div className="mt-0.5 uppercase">Blue</div>
            </div>
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-orange-700">
              <div className="font-mono text-base font-extrabold leading-none">{painCount}</div>
              <div className="mt-0.5 uppercase">Pain</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-amber-800">
              <div className="font-mono text-base font-extrabold leading-none">{sleepCount}</div>
              <div className="mt-0.5 uppercase">Sleep</div>
            </div>
          </div>
        </div>

        {/* Clean Zone Switcher */}
        <div className="mt-3.5 grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
          {(["ALL", "A", "B"] as const).map((z) => {
            const active = zone === z;
            return (
              <button
                key={z}
                onClick={() => setZone(z)}
                className={`relative rounded-lg py-2 text-xs font-bold transition-colors ${
                  active ? "text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nurse-zone-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-sky-600 shadow-xs"
                  />
                )}
                <span className="relative z-10">{z === "ALL" ? "All Wings" : `Zone ${z}`}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
          <span className="uppercase tracking-wider">On shift:</span>
          {nurses
            .filter((n) => n.onShift)
            .map((n) => (
              <span
                key={n.id}
                className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700"
              >
                {n.name} · {n.zone}
              </span>
            ))}
        </div>
      </div>

      {/* Separate Silent SOS Patient Requests Section (independent of clinical nurse tasks) */}
      {isSilentSosEnabled() && (
        <SosStaffInbox
          variant="nurse"
          externalZoneFilter={zone}
          onRequestZoneChange={setZone}
          defaultDemoRole="nurse"
        />
      )}

      {/* Active Patient Distress Alerts */}
      {alertSeats.length === 0 && openHitlTasks.length === 0 ? (
        <div className="panel grid place-items-center gap-3 p-10 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </span>
          <div className="font-display text-lg font-bold text-slate-900">All Waiting Bays Clear</div>
          <p className="max-w-xs text-xs text-slate-500">
            No patients require bedside intervention. New Code Blue, Pain, or Sleeping alerts from Command Center appear here instantly.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {alertSeats.map((seat) => {
              const isCodeBlue = seat.status === "CRITICAL_FAINT";
              const isPain = seat.status === "PAIN_DISTRESS";
              const elapsedMs = seat.alertStartedAt
                ? Math.max(0, clock - seat.alertStartedAt)
                : 0;

              return (
                <motion.li
                  key={seat.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className={`rounded-2xl border-2 p-4 ${
                    isCodeBlue
                      ? "code-blue-pulse border-rose-400 bg-rose-50"
                      : isPain
                        ? "border-orange-300 bg-orange-50"
                        : "border-amber-300 bg-amber-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div
                        className={`flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${
                          isCodeBlue
                            ? "text-rose-700"
                            : isPain
                              ? "text-orange-700"
                              : "text-amber-800"
                        }`}
                      >
                        {isCodeBlue ? (
                          <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
                        ) : isPain ? (
                          <Flame className="h-3.5 w-3.5" />
                        ) : (
                          <Moon className="h-3.5 w-3.5" />
                        )}
                        {isCodeBlue
                          ? "CODE BLUE · SYNCOPE FAINT"
                          : isPain
                            ? "ACUTE PAIN / GRIMACE"
                            : "SLEEPING CHECK-IN"}
                      </div>
                      <div className="mt-1 font-display text-2xl font-bold text-slate-900">
                        {seat.label}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-slate-600">
                        {seat.patientCode} · {seat.zoneLabel}
                      </div>
                    </div>
                    <div className="font-mono text-xl font-extrabold text-slate-900">
                      {formatClock(elapsedMs)}
                    </div>
                  </div>

                  <div className="mt-2.5 flex gap-3 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px]">
                    <span className="font-semibold text-sky-700">EAR {seat.metrics.ear.toFixed(2)}</span>
                    <span className="font-semibold text-slate-900">TILT {seat.metrics.headTiltDeg.toFixed(1)}°</span>
                    <span className="font-semibold text-orange-600">PAIN {seat.metrics.painScore}%</span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleDispatchDoctor(seat)}
                      className="btn-danger !py-2.5 text-xs font-bold"
                    >
                      <Stethoscope className="h-4 w-4" />
                      Bring to Doctor
                    </button>
                    <button
                      onClick={() => handleMarkChecked(seat)}
                      className="btn-emerald !py-2.5 text-xs font-bold"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Checked
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      {/* Dispatched HITL Tasks */}
      {openHitlTasks.length > 0 && (
        <div className="space-y-2.5">
          <div className="panel-title flex items-center gap-1.5 px-1 !text-violet-700">
            <Bot className="h-3.5 w-3.5" />
            Active Nurse Dispatch Tasks ({openHitlTasks.length})
          </div>
          {openHitlTasks.map((tk) => (
            <div
              key={tk.id}
              className="rounded-2xl border border-violet-300 bg-violet-50 p-4"
            >
              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase text-violet-700">
                <span className="flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  {tk.kind} · Zone {tk.zone}
                </span>
                <span className="font-mono">{tk.seatLabel}</span>
              </div>
              <div className="mt-1 font-display text-base font-bold text-slate-900">{tk.title}</div>
              <p className="mt-1 text-xs text-slate-600">{tk.detail}</p>
              <button
                onClick={() => handleCompleteTask(tk.id, tk.title)}
                className="btn-primary mt-3 w-full !py-2.5 text-xs"
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirm Patient Safely in Care
              </button>
            </div>
          ))}
        </div>
      )}

      {completedLog.length > 0 && (
        <div className="panel p-3.5 text-xs">
          <div className="panel-title mb-2 !text-emerald-700">Completed by You</div>
          <ul className="space-y-1 text-slate-700">
            {completedLog.map((item, i) => (
              <li key={i} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2} />
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-center text-[11px] text-slate-500">
        Synced live via Zustand, BroadcastChannel &amp; Firebase RTDB. Every response is hash-chained to the clinical audit log.
      </p>
    </div>
  );
}
