import type { FaceLandmarkerResult, NormalizedLandmark, PoseLandmarkerResult } from "@mediapipe/tasks-vision";
import type { AlertLevel, PostureContext, SeatStatus, TimeWarpMode } from "./types";

/**
 * AegisMed WaitingGuard — Deterministic 60 FPS Clinical Vision Analyzer.
 * Zero React dependencies; called inside requestAnimationFrame.
 * Computes EAR, Head Roll & Torso Slump, Pain Grimace Blendshapes,
 * Chest/Head Clutching, Phone-Lookdown Anti-False-Positive Filter,
 * and Time-Warp gated alerts (Real 300s vs Judge Demo 5s).
 */

export const LEFT_EYE_INDICES = [33, 160, 158, 133, 153, 144];
export const RIGHT_EYE_INDICES = [362, 385, 387, 263, 373, 380];

export const CLINICAL_THRESHOLDS = {
  EAR_CLOSED: 0.18,
  BLINK_BLENDSHAPE: 0.55,
  EYE_OPEN_RESET_SEC: 0.6,
  HEAD_TILT_FAINT_DEG: 28,
  SEVERE_SLUMP_RATIO: 0.16,
  SEVERE_TILT_ONLY_DEG: 42,
  FAINT_SUSTAINED_SEC: 2.0,
  PAIN_SCORE_THRESHOLD: 62,
  PAIN_WITH_CLUTCH_MIN: 45,
  PAIN_SUSTAINED_SEC: 2.0,
  SLEEP_JUDGE_SEC: 5,
  SLEEP_REAL_SEC: 300,
  LOW_LIGHT_PCT: 30,
} as const;

export interface ClutchWristVisual {
  wrist: NormalizedLandmark;
  target: { x: number; y: number };
  zone: "CHEST" | "HEAD";
  side: "LEFT" | "RIGHT";
}

export interface ClinicalVisualMeta {
  isEyesClosed: boolean;
  severeBodySlump: boolean;
  isPhoneLookdownSafe: boolean;
  hasFaceBlendshapes?: boolean;
  hasValidEyeLandmarks?: boolean;
  faintSustainedSec: number;
  painSustainedSec: number;
  shoulderMid: { x: number; y: number } | null;
  chestAnchor: { x: number; y: number } | null;
  headAnchor: { x: number; y: number } | null;
  activeClutchWrists: ClutchWristVisual[];
  noseTip: NormalizedLandmark | null;
}

export interface ClinicalThresholdsOverride {
  earClosedThreshold?: number;
  headTiltFaintDeg?: number;
  painThreshold?: number;
  sleepJudgeSec?: number;
  sleepRealSec?: number;
}

export interface ClinicalAnalysisResult {
  detected: boolean;
  status: SeatStatus;
  alertLevel: AlertLevel;
  postureContext: PostureContext;
  ear: number;
  headTiltDeg: number;
  painScore: number;
  eyesClosedSec: number;
  activeSleepLimitSec: number;
  timeWarpMode: TimeWarpMode;
  chestClutchDetected: boolean;
  luminancePct: number;
  lowLightWarning: boolean;
  progressRatio: number;
  aiTriageNote: string;
  visualMeta: ClinicalVisualMeta | null;
}

function dist2D(
  a: { x: number; y: number } | undefined,
  b: { x: number; y: number } | undefined,
  aspectRatio = 16 / 9,
): number {
  if (!a || !b) return 0;
  const dx = (a.x - b.x) * aspectRatio;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function computeEyeEAR(
  landmarks: NormalizedLandmark[] | null | undefined,
  indices: number[],
  aspectRatio = 16 / 9,
): number {
  if (!landmarks || indices.length !== 6) return 0.3;
  const p1 = landmarks[indices[0]];
  const p2 = landmarks[indices[1]];
  const p3 = landmarks[indices[2]];
  const p4 = landmarks[indices[3]];
  const p5 = landmarks[indices[4]];
  const p6 = landmarks[indices[5]];
  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return 0.3;

  const verticalA = dist2D(p2, p6, aspectRatio);
  const verticalB = dist2D(p3, p5, aspectRatio);
  const horizontal = dist2D(p1, p4, aspectRatio);
  if (horizontal < 1e-5) return 0.3;
  return (verticalA + verticalB) / (2 * horizontal);
}

function extractBlendshapeMap(faceResult?: FaceLandmarkerResult | null): Record<string, number> {
  const map: Record<string, number> = {};
  const categories = faceResult?.faceBlendshapes?.[0]?.categories;
  if (!Array.isArray(categories)) return map;
  for (let i = 0; i < categories.length; i += 1) {
    const cat = categories[i];
    if (cat?.categoryName) map[cat.categoryName] = cat.score ?? 0;
  }
  return map;
}

export function computePainScore(blendshapes: Record<string, number>): number {
  const browDown = ((blendshapes.browDownLeft || 0) + (blendshapes.browDownRight || 0)) * 0.5;
  const noseSneer = ((blendshapes.noseSneerLeft || 0) + (blendshapes.noseSneerRight || 0)) * 0.5;
  const mouthFrown = ((blendshapes.mouthFrownLeft || 0) + (blendshapes.mouthFrownRight || 0)) * 0.5;
  const mouthStretch =
    ((blendshapes.mouthStretchLeft || 0) + (blendshapes.mouthStretchRight || 0)) * 0.5;
  const jawOpen = blendshapes.jawOpen || 0;
  const eyeSquint = ((blendshapes.eyeSquintLeft || 0) + (blendshapes.eyeSquintRight || 0)) * 0.5;

  const raw =
    browDown * 34 +
    noseSneer * 34 +
    mouthFrown * 26 +
    mouthStretch * 24 +
    Math.max(0, jawOpen - 0.12) * 32 +
    eyeSquint * 14;

  const scaled = Math.min(100, Math.max(0, raw * 1.45));
  return Number(scaled.toFixed(1));
}

export function createLuminanceSampler(sampleIntervalMs = 500) {
  let offscreenCanvas: HTMLCanvasElement | null = null;
  let offscreenCtx: CanvasRenderingContext2D | null = null;
  let lastSampleMs = -Infinity;
  let cachedLuminancePct = 74;

  function ensureCanvas() {
    if (typeof document === "undefined") return null;
    if (!offscreenCanvas) {
      offscreenCanvas = document.createElement("canvas");
      offscreenCanvas.width = 32;
      offscreenCanvas.height = 18;
      offscreenCtx = offscreenCanvas.getContext("2d", { willReadFrequently: true });
    }
    return offscreenCtx;
  }

  function sampleVideoLuminance(videoEl: HTMLVideoElement | null, nowMs = performance.now()): number {
    if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
      return cachedLuminancePct;
    }
    if (nowMs - lastSampleMs < sampleIntervalMs) return cachedLuminancePct;
    const ctx = ensureCanvas();
    if (!ctx) return cachedLuminancePct;

    try {
      lastSampleMs = nowMs;
      ctx.drawImage(videoEl, 0, 0, 32, 18);
      const { data } = ctx.getImageData(0, 0, 32, 18);
      let sumLum = 0;
      const pixelCount = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        sumLum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avg = sumLum / Math.max(1, pixelCount);
      cachedLuminancePct = Math.max(0, Math.min(100, Math.round((avg / 255) * 100)));
    } catch {
      // Retain last valid luminance on transient read error
    }
    return cachedLuminancePct;
  }

  return {
    sampleVideoLuminance,
    getCachedLuminance: () => cachedLuminancePct,
    getLastSampleMs: () => lastSampleMs,
  };
}

export function createClinicalAnalyzer() {
  const state = {
    lastNowMs: null as number | null,
    eyesClosedSec: 0,
    eyesOpenStreakSec: 0,
    faintSustainedSec: 0,
    painSustainedSec: 0,
    smoothedEar: 0.3,
    smoothedTilt: 3.0,
    smoothedPain: 8.0,
  };

  function reset() {
    state.lastNowMs = null;
    state.eyesClosedSec = 0;
    state.eyesOpenStreakSec = 0;
    state.faintSustainedSec = 0;
    state.painSustainedSec = 0;
    state.smoothedEar = 0.3;
    state.smoothedTilt = 3.0;
    state.smoothedPain = 8.0;
  }

  function analyzeFrame({
    faceResult,
    poseResult,
    timeWarpMode = "JUDGE_5S",
    thresholds,
    aspectRatio = 16 / 9,
    luminancePct = 74,
    nowMs = performance.now(),
  }: {
    faceResult?: FaceLandmarkerResult | null;
    poseResult?: PoseLandmarkerResult | null;
    timeWarpMode?: TimeWarpMode;
    thresholds?: ClinicalThresholdsOverride;
    aspectRatio?: number;
    luminancePct?: number;
    nowMs?: number;
  }): ClinicalAnalysisResult {
    const earClosedLim = thresholds?.earClosedThreshold ?? CLINICAL_THRESHOLDS.EAR_CLOSED;
    const headTiltFaintLim = thresholds?.headTiltFaintDeg ?? CLINICAL_THRESHOLDS.HEAD_TILT_FAINT_DEG;
    const painThresholdLim = thresholds?.painThreshold ?? CLINICAL_THRESHOLDS.PAIN_SCORE_THRESHOLD;
    const sleepJudgeLim = thresholds?.sleepJudgeSec ?? CLINICAL_THRESHOLDS.SLEEP_JUDGE_SEC;
    const sleepRealLim = thresholds?.sleepRealSec ?? CLINICAL_THRESHOLDS.SLEEP_REAL_SEC;
    const activeSleepLimit = timeWarpMode === "JUDGE_5S" ? sleepJudgeLim : sleepRealLim;

    const dtSec =
      state.lastNowMs === null
        ? 0.016
        : Math.min(0.25, Math.max(0.001, (nowMs - state.lastNowMs) / 1000));
    state.lastNowMs = nowMs;

    const faceLandmarks = faceResult?.faceLandmarks?.[0] ?? null;
    const poseLandmarks = poseResult?.landmarks?.[0] ?? null;
    const blendshapes = extractBlendshapeMap(faceResult);

    if (!faceLandmarks) {
      state.faintSustainedSec = Math.max(0, state.faintSustainedSec - dtSec * 0.8);
      state.painSustainedSec = Math.max(0, state.painSustainedSec - dtSec * 0.8);
      return {
        detected: false,
        status: "SAFE",
        alertLevel: "GREEN",
        postureContext: "NORMAL",
        ear: 0,
        headTiltDeg: 0,
        painScore: 0,
        eyesClosedSec: Number(state.eyesClosedSec.toFixed(1)),
        activeSleepLimitSec: activeSleepLimit,
        timeWarpMode,
        chestClutchDetected: false,
        luminancePct,
        lowLightWarning: luminancePct < CLINICAL_THRESHOLDS.LOW_LIGHT_PCT,
        progressRatio: 0,
        aiTriageNote: "Scanning waiting room — no patient detected in frame.",
        visualMeta: null,
      };
    }

    // 1. Eye Aspect Ratio + eyeBlink Blendshape cross-verification
    const leftEar = computeEyeEAR(faceLandmarks, LEFT_EYE_INDICES, aspectRatio);
    const rightEar = computeEyeEAR(faceLandmarks, RIGHT_EYE_INDICES, aspectRatio);
    const rawEar = (leftEar + rightEar) * 0.5;
    state.smoothedEar = state.smoothedEar * 0.65 + rawEar * 0.35;

    const blinkLeft = blendshapes.eyeBlinkLeft || 0;
    const blinkRight = blendshapes.eyeBlinkRight || 0;
    const blendshapeClosed =
      blinkLeft > CLINICAL_THRESHOLDS.BLINK_BLENDSHAPE &&
      blinkRight > CLINICAL_THRESHOLDS.BLINK_BLENDSHAPE;

    const isEyesClosed =
      state.smoothedEar < earClosedLim || blendshapeClosed;

    if (isEyesClosed) {
      state.eyesClosedSec += dtSec;
      state.eyesOpenStreakSec = 0;
    } else {
      state.eyesOpenStreakSec += dtSec;
      if (state.eyesOpenStreakSec >= CLINICAL_THRESHOLDS.EYE_OPEN_RESET_SEC) {
        state.eyesClosedSec = 0;
      }
    }

    // 2. Cervical Roll Angle + Downward Pitch + Slump
    const leftOuterEye = faceLandmarks[33];
    const rightOuterEye = faceLandmarks[263];
    const noseTip = faceLandmarks[1] ?? null;
    const leftTragus = faceLandmarks[234];
    const rightTragus = faceLandmarks[454];

    let rawTiltDeg = 0;
    let eyeSpan = 0.08;
    let eyeMidY = noseTip ? noseTip.y - 0.04 : 0.4;

    if (leftOuterEye && rightOuterEye) {
      const dx = Math.abs(rightOuterEye.x - leftOuterEye.x) * aspectRatio;
      const dy = Math.abs(rightOuterEye.y - leftOuterEye.y);
      rawTiltDeg = (Math.atan2(dy, Math.max(dx, 1e-5)) * 180) / Math.PI;
      eyeSpan = Math.max(0.04, dist2D(leftOuterEye, rightOuterEye, aspectRatio));
      eyeMidY = (leftOuterEye.y + rightOuterEye.y) * 0.5;
    }
    state.smoothedTilt = state.smoothedTilt * 0.7 + rawTiltDeg * 0.3;

    // 3. Facial Pain Grimace + Upper-Body Chest/Head Clutching
    const rawPain = computePainScore(blendshapes);
    state.smoothedPain = state.smoothedPain * 0.72 + rawPain * 0.28;

    let shoulderMid: { x: number; y: number } | null = null;
    let shoulderWidth = 0.28;
    let slumpRatio = 0.65;
    let severeBodySlump = false;

    if (poseLandmarks?.[11] && poseLandmarks?.[12]) {
      const lShoulder = poseLandmarks[11];
      const rShoulder = poseLandmarks[12];
      const visible =
        (lShoulder.visibility ?? 1) > 0.35 && (rShoulder.visibility ?? 1) > 0.35;
      if (visible) {
        shoulderMid = {
          x: (lShoulder.x + rShoulder.x) * 0.5,
          y: (lShoulder.y + rShoulder.y) * 0.5,
        };
        shoulderWidth = Math.max(0.12, dist2D(lShoulder, rShoulder, aspectRatio));
        if (noseTip) {
          slumpRatio = (shoulderMid.y - noseTip.y) / shoulderWidth;
          if (slumpRatio < CLINICAL_THRESHOLDS.SEVERE_SLUMP_RATIO) {
            severeBodySlump = true;
          }
        }
      }
    }

    let chestClutchDetected = false;
    let chestAnchor: { x: number; y: number } | null = null;
    let headAnchor: { x: number; y: number } | null = null;
    const activeClutchWrists: ClutchWristVisual[] = [];

    if (poseLandmarks) {
      const lShoulder = poseLandmarks[11];
      const rShoulder = poseLandmarks[12];
      const headPose = poseLandmarks[0] || noseTip;
      const lWrist = poseLandmarks[15];
      const rWrist = poseLandmarks[16];

      if (lShoulder && rShoulder) {
        chestAnchor = {
          x: (lShoulder.x + rShoulder.x) * 0.5,
          y: (lShoulder.y + rShoulder.y) * 0.5 + shoulderWidth * 0.28,
        };
      }
      if (headPose) {
        headAnchor = { x: headPose.x, y: headPose.y };
      }

      const wrists: { pt: NormalizedLandmark | undefined; side: "LEFT" | "RIGHT" }[] = [
        { pt: lWrist, side: "LEFT" },
        { pt: rWrist, side: "RIGHT" },
      ];

      for (const w of wrists) {
        if (!w.pt || (w.pt.visibility !== undefined && w.pt.visibility < 0.3)) continue;
        const nearChest =
          Boolean(chestAnchor) &&
          dist2D(w.pt, chestAnchor!, aspectRatio) < shoulderWidth * 0.62;
        const nearHead =
          Boolean(headAnchor) &&
          dist2D(w.pt, headAnchor!, aspectRatio) < shoulderWidth * 0.55;

        if (
          (nearChest || nearHead) &&
          state.smoothedPain >= CLINICAL_THRESHOLDS.PAIN_WITH_CLUTCH_MIN
        ) {
          chestClutchDetected = true;
          activeClutchWrists.push({
            wrist: w.pt,
            target: nearChest ? chestAnchor! : headAnchor!,
            zone: nearChest ? "CHEST" : "HEAD",
            side: w.side,
          });
        }
      }
    }

    // 4. Phone-Lookdown Anti-False-Positive Filter
    let downwardPitchDetected = false;
    if (noseTip) {
      const noseBelowEyeRatio = (noseTip.y - eyeMidY) / eyeSpan;
      let noseBelowTragus = 0;
      if (leftTragus && rightTragus) {
        const tragusMidY = (leftTragus.y + rightTragus.y) * 0.5;
        noseBelowTragus = (noseTip.y - tragusMidY) / eyeSpan;
      }
      const eyeLookDown =
        ((blendshapes.eyeLookDownLeft || 0) + (blendshapes.eyeLookDownRight || 0)) * 0.5;

      if (
        (noseBelowEyeRatio >= 0.56 || noseBelowTragus >= 0.24 || eyeLookDown >= 0.48) &&
        state.smoothedTilt < 25
      ) {
        downwardPitchDetected = true;
      }
    }

    const isPhoneLookdownSafe =
      downwardPitchDetected &&
      (state.smoothedEar >= Math.max(0.19, earClosedLim + 0.01) || state.eyesClosedSec < 1.2) &&
      state.smoothedPain < Math.min(40, painThresholdLim - 15) &&
      !chestClutchDetected;

    if (isPhoneLookdownSafe) severeBodySlump = false;
    if (state.smoothedTilt >= Math.max(CLINICAL_THRESHOLDS.SEVERE_TILT_ONLY_DEG, headTiltFaintLim + 12) && isEyesClosed) {
      severeBodySlump = true;
    }

    const faintConditionMet =
      !isPhoneLookdownSafe &&
      ((isEyesClosed && state.smoothedTilt >= headTiltFaintLim) ||
        severeBodySlump);

    if (faintConditionMet) {
      state.faintSustainedSec = Math.min(10, state.faintSustainedSec + dtSec);
    } else {
      state.faintSustainedSec = Math.max(0, state.faintSustainedSec - dtSec * 1.5);
    }

    const painConditionMet =
      state.smoothedPain >= painThresholdLim || chestClutchDetected;

    if (painConditionMet) {
      state.painSustainedSec = Math.min(10, state.painSustainedSec + dtSec);
    } else {
      state.painSustainedSec = Math.max(0, state.painSustainedSec - dtSec * 1.4);
    }

    const ear = Number(state.smoothedEar.toFixed(2));
    const headTiltDeg = Number(state.smoothedTilt.toFixed(1));
    const painScore = Math.round(state.smoothedPain);
    const eyesClosedSec = Number(state.eyesClosedSec.toFixed(1));

    let status: SeatStatus = "SAFE";
    let alertLevel: AlertLevel = "GREEN";
    let postureContext: PostureContext = isPhoneLookdownSafe ? "LOOKING_DOWN_PHONE" : "NORMAL";
    let progressRatio = 0;
    let aiTriageNote = isPhoneLookdownSafe
      ? `Phone-Lookdown Guard Active: Downward pitch detected while eyes remain blinking (EAR ${ear.toFixed(2)}). False alarm suppressed.`
      : `Baseline conscious: EAR ${ear.toFixed(2)}, head tilt ${headTiltDeg.toFixed(1)}°, pain index ${painScore}%.`;

    if (state.faintSustainedSec >= CLINICAL_THRESHOLDS.FAINT_SUSTAINED_SEC) {
      status = "CRITICAL_FAINT";
      alertLevel = "RED";
      postureContext = "SLUMPED";
      progressRatio = 1;
      aiTriageNote = severeBodySlump
        ? `CODE BLUE — Acute torso slump (index ${slumpRatio.toFixed(2)}) with tilt ${headTiltDeg.toFixed(1)}° & EAR ${ear.toFixed(2)}. Rush nurse immediately.`
        : `CODE BLUE — Syncope tilt (${headTiltDeg.toFixed(1)}° ≥ ${headTiltFaintLim}°) + sustained eye closure (EAR ${ear.toFixed(2)}) for ≥2.0s. Immediate medical response required.`;
    } else if (state.painSustainedSec >= CLINICAL_THRESHOLDS.PAIN_SUSTAINED_SEC) {
      status = "PAIN_DISTRESS";
      alertLevel = "ORANGE";
      postureContext = chestClutchDetected ? "CLUTCHING" : "NORMAL";
      progressRatio = 1;
      aiTriageNote = chestClutchDetected
        ? `ACUTE PAIN — Facial grimace (${painScore}%) + chest/head clutching sustained ≥2.0s. Prioritize immediate nurse & cardiac evaluation.`
        : `ACUTE PAIN — Sustained facial grimace (${painScore}% ≥ ${painThresholdLim}%) detected across brow, nose-sneer, and mouth vectors.`;
    } else if (
      !isPhoneLookdownSafe &&
      eyesClosedSec >= activeSleepLimit &&
      headTiltDeg < headTiltFaintLim
    ) {
      status = "SLEEPING_WARNING";
      alertLevel = "YELLOW";
      progressRatio = 1;
      aiTriageNote = `SLEEPING CHECK-IN — Eyes closed ${eyesClosedSec.toFixed(0)}s (≥ ${activeSleepLimit}s ${timeWarpMode === "JUDGE_5S" ? "Judge 5s" : "Real 5m"} threshold) with upright posture (${headTiltDeg.toFixed(1)}°). Verify responsiveness.`;
    } else if (!isPhoneLookdownSafe) {
      const faintProg = state.faintSustainedSec / CLINICAL_THRESHOLDS.FAINT_SUSTAINED_SEC;
      const painProg = state.painSustainedSec / CLINICAL_THRESHOLDS.PAIN_SUSTAINED_SEC;
      const sleepProg =
        isEyesClosed && headTiltDeg < headTiltFaintLim
          ? Math.min(0.99, state.eyesClosedSec / activeSleepLimit)
          : 0;
      progressRatio = Number(Math.min(1, Math.max(faintProg, painProg, sleepProg)).toFixed(2));
    }

    return {
      detected: true,
      status,
      alertLevel,
      postureContext,
      ear,
      headTiltDeg,
      painScore,
      eyesClosedSec,
      activeSleepLimitSec: activeSleepLimit,
      timeWarpMode,
      chestClutchDetected,
      luminancePct,
      lowLightWarning: luminancePct < CLINICAL_THRESHOLDS.LOW_LIGHT_PCT,
      progressRatio,
      aiTriageNote,
      visualMeta: {
        isEyesClosed,
        severeBodySlump,
        isPhoneLookdownSafe,
        hasFaceBlendshapes: (faceResult?.faceBlendshapes?.[0]?.categories?.length ?? 0) > 0,
        hasValidEyeLandmarks: Boolean(leftOuterEye && rightOuterEye),
        faintSustainedSec: state.faintSustainedSec,
        painSustainedSec: state.painSustainedSec,
        shoulderMid,
        chestAnchor,
        headAnchor,
        activeClutchWrists,
        noseTip,
      },
    };
  }

  return { analyzeFrame, reset };
}
