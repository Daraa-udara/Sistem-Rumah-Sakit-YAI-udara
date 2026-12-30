"use client";

import React from "react";
import { FlaskConical } from "lucide-react";
import { useSandboxStore } from "@/lib/sandbox/useSandboxStore";

export default function SandboxEntryControl() {
  const isOpen = useSandboxStore((s) => s.isOpen);
  const openSandbox = useSandboxStore((s) => s.openSandbox);
  const closeSandbox = useSandboxStore((s) => s.closeSandbox);

  const handleClick = () => {
    if (isOpen) {
      closeSandbox();
      return;
    }
    openSandbox();
    setTimeout(() => {
      const el = document.querySelector('[data-sandbox-workspace="true"]');
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      data-sandbox-entry="true"
      aria-expanded={isOpen}
      title="Open WatchGuard Hospital Sandbox — deterministic what-if staffing, layout & camera simulator"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
        isOpen
          ? "border-indigo-500 bg-indigo-600 text-white shadow-sm"
          : "border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-100"
      }`}
    >
      <FlaskConical className="h-3.5 w-3.5" strokeWidth={2} />
      <span>Hospital Sandbox</span>
    </button>
  );
}
