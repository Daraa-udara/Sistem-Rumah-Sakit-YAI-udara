"use client";

import { memo, useRef } from "react";
import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";

function GuardianEntryButton({
  triggerButtonRef,
}: {
  triggerButtonRef?: React.MutableRefObject<HTMLElement | null>;
}) {
  const isOpen = useGuardianStore((s) => s.isOpen);
  const summary = useGuardianStore((s) => s.liveSummary);
  const openInspector = useGuardianStore((s) => s.openInspector);
  const closeInspector = useGuardianStore((s) => s.closeInspector);
  const btnRef = useRef<HTMLButtonElement>(null);

  const tone = summary.headlineBadgeTone;
  const Icon =
    tone === "critical" || tone === "warning"
      ? ShieldAlert
      : tone === "ok"
        ? ShieldCheck
        : ShieldQuestion;

  const badgeToneClass =
    tone === "critical"
      ? "bg-rose-600 text-white"
      : tone === "warning"
        ? "bg-amber-500 text-white"
        : tone === "ok"
          ? "bg-emerald-600 text-white"
          : tone === "info"
            ? "bg-sky-600 text-white"
            : "bg-slate-200 text-slate-700";

  return (
    <button
      ref={btnRef}
      type="button"
      aria-expanded={isOpen}
      onClick={() => {
        if (triggerButtonRef) triggerButtonRef.current = btnRef.current;
        if (isOpen) closeInspector();
        else openInspector();
      }}
      title="Guardian Vision — on-device signal health & 3D blind-spot coverage planner"
      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-bold transition-colors ${
        isOpen
          ? "border-teal-500 bg-teal-50 text-teal-900 shadow-2xs"
          : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-900"
      }`}
    >
      <Icon
        className={`h-3.5 w-3.5 ${
          tone === "critical"
            ? "text-rose-600"
            : tone === "warning"
              ? "text-amber-600"
              : tone === "ok"
                ? "text-emerald-600"
                : "text-teal-600"
        }`}
      />
      <span>Guardian Vision</span>
      <span
        data-guardian-summary-pill="true"
        className={`rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none ${badgeToneClass}`}
      >
        {summary.headlineBadgeText}
      </span>
    </button>
  );
}

export default memo(GuardianEntryButton);
