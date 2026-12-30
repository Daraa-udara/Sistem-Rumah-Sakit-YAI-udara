"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Eye,
  FlaskConical,
  GraduationCap,
  Hand,
  History,
  Layers,
  Lightbulb,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  getEnabledWatchGuardModules,
  getWatchGuardModuleById,
  type WatchGuardModuleId,
  type WatchGuardModuleSpec,
} from "@/lib/modulesCatalog";

export function ModuleIcon({
  id,
  className = "h-4 w-4",
}: {
  id: WatchGuardModuleId;
  className?: string;
}) {
  switch (id) {
    case "rewind":
      return <History className={className} />;
    case "guardian":
      return <Eye className={className} />;
    case "oracle":
      return <TrendingUp className={className} />;
    case "emergency":
      return <ShieldAlert className={className} />;
    case "sandbox":
      return <FlaskConical className={className} />;
    case "sos":
      return <Hand className={className} />;
    case "academy":
      return <GraduationCap className={className} />;
  }
}

export function moduleAccentClasses(accent: WatchGuardModuleSpec["accent"]) {
  switch (accent) {
    case "sky":
      return {
        pill: "border-sky-200 bg-sky-50 text-sky-800",
        iconBg: "border-sky-200 bg-sky-50 text-sky-700",
        activeTab: "border-sky-500 bg-sky-600 text-white",
        border: "border-sky-200/80",
      };
    case "teal":
      return {
        pill: "border-teal-200 bg-teal-50 text-teal-800",
        iconBg: "border-teal-200 bg-teal-50 text-teal-700",
        activeTab: "border-teal-500 bg-teal-600 text-white",
        border: "border-teal-200/80",
      };
    case "violet":
      return {
        pill: "border-violet-200 bg-violet-50 text-violet-800",
        iconBg: "border-violet-200 bg-violet-50 text-violet-700",
        activeTab: "border-violet-500 bg-violet-600 text-white",
        border: "border-violet-200/80",
      };
    case "rose":
      return {
        pill: "border-rose-200 bg-rose-50 text-rose-800",
        iconBg: "border-rose-200 bg-rose-50 text-rose-700",
        activeTab: "border-rose-500 bg-rose-600 text-white",
        border: "border-rose-200/80",
      };
    case "indigo":
      return {
        pill: "border-indigo-200 bg-indigo-50 text-indigo-800",
        iconBg: "border-indigo-200 bg-indigo-50 text-indigo-700",
        activeTab: "border-indigo-500 bg-indigo-600 text-white",
        border: "border-indigo-200/80",
      };
  }
}

export default function ModulePageHeader({ moduleId }: { moduleId: WatchGuardModuleId }) {
  const mod = getWatchGuardModuleById(moduleId);
  const enabledModules = getEnabledWatchGuardModules();
  const styles = moduleAccentClasses(mod.accent);

  return (
    <div className="space-y-3" data-module-header={moduleId}>
      {/* Clean Top Breadcrumb + Sibling Module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 shadow-2xs transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-sky-600" />
            Command Center
          </Link>
          <span className="text-slate-400">/</span>
          <Link
            href="/modules"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            All AI Modules
          </Link>
        </div>

        {/* Quick One-Click Switcher Across Dedicated Module Pages */}
        <nav aria-label="Switch AI Module" className="flex flex-wrap items-center gap-1">
          {enabledModules.map((item) => {
            const active = item.id === moduleId;
            const itemStyles = moduleAccentClasses(item.accent);
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  active
                    ? itemStyles.activeTab
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <ModuleIcon id={item.id} className="h-3 w-3" />
                <span>{item.shortName}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Plain-English Purpose & Quick-Start Card */}
      <div className={`rounded-2xl border bg-white p-4 shadow-2xs sm:p-5 ${styles.border}`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${styles.iconBg}`}
            >
              <ModuleIcon id={mod.id} className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                  {mod.name}
                </h1>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${styles.pill}`}
                >
                  {mod.category}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-700">{mod.summary}</p>
              <p className="text-xs leading-relaxed text-slate-500">{mod.whyItMatters}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-700 lg:max-w-sm lg:shrink-0">
            <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
              How to try this module
            </div>
            <p className="leading-relaxed text-slate-600">{mod.quickStart}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
