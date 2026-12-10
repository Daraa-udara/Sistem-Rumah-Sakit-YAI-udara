"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SlidersHorizontal, X } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { SIM_SPEEDS, speedHint } from "@/lib/simulation";
import type { ClinicalSettings } from "@/lib/types";

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const current = useWardStore((s) => s.settings);
  const updateSettings = useWardStore((s) => s.updateSettings);
  const appendAudit = useWardStore((s) => s.appendAudit);
  const [draft, setDraft] = useState<ClinicalSettings>(current);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = () => {
    updateSettings(draft);
    appendAudit(
      "frontdesk",
      "clinical_policy_updated",
      `TimeWarp=${draft.timeWarpMode}, EAR<${draft.earClosedThreshold}, FaintTilt>=${draft.headTiltFaintDeg}°, Pain>=${draft.painThreshold}%, PA=${draft.paLanguage}`,
    );
    onClose();
  };

  const field =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none transition-colors focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Clinical Triage Settings"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Clinical Vision &amp; Triage Thresholds
              </h2>
              <p className="text-[11px] text-slate-500">
                MediaPipe biometric limits, Time-Warp timer &amp; bilingual PA alerts
              </p>
            </div>
          </div>
          <button
            className="btn-ghost !h-8 !w-8 !rounded-lg !p-0"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Judge Time-Warp Mode */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <div className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-amber-800">
              Eyes-Closed Sleeping Check-In Timer (Time-Warp)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, timeWarpMode: "REAL_5M" })}
                className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                  draft.timeWarpMode === "REAL_5M"
                    ? "border-sky-500 bg-sky-50 text-sky-800 ring-1 ring-sky-200"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <div>Real Hospital Mode</div>
                <div className="mt-0.5 font-mono text-[10px] opacity-80">5 minutes (300s)</div>
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, timeWarpMode: "JUDGE_5S" })}
                className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                  draft.timeWarpMode === "JUDGE_5S"
                    ? "border-amber-500 bg-amber-100 text-amber-900 ring-1 ring-amber-200"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <div>Judge Demo Mode</div>
                <div className="mt-0.5 font-mono text-[10px] opacity-80">5 seconds (Time-Warp)</div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">EAR Closed</span>
              <input
                type="number"
                step={0.01}
                min={0.1}
                max={0.26}
                className={field}
                value={draft.earClosedThreshold}
                onChange={(e) =>
                  setDraft({ ...draft, earClosedThreshold: Number(e.target.value) })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">Faint Tilt (°)</span>
              <input
                type="number"
                min={18}
                max={45}
                className={field}
                value={draft.headTiltFaintDeg}
                onChange={(e) =>
                  setDraft({ ...draft, headTiltFaintDeg: Number(e.target.value) })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">Pain Index (%)</span>
              <input
                type="number"
                min={40}
                max={90}
                className={field}
                value={draft.painThreshold}
                onChange={(e) => setDraft({ ...draft, painThreshold: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">
                Voice PA Language
              </span>
              <select
                className={field}
                value={draft.paLanguage}
                onChange={(e) =>
                  setDraft({ ...draft, paLanguage: e.target.value as "en-US" | "id-ID" })
                }
              >
                <option value="en-US">English (en-US)</option>
                <option value="id-ID">Bahasa Indonesia (id-ID)</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">
                Code Blue SLA (sec)
              </span>
              <input
                type="number"
                min={10}
                max={90}
                className={field}
                value={draft.codeBlueSlaSec}
                onChange={(e) =>
                  setDraft({ ...draft, codeBlueSlaSec: Number(e.target.value) })
                }
              />
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">
              2D Surge Simulator Clock Speed
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {SIM_SPEEDS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setDraft({ ...draft, demoSpeed: v })}
                  title={speedHint(v)}
                  className={`rounded-lg py-1.5 font-mono text-xs font-bold transition-all ${
                    draft.demoSpeed === v
                      ? "bg-sky-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {v}×
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={draft.privacyWireframe}
                onChange={(e) => setDraft({ ...draft, privacyWireframe: e.target.checked })}
                className="accent-emerald-600"
              />
              Zero-Video Privacy Wireframe
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={draft.voicePaEnabled}
                onChange={(e) => setDraft({ ...draft, voicePaEnabled: e.target.checked })}
                className="accent-sky-600"
              />
              Bilingual Voice PA Alerts
            </label>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save}>
            Save Clinical Policy
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
