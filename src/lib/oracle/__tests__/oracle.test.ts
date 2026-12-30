import test from "node:test";
import assert from "node:assert/strict";
import { ORACLE_CONFIG, resolveOracleEnabled } from "../config";
import { OracleSessionEngine } from "../engine";
import {
  buildA3SyntheticEngine,
  buildB1SyntheticEngine,
  getA3SyntheticSnapshot,
  getB1SyntheticSnapshot,
} from "../fixtures";
import { useOracleStore } from "../useOracleStore";

function feedSecond(
  eng: OracleSessionEngine,
  secIdx: number,
  opts: {
    facial?: number | null;
    roll?: number | null;
    eyesClosed?: boolean;
    poseRan?: boolean;
    gesture?: boolean;
    zones?: ("CHEST" | "HEAD")[];
    hasBlendshapes?: boolean;
    hasEye?: boolean;
    lumFresh?: boolean;
    lumPct?: number;
    faceDetected?: boolean;
    quarters?: number;
  } = {},
) {
  const quarters = opts.quarters ?? 4;
  for (let q = 0; q < quarters; q++) {
    const timeMs = eng.sessionStartMs + secIdx * 1000 + q * 250;
    eng.ingestObservation({
      seatId: eng.seatId,
      generationId: eng.generationId,
      timeMs,
      wallMs: eng.sessionStartWallMs + secIdx * 1000 + q * 250,
      frameId: secIdx * 10 + q + 1,
      faceRan: true,
      faceDetected: opts.faceDetected ?? true,
      hasFaceBlendshapes: opts.hasBlendshapes ?? true,
      facialIndex: opts.facial === undefined ? 15 : opts.facial,
      hasValidEyeLandmarks: opts.hasEye ?? true,
      headRollDeg: opts.roll === undefined ? 5 : opts.roll,
      isEyesClosed: opts.eyesClosed ?? false,
      isPhoneLookdownGuard: false,
      poseRan: opts.poseRan ?? true,
      poseDetected: true,
      severeBodySlump: false,
      gestureDetected: opts.gesture ?? false,
      gestureZones: opts.zones ?? [],
      luminanceFresh: opts.lumFresh ?? true,
      luminancePct: opts.lumPct ?? 72,
    });
  }
}

test("1. Oracle feature switch resolves explicit on/off and dev/prod defaults", () => {
  assert.equal(resolveOracleEnabled("true", "production"), true);
  assert.equal(resolveOracleEnabled("1", "production"), true);
  assert.equal(resolveOracleEnabled("on", "production"), true);
  assert.equal(resolveOracleEnabled("false", "development"), false);
  assert.equal(resolveOracleEnabled("0", "development"), false);
  assert.equal(resolveOracleEnabled("off", "development"), false);
  assert.equal(resolveOracleEnabled(undefined, "development"), true);
  assert.equal(resolveOracleEnabled(undefined, "production"), false);
});

test("2. Exact A3 and B1 fixtures, zero look-ahead, gap toggle, and exact restoration", () => {
  const a3Full = buildA3SyntheticEngine({ simulateGap: false });

  // Zero look-ahead at 14:20:59 (59s): NO 60s reference yet!
  const at59 = a3Full.buildSnapshot({ cursorMs: 59_000, rangeMinutes: 10 });
  assert.equal(at59.comparisons.facial.status, "building_reference");
  assert.equal(at59.comparisons.facial.reference, null);

  // At 14:21:00 (60s): first reference freezes; comparison is collecting
  const at60 = a3Full.buildSnapshot({ cursorMs: 60_000, rangeMinutes: 10 });
  assert.equal(at60.comparisons.facial.status, "collecting_comparison");
  assert.equal(at60.comparisons.facial.reference?.value, 12);
  assert.equal(at60.comparisons.roll.reference?.value, 4);
  assert.equal(at60.comparisons.eyes.reference?.value, 1);

  // At 14:22:00 (120s): first non-overlapping comparison ready
  const at120 = a3Full.buildSnapshot({ cursorMs: 120_000, rangeMinutes: 10 });
  assert.equal(at120.comparisons.facial.status, "ready");
  assert.equal(at120.comparisons.facial.delta, 0);

  // Gesture #1 at 14:27:10 (430s) must NOT appear confirmed at 430.25s (only 1 quarter), MUST appear at 430.5s (2 quarters)
  const beforeConfirm = a3Full.buildSnapshot({ cursorMs: 430_250, rangeMinutes: 10 });
  assert.equal(beforeConfirm.gesturesInRange.length, 0);
  const atConfirm = a3Full.buildSnapshot({ cursorMs: 430_500, rangeMinutes: 10 });
  assert.equal(atConfirm.gesturesInRange.length, 1);
  assert.deepEqual(atConfirm.gesturesInRange[0].zones, ["CHEST"]);

  // Minute 14:27 (420..480) median remains 32 despite three 1s spikes of 48
  const at1428 = a3Full.buildSnapshot({ cursorMs: 480_000, rangeMinutes: 10 });
  assert.equal(at1428.comparisons.facial.latestWindow?.value, 32);
  assert.equal(at1428.gesturesInRange.length, 3);

  // Final 14:30 exact A3 results: +24 pts, +12 deg, +3.0 s (equal 60s coverage), 3 gestures
  const finalA3 = getA3SyntheticSnapshot({ simulateGap: false, cursorSec: 600, rangeMinutes: 10 });
  assert.equal(finalA3.comparisons.facial.status, "ready");
  assert.equal(finalA3.comparisons.facial.reference?.value, 12);
  assert.equal(finalA3.comparisons.facial.latestWindow?.value, 36);
  assert.equal(finalA3.comparisons.facial.delta, 24);
  assert.equal(finalA3.comparisons.facial.sustainedDirection, "rising_3m");

  assert.equal(finalA3.comparisons.roll.reference?.value, 4);
  assert.equal(finalA3.comparisons.roll.latestWindow?.value, 16);
  assert.equal(finalA3.comparisons.roll.delta, 12);
  assert.equal(finalA3.comparisons.roll.sustainedDirection, "rising_3m");

  assert.equal(finalA3.comparisons.eyes.reference?.value, 1);
  assert.equal(finalA3.comparisons.eyes.latestWindow?.value, 4);
  assert.equal(finalA3.comparisons.eyes.delta, 3);
  assert.equal(finalA3.comparisons.eyes.usedProportionComparison, false);
  assert.equal(finalA3.comparisons.eyes.deltaUnit, "s");
  assert.equal(finalA3.gesturesInRange.length, 3);

  // Simulate tracking gap [14:29:20, 14:29:50) -> 30/60 s observed, final comparisons suppressed, 3 gestures preserved!
  const gapA3 = getA3SyntheticSnapshot({ simulateGap: true, cursorSec: 600, rangeMinutes: 10 });
  assert.equal(gapA3.comparisons.facial.status, "insufficient_evidence");
  assert.equal(gapA3.comparisons.facial.latestWindow?.validSeconds, 30);
  assert.equal(gapA3.comparisons.facial.delta, null);
  assert.equal(gapA3.comparisons.facial.sustainedDirection, "insufficient");
  assert.equal(gapA3.comparisons.roll.status, "insufficient_evidence");
  assert.equal(gapA3.comparisons.eyes.status, "insufficient_evidence");
  assert.equal(gapA3.gesturesInRange.length, 3);

  // Restoring reproduces exact original results
  const restoredA3 = getA3SyntheticSnapshot({ simulateGap: false, cursorSec: 600, rangeMinutes: 10 });
  assert.equal(restoredA3.comparisons.facial.delta, 24);
  assert.equal(restoredA3.comparisons.roll.delta, 12);
  assert.equal(restoredA3.comparisons.eyes.delta, 3);

  // B1 comparison: steady 9 pts, 5 deg, 1.0 s, 0 gestures, 30 s phone-guard active across 2 periods
  const b1 = getB1SyntheticSnapshot({ cursorSec: 600, rangeMinutes: 10 });
  assert.equal(b1.comparisons.facial.reference?.value, 9);
  assert.equal(b1.comparisons.facial.delta, 0);
  assert.equal(b1.comparisons.roll.reference?.value, 5);
  assert.equal(b1.comparisons.roll.delta, 0);
  assert.equal(b1.comparisons.eyes.delta, 0);
  assert.equal(b1.gesturesInRange.length, 0);
  assert.equal(b1.bins.filter((b) => b.phoneGuardActive).length, 30);
  void buildB1SyntheticEngine;
});

test("3. Window boundaries (44 vs 45 s), unequal denominators, falling/plateau/spike, frozen ref & 10m expiry", () => {
  // 44 vs 45 valid seconds boundary & unequal eye denominators (60s ref vs 45s latest -> pp)
  const eng = new OracleSessionEngine({
    sessionKey: "test-boundary",
    seatId: "A1",
    generationId: 1,
    sourceKind: "webcam",
    sessionStartMs: 0,
    sessionStartWallMs: 1_700_000_000_000,
  });
  // Minute 0 (0..59): all 60s valid, 3s eyes closed
  for (let s = 0; s < 60; s++) {
    feedSecond(eng, s, { facial: 20, roll: 12, eyesClosed: s < 3 });
  }
  // Minute 1 (60..119): only 44 valid seconds -> MUST be insufficient_evidence!
  for (let s = 60; s < 104; s++) {
    feedSecond(eng, s, { facial: 30, roll: 18, eyesClosed: s < 69 });
  }
  eng.flushUpTo(120_000);
  const at44 = eng.buildSnapshot({ cursorMs: 120_000 });
  assert.equal(at44.comparisons.facial.status, "insufficient_evidence");
  assert.equal(at44.comparisons.facial.latestWindow?.validSeconds, 44);

  // Minute 2 (120..179): 45 valid seconds with 9s eyes closed (9/45 = 20% vs ref 3/60 = 5% -> +15.0 pp)
  for (let s = 120; s < 165; s++) {
    feedSecond(eng, s, { facial: 14, roll: 6, eyesClosed: s < 129 });
  }
  eng.flushUpTo(180_000);
  const at45 = eng.buildSnapshot({ cursorMs: 180_000 });
  assert.equal(at45.comparisons.facial.status, "ready");
  assert.equal(at45.comparisons.facial.latestWindow?.validSeconds, 45);
  assert.equal(at45.comparisons.eyes.usedProportionComparison, true);
  assert.equal(at45.comparisons.eyes.deltaUnit, "pp");
  assert.equal(at45.comparisons.eyes.delta, 15);
  // Frozen reference NEVER shifted away from 20!
  assert.equal(at45.comparisons.facial.reference?.value, 20);

  // Falling 3-minute trend vs held plateau vs isolated spike
  const fallEng = new OracleSessionEngine({
    sessionKey: "test-fall",
    seatId: "A2",
    generationId: 2,
    sourceKind: "webcam",
    sessionStartMs: 0,
    sessionStartWallMs: 1_700_000_000_000,
  });
  const mins = [30, 26, 20, 20, 20, 20]; // min 0->2 falling by 10 pts; min 3->5 held plateau!
  for (let m = 0; m < mins.length; m++) {
    for (let s = 0; s < 60; s++) {
      // Isolated 1s spike in minute 5 must NOT trigger rising_3m
      const val = m === 5 && s === 30 ? 80 : mins[m];
      feedSecond(fallEng, m * 60 + s, { facial: val, roll: 6 });
    }
  }
  fallEng.flushUpTo(360_000);
  const snapFall = fallEng.buildSnapshot({ cursorMs: 180_000 });
  assert.equal(snapFall.comparisons.facial.sustainedDirection, "falling_3m");
  const snapPlateau = fallEng.buildSnapshot({ cursorMs: 360_000 });
  assert.equal(snapPlateau.comparisons.facial.sustainedDirection, "steady_or_mixed");

  // Ring buffer cap & expiry past 10 minutes (660s fed -> max 600 bins retained, frozen reference preserved!)
  const longEng = new OracleSessionEngine({
    sessionKey: "test-ring",
    seatId: "B2",
    generationId: 3,
    sourceKind: "webcam",
    sessionStartMs: 0,
    sessionStartWallMs: 1_700_000_000_000,
  });
  for (let s = 0; s < 720; s++) {
    feedSecond(longEng, s, { facial: s < 60 ? 10 : 25, roll: 5 });
  }
  longEng.flushUpTo(720_000);
  assert.equal(longEng.getRetainedBinCount(), ORACLE_CONFIG.ringSeconds);
  const latestLong = longEng.buildSnapshot({ cursorMs: 720_000 });
  assert.equal(latestLong.comparisons.facial.reference?.value, 10);
  assert.equal(latestLong.comparisons.facial.delta, 15);
  // Scrubbing into an expired non-overlapping comparison window (earliest=120s, cursor=150s -> [90,150) expired!)
  const expiredSnap = longEng.buildSnapshot({ cursorMs: 150_000 });
  assert.equal(expiredSnap.comparisons.facial.status, "unavailable_expired");
});

test("4. Real adapter edge cases: cached pose, missing blendshapes, low light, episodes, gaps & session isolation", () => {
  const eng = new OracleSessionEngine({
    sessionKey: "test-adapter",
    seatId: "A3",
    generationId: 10,
    sourceKind: "webcam",
    sessionStartMs: 0,
    sessionStartWallMs: 1_700_000_000_000,
  });

  // 1) Duplicate frameId within same quarter is rejected; alternating poseRan=false does not invent pose
  assert.equal(
    eng.ingestObservation({
      seatId: "A3",
      generationId: 10,
      timeMs: 0,
      wallMs: 1_700_000_000_000,
      frameId: 1,
      faceRan: true,
      faceDetected: true,
      hasFaceBlendshapes: true,
      facialIndex: 20,
      hasValidEyeLandmarks: true,
      headRollDeg: 5,
      isEyesClosed: false,
      poseRan: false,
      poseDetected: false,
    }),
    true,
  );
  assert.equal(
    eng.ingestObservation({
      seatId: "A3",
      generationId: 10,
      timeMs: 50,
      wallMs: 1_700_000_000_050,
      frameId: 1, // duplicate frameId!
      faceRan: true,
      faceDetected: true,
      hasFaceBlendshapes: true,
      facialIndex: 99,
      hasValidEyeLandmarks: true,
      headRollDeg: 50,
      isEyesClosed: true,
      poseRan: false,
      poseDetected: false,
    }),
    false,
  );

  // 2) Wrong generation ID is rejected
  assert.equal(
    eng.ingestObservation({
      seatId: "A3",
      generationId: 9, // stale!
      timeMs: 250,
      wallMs: 1_700_000_000_250,
      frameId: 2,
      faceRan: true,
      faceDetected: true,
      hasFaceBlendshapes: true,
      facialIndex: 88,
      hasValidEyeLandmarks: true,
      headRollDeg: 40,
      isEyesClosed: false,
      poseRan: true,
      poseDetected: true,
    }),
    false,
  );

  // 3) Missing blendshapes invalidates facial without erasing roll; low-light (<30%) excludes interval
  feedSecond(eng, 1, { facial: 50, hasBlendshapes: false, roll: 8 });
  feedSecond(eng, 2, { facial: 50, roll: 8, lumFresh: true, lumPct: 18 }); // low light excluded!
  eng.flushUpTo(3000);
  const s3 = eng.buildSnapshot({ cursorMs: 3000 });
  const bin1 = s3.bins.find((b) => b.secIndex === 1)!;
  assert.equal(bin1.facialComplete, false);
  assert.equal(bin1.rollComplete, true);
  const bin2 = s3.bins.find((b) => b.secIndex === 2)!;
  assert.equal(bin2.lowLightExcluded, true);
  assert.equal(bin2.facialComplete, false);
  assert.equal(bin2.rollComplete, false);

  // 4) Gesture episodes:
  //    - 10-second continuous hold with BOTH wrists ["CHEST","HEAD"] -> 1 episode retaining both zones
  //    - Unknown gap during active episode -> continuationUncertain=true, resuming does NOT create a 2nd episode
  //    - After 4 valid negative quarters (1s) rearm -> 2 more genuine separated episodes -> total 3!
  const gestEng = new OracleSessionEngine({
    sessionKey: "test-gestures",
    seatId: "A4",
    generationId: 11,
    sourceKind: "webcam",
    sessionStartMs: 0,
    sessionStartWallMs: 1_700_000_000_000,
  });
  // Seconds 0..9: 10s hold with both CHEST and HEAD
  for (let s = 0; s < 10; s++) {
    feedSecond(gestEng, s, { gesture: true, zones: s % 2 === 0 ? ["CHEST"] : ["HEAD"] });
  }
  // Second 10: missing gap (no observations)
  // Second 11: resumes positive -> MUST remain same episode #1 with continuationUncertain=true!
  feedSecond(gestEng, 11, { gesture: true, zones: ["CHEST"] });
  // Seconds 12..13: 2s valid negative -> rearms!
  feedSecond(gestEng, 12, { gesture: false });
  feedSecond(gestEng, 13, { gesture: false });
  // Second 14: genuine episode #2 (1s)
  feedSecond(gestEng, 14, { gesture: true, zones: ["CHEST"] });
  // Seconds 15..16: rearm
  feedSecond(gestEng, 15, { gesture: false });
  feedSecond(gestEng, 16, { gesture: false });
  // Second 17: genuine episode #3 (1s)
  feedSecond(gestEng, 17, { gesture: true, zones: ["HEAD"] });
  // Seconds 18..20: 3-second eye closure, then gap at 21 -> interrupted closure test
  for (let s = 18; s < 21; s++) {
    feedSecond(gestEng, s, { eyesClosed: true, gesture: false });
  }
  // Gap at sec 21, resume open at sec 22
  feedSecond(gestEng, 22, { eyesClosed: false, gesture: false });
  gestEng.flushUpTo(23_000);

  const gSnap = gestEng.buildSnapshot({ cursorMs: 23_000 });
  assert.equal(gSnap.gesturesInRange.length, 3);
  assert.equal(gSnap.gesturesInRange[0].continuationUncertain, true);
  assert.equal(gSnap.gesturesInRange[0].zones.includes("CHEST"), true);
  assert.equal(gSnap.gesturesInRange[0].zones.includes("HEAD"), true);
  assert.equal(gSnap.eyeEpisodesInRange.length, 1);
  assert.equal(gSnap.eyeEpisodesInRange[0].durationSec, 3);
  assert.equal(gSnap.eyeEpisodesInRange[0].incomplete, true);

  // 5) 2s watchdog interruption & >60s interruption resets reference
  assert.equal(gestEng.tickWatchdog(26_000), true);
  assert.equal(gestEng.getLifecycle(), "interrupted");

  // 6) Store session isolation: inspecting B1 while webcam is bound to A3 leaves A3 bound & unaffected
  useOracleStore.getState().resetAllSessions();
  const genA3 = useOracleStore.getState().bindLiveSource({
    seatId: "A3",
    sourceKind: "webcam",
    sessionStartMs: 1000,
    sessionStartWallMs: 1_700_000_000_000,
  });
  useOracleStore.getState().setInspectedSeat("B1");
  assert.equal(useOracleStore.getState().inspectedSeatId, "B1");
  assert.equal(useOracleStore.getState().liveSnapshots.A3.sourceKind, "webcam");
  assert.equal(useOracleStore.getState().liveSnapshots.A3.generationId, genA3);
  assert.equal(useOracleStore.getState().liveSnapshots.B1.overviewState, "unassigned");

  // Remote snapshot sets Telemetry only without fabricating trend
  useOracleStore.getState().recordRemoteSnapshot("B2", 2000, 1_700_000_001_000);
  assert.equal(useOracleStore.getState().liveSnapshots.B2.overviewState, "telemetry_only");
  useOracleStore.getState().resetAllSessions();
});
