import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

export interface DerivedMinimalPoseAngles {
  signedHeadRollDeg?: number;
  signedHeadPitchDeg?: number;
}

/**
 * Immediately derives minimal signed head roll & pitch angles from already-computed
 * MediaPipe FaceLandmarker landmarks, discarding the raw landmark array without storing coordinates.
 */
export function deriveMinimalPoseAngles(
  faceLandmarks: NormalizedLandmark[] | null | undefined,
  aspectRatio = 16 / 9,
): DerivedMinimalPoseAngles {
  if (!faceLandmarks || faceLandmarks.length < 455) return {};

  const leftOuterEye = faceLandmarks[33];
  const rightOuterEye = faceLandmarks[263];
  const noseTip = faceLandmarks[1];
  const leftTragus = faceLandmarks[234];
  const rightTragus = faceLandmarks[454];

  const out: DerivedMinimalPoseAngles = {};

  if (leftOuterEye && rightOuterEye) {
    const dx = (rightOuterEye.x - leftOuterEye.x) * aspectRatio;
    const dy = rightOuterEye.y - leftOuterEye.y;
    if (Math.abs(dx) > 1e-4) {
      const rollDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      out.signedHeadRollDeg = Number(Math.max(-55, Math.min(55, rollDeg)).toFixed(1));
    }

    if (noseTip) {
      const eyeSpan = Math.max(0.04, Math.hypot(dx, dy));
      const eyeMidY = (leftOuterEye.y + rightOuterEye.y) * 0.5;
      const tragusMidY =
        leftTragus && rightTragus ? (leftTragus.y + rightTragus.y) * 0.5 : eyeMidY + eyeSpan * 0.15;
      const noseDrop = (noseTip.y - tragusMidY) / eyeSpan;
      // Approximate downward pitch in degrees relative to neutral seated gaze
      const pitchDeg = (noseDrop - 0.12) * 52;
      out.signedHeadPitchDeg = Number(Math.max(-25, Math.min(50, pitchDeg)).toFixed(1));
    }
  }

  return out;
}
