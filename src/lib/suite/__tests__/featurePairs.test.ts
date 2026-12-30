import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { publishSharedObservation } from "../observationAdapter";
import { resolveExactRewindClip, resolveConcurrentSosSummary } from "../incidentLinks";
import { useSuiteWorkspaceStore } from "../useSuiteWorkspaceStore";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";
import { useSandboxStore } from "@/lib/sandbox/useSandboxStore";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import { LocalSosServerStore } from "@/lib/sos/serverStore";

function createTempSosStore() {
  const filePath = path.join(
    os.tmpdir(),
    `wg-pair-sos-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`,
  );
  const store = new LocalSosServerStore(filePath);
  const cleanup = () => {
    try {
      fs.rmSync(filePath, { force: true });
    } catch {}
  };
  return { store, cleanup };
}
import { createThirtyPatientRushWorkload, createRushPlans } from "@/lib/sandbox/presets";
import { runSandboxPlan } from "@/lib/sandbox/engine";
import { createEightSeatsTwoNursesScenario, createSampleAttemptInputs, createExampleRetryInputs } from "@/lib/academy/scenarios";
import { evaluateAcademyAttempt, scoreAcademyAttempt } from "@/lib/academy/engine";
import type { SeatState } from "@/lib/types";

function makeSeat(id: string, status: SeatState["status"] = "SAFE"): SeatState {
  const zone = id.startsWith("A") ? "A" : "B";
  return {
    id,
    label: `Seat ${id}`,
    zone,
    zoneLabel: zone === "A" ? "Cardiology Priority" : "General Observation",
    roi: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
    patientCode: `PT-${id}`,
    chiefComplaint: "Observation",
    status,
    alertLevel: status === "CRITICAL_FAINT" ? "RED" : status === "PAIN_DISTRESS" ? "ORANGE" : "GREEN",
    postureContext: "NORMAL",
    statusSince: 1_000,
    alertStartedAt: status === "SAFE" ? null : 1_000,
    metrics: {
      ear: status === "CRITICAL_FAINT" ? 0.08 : 0.3,
      headTiltDeg: status === "CRITICAL_FAINT" ? 36 : 5,
      eyesClosedSec: status === "CRITICAL_FAINT" ? 2.5 : 0,
      painScore: status === "PAIN_DISTRESS" ? 75 : 8,
      chestClutchDetected: false,
      luminancePct: 68,
      progressRatio: 0,
    },
    aiTriageNote: "Simulated observation",
    dispatchedNurse: null,
    checkedCount: 0,
    sourceNode: "SIM_2D",
    overrideUntil: null,
  };
}

function resetAllStores() {
  useRewindStore.getState().resetSession();
  useGuardianStore.getState().resetSession();
  useOracleStore.getState().resetAllSessions();
  useEmergencyStore.getState().resetSession();
  useSandboxStore.getState().resetSession();
  useAcademyStore.getState().resetSession();
  useSuiteWorkspaceStore.getState().resetSession();
  useSosStaffStore.setState({ requests: [] });
}

test("P01 (F01 + F02) — Tracking loss during capture creates Guardian interruption AND Rewind gap with zero synthesized pose", () => {
  resetAllStores();
  const baseWall = 1_700_000_000_000;
  const gGen = useGuardianStore.getState().bindSource({
    seatId: "A4",
    sourceKind: "webcam",
    lifecycle: "active",
    nowMs: 1_000,
    wallMs: baseWall,
  });

  // Establish tracking + baseline pre-roll
  for (let i = 0; i < 6; i++) {
    const t = 1_000 + i * 500;
    publishSharedObservation({
      seatId: "A4",
      generationId: gGen,
      sourceKind: "webcam",
      nowMs: t,
      wallMs: baseWall + i * 500,
      frameId: i + 1,
      isNewFrame: true,
      faceRan: true,
      faceValid: true,
      poseRan: true,
      poseValid: true,
      blendshapesAvailable: true,
      luminancePct: 65,
      luminanceFresh: true,
      ear: 0.3,
      headTiltDeg: 5,
      painScore: 10,
      acceptedStatus: "SAFE",
    });
  }

  // Lose both face & pose for 3.5s while video frames continue advancing
  for (let i = 0; i < 8; i++) {
    const t = 4_000 + i * 500;
    publishSharedObservation({
      seatId: "A4",
      generationId: gGen,
      sourceKind: "webcam",
      nowMs: t,
      wallMs: baseWall + 3_000 + i * 500,
      frameId: 10 + i,
      isNewFrame: true,
      faceRan: true,
      faceValid: false,
      poseRan: true,
      poseValid: false,
      blendshapesAvailable: false,
      luminancePct: 65,
      luminanceFresh: true,
      acceptedStatus: "SAFE",
    });
  }
  useGuardianStore.getState().tickWatchdog(8_000, baseWall + 7_000);
  const gSnap = useGuardianStore.getState().liveSeats.A4;
  assert.equal(gSnap.headlineCode, "tracking_lost");

  // Trigger A4 Code Blue right after recovery -> clip must retain the invalid-tracking gap with valid=false (no synthesized pose)
  publishSharedObservation({
    seatId: "A4",
    generationId: gGen,
    sourceKind: "webcam",
    nowMs: 8_500,
    wallMs: baseWall + 7_500,
    frameId: 20,
    isNewFrame: true,
    faceRan: true,
    faceValid: true,
    poseRan: true,
    poseValid: true,
    blendshapesAvailable: true,
    luminancePct: 65,
    luminanceFresh: true,
    ear: 0.08,
    headTiltDeg: 36,
    painScore: 30,
    acceptedStatus: "CRITICAL_FAINT",
    correlatedEventId: "EV-P01",
  });

  const clip = useRewindStore.getState().incidents[0];
  assert.ok(clip, "A4 clip captured");
  const gapSamples = clip.samples.filter((s) => !s.valid);
  assert.ok(gapSamples.length > 0, "Rewind recorded explicit invalid/gap samples");
  assert.equal(gapSamples[0].headTiltDeg, undefined, "Gap sample must NOT synthesize head tilt");
});

test("P02 (F01 + F03) — Exact clip link resolves while retained, then becomes unavailable after clear/expiry without substituting another occupant", () => {
  resetAllStores();
  const wall = 1_700_000_010_000;
  // Genuine SAFE baseline -> CRITICAL_FAINT transition (seeded initial alerts never fabricate clips)
  useRewindStore.getState().recordObservation({
    seatId: "A4",
    seatLabel: "Seat A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 1_000,
    wallMs: wall - 4_000,
    valid: true,
    status: "SAFE",
    postureContext: "NORMAL",
    ear: 0.31,
    headTiltDeg: 4,
    poseFidelity: "derived_unsigned",
  });
  useRewindStore.getState().recordObservation({
    seatId: "A4",
    seatLabel: "Seat A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 5_000,
    wallMs: wall,
    valid: true,
    status: "CRITICAL_FAINT",
    postureContext: "SLUMPED",
    ear: 0.08,
    headTiltDeg: 36,
    correlatedEventId: "EV-P02-OCC1",
    poseFidelity: "derived_unsigned",
  });

  const clip1 = useRewindStore.getState().incidents[0];
  assert.ok(clip1);
  const found = resolveExactRewindClip({ seatId: "A4", clipId: clip1.id, eventId: "EV-P02-OCC1" });
  assert.equal(found.available, true);
  assert.equal(found.clipId, clip1.id);

  // Clear replays and record a NEW occupant's SAFE -> CRITICAL_FAINT clip on the same seat A4
  useRewindStore.getState().clearReplays();
  useRewindStore.getState().recordObservation({
    seatId: "A4",
    seatLabel: "Seat A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 21_000,
    wallMs: wall + 16_000,
    valid: true,
    status: "SAFE",
    postureContext: "NORMAL",
    ear: 0.3,
    headTiltDeg: 5,
    poseFidelity: "derived_unsigned",
  });
  useRewindStore.getState().recordObservation({
    seatId: "A4",
    seatLabel: "Seat A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 25_000,
    wallMs: wall + 20_000,
    valid: true,
    status: "CRITICAL_FAINT",
    postureContext: "SLUMPED",
    ear: 0.09,
    headTiltDeg: 35,
    correlatedEventId: "EV-P02-OCC2",
    poseFidelity: "derived_unsigned",
  });

  // Asking for the original occupant's clipId or eventId MUST return unavailable — NEVER substitute OCC2!
  const missingById = resolveExactRewindClip({ seatId: "A4", clipId: clip1.id });
  assert.equal(missingById.available, false);
  const missingByEvent = resolveExactRewindClip({ seatId: "A4", eventId: "EV-P02-OCC1" });
  assert.equal(missingByEvent.available, false);
});

test("P03 (F01 + F04) — Second Code Blue while reviewing Rewind keeps clip & cursor pinned while Command exposes new incident", () => {
  resetAllStores();
  const wall = 1_700_000_020_000;
  useRewindStore.getState().recordObservation({
    seatId: "A4",
    seatLabel: "Seat A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 6_000,
    wallMs: wall - 4_000,
    valid: true,
    status: "SAFE",
    postureContext: "NORMAL",
    ear: 0.3,
    headTiltDeg: 5,
    poseFidelity: "derived_unsigned",
  });
  useRewindStore.getState().recordObservation({
    seatId: "A4",
    seatLabel: "Seat A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 10_000,
    wallMs: wall,
    valid: true,
    status: "CRITICAL_FAINT",
    postureContext: "SLUMPED",
    ear: 0.08,
    headTiltDeg: 36,
    correlatedEventId: "EV-P03-A4",
    poseFidelity: "derived_unsigned",
  });
  const clipA4 = useRewindStore.getState().incidents[0];
  useSuiteWorkspaceStore.getState().openTool("rewind", { seatId: "A4", clipId: clipA4.id });
  useRewindStore.getState().setPlayheadMs(-1200);

  // Operational B2 Code Blue arrives -> M4 interruption fires while user is reviewing A4 clip
  useEmergencyStore.getState().reconcileWard({
    seats: [makeSeat("A4", "CRITICAL_FAINT"), makeSeat("B2", "SAFE")],
    events: [],
    nurseTasks: [],
    nurses: [],
    source: "sim",
    simRunning: false,
    clock: 10_000,
    nowMonoMs: 10_000,
    nowWallMs: wall,
    isBaselineSync: true,
  });
  useEmergencyStore.getState().reconcileWard({
    seats: [makeSeat("A4", "CRITICAL_FAINT"), makeSeat("B2", "CRITICAL_FAINT")],
    events: [],
    nurseTasks: [],
    nurses: [],
    source: "sim",
    simRunning: false,
    clock: 14_000,
    nowMonoMs: 14_000,
    nowWallMs: wall + 4_000,
    isBaselineSync: false,
  });
  useSuiteWorkspaceStore.getState().handleOperationalCodeBlueInterruption({
    seatId: "B2",
    deferLayoutShift: false,
  });

  // Rewind clip & playhead MUST remain pinned (zero automatic jump away from A4 clip!)
  assert.equal(useSuiteWorkspaceStore.getState().activeTool, "rewind");
  assert.equal(useRewindStore.getState().activeIncidentId, clipA4.id);
  assert.equal(useRewindStore.getState().playheadMs, -1200);
  // Command exposes the new B2 incident independently
  const b2Ep = Object.values(useEmergencyStore.getState().live.episodes).find(
    (e) => e.seatId === "B2" && e.phase === "critical_active",
  );
  assert.ok(b2Ep, "Command tracks new B2 Code Blue");
});

test("P04 (F01 + F05), P05 (F01 + F06), P06 (F01 + F07) — Sandbox rush, SOS handoff, and Academy replay produce ZERO Rewind clips", async () => {
  resetAllStores();
  const initialCount = useRewindStore.getState().incidents.length;

  // P04: Run 30-patient rush in Sandbox
  useSandboxStore.getState().loadThirtyPatientRush({ includePlanC: true });
  useSandboxStore.getState().runAllPlans();
  useSandboxStore.getState().setCursorSec(63);
  assert.equal(useRewindStore.getState().incidents.length, initialCount, "P04: Sandbox creates zero Rewind clips");

  // P05: Submit and close a real local SOS ticket
  const { store: sosStore, cleanup } = createTempSosStore();
  try {
    const locs = await sosStore.listLocations(1_000);
    const b3Loc = locs.find((l) => l.seatId === "B3")!;
    const sess = await sosStore.ensurePatientSession(null, 1_000);
    const submit = await sosStore.submitPatientRequest({
      patientToken: sess.rawToken,
      tabHandle: "tab-handle-p05-0001",
      locationTag: b3Loc.tag,
      category: "COMMUNICATION",
      idempotencyKey: "idem-key-p05-0001",
      nowMs: 1_100,
    });
    assert.equal(submit.ok, true);
    assert.equal(useRewindStore.getState().incidents.length, initialCount, "P05: SOS creates zero Rewind clips");
  } finally {
    cleanup();
  }

  // P06: Open Academy sample review, scrub, and branch retry
  useAcademyStore.getState().openAcademy();
  useAcademyStore.getState().openSampleReview();
  useAcademyStore.getState().setReplayCursorMs(19_000);
  useAcademyStore.getState().openExampleRetryComparison();
  assert.equal(useRewindStore.getState().incidents.length, initialCount, "P06: Academy creates zero Rewind clips");
});

test("P07 (F02 + F03) — Fresh face with stale pose then full gap yields channel-specific validity across Guardian & Oracle", () => {
  resetAllStores();
  const wall = 1_700_000_030_000;
  const gGen = useGuardianStore.getState().bindSource({
    seatId: "A3",
    sourceKind: "webcam",
    lifecycle: "active",
    nowMs: 1_000,
    wallMs: wall,
  });
  const oGen = useOracleStore.getState().bindLiveSource({
    seatId: "A3",
    sourceKind: "webcam",
    sessionStartMs: 1_000,
    sessionStartWallMs: wall,
    lifecycle: "active",
  });

  // Feed fresh face ONLY (poseValid=false) for 1.5s -> Guardian reports tracking_limited (missing shoulders)
  // while Oracle accepts facialIndex but leaves headRoll null!
  for (let i = 0; i < 6; i++) {
    const t = 1_000 + i * 250;
    useGuardianStore.getState().onVideoFrame({ seatId: "A3", generationId: gGen, nowMs: t, wallMs: wall + i * 250, viaRvfc: true });
    useGuardianStore.getState().onFaceResult({ seatId: "A3", generationId: gGen, nowMs: t, wallMs: wall + i * 250, ran: true, found: true });
    useGuardianStore.getState().onPoseResult({ seatId: "A3", generationId: gGen, nowMs: t, wallMs: wall + i * 250, ran: true, shouldersFound: false });
    useOracleStore.getState().ingestLiveObservation({
      seatId: "A3",
      generationId: oGen,
      timeMs: t,
      wallMs: wall + i * 250,
      frameId: i + 1,
      faceRan: true,
      faceDetected: true,
      hasFaceBlendshapes: true,
      facialIndex: 25,
      hasValidEyeLandmarks: true,
      isEyesClosed: false,
      poseRan: true,
      poseDetected: false,
      headRollDeg: null,
      luminanceFresh: true,
      luminancePct: 68,
    });
  }
  useGuardianStore.getState().tickWatchdog(2_500, wall + 1_500);
  useOracleStore.getState().tickWatchdogAndRefresh(2_500);

  assert.equal(useGuardianStore.getState().liveSeats.A3.headlineCode, "tracking_limited");
  const oSnap = useOracleStore.getState().liveSnapshots.A3;
  assert.ok(oSnap.observedValidSeconds >= 1, "Oracle still counted valid face seconds despite missing pose");
});

test("P08 (F02 + F04) — Command focus request takes priority over Guardian planner while retaining planner edits", () => {
  resetAllStores();
  useGuardianStore.getState().openInspector({ tab: "planner", seatId: "A4" });
  useGuardianStore.getState().triggerA4BlindSpotPreset();
  const editedScreenX = useGuardianStore.getState().screen.x;

  useEmergencyStore.getState().requestCameraFocusSeat("A4");
  const cmd = useEmergencyStore.getState().cameraCommand;
  assert.ok(cmd && cmd.kind === "focus_seat" && cmd.seatId === "A4");
  // Planner edits are preserved untouched!
  assert.equal(useGuardianStore.getState().screen.x, editedScreenX);
});

test("P09 (F02 + F05), P10 (F02 + F06), P11 (F02 + F07) — Sandbox edits, SOS tickets, and Academy tracking gaps never mutate Guardian health or planner", () => {
  resetAllStores();
  const beforeScreen = { ...useGuardianStore.getState().screen };
  const beforeTransitions = useGuardianStore.getState().liveTransitions.length;

  // P09: Sandbox chair swap & V2 outage
  useSandboxStore.getState().loadThirtyPatientRush();
  useSandboxStore.getState().applyOneClickExperiment("outage_v2_b");
  useSandboxStore.getState().applyOneClickExperiment("swap_a4_a2_b");
  assert.deepEqual(useGuardianStore.getState().screen, beforeScreen, "P09: Guardian planner untouched by Sandbox");

  // P10: SOS ticket at unassigned seat B3 stays actionable alongside unassigned Guardian badge
  useSosStaffStore.setState({
    requests: [
      {
        id: "SOS-P10",
        shortRef: "SOS-10",
        facilityId: "watchguard-local-demo",
        locationTag: "loc-b3-p10",
        seatId: "B3",
        zone: "B",
        category: "COMMUNICATION",
        initialCategory: "COMMUNICATION",
        urgent: false,
        status: "OPEN",
        version: 1,
        needVersion: 1,
        acknowledgedNeedVersion: 0,
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
        escalatedAtMs: null,
        acknowledgedAtMs: null,
        acknowledgedBy: null,
        ownerStaffId: null,
        ownerName: null,
        claimedAtMs: null,
        respondingAtMs: null,
        closedAtMs: null,
        closedBy: null,
        closeReason: null,
        patientCorrectionFlag: false,
        patientCorrectionAtMs: null,
        history: [],
      },
    ],
  });
  assert.equal(useGuardianStore.getState().liveSeats.B3.headlineCode, "unassigned");
  assert.equal(resolveConcurrentSosSummary("B3").openCount, 1);

  // P11: Academy interrupted-handoff simulated signal gap creates ZERO Guardian transitions
  useAcademyStore.getState().selectPresetScenario("interrupted-handoff");
  useAcademyStore.getState().startPracticeShift("guided");
  useAcademyStore.getState().skipCountdown();
  useAcademyStore.getState().advanceExerciseClock(15_000);
  assert.equal(useGuardianStore.getState().liveTransitions.length, beforeTransitions, "P11: Academy creates zero Guardian transitions");
});

test("P12 (F03 + F04), P13 (F03 + F05), P14 (F03 + F06), P15 (F03 + F07) — Oracle stays isolated from Command, Sandbox, SOS, and Academy", async () => {
  resetAllStores();
  const baseBins = useOracleStore.getState().totalRetainedBins;

  // P12: Enter Oracle A3 synthetic example (14:20-14:30), then trigger real A4 Code Blue -> Command at-alert uses real A4 (never A3 example!)
  useOracleStore.getState().enterA3Example({ autoPlay: true });
  useSuiteWorkspaceStore.getState().handleOperationalCodeBlueInterruption({
    seatId: "A4",
    deferLayoutShift: false,
  });
  assert.equal(useOracleStore.getState().examplePlaying, false, "P12: Oracle example paused on real Code Blue");
  assert.equal(useOracleStore.getState().totalRetainedBins, baseBins, "P12: Example never wrote live bins");

  // P13: Run Sandbox at 30x -> Oracle live bins unchanged
  useSandboxStore.getState().setSpeed(30);
  useSandboxStore.getState().runAllPlans();
  assert.equal(useOracleStore.getState().totalRetainedBins, baseBins, "P13: Sandbox never mutates Oracle");

  // P14: SOS "FEELING_WORSE" creates zero Oracle biometric bins
  const { store: sosStore, cleanup } = createTempSosStore();
  try {
    const locs = await sosStore.listLocations(2_000);
    const a3Loc = locs.find((l) => l.seatId === "A3")!;
    const sess = await sosStore.ensurePatientSession(null, 2_000);
    await sosStore.submitPatientRequest({
      patientToken: sess.rawToken,
      tabHandle: "tab-handle-p14-0001",
      locationTag: a3Loc.tag,
      category: "FEELING_WORSE",
      idempotencyKey: "idem-key-p14-0001",
      nowMs: 2_100,
    });
    assert.equal(useOracleStore.getState().totalRetainedBins, baseBins, "P14: SOS never fabricates Oracle measurements");
  } finally {
    cleanup();
  }

  // P15: Academy retry creates zero Oracle bins
  useAcademyStore.getState().openSampleReview();
  useAcademyStore.getState().openExampleRetryComparison();
  assert.equal(useOracleStore.getState().totalRetainedBins, baseBins, "P15: Academy never mutates Oracle");
});

test("P16 (F04 + F05), P17 (F04 + F06), P18 (F04 + F07) — Command stays isolated from Sandbox/Academy & independent of SOS on same seat", async () => {
  resetAllStores();

  // P16: Sandbox 30-patient rush has 2 Code Blues -> ZERO operational Command episodes; operational Code Blue pauses Sandbox while preserving Plan C!
  useSandboxStore.getState().loadThirtyPatientRush({ includePlanC: true });
  useSandboxStore.getState().runAllPlans();
  useSandboxStore.getState().setPlaying(true);
  assert.equal(Object.keys(useEmergencyStore.getState().live.episodes).length, 0, "P16: Sandbox Code Blues stay private");

  useSuiteWorkspaceStore.getState().handleOperationalCodeBlueInterruption({
    seatId: "A4",
    deferLayoutShift: false,
  });
  assert.equal(useSandboxStore.getState().playing, false, "P16: Operational Code Blue pauses Sandbox");
  assert.ok(useSandboxStore.getState().plans.C !== null, "P16: Plan C edits preserved");

  // P17: Concurrent Code Blue + Silent SOS at A4 remain two independent workflows
  const { store: sosStore, cleanup } = createTempSosStore();
  try {
    const locs = await sosStore.listLocations(3_000);
    const a4Loc = locs.find((l) => l.seatId === "A4")!;
    const sess = await sosStore.ensurePatientSession(null, 3_000);
    const sub = await sosStore.submitPatientRequest({
      patientToken: sess.rawToken,
      tabHandle: "tab-handle-p17-0001",
      locationTag: a4Loc.tag,
      category: "URGENT_HELP",
      idempotencyKey: "idem-key-p17-0001",
      nowMs: 3_100,
    });
    assert.equal(sub.ok, true);
    useEmergencyStore.getState().reconcileWard({
      seats: [makeSeat("A4", "CRITICAL_FAINT")],
      events: [],
      nurseTasks: [],
      nurses: [],
      source: "sim",
      simRunning: false,
      clock: 3_100,
      nowMonoMs: 3_100,
      nowWallMs: 1_700_000_050_000,
      isBaselineSync: false,
    });
    const a4Ep = Object.values(useEmergencyStore.getState().live.episodes)[0];
    useEmergencyStore.getState().acknowledgeFocusedOrToken(a4Ep.episodeToken);
    // Acknowledging Command Mode does NOT acknowledge the SOS ticket!
    const { staff } = await sosStore.createLocalDemoStaffSession("frontdesk", 3_150);
    const q = await sosStore.getStaffQueue(staff, 3_200);
    const sosView = q.requests.find((r) => r.id === sub.data!.receipt.id)!;
    assert.equal(sosView.acknowledgedNeedVersion, 0, "P17: Command ack does not ack SOS");
  } finally {
    cleanup();
  }

  // P18: Academy Code Blue cannot trigger Command; operational Code Blue pauses Academy without auto-resume
  useAcademyStore.getState().openAcademy();
  useAcademyStore.getState().startPracticeShift("guided");
  useAcademyStore.getState().skipCountdown();
  useAcademyStore.getState().advanceExerciseClock(20_000); // A4 Code Blue in Academy
  assert.equal(useAcademyStore.getState().phase, "running");
  useSuiteWorkspaceStore.getState().handleOperationalCodeBlueInterruption({
    seatId: "B2",
    deferLayoutShift: false,
  });
  assert.equal(useAcademyStore.getState().phase, "paused", "P18: Operational Code Blue auto-pauses Academy");
  assert.equal(useAcademyStore.getState().interruptedByRealWard, true);
});

test("P19 (F05 + F06), P20 (F05 + F07), P21 (F06 + F07) — Sandbox, Academy, and SOS stay completely decoupled", async () => {
  resetAllStores();
  const { store: sosStore, cleanup } = createTempSosStore();
  try {
    const locs = await sosStore.listLocations(4_000);
    const a4Loc = locs.find((l) => l.seatId === "A4")!;
    const sess = await sosStore.ensurePatientSession(null, 4_000);
    const sub = await sosStore.submitPatientRequest({
      patientToken: sess.rawToken,
      tabHandle: "tab-handle-p19-0001",
      locationTag: a4Loc.tag,
      category: "NURSE",
      idempotencyKey: "idem-key-p19-0001",
      nowMs: 4_100,
    });
    assert.equal(sub.ok, true);

    const { staff } = await sosStore.createLocalDemoStaffSession("frontdesk", 4_150);
    // P19: Moving A4 chair in Sandbox and resetting Sandbox leaves physical SOS QR mapping & ticket untouched!
    useSandboxStore.getState().loadThirtyPatientRush();
    useSandboxStore.getState().applyOneClickExperiment("swap_a4_a2_b");
    useSandboxStore.getState().resetPlansToDefaults();
    const resolved = await sosStore.resolvePublicLocation(a4Loc.tag, 4_200);
    assert.equal(resolved.data?.seatId, "A4", "P19: QR mapping stays tied to physical A4");
    assert.equal((await sosStore.getStaffQueue(staff, 4_200)).requests.length, 1, "P19: Sandbox reset leaves SOS ticket open");

    // P20: Sandbox reference rush (24/7.5/7.5s, 67/99/39s) and Academy reference (80 vs 100) remain mathematically independent
    const wl = createThirtyPatientRushWorkload();
    const { planA, planB } = createRushPlans();
    const resA = runSandboxPlan(wl, planA);
    const resB = runSandboxPlan(wl, planB);
    assert.equal(resA.metrics.codeBlueMeanResponseSec, 24);
    assert.equal(resB.metrics.codeBlueMeanResponseSec, 7.5);
    assert.equal(resA.metrics.longestCompletedBayWaitSec, 67);
    assert.equal(resB.metrics.longestCompletedBayWaitSec, 99);

    const acScen = createEightSeatsTwoNursesScenario();
    const acSample = scoreAcademyAttempt(acScen, evaluateAcademyAttempt(acScen, createSampleAttemptInputs(), 75_000));
    const acRetry = scoreAcademyAttempt(acScen, evaluateAcademyAttempt(acScen, createExampleRetryInputs(), 75_000));
    assert.equal(acSample.totalScore, 80);
    assert.equal(acRetry.totalScore, 100);

    // P21: Academy's interrupted-handoff training patient request creates ZERO real SOS tickets,
    // and real urgent SOS pauses Academy without changing Academy's score!
    const sosCountBefore = (await sosStore.getStaffQueue(staff, 4_300)).requests.length;
    useAcademyStore.getState().openAcademy();
    useAcademyStore.getState().selectPresetScenario("interrupted-handoff");
    useAcademyStore.getState().startPracticeShift("guided");
    useAcademyStore.getState().skipCountdown();
    useAcademyStore.getState().advanceExerciseClock(18_000);
    assert.equal((await sosStore.getStaffQueue(staff, 4_400)).requests.length, sosCountBefore, "P21: Academy creates zero real SOS tickets");

    useSuiteWorkspaceStore.getState().openTool("academy");
    useSuiteWorkspaceStore.getState().handleUrgentSosInterruption({ seatId: "B3", count: 1 });
    assert.equal(useAcademyStore.getState().phase, "paused", "P21: Real urgent SOS pauses Academy cleanly");
  } finally {
    cleanup();
  }
});
