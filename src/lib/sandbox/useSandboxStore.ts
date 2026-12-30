"use client";

import { create } from "zustand";
import { SANDBOX_CONFIG, type SandboxCameraId, type SandboxPlanId, type SandboxSeatId } from "./config";
import { createOriginalLayout, moveOrSwapSeatInLayout } from "./layout";
import {
  clonePlanWithId,
  createDefaultCameras,
  createPresetPlanPair,
  createRushPlans,
  createThirtyPatientRushWorkload,
  generateSeededWorkload,
} from "./presets";
import { findFirstDifferenceSec, runSandboxPlan, validateSandboxPlan, validateSandboxWorkload } from "./engine";
import type {
  SandboxAnchorId,
  SandboxAssignmentPolicy,
  SandboxCameraOutage,
  SandboxObservationMode,
  SandboxPlanConfig,
  SandboxPlanResult,
  SandboxWorkload,
} from "./types";

export type SandboxActiveView = "build" | "run" | "compare";
export type SandboxPlaybackSpeed = 1 | 5 | 15 | 30;

export interface SandboxSavedComparison {
  id: string;
  savedAtIso: string;
  workloadName: string;
  workloadId: string;
  seed: number;
  planNames: Record<string, string>;
  codeBlueMeans: Record<string, number | null>;
  longestBayWaits: Record<string, number | null>;
}

interface SandboxUndoEntry {
  planId: SandboxPlanId;
  previous: SandboxPlanConfig;
}

interface SandboxStoreState {
  isOpen: boolean;
  activeView: SandboxActiveView;
  workload: SandboxWorkload;
  planALocked: boolean;
  plans: {
    A: SandboxPlanConfig;
    B: SandboxPlanConfig;
    C: SandboxPlanConfig | null;
  };
  results: Partial<Record<SandboxPlanId, SandboxPlanResult>>;
  dirtyPlanIds: SandboxPlanId[];
  errorMessage: string | null;
  undoStack: SandboxUndoEntry[];
  history: SandboxSavedComparison[];

  // Playback & UI inspection state
  cursorSec: number;
  playing: boolean;
  speed: SandboxPlaybackSpeed;
  active3DPlanId: SandboxPlanId;
  mobileSelectedPlanId: SandboxPlanId;
  show3DLayoutEditor: boolean;
  showScheduleDrawer: boolean;
  selectedIncidentId: string | null;
  showCalculationIncidentId: string | null;
  yieldedToRealEmergency: boolean;

  // Actions
  openSandbox: () => void;
  closeSandbox: () => void;
  setActiveView: (view: SandboxActiveView) => void;
  setPlanALocked: (locked: boolean) => void;
  toggleShowScheduleDrawer: () => void;
  setShow3DLayoutEditor: (show: boolean) => void;
  setActive3DPlanId: (planId: SandboxPlanId) => void;
  setMobileSelectedPlanId: (planId: SandboxPlanId) => void;
  setSelectedIncidentId: (eventId: string | null) => void;
  setShowCalculationIncidentId: (eventId: string | null) => void;

  // Workload & Presets
  loadThirtyPatientRush: (opts?: { includePlanC?: boolean; autoSwitchView?: SandboxActiveView }) => void;
  loadWavePreset: (preset: "outpatient" | "er_surge" | "night_shift", seed?: number) => void;
  updateWorkloadSeedAndRegenerate: (seed: number, participantCount?: number, arrivalPattern?: "burst" | "staggered") => void;
  updateSharedAssumptions: (patch: Partial<SandboxWorkload["assumptions"]>) => void;

  // Plan Editing (always marks prior results stale until rerun!)
  updatePlan: (planId: SandboxPlanId, updater: (prev: SandboxPlanConfig) => SandboxPlanConfig) => void;
  setPlanNurses: (planId: SandboxPlanId, nurses: number) => void;
  setPlanDoctorBays: (planId: SandboxPlanId, bays: number) => void;
  setPlanObservationMode: (planId: SandboxPlanId, mode: SandboxObservationMode) => void;
  setPlanAssignmentPolicy: (planId: SandboxPlanId, policy: SandboxAssignmentPolicy) => void;
  togglePlanCamera: (planId: SandboxPlanId, cameraId: SandboxCameraId) => void;
  addPlanCameraOutage: (planId: SandboxPlanId, outage: SandboxCameraOutage) => void;
  removePlanCameraOutage: (planId: SandboxPlanId, outageId: string) => void;
  moveSeatInPlan: (planId: SandboxPlanId, seatId: SandboxSeatId, targetAnchor: SandboxAnchorId) => void;
  resetPlanLayout: (planId: SandboxPlanId) => void;
  addPlanCFrom: (sourceId: "A" | "B") => void;
  removePlanC: () => void;
  undoLastPlanEdit: () => void;
  resetPlansToDefaults: () => void;

  // Guided one-click "Change one thing" experiments
  applyOneClickExperiment: (
    experiment: "add_nurse_b" | "add_bay_c" | "outage_v2_b" | "swap_a4_a2_b" | "manual_plan_a",
  ) => void;

  // Simulation execution & playback
  runAllPlans: (opts?: { switchToView?: SandboxActiveView }) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: SandboxPlaybackSpeed) => void;
  setCursorSec: (sec: number) => void;
  tickPlayback: (dtSec: number) => void;
  stepToAdjacentEvent: (direction: -1 | 1) => void;
  jumpToFirstDifference: () => void;
  jumpToResults: () => void;

  // Isolation & Safety
  pauseForRealEmergency: () => void;
  dismissRealEmergencyNotice: () => void;
  resetSession: () => void;
}

function createInitialState() {
  const workload = createThirtyPatientRushWorkload();
  const { planA, planB } = createRushPlans();
  return {
    isOpen: false,
    activeView: "build" as SandboxActiveView,
    workload,
    planALocked: true,
    plans: {
      A: planA,
      B: planB,
      C: null as SandboxPlanConfig | null,
    },
    results: {} as Partial<Record<SandboxPlanId, SandboxPlanResult>>,
    dirtyPlanIds: ["A", "B"] as SandboxPlanId[],
    errorMessage: null as string | null,
    undoStack: [] as SandboxUndoEntry[],
    history: [] as SandboxSavedComparison[],
    cursorSec: 0,
    playing: false,
    speed: 15 as SandboxPlaybackSpeed,
    active3DPlanId: "B" as SandboxPlanId,
    mobileSelectedPlanId: "A" as SandboxPlanId,
    show3DLayoutEditor: false,
    showScheduleDrawer: false,
    selectedIncidentId: "E003" as string | null,
    showCalculationIncidentId: null as string | null,
    yieldedToRealEmergency: false,
  };
}

function executePlans(
  workload: SandboxWorkload,
  plans: { A: SandboxPlanConfig; B: SandboxPlanConfig; C: SandboxPlanConfig | null },
): { results: Partial<Record<SandboxPlanId, SandboxPlanResult>>; error: string | null } {
  const wlErrors = validateSandboxWorkload(workload);
  if (wlErrors.length > 0) return { results: {}, error: wlErrors[0] };

  const activeList: SandboxPlanConfig[] = [plans.A, plans.B];
  if (plans.C) activeList.push(plans.C);

  for (const plan of activeList) {
    const pErrors = validateSandboxPlan(plan, workload.assumptions.horizonSec);
    if (pErrors.length > 0) return { results: {}, error: pErrors[0] };
  }

  const out: Partial<Record<SandboxPlanId, SandboxPlanResult>> = {};
  for (const plan of activeList) {
    out[plan.id] = runSandboxPlan(workload, plan);
  }
  return { results: out, error: null };
}

export const useSandboxStore = create<SandboxStoreState>((set, get) => ({
  ...createInitialState(),

  openSandbox: () => {
    const state = get();
    // Pre-run default plans on first open if not yet run so Run/Compare are immediately ready
    if (Object.keys(state.results).length === 0) {
      const { results, error } = executePlans(state.workload, state.plans);
      set({
        isOpen: true,
        results,
        dirtyPlanIds: error ? ["A", "B"] : [],
        errorMessage: error,
        yieldedToRealEmergency: false,
      });
    } else {
      set({ isOpen: true, yieldedToRealEmergency: false });
    }
  },

  closeSandbox: () => set({ isOpen: false, playing: false }),

  setActiveView: (view) => set({ activeView: view, playing: view === "run" ? get().playing : false }),

  setPlanALocked: (locked) => set({ planALocked: locked }),

  toggleShowScheduleDrawer: () => set((s) => ({ showScheduleDrawer: !s.showScheduleDrawer })),

  setShow3DLayoutEditor: (show) => set({ show3DLayoutEditor: show }),

  setActive3DPlanId: (planId) => set({ active3DPlanId: planId }),

  setMobileSelectedPlanId: (planId) => set({ mobileSelectedPlanId: planId }),

  setSelectedIncidentId: (eventId) => set({ selectedIncidentId: eventId }),

  setShowCalculationIncidentId: (eventId) => set({ showCalculationIncidentId: eventId }),

  loadThirtyPatientRush: (opts) => {
    const workload = createThirtyPatientRushWorkload();
    const { planA, planB, planC } = createRushPlans();
    const plans = {
      A: planA,
      B: planB,
      C: opts?.includePlanC ? planC : null,
    };
    const { results, error } = executePlans(workload, plans);
    const saved: SandboxSavedComparison[] = error
      ? get().history
      : [
          {
            id: `cmp-${Date.now()}`,
            savedAtIso: new Date().toISOString(),
            workloadName: workload.name,
            workloadId: workload.id,
            seed: workload.seed,
            planNames: {
              A: planA.name,
              B: planB.name,
              ...(plans.C ? { C: plans.C.name } : {}),
            },
            codeBlueMeans: {
              A: results.A?.metrics.codeBlueMeanResponseSec ?? null,
              B: results.B?.metrics.codeBlueMeanResponseSec ?? null,
              ...(results.C ? { C: results.C.metrics.codeBlueMeanResponseSec } : {}),
            },
            longestBayWaits: {
              A: results.A?.metrics.longestCompletedBayWaitSec ?? null,
              B: results.B?.metrics.longestCompletedBayWaitSec ?? null,
              ...(results.C ? { C: results.C.metrics.longestCompletedBayWaitSec } : {}),
            },
          },
          ...get().history,
        ].slice(0, 5);

    set({
      isOpen: true,
      workload,
      planALocked: true,
      plans,
      results,
      dirtyPlanIds: [],
      errorMessage: error,
      activeView: opts?.autoSwitchView ?? "run",
      cursorSec: 63, // Highlight 01:03 immediately on rush launch (or user can Play from 0)
      playing: false,
      selectedIncidentId: "E003",
      active3DPlanId: "B",
      mobileSelectedPlanId: "A",
      history: saved,
      undoStack: [],
    });
  },

  loadWavePreset: (preset, seed) => {
    const useSeed = seed ?? Math.floor(100000 + Math.random() * 899999);
    const workload = generateSeededWorkload({ preset, seed: useSeed });
    const { planA, planB } = createPresetPlanPair(preset);
    const plans = { A: planA, B: planB, C: null as SandboxPlanConfig | null };
    set({
      workload,
      plans,
      dirtyPlanIds: ["A", "B"],
      playing: false,
      cursorSec: 0,
      errorMessage: null,
      selectedIncidentId: workload.incidents[0]?.id ?? null,
      undoStack: [],
    });
  },

  updateWorkloadSeedAndRegenerate: (seed, participantCount, arrivalPattern) => {
    const cur = get().workload;
    const preset: "outpatient" | "er_surge" | "night_shift" = cur.id.startsWith("er_surge")
      ? "er_surge"
      : cur.id.startsWith("night_shift")
        ? "night_shift"
        : "outpatient";
    const workload = generateSeededWorkload({
      preset,
      seed,
      participantCount: participantCount ?? cur.participants.length,
      arrivalPattern: arrivalPattern ?? cur.arrivalPattern,
      horizonSec: cur.assumptions.horizonSec,
    });
    const dirty: SandboxPlanId[] = get().plans.C ? ["A", "B", "C"] : ["A", "B"];
    set({
      workload,
      dirtyPlanIds: dirty,
      playing: false,
      cursorSec: 0,
      selectedIncidentId: workload.incidents[0]?.id ?? null,
    });
  },

  updateSharedAssumptions: (patch) => {
    const cur = get().workload;
    const nextWorkload: SandboxWorkload = {
      ...cur,
      assumptions: {
        ...cur.assumptions,
        ...patch,
        onSceneSec: patch.onSceneSec
          ? { ...cur.assumptions.onSceneSec, ...patch.onSceneSec }
          : cur.assumptions.onSceneSec,
      },
    };
    const dirty: SandboxPlanId[] = get().plans.C ? ["A", "B", "C"] : ["A", "B"];
    set({ workload: nextWorkload, dirtyPlanIds: dirty, playing: false });
  },

  updatePlan: (planId, updater) => {
    const state = get();
    if (planId === "A" && state.planALocked) return;
    const current = state.plans[planId];
    if (!current) return;
    const snapshot = clonePlanWithId(current, planId, current.name);
    const updated = updater(clonePlanWithId(current, planId, current.name));
    const dirty = state.dirtyPlanIds.includes(planId)
      ? state.dirtyPlanIds
      : [...state.dirtyPlanIds, planId];
    set({
      plans: { ...state.plans, [planId]: updated },
      dirtyPlanIds: dirty,
      undoStack: [...state.undoStack.slice(-19), { planId, previous: snapshot }],
      playing: false,
    });
  },

  setPlanNurses: (planId, nurses) => {
    const clamped = Math.max(SANDBOX_CONFIG.minNurses, Math.min(SANDBOX_CONFIG.maxNurses, Math.round(nurses)));
    get().updatePlan(planId, (p) => ({ ...p, nurses: clamped }));
  },

  setPlanDoctorBays: (planId, bays) => {
    const clamped = Math.max(SANDBOX_CONFIG.minDoctorBays, Math.min(SANDBOX_CONFIG.maxDoctorBays, Math.round(bays)));
    get().updatePlan(planId, (p) => ({ ...p, doctorBays: clamped }));
  },

  setPlanObservationMode: (planId, mode) => {
    get().updatePlan(planId, (p) => ({ ...p, observationMode: mode }));
  },

  setPlanAssignmentPolicy: (planId, policy) => {
    get().updatePlan(planId, (p) => ({ ...p, assignmentPolicy: policy }));
  },

  togglePlanCamera: (planId, cameraId) => {
    get().updatePlan(planId, (p) => ({
      ...p,
      cameras: {
        ...p.cameras,
        [cameraId]: { id: cameraId, enabled: !p.cameras[cameraId].enabled },
      },
    }));
  },

  addPlanCameraOutage: (planId, outage) => {
    get().updatePlan(planId, (p) => ({
      ...p,
      outages: [...p.outages.filter((o) => o.id !== outage.id), outage],
    }));
  },

  removePlanCameraOutage: (planId, outageId) => {
    get().updatePlan(planId, (p) => ({
      ...p,
      outages: p.outages.filter((o) => o.id !== outageId),
    }));
  },

  moveSeatInPlan: (planId, seatId, targetAnchor) => {
    get().updatePlan(planId, (p) => ({
      ...p,
      layout: moveOrSwapSeatInLayout(p.layout, seatId, targetAnchor),
    }));
  },

  resetPlanLayout: (planId) => {
    get().updatePlan(planId, (p) => ({
      ...p,
      layout: createOriginalLayout(),
    }));
  },

  addPlanCFrom: (sourceId) => {
    const state = get();
    const src = state.plans[sourceId];
    const planC = clonePlanWithId(src, "C", `Plan C · ${src.nurses}n, ${Math.min(4, src.doctorBays + 1)}b`);
    planC.doctorBays = Math.min(SANDBOX_CONFIG.maxDoctorBays, src.doctorBays + 1);
    const dirty: SandboxPlanId[] = state.dirtyPlanIds.includes("C")
      ? state.dirtyPlanIds
      : [...state.dirtyPlanIds, "C"];
    set({
      plans: { ...state.plans, C: planC },
      dirtyPlanIds: dirty,
      playing: false,
    });
  },

  removePlanC: () => {
    const state = get();
    const nextResults = { ...state.results };
    delete nextResults.C;
    set({
      plans: { ...state.plans, C: null },
      results: nextResults,
      dirtyPlanIds: state.dirtyPlanIds.filter((id) => id !== "C"),
      active3DPlanId: state.active3DPlanId === "C" ? "B" : state.active3DPlanId,
      mobileSelectedPlanId: state.mobileSelectedPlanId === "C" ? "B" : state.mobileSelectedPlanId,
    });
  },

  undoLastPlanEdit: () => {
    const state = get();
    const last = state.undoStack[state.undoStack.length - 1];
    if (!last) return;
    if (last.planId === "C" && !state.plans.C) return;
    const dirty = state.dirtyPlanIds.includes(last.planId)
      ? state.dirtyPlanIds
      : [...state.dirtyPlanIds, last.planId];
    set({
      plans: { ...state.plans, [last.planId]: last.previous },
      undoStack: state.undoStack.slice(0, -1),
      dirtyPlanIds: dirty,
      playing: false,
    });
  },

  resetPlansToDefaults: () => {
    const workload = createThirtyPatientRushWorkload();
    const { planA, planB } = createRushPlans();
    set({
      workload,
      planALocked: true,
      plans: { A: planA, B: planB, C: null },
      dirtyPlanIds: ["A", "B"],
      playing: false,
      cursorSec: 0,
      undoStack: [],
      errorMessage: null,
    });
  },

  applyOneClickExperiment: (experiment) => {
    const state = get();
    if (experiment === "add_nurse_b") {
      get().setPlanNurses("B", Math.min(SANDBOX_CONFIG.maxNurses, state.plans.B.nurses + 1));
    } else if (experiment === "add_bay_c") {
      const base = state.plans.B;
      const planC = clonePlanWithId(base, "C", `Plan C · ${base.nurses} nurses, ${Math.min(4, base.doctorBays + 1)} bays`);
      planC.doctorBays = Math.min(SANDBOX_CONFIG.maxDoctorBays, base.doctorBays + 1);
      set({
        plans: { ...state.plans, C: planC },
        dirtyPlanIds: state.dirtyPlanIds.includes("C") ? state.dirtyPlanIds : [...state.dirtyPlanIds, "C"],
      });
    } else if (experiment === "outage_v2_b") {
      get().addPlanCameraOutage("B", {
        id: "outage-v2-55-120",
        cameraId: "V2",
        startSec: 55,
        endSec: 120,
      });
    } else if (experiment === "swap_a4_a2_b") {
      get().moveSeatInPlan("B", "A4", "A2");
    } else if (experiment === "manual_plan_a") {
      set({ planALocked: false });
      get().updatePlan("A", (p) => ({
        ...p,
        name: `Plan A · Manual (${p.nurses}n, ${p.doctorBays}b)`,
        observationMode: "manual",
        cameras: createDefaultCameras(),
      }));
    }
    get().runAllPlans({ switchToView: experiment === "add_bay_c" ? "compare" : "run" });
  },

  runAllPlans: (opts) => {
    const state = get();
    const { results, error } = executePlans(state.workload, state.plans);
    if (error) {
      set({ errorMessage: error, playing: false });
      return;
    }

    const firstDiff =
      results.A && results.B ? findFirstDifferenceSec(results.A, results.B) : null;

    const entry: SandboxSavedComparison = {
      id: `cmp-${Date.now()}`,
      savedAtIso: new Date().toISOString(),
      workloadName: state.workload.name,
      workloadId: state.workload.id,
      seed: state.workload.seed,
      planNames: {
        A: state.plans.A.name,
        B: state.plans.B.name,
        ...(state.plans.C ? { C: state.plans.C.name } : {}),
      },
      codeBlueMeans: {
        A: results.A?.metrics.codeBlueMeanResponseSec ?? null,
        B: results.B?.metrics.codeBlueMeanResponseSec ?? null,
        ...(results.C ? { C: results.C.metrics.codeBlueMeanResponseSec } : {}),
      },
      longestBayWaits: {
        A: results.A?.metrics.longestCompletedBayWaitSec ?? null,
        B: results.B?.metrics.longestCompletedBayWaitSec ?? null,
        ...(results.C ? { C: results.C.metrics.longestCompletedBayWaitSec } : {}),
      },
    };

    set({
      results,
      dirtyPlanIds: [],
      errorMessage: null,
      activeView: opts?.switchToView ?? state.activeView,
      cursorSec: opts?.switchToView === "run" && firstDiff !== null ? firstDiff : Math.min(state.cursorSec, state.workload.assumptions.horizonSec),
      playing: false,
      history: [entry, ...state.history].slice(0, 5),
    });
  },

  setPlaying: (playing) => set({ playing }),

  setSpeed: (speed) => set({ speed }),

  setCursorSec: (sec) => {
    const horizon = get().workload.assumptions.horizonSec;
    const clamped = Math.max(0, Math.min(horizon, Math.round(sec)));
    set({ cursorSec: clamped });
  },

  tickPlayback: (dtSec) => {
    const state = get();
    if (!state.playing || !state.isOpen) return;
    const horizon = state.workload.assumptions.horizonSec;
    const next = state.cursorSec + dtSec * state.speed;
    if (next >= horizon) {
      set({ cursorSec: horizon, playing: false });
    } else {
      set({ cursorSec: next });
    }
  },

  stepToAdjacentEvent: (direction) => {
    const state = get();
    const resList = [state.results.A, state.results.B, state.results.C].filter(
      (r): r is SandboxPlanResult => Boolean(r),
    );
    if (resList.length === 0) return;
    const interestingTypes = new Set([
      "incident_onset",
      "camera_outage_start",
      "camera_outage_end",
      "incident_noticed",
      "nurse_assigned",
      "nurse_arrived",
      "on_scene_complete",
      "nurse_returned",
      "bay_admitted",
      "bay_complete",
    ]);
    const times = Array.from(
      new Set(
        resList.flatMap((r) =>
          r.eventLog.filter((e) => interestingTypes.has(e.type)).map((e) => e.tSec),
        ),
      ),
    ).sort((a, b) => a - b);
    if (times.length === 0) return;

    const cur = state.cursorSec;
    if (direction > 0) {
      const next = times.find((t) => t > cur + 0.001) ?? state.workload.assumptions.horizonSec;
      set({ cursorSec: next, playing: false });
    } else {
      const prev = [...times].reverse().find((t) => t < cur - 0.001) ?? 0;
      set({ cursorSec: prev, playing: false });
    }
  },

  jumpToFirstDifference: () => {
    const { results } = get();
    if (!results.A || !results.B) return;
    const diffSec = findFirstDifferenceSec(results.A, results.B);
    if (diffSec !== null) {
      set({ cursorSec: diffSec, playing: false, activeView: "run" });
    }
  },

  jumpToResults: () => {
    const horizon = get().workload.assumptions.horizonSec;
    set({ cursorSec: horizon, playing: false, activeView: "compare" });
  },

  pauseForRealEmergency: () => {
    const state = get();
    if (!state.isOpen) return;
    set({ playing: false, yieldedToRealEmergency: true });
  },

  dismissRealEmergencyNotice: () => set({ yieldedToRealEmergency: false }),

  resetSession: () => set(createInitialState()),
}));
