"use client";

import { memo, useRef } from "react";
import { ShieldAlert } from "lucide-react";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";

function EmergencyEntryControl({
  triggerButtonRef,
}: {
  triggerButtonRef?: React.MutableRefObject<HTMLElement | null>;
}) {
  const viewMode = useEmergencyStore((s) => s.live.viewMode);
  const episodes = useEmergencyStore((s) => s.live.episodes);
  const demoActive = useEmergencyStore((s) => s.demo.active);
  const openCommandPanel = useEmergencyStore((s) => s.openCommandPanel);
  const minimizeCommandPanel = useEmergencyStore((s) => s.minimizeCommandPanel);
  const btnRef = useRef<HTMLButtonElement>(null);

  const criticalCount = episodes.filter((e) => e.phase === "critical_active").length;
  const isExpanded = viewMode === "expanded" || demoActive;

  return (
    <button
      ref={btnRef}
      type="button"
      data-emergency-entry="true"
      aria-expanded={isExpanded}
      onClick={() => {
        if (triggerButtonRef) triggerButtonRef.current = btnRef.current;
        if (isExpanded) minimizeCommandPanel();
        else openCommandPanel();
      }}
      title="Emergency Command Mode — Code Blue incident focus, timers, and deliberate nurse dispatch"
      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 ${
        isExpanded
          ? "border-rose-500 bg-rose-600 text-white shadow-2xs"
          : criticalCount > 0
            ? "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
            : "border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:text-rose-700"
      }`}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
      <span>Emergency Command</span>
      {demoActive ? (
        <span className="rounded-full bg-white/25 px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none text-white">
          DEMO
        </span>
      ) : (
        <span
          className={`rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none tabular-nums ${
            isExpanded
              ? "bg-white/20 text-white"
              : criticalCount > 0
                ? "bg-rose-600 text-white"
                : "bg-slate-200 text-slate-700"
          }`}
        >
          {criticalCount}
        </span>
      )}
    </button>
  );
}

export default memo(EmergencyEntryControl);
