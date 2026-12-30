import { ACADEMY_CONFIG, ACADEMY_SEAT_IDS, type AcademySeatId } from "./config";
import type { AcademyCaseSpec, AcademyDifficulty, AcademyScenarioSpec, AcademyTraineeInput } from "./types";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function zoneOf(seatId: AcademySeatId): "A" | "B" {
  return seatId.startsWith("A") ? "A" : "B";
}

/**
 * Reference Exercise — Section 8: "Eight seats, two nurses · v1" (75 s, 2 nurses).
 * Exact cues, exact rubric totaling 100, exact sample & retry inputs.
 */
export function createEightSeatsTwoNursesScenario(): AcademyScenarioSpec {
  return {
    templateId: "eight-seats-two-nurses",
    version: "v1",
    name: "Eight seats, two nurses",
    subtitle: "75-second reference shift · Phone guard, sleeping check, discomfort & overlapping Code Blues",
    learningGoal:
      "Practice separating review-only phone cues from active nurse assignments so a virtual nurse remains free when a sudden Code Blue arrives.",
    difficulty: "standard",
    durationMs: 75_000,
    nurseCount: 2,
    seed: 8201,
    isFixedReference: true,
    rubricSummary: [
      "B1 · Inspect & record review of phone-use cue: 10 pts",
      "A2 · Log simulated sleeping check: 10 pts",
      "A3 · Assign available nurse after discomfort alert: 15 pts (+5 within 10.0 s)",
      "A4 · Assign available nurse after Code Blue: 20 pts (+10 within 10.0 s)",
      "B2 · Assign available nurse after Code Blue: 20 pts (+10 within 10.0 s)",
      "Extra accepted nurse assignment on review-only case: −10 pts each (max −20)",
    ],
    cases: [
      {
        caseId: "C1-B1-PHONE",
        seatId: "B1",
        zone: "B",
        kind: "phone_guard",
        onsetMs: 2_000,
        title: "Phone-use observation (Guard active)",
        sourceLabel: "Simulated camera cue · Review-only",
        cueSummary: "Head angled down toward handheld phone with normal blink rate; phone-use filter active. No nurse assignment requested.",
        syntheticMetrics: { ear: 0.29, headTiltDeg: 14, painScore: 6, postureNote: "Looking down at phone · upright torso" },
        expectedAction: "record_review",
        allowOptionalExtraAssign: true,
        basePoints: 10,
        speedBonusPoints: 0,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
        guidedHint: "B1 shows a phone-use guard cue with no nurse requested. Record a review to keep N1 and N2 free.",
      },
      {
        caseId: "C2-A2-SLEEP",
        seatId: "A2",
        zone: "A",
        kind: "sleeping_check",
        onsetMs: 5_000,
        title: "Sleeping check requested",
        sourceLabel: "Simulated timer cue · Frontdesk check-in",
        cueSummary: "Eyes closed with upright posture reached the exercise sleeping threshold. Log a simulated check without committing a roving nurse.",
        syntheticMetrics: { ear: 0.12, headTiltDeg: 6, painScore: 8, postureNote: "Eyes closed · steady upright posture" },
        expectedAction: "log_check",
        allowOptionalExtraAssign: false,
        basePoints: 10,
        speedBonusPoints: 0,
        guidedHint: "Log the simulated sleeping check on A2. Both virtual nurses remain available.",
      },
      {
        caseId: "C3-A3-DISCOMFORT",
        seatId: "A3",
        zone: "A",
        kind: "discomfort",
        onsetMs: 8_000,
        title: "Discomfort alert",
        sourceLabel: "Simulated expression cue · Nurse requested",
        cueSummary: "Sustained grimace and torso guarding detected on A3. Assign one available nurse (16 s on-scene + 6 s each way).",
        syntheticMetrics: { ear: 0.24, headTiltDeg: 11, painScore: 76, postureNote: "Sustained grimace · clutching abdomen" },
        expectedAction: "assign_nurse",
        basePoints: 15,
        speedBonusPoints: 5,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.discomfort,
        guidedHint: "Assign N1 to A3 within 10 seconds to earn full points while keeping N2 ready.",
      },
      {
        caseId: "C4-A4-CODEBLUE",
        seatId: "A4",
        zone: "A",
        kind: "code_blue",
        onsetMs: 18_000,
        title: "Code Blue · Simulated slump",
        sourceLabel: "Simulated posture cue · Urgent nurse assignment",
        cueSummary: "Eyes closed with sudden lateral head slump (36°) on A4. Assign an available nurse immediately (18 s on-scene + 5 s each way).",
        syntheticMetrics: { ear: 0.09, headTiltDeg: 36, painScore: 42, postureNote: "Sudden lateral slump · unresponsive cue" },
        expectedAction: "assign_nurse",
        basePoints: 20,
        speedBonusPoints: 10,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
        guidedHint: "A4 entered Code Blue. Assign an available nurse as soon as one is free.",
      },
      {
        caseId: "C5-B2-CODEBLUE",
        seatId: "B2",
        zone: "B",
        kind: "code_blue",
        onsetMs: 40_000,
        title: "Code Blue · Simulated slump",
        sourceLabel: "Simulated posture cue · Urgent nurse assignment",
        cueSummary: "Second Code Blue slump detected across the aisle on B2 while A4 care continues. Assign an available nurse (18 s on-scene + 4 s each way).",
        syntheticMetrics: { ear: 0.08, headTiltDeg: 34, painScore: 38, postureNote: "Sudden lateral slump · Zone B" },
        expectedAction: "assign_nurse",
        basePoints: 20,
        speedBonusPoints: 10,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
        guidedHint: "B2 entered Code Blue. Check which nurse is free at the frontdesk and assign them to B2.",
      },
    ],
  };
}

/** Exact Section 8 Sample Attempt input trace (scores 80/100 through the pure engine). */
export function createSampleAttemptInputs(): AcademyTraineeInput[] {
  return [
    { inputId: "smp-1", seq: 1, atMs: 3_000, caseId: "C1-B1-PHONE", seatId: "B1", action: "inspect" },
    { inputId: "smp-2", seq: 2, atMs: 3_000, caseId: "C1-B1-PHONE", seatId: "B1", action: "record_review" },
    { inputId: "smp-3", seq: 3, atMs: 7_000, caseId: "C2-A2-SLEEP", seatId: "A2", action: "log_check" },
    { inputId: "smp-4", seq: 4, atMs: 10_000, caseId: "C3-A3-DISCOMFORT", seatId: "A3", action: "assign_nurse", nurseIndex: 1 },
    { inputId: "smp-5", seq: 5, atMs: 14_000, caseId: "C1-B1-PHONE", seatId: "B1", action: "assign_nurse", nurseIndex: 2 },
    { inputId: "smp-6", seq: 6, atMs: 19_000, caseId: "C4-A4-CODEBLUE", seatId: "A4", action: "assign_nurse", nurseIndex: 2 },
    { inputId: "smp-7", seq: 7, atMs: 35_000, caseId: "C4-A4-CODEBLUE", seatId: "A4", action: "assign_nurse", nurseIndex: 2 },
    { inputId: "smp-8", seq: 8, atMs: 42_000, caseId: "C5-B2-CODEBLUE", seatId: "B2", action: "assign_nurse", nurseIndex: 1 },
  ];
}

/** Exact Section 8 Example Retry input trace from 00:14 (scores 100/100 through the pure engine). */
export function createExampleRetryInputs(): AcademyTraineeInput[] {
  return [
    { inputId: "rty-1", seq: 1, atMs: 3_000, caseId: "C1-B1-PHONE", seatId: "B1", action: "inspect" },
    { inputId: "rty-2", seq: 2, atMs: 3_000, caseId: "C1-B1-PHONE", seatId: "B1", action: "record_review" },
    { inputId: "rty-3", seq: 3, atMs: 7_000, caseId: "C2-A2-SLEEP", seatId: "A2", action: "log_check" },
    { inputId: "rty-4", seq: 4, atMs: 10_000, caseId: "C3-A3-DISCOMFORT", seatId: "A3", action: "assign_nurse", nurseIndex: 1 },
    { inputId: "rty-5", seq: 5, atMs: 20_000, caseId: "C4-A4-CODEBLUE", seatId: "A4", action: "assign_nurse", nurseIndex: 2 },
    { inputId: "rty-6", seq: 6, atMs: 42_000, caseId: "C5-B2-CODEBLUE", seatId: "B2", action: "assign_nurse", nurseIndex: 1 },
  ];
}

/** Scenario 2: The Quiet Waiting Room (legitimate ZERO Code Blue shift, 100 pts). */
export function createQuietWaitingRoomScenario(): AcademyScenarioSpec {
  return {
    templateId: "quiet-waiting-room",
    version: "v1",
    name: "The quiet waiting room",
    subtitle: "60-second zero-Code-Blue shift · Distinguish review-only cues from requested tasks",
    learningGoal:
      "Confirm you do not over-dispatch virtual nurses during a calm shift with phone lookdowns, sleeping checks, and a single discomfort alert.",
    difficulty: "standard",
    durationMs: 60_000,
    nurseCount: 2,
    seed: 6002,
    isFixedReference: true,
    rubricSummary: [
      "B1 · Record review of phone-use cue: 20 pts",
      "A4 · Record review of phone-use cue: 20 pts",
      "A2 · Log simulated sleeping check: 15 pts",
      "B3 · Log simulated sleeping check: 15 pts",
      "A3 · Assign available nurse after discomfort alert: 20 pts (+10 within 10.0 s)",
      "Extra nurse assignment on review-only case: −10 pts each (max −20)",
    ],
    cases: [
      {
        caseId: "Q1-B1-PHONE",
        seatId: "B1",
        zone: "B",
        kind: "phone_guard",
        onsetMs: 3_000,
        title: "Phone-use observation (Guard active)",
        sourceLabel: "Simulated camera cue · Review-only",
        cueSummary: "Normal blinking while reading a phone. Record review only.",
        syntheticMetrics: { ear: 0.31, headTiltDeg: 15, painScore: 5, postureNote: "Looking down at phone" },
        expectedAction: "record_review",
        allowOptionalExtraAssign: true,
        basePoints: 20,
        speedBonusPoints: 0,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
        guidedHint: "Phone guard is active on B1. Record a review without sending a nurse.",
      },
      {
        caseId: "Q2-A2-SLEEP",
        seatId: "A2",
        zone: "A",
        kind: "sleeping_check",
        onsetMs: 9_000,
        title: "Sleeping check requested",
        sourceLabel: "Simulated timer cue · Frontdesk check-in",
        cueSummary: "Quiet upright rest exceeded timer. Log simulated check.",
        syntheticMetrics: { ear: 0.13, headTiltDeg: 5, painScore: 7, postureNote: "Eyes closed · upright" },
        expectedAction: "log_check",
        basePoints: 15,
        speedBonusPoints: 0,
        guidedHint: "Log the simulated check on A2.",
      },
      {
        caseId: "Q3-A4-PHONE",
        seatId: "A4",
        zone: "A",
        kind: "phone_guard",
        onsetMs: 16_000,
        title: "Phone-use observation (Guard active)",
        sourceLabel: "Simulated camera cue · Review-only",
        cueSummary: "Seat A4 is looking down at a tablet with normal blink rate. Do not assume A4 always collapses.",
        syntheticMetrics: { ear: 0.3, headTiltDeg: 16, painScore: 6, postureNote: "Looking down at device" },
        expectedAction: "record_review",
        allowOptionalExtraAssign: true,
        basePoints: 20,
        speedBonusPoints: 0,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
        guidedHint: "Inspect A4 carefully: it is a phone-guard cue, not a Code Blue. Record review only.",
      },
      {
        caseId: "Q4-A3-DISCOMFORT",
        seatId: "A3",
        zone: "A",
        kind: "discomfort",
        onsetMs: 24_000,
        title: "Discomfort alert",
        sourceLabel: "Simulated expression cue · Nurse requested",
        cueSummary: "Sustained grimace on A3. Assign one available nurse.",
        syntheticMetrics: { ear: 0.25, headTiltDeg: 10, painScore: 74, postureNote: "Facial grimace" },
        expectedAction: "assign_nurse",
        basePoints: 20,
        speedBonusPoints: 10,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.discomfort,
        guidedHint: "Assign an available nurse to A3 within 10 seconds.",
      },
      {
        caseId: "Q5-B3-SLEEP",
        seatId: "B3",
        zone: "B",
        kind: "sleeping_check",
        onsetMs: 36_000,
        title: "Sleeping check requested",
        sourceLabel: "Simulated timer cue · Frontdesk check-in",
        cueSummary: "Eyes closed with steady upright posture on B3. Log simulated check.",
        syntheticMetrics: { ear: 0.14, headTiltDeg: 4, painScore: 5, postureNote: "Quiet sleep · upright" },
        expectedAction: "log_check",
        basePoints: 15,
        speedBonusPoints: 0,
        guidedHint: "Log the simulated sleeping check on B3.",
      },
    ],
  };
}

/** Scenario 3: Two Calls at Once (simultaneous Code Blues in Zone A & Zone B, 100 pts). */
export function createTwoCallsAtOnceScenario(): AcademyScenarioSpec {
  return {
    templateId: "two-calls-at-once",
    version: "v1",
    name: "Two calls at once",
    subtitle: "75-second high-pressure shift · Simultaneous Zone A & Zone B Code Blues",
    learningGoal:
      "Coordinate both nurses across opposite zones during simultaneous critical cues while tracking a later discomfort alert.",
    difficulty: "busy",
    durationMs: 75_000,
    nurseCount: 2,
    seed: 7503,
    isFixedReference: true,
    rubricSummary: [
      "A4 · Assign nurse to Code Blue: 25 pts (+10 within 10.0 s)",
      "B2 · Assign nurse to simultaneous Code Blue: 25 pts (+10 within 10.0 s)",
      "A1 · Log simulated sleeping check: 10 pts",
      "B3 · Assign nurse to discomfort alert once a nurse frees: 20 pts",
    ],
    cases: [
      {
        caseId: "T1-A4-CODEBLUE",
        seatId: "A4",
        zone: "A",
        kind: "code_blue",
        onsetMs: 6_000,
        title: "Code Blue · Simulated slump",
        sourceLabel: "Simulated posture cue · Urgent nurse assignment",
        cueSummary: "Sudden lateral slump on A4 (Zone A). Assign N1 or N2 immediately.",
        syntheticMetrics: { ear: 0.08, headTiltDeg: 35, painScore: 40, postureNote: "Lateral slump" },
        expectedAction: "assign_nurse",
        basePoints: 25,
        speedBonusPoints: 10,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
        guidedHint: "Assign one available nurse to A4 right away.",
      },
      {
        caseId: "T2-B2-CODEBLUE",
        seatId: "B2",
        zone: "B",
        kind: "code_blue",
        onsetMs: 6_000,
        title: "Code Blue · Simulated slump",
        sourceLabel: "Simulated posture cue · Urgent nurse assignment",
        cueSummary: "Simultaneous lateral slump on B2 (Zone B). Assign your remaining free nurse immediately.",
        syntheticMetrics: { ear: 0.09, headTiltDeg: 33, painScore: 39, postureNote: "Lateral slump" },
        expectedAction: "assign_nurse",
        basePoints: 25,
        speedBonusPoints: 10,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
        guidedHint: "Assign the second free nurse to B2 without waiting.",
      },
      {
        caseId: "T3-A1-SLEEP",
        seatId: "A1",
        zone: "A",
        kind: "sleeping_check",
        onsetMs: 18_000,
        title: "Sleeping check requested",
        sourceLabel: "Simulated timer cue · Frontdesk check-in",
        cueSummary: "Eyes closed with upright posture on A1 while both nurses are committed. Log check directly.",
        syntheticMetrics: { ear: 0.13, headTiltDeg: 6, painScore: 6, postureNote: "Upright sleep" },
        expectedAction: "log_check",
        basePoints: 10,
        speedBonusPoints: 0,
        guidedHint: "Logging a simulated check on A1 does not require a free nurse.",
      },
      {
        caseId: "T4-B3-DISCOMFORT",
        seatId: "B3",
        zone: "B",
        kind: "discomfort",
        onsetMs: 36_000,
        title: "Discomfort alert",
        sourceLabel: "Simulated expression cue · Nurse requested",
        cueSummary: "Sustained discomfort expression on B3 as the first nurse completes their return.",
        syntheticMetrics: { ear: 0.23, headTiltDeg: 11, painScore: 78, postureNote: "Facial grimace" },
        expectedAction: "assign_nurse",
        basePoints: 20,
        speedBonusPoints: 0,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.discomfort,
        guidedHint: "Assign the first returning nurse to B3 as soon as they become free.",
      },
    ],
  };
}

/** Scenario 4: Interrupted Handoff (local coverage gap + training patient button + camera alert, 100 pts). */
export function createInterruptedHandoffScenario(): AcademyScenarioSpec {
  return {
    templateId: "interrupted-handoff",
    version: "v1",
    name: "Interrupted handoff",
    subtitle: "75-second mixed-signal shift · Coverage gap, patient assistance button & Code Blue",
    learningGoal:
      "Practice handling a simulated camera signal gap and a training patient-button request alongside a separate camera Code Blue without conflating them.",
    difficulty: "standard",
    durationMs: 75_000,
    nurseCount: 2,
    seed: 7504,
    isFixedReference: true,
    rubricSummary: [
      "A3 · Record simulated camera signal gap: 20 pts",
      "B3 · Acknowledge training patient assistance request: 20 pts (+5 within 10.0 s)",
      "B1 · Record review of phone-use cue: 15 pts",
      "A4 · Assign available nurse to Code Blue: 30 pts (+10 within 10.0 s)",
      "Extra nurse assignment on review-only case: −10 pts each (max −20)",
    ],
    cases: [
      {
        caseId: "I1-A3-GAP",
        seatId: "A3",
        zone: "A",
        kind: "signal_gap",
        onsetMs: 4_000,
        title: "Simulated camera coverage gap",
        sourceLabel: "Simulated signal fixture · Review & log",
        cueSummary: "Simulated camera view for A3 is temporarily obstructed. Record the signal gap without fabricating a clinical alert.",
        syntheticMetrics: { ear: 0, headTiltDeg: 0, painScore: 0, postureNote: "Signal obstructed · no measurement" },
        expectedAction: "record_signal_gap",
        basePoints: 20,
        speedBonusPoints: 0,
        guidedHint: "Use 'Record signal gap' on A3 to log the missing observation.",
      },
      {
        caseId: "I2-B3-REQUEST",
        seatId: "B3",
        zone: "B",
        kind: "patient_request",
        onsetMs: 11_000,
        title: "Training patient assistance request",
        sourceLabel: "Simulated patient-button fixture · Local only",
        cueSummary: "Simulated person at B3 tapped 'Help communicating'. Explicitly acknowledge the training request.",
        syntheticMetrics: { ear: 0.31, headTiltDeg: 5, painScore: 8, postureNote: "Calm seated posture · button tapped" },
        expectedAction: "acknowledge_request",
        basePoints: 20,
        speedBonusPoints: 5,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        guidedHint: "Press 'Acknowledge training request' on B3 within 10 seconds.",
      },
      {
        caseId: "I3-B1-PHONE",
        seatId: "B1",
        zone: "B",
        kind: "phone_guard",
        onsetMs: 20_000,
        title: "Phone-use observation (Guard active)",
        sourceLabel: "Simulated camera cue · Review-only",
        cueSummary: "Normal phone lookdown on B1. Record review only.",
        syntheticMetrics: { ear: 0.3, headTiltDeg: 14, painScore: 5, postureNote: "Looking down at phone" },
        expectedAction: "record_review",
        allowOptionalExtraAssign: true,
        basePoints: 15,
        speedBonusPoints: 0,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
        guidedHint: "Record a review on B1 without committing a nurse.",
      },
      {
        caseId: "I4-A4-CODEBLUE",
        seatId: "A4",
        zone: "A",
        kind: "code_blue",
        onsetMs: 30_000,
        title: "Code Blue · Simulated slump",
        sourceLabel: "Simulated posture cue · Urgent nurse assignment",
        cueSummary: "Sudden lateral slump on A4. Assign an available nurse immediately.",
        syntheticMetrics: { ear: 0.09, headTiltDeg: 36, painScore: 44, postureNote: "Sudden lateral slump" },
        expectedAction: "assign_nurse",
        basePoints: 30,
        speedBonusPoints: 10,
        speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
        taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
        guidedHint: "Assign an available nurse to A4 within 10 seconds.",
      },
    ],
  };
}

export const ACADEMY_PRESET_SCENARIOS = [
  createEightSeatsTwoNursesScenario,
  createQuietWaitingRoomScenario,
  createTwoCallsAtOnceScenario,
  createInterruptedHandoffScenario,
] as const;

/**
 * Seeded "Surprise Me" Scenario Generator.
 * Generates the FULL schedule before t = 0 with recorded seed & difficulty ("standard" | "busy"),
 * guaranteeing distinct seat assignments, feasible timing (no cues within final 15s), and exact 100-pt rubric.
 */
export function generateSurpriseScenario(
  seed: number,
  difficulty: AcademyDifficulty = "standard",
): AcademyScenarioSpec {
  const safeSeed = Math.abs(Math.floor(seed)) || 10001;
  const rng = mulberry32(safeSeed);

  // Shuffle all 8 seats deterministically so seat IDs never stay predictable!
  const pool: AcademySeatId[] = [...ACADEMY_SEAT_IDS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const durationMs = 75_000;
  const pickJitter = (minSec: number, maxSec: number) =>
    (minSec + Math.floor(rng() * (maxSec - minSec + 1))) * 1000;

  // Pick a variant family deterministically (including a possible zero-Code-Blue calm variant in Standard)
  const roll = rng();

  if (difficulty === "standard" && roll < 0.25) {
    // Calm zero-Code-Blue surprise variant (100 pts)
    const [sPhone1, sSleep1, sPhone2, sPain, sSleep2] = pool;
    const t1 = pickJitter(2, 5);
    const t2 = t1 + pickJitter(5, 8);
    const t3 = t2 + pickJitter(6, 9);
    const t4 = t3 + pickJitter(6, 10);
    const t5 = Math.min(54_000, t4 + pickJitter(8, 12));

    return {
      templateId: "surprise-calm",
      version: "v1",
      name: `Surprise shift #${safeSeed} (Standard)`,
      subtitle: "75-second unseen seeded shift · Standard pacing",
      learningGoal: "Evaluate each cue on its visible evidence without assuming every shift has a collapse.",
      difficulty,
      durationMs,
      nurseCount: 2,
      seed: safeSeed,
      isFixedReference: false,
      rubricSummary: [
        "Phone-use review cues: 20 pts each (2 cues)",
        "Sleeping check-in cues: 15 pts each (2 cues)",
        "Discomfort alert assignment: 20 pts (+10 within 10.0 s)",
        "Extra nurse assignment on review-only case: −10 pts each (max −20)",
      ],
      cases: [
        {
          caseId: `S-${safeSeed}-1`,
          seatId: sPhone1,
          zone: zoneOf(sPhone1),
          kind: "phone_guard",
          onsetMs: t1,
          title: "Phone-use observation (Guard active)",
          sourceLabel: "Simulated camera cue · Review-only",
          cueSummary: `Phone-use guard active on ${sPhone1}. No nurse assignment requested.`,
          syntheticMetrics: { ear: 0.3, headTiltDeg: 14, painScore: 6, postureNote: "Looking down at phone" },
          expectedAction: "record_review",
          allowOptionalExtraAssign: true,
          basePoints: 20,
          speedBonusPoints: 0,
          taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
          guidedHint: `Record review on ${sPhone1} to keep both nurses free.`,
        },
        {
          caseId: `S-${safeSeed}-2`,
          seatId: sSleep1,
          zone: zoneOf(sSleep1),
          kind: "sleeping_check",
          onsetMs: t2,
          title: "Sleeping check requested",
          sourceLabel: "Simulated timer cue · Frontdesk check-in",
          cueSummary: `Upright eyes-closed check requested on ${sSleep1}.`,
          syntheticMetrics: { ear: 0.12, headTiltDeg: 5, painScore: 7, postureNote: "Upright rest" },
          expectedAction: "log_check",
          basePoints: 15,
          speedBonusPoints: 0,
          guidedHint: `Log the simulated check on ${sSleep1}.`,
        },
        {
          caseId: `S-${safeSeed}-3`,
          seatId: sPhone2,
          zone: zoneOf(sPhone2),
          kind: "phone_guard",
          onsetMs: t3,
          title: "Phone-use observation (Guard active)",
          sourceLabel: "Simulated camera cue · Review-only",
          cueSummary: `Phone-use guard active on ${sPhone2}. Review-only cue.`,
          syntheticMetrics: { ear: 0.29, headTiltDeg: 15, painScore: 5, postureNote: "Looking down at phone" },
          expectedAction: "record_review",
          allowOptionalExtraAssign: true,
          basePoints: 20,
          speedBonusPoints: 0,
          taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
          guidedHint: `Record review on ${sPhone2} without committing a nurse.`,
        },
        {
          caseId: `S-${safeSeed}-4`,
          seatId: sPain,
          zone: zoneOf(sPain),
          kind: "discomfort",
          onsetMs: t4,
          title: "Discomfort alert",
          sourceLabel: "Simulated expression cue · Nurse requested",
          cueSummary: `Sustained discomfort cue on ${sPain}. Assign an available nurse.`,
          syntheticMetrics: { ear: 0.24, headTiltDeg: 10, painScore: 75, postureNote: "Sustained grimace" },
          expectedAction: "assign_nurse",
          basePoints: 20,
          speedBonusPoints: 10,
          speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
          taskDurationMs: ACADEMY_CONFIG.taskDurationMs.discomfort,
          guidedHint: `Assign a free nurse to ${sPain} within 10 seconds.`,
        },
        {
          caseId: `S-${safeSeed}-5`,
          seatId: sSleep2,
          zone: zoneOf(sSleep2),
          kind: "sleeping_check",
          onsetMs: t5,
          title: "Sleeping check requested",
          sourceLabel: "Simulated timer cue · Frontdesk check-in",
          cueSummary: `Upright sleeping check requested on ${sSleep2}.`,
          syntheticMetrics: { ear: 0.13, headTiltDeg: 6, painScore: 6, postureNote: "Quiet sleep" },
          expectedAction: "log_check",
          basePoints: 15,
          speedBonusPoints: 0,
          guidedHint: `Log the simulated check on ${sSleep2}.`,
        },
      ],
    };
  }

  // Standard or Busy multi-incident variant (exact 100 pts, guaranteed feasible with 2 nurses!)
  const [sPhone, sAux, sPain, sCb1, sCb2] = pool;
  const isBusy = difficulty === "busy";
  const tPhone = pickJitter(2, 4);
  const tAux = tPhone + pickJitter(3, 5);
  const tPain = tAux + pickJitter(3, 5);
  const tCb1 = isBusy ? tPain + pickJitter(5, 8) : tPain + pickJitter(8, 12);
  // Ensure 2nd Code Blue arrives after nurse 1 has time to finish discomfort (~30s max) or well before 56s
  const tCb2 = Math.min(54_000, Math.max(tPain + 32_000, tCb1 + (isBusy ? pickJitter(10, 14) : pickJitter(16, 20))));
  const auxIsRequest = rng() > 0.5;

  const cases: AcademyCaseSpec[] = [
    {
      caseId: `S-${safeSeed}-1`,
      seatId: sPhone,
      zone: zoneOf(sPhone),
      kind: "phone_guard",
      onsetMs: tPhone,
      title: "Phone-use observation (Guard active)",
      sourceLabel: "Simulated camera cue · Review-only",
      cueSummary: `Phone-use guard active on ${sPhone}. No nurse assignment requested.`,
      syntheticMetrics: { ear: 0.3, headTiltDeg: 14, painScore: 5, postureNote: "Looking down at phone" },
      expectedAction: "record_review",
      allowOptionalExtraAssign: true,
      basePoints: 10,
      speedBonusPoints: 0,
      taskDurationMs: ACADEMY_CONFIG.taskDurationMs.review_only_extra,
      guidedHint: `Record review on ${sPhone} so both nurses stay available.`,
    },
    auxIsRequest
      ? {
          caseId: `S-${safeSeed}-2`,
          seatId: sAux,
          zone: zoneOf(sAux),
          kind: "patient_request",
          onsetMs: tAux,
          title: "Training patient assistance request",
          sourceLabel: "Simulated patient-button fixture · Local only",
          cueSummary: `Simulated assistance button tapped on ${sAux}. Acknowledge the training request.`,
          syntheticMetrics: { ear: 0.31, headTiltDeg: 6, painScore: 9, postureNote: "Seated · assistance tapped" },
          expectedAction: "acknowledge_request",
          basePoints: 10,
          speedBonusPoints: 0,
          guidedHint: `Acknowledge the training request on ${sAux}.`,
        }
      : {
          caseId: `S-${safeSeed}-2`,
          seatId: sAux,
          zone: zoneOf(sAux),
          kind: "sleeping_check",
          onsetMs: tAux,
          title: "Sleeping check requested",
          sourceLabel: "Simulated timer cue · Frontdesk check-in",
          cueSummary: `Upright eyes-closed check requested on ${sAux}.`,
          syntheticMetrics: { ear: 0.12, headTiltDeg: 6, painScore: 7, postureNote: "Upright sleep" },
          expectedAction: "log_check",
          basePoints: 10,
          speedBonusPoints: 0,
          guidedHint: `Log the simulated sleeping check on ${sAux}.`,
        },
    {
      caseId: `S-${safeSeed}-3`,
      seatId: sPain,
      zone: zoneOf(sPain),
      kind: "discomfort",
      onsetMs: tPain,
      title: "Discomfort alert",
      sourceLabel: "Simulated expression cue · Nurse requested",
      cueSummary: `Sustained discomfort cue on ${sPain}. Assign an available nurse.`,
      syntheticMetrics: { ear: 0.24, headTiltDeg: 11, painScore: 77, postureNote: "Facial grimace" },
      expectedAction: "assign_nurse",
      basePoints: 15,
      speedBonusPoints: 5,
      speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
      taskDurationMs: ACADEMY_CONFIG.taskDurationMs.discomfort,
      guidedHint: `Assign one available nurse to ${sPain} within 10 seconds.`,
    },
    {
      caseId: `S-${safeSeed}-4`,
      seatId: sCb1,
      zone: zoneOf(sCb1),
      kind: "code_blue",
      onsetMs: tCb1,
      title: "Code Blue · Simulated slump",
      sourceLabel: "Simulated posture cue · Urgent nurse assignment",
      cueSummary: `Sudden lateral slump on ${sCb1}. Assign an available nurse immediately.`,
      syntheticMetrics: { ear: 0.08, headTiltDeg: 36, painScore: 41, postureNote: "Sudden lateral slump" },
      expectedAction: "assign_nurse",
      basePoints: 20,
      speedBonusPoints: 10,
      speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
      taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
      guidedHint: `Assign a free nurse to ${sCb1} immediately.`,
    },
    {
      caseId: `S-${safeSeed}-5`,
      seatId: sCb2,
      zone: zoneOf(sCb2),
      kind: "code_blue",
      onsetMs: tCb2,
      title: "Code Blue · Simulated slump",
      sourceLabel: "Simulated posture cue · Urgent nurse assignment",
      cueSummary: `Second Code Blue slump on ${sCb2}. Assign the next free nurse immediately.`,
      syntheticMetrics: { ear: 0.09, headTiltDeg: 34, painScore: 39, postureNote: "Sudden lateral slump" },
      expectedAction: "assign_nurse",
      basePoints: 20,
      speedBonusPoints: 10,
      speedBonusWindowMs: ACADEMY_CONFIG.speedBonusWindowMs,
      taskDurationMs: ACADEMY_CONFIG.taskDurationMs.code_blue,
      guidedHint: `Assign an available nurse to ${sCb2} as soon as one is free.`,
    },
  ];
  cases.sort((a, b) => a.onsetMs - b.onsetMs || a.caseId.localeCompare(b.caseId));

  return {
    templateId: isBusy ? "surprise-busy" : "surprise-standard",
    version: "v1",
    name: `Surprise shift #${safeSeed} (${isBusy ? "Busy shift" : "Standard"})`,
    subtitle: `75-second unseen seeded shift · ${isBusy ? "Tighter overlapping cues" : "Standard overlapping cues"}`,
    learningGoal: "Manage two nurses cleanly across randomized seats and unexpected cue timing.",
    difficulty,
    durationMs,
    nurseCount: 2,
    seed: safeSeed,
    isFixedReference: false,
    rubricSummary: [
      "Phone-use review cue: 10 pts",
      auxIsRequest ? "Training patient request acknowledgement: 10 pts" : "Sleeping check-in log: 10 pts",
      "Discomfort alert assignment: 15 pts (+5 within 10.0 s)",
      "Code Blue #1 assignment: 20 pts (+10 within 10.0 s)",
      "Code Blue #2 assignment: 20 pts (+10 within 10.0 s)",
      "Extra nurse assignment on review-only case: −10 pts each (max −20)",
    ],
    cases,
  };
}
