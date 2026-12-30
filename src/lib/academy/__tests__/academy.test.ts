import test from "node:test";
import assert from "node:assert/strict";

import { ACADEMY_SEAT_IDS, resolveAcademyEnabled } from "../config";
import { computeAcademyNurseRoute } from "../routes";
import {
  createEightSeatsTwoNursesScenario,
  createExampleRetryInputs,
  createInterruptedHandoffScenario,
  createQuietWaitingRoomScenario,
  createSampleAttemptInputs,
  createTwoCallsAtOnceScenario,
  generateSurpriseScenario,
} from "../scenarios";
import {
  branchInputsBefore,
  compareAcademyAttempts,
  evaluateAcademyAttempt,
  scoreAcademyAttempt,
} from "../engine";
import type { AcademyCompletedAttempt, AcademyTraineeInput } from "../types";

// ---------------------------------------------------------------------------
// 1. Feature Switch Behavior
// ---------------------------------------------------------------------------
test("Academy feature flag honors explicit on/off and defaults ON in dev, OFF in prod", () => {
  assert.equal(resolveAcademyEnabled("true", "production"), true);
  assert.equal(resolveAcademyEnabled("1", "production"), true);
  assert.equal(resolveAcademyEnabled("false", "development"), false);
  assert.equal(resolveAcademyEnabled("0", "development"), false);
  assert.equal(resolveAcademyEnabled(undefined, "development"), true);
  assert.equal(resolveAcademyEnabled(undefined, "production"), false);
});

// ---------------------------------------------------------------------------
// 2. Exact Waiting Room Route Travel Times & Invalid Seat Guard
// ---------------------------------------------------------------------------
test("route travel times match Section 8 exactly (A3=6s, B1=3s, A4=5s, B2=4s) and reject invalid seats", () => {
  assert.equal(computeAcademyNurseRoute("A3").oneWayTravelSec, 6);
  assert.equal(computeAcademyNurseRoute("B1").oneWayTravelSec, 3);
  assert.equal(computeAcademyNurseRoute("A4").oneWayTravelSec, 5);
  assert.equal(computeAcademyNurseRoute("B2").oneWayTravelSec, 4);
  for (const sid of ACADEMY_SEAT_IDS) {
    assert.ok(computeAcademyNurseRoute(sid).oneWayTravelSec >= 3);
  }
  assert.throws(() => computeAcademyNurseRoute("Z9" as never));
});

// ---------------------------------------------------------------------------
// 3. Exact Section 8 Acceptance Values — Sample Attempt (80/100) & Example Retry (100/100)
// ---------------------------------------------------------------------------
test("Section 8 Sample Attempt & Example Retry match EVERY single acceptance value to the exact millisecond", () => {
  const scenario = createEightSeatsTwoNursesScenario();

  // ---- Sample Attempt (80/100) ----
  const sampleInputs = createSampleAttemptInputs();
  const sampleEval = evaluateAcademyAttempt(scenario, sampleInputs, scenario.durationMs);
  const sampleScore = scoreAcademyAttempt(scenario, sampleEval);

  assert.equal(sampleScore.totalScore, 80);
  assert.equal(sampleScore.rawEarnedPoints, 90);
  assert.equal(sampleScore.penaltyPoints, 10);
  assert.equal(sampleScore.codeBlueTotal, 2);
  assert.equal(sampleScore.codeBlueAssigned, 2);
  assert.equal(sampleScore.codeBlueMissed, 0);
  assert.equal(sampleScore.codeBlueWithin10s, 1);
  assert.equal(sampleScore.extraAssignmentsCount, 1);
  assert.equal(sampleScore.meanCodeBlueAssignMs, 9_500);
  assert.equal(sampleScore.totalNurseBusyMs, 102_000);
  assert.equal(sampleScore.availableNurseMs, 150_000);
  assert.equal(sampleScore.utilizationPct, 68.0);

  // Exact nurse milestones from Section 8 table
  const n1A3 = sampleEval.nurseIntervals.find((iv) => iv.caseId === "C3-A3-DISCOMFORT")!;
  assert.equal(n1A3.arrivalMs, 16_000);
  assert.equal(n1A3.returnStartMs, 32_000);
  assert.equal(n1A3.freeMs, 38_000);

  const n2B1 = sampleEval.nurseIntervals.find((iv) => iv.caseId === "C1-B1-PHONE")!;
  assert.equal(n2B1.arrivalMs, 17_000);
  assert.equal(n2B1.returnStartMs, 31_000);
  assert.equal(n2B1.freeMs, 34_000);

  const n2A4 = sampleEval.nurseIntervals.find((iv) => iv.caseId === "C4-A4-CODEBLUE")!;
  assert.equal(n2A4.arrivalMs, 40_000);
  assert.equal(n2A4.returnStartMs, 58_000);
  assert.equal(n2A4.freeMs, 63_000);

  const n1B2 = sampleEval.nurseIntervals.find((iv) => iv.caseId === "C5-B2-CODEBLUE")!;
  assert.equal(n1B2.arrivalMs, 46_000);
  assert.equal(n1B2.returnStartMs, 64_000);
  assert.equal(n1B2.freeMs, 68_000);

  // Busy-nurse rejection at 00:19 recorded without penalty
  assert.equal(sampleEval.rejectedInputs.length, 1);
  assert.equal(sampleEval.rejectedInputs[0].code, "nurse_busy");
  assert.equal(sampleEval.rejectedInputs[0].input.atMs, 19_000);

  // Exact A4 wait breakdown & "Why did A4 wait?" coaching
  const a4Ledger = sampleScore.ledger.find((l) => l.caseId === "C4-A4-CODEBLUE")!;
  assert.equal(a4Ledger.timeToActionMs, 17_000);
  assert.equal(a4Ledger.zeroFreeNurseWaitMs, 16_000);
  assert.equal(a4Ledger.cueToArrivalMs, 22_000);

  const whyA4 = sampleScore.coachingPoints.find((c) => c.id === "why-C4-A4-CODEBLUE")!;
  assert.ok(whyA4);
  assert.equal(whyA4.retryFromMs, 14_000);

  // ---- Branch from 00:14 (before B1 assignment) -> Example Retry (100/100) ----
  const keptBeforeB1 = branchInputsBefore(sampleInputs, 14_000, 5);
  assert.equal(keptBeforeB1.length, 4); // N1 on A3 preserved, B1 assignment & future inputs dropped!

  const retryInputs = createExampleRetryInputs();
  const retryEval = evaluateAcademyAttempt(scenario, retryInputs, scenario.durationMs);
  const retryScore = scoreAcademyAttempt(scenario, retryEval);

  assert.equal(retryScore.totalScore, 100);
  assert.equal(retryScore.codeBlueWithin10s, 2);
  assert.equal(retryScore.extraAssignmentsCount, 0);
  assert.equal(retryScore.meanCodeBlueAssignMs, 2_000);
  assert.equal(retryScore.totalNurseBusyMs, 82_000);
  assert.equal(retryScore.utilizationPct, 54.7);

  const retryA4 = retryScore.ledger.find((l) => l.caseId === "C4-A4-CODEBLUE")!;
  assert.equal(retryA4.timeToActionMs, 2_000);
  assert.equal(retryA4.zeroFreeNurseWaitMs, 0);
  assert.equal(retryA4.cueToArrivalMs, 7_000);
  assert.equal(retryEval.nurseIntervals.find((iv) => iv.caseId === "C4-A4-CODEBLUE")!.freeMs, 48_000);

  // Compare original vs retry
  const mkAttempt = (id: string, evalSt: typeof sampleEval, sc: typeof sampleScore, ins: AcademyTraineeInput[]): AcademyCompletedAttempt => ({
    attemptId: id,
    label: id,
    originKind: "trainee",
    parentAttemptId: null,
    branchedFromMs: null,
    mode: "guided",
    timeScale: 1,
    pausedCount: 0,
    interruptedCount: 0,
    hintsUsed: 0,
    completedAtIso: new Date().toISOString(),
    scenario,
    inputs: ins,
    evaluated: evalSt,
    score: sc,
  });
  const cmp = compareAcademyAttempts(
    mkAttempt("a", sampleEval, sampleScore, sampleInputs),
    mkAttempt("b", retryEval, retryScore, retryInputs),
  );
  assert.equal(cmp.compatible, true);
  assert.equal(cmp.scoreDelta, 20);
  assert.equal(cmp.extraAssignmentsDelta, -1);
  assert.equal(cmp.meanCodeBlueAssignDeltaMs, -7_500);
});

// ---------------------------------------------------------------------------
// 4. Section 11 Edge & Boundary Cases (0 score, 50 score, 10,000 vs 10,001 ms, exact release reuse, duplicates)
// ---------------------------------------------------------------------------
test("Section 11 edge cases: no-action=0, B2 missed=50, 10000ms vs 10001ms boundary, duplicate click, exact release reuse", () => {
  const scenario = createEightSeatsTwoNursesScenario();

  // No-action run -> 0/100, 2 missed Code Blues, meanCodeBlueAssignMs === null (NEVER 0!)
  const zeroEval = evaluateAcademyAttempt(scenario, [], scenario.durationMs);
  const zeroScore = scoreAcademyAttempt(scenario, zeroEval);
  assert.equal(zeroScore.totalScore, 0);
  assert.equal(zeroScore.codeBlueMissed, 2);
  assert.equal(zeroScore.meanCodeBlueAssignMs, null);

  // Sample attempt with B2 unanswered -> 50/100, 1 missed Code Blue
  const noB2Inputs = createSampleAttemptInputs().filter((i) => i.caseId !== "C5-B2-CODEBLUE");
  const noB2Eval = evaluateAcademyAttempt(scenario, noB2Inputs, scenario.durationMs);
  const noB2Score = scoreAcademyAttempt(scenario, noB2Eval);
  assert.equal(noB2Score.totalScore, 50);
  assert.equal(noB2Score.codeBlueMissed, 1);

  // Exact 10,000 ms boundary earns bonus; 10,001 ms earns base only!
  const exact10k: AcademyTraineeInput[] = [
    { inputId: "b-1", seq: 1, atMs: 28_000, caseId: "C4-A4-CODEBLUE", seatId: "A4", action: "assign_nurse", nurseIndex: 1 }, // 18000 + 10000
    { inputId: "b-2", seq: 2, atMs: 50_001, caseId: "C5-B2-CODEBLUE", seatId: "B2", action: "assign_nurse", nurseIndex: 2 }, // 40000 + 10001
  ];
  const boundEval = evaluateAcademyAttempt(scenario, exact10k, scenario.durationMs);
  const boundScore = scoreAcademyAttempt(scenario, boundEval);
  const lA4 = boundScore.ledger.find((l) => l.caseId === "C4-A4-CODEBLUE")!;
  const lB2 = boundScore.ledger.find((l) => l.caseId === "C5-B2-CODEBLUE")!;
  assert.equal(lA4.bonusEarned, 10);
  assert.equal(lA4.status, "on_time");
  assert.equal(lB2.bonusEarned, 0);
  assert.equal(lB2.baseEarned, 20);
  assert.equal(lB2.status, "late");

  // Exact release-and-assign at same timestamp (N2 freed at 34,000 -> assignable AT 34,000!) + duplicate input ignored
  const sameTsInputs: AcademyTraineeInput[] = [
    { inputId: "s-1", seq: 1, atMs: 14_000, caseId: "C1-B1-PHONE", seatId: "B1", action: "assign_nurse", nurseIndex: 2 }, // free at 34,000
    { inputId: "s-2", seq: 2, atMs: 34_000, caseId: "C4-A4-CODEBLUE", seatId: "A4", action: "assign_nurse", nurseIndex: 2 },
    { inputId: "s-2", seq: 3, atMs: 34_000, caseId: "C4-A4-CODEBLUE", seatId: "A4", action: "assign_nurse", nurseIndex: 2 }, // duplicate ID!
  ];
  const sameTsEval = evaluateAcademyAttempt(scenario, sameTsInputs, scenario.durationMs);
  assert.equal(sameTsEval.cases["C4-A4-CODEBLUE"].assignedAtMs, 34_000);
  assert.equal(sameTsEval.rejectedInputs.some((r) => r.code === "duplicate"), true);

  // Early replay cursor reveals ONLY facts up to that timestamp (zero future leak!)
  const at15s = evaluateAcademyAttempt(scenario, createSampleAttemptInputs(), 15_000);
  assert.equal(at15s.cases["C4-A4-CODEBLUE"].visible, false);
  assert.equal(at15s.cases["C5-B2-CODEBLUE"].visible, false);
  const at15sAgain = evaluateAcademyAttempt(scenario, createSampleAttemptInputs(), 15_000);
  assert.deepEqual(at15s.nurses, at15sAgain.nurses);
});

// ---------------------------------------------------------------------------
// 5. All 4 Templates + 20 Seeded "Surprise Me" Shifts (Standard & Busy)
// ---------------------------------------------------------------------------
test("all 4 preset scenarios and 20 seeded Surprise Me scenarios sum cleanly to 100 pts with feasible non-conflicting cues", () => {
  const presets = [
    createEightSeatsTwoNursesScenario(),
    createQuietWaitingRoomScenario(),
    createTwoCallsAtOnceScenario(),
    createInterruptedHandoffScenario(),
  ];

  // Quiet Waiting Room is a legitimate zero-Code-Blue scenario
  assert.equal(presets[1].cases.filter((c) => c.kind === "code_blue").length, 0);

  for (const sc of presets) {
    const maxPts = sc.cases.reduce((acc, c) => acc + c.basePoints + c.speedBonusPoints, 0);
    assert.equal(maxPts, 100, `Scenario ${sc.templateId} rubric must total 100`);
  }

  // Test 20 seeds across standard & busy difficulties for repeatability, distinct seats, and feasibility
  for (let i = 0; i < 20; i++) {
    const seed = 50000 + i * 137;
    const diff = i % 2 === 0 ? "standard" : "busy";
    const s1 = generateSurpriseScenario(seed, diff);
    const s2 = generateSurpriseScenario(seed, diff);
    assert.deepEqual(s1, s2);
    const seats = new Set(s1.cases.map((c) => c.seatId));
    assert.equal(seats.size, s1.cases.length, "No accidental duplicate seat conflicts");
    const maxPts = s1.cases.reduce((acc, c) => acc + c.basePoints + c.speedBonusPoints, 0);
    assert.equal(maxPts, 100);
    for (const c of s1.cases) {
      assert.ok(c.onsetMs >= 2_000 && c.onsetMs <= s1.durationMs - 15_000, "No cue too near shift end");
    }
  }
});
