"use client";

import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Calendar,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Copy,
  FastForward,
  FlaskConical,
  HelpCircle,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  X,
} from "lucide-react";
import { SANDBOX_CONFIG, type SandboxCameraId, type SandboxPlanId } from "@/lib/sandbox/config";
import { buildPlaybackSnapshotAt, explainIncidentWait } from "@/lib/sandbox/engine";
import { useSandboxStore, type SandboxPlaybackSpeed } from "@/lib/sandbox/useSandboxStore";
import type { SandboxPlanConfig } from "@/lib/sandbox/types";
import SandboxRoomSVG from "./SandboxRoomSVG";
import SandboxResultsView from "./SandboxResultsView";

const SandboxRoom3D = lazy(() => import("./SandboxRoom3D"));

interface SandboxWorkspaceProps {
  liveAlertCount: number;
  onReturnToWard: () => void;
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function SandboxWorkspace({
  liveAlertCount,
  onReturnToWard,
}: SandboxWorkspaceProps) {
  const isOpen = useSandboxStore((s) => s.isOpen);
  const activeView = useSandboxStore((s) => s.activeView);
  const workload = useSandboxStore((s) => s.workload);
  const planALocked = useSandboxStore((s) => s.planALocked);
  const plans = useSandboxStore((s) => s.plans);
  const results = useSandboxStore((s) => s.results);
  const dirtyPlanIds = useSandboxStore((s) => s.dirtyPlanIds);
  const errorMessage = useSandboxStore((s) => s.errorMessage);
  const undoStack = useSandboxStore((s) => s.undoStack);
  const cursorSec = useSandboxStore((s) => s.cursorSec);
  const playing = useSandboxStore((s) => s.playing);
  const speed = useSandboxStore((s) => s.speed);
  const active3DPlanId = useSandboxStore((s) => s.active3DPlanId);
  const mobileSelectedPlanId = useSandboxStore((s) => s.mobileSelectedPlanId);
  const show3DLayoutEditor = useSandboxStore((s) => s.show3DLayoutEditor);
  const showScheduleDrawer = useSandboxStore((s) => s.showScheduleDrawer);
  const selectedIncidentId = useSandboxStore((s) => s.selectedIncidentId);
  const showCalculationIncidentId = useSandboxStore((s) => s.showCalculationIncidentId);
  const yieldedToRealEmergency = useSandboxStore((s) => s.yieldedToRealEmergency);

  const store = useSandboxStore;
  const [editing2DPlanId, setEditing2DPlanId] = useState<SandboxPlanId | null>(null);
  const [showWhyBox, setShowWhyBox] = useState(true);

  // Playback animation loop (zero work when paused or closed!)
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen || !playing) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }
    lastTsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTsRef.current) / 1000));
      lastTsRef.current = now;
      store.getState().tickPlayback(dt);
      if (store.getState().playing && store.getState().isOpen) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [isOpen, playing, store]);

  const activePlanIds = useMemo(
    () => (["A", "B", "C"] as SandboxPlanId[]).filter((id) => Boolean(plans[id])),
    [plans],
  );

  // Build synchronized snapshots at cursorSec for every plan with a result
  const snapshots = useMemo(() => {
    const map: Partial<Record<SandboxPlanId, ReturnType<typeof buildPlaybackSnapshotAt>>> = {};
    for (const pid of activePlanIds) {
      const res = results[pid];
      if (res) {
        map[pid] = buildPlaybackSnapshotAt(workload, res, cursorSec);
      }
    }
    return map;
  }, [activePlanIds, results, workload, cursorSec]);

  if (!isOpen) return null;

  const isDirty = dirtyPlanIds.length > 0;
  const plan3D = plans[active3DPlanId] ?? plans.B;
  const snap3D = snapshots[active3DPlanId] ?? snapshots.B ?? snapshots.A;
  const mobilePlanId = plans[mobileSelectedPlanId] ? mobileSelectedPlanId : "A";

  const renderPlanCard = (plan: SandboxPlanConfig) => {
    const locked = plan.id === "A" && planALocked;
    const isPlanDirty = dirtyPlanIds.includes(plan.id);
    return (
      <div
        key={plan.id}
        data-sandbox-plan-card={plan.id}
        className={`rounded-xl border p-3.5 space-y-3 bg-white ${
          plan.id === "A"
            ? "border-slate-300"
            : plan.id === "B"
              ? "border-indigo-300"
              : "border-sky-300"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[11px] font-bold text-white ${
                  plan.id === "A" ? "bg-slate-700" : plan.id === "B" ? "bg-indigo-600" : "bg-sky-600"
                }`}
              >
                {plan.id}
              </span>
              <span className="truncate text-xs font-bold text-slate-900">{plan.name}</span>
            </div>
            {isPlanDirty && (
              <span className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 border border-amber-200">
                Modified · Rerun required
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {plan.id === "A" && (
              <button
                type="button"
                onClick={() => store.getState().setPlanALocked(!planALocked)}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                  locked
                    ? "border-slate-300 bg-slate-100 text-slate-700"
                    : "border-indigo-300 bg-indigo-50 text-indigo-700"
                }`}
                title="Lock Plan A baseline to keep a fair comparison control"
              >
                {locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                {locked ? "Locked" : "Unlocked"}
              </button>
            )}
            {plan.id === "C" && (
              <button
                type="button"
                onClick={() => store.getState().removePlanC()}
                className="rounded border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
                title="Remove Plan C"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Staffing & Capacity Controls */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2">
            <div className="text-[10px] font-mono uppercase text-slate-500">Nurses (1–6)</div>
            <div className="mt-1 flex items-center justify-between">
              <button
                type="button"
                disabled={locked || plan.nurses <= SANDBOX_CONFIG.minNurses}
                onClick={() => store.getState().setPlanNurses(plan.id, plan.nurses - 1)}
                className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                −
              </button>
              <span className="font-mono text-sm font-bold text-slate-900">{plan.nurses}</span>
              <button
                type="button"
                disabled={locked || plan.nurses >= SANDBOX_CONFIG.maxNurses}
                onClick={() => store.getState().setPlanNurses(plan.id, plan.nurses + 1)}
                className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2">
            <div className="text-[10px] font-mono uppercase text-slate-500">Doctor Bays (1–4)</div>
            <div className="mt-1 flex items-center justify-between">
              <button
                type="button"
                disabled={locked || plan.doctorBays <= SANDBOX_CONFIG.minDoctorBays}
                onClick={() => store.getState().setPlanDoctorBays(plan.id, plan.doctorBays - 1)}
                className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                −
              </button>
              <span className="font-mono text-sm font-bold text-slate-900">{plan.doctorBays}</span>
              <button
                type="button"
                disabled={locked || plan.doctorBays >= SANDBOX_CONFIG.maxDoctorBays}
                onClick={() => store.getState().setPlanDoctorBays(plan.id, plan.doctorBays + 1)}
                className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Observation Mode & Assignment Policy */}
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">Observation</div>
            <div className="grid grid-cols-2 rounded-md border border-slate-200 bg-slate-100 p-0.5">
              {(["assisted", "manual"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={locked}
                  onClick={() => store.getState().setPlanObservationMode(plan.id, mode)}
                  className={`rounded py-1 font-semibold capitalize transition ${
                    plan.observationMode === mode
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600"
                  } disabled:opacity-50 cursor-pointer`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">Dispatch Rule</div>
            <div className="grid grid-cols-2 rounded-md border border-slate-200 bg-slate-100 p-0.5">
              {(
                [
                  ["severity_first", "Severity"],
                  ["fifo", "FIFO"],
                ] as const
              ).map(([pol, lbl]) => (
                <button
                  key={pol}
                  type="button"
                  disabled={locked}
                  onClick={() => store.getState().setPlanAssignmentPolicy(plan.id, pol)}
                  className={`rounded py-1 font-semibold transition ${
                    plan.assignmentPolicy === pol
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600"
                  } disabled:opacity-50 cursor-pointer`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Cameras & Scheduled Outages */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-slate-500">
            <span>Assumed Cameras (V1–V4)</span>
            {!locked && (
              <button
                type="button"
                onClick={() =>
                  store.getState().addPlanCameraOutage(plan.id, {
                    id: `v2-outage-${plan.outages.length + 1}`,
                    cameraId: "V2",
                    startSec: 55,
                    endSec: 120,
                  })
                }
                className="text-indigo-600 hover:underline cursor-pointer normal-case font-sans font-semibold"
              >
                + V2 outage (55–120s)
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px]">
            {(["V1", "V2", "V3", "V4"] as SandboxCameraId[]).map((camId) => {
              const on = plan.cameras[camId].enabled;
              return (
                <button
                  key={camId}
                  type="button"
                  disabled={locked}
                  onClick={() => store.getState().togglePlanCamera(plan.id, camId)}
                  className={`rounded border py-1 font-semibold transition ${
                    on
                      ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                      : "border-rose-200 bg-rose-50 text-rose-700 line-through"
                  } disabled:opacity-50 cursor-pointer`}
                >
                  {camId} {on ? "ON" : "OFF"}
                </button>
              );
            })}
          </div>
          {plan.outages.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {plan.outages.map((o) => (
                <span
                  key={o.id}
                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] text-rose-800"
                >
                  <CameraOff className="h-3 w-3" />
                  {o.cameraId} [{o.startSec}s–{o.endSec}s)
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => store.getState().removePlanCameraOutage(plan.id, o.id)}
                      className="text-rose-600 hover:text-rose-900 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Layout Edit Trigger */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="font-mono text-[10px] text-slate-500">
            Layout:{" "}
            {Object.entries(plan.layout).some(([k, v]) => k !== v)
              ? "Custom seats"
              : "Original room"}
          </span>
          <div className="flex items-center gap-1.5">
            {!locked && (
              <button
                type="button"
                onClick={() => {
                  store.getState().setActive3DPlanId(plan.id);
                  store.getState().setShow3DLayoutEditor(true);
                  store.getState().setActiveView("run");
                }}
                className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                <Box className="h-3 w-3" />
                3D Layout
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      data-sandbox-workspace="true"
      aria-label="WatchGuard Hospital Sandbox — What-If Simulation"
      className="scroll-mt-16 rounded-2xl border-2 border-indigo-300/80 bg-white shadow-sm overflow-hidden"
    >
      {/* Persistent Isolation & Live Ward Context Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-950 px-4 py-2 text-white">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-indigo-500/30 border border-indigo-400/40 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-100">
            <FlaskConical className="h-3 w-3" />
            SIMULATION · Synthetic data · No ward changes
          </span>
          <span className="text-xs font-semibold text-indigo-100 hidden sm:inline">
            WatchGuard Hospital Sandbox
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
              liveAlertCount > 0
                ? "bg-rose-600 text-white"
                : "bg-slate-800 text-slate-200"
            }`}
          >
            Live ward: {liveAlertCount} alert{liveAlertCount === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={onReturnToWard}
            className="inline-flex items-center gap-1 rounded-md border border-indigo-400/40 bg-indigo-900/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-800 cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" />
            Return to ward
          </button>
          <button
            type="button"
            onClick={() => store.getState().closeSandbox()}
            aria-label="Close Hospital Sandbox"
            className="rounded-md p-1 text-indigo-200 hover:bg-indigo-900 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Real Ward Emergency Yield Banner */}
      {yieldedToRealEmergency && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            New real ward Code Blue alert detected — Sandbox playback paused automatically so live triage takes priority.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReturnToWard}
              className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
            >
              Jump to Live Ward
            </button>
            <button
              type="button"
              onClick={() => store.getState().dismissRealEmergencyNotice()}
              className="rounded-md border border-rose-300 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer"
            >
              Stay in Sandbox
            </button>
          </div>
        </div>
      )}

      {/* Top Action Strip: 3-Tab Navigation + Guided "30-Patient Rush" CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["build", "1. Build"],
              ["run", "2. Run"],
              ["compare", "3. Compare"],
            ] as const
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              data-sandbox-tab={tabId}
              onClick={() => store.getState().setActiveView(tabId)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                activeView === tabId
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}

          <button
            type="button"
            data-sandbox-rush-cta="true"
            onClick={() =>
              store.getState().loadThirtyPatientRush({ includePlanC: false, autoSwitchView: "run" })
            }
            className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            Try the 30-patient rush
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <span
              data-sandbox-dirty-badge="true"
              className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 font-mono text-[10px] font-bold text-amber-900"
            >
              Inputs changed · Rerun required
            </span>
          )}
          <button
            type="button"
            data-sandbox-run-btn="true"
            onClick={() => store.getState().runAllPlans({ switchToView: activeView === "build" ? "run" : activeView })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {isDirty ? "Rerun Plans" : "Run Paired Plans"}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800">
          Validation error: {errorMessage}
        </div>
      )}

      {/* Main Content Body */}
      <div className="p-4 space-y-4">
        {/* ==================== VIEW 1: BUILD ==================== */}
        {activeView === "build" && (
          <div className="space-y-4" data-sandbox-builder="true">
            {/* Shared Shift Demand Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5 text-indigo-600" />
                    Shared Shift Demand (Identical Across All Plans)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Every plan faces the exact same synthetic participant arrivals and incident schedule — zero hidden random differences.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      store.getState().loadThirtyPatientRush({ includePlanC: false, autoSwitchView: "build" })
                    }
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      workload.id === "rush-30-v1"
                        ? "border-indigo-500 bg-indigo-600 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    30-Patient Rush
                  </button>
                  {(
                    [
                      ["outpatient", "Outpatient Peak"],
                      ["er_surge", "ER Waiting Surge"],
                      ["night_shift", "Night Shift Low-Staff"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => store.getState().loadWavePreset(key, 202601)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        workload.id.startsWith(key)
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => store.getState().toggleShowScheduleDrawer()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                    {showScheduleDrawer ? "Hide schedule" : "View schedule"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 font-mono text-[11px]">
                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="text-[10px] uppercase text-slate-500">Participants</div>
                  <div className="font-bold text-slate-900">{workload.participants.length}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="text-[10px] uppercase text-slate-500">Incidents</div>
                  <div className="font-bold text-slate-900">{workload.incidents.length}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="text-[10px] uppercase text-slate-500">Horizon</div>
                  <div className="font-bold text-slate-900">{workload.assumptions.horizonSec} s</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="text-[10px] uppercase text-slate-500">On-Scene (CB/P/S)</div>
                  <div className="font-bold text-slate-900">
                    {workload.assumptions.onSceneSec.code_blue}/{workload.assumptions.onSceneSec.pain}/{workload.assumptions.onSceneSec.sleep}s
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="text-[10px] uppercase text-slate-500">Bay Service</div>
                  <div className="font-bold text-slate-900">{workload.assumptions.bayServiceSec} s</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="text-[10px] uppercase text-slate-500">Schedule Seed</div>
                  <div className="font-bold text-indigo-700">
                    {workload.isFixedFixture ? workload.fixtureVersion : `#${workload.seed}`}
                  </div>
                </div>
              </div>

              {/* Shared Schedule Proof Table */}
              {showScheduleDrawer && (
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-800">
                    Fixed Incident Schedule Shared Across Plan A, Plan B{plans.C ? ", and Plan C" : ""}
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2 font-mono text-[11px]">
                    {workload.incidents.map((inc) => (
                      <div key={inc.id} className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                        <span className="font-bold text-indigo-700">{inc.id}</span> · {inc.participantId}{" "}
                        ({inc.expectedInitialSeat ?? "Queue"}) ·{" "}
                        <span className="uppercase font-semibold">{inc.kind.replace("_", " ")}</span> @ {inc.onsetSec} s
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* One-Click "Change One Thing" Experiments + Plan C Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-indigo-950 mr-1">Change one thing:</span>
                <button
                  type="button"
                  onClick={() => store.getState().applyOneClickExperiment("add_bay_c")}
                  className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                >
                  + Add Plan C (2nd Doctor Bay)
                </button>
                <button
                  type="button"
                  onClick={() => store.getState().applyOneClickExperiment("outage_v2_b")}
                  className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
                >
                  Simulate V2 Outage (55–120s) on B
                </button>
                <button
                  type="button"
                  onClick={() => store.getState().applyOneClickExperiment("swap_a4_a2_b")}
                  className="rounded-md border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 cursor-pointer"
                >
                  Swap Seats A4 ↔ A2 on B
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={() => store.getState().undoLastPlanEdit()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo
                  </button>
                )}
                {!plans.C && (
                  <button
                    type="button"
                    data-sandbox-add-plan-c="true"
                    onClick={() => store.getState().addPlanCFrom("B")}
                    className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Duplicate B → Plan C
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => store.getState().resetPlansToDefaults()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            </div>

            {/* Plan Cards Grid (2 or 3 columns) */}
            <div className={`grid gap-3 ${plans.C ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
              {renderPlanCard(plans.A)}
              {renderPlanCard(plans.B)}
              {plans.C && renderPlanCard(plans.C)}
            </div>
          </div>
        )}

        {/* ==================== VIEW 2: RUN (SYNCHRONIZED PLAYBACK & ROOMS) ==================== */}
        {activeView === "run" && (
          <div className="space-y-4" data-sandbox-runner="true">
            {/* Synchronized Playback Control Bar */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-sandbox-play-btn="true"
                    onClick={() => store.getState().setPlaying(!playing)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {playing ? "Pause" : "Play"}
                  </button>

                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 font-mono text-[11px]">
                    {SANDBOX_CONFIG.playbackSpeeds.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => store.getState().setSpeed(sp as SandboxPlaybackSpeed)}
                        className={`rounded px-2 py-1 font-bold transition cursor-pointer ${
                          speed === sp ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => store.getState().stepToAdjacentEvent(-1)}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Step to previous discrete event"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => store.getState().stepToAdjacentEvent(1)}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Step to next discrete event"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-sandbox-first-diff="true"
                    onClick={() => store.getState().jumpToFirstDifference()}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  >
                    First difference
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowWhyBox((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                      showWhyBox
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    Why did B2 wait?
                  </button>
                  <button
                    type="button"
                    data-sandbox-3d-toggle="true"
                    onClick={() => store.getState().setShow3DLayoutEditor(!show3DLayoutEditor)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                      show3DLayoutEditor
                        ? "border-indigo-500 bg-indigo-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    3D Layout Editor
                  </button>
                  <button
                    type="button"
                    data-sandbox-jump-results="true"
                    onClick={() => store.getState().jumpToResults()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    Jump to results
                  </button>
                </div>
              </div>

              {/* Scrubber Slider */}
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="font-bold text-indigo-700 tabular-nums w-16" data-sandbox-clock="true">
                  {fmtClock(cursorSec)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={workload.assumptions.horizonSec}
                  step={1}
                  value={Math.round(cursorSec)}
                  onChange={(e) => store.getState().setCursorSec(Number(e.target.value))}
                  aria-label="Simulation timeline scrub slider"
                  className="flex-1 accent-indigo-600 cursor-pointer"
                />
                <span className="text-slate-500 tabular-nums w-14 text-right">
                  {fmtClock(workload.assumptions.horizonSec)}
                </span>
              </div>
            </div>

            {/* Inline Cursor-Respecting "Why did B2 wait?" Explanation Strip (Zero Look-Ahead) */}
            {showWhyBox && results.A && results.B && (
              <div
                data-sandbox-why-panel="true"
                className="hidden lg:block rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-950">
                    Bottleneck Inspector at {fmtClock(cursorSec)} ({Math.round(cursorSec)} s) —{" "}
                    {selectedIncidentId ?? "E003"}
                  </span>
                  <div className="flex items-center gap-1">
                    {workload.incidents.map((inc) => (
                      <button
                        key={inc.id}
                        type="button"
                        onClick={() => store.getState().setSelectedIncidentId(inc.id)}
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
                          (selectedIncidentId ?? "E003") === inc.id
                            ? "bg-amber-700 text-white"
                            : "bg-white text-amber-900 border border-amber-200"
                        }`}
                      >
                        {inc.id} ({inc.expectedInitialSeat ?? inc.participantId})
                      </button>
                    ))}
                  </div>
                </div>
                <div className={`grid gap-2 ${plans.C ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                  {activePlanIds.map((pid) => {
                    const res = results[pid];
                    if (!res) return null;
                    const exp = explainIncidentWait(res, selectedIncidentId ?? "E003", Math.round(cursorSec));
                    if (!exp) return null;
                    return (
                      <div key={pid} className="rounded-lg border border-amber-200/80 bg-white p-2.5 text-[11px] space-y-1">
                        <div className="font-bold text-slate-900">{res.planName}</div>
                        <p className="text-slate-700 leading-snug">{exp.summary}</p>
                        <div className="font-mono text-[10px] text-indigo-800">{exp.formulaBreakdown}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Collapsible Single-Canvas 3D Room & Layout Editor */}
            {show3DLayoutEditor && snap3D && (
              <div className="rounded-xl border border-indigo-200 bg-white p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Box className="h-4 w-4 text-indigo-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      3D Waiting Room &amp; Interactive Chair Editor
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activePlanIds.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => store.getState().setActive3DPlanId(pid)}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer ${
                          active3DPlanId === pid
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        Plan {pid}
                      </button>
                    ))}
                  </div>
                </div>

                <Suspense
                  fallback={
                    <div className="flex h-[310px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-slate-500">
                      Loading 3D Waiting Room Editor…
                    </div>
                  }
                >
                  <SandboxRoom3D
                    plan={plan3D}
                    snapshot={snap3D}
                    travelSpeed={workload.assumptions.travelSpeedUnitsPerSec}
                    editable={!(plan3D.id === "A" && planALocked)}
                    onMoveSeat={(seatId, targetAnchor) => {
                      store.getState().moveSeatInPlan(plan3D.id, seatId, targetAnchor);
                      store.getState().runAllPlans();
                    }}
                    onResetLayout={() => {
                      store.getState().resetPlanLayout(plan3D.id);
                      store.getState().runAllPlans();
                    }}
                    onSelectIncident={(id) => store.getState().setSelectedIncidentId(id)}
                    selectedIncidentId={selectedIncidentId}
                  />
                </Suspense>
              </div>
            )}

            {/* Mobile (< lg) Plan Switcher + Persistent Paired Numbers Strip */}
            <div className="lg:hidden space-y-2.5" data-sandbox-mobile-switcher="true">
              <div className="flex items-center gap-1.5">
                {activePlanIds.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => store.getState().setMobileSelectedPlanId(pid)}
                    className={`flex-1 rounded-lg border py-1.5 text-xs font-bold cursor-pointer ${
                      mobilePlanId === pid
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    Plan {pid}
                  </button>
                ))}
              </div>

              {/* Persistent Paired Numbers Comparison Bar on Mobile */}
              <div
                data-sandbox-mobile-paired-numbers="true"
                className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[10px] tabular-nums"
              >
                {activePlanIds.map((pid) => {
                  const snap = snapshots[pid];
                  const res = results[pid];
                  if (!snap || !res) return null;
                  const busyNurses = snap.nurses.filter((n) => n.status !== "idle").length;
                  return (
                    <div key={pid} className="rounded bg-white p-2 border border-slate-200">
                      <div className="font-bold text-slate-900 truncate">
                        Plan {pid} ({res.frozenPlan.nurses}n/{res.frozenPlan.doctorBays}b)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        CB mean: <strong>{res.metrics.codeBlueMeanResponseSec ?? "—"}s</strong> · BayW:{" "}
                        <strong>{res.metrics.longestCompletedBayWaitSec ?? "—"}s</strong>
                      </div>
                      <div className="text-slate-500">
                        InQ {snap.intakeQueueIds.length} · WaitN {snap.awaitingNurseEventIds.length} · Busy {busyNurses}/{res.frozenPlan.nurses}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Single Full-Width Room on Mobile */}
              {plans[mobilePlanId] && snapshots[mobilePlanId] && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">{plans[mobilePlanId]!.name}</span>
                    <span className="font-mono text-[10px] text-indigo-700">
                      {Object.keys(snapshots[mobilePlanId]!.seatedBySeatId).length}/8 seated · {snapshots[mobilePlanId]!.intakeQueueIds.length} intake
                    </span>
                  </div>
                  <SandboxRoomSVG
                    plan={plans[mobilePlanId]!}
                    snapshot={snapshots[mobilePlanId]!}
                    travelSpeed={workload.assumptions.travelSpeedUnitsPerSec}
                    editable={editing2DPlanId === mobilePlanId && !(mobilePlanId === "A" && planALocked)}
                    onMoveSeat={(seatId, targetAnchor) => {
                      store.getState().moveSeatInPlan(mobilePlanId, seatId, targetAnchor);
                      store.getState().runAllPlans();
                    }}
                    onResetLayout={() => {
                      store.getState().resetPlanLayout(mobilePlanId);
                      store.getState().runAllPlans();
                    }}
                    onSelectIncident={(id) => store.getState().setSelectedIncidentId(id)}
                    selectedIncidentId={selectedIncidentId}
                    compact
                  />
                </div>
              )}
            </div>

            {/* Desktop (>= lg) Synchronized Paired Side-by-Side Rooms */}
            <div
              className={`hidden lg:grid gap-4 ${activePlanIds.length === 3 ? "xl:grid-cols-3 lg:grid-cols-2" : "lg:grid-cols-2"}`}
              data-sandbox-paired-rooms="true"
            >
              {activePlanIds.map((pid) => {
                const plan = plans[pid];
                const snap = snapshots[pid];
                const res = results[pid];
                if (!plan || !snap || !res) return null;
                const busyNurses = snap.nurses.filter((n) => n.status !== "idle").length;
                const occupiedBays = snap.bays.filter(Boolean).length;
                const isEditing2D = editing2DPlanId === pid;
                const locked = pid === "A" && planALocked;

                return (
                  <div
                    key={pid}
                    data-sandbox-room-panel={pid}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[11px] font-bold text-white ${
                              pid === "A" ? "bg-slate-700" : pid === "B" ? "bg-indigo-600" : "bg-sky-600"
                            }`}
                          >
                            {pid}
                          </span>
                          <span className="truncate text-xs font-bold text-slate-900">{plan.name}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                          Nurses {busyNurses}/{plan.nurses} · Bays {occupiedBays}/{plan.doctorBays} · Intake {snap.intakeQueueIds.length} · Awaiting Nurse {snap.awaitingNurseEventIds.length}
                        </div>
                      </div>

                      {!locked && (
                        <button
                          type="button"
                          onClick={() => setEditing2DPlanId(isEditing2D ? null : pid)}
                          className={`rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                            isEditing2D
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {isEditing2D ? "Done seats" : "Edit seats"}
                        </button>
                      )}
                    </div>

                    <SandboxRoomSVG
                      plan={plan}
                      snapshot={snap}
                      travelSpeed={workload.assumptions.travelSpeedUnitsPerSec}
                      editable={isEditing2D && !locked}
                      onMoveSeat={(seatId, targetAnchor) => {
                        store.getState().moveSeatInPlan(pid, seatId, targetAnchor);
                        store.getState().runAllPlans();
                      }}
                      onResetLayout={() => {
                        store.getState().resetPlanLayout(pid);
                        store.getState().runAllPlans();
                      }}
                      onSelectIncident={(id) => store.getState().setSelectedIncidentId(id)}
                      selectedIncidentId={selectedIncidentId}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== VIEW 3: COMPARE (3-PLAN RESULTS & CHARTS) ==================== */}
        {activeView === "compare" && (
          <div className="space-y-3">
            {!plans.C && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-950">
                <span>
                  <strong>Notice a downstream doctor-bay bottleneck?</strong> Add Plan C (e.g., 3 nurses + 2 doctor bays) on the exact same shift to test whether adding a second bay relieves it.
                </span>
                <button
                  type="button"
                  data-sandbox-compare-add-c="true"
                  onClick={() => {
                    store.getState().addPlanCFrom("B");
                    store.getState().runAllPlans({ switchToView: "compare" });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-700 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Add Plan C (3n, 2 bays) &amp; Run
                </button>
              </div>
            )}

            <SandboxResultsView
              workload={workload}
              results={results}
              selectedIncidentId={selectedIncidentId}
              onSelectIncident={(id) => store.getState().setSelectedIncidentId(id)}
              showCalculationIncidentId={showCalculationIncidentId}
              onToggleCalculation={(id) => store.getState().setShowCalculationIncidentId(id)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
