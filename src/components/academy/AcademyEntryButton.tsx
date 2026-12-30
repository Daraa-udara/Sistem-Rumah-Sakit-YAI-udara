"use client";

import React from "react";
import { GraduationCap } from "lucide-react";
import { isAcademyEnabled } from "@/lib/academy/config";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";

export default function AcademyEntryButton() {
  const enabled = isAcademyEnabled();
  const isOpen = useAcademyStore((s) => s.isOpen);
  const openAcademy = useAcademyStore((s) => s.openAcademy);
  const closeAcademy = useAcademyStore((s) => s.closeAcademy);

  if (!enabled) return null;

  const handleClick = () => {
    if (isOpen) {
      closeAcademy();
      return;
    }
    openAcademy();
    setTimeout(() => {
      const el = document.querySelector('[data-academy-workspace="true"]');
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  return (
    <button
      type="button"
      data-academy-entry="true"
      aria-expanded={isOpen}
      onClick={handleClick}
      title="Open WatchGuard Academy — Emergency Training Mode (synthetic practice shifts & decision replay)"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
        isOpen
          ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
          : "border-indigo-200 bg-indigo-50/85 text-indigo-800 hover:border-indigo-300 hover:bg-indigo-100"
      }`}
    >
      <GraduationCap className="h-3.5 w-3.5" />
      <span>Academy</span>
    </button>
  );
}
