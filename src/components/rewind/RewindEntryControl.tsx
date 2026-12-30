"use client";

import { memo, useEffect, useRef } from "react";
import {
  AlertTriangle,
  Clock,
  Columns2,
  History,
  Play,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import { alertDisplayLabel } from "@/lib/rewind/recorder";
import { useRewindStore } from "@/lib/rewind/useRewindStore";

function RewindEntryControl({
  triggerButtonRef,
}: {
  triggerButtonRef?: React.MutableRefObject<HTMLElement | null>;
}) {
  const incidents = useRewindStore((s) => s.incidents);
  const pickerOpen = useRewindStore((s) => s.pickerOpen);
  const isOpen = useRewindStore((s) => s.isOpen);
  const setPickerOpen = useRewindStore((s) => s.setPickerOpen);
  const openIncident = useRewindStore((s) => s.openIncident);
  const openExample = useRewindStore((s) => s.openExample);
  const openCompare = useRewindStore((s) => s.openCompare);
  const clearReplays = useRewindStore((s) => s.clearReplays);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickerOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen, setPickerOpen]);

  const captureScrollAndFocus = () => {
    if (triggerButtonRef) triggerButtonRef.current = buttonRef.current;
    return typeof window !== "undefined" ? window.scrollY : 0;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={pickerOpen}
        aria-haspopup="dialog"
        onClick={() => setPickerOpen(!pickerOpen)}
        title="WatchGuard Rewind — read-only 3D incident replay & phone comparison"
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-bold transition-colors ${
          isOpen || pickerOpen
            ? "border-sky-500 bg-sky-50 text-sky-800 shadow-2xs"
            : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/60 hover:text-sky-800"
        }`}
      >
        <History className="h-3.5 w-3.5 text-sky-600" />
        <span>Rewind</span>
        <span
          aria-label={`${incidents.length} captured incidents`}
          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
            incidents.length > 0
              ? "bg-sky-600 text-white"
              : "bg-slate-200 text-slate-600"
          }`}
        >
          {incidents.length}
        </span>
      </button>

      {pickerOpen && (
        <div
          role="dialog"
          aria-label="WatchGuard Rewind recent incidents and examples"
          className="absolute right-0 z-50 mt-2 w-[min(92vw,370px)] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
        >
          {/* Section 1: Captured Session Incidents */}
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-sky-600" />
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                Recent Incidents ({incidents.length})
              </span>
            </div>
            {incidents.length > 0 && (
              <button
                type="button"
                onClick={clearReplays}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="h-3 w-3" />
                Clear replays
              </button>
            )}
          </div>

          {incidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600">
              <div className="font-semibold text-slate-800">No session incidents recorded yet.</div>
              <p className="mt-0.5">
                Startup showcase alerts have no fabricated history. Trigger a new Code Blue, Pain, or Sleeping transition in Simulation, Demo CCTV, or Live Camera to capture a real replay.
              </p>
            </div>
          ) : (
            <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
              {incidents.map((inc) => {
                const spanSec = ((inc.endRelMs - inc.startRelMs) / 1000).toFixed(1);
                const wallText = new Date(inc.triggerWallMs).toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                });
                return (
                  <li
                    key={inc.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-[11px] transition-colors hover:border-sky-300 hover:bg-sky-50/40"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display font-bold text-slate-900">
                          {inc.seatLabel}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                            inc.alertStatus === "CRITICAL_FAINT"
                              ? "bg-rose-100 text-rose-700"
                              : inc.alertStatus === "PAIN_DISTRESS"
                                ? "bg-orange-100 text-orange-700"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {alertDisplayLabel(inc.alertStatus)}
                        </span>
                        {inc.completionState === "collecting" && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[9.5px] font-semibold text-sky-700">
                            <Clock className="h-2.5 w-2.5" />
                            Collecting
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-500">
                        <span>{inc.sourceLabel}</span>
                        <span>·</span>
                        <span suppressHydrationWarning>{wallText}</span>
                        <span>·</span>
                        <span>{spanSec}s</span>
                        {inc.availability !== "full_pose" && (
                          <span className="text-amber-700">· {inc.availability.replace("_", " ")}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openIncident(inc.id, captureScrollAndFocus())}
                      className="btn-primary shrink-0 !rounded-lg !px-2.5 !py-1 !text-[10.5px]"
                    >
                      <Play className="h-3 w-3" />
                      Replay
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Section 2: Explicitly Separated Synthetic Examples */}
          <div className="mt-3 border-t border-slate-200 pt-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold uppercase tracking-wider text-violet-700">
                <Sparkles className="h-3 w-3" />
                Try an example (Synthetic)
              </span>
              <span className="text-[10px] text-slate-500">Offline fixtures</span>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => openCompare(captureScrollAndFocus())}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-left transition-colors hover:border-sky-400 hover:bg-sky-100/80"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                    <Columns2 className="h-3.5 w-3.5 text-sky-600" />
                    Compare with phone use
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-600">
                    Side-by-side: A4 syncope slump vs. B1 safe smartphone posture
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10px] font-bold text-sky-700">Open</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => openExample("a4_example", captureScrollAndFocus())}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] font-semibold text-slate-800 hover:border-rose-300 hover:bg-rose-50/50"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                  <span className="truncate">A4 · Alert example</span>
                </button>
                <button
                  type="button"
                  onClick={() => openExample("b1_example", captureScrollAndFocus())}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] font-semibold text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/50"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">B1 · Phone example</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(RewindEntryControl);
