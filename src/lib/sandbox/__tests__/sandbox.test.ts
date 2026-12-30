import test from "node:test";
import assert from "node:assert/strict";

import { resolveHospitalSandboxEnabled } from "../config";
import {
  buildPlaybackSnapshotAt,
  explainIncidentWait,
  findFirstDifferenceSec,
  runSandboxPlan,
  validateSandboxPlan,
  validateSandboxWorkload,
} from "../engine";
import {
  computeRouteForAnchor,
  createOriginalLayout,
  moveOrSwapSeatInLayout,
  validateLayout,
} from "../layout";
import {
  clonePlanWithId,
  createDefaultCameras,
  createRushPlans,
  createThirtyPatientRushWorkload,
  generateSeededWorkload,
} from "../presets";
import type { SandboxWorkload } from "../types";

// ---------------------------------------------------------------------------
// 1. Feature Flag Behavior
// ---------------------------------------------------------------------------
test("feature flag honors explicit on/off and defaults ON in dev, OFF in prod", () => {
  assert.equal(resolveHospitalSandboxEnabled("true", "production"), true);
  assert.equal(resolveHospitalSandboxEnabled("1", "production"), true);
  assert.equal(resolveHospitalSandboxEnabled("false", "development"), false);
  assert.equal(resolveHospitalSandboxEnabled("0", "development"), false);
  assert.equal(resolveHospitalSandboxEnabled(undefined, "development"), true);
  assert.equal(resolveHospitalSandboxEnabled(undefined, "production"), false);
});

// ---------------------------------------------------------------------------
// 2. Exact Section 8 Route Geometry & Walk Times
// ---------------------------------------------------------------------------
test("exact nurse route lengths and travel times match WaitingRoomInterior geometry", () => {
  const rA1 = computeRouteForAnchor("A1", 2);
  const rA2 = computeRouteForAnchor("A2", 2);
  const rA4 = computeRouteForAnchor("A4", 2);
  const rB2 = computeRouteForAnchor("B2", 2);

  assert.equal(rA1.outboundLengthUnits, 7.88);
  assert.equal(rA1.travelSec, 4);
  assert.equal(rA2.outboundLengthUnits, 5.3);
  assert.equal(rA2.travelSec, 3);
  assert.equal(rA4.outboundLengthUnits, 8.35);
  assert.equal(rA4.travelSec, 5);
  assert.equal(rB2.outboundLengthUnits, 7.88);
  assert.equal(rB2.travelSec, 4);
});

// ---------------------------------------------------------------------------
// 3. Exact Section 8 Worked Example — Plans A, B, and C
// ---------------------------------------------------------------------------
test("Section 8 30-patient rush matches EVERY exact metric for Plans A, B, and C", () => {
  const workload = createThirtyPatientRushWorkload();
  const { planA, planB, planC } = createRushPlans();

  const resA = runSandboxPlan(workload, planA);
  const resB = runSandboxPlan(workload, planB);
  const resC = runSandboxPlan(workload, planC);

  assert.equal(resA.conservationVerified, true);
  assert.equal(resB.conservationVerified, true);
  assert.equal(resC.conservationVerified, true);

  // Initial seating: 8 seated, 22 in intake queue
  for (const res of [resA, resB, resC]) {
    assert.equal(res.metrics.initialOccupiedSeats, 8);
    assert.equal(res.metrics.initialIntakeOverflow, 22);
    assert.equal(res.metrics.totalNurseBusySec, 151); // 43 + 55 + 53 = 151 s
  }

  // ---- Plan A (2 nurses, 1 bay) ----
  const aE1 = resA.incidents.find((i) => i.eventId === "E001")!;
  const aE2 = resA.incidents.find((i) => i.eventId === "E002")!;
  const aE3 = resA.incidents.find((i) => i.eventId === "E003")!;

  assert.equal(aE1.noticedSec, 53);
  assert.equal(aE1.assignedSec, 53);
  assert.equal(aE1.arrivedSec, 57);
  assert.equal(aE1.onSceneEndSec, 92);
  assert.equal(aE1.bayAdmittedSec, 92);
  assert.equal(aE1.bayEndSec, 152);

  assert.equal(aE2.noticedSec, 63);
  assert.equal(aE2.assignedSec, 63);
  assert.equal(aE2.arrivedSec, 68);
  assert.equal(aE2.onsetToArrivalSec, 8);
  assert.equal(aE2.onSceneEndSec, 113);
  assert.equal(aE2.bayAdmittedSec, 152);
  assert.equal(aE2.bayWaitSec, 39);
  assert.equal(aE2.bayEndSec, 212);

  assert.equal(aE3.noticedSec, 63);
  assert.equal(aE3.assignedSec, 96);
  assert.equal(aE3.assignmentWaitSec, 33);
  assert.equal(aE3.arrivedSec, 100);
  assert.equal(aE3.onsetToArrivalSec, 40); // 3 + 33 + 4 = 40 s
  assert.equal(aE3.onSceneEndSec, 145);
  assert.equal(aE3.bayAdmittedSec, 212);
  assert.equal(aE3.bayWaitSec, 67);
  assert.equal(aE3.bayEndSec, 272);

  assert.equal(resA.metrics.codeBlueMeanResponseSec, 24);
  assert.equal(resA.metrics.codeBlueMetTarget, 1);
  assert.equal(resA.metrics.codeBlueMissedTarget, 1);
  assert.equal(resA.metrics.longestCompletedBayWaitSec, 67);
  assert.equal(resA.metrics.lastBayServiceEndSec, 272);

  // ---- Plan B (3 nurses, 1 bay) ----
  const bE2 = resB.incidents.find((i) => i.eventId === "E002")!;
  const bE3 = resB.incidents.find((i) => i.eventId === "E003")!;

  assert.equal(bE2.assignedSec, 63);
  assert.equal(bE2.arrivedSec, 68);
  assert.equal(bE2.onsetToArrivalSec, 8);
  assert.equal(bE2.onSceneEndSec, 113);
  assert.equal(bE2.bayAdmittedSec, 212); // B2 beat A4 by 1s (112 vs 113)!
  assert.equal(bE2.bayWaitSec, 99);

  assert.equal(bE3.assignedSec, 63);
  assert.equal(bE3.arrivedSec, 67);
  assert.equal(bE3.onsetToArrivalSec, 7); // 3 + 0 + 4 = 7 s
  assert.equal(bE3.onSceneEndSec, 112);
  assert.equal(bE3.bayAdmittedSec, 152);
  assert.equal(bE3.bayWaitSec, 40);

  assert.equal(resB.metrics.codeBlueMeanResponseSec, 7.5);
  assert.equal(resB.metrics.codeBlueMetTarget, 2);
  assert.equal(resB.metrics.longestCompletedBayWaitSec, 99);
  assert.equal(resB.metrics.lastBayServiceEndSec, 272);

  // ---- Plan C (3 nurses, 2 bays) ----
  const cE2 = resC.incidents.find((i) => i.eventId === "E002")!;
  const cE3 = resC.incidents.find((i) => i.eventId === "E003")!;
  assert.equal(cE3.bayAdmittedSec, 112);
  assert.equal(cE3.bayWaitSec, 0);
  assert.equal(cE2.bayAdmittedSec, 152);
  assert.equal(cE2.bayWaitSec, 39);
  assert.equal(resC.metrics.codeBlueMeanResponseSec, 7.5);
  assert.equal(resC.metrics.codeBlueMetTarget, 2);
  assert.equal(resC.metrics.longestCompletedBayWaitSec, 39);
  assert.equal(resC.metrics.lastBayServiceEndSec, 212);

  // ---- First difference & "Why did B2 wait?" explanation ----
  assert.equal(findFirstDifferenceSec(resA, resB), 63);

  const whyAat63 = explainIncidentWait(resA, "E003", 63)!;
  assert.ok(whyAat63.summary.includes("awaiting a free nurse"));
  assert.equal(whyAat63.busyNursesAtNotice.length, 2);

  const whyAatEnd = explainIncidentWait(resA, "E003", 1800)!;
  assert.ok(whyAatEnd.formulaBreakdown.includes("3 + 33 + 4 = 40 s"));

  const whyBatEnd = explainIncidentWait(resB, "E003", 1800)!;
  assert.ok(whyBatEnd.formulaBreakdown.includes("3 + 0 + 4 = 7 s"));
});

// ---------------------------------------------------------------------------
// 4. Section 8 Experiment 2 (Camera V2 Outage [55, 120)) & Experiment 3 (Swap A4 <-> A2)
// ---------------------------------------------------------------------------
test("Section 8 Experiment 2: V2 outage [55, 120) delays A4 to 123s notice / 128s arrival (68s) while B2 stays 7s", () => {
  const workload = createThirtyPatientRushWorkload();
  const { planB } = createRushPlans();
  const outagePlan = clonePlanWithId(planB, "B");
  outagePlan.outages = [{ id: "v2-out", cameraId: "V2", startSec: 55, endSec: 120 }];

  const res = runSandboxPlan(workload, outagePlan);
  const e2 = res.incidents.find((i) => i.eventId === "E002")!;
  const e3 = res.incidents.find((i) => i.eventId === "E003")!;

  assert.equal(e2.noticedSec, 123);
  assert.equal(e2.assignedSec, 123);
  assert.equal(e2.arrivedSec, 128);
  assert.equal(e2.onsetToArrivalSec, 68);
  assert.equal(e2.codeBlueTargetStatus, "missed");

  assert.equal(e3.noticedSec, 63);
  assert.equal(e3.arrivedSec, 67);
  assert.equal(e3.onsetToArrivalSec, 7);
});

test("Section 8 Experiment 3: swapping physical positions of A4 and A2 changes A4 walk to 3s and flips bay order so B2 waits 100s", () => {
  const workload = createThirtyPatientRushWorkload();
  const { planB } = createRushPlans();
  const swapped = clonePlanWithId(planB, "B");
  swapped.layout = moveOrSwapSeatInLayout(swapped.layout, "A4", "A2");

  // Physical anchors swapped, logical identities unchanged
  assert.equal(swapped.layout.A4, "A2");
  assert.equal(swapped.layout.A2, "A4");

  const res = runSandboxPlan(workload, swapped);
  const e2 = res.incidents.find((i) => i.eventId === "E002")!;
  const e3 = res.incidents.find((i) => i.eventId === "E003")!;

  assert.equal(e2.seatAtOnset, "A4");
  assert.equal(e2.anchorAtAssignment, "A2");
  assert.equal(e2.outboundTravelSec, 3);
  assert.equal(e2.arrivedSec, 66);
  assert.equal(e2.onsetToArrivalSec, 6);
  assert.equal(e2.onSceneEndSec, 111); // 1s ahead of B2 (112)!
  assert.equal(e2.bayAdmittedSec, 152);
  assert.equal(e2.bayWaitSec, 41);

  assert.equal(e3.onSceneEndSec, 112);
  assert.equal(e3.bayAdmittedSec, 212);
  assert.equal(e3.bayWaitSec, 100); // Bay wait increases to 100s!
  assert.equal(res.metrics.codeBlueMeanResponseSec, 6.5);
});

// ---------------------------------------------------------------------------
// 5. Reproducibility, Plan Independence & Boundary Rules
// ---------------------------------------------------------------------------
test("reproducibility: reverse execution order and adding Plan C do not alter Plan A or B", () => {
  const workload = createThirtyPatientRushWorkload();
  const { planA, planB, planC } = createRushPlans();

  const a1 = runSandboxPlan(workload, planA);
  const b1 = runSandboxPlan(workload, planB);

  const c2 = runSandboxPlan(workload, planC);
  const b2 = runSandboxPlan(workload, planB);
  const a2 = runSandboxPlan(workload, planA);

  assert.deepEqual(a1.metrics, a2.metrics);
  assert.deepEqual(b1.metrics, b2.metrics);
  assert.deepEqual(a1.eventLog, a2.eventLog);
  assert.deepEqual(b1.eventLog, b2.eventLog);
  assert.equal(c2.metrics.longestCompletedBayWaitSec, 39);
});

test("boundary rule: assisted notice completing exactly when outage starts IS accepted; interrupted notice restarts", () => {
  const workload = createThirtyPatientRushWorkload();
  const { planB } = createRushPlans();

  // Outage starts at t = 63 (exact moment E002 completes its 3s assisted streak from 60..63)
  const exactEdge = clonePlanWithId(planB, "B");
  exactEdge.outages = [{ id: "edge-63", cameraId: "V2", startSec: 63, endSec: 90 }];
  const resEdge = runSandboxPlan(workload, exactEdge);
  assert.equal(resEdge.incidents.find((i) => i.eventId === "E002")!.noticedSec, 63);

  // Outage starts at t = 62 (interrupts 2s of a 3s streak -> must restart at 70 -> noticed at 73)
  const interrupted = clonePlanWithId(planB, "B");
  interrupted.outages = [{ id: "cut-62", cameraId: "V2", startSec: 62, endSec: 70 }];
  const resCut = runSandboxPlan(workload, interrupted);
  assert.equal(resCut.incidents.find((i) => i.eventId === "E002")!.noticedSec, 73);
});

test("changing an assumed duration (on-scene or bay service) actually changes outcomes", () => {
  const wl1 = createThirtyPatientRushWorkload();
  const wl2 = createThirtyPatientRushWorkload();
  wl2.assumptions.bayServiceSec = 90;
  const { planA } = createRushPlans();

  const r1 = runSandboxPlan(wl1, planA);
  const r2 = runSandboxPlan(wl2, planA);
  assert.notEqual(r1.metrics.lastBayServiceEndSec, r2.metrics.lastBayServiceEndSec);
  assert.equal(r2.metrics.lastBayServiceEndSec, 362); // 92 + 90*3 = 362
});

// ---------------------------------------------------------------------------
// 6. Edge Cases & Conservation (0 incidents, queued intake incident, exact 30s target, unfinished horizon)
// ---------------------------------------------------------------------------
test("edge cases: zero incidents, intake-queue incident manual fallback, exact 30s target, and validation", () => {
  const emptyWl: SandboxWorkload = {
    id: "empty-inc",
    name: "Routine Only",
    isFixedFixture: true,
    seed: 1,
    arrivalPattern: "burst",
    participants: [
      { id: "P001", arrivalSec: 0, routineStaySec: 120 },
      { id: "P002", arrivalSec: 10, routineStaySec: 120 },
    ],
    incidents: [],
    assumptions: {
      horizonSec: 600,
      travelSpeedUnitsPerSec: 2,
      onSceneSec: { code_blue: 45, pain: 35, sleep: 20 },
      bayServiceSec: 60,
      codeBlueTargetSec: 30,
    },
  };
  const { planA } = createRushPlans();
  const emptyRes = runSandboxPlan(emptyWl, planA);
  assert.equal(emptyRes.conservationVerified, true);
  assert.equal(emptyRes.metrics.codeBlueMeanResponseSec, null);
  assert.equal(emptyRes.metrics.totalNurseBusySec, 0);
  assert.equal(emptyRes.metrics.allDepartedSec, 130);

  // Incident on queued intake participant (P009 at t=20 when all 8 chairs are full): must use manual notice & INTAKE route!
  const rushWl = createThirtyPatientRushWorkload();
  rushWl.incidents.push({ id: "E004", participantId: "P009", kind: "code_blue", onsetSec: 20 });
  const rushPlan = clonePlanWithId(planA, "A");
  rushPlan.manualNoticeSec = 28; // 20 + 28 = 48 noticed, walk to INTAKE (2s) -> arrives 50s -> onset-to-arrival EXACTLY 30s!
  const intakeRes = runSandboxPlan(rushWl, rushPlan);
  assert.equal(intakeRes.conservationVerified, true);
  const e4 = intakeRes.incidents.find((i) => i.eventId === "E004")!;
  assert.equal(e4.noticeMethod, "manual");
  assert.equal(e4.locationAtAssignment, "INTAKE");
  assert.equal(e4.onsetToArrivalSec, 30);
  assert.equal(e4.codeBlueTargetStatus, "met"); // exact deadline meets target!

  // Unfinished work at short horizon (120s) preserves conservation and records unfinished counts
  const shortWl = createThirtyPatientRushWorkload();
  shortWl.assumptions.horizonSec = 120;
  const shortRes = runSandboxPlan(shortWl, planA);
  assert.equal(shortRes.conservationVerified, true);
  assert.ok(shortRes.metrics.unfinishedCounts.inIntake > 0);
  assert.ok(shortRes.metrics.unfinishedCounts.inBay > 0);
  assert.ok(shortRes.metrics.unfinishedCounts.inOnSceneOrTravel > 0);

  // Playback snapshot at 01:03 in Rush Plan A shows 8 seated, 22 intake, N1 on A1, N2 outbound to A4, E003 awaiting nurse
  const snap63 = buildPlaybackSnapshotAt(createThirtyPatientRushWorkload(), runSandboxPlan(createThirtyPatientRushWorkload(), planA), 63);
  assert.equal(Object.keys(snap63.seatedBySeatId).length, 8);
  assert.equal(snap63.intakeQueueIds.length, 22);
  assert.deepEqual(snap63.awaitingNurseEventIds, ["E003"]);
  assert.equal(snap63.nurses[0].status, "on_scene");
  assert.equal(snap63.nurses[1].status, "outbound");

  // Validation rejects invalid layout (duplicate physical anchor), out-of-range nurses, and invalid horizon
  const badLayout = createOriginalLayout();
  badLayout.A2 = "A1";
  assert.equal(validateLayout(badLayout).valid, false);
  const badPlan = clonePlanWithId(planA, "A");
  badPlan.nurses = 0;
  assert.ok(validateSandboxPlan(badPlan, 1800).length > 0);
  const badWl = generateSeededWorkload({ preset: "outpatient", seed: 42 });
  badWl.assumptions.horizonSec = 10;
  assert.ok(validateSandboxWorkload(badWl).length > 0);
});
