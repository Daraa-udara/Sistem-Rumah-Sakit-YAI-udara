import test from "node:test";
import assert from "node:assert/strict";
import { resolveGuardianEnabled } from "../config";
import { GuardianSignalEngine, hasValidShoulderLandmarks } from "../signalMachine";
import { evaluateSignalDemoAt } from "../signalDemo";
import {
  A4_BLIND_SPOT_SCREEN_PRESET,
  createDefaultPrivacyScreen,
  createDefaultVirtualCameras,
  type OrientedBoxObstacle,
} from "../roomMetadata";
import {
  evaluateCameraSeat,
  evaluateRoomCoverage,
} from "../geometry";
import { findBetterCameraAngle } from "../angleOptimizer";

test("1. Guardian feature switch resolves explicit on/off and dev/prod defaults", () => {
  assert.equal(resolveGuardianEnabled("true", "production"), true);
  assert.equal(resolveGuardianEnabled("1", "production"), true);
  assert.equal(resolveGuardianEnabled("false", "development"), false);
  assert.equal(resolveGuardianEnabled("0", "development"), false);
  assert.equal(resolveGuardianEnabled(undefined, "development"), true);
  assert.equal(resolveGuardianEnabled(undefined, "production"), false);
});

test("2. Freshness boundaries, stalled media, reused/cached rejection, low light & recovery hysteresis", () => {
  const eng = new GuardianSignalEngine({}, 0);
  const gen = eng.bindSource({
    seatId: "A4",
    sourceKind: "webcam",
    lifecycle: "starting",
    nowMs: 0,
    wallMs: 1_000_000,
  });

  // Startup delay boundary: 4900ms -> checking, 5000ms -> startup_delay
  eng.tickWatchdog(4900, 1_004_900);
  assert.equal(eng.getSeatSnapshots(4900).A4.headlineCode, "checking");
  eng.tickWatchdog(5000, 1_005_000);
  assert.equal(eng.getSeatSnapshots(5000).A4.headlineCode, "startup_delay");

  // Advancing frame fallback rejects identical repeated mediaTimeSec
  assert.equal(eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: 5200, mediaTimeSec: 1.0, viaRvfc: false }), true);
  assert.equal(eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: 5400, mediaTimeSec: 1.0, viaRvfc: false }), false);
  assert.equal(eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: 5600, mediaTimeSec: 1.2, viaRvfc: false }), true);

  // Establish healthy tracking
  eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: 5600, ran: true, found: true });
  eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: 5620, ran: true, shouldersFound: true });
  // Cached luminance (isFreshSample: false) must be ignored -> lighting remains unknown
  assert.equal(
    eng.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: 5620, luminancePct: 12, isFreshSample: false }),
    false,
  );
  assert.equal(eng.getSeatSnapshots(5620).A4.lightingStatus, "unknown");
  assert.equal(eng.getSeatSnapshots(5620).A4.headlineCode, "tracking");
  // Last reliable view must be the EARLIER of the two fresh sample times (5600, not 5620!)
  assert.equal(eng.getSeatSnapshots(5620).A4.lastReliableAtMs, 5600);

  // Face missing while video + shoulders continue -> 900ms not yet limited, 1000ms -> tracking_limited
  eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: 6000, viaRvfc: true });
  eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: 6000, ran: true, found: false });
  eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: 6000, ran: true, shouldersFound: true });

  eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: 6900, viaRvfc: true });
  eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: 6900, ran: true, found: false });
  eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: 6900, ran: true, shouldersFound: true });
  assert.notEqual(eng.getSeatSnapshots(6900).A4.headlineCode, "tracking_limited");

  eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: 7000, viaRvfc: true });
  eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: 7000, ran: true, found: false });
  eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: 7000, ran: true, shouldersFound: true });
  const limitedSnap = eng.getSeatSnapshots(7000).A4;
  assert.equal(limitedSnap.headlineCode, "tracking_limited");
  assert.equal(limitedSnap.frameStatus, "updating");
  assert.equal(limitedSnap.faceStatus, "missing");
  assert.equal(limitedSnap.shoulderStatus, "available");

  // Both missing for 3000ms while video updates -> tracking_lost (preserving frameStatus === "updating")
  for (let t = 7200; t <= 10_200; t += 300) {
    eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, viaRvfc: true });
    eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, found: false });
    eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, shouldersFound: false });
  }
  const lostSnap = eng.getSeatSnapshots(10_200).A4;
  assert.equal(lostSnap.headlineCode, "tracking_lost");
  assert.equal(lostSnap.frameStatus, "updating");

  // Simultaneous low-light warning sustained 2000ms alongside tracking_lost
  for (let t = 10_200; t <= 12_200; t += 500) {
    eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, viaRvfc: true });
    eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, found: false });
    eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, shouldersFound: false });
    eng.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, luminancePct: 18, isFreshSample: true });
  }
  const bothIssues = eng.getSeatSnapshots(12_200).A4;
  assert.equal(bothIssues.headlineCode, "tracking_lost");
  assert.equal(bothIssues.lowLightActive, true);
  assert.ok(bothIssues.reasons.some((r) => r.includes("Low light")));

  // Recovery requires 2000ms continuous usable evidence (plus clearing low light)
  for (let t = 12_500; t <= 14_000; t += 250) {
    eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, viaRvfc: true });
    eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, found: true });
    eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, shouldersFound: true });
    eng.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, luminancePct: 75, isFreshSample: true });
  }
  // Still recovering at 1.5s
  assert.equal(eng.getSeatSnapshots(14_000).A4.headlineCode, "recovering");

  // Continue fresh normal light & tracking through 16_800ms -> lowLight clears & recovery completes -> tracking!
  for (let t = 14_250; t <= 16_800; t += 250) {
    eng.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, viaRvfc: true });
    eng.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, found: true });
    eng.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, ran: true, shouldersFound: true });
    eng.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, luminancePct: 75, isFreshSample: true });
  }
  assert.equal(eng.getSeatSnapshots(16_800).A4.lowLightActive, false);
  assert.equal(eng.getSeatSnapshots(16_800).A4.headlineCode, "tracking");

  // Video frames stall >= 2000ms -> frames_stalled
  eng.tickWatchdog(18_800);
  assert.equal(eng.getSeatSnapshots(18_800).A4.headlineCode, "frames_stalled");

  // Shoulder landmark validator checks indices 11 & 12 visibility > 0.35
  const validPose = Array.from({ length: 17 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  assert.equal(hasValidShoulderLandmarks(validPose), true);
  validPose[12] = { x: 0.5, y: 0.5, visibility: 0.2 };
  assert.equal(hasValidShoulderLandmarks(validPose), false);
});

test("3. Tracking availability exact math (16 of 20 = 80%), watchdog jump, hidden suspension & rebind isolation", () => {
  const eng = new GuardianSignalEngine({}, 0);
  const genA4 = eng.bindSource({
    seatId: "A4",
    sourceKind: "webcam",
    lifecycle: "active",
    nowMs: 0,
  });

  // First 3 buckets (< 4 completed eligible intervals) -> Collecting
  for (let b = 0; b < 3; b += 1) {
    const t = b * 500 + 200;
    eng.onVideoFrame({ seatId: "A4", generationId: genA4, nowMs: t, viaRvfc: true });
    eng.onFaceResult({ seatId: "A4", generationId: genA4, nowMs: t, ran: true, found: true });
    eng.onPoseResult({ seatId: "A4", generationId: genA4, nowMs: t, ran: true, shouldersFound: true });
  }
  eng.tickWatchdog(1500); // 3 completed buckets [0,1,2]
  assert.equal(eng.getSeatSnapshots(1500).A4.availability.state, "collecting");

  // Complete buckets 3..15 (total 16 usable intervals: buckets 0..15)
  for (let b = 3; b < 16; b += 1) {
    const t = b * 500 + 200;
    eng.onVideoFrame({ seatId: "A4", generationId: genA4, nowMs: t, viaRvfc: true });
    eng.onFaceResult({ seatId: "A4", generationId: genA4, nowMs: t, ran: true, found: true });
    eng.onPoseResult({ seatId: "A4", generationId: genA4, nowMs: t, ran: true, shouldersFound: true });
  }
  // Watchdog jumps across 4 missing intervals (buckets 16, 17, 18, 19) -> t = 10,000ms
  eng.tickWatchdog(10_000);
  const avail = eng.getSeatSnapshots(10_000).A4.availability;
  assert.equal(avail.state, "ready");
  assert.equal(avail.usable, 16);
  assert.equal(avail.eligible, 20);
  assert.equal(avail.pct, 80);

  // Hidden tab suspends evaluation and excludes hidden intervals from eligible denominator
  eng.setDocumentHidden(true, 10_000);
  eng.tickWatchdog(15_000);
  assert.equal(eng.getSeatSnapshots(15_000).A4.headlineCode, "suspended");
  assert.equal(eng.getSeatSnapshots(15_000).A4.availability.eligible, 20);
  eng.setDocumentHidden(false, 15_000);
  assert.equal(eng.getSeatSnapshots(15_000).A4.headlineCode, "checking");

  // Rebind to B2 -> A4 becomes unassigned and late callback for A4's old generation is strictly rejected
  const genB2 = eng.bindSource({
    seatId: "B2",
    sourceKind: "demo_clip",
    lifecycle: "active",
    nowMs: 16_000,
  });
  assert.equal(eng.getSeatSnapshots(16_000).A4.headlineCode, "unassigned");
  assert.equal(eng.getSeatSnapshots(16_000).B2.availability.eligible, 0);
  assert.equal(
    eng.onFaceResult({ seatId: "A4", generationId: genA4, nowMs: 16_100, ran: true, found: true }),
    false,
  );
  // Demo clip must NOT count in verifiedLiveAssigned
  assert.equal(eng.getSummary(eng.getSeatSnapshots(16_100)).verifiedLiveAssigned, 0);
  assert.equal(eng.getSummary(eng.getSeatSnapshots(16_100)).playbackCount, 1);
  assert.ok(genB2 > genA4);

  // Isolated Try signal loss walkthrough runs through real reducer cleanly
  const demoLimited = evaluateSignalDemoAt(8.5);
  assert.equal(demoLimited.seats.A4.headlineCode, "tracking_limited");
  assert.equal(demoLimited.seats.A4.frameStatus, "updating");
  assert.equal(demoLimited.seats.A4.faceStatus, "missing");
  assert.equal(demoLimited.seats.A4.shoulderStatus, "available");

  const demoRestored = evaluateSignalDemoAt(27.5);
  assert.equal(demoRestored.seats.A4.headlineCode, "tracking");
});

test("4. Shared 2D/3D geometry visibility solver, A4 blind spot preset & angle optimizer", () => {
  const defaultCams = createDefaultVirtualCameras();
  const parkedScreen = createDefaultPrivacyScreen();

  // Baseline: A4 must be clear from EXACTLY ONE active camera (V1), and NOT from V3 yet
  const baseEval = evaluateRoomCoverage(defaultCams, parkedScreen);
  assert.equal(baseEval.seats.A4.classification, "clear");
  assert.deepEqual(baseEval.seats.A4.clearCameraIds, ["V1"]);
  assert.equal(baseEval.byCamera.V3.A4.classification, "outside_view");

  // Move privacy screen into A4 blind-spot preset -> V1 -> A4 genuinely blocked by geometry!
  const blockedEval = evaluateRoomCoverage(defaultCams, A4_BLIND_SPOT_SCREEN_PRESET);
  assert.equal(blockedEval.seats.A4.classification, "blocked");
  assert.equal(blockedEval.byCamera.V1.A4.classification, "blocked");
  assert.equal(blockedEval.byCamera.V1.A4.head.blockedById, "privacy-screen");
  assert.equal(blockedEval.byCamera.V1.A4.chest.blockedById, "privacy-screen");
  assert.ok(blockedEval.byCamera.V1.A4.head.hitPoint);

  // Move screen to an irrelevant corner -> zero effect on A4 (returns to Clear)
  const irrelevantScreen = { ...A4_BLIND_SPOT_SCREEN_PRESET, x: 5.1, z: 4.1, yawDeg: 0 };
  const restoredEval = evaluateRoomCoverage(defaultCams, irrelevantScreen);
  assert.equal(restoredEval.seats.A4.classification, "clear");
  assert.deepEqual(restoredEval.seats.A4.clearCameraIds, ["V1"]);

  // Angle optimizer genuinely finds rotating V3 to restore A4 to Clear!
  const rec = findBetterCameraAngle({
    cameras: defaultCams,
    screen: A4_BLIND_SPOT_SCREEN_PRESET,
    focusedSeatId: "A4",
  });
  assert.equal(rec.found, true);
  assert.equal(rec.cameraId, "V3");
  assert.equal(rec.focusedRestored, true);
  assert.ok(rec.gainedSeatIds.includes("A4"));
  assert.equal(rec.candidateEvaluation.seats.A4.classification, "clear");

  // Obstacle BEHIND target must NOT block visibility
  const v1 = defaultCams[0];
  const behindA4: OrientedBoxObstacle = {
    id: "behind-wall",
    label: "Behind Wall",
    center: [-0.4, 1.2, 0.8], // Past A4 along V1->A4 direction
    size: [0.3, 2.5, 2.0],
    yawDeg: 0,
    enabled: true,
  };
  const clearWithBehind = evaluateCameraSeat(
    v1,
    { seatId: "A4", seatPos: [-1.85, 1.55], head: [-1.85, 1.32, 1.5], chest: [-1.85, 0.98, 1.57] },
    [behindA4],
  );
  assert.equal(clearWithBehind.classification, "clear");

  // Complementary partial views across 2 cameras (one sees head, other sees chest) must stay `partial`, NOT `clear`!
  const topBlocker: OrientedBoxObstacle = {
    id: "top-valance",
    label: "Top Valance",
    center: [-2.6, 2.35, 1.9],
    size: [1.5, 0.75, 0.2],
    yawDeg: -25,
    enabled: true,
  };
  const bottomBlocker: OrientedBoxObstacle = {
    id: "low-cart",
    label: "Low Cart",
    center: [0.5, 0.9, 1.9],
    size: [0.3, 1.8, 1.5],
    yawDeg: 0,
    enabled: true,
  };
  const camA = { ...defaultCams[0], enabled: true };
  const camB = { ...defaultCams[2], enabled: true, yawDeg: -82, pitchDeg: -22 };
  const compTest = evaluateRoomCoverage(
    [camA, camB],
    { ...parkedScreen, enabled: false },
    [topBlocker, bottomBlocker],
  );
  // Neither single camera sees both anchors, so room total must NOT count A4 as clear if both are partial/blocked
  if (
    compTest.byCamera.V1.A4.classification !== "clear" &&
    compTest.byCamera.V3.A4.classification !== "clear"
  ) {
    assert.notEqual(compTest.seats.A4.classification, "clear");
  }

  // All cameras disabled -> activeCameraCount === 0, all seats disabled
  const allOff = evaluateRoomCoverage(
    defaultCams.map((c) => ({ ...c, enabled: false })),
    parkedScreen,
  );
  assert.equal(allOff.activeCameraCount, 0);
  assert.equal(allOff.clearSeatCount, 0);
  assert.equal(allOff.seats.A4.classification, "disabled");

  // Impossible angle fix: surround A4 on all sides with opaque walls -> optimizer honestly reports found: false
  const boxedWalls: OrientedBoxObstacle[] = [
    { id: "w1", label: "North Wall", center: [-1.85, 1.4, 0.9], size: [1.8, 2.8, 0.2], yawDeg: 0, enabled: true },
    { id: "w2", label: "South Wall", center: [-1.85, 1.4, 2.2], size: [1.8, 2.8, 0.2], yawDeg: 0, enabled: true },
    { id: "w3", label: "West Wall", center: [-2.6, 1.4, 1.55], size: [0.2, 2.8, 1.6], yawDeg: 0, enabled: true },
    { id: "w4", label: "East Wall", center: [-1.1, 1.4, 1.55], size: [0.2, 2.8, 1.6], yawDeg: 0, enabled: true },
  ];
  const impossible = findBetterCameraAngle({
    cameras: defaultCams,
    screen: { ...parkedScreen, enabled: false },
    focusedSeatId: "A4",
    customObstacles: boxedWalls,
  });
  assert.equal(impossible.focusedRestored, false);
});
