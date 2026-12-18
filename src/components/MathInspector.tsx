"use client";

import { memo, useMemo } from "react";
import katex from "katex";
import { CheckCircle2, Cpu, ShieldAlert, Sigma, Smartphone } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";

const EAR_FORMULA = String.raw`\mathrm{EAR} = \frac{\|p_2 - p_6\| + \|p_3 - p_5\|}{2\,\|p_1 - p_4\|}`;
const TILT_FORMULA = String.raw`\theta_{\mathrm{tilt}} = \arctan\!\left(\frac{|x_{\mathrm{nose}} - x_{\mathrm{mid}}|}{\max(0.01,\,y_{\mathrm{mid}} - y_{\mathrm{nose}})}\right) \cdot \frac{180}{\pi}`;
const PAIN_FORMULA = String.raw`P_{\mathrm{pain}} = 100 \cdot \mathrm{clamp}\!\left(0.32\,b_{\mathrm{brow}} + 0.28\,b_{\mathrm{sneer}} + 0.22\,b_{\mathrm{stretch}} + 0.18\,b_{\mathrm{jaw}}\right)`;

function renderLatex(tex: string): string {
  try {
    return katex.renderToString(tex, {
      displayMode: true,
      throwOnError: false,
      strict: "ignore",
    });
  } catch {
    return tex;
  }
}

/** Static memoized KaTeX equations used on both Landing Page and Dashboard MathInspector. */
export function useClinicalLatex() {
  return useMemo(
    () => ({
      earHtml: renderLatex(EAR_FORMULA),
      tiltHtml: renderLatex(TILT_FORMULA),
      painHtml: renderLatex(PAIN_FORMULA),
    }),
    [],
  );
}

/** Live Clinical Math Inspector bound atomically to the focused seat inside Command Center. */
function MathInspector() {
  const seat = useWardStore(
    (s) => s.seats.find((item) => item.id === s.selectedSeatId) ?? s.seats[0],
  );
  const settings = useWardStore((s) => s.settings);
  const { earHtml, tiltHtml, painHtml } = useClinicalLatex();

  const meta = getStatusMeta(seat.status);
  const sleepLimit =
    settings.timeWarpMode === "JUDGE_5S" ? settings.sleepJudgeSec : settings.sleepRealSec;

  const eyesClosed = seat.metrics.ear < settings.earClosedThreshold;
  const headSlumped = seat.metrics.headTiltDeg >= settings.headTiltFaintDeg;
  const painHigh = seat.metrics.painScore >= settings.painThreshold || seat.metrics.chestClutchDetected;
  const phoneGuard = seat.postureContext === "LOOKING_DOWN_PHONE" && seat.status === "SAFE";
  const sleepTriggered = eyesClosed && !headSlumped && seat.metrics.eyesClosedSec >= sleepLimit;
  const syncopeTriggered = eyesClosed && headSlumped;

  const rules = [
    {
      label: `Eyes Closed (EAR < ${settings.earClosedThreshold.toFixed(2)})`,
      value: seat.metrics.ear.toFixed(2),
      active: eyesClosed,
      tone: "amber",
    },
    {
      label: `Cervical Slump (Tilt ≥ ${settings.headTiltFaintDeg}°)`,
      value: `${seat.metrics.headTiltDeg.toFixed(1)}°`,
      active: headSlumped,
      tone: "rose",
    },
    {
      label: `Facial Pain / Clutch (≥ ${settings.painThreshold}%)`,
      value: `${seat.metrics.painScore}%`,
      active: painHigh,
      tone: "orange",
    },
    {
      label: `Eyes-Closed Timer (Limit ${sleepLimit}s)`,
      value: `${seat.metrics.eyesClosedSec.toFixed(1)}s`,
      active: sleepTriggered,
      tone: "amber",
    },
    {
      label: "Phone-Lookdown Anti-False-Positive Filter",
      value: phoneGuard ? "SUPPRESSED SAFE" : "STANDBY",
      active: phoneGuard,
      tone: "sky",
    },
    {
      label: "Instant 2.0s Syncope Code Blue Gate",
      value: syncopeTriggered ? "CODE BLUE" : "CLEAR",
      active: syncopeTriggered,
      tone: "rose",
    },
  ] as const;

  return (
    <section className="panel space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700">
            <Sigma className="h-4 w-4" />
          </span>
          <div>
            <h2 className="panel-title">Clinical Biometric Math Inspector</h2>
            <p className="text-[11px] text-slate-600">
              Deterministic MediaPipe equations evaluated locally for{" "}
              <span className="font-mono font-bold text-sky-700">{seat.label}</span> ({seat.patientCode})
            </p>
          </div>
        </div>
        <span
          className="chip border font-mono text-[10.5px] font-bold"
          style={{
            borderColor: `${meta.hex}55`,
            color: meta.hex,
            backgroundColor: `${meta.hex}12`,
          }}
        >
          {meta.shortLabel}
        </span>
      </div>

      {/* Memoized KaTeX Formula Cards */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>1. Euclidean Eye Aspect Ratio</span>
            <span className="font-mono tabular-nums text-sky-700">EAR {seat.metrics.ear.toFixed(2)}</span>
          </div>
          <div
            className="mt-2 overflow-x-auto py-1 text-slate-900 [&_.katex-display]:!my-1 [&_.katex]:text-[13px]"
            dangerouslySetInnerHTML={{ __html: earHtml }}
          />
        </div>

        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>2. Cervical Head Slump Angle</span>
            <span className="font-mono tabular-nums text-rose-600">{seat.metrics.headTiltDeg.toFixed(1)}°</span>
          </div>
          <div
            className="mt-2 overflow-x-auto py-1 text-slate-900 [&_.katex-display]:!my-1 [&_.katex]:text-[12px]"
            dangerouslySetInnerHTML={{ __html: tiltHtml }}
          />
        </div>

        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>3. Weighted Grimace Pain Index</span>
            <span className="font-mono tabular-nums text-orange-600">{seat.metrics.painScore}%</span>
          </div>
          <div
            className="mt-2 overflow-x-auto py-1 text-slate-900 [&_.katex-display]:!my-1 [&_.katex]:text-[11.5px]"
            dangerouslySetInnerHTML={{ __html: painHtml }}
          />
        </div>
      </div>

      {/* Live Boolean Clinical Decision Matrix */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rules.map((r) => {
          const activeStyles =
            r.tone === "rose"
              ? "border-rose-300 bg-rose-50 text-rose-800"
              : r.tone === "orange"
                ? "border-orange-300 bg-orange-50 text-orange-800"
                : r.tone === "amber"
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-sky-300 bg-sky-50 text-sky-800";
          return (
            <div
              key={r.label}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] transition-colors ${
                r.active ? activeStyles : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {r.tone === "sky" && r.active ? (
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                ) : r.active ? (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                )}
                <span className="truncate font-semibold">{r.label}</span>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums">
                {r.value}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Clean KaTeX formula strip embedded inside the Landing Page architecture section. */
export const LandingMathShowcase = memo(function LandingMathShowcase() {
  const { earHtml, tiltHtml, painHtml } = useClinicalLatex();
  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700">
            <Cpu className="h-3.5 w-3.5" />
          </span>
          <div>
            <div className="font-display text-sm font-bold text-slate-900">
              Deterministic Clinical Vision Equations
            </div>
            <div className="text-[11px] text-slate-500">
              Evaluated locally on MediaPipe 468-point FaceLandmarker &amp; 33-point PoseLandmarker coordinates
            </div>
          </div>
        </div>
        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700">
          Zero Black-Box Hallucination
        </span>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700">
            Eye Aspect Ratio (Closed &lt; 0.18)
          </div>
          <div
            className="mt-2 overflow-x-auto text-slate-900 [&_.katex-display]:!my-1 [&_.katex]:text-[13px]"
            dangerouslySetInnerHTML={{ __html: earHtml }}
          />
          <p className="mt-1.5 text-[11px] text-slate-600">
            Pairs with blink blendshapes to suppress false alarms while patients look down at phones.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-600">
            Syncope Slump Gate (Tilt ≥ 28°)
          </div>
          <div
            className="mt-2 overflow-x-auto text-slate-900 [&_.katex-display]:!my-1 [&_.katex]:text-[12px]"
            dangerouslySetInnerHTML={{ __html: tiltHtml }}
          />
          <p className="mt-1.5 text-[11px] text-slate-600">
            Closed eyes combined with lateral head roll sustained ≥ 2.0s triggers immediate Code Blue.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-orange-600">
            Acute Pain Index (Grimace ≥ 62%)
          </div>
          <div
            className="mt-2 overflow-x-auto text-slate-900 [&_.katex-display]:!my-1 [&_.katex]:text-[11.5px]"
            dangerouslySetInnerHTML={{ __html: painHtml }}
          />
          <p className="mt-1.5 text-[11px] text-slate-600">
            Combines facial distress blendshapes with PoseLandmarker chest or temple clutching detection.
          </p>
        </div>
      </div>
    </div>
  );
});

export default memo(MathInspector);
