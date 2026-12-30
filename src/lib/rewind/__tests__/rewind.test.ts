import test from "node:test";
import assert from "node:assert/strict";
import { REWIND_CONFIG, resolveRewindEnabled } from "../config";
import { RewindRecorder } from "../recorder";
import {
  deriveWhatChanged,
  evaluateClipAt,
  stepRecordedSample,
} from "../timeline";
import {
  SYNTHETIC_A4_ALERT_FIXTURE,
  SYNTHETIC_B1_PHONE_FIXTURE,
} from "../fixtures";
import { deriveMinimalPoseAngles } from "../poseExtractor";
import { WardSimWorld, SURGE_PRESETS } from "../../simulation";

test("1. Feature switch resolves explicit on/off and safe defaults", () => {
  assert.equal(resolveRewindEnabled("true", "production"), true);
  assert.equal(resolveRewindEnabled("1", "production"), true);
  assert.equal(resolveRewindEnabled("false", "development"), false);
  assert.equal(resolveRewindEnabled("0", "development"), false);
  assert.equal(resolveRewindEnabled(undefined, "development"), true);
  assert.equal(resolveRewindEnabled(undefined, "production"), false);
});

test("2. Fresh session: seeded startup alerts create zero fabricated incidents; synthetic fixtures ready", () => {
  const rec = new RewindRecorder();
  rec.initializeFromStartup([
    { id: "A4", label: "Seat A4", status: "CRITICAL_FAINT" },
    { id: "A3", label: "Seat A3", status: "PAIN_DISTRESS" },
    { id: "A2", label: "Seat A2", status: "SLEEPING_WARNING" },
    { id: "B1", label: "Seat B1", status: "SAFE" },
  ]);
  assert.equal(rec.getIncidents().length, 0);

  // Repeating seeded alert status without first returning to baseline must NOT create an incident
  const dup = rec.recordObservation({
    seatId: "A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 1000,
    valid: true,
    status: "CRITICAL_FAINT",
    postureContext: "SLUMPED",
    ear: 0.09,
    headTiltDeg: 36.4,
    poseFidelity: "derived_unsigned",
  });
  assert.equal(dup, null);
  assert.equal(rec.getIncidents().length, 0);

  // Synthetic fixtures are explicitly marked and aligned at 0.0 s
  assert.equal(SYNTHETIC_A4_ALERT_FIXTURE.isSyntheticExample, true);
  assert.equal(SYNTHETIC_B1_PHONE_FIXTURE.isSyntheticExample, true);
  assert.equal(SYNTHETIC_B1_PHONE_FIXTURE.isReferenceFixture, true);

  const a4At0 = evaluateClipAt(SYNTHETIC_A4_ALERT_FIXTURE, 0);
  const b1At0 = evaluateClipAt(SYNTHETIC_B1_PHONE_FIXTURE, 0);
  assert.equal(a4At0.status, "CRITICAL_FAINT");
  assert.equal(b1At0.status, "SAFE");
  assert.equal(b1At0.phoneUseDetected, true);
  assert.ok((a4At0.headTiltDeg ?? 0) >= 28);
  assert.ok((b1At0.ear ?? 0) >= 0.2);
});

test("3. Exact timing (-30s to +10s), marker at 0, deterministic seek, short history & gap spanning trigger", () => {
  const rec = new RewindRecorder();
  rec.initializeFromStartup([{ id: "A4", label: "Seat A4", status: "SAFE" }]);

  // Continuous 10 Hz trace from -35s (t=0) to +12s (t=47,000), alert at t=35,000
  const triggerMs = 35_000;
  let created = null;
  for (let t = 0; t <= 47_000; t += 100) {
    const isAlert = t >= triggerMs;
    const res = rec.recordObservation({
      seatId: "A4",
      source: "DEMO_CCTV",
      clockDomain: "monotonic_ms",
      timeMs: t,
      valid: true,
      status: isAlert ? "CRITICAL_FAINT" : "SAFE",
      postureContext: isAlert ? "SLUMPED" : "NORMAL",
      ear: isAlert ? 0.09 : Number((0.31 - Math.max(0, t - 32_000) * 0.00005).toFixed(3)),
      headTiltDeg: isAlert ? 36.4 : Number((4 + Math.max(0, t - 32_000) * 0.008).toFixed(1)),
      signedHeadRollDeg: isAlert ? -36.4 : -4,
      eyesClosedSec: isAlert ? Number(((t - triggerMs) / 1000 + 2.0).toFixed(1)) : 0,
      painScore: isAlert ? 42 : 8,
      poseFidelity: "measured_signed",
      correlatedEventId: t === triggerMs ? "EV-TEST-1" : undefined,
      ruleSnapshot: {
        earClosedThreshold: 0.18,
        headTiltFaintDeg: 28,
        painThreshold: 62,
        activeSleepLimitSec: 5,
      },
    });
    if (res) created = res;
  }

  assert.ok(created, "Alert should create exactly one incident");
  assert.equal(rec.getIncidents().length, 1);
  const inc = rec.getIncidents()[0];
  assert.ok(
    Math.abs(inc.startRelMs - -REWIND_CONFIG.preRollMs) <= REWIND_CONFIG.targetSampleIntervalMs,
    `Expected startRelMs near -30000, got ${inc.startRelMs}`,
  );
  assert.ok(
    Math.abs(inc.endRelMs - REWIND_CONFIG.postRollMs) <= REWIND_CONFIG.targetSampleIntervalMs,
    `Expected endRelMs near +10000, got ${inc.endRelMs}`,
  );
  assert.equal(inc.completionState, "complete");
  const alertMarker = inc.markers.find((m) => m.kind === "ALERT_TRIGGER");
  assert.equal(alertMarker?.relMs, 0);

  // Deterministic seek forward, backward, and back to exact same ms
  const f1 = evaluateClipAt(inc, -1250);
  evaluateClipAt(inc, 4500);
  const f2 = evaluateClipAt(inc, -1250);
  assert.deepEqual(f1, f2);

  // Alert boundary must NOT smooth status before 0
  const justBefore = evaluateClipAt(inc, -50);
  const atTrigger = evaluateClipAt(inc, 0);
  assert.equal(justBefore.status, "SAFE");
  assert.equal(atTrigger.status, "CRITICAL_FAINT");

  // Step sample navigation
  assert.ok(stepRecordedSample(inc, 0, -1) < 0);
  assert.ok(stepRecordedSample(inc, 0, 1) > 0);

  // Short-history incident 2 seconds after startup -> NO fabricated pre-roll
  const recShort = new RewindRecorder();
  recShort.initializeFromStartup([{ id: "B2", status: "SAFE" }]);
  for (let t = 0; t <= 2000; t += 200) {
    recShort.recordObservation({
      seatId: "B2",
      source: "SIM_MANUAL",
      clockDomain: "sim_ms",
      timeMs: t,
      valid: true,
      status: t === 2000 ? "PAIN_DISTRESS" : "SAFE",
      postureContext: t === 2000 ? "CLUTCHING" : "NORMAL",
      ear: 0.25,
      headTiltDeg: 10,
      painScore: t === 2000 ? 80 : 10,
      poseFidelity: "derived_unsigned",
      isStepTransition: true,
    });
  }
  const shortInc = recShort.getIncidents()[0];
  assert.equal(shortInc.startRelMs, -2000);
  assert.equal(shortInc.completionState, "collecting");

  // Missing-data gap spanning near trigger -> never converted into SAFE
  const recGap = new RewindRecorder();
  recGap.initializeFromStartup([{ id: "A1", status: "SAFE" }]);
  recGap.recordObservation({
    seatId: "A1",
    source: "LIVE_CAM",
    clockDomain: "monotonic_ms",
    timeMs: 1000,
    valid: true,
    status: "SAFE",
    postureContext: "NORMAL",
    ear: 0.3,
    headTiltDeg: 4,
    poseFidelity: "derived_unsigned",
  });
  recGap.recordObservation({
    seatId: "A1",
    source: "LIVE_CAM",
    clockDomain: "monotonic_ms",
    timeMs: 2000,
    valid: false,
    status: "SAFE",
    postureContext: "NORMAL",
    poseFidelity: "derived_unsigned",
  });
  recGap.recordObservation({
    seatId: "A1",
    source: "LIVE_CAM",
    clockDomain: "monotonic_ms",
    timeMs: 6500,
    valid: true,
    status: "CRITICAL_FAINT",
    postureContext: "SLUMPED",
    ear: 0.08,
    headTiltDeg: 35,
    poseFidelity: "derived_unsigned",
  });
  const gapInc = recGap.getIncidents()[0];
  assert.equal(gapInc.hasGaps, true);
  const duringGap = evaluateClipAt(gapInc, -2500);
  assert.equal(duringGap.reliable, false);
  assert.equal(duringGap.pose.reliable, false);
  const whatChangedGap = deriveWhatChanged(gapInc, -2500);
  assert.equal(whatChangedGap[0]?.id, "unreliable");
});

test("4. Isolation, deduplication, escalation, recovery re-entry, seat clear/reuse, cap & privacy allowlist", () => {
  const rec = new RewindRecorder({ maxIncidents: 12 });
  rec.initializeFromStartup([
    { id: "A4", status: "SAFE" },
    { id: "A3", status: "SAFE" },
  ]);

  // Simultaneous alerts in A4 and A3 stay cleanly separated
  rec.recordObservation({
    seatId: "A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 1000,
    valid: true,
    status: "SLEEPING_WARNING",
    postureContext: "NORMAL",
    ear: 0.11,
    headTiltDeg: 6,
    eyesClosedSec: 6,
    poseFidelity: "derived_unsigned",
    correlatedEventId: "EV-A4-SLEEP",
  });
  rec.recordObservation({
    seatId: "A3",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 1000,
    valid: true,
    status: "PAIN_DISTRESS",
    postureContext: "CLUTCHING",
    ear: 0.23,
    headTiltDeg: 11,
    painScore: 82,
    chestClutchDetected: true,
    poseFidelity: "derived_unsigned",
    correlatedEventId: "EV-A3-PAIN",
  });
  assert.equal(rec.getIncidents().length, 2);

  // Duplicate event / repeated frame does not create duplicate incident
  const dupRes = rec.recordObservation({
    seatId: "A3",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 1500,
    valid: true,
    status: "PAIN_DISTRESS",
    postureContext: "CLUTCHING",
    ear: 0.23,
    headTiltDeg: 11,
    painScore: 82,
    poseFidelity: "derived_unsigned",
    correlatedEventId: "EV-A3-PAIN",
  });
  assert.equal(dupRes, null);
  assert.equal(rec.getIncidents().length, 2);

  // Genuine escalation on A4 (SLEEPING_WARNING -> CRITICAL_FAINT) links to prior incident
  const esc = rec.recordObservation({
    seatId: "A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 3000,
    valid: true,
    status: "CRITICAL_FAINT",
    postureContext: "SLUMPED",
    ear: 0.08,
    headTiltDeg: 36,
    eyesClosedSec: 8,
    poseFidelity: "derived_unsigned",
    correlatedEventId: "EV-A4-CB",
  });
  assert.ok(esc?.linkedIncidentId);
  assert.equal(rec.getIncidents().length, 3);

  // Dispatch marker correlates at exact relative time +2000ms
  const attached = rec.recordInterventionMarker({
    seatId: "A4",
    kind: "NURSE_DISPATCHED",
    label: "Nurse dispatched",
    timeMs: 5000,
    clockDomain: "sim_ms",
    correlatedEventId: "EV-DISP-1",
    resultingStatus: "DISPATCHED",
  });
  assert.equal(attached, true);
  assert.ok(esc!.markers.some((m) => m.kind === "NURSE_DISPATCHED" && m.relMs === 2000));

  // Seat cleared & reused -> new occupancySessionKey, zero pre-roll stitched from prior occupant!
  rec.recordObservation({
    seatId: "A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 6000,
    valid: true,
    status: "EMPTY",
    postureContext: "NORMAL",
    poseFidelity: "derived_unsigned",
  });
  const newOcc = rec.recordObservation({
    seatId: "A4",
    source: "SIM_MANUAL",
    clockDomain: "sim_ms",
    timeMs: 7000,
    valid: true,
    status: "PAIN_DISTRESS",
    postureContext: "CLUTCHING",
    ear: 0.24,
    headTiltDeg: 10,
    painScore: 76,
    poseFidelity: "derived_unsigned",
  });
  assert.ok(newOcc);
  assert.notEqual(newOcc!.occupancySessionKey, esc!.occupancySessionKey);
  assert.equal(newOcc!.startRelMs, 0, "Cleared seat must never stitch previous occupant's pre-roll");

  // Hard cap of 12 incidents evicts oldest cleanly
  for (let i = 0; i < 15; i += 1) {
    const tBase = 20_000 + i * 5000;
    rec.recordObservation({
      seatId: "A3",
      source: "SIM_MANUAL",
      clockDomain: "sim_ms",
      timeMs: tBase,
      valid: true,
      status: "SAFE",
      postureContext: "NORMAL",
      poseFidelity: "derived_unsigned",
    });
    rec.recordObservation({
      seatId: "A3",
      source: "SIM_MANUAL",
      clockDomain: "sim_ms",
      timeMs: tBase + 500,
      valid: true,
      status: "PAIN_DISTRESS",
      postureContext: "CLUTCHING",
      painScore: 75,
      poseFidelity: "derived_unsigned",
    });
  }
  assert.equal(rec.getIncidents().length, 12);

  // Strict privacy allowlist check: zero forbidden fields anywhere in serialized incidents
  const serialized = JSON.stringify(rec.getIncidents());
  for (const forbidden of ["patientCode", "PT-40", "aiTriageNote", "landmarks", "videoFrame", "audio"]) {
    assert.equal(serialized.includes(forbidden), false, `Forbidden field found: ${forbidden}`);
  }

  // Clear replays releases everything
  rec.clearAll();
  assert.equal(rec.getIncidents().length, 0);
  assert.equal(rec.getRetainedSampleCount(), 0);
});

test("5. Automatic surge simulation adapter & minimal pose angle extraction", () => {
  const world = new WardSimWorld({
    aiAssisted: true,
    seed: 20261210,
    assumptions: SURGE_PRESETS.er_surge,
  });
  world.setRunning(true);

  const rec = new RewindRecorder();
  rec.initializeFromStartup(world.seats.map((s) => ({ id: s.id, status: s.status })));

  // Step deterministic surge world in 1000ms increments until an automatic alert fires
  for (let step = 0; step < 120; step += 1) {
    world.step(1000);
    for (const s of world.seats) {
      rec.recordObservation({
        seatId: s.id,
        source: "SIM_SURGE",
        clockDomain: "sim_ms",
        timeMs: world.t,
        valid: true,
        status: s.status,
        postureContext: s.status === "CRITICAL_FAINT" ? "SLUMPED" : s.status === "PAIN_DISTRESS" ? "CLUTCHING" : "NORMAL",
        ear: s.status === "CRITICAL_FAINT" ? 0.08 : 0.3,
        headTiltDeg: s.status === "CRITICAL_FAINT" ? 37.5 : 4,
        poseFidelity: "derived_unsigned",
        isStepTransition: true,
      });
    }
    if (rec.getIncidents().length > 0) break;
  }

  assert.ok(rec.getIncidents().length >= 1, "Automatic surge transition must create a Rewind incident");
  assert.equal(rec.getIncidents()[0].source, "SIM_SURGE");

  // Minimal signed pose extraction from synthetic landmark subset (discards landmarks)
  const fakeLandmarks = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  fakeLandmarks[33] = { x: 0.42, y: 0.44, z: 0, visibility: 1 };
  fakeLandmarks[263] = { x: 0.58, y: 0.54, z: 0, visibility: 1 };
  fakeLandmarks[1] = { x: 0.5, y: 0.56, z: 0, visibility: 1 };
  fakeLandmarks[234] = { x: 0.38, y: 0.48, z: 0, visibility: 1 };
  fakeLandmarks[454] = { x: 0.62, y: 0.52, z: 0, visibility: 1 };
  const angles = deriveMinimalPoseAngles(fakeLandmarks, 16 / 9);
  assert.equal(typeof angles.signedHeadRollDeg, "number");
  assert.ok((angles.signedHeadRollDeg ?? 0) > 10);
  assert.equal(typeof angles.signedHeadPitchDeg, "number");
});
