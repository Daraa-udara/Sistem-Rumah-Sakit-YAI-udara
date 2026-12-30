"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Layers, Sparkles } from "lucide-react";
import { getEnabledWatchGuardModules } from "@/lib/modulesCatalog";
import { moduleAccentClasses, ModuleIcon } from "@/components/ModulePageHeader";

export default function ModulesHubPage() {
  const modules = getEnabledWatchGuardModules();

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 pb-16 md:p-6">
      {/* Clean Overview Hero */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700">
              <Layers className="h-3 w-3" />
              WatchGuard Specialized Workspaces
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              AI Safety &amp; Operations Modules
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Each WatchGuard capability lives on its own focused page so the live{" "}
              <strong className="text-slate-900">Command Center</strong> stays calm and easy to
              monitor. Pick any module below to explore what it does and run its interactive demo.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-sky-600" />
            Back to Command Center
          </Link>
        </div>
      </div>

      {/* Spacious Card Gallery */}
      {modules.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No optional AI modules are enabled in this environment. Enable module flags or use the{" "}
          <Link href="/dashboard" className="font-semibold text-sky-700 underline">
            Command Center
          </Link>{" "}
          for live waiting room monitoring.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-modules-hub-grid="true">
          {modules.map((mod) => {
            const styles = moduleAccentClasses(mod.accent);
            return (
              <Link
                key={mod.id}
                href={mod.href}
                data-module-card={mod.id}
                className={`group flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-md ${styles.border}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`grid h-11 w-11 place-items-center rounded-xl border ${styles.iconBg}`}
                    >
                      <ModuleIcon id={mod.id} className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${styles.pill}`}
                    >
                      {mod.category}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-sky-700 transition-colors">
                      {mod.name}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{mod.summary}</p>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-500">{mod.whyItMatters}</p>
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span>Interactive demo: {mod.demoTag}</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 group-hover:text-sky-700">
                    Open {mod.name}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
