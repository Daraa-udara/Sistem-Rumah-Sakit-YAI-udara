import test from "node:test";
import assert from "node:assert/strict";
import { EMERGENCY_SEAT_IDS, resolveEmergencyCommandEnabled } from "../config";
import {
  computeEmergencyNurseRoute,
  computeSeatFramingPose,
  isValidEmergencySeatId,
} from "../routes";
import {
  acknowledgeEmergencyEpisode,
  computeEpisodeTimers,
  createInitialEmergencyState,
  focusEmergencyEpisode,
  reconcileWardIntoEmergency,
} from "../reducer";
import {
  acknowledgeDemoEpisode,
  advanceDemoClock,
  focusDemoEpisode,
  simulateDemoDispatch,
  startTwoEmergencyDemo,
} from "../demo";
import {
  claimCriticalDispatchGuard,
  clearCriticalDispatchGuardForSeat,
  releaseInFlightCriticalDispatch,
  resetAllCriticalDispatchGuards,
} from "../dispatchGuard";
import {
  registerEmergencyDispatchBoundary,
  unregisterEmergencyDispatchBoundary,
  useEmergencyStore,
} from "../useEmergencyStore";
import type { EmergencyReconcileInput } from "../types";

function makeSeats(overrides: Record<string, Partial<EmergencyReconcileInput["seats"][number]>> = {}) {
  return EMERGENCY_SEAT_IDS.map((id, idx) => ({
    id,
    label: `Seat ${id}`,
    zone: (id.startsWith("A") ? "A" : "B") as "A" | "B",
    zoneLabel: id.startsWith("A") ? "Cardiology Priority" : "General Observation",
    patientCode: `PT-40${idx + 1}`,
    status: "SAFE" as const,
    alertStartedAt: null,
    statusSince: 0,
    dispatchedNurse: null,
    aiTriageNote: "Baseline stable",
    sourceNode: "SIM_2D" as const,
    metrics: { ear: 0.3, headTiltDeg: 4.0, painScore: 8, eyesClosedSec: 0 },
    ...overrides[id],
  }));
}

function makeInput(partial: Partial<EmergencyReconcileInput> = {}): EmergencyReconcileInput {
  return {
    seats: makeSeats(),
    events: [],
    nurseTasks: [],
    nurses: [{ name: "Nurse Rina" }, { name: "Nurse Bima" }],
    source: "sim",
    simRunning: false,
    clock: 0,
    nowMonoMs: 10_000,
    nowWallMs: 1_700_000_010_000,
    isBaselineSync: false,
    ...partial,
  };
}

test("1. Feature switch resolves explicit on/off and safe dev/prod defaults", () => {
  assert.equal(resolveEmergencyCommandEnabled("true", "production"), true);
  assert.equal(resolveEmergencyCommandEnabled("1", "production"), true);
  assert.equal(resolveEmergencyCommandEnabled("on", "production"), true);
  assert.equal(resolveEmergencyCommandEnabled("false", "development"), false);
  assert.equal(resolveEmergencyCommandEnabled("0", "development"), false);
  assert.equal(resolveEmergencyCommandEnabled("off", "development"), false);
  assert.equal(resolveEmergencyCommandEnabled(undefined, "development"), true);
  assert.equal(resolveEmergencyCommandEnabled(undefined, "production"), false);
});

test("2. Exact nurse route geometry for A1–B4, modeled lengths (A4=8.35, B2=7.88) & invalid ID rejection", () => {
  const a4 = computeEmergencyNurseRoute("A4");
  const b2 = computeEmergencyNurseRoute("B2");
  assert.ok(a4 && b2);
  assert.equal(a4.outboundLengthUnits, 8.35);
  assert.equal(b2.outboundLengthUnits, 7.88);
  assert.equal(computeEmergencyNurseRoute("Z9"), null);
  assert.equal(isValidEmergencySeatId("Z9"), false);

  for (const id of EMERGENCY_SEAT_IDS) {
    const r = computeEmergencyNurseRoute(id);
    const cam = computeSeatFramingPose(id);
    assert.ok(r && r.outboundPoints.length === 4 && r.outboundLengthUnits > 0);
    assert.ok(cam && cam.position[1] > 2 && cam.fov > 20);
  }
});

test("3. Startup baseline, genuinely new Code Blue, simultaneous B2 focus safety, clocks & lifecycle", () => {
  // Baseline load with pre-existing A4 Code Blue -> reconciled WITHOUT auto-expansion!
  let state = createInitialEmergencyState(1);
  state = reconcileWardIntoEmergency(
    state,
    makeInput({
      isBaselineSync: true,
      seats: makeSeats({
        A4: { status: "CRITICAL_FAINT", metrics: { ear: 0.09, headTiltDeg: 36.4, painScore: 44, eyesClosedSec: 6 } },
        A3: { status: "PAIN_DISTRESS" },
        A2: { status: "SLEEPING_WARNING" },
      }),
    }),
  );
  assert.equal(state.viewMode, "normal");
  assert.equal(state.episodes.length, 1);
  assert.equal(state.episodes[0].preexistingOnLoad, true);
  assert.equal(state.episodes[0].clockBasis, "restored_unknown");
  assert.equal(state.otherAlerts.length, 2);

  // Clear A4 to SAFE, then trigger genuinely NEW A4 Code Blue -> auto-expands ONCE & focuses A4!
  state = reconcileWardIntoEmergency(state, makeInput({ nowMonoMs: 12_000, nowWallMs: 1_700_000_012_000 }));
  assert.equal(state.episodes[0].phase, "ceased_unverified");

  state = reconcileWardIntoEmergency(
    state,
    makeInput({
      nowMonoMs: 20_000,
      nowWallMs: 1_700_000_020_000,
      seats: makeSeats({
        A4: { status: "CRITICAL_FAINT", metrics: { ear: 0.08, headTiltDeg: 37.5, painScore: 46, eyesClosedSec: 2.2 } },
      }),
      events: [{ id: "EV-A4-NEW", t: 0, wall: 1_700_000_020_000, seatId: "A4", kind: "CODE_BLUE_FAINT", detail: "Syncope" }],
    }),
  );
  assert.equal(state.viewMode, "expanded");
  const a4Ep = state.episodes.find((e) => e.seatId === "A4")!;
  assert.equal(state.focusedEpisodeToken, a4Ep.episodeToken);
  assert.equal(a4Ep.atAlertMetrics.headTiltDeg, 37.5);

  // 4.2s later B2 enters Code Blue -> B2 added with unread cue; A4 STAYS FOCUSED!
  state = reconcileWardIntoEmergency(
    state,
    makeInput({
      nowMonoMs: 24_200,
      nowWallMs: 1_700_000_024_200,
      seats: makeSeats({
        A4: { status: "CRITICAL_FAINT", metrics: { ear: 0.09, headTiltDeg: 38.0, painScore: 47, eyesClosedSec: 6.4 } },
        B2: { status: "CRITICAL_FAINT", metrics: { ear: 0.11, headTiltDeg: 31.8, painScore: 38, eyesClosedSec: 2.0 } },
      }),
    }),
  );
  assert.equal(state.focusedEpisodeToken, a4Ep.episodeToken);
  const b2Ep = state.episodes.find((e) => e.seatId === "B2")!;
  assert.equal(b2Ep.unread, true);
  // At-Alert metrics stay frozen while latest updates!
  const a4Updated = state.episodes.find((e) => e.seatId === "A4")!;
  assert.equal(a4Updated.atAlertMetrics.headTiltDeg, 37.5);
  assert.equal(a4Updated.latestMetrics.headTiltDeg, 38.0);

  // Local acknowledgement records milestone without altering clinical status
  state = acknowledgeEmergencyEpisode(state, a4Ep.episodeToken, 25_000, 1_700_000_025_000);
  assert.equal(state.episodes.find((e) => e.seatId === "A4")!.acknowledgedLocally, true);

  // Confirmed dispatch for A4 at 27_000 freezes A4 alertToDispatchMs = 7000 while B2 keeps running!
  state = reconcileWardIntoEmergency(
    state,
    makeInput({
      nowMonoMs: 27_000,
      nowWallMs: 1_700_000_027_000,
      seats: makeSeats({
        A4: { status: "DISPATCHED", dispatchedNurse: "Nurse Rina" },
        B2: { status: "CRITICAL_FAINT" },
      }),
      events: [{ id: "EV-DISP-A4", t: 0, wall: 1_700_000_027_000, seatId: "A4", kind: "NURSE_DISPATCHED", detail: "Rushing", responseSec: 7 }],
      nurseTasks: [{ id: "TASK-A4-NEW", seatId: "A4", kind: "CODE_BLUE", createdAt: 1_700_000_027_000, completed: false, responseSec: 7 }],
    }),
  );
  const a4Disp = state.episodes.find((e) => e.seatId === "A4")!;
  assert.equal(a4Disp.phase, "dispatched");
  assert.equal(a4Disp.alertToDispatchMs, 7000);
  assert.equal(a4Disp.assignedNurseName, "Nurse Rina");
  assert.equal(a4Disp.assignedNurseIsFallback, false);
  // B2 timer at 30_000 is 5800ms while A4 stays frozen at 7000ms (timeSinceDispatch = 3000ms)
  const a4Timers = computeEpisodeTimers(a4Disp, 30_000, 0, false);
  const b2Timers = computeEpisodeTimers(state.episodes.find((e) => e.seatId === "B2")!, 30_000, 0, false);
  assert.equal(a4Timers.timeToDispatchMs, 7000);
  assert.equal(a4Timers.timeSinceDispatchMs, 3000);
  assert.equal(b2Timers.alertAgeMs, 5800);

  // Focusing B2 marks it read
  state = focusEmergencyEpisode(state, b2Ep.episodeToken);
  assert.equal(state.episodes.find((e) => e.seatId === "B2")!.unread, false);

  // Linked task completion on A4
  state = reconcileWardIntoEmergency(
    state,
    makeInput({
      nowMonoMs: 36_000,
      nowWallMs: 1_700_000_036_000,
      seats: makeSeats({
        A4: { status: "SAFE" },
        B2: { status: "CRITICAL_FAINT" },
      }),
      nurseTasks: [{ id: "TASK-A4-NEW", seatId: "A4", kind: "CODE_BLUE", createdAt: 1_700_000_027_000, completed: true, responseSec: 7 }],
    }),
  );
  assert.equal(state.episodes.find((e) => e.seatId === "A4")!.taskCompleted, true);
  assert.equal(state.episodes.find((e) => e.seatId === "A4")!.phase, "task_completed");
});

test("4. Exact two-emergency demo timings (A4 7.0s, B2 8.2s, A4 task complete 16.0s) & focus safety", () => {
  let demo = startTwoEmergencyDemo(true);
  assert.equal(demo.episodes.length, 1);
  assert.equal(demo.focusedEpisodeToken, "demo:A4:1");

  // Advance to 4.2s -> B2 arrives; A4 STAYS FOCUSED!
  demo = advanceDemoClock(demo, 4200);
  assert.equal(demo.episodes.length, 2);
  assert.equal(demo.focusedEpisodeToken, "demo:A4:1");
  assert.equal(demo.episodes.find((e) => e.seatId === "B2")!.unread, true);

  // Acknowledge A4 at 5.0s
  demo = advanceDemoClock(demo, 800);
  demo = acknowledgeDemoEpisode(demo, "demo:A4:1");
  assert.equal(demo.episodes.find((e) => e.seatId === "A4")!.acknowledgedLocally, true);

  // Advance past 7.0s -> auto-pauses cleanly at 7.0s for A4 dispatch!
  demo = advanceDemoClock(demo, 3000);
  assert.equal(demo.timeMs, 7000);
  assert.equal(demo.playing, false);
  assert.equal(demo.cue, "await_dispatch_a4");

  // Dispatch A4 -> freezes A4 at 7.0s while B2 is at 2.8s
  demo = simulateDemoDispatch(demo, "demo:A4:1");
  const a4After = demo.episodes.find((e) => e.seatId === "A4")!;
  const b2At7 = demo.episodes.find((e) => e.seatId === "B2")!;
  assert.equal(a4After.alertToDispatchMs, 7000);
  assert.equal(computeEpisodeTimers(b2At7, demo.timeMs, 0, false).alertAgeMs, 2800);

  // Operator opens B2, resumes, advances to 12.4s -> auto-pauses for B2 dispatch!
  demo = focusDemoEpisode(demo, "demo:B2:2");
  demo = { ...demo, playing: true };
  demo = advanceDemoClock(demo, 6000);
  assert.equal(demo.timeMs, 12400);
  assert.equal(demo.playing, false);
  assert.equal(demo.cue, "await_dispatch_b2");

  // Dispatch B2 -> freezes B2 at 8.2s (12400 - 4200); A4 still 7.0s!
  demo = simulateDemoDispatch(demo, "demo:B2:2");
  assert.equal(demo.episodes.find((e) => e.seatId === "B2")!.alertToDispatchMs, 8200);
  assert.equal(demo.episodes.find((e) => e.seatId === "A4")!.alertToDispatchMs, 7000);

  // Advance to 16.0s -> A4 task completed, B2 still dispatched/open
  demo = advanceDemoClock(demo, 4000);
  assert.equal(demo.episodes.find((e) => e.seatId === "A4")!.phase, "task_completed");
  assert.equal(demo.episodes.find((e) => e.seatId === "B2")!.phase, "dispatched");
});

test("5. Dispatch guard rejects duplicates/passive tabs & demo yields immediately to genuine new real Code Blue", () => {
  resetAllCriticalDispatchGuards();

  // First claim passes; overlapping duplicate claim for same critical episode is blocked!
  assert.equal(
    claimCriticalDispatchGuard({
      seatId: "A4",
      currentStatus: "CRITICAL_FAINT",
      statusSince: 1000,
      alertStartedAt: 1000,
    }),
    true,
  );
  assert.equal(
    claimCriticalDispatchGuard({
      seatId: "A4",
      currentStatus: "CRITICAL_FAINT",
      statusSince: 1000,
      alertStartedAt: 1000,
    }),
    false,
  );
  releaseInFlightCriticalDispatch("A4");
  // Still blocked for the same episode even after releasing in-flight
  assert.equal(
    claimCriticalDispatchGuard({
      seatId: "A4",
      currentStatus: "CRITICAL_FAINT",
      statusSince: 1000,
      alertStartedAt: 1000,
    }),
    false,
  );
  // Once cleared, a genuine later critical incident succeeds
  clearCriticalDispatchGuardForSeat("A4");
  assert.equal(
    claimCriticalDispatchGuard({
      seatId: "A4",
      currentStatus: "CRITICAL_FAINT",
      statusSince: 9000,
      alertStartedAt: 9000,
    }),
    true,
  );
  resetAllCriticalDispatchGuards();

  // Store-level ownership check & demo yielding on real Code Blue
  useEmergencyStore.getState().resetSession();
  let dispatchCalls = 0;
  let owner = false;
  let seatStatus = "CRITICAL_FAINT";
  registerEmergencyDispatchBoundary({
    isActiveWardOwner: () => owner,
    readLatestSeatStatus: () => ({ found: true, status: seatStatus }),
    executeFrontdeskDispatch: () => {
      dispatchCalls += 1;
      seatStatus = "DISPATCHED";
      return { ok: true };
    },
  });

  // Start demo, then receive a genuinely NEW real Code Blue on A3 -> demo pauses & yields immediately!
  useEmergencyStore.getState().startTwoEmergencyDemo(true);
  assert.equal(useEmergencyStore.getState().demo.active, true);
  useEmergencyStore.getState().reconcileWard(
    makeInput({
      seats: makeSeats({ A3: { status: "CRITICAL_FAINT" } }),
    }),
  );
  assert.equal(useEmergencyStore.getState().demo.active, false);
  assert.equal(useEmergencyStore.getState().demo.yieldedToRealAlert, true);
  const realToken = useEmergencyStore.getState().live.episodes[0].episodeToken;

  // Passive tab cannot dispatch
  const passiveRes = useEmergencyStore.getState().dispatchForEpisodeToken(realToken, "A3");
  assert.equal(passiveRes.ok, false);
  assert.equal(dispatchCalls, 0);

  // Wrong seat rejected even on owner tab
  owner = true;
  const wrongSeatRes = useEmergencyStore.getState().dispatchForEpisodeToken(realToken, "B2");
  assert.equal(wrongSeatRes.ok, false);
  assert.equal(dispatchCalls, 0);

  // Exact matching token on owner tab succeeds once!
  const okRes = useEmergencyStore.getState().dispatchForEpisodeToken(realToken, "A3");
  assert.equal(okRes.ok, true);
  assert.equal(dispatchCalls, 1);

  unregisterEmergencyDispatchBoundary();
  useEmergencyStore.getState().resetSession();
});
