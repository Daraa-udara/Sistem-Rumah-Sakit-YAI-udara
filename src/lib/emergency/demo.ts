import type { EmergencyEpisode } from "./types";
import { sortEmergencyEpisodes } from "./reducer";

/**
 * Isolated deterministic "Try two emergencies" synthetic demonstration engine.
 *
 * Exact scripted timeline (Section 8):
 *   00:00.0 (0 ms)     -> A4 · PT-404 enters Code Blue (tilt 36.4°, EAR 0.09). Focus A4.
 *   00:04.2 (4200 ms)  -> B2 · PT-406 enters Code Blue (tilt 31.8°, EAR 0.11). Two timers; A4 stays focused!
 *   00:07.0 (7000 ms)  -> Pause for deliberate "Simulate dispatch to A4" (records A4 at 7.0s; B2 at 2.8s).
 *   00:12.4 (12400 ms) -> Pause for deliberate "Simulate dispatch to B2" (records B2 at 8.2s; A4 stays 7.0s).
 *   00:16.0 (16000 ms) -> Simulate linked A4 task-completion update; B2 remains dispatched with task open.
 *
 * NEVER calls real ward commands, triggerScenario, audio alarms, tasks, audit, or network services.
 */

export const DEMO_CUE_B2_ARRIVAL_MS = 4200;
export const DEMO_CUE_DISPATCH_A4_MS = 7000;
export const DEMO_CUE_DISPATCH_B2_MS = 12400;
export const DEMO_CUE_COMPLETE_A4_MS = 16000;
export const DEMO_DURATION_MS = 17500;

export type EmergencyDemoCue =
  | "none"
  | "await_dispatch_a4"
  | "await_dispatch_b2"
  | "complete";

export interface EmergencyDemoState {
  active: boolean;
  playing: boolean;
  timeMs: number;
  baseWallMs: number;
  focusedEpisodeToken: string | null;
  episodes: EmergencyEpisode[];
  cue: EmergencyDemoCue;
  cueMessage: string | null;
  /** True if a genuine real critical incident arrived and forced the demo to pause & yield. */
  yieldedToRealAlert: boolean;
}

const DEMO_BASE_WALL = new Date(2026, 11, 29, 14, 10, 0, 0).getTime();

function createDemoA4Episode(): EmergencyEpisode {
  return {
    episodeToken: "demo:A4:1",
    sessionGeneration: 0,
    seatId: "A4",
    seatLabel: "Seat A4",
    zone: "A",
    zoneLabel: "Cardiology Priority",
    patientCode: "PT-404",
    sourceLabel: "Synthetic demo",
    sourceVerified: true,
    phase: "critical_active",
    preexistingOnLoad: false,
    unread: false,
    triggerEventId: "DEMO-EV-A4",
    triggerDetail: "Simulated syncope posture (head roll 36.4°) + eyes closed (EAR 0.09) sustained ≥ 2.0 s",
    currentWardStatus: "CRITICAL_FAINT",
    clockBasis: "demo_clock",
    onsetMonotonicMs: 0,
    onsetWallMs: DEMO_BASE_WALL,
    onsetSimClockMs: null,
    lastKnownSimClockMs: null,
    atAlertMetrics: {
      ear: 0.09,
      headTiltDeg: 36.4,
      painScore: 44,
      eyesClosedSec: 2.1,
      capturedAtWallMs: DEMO_BASE_WALL,
      staleOrUnavailable: false,
    },
    latestMetrics: {
      ear: 0.09,
      headTiltDeg: 36.4,
      painScore: 44,
      eyesClosedSec: 2.1,
      capturedAtWallMs: DEMO_BASE_WALL,
      staleOrUnavailable: false,
    },
    acknowledgedLocally: false,
    acknowledgedAtMs: null,
    acknowledgedAtWallMs: null,
    dispatchTxState: "idle",
    dispatchError: null,
    dispatchedAtMonotonicMs: null,
    dispatchedAtSimClockMs: null,
    dispatchedAtWallMs: null,
    alertToDispatchMs: null,
    recordedStoreResponseSec: null,
    assignedNurseName: null,
    assignedNurseIsFallback: false,
    linkedTaskId: "DEMO-TASK-A4",
    linkedDispatchEventId: null,
    taskCompleted: false,
    taskCompletedAtWallMs: null,
    milestones: [
      {
        id: "DEMO-MS-A4-0",
        kind: "alert_observed",
        label: "Alert observed (synthetic)",
        elapsedMs: 0,
        wallMs: DEMO_BASE_WALL,
      },
    ],
    closedAtWallMs: null,
  };
}

function createDemoB2Episode(): EmergencyEpisode {
  return {
    episodeToken: "demo:B2:2",
    sessionGeneration: 0,
    seatId: "B2",
    seatLabel: "Seat B2",
    zone: "B",
    zoneLabel: "General Observation",
    patientCode: "PT-406",
    sourceLabel: "Synthetic demo",
    sourceVerified: true,
    phase: "critical_active",
    preexistingOnLoad: false,
    unread: true,
    triggerEventId: "DEMO-EV-B2",
    triggerDetail: "Simulated syncope posture (head roll 31.8°) + eyes closed (EAR 0.11) sustained ≥ 2.0 s",
    currentWardStatus: "CRITICAL_FAINT",
    clockBasis: "demo_clock",
    onsetMonotonicMs: DEMO_CUE_B2_ARRIVAL_MS,
    onsetWallMs: DEMO_BASE_WALL + DEMO_CUE_B2_ARRIVAL_MS,
    onsetSimClockMs: null,
    lastKnownSimClockMs: null,
    atAlertMetrics: {
      ear: 0.11,
      headTiltDeg: 31.8,
      painScore: 38,
      eyesClosedSec: 2.0,
      capturedAtWallMs: DEMO_BASE_WALL + DEMO_CUE_B2_ARRIVAL_MS,
      staleOrUnavailable: false,
    },
    latestMetrics: {
      ear: 0.11,
      headTiltDeg: 31.8,
      painScore: 38,
      eyesClosedSec: 2.0,
      capturedAtWallMs: DEMO_BASE_WALL + DEMO_CUE_B2_ARRIVAL_MS,
      staleOrUnavailable: false,
    },
    acknowledgedLocally: false,
    acknowledgedAtMs: null,
    acknowledgedAtWallMs: null,
    dispatchTxState: "idle",
    dispatchError: null,
    dispatchedAtMonotonicMs: null,
    dispatchedAtSimClockMs: null,
    dispatchedAtWallMs: null,
    alertToDispatchMs: null,
    recordedStoreResponseSec: null,
    assignedNurseName: null,
    assignedNurseIsFallback: false,
    linkedTaskId: "DEMO-TASK-B2",
    linkedDispatchEventId: null,
    taskCompleted: false,
    taskCompletedAtWallMs: null,
    milestones: [
      {
        id: "DEMO-MS-B2-0",
        kind: "alert_observed",
        label: "Alert observed (synthetic)",
        elapsedMs: 0,
        wallMs: DEMO_BASE_WALL + DEMO_CUE_B2_ARRIVAL_MS,
      },
    ],
    closedAtWallMs: null,
  };
}

export function createInactiveDemoState(): EmergencyDemoState {
  return {
    active: false,
    playing: false,
    timeMs: 0,
    baseWallMs: DEMO_BASE_WALL,
    focusedEpisodeToken: null,
    episodes: [],
    cue: "none",
    cueMessage: null,
    yieldedToRealAlert: false,
  };
}

export function startTwoEmergencyDemo(autoPlay = true): EmergencyDemoState {
  const a4 = createDemoA4Episode();
  return {
    active: true,
    playing: autoPlay,
    timeMs: 0,
    baseWallMs: DEMO_BASE_WALL,
    focusedEpisodeToken: a4.episodeToken,
    episodes: [a4],
    cue: "none",
    cueMessage: "A4 entered Code Blue at 00:00.0. B2 will enter at 00:04.2 while A4 stays under your pointer.",
    yieldedToRealAlert: false,
  };
}

/**
 * Advances the isolated demo clock by `dtMs`.
 * Automatically introduces B2 at 4.2s WITHOUT moving focus from A4,
 * pauses at 7.0s for A4 dispatch, pauses at 12.4s for B2 dispatch,
 * and marks A4 task complete at 16.0s.
 */
export function advanceDemoClock(prev: EmergencyDemoState, dtMs: number): EmergencyDemoState {
  if (!prev.active || !prev.playing || dtMs <= 0) return prev;
  let nextTime = Math.min(DEMO_DURATION_MS, prev.timeMs + dtMs);
  let episodes = [...prev.episodes];
  let playing: boolean = prev.playing;
  let cue = prev.cue;
  let cueMessage = prev.cueMessage;

  const hasB2 = episodes.some((e) => e.seatId === "B2");
  if (!hasB2 && nextTime >= DEMO_CUE_B2_ARRIVAL_MS) {
    episodes.push(createDemoB2Episode());
    cueMessage = "00:04.2 — B2 entered Code Blue. A4 remains focused so your action target never shifts.";
  }

  const a4 = episodes.find((e) => e.seatId === "A4");
  const b2 = episodes.find((e) => e.seatId === "B2");

  // Cue 1: Pause at 00:07.0 if A4 is still undispatched
  if (
    a4 &&
    a4.phase === "critical_active" &&
    prev.timeMs < DEMO_CUE_DISPATCH_A4_MS &&
    nextTime >= DEMO_CUE_DISPATCH_A4_MS
  ) {
    nextTime = DEMO_CUE_DISPATCH_A4_MS;
    playing = false;
    cue = "await_dispatch_a4";
    cueMessage = "00:07.0 — Click Simulate dispatch to A4 (records A4 at 7.0 s while B2 is at 2.8 s).";
  }

  // Cue 2: Pause at 00:12.4 if B2 is still undispatched
  if (
    b2 &&
    b2.phase === "critical_active" &&
    prev.timeMs < DEMO_CUE_DISPATCH_B2_MS &&
    nextTime >= DEMO_CUE_DISPATCH_B2_MS
  ) {
    nextTime = DEMO_CUE_DISPATCH_B2_MS;
    playing = false;
    cue = "await_dispatch_b2";
    cueMessage = "00:12.4 — Open B2 and click Simulate dispatch to B2 (records B2 at 8.2 s; A4 stays 7.0 s).";
  }

  // Milestone at 00:16.0: Simulate linked A4 task-completion update (only if A4 was dispatched)
  if (
    a4 &&
    a4.phase === "dispatched" &&
    !a4.taskCompleted &&
    nextTime >= DEMO_CUE_COMPLETE_A4_MS
  ) {
    episodes = episodes.map((ep) =>
      ep.seatId === "A4"
        ? {
            ...ep,
            phase: "task_completed",
            taskCompleted: true,
            taskCompletedAtWallMs: DEMO_BASE_WALL + DEMO_CUE_COMPLETE_A4_MS,
            milestones: [
              ...ep.milestones,
              {
                id: "DEMO-MS-A4-DONE",
                kind: "task_completed",
                label: "Simulated task completed (A4)",
                elapsedMs: DEMO_CUE_COMPLETE_A4_MS,
                wallMs: DEMO_BASE_WALL + DEMO_CUE_COMPLETE_A4_MS,
              },
            ],
          }
        : ep,
    );
    playing = false;
    cue = "complete";
    cueMessage = "00:16.0 — A4 task completed; B2 dispatch remains recorded with task outstanding.";
  }

  // Update synthetic eyesClosedSec progression purely for realistic display
  episodes = episodes.map((ep) => {
    if (ep.phase !== "critical_active" || ep.onsetMonotonicMs === null) return ep;
    const elapsedSec = Math.max(0, (nextTime - ep.onsetMonotonicMs) / 1000);
    return {
      ...ep,
      latestMetrics: {
        ...ep.latestMetrics,
        eyesClosedSec: Number((2.0 + elapsedSec).toFixed(1)),
        capturedAtWallMs: DEMO_BASE_WALL + nextTime,
      },
    };
  });

  // Preserve focusedEpisodeToken strictly — NEVER steal focus!
  return {
    ...prev,
    timeMs: nextTime,
    playing,
    cue,
    cueMessage,
    episodes: sortEmergencyEpisodes(episodes),
  };
}

export function acknowledgeDemoEpisode(
  prev: EmergencyDemoState,
  episodeToken: string,
): EmergencyDemoState {
  return {
    ...prev,
    episodes: prev.episodes.map((ep) => {
      if (ep.episodeToken !== episodeToken || ep.acknowledgedLocally) return ep;
      const elapsedMs = ep.onsetMonotonicMs !== null ? Math.max(0, prev.timeMs - ep.onsetMonotonicMs) : 0;
      return {
        ...ep,
        acknowledgedLocally: true,
        acknowledgedAtMs: prev.timeMs,
        acknowledgedAtWallMs: DEMO_BASE_WALL + prev.timeMs,
        milestones: [
          ...ep.milestones,
          {
            id: `DEMO-MS-${ep.seatId}-ACK`,
            kind: "acknowledged_here",
            label: "Acknowledged on this dashboard",
            elapsedMs,
            wallMs: DEMO_BASE_WALL + prev.timeMs,
          },
        ],
      };
    }),
  };
}

export function simulateDemoDispatch(
  prev: EmergencyDemoState,
  episodeToken: string,
): EmergencyDemoState {
  const target = prev.episodes.find((e) => e.episodeToken === episodeToken);
  if (!target || target.phase !== "critical_active") return prev;
  const elapsedMs =
    target.onsetMonotonicMs !== null ? Math.max(0, prev.timeMs - target.onsetMonotonicMs) : 0;
  const nurseName = target.seatId === "A4" ? "Nurse Rina (Demo)" : "Nurse Bima (Demo)";

  const nextEpisodes = prev.episodes.map((ep) => {
    if (ep.episodeToken !== episodeToken) return ep;
    return {
      ...ep,
      phase: "dispatched" as const,
      unread: false,
      currentWardStatus: "DISPATCHED" as const,
      dispatchTxState: "recorded" as const,
      dispatchedAtMonotonicMs: prev.timeMs,
      dispatchedAtWallMs: DEMO_BASE_WALL + prev.timeMs,
      alertToDispatchMs: elapsedMs,
      recordedStoreResponseSec: Math.max(2, Math.round(elapsedMs / 1000)),
      assignedNurseName: nurseName,
      assignedNurseIsFallback: false,
      milestones: [
        ...ep.milestones,
        {
          id: `DEMO-MS-${ep.seatId}-DISP`,
          kind: "dispatch_recorded" as const,
          label: `Simulated dispatch recorded · ${nurseName}`,
          elapsedMs,
          wallMs: DEMO_BASE_WALL + prev.timeMs,
        },
      ],
    };
  });

  const isA4 = target.seatId === "A4";
  return {
    ...prev,
    episodes: sortEmergencyEpisodes(nextEpisodes),
    // Resume cleanly after B2 dispatch toward 16.0s; after A4 dispatch wait or let operator open B2!
    playing: !isA4,
    cue: "none",
    cueMessage: isA4
      ? `A4 simulated dispatch recorded at ${(elapsedMs / 1000).toFixed(1)} s. Click Open B2 and Resume to continue.`
      : `B2 simulated dispatch recorded at ${(elapsedMs / 1000).toFixed(1)} s. Advancing to 00:16.0 A4 task completion…`,
  };
}

export function focusDemoEpisode(
  prev: EmergencyDemoState,
  episodeToken: string,
): EmergencyDemoState {
  if (!prev.episodes.some((e) => e.episodeToken === episodeToken)) return prev;
  return {
    ...prev,
    focusedEpisodeToken: episodeToken,
    episodes: prev.episodes.map((e) =>
      e.episodeToken === episodeToken ? { ...e, unread: false } : e,
    ),
  };
}
