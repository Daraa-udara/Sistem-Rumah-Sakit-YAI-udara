// Shared Zustand clinical state store for AegisMed WaitingGuard AI.
// Synchronizes 2D Simulation, Demo CCTV, Live Camera, 3D Waiting Room,
// Frontdesk Triage Queue, Clinical Analytics, and Mobile Nurse Station via
// BroadcastChannel + localStorage + optional Firebase RTDB/Firestore.

import { create } from "zustand";
import {
  DEFAULT_SIM_SPEED,
  SURGE_PRESETS,
  WAITING_SEAT_LAYOUT,
  emptySimStats,
} from "@/lib/simulation";
import { alertLevelForStatus, isAlertStatus } from "@/lib/status";
import { logIncidentToFirestore, publishSeatTelemetryRtdb } from "@/lib/firebase";
import { rewindBridge } from "@/lib/rewind/bridge";
import {
  claimCriticalDispatchGuard,
  releaseInFlightCriticalDispatch,
} from "@/lib/emergency/dispatchGuard";
import type {
  AuditEntry,
  BiometricMetrics,
  BiometricSample,
  ClinicalKpis,
  ClinicalScenarioEvent,
  ClinicalSettings,
  DispatchAnimation,
  DispatchRecord,
  NurseDispatchTask,
  NurseMember,
  SeatState,
  SeatStatus,
  SimSample,
  SimScene,
  SimStats,
  SourceMode,
  TriageEvent,
  VisionRuntimeStats,
} from "@/lib/types";

export interface WardAppState {
  rev: number;
  wall: number;
  source: SourceMode;
  clock: number;
  selectedSeatId: string;
  seats: SeatState[];
  biometricHistory: Record<string, BiometricSample[]>;
  settings: ClinicalSettings;
  nurses: NurseMember[];
  events: TriageEvent[];
  dispatches: DispatchRecord[];
  audit: AuditEntry[];
  kpis: ClinicalKpis;
  sim: {
    running: boolean;
    aiMode: boolean;
    ai: SimStats;
    manual: SimStats;
    history: SimSample[];
    scene: SimScene;
  };
  vision: VisionRuntimeStats;
  nurseTasks: NurseDispatchTask[];
  activeDispatches: DispatchAnimation[];
  tourDispatchApproved: boolean;
  syncTransport: "LOCAL_BROADCAST" | "FIREBASE_RTDB";
}

export interface WardStoreActions {
  selectSeat: (seatId: string) => void;
  updateSettings: (patch: Partial<ClinicalSettings>) => void;
  dispatchNurseToSeat: (
    seatId: string,
    opts?: {
      actor?: AuditEntry["actor"];
      note?: string;
      escortToDoctor?: boolean;
    },
  ) => void;
  markSeatCheckedSleeping: (seatId: string, actor?: AuditEntry["actor"]) => void;
  completeNurseTask: (taskId: string) => void;
  pushDispatchAnimation: (
    seatId: string,
    label: string,
    kind: DispatchAnimation["kind"],
  ) => void;
  appendAudit: (actor: AuditEntry["actor"], action: string, detail: string) => void;
  resetShowcaseWard: () => void;
}

export type WardStore = WardAppState & WardStoreActions;

export const DEFAULT_SETTINGS: ClinicalSettings = {
  timeWarpMode: "JUDGE_5S",
  sleepRealSec: 300,
  sleepJudgeSec: 5,
  earClosedThreshold: 0.18,
  headTiltFaintDeg: 28,
  painThreshold: 62,
  codeBlueSlaSec: 30,
  demoSpeed: DEFAULT_SIM_SPEED,
  audioMuted: false,
  voicePaEnabled: true,
  paLanguage: "en-US",
  privacyWireframe: false,
  surge: { ...SURGE_PRESETS.outpatient },
};

export const INITIAL_NURSES: NurseMember[] = [
  { id: "N1", name: "Ns. Maya Sari", role: "rapid_response", zone: "A", onShift: true, activeSeatId: null, responseCount: 4 },
  { id: "N2", name: "Ns. Dimas Putra", role: "triage_nurse", zone: "FRONTDESK", onShift: true, activeSeatId: null, responseCount: 6 },
  { id: "N3", name: "Ns. Clara Tan", role: "er_nurse", zone: "B", onShift: true, activeSeatId: null, responseCount: 3 },
  { id: "N4", name: "Dr. Hendra Wijaya", role: "physician", zone: "DOCTOR_ROOM", onShift: true, activeSeatId: null, responseCount: 5 },
];

export function defaultMetrics(overrides: Partial<BiometricMetrics> = {}): BiometricMetrics {
  return {
    ear: 0.31,
    headTiltDeg: 3.2,
    painScore: 7,
    eyesClosedSec: 0,
    chestClutchDetected: false,
    luminancePct: 76,
    progressRatio: 0,
    ...overrides,
  };
}

export function buildShowcaseSeats(clock: number): SeatState[] {
  return WAITING_SEAT_LAYOUT.map((slot) => {
    if (slot.id === "A4") {
      return {
        ...slot,
        status: "CRITICAL_FAINT",
        alertLevel: "RED",
        postureContext: "SLUMPED",
        statusSince: clock - 8_000,
        alertStartedAt: clock - 8_000,
        metrics: defaultMetrics({
          ear: 0.09,
          headTiltDeg: 36.4,
          painScore: 44,
          eyesClosedSec: 6.2,
          progressRatio: 1,
        }),
        aiTriageNote:
          "CODE BLUE — Acute syncope posture (36.4° ≥ 28°) paired with closed eyes (EAR 0.09) sustained ≥2.0s. Rush nurse & bring to doctor.",
        dispatchedNurse: null,
        checkedCount: 0,
        sourceNode: "SIM_2D",
        overrideUntil: null,
      };
    }
    if (slot.id === "A3") {
      return {
        ...slot,
        status: "PAIN_DISTRESS",
        alertLevel: "ORANGE",
        postureContext: "CLUTCHING",
        statusSince: clock - 14_000,
        alertStartedAt: clock - 14_000,
        metrics: defaultMetrics({
          ear: 0.24,
          headTiltDeg: 11.5,
          painScore: 79,
          eyesClosedSec: 0,
          chestClutchDetected: true,
          progressRatio: 1,
        }),
        aiTriageNote:
          "ACUTE PAIN — Facial grimace index 79% coupled with chest-clutching pose. Prioritize rapid medical evaluation.",
        dispatchedNurse: null,
        checkedCount: 0,
        sourceNode: "SIM_2D",
        overrideUntil: null,
      };
    }
    if (slot.id === "A2") {
      return {
        ...slot,
        status: "SLEEPING_WARNING",
        alertLevel: "YELLOW",
        postureContext: "NORMAL",
        statusSince: clock - 19_000,
        alertStartedAt: clock - 19_000,
        metrics: defaultMetrics({
          ear: 0.11,
          headTiltDeg: 7.4,
          painScore: 11,
          eyesClosedSec: 305,
          progressRatio: 1,
        }),
        aiTriageNote:
          "SLEEPING CHECK-IN — Eyes closed continuously past safety timer with upright posture (7.4°). Verify patient is simply sleeping.",
        dispatchedNurse: null,
        checkedCount: 0,
        sourceNode: "SIM_2D",
        overrideUntil: null,
      };
    }
    if (slot.id === "B1") {
      return {
        ...slot,
        status: "SAFE",
        alertLevel: "GREEN",
        postureContext: "LOOKING_DOWN_PHONE",
        statusSince: clock - 60_000,
        alertStartedAt: null,
        metrics: defaultMetrics({
          ear: 0.28,
          headTiltDeg: 9.1,
          painScore: 6,
          eyesClosedSec: 0,
        }),
        aiTriageNote:
          "Phone-Lookdown Guard Active: Patient looking down with normal blink cadence (EAR 0.28) — false alarm suppressed.",
        dispatchedNurse: null,
        checkedCount: 0,
        sourceNode: "SIM_2D",
        overrideUntil: null,
      };
    }
    return {
      ...slot,
      status: "SAFE",
      alertLevel: "GREEN",
      postureContext: "NORMAL",
      statusSince: clock - 120_000,
      alertStartedAt: null,
      metrics: defaultMetrics({
        ear: 0.3 + (slot.id.charCodeAt(1) % 4) * 0.01,
        headTiltDeg: 2.5 + (slot.id.charCodeAt(1) % 3) * 1.4,
        painScore: 6 + (slot.id.charCodeAt(1) % 5),
      }),
      aiTriageNote: "Conscious baseline stable — passive 60 FPS Edge-AI monitoring active.",
      dispatchedNurse: null,
      checkedCount: 0,
      sourceNode: "SIM_2D",
      overrideUntil: null,
    };
  });
}

function buildInitialHistory(seats: SeatState[]): Record<string, BiometricSample[]> {
  const hist: Record<string, BiometricSample[]> = {};
  for (const s of seats) {
    hist[s.id] = Array.from({ length: 16 }, (_, idx) => {
      const wave = Math.sin(idx * 0.6) * 0.015;
      return {
        t: idx,
        ear: Number(Math.max(0.05, Math.min(0.4, s.metrics.ear + wave)).toFixed(2)),
        headTiltDeg: Number(Math.max(0, s.metrics.headTiltDeg + Math.cos(idx * 0.5) * 1.6).toFixed(1)),
        painScore: Math.max(0, Math.min(100, Math.round(s.metrics.painScore + Math.sin(idx * 0.7) * 4))),
      };
    });
  }
  return hist;
}

// ---------------------------------------------------------------------------
// Tamper-Evident FNV-1a Clinical Audit Chain
// ---------------------------------------------------------------------------
function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function buildAuditEntry(
  prev: AuditEntry | undefined,
  actor: AuditEntry["actor"],
  action: string,
  detail: string,
  wall = Date.now(),
): AuditEntry {
  const seq = (prev?.seq ?? 0) + 1;
  const prevHash = prev?.hash ?? "00000000";
  const hash = fnv1a(`${prevHash}|${seq}|${wall}|${actor}|${action}|${detail}`);
  return Object.freeze({ seq, wall, actor, action, detail, prevHash, hash });
}

export function verifyAuditChain(entries: AuditEntry[]): boolean {
  let prev = "00000000";
  for (const e of entries) {
    if (e.prevHash !== prev) return false;
    if (fnv1a(`${e.prevHash}|${e.seq}|${e.wall}|${e.actor}|${e.action}|${e.detail}`) !== e.hash) {
      return false;
    }
    prev = e.hash;
  }
  return true;
}

function createInitialAudit(): AuditEntry[] {
  const e1 = buildAuditEntry(
    undefined,
    "system",
    "ward_telemetry_online",
    "WatchGuard Edge Vision initialized · 8 waiting seats active (Zero-Video Privacy Mode ready)",
    1765350000000,
  );
  const e2 = buildAuditEntry(
    e1,
    "agent",
    "code_blue_detected",
    "Seat A4 flagged CRITICAL_FAINT (Tilt 36.4°, EAR 0.09) · Frontdesk & Nurse Station alerted",
    1765350012000,
  );
  return [e1, e2];
}

function createInitialState(): WardAppState {
  const seats = buildShowcaseSeats(0);
  return {
    rev: 0,
    wall: Date.now(),
    source: "sim",
    clock: 0,
    selectedSeatId: "A4",
    seats,
    biometricHistory: buildInitialHistory(seats),
    settings: { ...DEFAULT_SETTINGS },
    nurses: INITIAL_NURSES.map((n) => ({ ...n })),
    events: [
      {
        id: "EV-INIT-1",
        t: 0,
        wall: Date.now() - 8000,
        seatId: "A4",
        seatLabel: "Seat A4",
        kind: "CODE_BLUE_FAINT",
        detail: "Syncope posture (36.4°) + eyes closed (EAR 0.09) sustained ≥2s",
      },
      {
        id: "EV-INIT-2",
        t: 0,
        wall: Date.now() - 14000,
        seatId: "A3",
        seatLabel: "Seat A3",
        kind: "PAIN_ALERT",
        detail: "Facial grimace 79% + chest-clutching gesture detected",
      },
      {
        id: "EV-INIT-3",
        t: 0,
        wall: Date.now() - 19000,
        seatId: "A2",
        seatLabel: "Seat A2",
        kind: "SLEEPING_ALERT",
        detail: "Eyes continuously closed past safety threshold (upright posture)",
      },
    ],
    dispatches: [
      {
        id: "D1",
        wall: Date.now() - 420_000,
        seatId: "B2",
        kind: "sleep_wellness_check",
        label: "Wellness check verified sleeping · Seat B2",
        responseSec: 11,
        savedSec: 138,
      },
      {
        id: "D2",
        wall: Date.now() - 210_000,
        seatId: "A1",
        kind: "pain_priority_escort",
        label: "Priority nurse triage & ECG · Seat A1",
        responseSec: 9,
        savedSec: 175,
      },
    ],
    audit: createInitialAudit(),
    kpis: {
      patientsMonitored: 8,
      codeBlueAlerts: 1,
      painAlerts: 1,
      sleepChecks: 1,
      dispatchesCompleted: 2,
      slaMet: 11,
      slaTotal: 12,
      totalResponseSec: 118,
      falsePositivesSuppressed: 7,
    },
    sim: {
      running: false,
      aiMode: true,
      ai: emptySimStats(),
      manual: emptySimStats(),
      history: [],
      scene: { nurses: [null, null, null], doctorBaySeats: [], intakeCount: 8 },
    },
    vision: {
      modelStatus: "idle",
      delegate: "WebGL/GPU",
      inferenceMs: 0,
      loopFps: 0,
      activeSeatId: "A4",
      luminancePct: 76,
      error: null,
    },
    nurseTasks: [
      {
        id: "TASK-A4-CB",
        seatId: "A4",
        seatLabel: "Seat A4",
        zone: "A",
        kind: "CODE_BLUE",
        title: "CODE BLUE: Rush to Seat A4 & Escort to Doctor",
        detail: "Tilt 36.4°, EAR 0.09 · Suspected waiting room syncope",
        priority: "critical",
        createdAt: Date.now() - 8000,
        completed: false,
      },
    ],
    activeDispatches: [],
    tourDispatchApproved: false,
    syncTransport: "LOCAL_BROADCAST",
  };
}

// ---------------------------------------------------------------------------
// Cross-Tab BroadcastChannel + LocalStorage Sync
// ---------------------------------------------------------------------------
export const TAB_ID =
  typeof window !== "undefined" ? Math.random().toString(36).slice(2, 10) : "server";

export type WardSyncCommand =
  | { kind: "scenario"; seatId: string; event: ClinicalScenarioEvent; actor: AuditEntry["actor"] }
  | { kind: "settings"; patch: Partial<ClinicalSettings> }
  | { kind: "complete_task"; taskId: string };

type SyncMessage =
  | { type: "snapshot"; from: string; claim: number; state: WardAppState }
  | { type: "hello"; from: string }
  | { type: "command"; from: string; cmd: WardSyncCommand };

let channel: BroadcastChannel | null = null;
let broadcastTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let commandHandler: ((cmd: WardSyncCommand) => void) | null = null;
let isEngineTab = () => false;
let onYield: (() => void) | null = null;
let engineClaim = 0;
let lastRemoteSnapshot = 0;
let syncStarted = false;

const STORAGE_KEY = "aegismed-neon-ward-v1";

export function claimEngine() {
  engineClaim = Date.now();
}

export function lastRemoteSnapshotAt() {
  return lastRemoteSnapshot;
}

export function isWardEngineOwner() {
  return isEngineTab();
}

export function registerWardEngine(
  handler: (cmd: WardSyncCommand) => void,
  active: () => boolean,
  yieldEngine: () => void,
) {
  commandHandler = handler;
  isEngineTab = active;
  onYield = yieldEngine;
}

function extractSerializable(s: WardStore): WardAppState {
  return {
    rev: s.rev,
    wall: s.wall,
    source: s.source,
    clock: s.clock,
    selectedSeatId: s.selectedSeatId,
    seats: s.seats,
    biometricHistory: s.biometricHistory,
    settings: s.settings,
    nurses: s.nurses,
    events: s.events,
    dispatches: s.dispatches,
    audit: s.audit,
    kpis: s.kpis,
    sim: s.sim,
    vision: s.vision,
    nurseTasks: s.nurseTasks,
    activeDispatches: s.activeDispatches,
    tourDispatchApproved: s.tourDispatchApproved,
    syncTransport: s.syncTransport,
  };
}

export function scheduleWardBroadcast() {
  if (typeof window === "undefined") return;
  if (!broadcastTimer) {
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      if (channel && isEngineTab()) {
        const snap = extractSerializable(useWardStore.getState());
        try {
          channel.postMessage({
            type: "snapshot",
            from: TAB_ID,
            claim: engineClaim,
            state: snap,
          } satisfies SyncMessage);
        } catch {
          /* ignore */
        }
      }
    }, 220);
  }
  if (!persistTimer && (isEngineTab() || Date.now() - lastRemoteSnapshot > 3000)) {
    persistTimer = setTimeout(() => {
      persistTimer = null;
      try {
        const snap = extractSerializable(useWardStore.getState());
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...snap, activeDispatches: [] }));
      } catch {
        /* ignore */
      }
    }, 1500);
  }
}

export function sendWardCommand(cmd: WardSyncCommand) {
  if (cmd.kind === "complete_task") {
    useWardStore.getState().completeNurseTask(cmd.taskId);
    channel?.postMessage({ type: "command", from: TAB_ID, cmd } satisfies SyncMessage);
    return;
  }
  if (isEngineTab() && commandHandler) {
    commandHandler(cmd);
    return;
  }
  channel?.postMessage({ type: "command", from: TAB_ID, cmd } satisfies SyncMessage);
  commandHandler?.(cmd);
}

export function startWardSync() {
  if (syncStarted || typeof window === "undefined") return;
  syncStarted = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<WardAppState>;
      if (saved && Array.isArray(saved.seats) && saved.seats.length === 8 && saved.settings) {
        const cur = useWardStore.getState();
        useWardStore.setState({
          ...cur,
          ...saved,
          settings: { ...DEFAULT_SETTINGS, ...saved.settings },
          vision: cur.vision,
          activeDispatches: [],
          rev: cur.rev + 1,
        });
      }
    }
  } catch {
    /* ignore */
  }

  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("aegismed-neon-sync-v1");
    channel.onmessage = (ev: MessageEvent<SyncMessage>) => {
      const msg = ev.data;
      if (!msg || msg.from === TAB_ID) return;
      if (msg.type === "hello") {
        if (isEngineTab()) scheduleWardBroadcast();
        return;
      }
      if (msg.type === "snapshot") {
        lastRemoteSnapshot = Date.now();
        if (isEngineTab() && msg.claim > engineClaim) onYield?.();
        if (!isEngineTab()) {
          useWardStore.setState((cur) => ({ ...msg.state, rev: cur.rev + 1 }));
        }
      } else if (msg.type === "command" && isEngineTab()) {
        if (msg.cmd.kind === "complete_task") {
          useWardStore.getState().completeNurseTask(msg.cmd.taskId);
        } else {
          commandHandler?.(msg.cmd);
        }
      }
    };
    try {
      channel.postMessage({ type: "hello", from: TAB_ID } satisfies SyncMessage);
    } catch {
      /* ignore */
    }
  }
}

export const useWardStore = create<WardStore>((set, get) => ({
  ...createInitialState(),

  selectSeat: (seatId) => {
    set((s) => ({
      selectedSeatId: seatId,
      vision: { ...s.vision, activeSeatId: seatId },
    }));
  },

  updateSettings: (patch) => {
    set((s) => ({
      rev: s.rev + 1,
      settings: { ...s.settings, ...patch },
    }));
    scheduleWardBroadcast();
  },

  dispatchNurseToSeat: (seatId, opts) => {
    const s = get();
    const target = s.seats.find((seat) => seat.id === seatId);
    if (!target) return;

    // Feature-gated duplicate critical dispatch guard (100% pass-through when Emergency Command is off)
    if (
      !claimCriticalDispatchGuard({
        seatId: target.id,
        currentStatus: target.status,
        statusSince: target.statusSince,
        alertStartedAt: target.alertStartedAt,
      })
    ) {
      return;
    }

    try {

    const actor = opts?.actor ?? "frontdesk";
    const now = Date.now();
    const nurse = s.nurses.find((n) => n.onShift && n.role !== "physician") ?? s.nurses[0];
    const responseSec = target.alertStartedAt
      ? Math.max(2, Math.round((s.clock - target.alertStartedAt) / 1000))
      : 6;
    const clampedResp = Math.min(180, Math.max(2, responseSec));
    const slaMet = clampedResp <= s.settings.codeBlueSlaSec;
    const savedSec = Math.max(30, 168 - clampedResp);

    const updatedSeat: SeatState = {
      ...target,
      status: "DISPATCHED",
      alertLevel: "VIOLET",
      statusSince: s.clock,
      alertStartedAt: null,
      dispatchedNurse: nurse?.name ?? "Rapid Response Nurse",
      aiTriageNote:
        opts?.note ||
        `${nurse?.name ?? "Triage Nurse"} dispatched — rushing patient from ${target.label} to Doctor / Emergency Bay.`,
      overrideUntil: s.clock + 20_000,
    };

    const nextSeats = s.seats.map((seat) => (seat.id === seatId ? updatedSeat : seat));
    const animKind: DispatchAnimation["kind"] =
      target.status === "CRITICAL_FAINT"
        ? "code_blue"
        : target.status === "PAIN_DISTRESS"
          ? "pain"
          : "doctor_escort";

    const newTask: NurseDispatchTask = {
      id: `TASK-${now}`,
      seatId: target.id,
      seatLabel: target.label,
      zone: target.zone,
      kind: target.status === "CRITICAL_FAINT" ? "CODE_BLUE" : "DOCTOR_ESCORT",
      title: `Escort ${target.patientCode} (${target.label}) → Doctor Bay`,
      detail: updatedSeat.aiTriageNote,
      priority: target.status === "CRITICAL_FAINT" ? "critical" : "high",
      createdAt: now,
      completed: false,
      responseSec: clampedResp,
    };

    const entry = buildAuditEntry(
      s.audit[s.audit.length - 1],
      actor,
      "nurse_dispatched_to_doctor",
      `${nurse?.name ?? "Nurse"} dispatched to ${target.label} (${target.status}) · response ${clampedResp}s`,
      now,
    );

    const ev: TriageEvent = {
      id: `EV-${now}`,
      t: s.clock,
      wall: now,
      seatId: target.id,
      seatLabel: target.label,
      kind: "NURSE_DISPATCHED",
      responseSec: clampedResp,
      slaMet,
      detail: `${nurse?.name ?? "Nurse"} rushing patient to Doctor Room`,
    };

    set({
      rev: s.rev + 1,
      wall: now,
      seats: nextSeats,
      kpis: {
        ...s.kpis,
        dispatchesCompleted: s.kpis.dispatchesCompleted + 1,
        slaTotal: s.kpis.slaTotal + 1,
        slaMet: s.kpis.slaMet + (slaMet ? 1 : 0),
        totalResponseSec: s.kpis.totalResponseSec + clampedResp,
      },
      dispatches: [
        ...s.dispatches,
        {
          id: `D${s.dispatches.length + 1}`,
          wall: now,
          seatId: target.id,
          kind:
            target.status === "CRITICAL_FAINT"
              ? "code_blue_dispatch"
              : "pain_priority_escort",
          label: `Dispatched ${nurse?.name ?? "Nurse"} → ${target.label} (Bring to Doctor)`,
          responseSec: clampedResp,
          savedSec,
        },
      ],
      events: [ev, ...s.events].slice(0, 120),
      audit: [...s.audit, entry],
      nurseTasks: [newTask, ...s.nurseTasks.filter((tk) => tk.seatId !== seatId || tk.completed)].slice(0, 24),
      activeDispatches: [
        ...s.activeDispatches.slice(-4),
        {
          id: `ANIM-${now}`,
          seatId: target.id,
          label: `Rushing to Doctor · ${target.label}`,
          kind: animKind,
          startedAt: now,
        },
      ],
      tourDispatchApproved: seatId === "A4" ? true : s.tourDispatchApproved,
    });

    void publishSeatTelemetryRtdb(updatedSeat);
    rewindBridge.onIntervention({
      seatId: target.id,
      kind: "NURSE_DISPATCHED",
      label: `Nurse dispatched (${nurse?.name ?? "Triage Nurse"})`,
      clockMs: s.clock,
      wallMs: now,
      sourceMode: s.source,
      correlatedEventId: ev.id,
      resultingStatus: "DISPATCHED",
    });
    void logIncidentToFirestore({
      seatId: target.id,
      zone: target.zoneLabel,
      patientCode: target.patientCode,
      status: target.status,
      responseSec: clampedResp,
      outcome: "DISPATCHED_TO_DOCTOR",
      metrics: target.metrics,
    });
    scheduleWardBroadcast();
    } finally {
      releaseInFlightCriticalDispatch(seatId);
    }
  },

  markSeatCheckedSleeping: (seatId, actor = "frontdesk") => {
    const s = get();
    const target = s.seats.find((seat) => seat.id === seatId);
    if (!target) return;
    const now = Date.now();
    const responseSec = target.alertStartedAt
      ? Math.max(2, Math.round((s.clock - target.alertStartedAt) / 1000))
      : 8;
    const clampedResp = Math.min(180, Math.max(2, responseSec));

    const updatedSeat: SeatState = {
      ...target,
      status: "SAFE",
      alertLevel: "GREEN",
      postureContext: "NORMAL",
      statusSince: s.clock,
      alertStartedAt: null,
      dispatchedNurse: null,
      checkedCount: target.checkedCount + 1,
      metrics: {
        ...target.metrics,
        ear: 0.3,
        headTiltDeg: 4.0,
        painScore: 8,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        progressRatio: 0,
      },
      aiTriageNote: `Verified awake/sleeping safely by Frontdesk Nurse (#${target.checkedCount + 1}). Monitoring resumed.`,
      overrideUntil: s.clock + 15_000,
    };

    const entry = buildAuditEntry(
      s.audit[s.audit.length - 1],
      actor,
      "wellness_checked_sleeping",
      `${target.label} (${target.patientCode}) verified responsive / resting safely · timer reset`,
      now,
    );

    const ev: TriageEvent = {
      id: `EV-${now}`,
      t: s.clock,
      wall: now,
      seatId: target.id,
      seatLabel: target.label,
      kind: "WELLNESS_CHECKED",
      responseSec: clampedResp,
      slaMet: true,
      detail: "Patient verified safe & responsive; monitoring timer reset",
    };

    set({
      rev: s.rev + 1,
      wall: now,
      seats: s.seats.map((seat) => (seat.id === seatId ? updatedSeat : seat)),
      events: [ev, ...s.events].slice(0, 120),
      audit: [...s.audit, entry],
      dispatches: [
        ...s.dispatches,
        {
          id: `D${s.dispatches.length + 1}`,
          wall: now,
          seatId: target.id,
          kind: "sleep_wellness_check",
          label: `Verified sleeping / safe · ${target.label}`,
          responseSec: clampedResp,
          savedSec: 120,
        },
      ],
      nurseTasks: s.nurseTasks.map((tk) =>
        tk.seatId === seatId && !tk.completed ? { ...tk, completed: true } : tk,
      ),
      activeDispatches: [
        ...s.activeDispatches.slice(-4),
        {
          id: `ANIM-${now}`,
          seatId: target.id,
          label: `Wellness Check · ${target.label}`,
          kind: "sleep_check",
          startedAt: now,
        },
      ],
    });
    void publishSeatTelemetryRtdb(updatedSeat);
    rewindBridge.onIntervention({
      seatId: target.id,
      kind: "WELLNESS_CHECKED",
      label: "Wellness check verified safe",
      clockMs: s.clock,
      wallMs: now,
      sourceMode: s.source,
      correlatedEventId: ev.id,
      resultingStatus: "SAFE",
    });
    scheduleWardBroadcast();
  },

  completeNurseTask: (taskId) => {
    const s = get();
    const target = s.nurseTasks.find((tk) => tk.id === taskId);
    if (!target || target.completed) return;
    const now = Date.now();
    const entry = buildAuditEntry(
      s.audit[s.audit.length - 1],
      "nurse",
      "nurse_task_completed",
      `Completed bedside triage: ${target.title}`,
      now,
    );

    const nextSeats = s.seats.map((seat) => {
      if (seat.id !== target.seatId) return seat;
      return {
        ...seat,
        status: "SAFE" as SeatStatus,
        alertLevel: alertLevelForStatus("SAFE"),
        postureContext: "NORMAL" as const,
        alertStartedAt: null,
        dispatchedNurse: null,
        metrics: defaultMetrics(),
        aiTriageNote: "Bedside nurse check completed — patient stabilized & monitored.",
        overrideUntil: s.clock + 12_000,
      };
    });

    set({
      rev: s.rev + 1,
      wall: now,
      seats: nextSeats,
      nurseTasks: s.nurseTasks.map((tk) => (tk.id === taskId ? { ...tk, completed: true } : tk)),
      audit: [...s.audit, entry],
    });
    rewindBridge.onIntervention({
      seatId: target.seatId,
      kind: "RESOLVED_SAFE",
      label: "Bedside check completed",
      clockMs: s.clock,
      wallMs: now,
      sourceMode: s.source,
      resultingStatus: "SAFE",
    });
    scheduleWardBroadcast();
  },

  pushDispatchAnimation: (seatId, label, kind) => {
    const now = Date.now();
    set((s) => ({
      activeDispatches: [
        ...s.activeDispatches.slice(-4),
        { id: `ANIM-${now}-${Math.random().toString(36).slice(2, 6)}`, seatId, label, kind, startedAt: now },
      ],
    }));
  },

  appendAudit: (actor, action, detail) => {
    set((s) => ({
      rev: s.rev + 1,
      audit: [...s.audit, buildAuditEntry(s.audit[s.audit.length - 1], actor, action, detail)],
    }));
    scheduleWardBroadcast();
  },

  resetShowcaseWard: () => {
    const fresh = createInitialState();
    set((s) => ({
      ...fresh,
      settings: s.settings,
      rev: s.rev + 1,
    }));
    rewindBridge.onWardReset(fresh.seats);
    scheduleWardBroadcast();
  },
}));

export function selectLiveWardMetrics(s: WardAppState) {
  const occupied = s.seats.filter((seat) => seat.status !== "EMPTY").length;
  const codeBlueCount = s.seats.filter((seat) => seat.status === "CRITICAL_FAINT").length;
  const painCount = s.seats.filter((seat) => seat.status === "PAIN_DISTRESS").length;
  const sleepingCount = s.seats.filter((seat) => seat.status === "SLEEPING_WARNING").length;
  const dispatchedCount = s.seats.filter((seat) => seat.status === "DISPATCHED").length;
  const activeAlerts = s.seats.filter((seat) => isAlertStatus(seat.status)).length;
  const avgResponseSec = s.kpis.slaTotal
    ? Math.round(s.kpis.totalResponseSec / s.kpis.slaTotal)
    : 9;
  const slaCompliancePct = s.kpis.slaTotal
    ? Math.round((s.kpis.slaMet / s.kpis.slaTotal) * 100)
    : 96;

  return {
    totalSeats: s.seats.length,
    occupied,
    codeBlueCount,
    painCount,
    sleepingCount,
    dispatchedCount,
    activeAlerts,
    avgResponseSec,
    slaCompliancePct,
  };
}
