import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { ClinicalAnalysisResult, ClinicalThresholdsOverride } from "./clinicalAnalyzer";
import type { AlertLevel, SeatState, TimeWarpMode } from "./types";

/**
 * AegisMed WaitingGuard — Bright Clinical MedTech 60 FPS Canvas 2D HUD Renderer.
 * Zero React re-renders. Draws crisp corner brackets, eye mesh loops, posture tilt angle vectors,
 * chest-clutch indicator rings, ambient light meter, animated alert countdown bars,
 * and Bright Clinical Blueprint Zero-Video Privacy Wireframe mode.
 */

const LEFT_EYE_RING = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const RIGHT_EYE_RING = [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382];

const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const LIPS_OUTER_INDICES = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const LEFT_BROW_INDICES = [70, 63, 105, 66, 107];
const RIGHT_BROW_INDICES = [300, 293, 334, 296, 336];

const UPPER_POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
];

const CLINICAL_PALETTE: Record<
  AlertLevel,
  { primary: string; soft: string; pillBg: string; label: string }
> = {
  GREEN: {
    primary: "#059669",
    soft: "rgba(5, 150, 105, 0.14)",
    pillBg: "rgba(6, 78, 59, 0.92)",
    label: "SAFE • CONSCIOUS NOMINAL",
  },
  YELLOW: {
    primary: "#D97706",
    soft: "rgba(217, 119, 6, 0.16)",
    pillBg: "rgba(120, 53, 15, 0.94)",
    label: "AMBER • SLEEPING CHECK-IN",
  },
  ORANGE: {
    primary: "#EA580C",
    soft: "rgba(234, 88, 12, 0.18)",
    pillBg: "rgba(124, 45, 18, 0.94)",
    label: "PRIORITY • ACUTE PAIN DISTRESS",
  },
  RED: {
    primary: "#E11D48",
    soft: "rgba(225, 29, 72, 0.20)",
    pillBg: "rgba(136, 19, 55, 0.95)",
    label: "CODE BLUE • SYNCOPE / FAINT",
  },
  VIOLET: {
    primary: "#7C3AED",
    soft: "rgba(124, 58, 237, 0.18)",
    pillBg: "rgba(76, 29, 149, 0.94)",
    label: "DISPATCHED • NURSE EN ROUTE",
  },
};

function createCoordinateProjector({
  canvasW,
  canvasH,
  videoW,
  videoH,
  mirrored,
}: {
  canvasW: number;
  canvasH: number;
  videoW: number;
  videoH: number;
  mirrored: boolean;
}) {
  const vw = videoW > 0 ? videoW : canvasW;
  const vh = videoH > 0 ? videoH : canvasH;
  const scale = Math.max(canvasW / vw, canvasH / vh);
  const renderedW = vw * scale;
  const renderedH = vh * scale;
  const offsetX = (canvasW - renderedW) * 0.5;
  const offsetY = (canvasH - renderedH) * 0.5;

  return function project(lm: { x: number; y: number } | undefined | null) {
    if (!lm) return null;
    const normX = mirrored ? 1 - lm.x : lm.x;
    return {
      x: offsetX + normX * renderedW,
      y: offsetY + lm.y * renderedH,
    };
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawClinicalBlueprintGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  nowMs: number,
  accentColor: string,
) {
  ctx.save();
  ctx.fillStyle = "#EFF6FC";
  ctx.fillRect(0, 0, width, height);

  const rad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.46,
    width * 0.05,
    width * 0.5,
    height * 0.5,
    width * 0.72,
  );
  rad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
  rad.addColorStop(1, "rgba(226, 238, 249, 0.95)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
  ctx.lineWidth = 1;
  const step = 30;
  ctx.beginPath();
  for (let x = 0; x <= width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y <= height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Subtle clean clinical scan bar
  const scanY = ((nowMs * 0.06) % (height + 80)) - 40;
  const grad = ctx.createLinearGradient(0, scanY - 22, 0, scanY + 4);
  grad.addColorStop(0, "rgba(2, 132, 199, 0)");
  grad.addColorStop(0.85, "rgba(2, 132, 199, 0.08)");
  grad.addColorStop(1, accentColor);
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = grad;
  ctx.fillRect(0, scanY - 22, width, 26);
  ctx.restore();
}

function drawPath(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  indices: number[],
  project: (lm: NormalizedLandmark | undefined) => { x: number; y: number } | null,
  closed = false,
) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i < indices.length; i += 1) {
    const pt = project(landmarks[indices[i]]);
    if (!pt) continue;
    if (!started) {
      ctx.moveTo(pt.x, pt.y);
      started = true;
    } else {
      ctx.lineTo(pt.x, pt.y);
    }
  }
  if (closed && started) ctx.closePath();
  ctx.stroke();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  cornerLen = 20,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(x, y + cornerLen);
  ctx.lineTo(x, y);
  ctx.lineTo(x + cornerLen, y);
  ctx.moveTo(x + w - cornerLen, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + cornerLen);
  ctx.moveTo(x + w, y + h - cornerLen);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - cornerLen, y + h);
  ctx.moveTo(x + cornerLen, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - cornerLen);
  ctx.stroke();
  ctx.restore();
}

function drawTopRightTelemetry(
  ctx: CanvasRenderingContext2D,
  width: number,
  {
    fps,
    analysis,
    privacyMode,
    seatId,
    timeWarpMode = "JUDGE_5S",
    thresholds,
  }: {
    fps: number;
    analysis?: Partial<ClinicalAnalysisResult> | null;
    privacyMode: boolean;
    seatId: string;
    timeWarpMode?: TimeWarpMode;
    thresholds?: ClinicalThresholdsOverride;
  },
) {
  const earLim = thresholds?.earClosedThreshold ?? 0.18;
  const tiltLim = thresholds?.headTiltFaintDeg ?? 28;
  const painLim = thresholds?.painThreshold ?? 62;
  const sleepLim =
    analysis?.activeSleepLimitSec ??
    (timeWarpMode === "JUDGE_5S"
      ? (thresholds?.sleepJudgeSec ?? 5)
      : (thresholds?.sleepRealSec ?? 300));
  const timerLabel = timeWarpMode === "JUDGE_5S" ? `JUDGE ${sleepLim}s` : `REAL ${Math.round(sleepLim / 60)}m`;

  const panelW = 216;
  const panelH = privacyMode ? 154 : 136;
  const x = width - panelW - 14;
  const y = 14;
  const palette = CLINICAL_PALETTE[analysis?.alertLevel ?? "GREEN"] ?? CLINICAL_PALETTE.GREEN;

  ctx.save();
  drawRoundedRect(ctx, x, y, panelW, panelH, 11);
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = "#0369A1";
  ctx.fillText(`SEAT ${seatId} • BIOMETRICS`, x + 11, y + 19);

  ctx.fillStyle = "#059669";
  ctx.textAlign = "right";
  ctx.fillText(`${Math.round(fps || 0)} FPS`, x + panelW - 11, y + 19);
  ctx.textAlign = "left";

  ctx.strokeStyle = "#E2E8F0";
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 26);
  ctx.lineTo(x + panelW - 10, y + 26);
  ctx.stroke();

  const detected = Boolean(analysis?.detected);
  const earVal = detected ? Number(analysis?.ear ?? 0).toFixed(2) : "--";
  const tiltVal = detected ? `${Number(analysis?.headTiltDeg ?? 0).toFixed(1)}°` : "--";
  const painVal = detected ? `${Math.round(analysis?.painScore ?? 0)}%` : "--";
  const closedSec = Number(analysis?.eyesClosedSec ?? 0);
  const timerVal = detected ? `${closedSec.toFixed(1)}s / ${sleepLim}s` : timerLabel;
  const lumPct = Math.round(analysis?.luminancePct ?? 74);

  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillStyle = "#64748B";
  ctx.fillText("EAR", x + 11, y + 45);
  ctx.fillText("TILT", x + 11, y + 63);
  ctx.fillText("PAIN", x + 11, y + 81);
  ctx.fillText("TIMER", x + 11, y + 99);
  ctx.fillText("LIGHT", x + 11, y + 117);

  ctx.textAlign = "right";
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = detected && (analysis?.ear ?? 1) < earLim ? "#D97706" : "#0369A1";
  ctx.fillText(earVal, x + panelW - 11, y + 45);

  ctx.fillStyle = detected && (analysis?.headTiltDeg ?? 0) >= tiltLim ? "#E11D48" : "#0F172A";
  ctx.fillText(tiltVal, x + panelW - 11, y + 63);

  ctx.fillStyle = detected && (analysis?.painScore ?? 0) >= painLim ? "#EA580C" : palette.primary;
  ctx.fillText(painVal, x + panelW - 11, y + 81);

  ctx.fillStyle = closedSec >= sleepLim ? "#D97706" : timeWarpMode === "JUDGE_5S" ? "#B45309" : "#0369A1";
  ctx.fillText(timerVal, x + panelW - 11, y + 99);

  ctx.fillStyle = lumPct < 30 ? "#D97706" : "#059669";
  ctx.fillText(`${lumPct}%`, x + panelW - 11, y + 117);
  ctx.textAlign = "left";

  if (privacyMode) {
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = "#059669";
    ctx.fillText(`● ZERO-VIDEO • ${timerLabel}`, x + 11, y + 139);
  }
  ctx.restore();
}

function drawLowLightBanner(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  luminancePct?: number,
) {
  if (typeof luminancePct !== "number" || luminancePct >= 30) return;
  const text = `LOW AMBIENT LIGHT (${Math.round(luminancePct)}% < 30%) — IR ASSIST ACTIVE`;
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  const tw = ctx.measureText(text).width;
  const bw = Math.min(width - 24, tw + 24);
  const bx = Math.max(12, width - bw - 12);
  const by = height - 38;
  drawRoundedRect(ctx, bx, by, bw, 26, 8);
  ctx.fillStyle = "rgba(255, 251, 235, 0.96)";
  ctx.fill();
  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#92400E";
  ctx.textAlign = "left";
  ctx.fillText(text, bx + 12, by + 16.5);
  ctx.restore();
}

function drawScanningReticle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  nowMs: number,
) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.0045);
  const r = 56 + pulse * 6;

  ctx.save();
  ctx.strokeStyle = `rgba(2, 132, 199, ${0.45 + pulse * 0.3})`;
  ctx.lineWidth = 1.8;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((nowMs * 0.0007) % (Math.PI * 2));
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(cx - 22, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.moveTo(cx + 8, cy);
  ctx.lineTo(cx + 22, cy);
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx, cy - 8);
  ctx.moveTo(cx, cy + 8);
  ctx.lineTo(cx, cy + 22);
  ctx.stroke();

  const text = "SCANNING WAITING ROOM — NO PATIENT DETECTED";
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  const pillW = ctx.measureText(text).width + 28;
  const px = cx - pillW * 0.5;
  const py = cy + r + 18;
  drawRoundedRect(ctx, px, py, pillW, 28, 999);
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "#0369A1";
  ctx.textAlign = "center";
  ctx.fillText(text, cx, py + 18);
  ctx.restore();
}

export function renderVisionHud(
  ctx: CanvasRenderingContext2D,
  {
    width,
    height,
    videoWidth,
    videoHeight,
    faceLandmarks,
    poseLandmarks,
    analysis,
    privacyMode = false,
    mirrored = true,
    fps = 60,
    seatId = "A4",
    timeWarpMode = "JUDGE_5S",
    thresholds,
    nowMs = performance.now(),
  }: {
    width: number;
    height: number;
    videoWidth: number;
    videoHeight: number;
    faceLandmarks: NormalizedLandmark[] | null;
    poseLandmarks: NormalizedLandmark[] | null;
    analysis: ClinicalAnalysisResult | null;
    privacyMode?: boolean;
    mirrored?: boolean;
    fps?: number;
    seatId?: string;
    timeWarpMode?: TimeWarpMode;
    thresholds?: ClinicalThresholdsOverride;
    nowMs?: number;
  },
) {
  if (!ctx || width <= 0 || height <= 0) return;
  ctx.clearRect(0, 0, width, height);

  const palette = CLINICAL_PALETTE[analysis?.alertLevel ?? "GREEN"] ?? CLINICAL_PALETTE.GREEN;

  if (privacyMode) {
    drawClinicalBlueprintGrid(ctx, width, height, nowMs, palette.primary);
  }

  // Clear Code Blue alert frame when CRITICAL_FAINT fires
  if (analysis?.status === "CRITICAL_FAINT") {
    const strobe = 0.35 + 0.35 * Math.abs(Math.sin(nowMs * 0.008));
    ctx.save();
    ctx.strokeStyle = `rgba(225, 29, 72, ${0.45 + strobe})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, width - 5, height - 5);
    ctx.restore();
  }

  const project = createCoordinateProjector({
    canvasW: width,
    canvasH: height,
    videoW: videoWidth,
    videoH: videoHeight,
    mirrored,
  });

  // Upper-body pose skeleton + posture angle line
  if (poseLandmarks) {
    ctx.save();
    ctx.strokeStyle = privacyMode ? "rgba(2, 132, 199, 0.8)" : "rgba(14, 165, 233, 0.72)";
    ctx.lineWidth = privacyMode ? 2.4 : 2.0;

    for (const [aIdx, bIdx] of UPPER_POSE_CONNECTIONS) {
      const a = poseLandmarks[aIdx];
      const b = poseLandmarks[bIdx];
      if (!a || !b) continue;
      if ((a.visibility ?? 1) < 0.25 || (b.visibility ?? 1) < 0.25) continue;
      const pa = project(a);
      const pb = project(b);
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    const lShoulder = poseLandmarks[11];
    const rShoulder = poseLandmarks[12];
    if (lShoulder && rShoulder && (lShoulder.visibility ?? 1) > 0.3 && (rShoulder.visibility ?? 1) > 0.3) {
      const pL = project(lShoulder);
      const pR = project(rShoulder);
      if (pL && pR) {
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const pt of [pL, pR]) {
          ctx.fillStyle = palette.primary;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        const noseLm = faceLandmarks?.[1] || poseLandmarks[0];
        const pNose = project(noseLm);
        if (pNose) {
          const midX = (pL.x + pR.x) * 0.5;
          const midY = (pL.y + pR.y) * 0.5;
          const tiltLim = thresholds?.headTiltFaintDeg ?? 28;
          ctx.strokeStyle = (analysis?.headTiltDeg ?? 0) >= tiltLim ? "#E11D48" : "#0284C7";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(midX, midY);
          ctx.lineTo(pNose.x, pNose.y);
          ctx.stroke();

          const labelX = (midX + pNose.x) * 0.5 + 10;
          const labelY = (midY + pNose.y) * 0.5;
          const tiltLabel = `TILT ${(analysis?.headTiltDeg ?? 0).toFixed(1)}°`;
          ctx.font = '700 10px "JetBrains Mono", monospace';
          const tw = ctx.measureText(tiltLabel).width + 14;
          drawRoundedRect(ctx, labelX, labelY - 10, tw, 20, 6);
          ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
          ctx.fill();
          ctx.strokeStyle = (analysis?.headTiltDeg ?? 0) >= tiltLim ? "#E11D48" : "#0284C7";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = (analysis?.headTiltDeg ?? 0) >= tiltLim ? "#BE123C" : "#0369A1";
          ctx.fillText(tiltLabel, labelX + 7, labelY + 3.5);
        }
      }
    }

    if (analysis?.chestClutchDetected && analysis.visualMeta?.activeClutchWrists?.length) {
      const pulse = 0.55 + 0.45 * Math.sin(nowMs * 0.015);
      for (const item of analysis.visualMeta.activeClutchWrists) {
        const pWrist = project(item.wrist);
        const pTarget = project(item.target);
        if (!pWrist || !pTarget) continue;
        ctx.strokeStyle = `rgba(234, 88, 12, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(pWrist.x, pWrist.y);
        ctx.lineTo(pTarget.x, pTarget.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(pTarget.x, pTarget.y, 12 + pulse * 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Face brackets, eye loops, and countdown bar
  if (faceLandmarks && analysis?.detected) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < faceLandmarks.length; i += 1) {
      const p = project(faceLandmarks[i]);
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const pad = 16;
    const bx = Math.max(8, minX - pad);
    const by = Math.max(44, minY - pad);
    const bw = Math.min(width - bx - 8, maxX - minX + pad * 2);
    const bh = Math.min(height - by - 8, maxY - minY + pad * 2);

    ctx.save();
    ctx.fillStyle = palette.soft.replace(/0\.\d+\)/, "0.06)");
    ctx.fillRect(bx, by, bw, bh);
    ctx.restore();

    drawCornerBrackets(ctx, bx, by, bw, bh, palette.primary, Math.min(22, bw * 0.22));

    ctx.save();
    if (privacyMode) {
      ctx.strokeStyle = "rgba(2, 132, 199, 0.85)";
      ctx.lineWidth = 1.8;
      drawPath(ctx, faceLandmarks, FACE_OVAL_INDICES, project, true);

      ctx.strokeStyle = "rgba(124, 58, 237, 0.78)";
      ctx.lineWidth = 1.5;
      drawPath(ctx, faceLandmarks, LEFT_BROW_INDICES, project, false);
      drawPath(ctx, faceLandmarks, RIGHT_BROW_INDICES, project, false);
      drawPath(ctx, faceLandmarks, LIPS_OUTER_INDICES, project, true);
    }

    const eyeColor = analysis.visualMeta?.isEyesClosed ? "#D97706" : palette.primary;
    ctx.strokeStyle = eyeColor;
    ctx.lineWidth = privacyMode ? 2.3 : 2.0;
    drawPath(ctx, faceLandmarks, LEFT_EYE_RING, project, true);
    drawPath(ctx, faceLandmarks, RIGHT_EYE_RING, project, true);
    ctx.restore();

    // Status pill & animated countdown bar
    ctx.save();
    const isPhoneFilter =
      analysis.postureContext === "LOOKING_DOWN_PHONE" && analysis.status === "SAFE";
    const pillText = isPhoneFilter
      ? "SAFE • PHONE LOOKDOWN GUARD ACTIVE"
      : palette.label;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    const pillW = Math.max(bw, ctx.measureText(pillText).width + 24);
    const pillH = 23;
    const pillX = Math.max(8, Math.min(width - pillW - 8, bx + (bw - pillW) * 0.5));
    const pillY = Math.max(10, by - pillH - 10);

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
    ctx.fillStyle = isPhoneFilter ? "rgba(3, 105, 161, 0.94)" : palette.pillBg;
    ctx.fill();
    ctx.strokeStyle = isPhoneFilter ? "#38BDF8" : palette.primary;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.fillText(pillText, pillX + pillW * 0.5, pillY + 15);

    if (analysis.progressRatio > 0.01) {
      const barY = pillY + pillH + 4;
      drawRoundedRect(ctx, pillX, barY, pillW, 4.5, 2);
      ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
      ctx.fill();

      const fillW = Math.max(4, pillW * Math.min(1, analysis.progressRatio));
      drawRoundedRect(ctx, pillX, barY, fillW, 4.5, 2);
      ctx.fillStyle = analysis.alertLevel === "GREEN" ? "#D97706" : palette.primary;
      ctx.fill();
    }
    ctx.restore();
  } else {
    drawScanningReticle(ctx, width, height, nowMs);
  }

  drawTopRightTelemetry(ctx, width, {
    fps,
    analysis,
    privacyMode,
    seatId,
    timeWarpMode,
    thresholds,
  });
  drawLowLightBanner(ctx, width, height, analysis?.luminancePct);
}

/**
 * Renders a crisp bright clinical blueprint biometric wireframe for the selected seat
 * when no raw camera feed is active or during synthetic clinical CCTV testing.
 */
export function renderSeatWireframeHud(
  ctx: CanvasRenderingContext2D,
  {
    width,
    height,
    seat,
    timeWarpMode = "JUDGE_5S",
    thresholds,
    nowMs = performance.now(),
  }: {
    width: number;
    height: number;
    seat: SeatState;
    timeWarpMode?: TimeWarpMode;
    thresholds?: ClinicalThresholdsOverride;
    nowMs?: number;
  },
) {
  if (!ctx || width <= 0 || height <= 0) return;
  const palette = CLINICAL_PALETTE[seat.alertLevel] ?? CLINICAL_PALETTE.GREEN;
  drawClinicalBlueprintGrid(ctx, width, height, nowMs, palette.primary);

  if (seat.status === "EMPTY") {
    drawScanningReticle(ctx, width, height, nowMs);
    drawTopRightTelemetry(ctx, width, {
      fps: 60,
      analysis: { detected: false, alertLevel: "GREEN", luminancePct: 74 },
      privacyMode: true,
      seatId: seat.id,
      timeWarpMode,
      thresholds,
    });
    return;
  }

  const m = seat.metrics;
  const cx = width * 0.5;
  const cy = height * 0.45;
  const tiltRad = ((m.headTiltDeg || 0) * Math.PI) / 180;
  const breathe = Math.sin(nowMs * 0.0026) * 3;
  const shY = cy + 92 + breathe;
  const shHalf = 96;

  ctx.save();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.moveTo(cx - shHalf, shY);
  ctx.lineTo(cx + shHalf, shY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = "rgba(2, 132, 199, 0.72)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - shHalf, shY);
  ctx.lineTo(cx - shHalf + 18, height - 10);
  ctx.moveTo(cx + shHalf, shY);
  ctx.lineTo(cx + shHalf - 18, height - 10);
  ctx.stroke();

  const neckLen = 78;
  const headX = cx + Math.sin(tiltRad) * neckLen * 0.85;
  const headY = shY - Math.cos(tiltRad) * neckLen;

  ctx.strokeStyle = m.headTiltDeg >= 28 ? "#E11D48" : "#0284C7";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx, shY);
  ctx.lineTo(headX, headY);
  ctx.stroke();

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(tiltRad);
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  ctx.strokeStyle = "#0284C7";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const eyeOpenH = Math.max(1.5, Math.min(11, (m.ear / 0.32) * 9.5));
  const eyeColor = m.ear < 0.18 ? "#D97706" : palette.primary;
  ctx.strokeStyle = eyeColor;
  ctx.lineWidth = 2.3;
  for (const ex of [-17, 17]) {
    ctx.beginPath();
    ctx.ellipse(ex, -8, 11, eyeOpenH, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const grimace = (m.painScore || 0) / 100;
  ctx.strokeStyle = grimace >= 0.62 ? "#EA580C" : "#6D28D9";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 22);
  ctx.quadraticCurveTo(0, 22 - grimace * 14 + 4, 14, 22);
  ctx.stroke();
  ctx.restore();

  if (m.chestClutchDetected) {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.014);
    const chestY = shY + 34;
    ctx.strokeStyle = `rgba(234, 88, 12, ${0.75 + pulse * 0.25})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - 72, shY + 56);
    ctx.lineTo(cx, chestY);
    ctx.moveTo(cx + 72, shY + 56);
    ctx.lineTo(cx, chestY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, chestY, 12 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bw = 136;
  const bh = 152;
  const bx = headX - bw * 0.5;
  const by = headY - bh * 0.5;
  drawCornerBrackets(ctx, bx, by, bw, bh, palette.primary, 20);

  const pillW = 216;
  const pillH = 23;
  const pillX = headX - pillW * 0.5;
  const pillY = Math.max(12, by - 32);
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.fillText(palette.label, headX, pillY + 15);
  ctx.textAlign = "left";

  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = "#0369A1";
  ctx.fillText(`ZERO-VIDEO BIOMETRIC WIREFRAME • ${seat.label} (${seat.patientCode})`, 14, height - 14);
  ctx.restore();

  drawTopRightTelemetry(ctx, width, {
    fps: 60,
    analysis: {
      detected: true,
      ear: m.ear,
      headTiltDeg: m.headTiltDeg,
      painScore: m.painScore,
      eyesClosedSec: m.eyesClosedSec,
      luminancePct: m.luminancePct,
      alertLevel: seat.alertLevel,
    },
    privacyMode: true,
    seatId: seat.id,
    timeWarpMode,
    thresholds,
  });
}
