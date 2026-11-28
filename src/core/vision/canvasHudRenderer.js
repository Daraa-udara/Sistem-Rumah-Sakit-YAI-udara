/**
 * Waiting Guard — 60 FPS Tactical Medical HUD Canvas 2D Renderer
 * Draws real-time biometric wireframes, Zero-Video Privacy Mode grid,
 * corner targeting brackets, posture vectors, chest-clutch pulsing vectors,
 * and floating clinical telemetry directly onto an HTML5 <canvas>.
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

const UPPER_POSE_CONNECTIONS = [
  [11, 12], // shoulders
  [11, 13],
  [13, 15], // left arm
  [12, 14],
  [14, 16], // right arm
  [11, 23],
  [12, 24],
  [23, 24], // torso
];

const STATUS_PALETTE = {
  GREEN: {
    primary: '#10B981',
    soft: 'rgba(16, 185, 129, 0.22)',
    pillBg: 'rgba(6, 78, 59, 0.85)',
    label: 'SAFE • NOMINAL',
  },
  YELLOW: {
    primary: '#F59E0B',
    soft: 'rgba(245, 158, 11, 0.25)',
    pillBg: 'rgba(120, 53, 15, 0.88)',
    label: 'YELLOW • SLEEPING CHECK-IN',
  },
  ORANGE: {
    primary: '#F97316',
    soft: 'rgba(249, 115, 22, 0.28)',
    pillBg: 'rgba(124, 45, 18, 0.90)',
    label: 'ORANGE • PAIN / DISTRESS',
  },
  RED: {
    primary: '#F43F5E',
    soft: 'rgba(244, 63, 94, 0.30)',
    pillBg: 'rgba(136, 19, 55, 0.92)',
    label: 'RED • CODE BLUE FAINT',
  },
  CYAN: {
    primary: '#06B6D4',
    soft: 'rgba(6, 182, 212, 0.25)',
    pillBg: 'rgba(22, 78, 99, 0.88)',
    label: 'CYAN • TEAM DISPATCHED',
  },
};

function createCoordinateProjector({ canvasW, canvasH, videoW, videoH, mirrored }) {
  // Exact CSS object-cover projection so landmarks align pixel-perfectly on any aspect ratio
  const vw = videoW > 0 ? videoW : canvasW;
  const vh = videoH > 0 ? videoH : canvasH;
  const scale = Math.max(canvasW / vw, canvasH / vh);
  const renderedW = vw * scale;
  const renderedH = vh * scale;
  const offsetX = (canvasW - renderedW) * 0.5;
  const offsetY = (canvasH - renderedH) * 0.5;

  return function project(lm) {
    if (!lm) return null;
    const normX = mirrored ? 1 - lm.x : lm.x;
    return {
      x: offsetX + normX * renderedW,
      y: offsetY + lm.y * renderedH,
    };
  };
}

function drawPrivacyGrid(ctx, width, height, nowMs) {
  ctx.save();
  ctx.fillStyle = '#060A12';
  ctx.fillRect(0, 0, width, height);

  // Subtle cyan/emerald radial vignette
  const rad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    width * 0.06,
    width * 0.5,
    height * 0.5,
    width * 0.65
  );
  rad.addColorStop(0, 'rgba(6, 182, 212, 0.11)');
  rad.addColorStop(1, 'rgba(6, 10, 18, 0.95)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);

  // Fine tactical grid
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
  ctx.lineWidth = 1;
  const step = 32;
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

  // Animated horizontal laser scanline
  const scanY = ((nowMs * 0.08) % (height + 80)) - 40;
  const grad = ctx.createLinearGradient(0, scanY - 24, 0, scanY + 6);
  grad.addColorStop(0, 'rgba(6, 182, 212, 0)');
  grad.addColorStop(0.8, 'rgba(6, 182, 212, 0.12)');
  grad.addColorStop(1, 'rgba(6, 182, 212, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, scanY - 24, width, 30);

  ctx.restore();
}

function drawPath(ctx, landmarks, indices, project, closed = false) {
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

function drawCornerBrackets(ctx, x, y, w, h, color, cornerLen = 18) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;

  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + cornerLen);
  ctx.lineTo(x, y);
  ctx.lineTo(x + cornerLen, y);
  // Top-right
  ctx.moveTo(x + w - cornerLen, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + cornerLen);
  // Bottom-right
  ctx.moveTo(x + w, y + h - cornerLen);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - cornerLen, y + h);
  // Bottom-left
  ctx.moveTo(x + cornerLen, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - cornerLen);
  ctx.stroke();

  ctx.restore();
}

function drawRoundedRect(ctx, x, y, w, h, r) {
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

function drawTopRightTelemetry(ctx, width, { fps, analysis, privacyMode, seatId }) {
  const panelW = 198;
  const panelH = privacyMode ? 132 : 114;
  const x = width - panelW - 14;
  const y = 14;

  ctx.save();
  drawRoundedRect(ctx, x, y, panelW, panelH, 10);
  ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const palette = STATUS_PALETTE[analysis?.alertLevel] || STATUS_PALETTE.GREEN;

  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#06B6D4';
  ctx.fillText(`NODE ${seatId || 'A4'} • LIVE HUD`, x + 11, y + 18);

  ctx.fillStyle = '#10B981';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(fps || 0)} FPS`, x + panelW - 11, y + 18);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.6)';
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 25);
  ctx.lineTo(x + panelW - 10, y + 25);
  ctx.stroke();

  const earVal = analysis?.detected ? analysis.ear.toFixed(2) : '--';
  const tiltVal = analysis?.detected ? `${analysis.headTiltDeg.toFixed(1)}°` : '--';
  const painVal = analysis?.detected ? `${analysis.painScore}%` : '--';
  const lumPct = Math.round(analysis?.luminancePct ?? 72);
  const lightVal = `${lumPct}%`;

  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('EAR', x + 11, y + 43);
  ctx.fillText('TILT', x + 11, y + 60);
  ctx.fillText('PAIN', x + 11, y + 77);
  ctx.fillText('LIGHT', x + 11, y + 94);

  ctx.textAlign = 'right';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = analysis?.ear < 0.18 && analysis?.detected ? '#F59E0B' : '#22D3EE';
  ctx.fillText(earVal, x + panelW - 11, y + 43);

  ctx.fillStyle = analysis?.headTiltDeg >= 28 && analysis?.detected ? '#F43F5E' : '#F8FAFC';
  ctx.fillText(tiltVal, x + panelW - 11, y + 60);

  ctx.fillStyle = analysis?.painScore >= 62 && analysis?.detected ? '#F97316' : palette.primary;
  ctx.fillText(painVal, x + panelW - 11, y + 77);

  ctx.fillStyle = lumPct < 30 ? '#F59E0B' : '#34D399';
  ctx.fillText(lightVal, x + panelW - 11, y + 94);
  ctx.textAlign = 'left';

  if (privacyMode) {
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#34D399';
    ctx.fillText('● ZERO-VIDEO WIREFRAME', x + 11, y + 117);
  }

  ctx.restore();
}

function drawLowLightBanner(ctx, width, luminancePct) {
  if (typeof luminancePct !== 'number' || luminancePct >= 30) return;

  const text = `⚠️ LOW LIGHT (${Math.round(luminancePct)}% < 30%) — IR / NIGHT VISION RECOMMENDED`;
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  const tw = ctx.measureText(text).width;
  const bw = Math.min(width - 24, tw + 28);
  const bh = 26;
  const bx = (width - bw) * 0.5;
  const by = 14;

  drawRoundedRect(ctx, bx, by, bw, bh, 8);
  ctx.fillStyle = 'rgba(120, 53, 15, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.textAlign = 'center';
  ctx.fillText(text, width * 0.5, by + 16.5);
  ctx.restore();
}

function drawScanningReticle(ctx, width, height, nowMs) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.004);
  const r = 54 + pulse * 8;

  ctx.save();
  ctx.strokeStyle = `rgba(6, 182, 212, ${0.45 + pulse * 0.35})`;
  ctx.lineWidth = 1.6;

  // Rotating dashed outer ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((nowMs * 0.0006) % (Math.PI * 2));
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inner crosshair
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

  // Pill label
  const text = 'SCANNING WAITING ROOM — NO PATIENT DETECTED';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  const textW = ctx.measureText(text).width;
  const pillW = textW + 28;
  const pillH = 28;
  const px = cx - pillW * 0.5;
  const py = cy + r + 18;

  drawRoundedRect(ctx, px, py, pillW, pillH, 999);
  ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#67E8F9';
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, py + 18);

  ctx.restore();
}

/**
 * Primary 60 FPS HUD renderer for live webcam or uploaded CCTV video.
 */
export function renderVisionHud(
  ctx,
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
    seatId = 'A4',
    nowMs = performance.now(),
  }
) {
  if (!ctx || width <= 0 || height <= 0) return;

  ctx.clearRect(0, 0, width, height);

  if (privacyMode) {
    drawPrivacyGrid(ctx, width, height, nowMs);
  }

  const project = createCoordinateProjector({
    canvasW: width,
    canvasH: height,
    videoW: videoWidth,
    videoH: videoHeight,
    mirrored,
  });

  const palette = STATUS_PALETTE[analysis?.alertLevel] || STATUS_PALETTE.GREEN;

  // Draw upper-body pose skeleton & shoulder posture baseline
  if (poseLandmarks) {
    ctx.save();

    // Pose skeleton lines (brighter in privacy wireframe mode)
    ctx.strokeStyle = privacyMode ? 'rgba(6, 182, 212, 0.72)' : 'rgba(6, 182, 212, 0.45)';
    ctx.lineWidth = privacyMode ? 2.4 : 1.8;
    ctx.shadowColor = '#06B6D4';
    ctx.shadowBlur = privacyMode ? 10 : 4;

    for (const [aIdx, bIdx] of UPPER_POSE_CONNECTIONS) {
      const a = poseLandmarks[aIdx];
      const b = poseLandmarks[bIdx];
      if (!a || !b) continue;
      if ((a.visibility ?? 1) < 0.25 || (b.visibility ?? 1) < 0.25) continue;
      const pa = project(a);
      const pb = project(b);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    // Highlighted shoulder-to-shoulder posture baseline
    const lShoulder = poseLandmarks[11];
    const rShoulder = poseLandmarks[12];
    if (lShoulder && rShoulder && (lShoulder.visibility ?? 1) > 0.3 && (rShoulder.visibility ?? 1) > 0.3) {
      const pL = project(lShoulder);
      const pR = project(rShoulder);

      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Joint nodes
      [pL, pR].forEach((pt) => {
        ctx.fillStyle = palette.primary;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Neck/shoulder-midpoint to nose vector + tilt degree label
      const noseLm = faceLandmarks?.[1] || poseLandmarks[0];
      if (noseLm) {
        const midX = (pL.x + pR.x) * 0.5;
        const midY = (pL.y + pR.y) * 0.5;
        const pNose = project(noseLm);

        ctx.strokeStyle = analysis?.headTiltDeg >= 28 ? '#F43F5E' : '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(pNose.x, pNose.y);
        ctx.stroke();

        // Degree pill along neck vector
        const labelX = (midX + pNose.x) * 0.5 + 10;
        const labelY = (midY + pNose.y) * 0.5;
        const tiltLabel = `TILT: ${(analysis?.headTiltDeg ?? 0).toFixed(1)}°`;
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const tw = ctx.measureText(tiltLabel).width + 14;
        drawRoundedRect(ctx, labelX, labelY - 10, tw, 20, 6);
        ctx.fillStyle = 'rgba(6, 10, 18, 0.85)';
        ctx.fill();
        ctx.strokeStyle = analysis?.headTiltDeg >= 28 ? '#F43F5E' : '#06B6D4';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = analysis?.headTiltDeg >= 28 ? '#FDA4AF' : '#A5F3FC';
        ctx.fillText(tiltLabel, labelX + 7, labelY + 3.5);
      }
    }

    // Pulsing Orange wrist-to-chest/head vectors when chestClutchDetected === true
    if (analysis?.chestClutchDetected && analysis?.visualMeta?.activeClutchWrists?.length) {
      const pulse = 0.55 + 0.45 * Math.sin(nowMs * 0.014);
      for (const item of analysis.visualMeta.activeClutchWrists) {
        const pWrist = project(item.wrist);
        const pTarget = project(item.target);
        if (!pWrist || !pTarget) continue;

        ctx.strokeStyle = `rgba(249, 115, 22, ${0.65 + pulse * 0.35})`;
        ctx.lineWidth = 3;
        ctx.shadowColor = '#F97316';
        ctx.shadowBlur = 16;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(pWrist.x, pWrist.y);
        ctx.lineTo(pTarget.x, pTarget.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Pulsing ring on chest/head target
        ctx.beginPath();
        ctx.arc(pTarget.x, pTarget.y, 12 + pulse * 8, 0, Math.PI * 2);
        ctx.stroke();

        // Wrist anchor
        ctx.fillStyle = '#FB923C';
        ctx.beginPath();
        ctx.arc(pWrist.x, pWrist.y, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // Clutch badge
        const badgeText = `${item.zone} CLUTCH`;
        ctx.font = '700 9px "JetBrains Mono", monospace';
        const bw = ctx.measureText(badgeText).width + 12;
        drawRoundedRect(ctx, pTarget.x - bw * 0.5, pTarget.y + 18, bw, 18, 5);
        ctx.fillStyle = 'rgba(124, 45, 18, 0.9)';
        ctx.fill();
        ctx.fillStyle = '#FFEDD5';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, pTarget.x, pTarget.y + 30);
        ctx.textAlign = 'left';
      }
    }

    ctx.restore();
  }

  // Face overlays & bounding brackets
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

    // Subtle tinted box fill
    ctx.save();
    ctx.fillStyle = palette.soft.replace(/0\.\d+\)/, '0.07)');
    ctx.fillRect(bx, by, bw, bh);
    ctx.restore();

    // Dynamic color-coded corner brackets
    drawCornerBrackets(ctx, bx, by, bw, bh, palette.primary, Math.min(22, bw * 0.2));

    // Glowing biometric wireframe (full face contour in privacy mode; crisp eyes/brows always)
    ctx.save();
    if (privacyMode) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = '#06B6D4';
      ctx.shadowBlur = 10;
      drawPath(ctx, faceLandmarks, FACE_OVAL_INDICES, project, true);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.4;
      drawPath(ctx, faceLandmarks, LEFT_BROW_INDICES, project, false);
      drawPath(ctx, faceLandmarks, RIGHT_BROW_INDICES, project, false);
      drawPath(ctx, faceLandmarks, LIPS_OUTER_INDICES, project, true);
    }

    // Glowing eye contour loops (always rendered for clinical EAR inspection)
    const eyeColor = analysis?.visualMeta?.isEyesClosed ? '#F59E0B' : palette.primary;
    ctx.strokeStyle = eyeColor;
    ctx.lineWidth = privacyMode ? 2.2 : 1.8;
    ctx.shadowColor = eyeColor;
    ctx.shadowBlur = 10;
    drawPath(ctx, faceLandmarks, LEFT_EYE_RING, project, true);
    drawPath(ctx, faceLandmarks, RIGHT_EYE_RING, project, true);
    ctx.restore();

    // Floating status pill + animated alert countdown progress bar above bounding box
    ctx.save();
    const isPhoneFilter =
      analysis?.postureContext === 'LOOKING_DOWN_PHONE' && analysis?.status === 'SAFE';
    const pillText = isPhoneFilter
      ? 'SAFE • LOOKING DOWN (PHONE FILTER ACTIVE)'
      : palette.label;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    const pillW = Math.max(bw, ctx.measureText(pillText).width + 24);
    const pillH = 22;
    const pillX = Math.max(8, Math.min(width - pillW - 8, bx + (bw - pillW) * 0.5));
    const pillY = Math.max(10, by - pillH - 10);

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
    ctx.fillStyle = isPhoneFilter ? 'rgba(22, 78, 99, 0.90)' : palette.pillBg;
    ctx.fill();
    ctx.strokeStyle = isPhoneFilter ? '#06B6D4' : palette.primary;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = isPhoneFilter ? '#A5F3FC' : '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.fillText(pillText, pillX + pillW * 0.5, pillY + 14.5);

    // Animated alert countdown progress bar directly below status pill
    if ((analysis?.progressRatio ?? 0) > 0.01) {
      const barY = pillY + pillH + 3;
      const barH = 4;
      drawRoundedRect(ctx, pillX, barY, pillW, barH, 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fill();

      const fillW = Math.max(4, pillW * Math.min(1, analysis.progressRatio));
      drawRoundedRect(ctx, pillX, barY, fillW, barH, 2);
      ctx.fillStyle =
        analysis.alertLevel === 'GREEN' ? '#F59E0B' : palette.primary;
      ctx.fill();
    }
    ctx.restore();
  } else {
    drawScanningReticle(ctx, width, height, nowMs);
  }

  drawTopRightTelemetry(ctx, width, { fps, analysis, privacyMode, seatId });
  drawLowLightBanner(ctx, width, analysis?.luminancePct);
}

/**
 * Renders a crisp live biometric wireframe preview when Quick Simulator mode is active
 * (or when no physical camera stream is running yet).
 */
export function renderSimulatorHud(
  ctx,
  { width, height, seat, privacyMode = true, nowMs = performance.now() }
) {
  if (!ctx || width <= 0 || height <= 0 || !seat) return;

  drawPrivacyGrid(ctx, width, height, nowMs);

  const metrics = seat.metrics || {
    ear: 0.31,
    headTiltDeg: 3,
    painScore: 8,
    eyesClosedSec: 0,
    chestClutchDetected: false,
  };
  const palette = STATUS_PALETTE[seat.alertLevel] || STATUS_PALETTE.GREEN;

  const cx = width * 0.5;
  const cy = height * 0.46;
  const tiltRad = ((metrics.headTiltDeg || 0) * Math.PI) / 180;
  const breathe = Math.sin(nowMs * 0.0025) * 3;
  const isEmpty = seat.status === 'EMPTY';

  if (isEmpty) {
    drawScanningReticle(ctx, width, height, nowMs);
    drawTopRightTelemetry(ctx, width, {
      fps: 60,
      analysis: { detected: false, alertLevel: 'GREEN' },
      privacyMode,
      seatId: seat.id,
    });
    return;
  }

  ctx.save();

  // Shoulder baseline
  const shY = cy + 92 + breathe;
  const shHalf = 92;
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(cx - shHalf, shY);
  ctx.lineTo(cx + shHalf, shY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Torso wireframe
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - shHalf, shY);
  ctx.lineTo(cx - shHalf + 18, height - 10);
  ctx.moveTo(cx + shHalf, shY);
  ctx.lineTo(cx + shHalf - 18, height - 10);
  ctx.stroke();

  // Tilted head center
  const neckLen = 78;
  const headX = cx + Math.sin(tiltRad) * neckLen * 0.85;
  const headY = shY - Math.cos(tiltRad) * neckLen;

  // Neck-to-nose vector
  ctx.strokeStyle = metrics.headTiltDeg >= 28 ? '#F43F5E' : '#38BDF8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, shY);
  ctx.lineTo(headX, headY);
  ctx.stroke();

  // Draw head wireframe rotated by tiltRad
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(tiltRad);

  // Face oval
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
  ctx.lineWidth = 1.8;
  ctx.shadowColor = '#06B6D4';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 56, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Eye loops scaled vertically by EAR
  const eyeOpenH = Math.max(1.5, Math.min(11, (metrics.ear / 0.32) * 9.5));
  const eyeColor = metrics.ear < 0.18 ? '#F59E0B' : palette.primary;
  ctx.strokeStyle = eyeColor;
  ctx.shadowColor = eyeColor;
  ctx.lineWidth = 2;
  [-17, 17].forEach((ex) => {
    ctx.beginPath();
    ctx.ellipse(ex, -8, 11, eyeOpenH, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Mouth / grimace curve
  const grimaceFactor = (metrics.painScore || 0) / 100;
  ctx.strokeStyle = grimaceFactor >= 0.62 ? '#F97316' : 'rgba(148, 163, 184, 0.75)';
  ctx.beginPath();
  ctx.moveTo(-14, 22);
  ctx.quadraticCurveTo(0, 22 - grimaceFactor * 14 + 4, 14, 22);
  ctx.stroke();

  ctx.restore();

  // Pulsing chest clutch vector when simulated
  if (metrics.chestClutchDetected) {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
    const chestX = cx;
    const chestY = shY + 34;
    ctx.strokeStyle = `rgba(249, 115, 22, ${0.65 + pulse * 0.35})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#F97316';
    ctx.shadowBlur = 14;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - 72, shY + 56);
    ctx.lineTo(chestX, chestY);
    ctx.moveTo(cx + 72, shY + 56);
    ctx.lineTo(chestX, chestY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(chestX, chestY, 12 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Corner brackets around simulated head
  const bw = 132;
  const bh = 148;
  const bx = headX - bw * 0.5;
  const by = headY - bh * 0.5;
  drawCornerBrackets(ctx, bx, by, bw, bh, palette.primary, 18);

  // Floating status pill
  const pillW = 196;
  const pillH = 22;
  const pillX = headX - pillW * 0.5;
  const pillY = Math.max(12, by - 30);
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText(palette.label, headX, pillY + 14.5);
  ctx.textAlign = 'left';

  // Simulator badge bottom-left
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.fillText(
    `SIMULATED BIOMETRIC WIREFRAME • ${seat.patientCode} (${seat.zone})`,
    14,
    height - 14
  );

  ctx.restore();

  drawTopRightTelemetry(ctx, width, {
    fps: 60,
    analysis: {
      detected: true,
      alertLevel: seat.alertLevel,
      ear: metrics.ear,
      headTiltDeg: metrics.headTiltDeg,
      painScore: metrics.painScore,
    },
    privacyMode: true,
    seatId: seat.id,
  });
}

/**
 * Evaluates a smooth 20-second hospital CCTV demonstration sequence covering
 * SAFE (0-4s) -> SLEEPING (4-9.5s) -> PAIN + CHEST CLUTCH (9.5-15s) -> CRITICAL FAINT (15-20s).
 */
export function evaluateCctvDemoPhase(elapsedSec) {
  const t = ((elapsedSec % 20) + 20) % 20;

  if (t < 4.0) {
    const blink = Math.abs(Math.sin(t * 2.1)) > 0.96 ? 0.14 : 0.31;
    return {
      phaseIndex: 0,
      phaseLabel: 'STAGE 1/4 • NORMAL CONSCIOUS BASELINE',
      status: 'SAFE',
      alertLevel: 'GREEN',
      ear: Number(blink.toFixed(2)),
      headTiltDeg: Number((3.2 + Math.sin(t * 1.4) * 1.2).toFixed(1)),
      painScore: Math.round(9 + Math.sin(t) * 2),
      eyesClosedSec: 0,
      chestClutchDetected: false,
      progressRatio: 0,
      aiTriageNote:
        'CCTV Demo Stage 1 — Patient conscious and upright. Natural blink cadence (EAR ~0.31) and stable cervical alignment.',
      cycleSec: t,
    };
  }

  if (t < 9.5) {
    const localT = t - 4.0;
    const closedSec = Number(localT.toFixed(1));
    const triggered = localT >= 2.2;
    return {
      phaseIndex: 1,
      phaseLabel: 'STAGE 2/4 • PROLONGED EYE CLOSURE (SLEEPING)',
      status: triggered ? 'SLEEPING_WARNING' : 'SAFE',
      alertLevel: triggered ? 'YELLOW' : 'GREEN',
      ear: 0.11,
      headTiltDeg: Number((9.5 + Math.sin(localT * 0.9) * 1.6).toFixed(1)),
      painScore: 14,
      eyesClosedSec: Number((localT + 3.2).toFixed(1)),
      chestClutchDetected: false,
      progressRatio: Math.min(1, localT / 2.2),
      aiTriageNote: triggered
        ? 'CCTV Demo Stage 2 — Sustained ocular closure beyond sleep threshold while maintaining upright head posture (~10°). Queue gentle nurse check-in.'
        : 'CCTV Demo Stage 2 — Eyes closing continuously; accumulating sleep timer...',
      cycleSec: t,
    };
  }

  if (t < 15.0) {
    const localT = t - 9.5;
    const ramp = Math.min(1, localT / 1.4);
    const painScore = Math.round(28 + ramp * 54);
    const triggered = localT >= 1.8;
    return {
      phaseIndex: 2,
      phaseLabel: 'STAGE 3/4 • ACUTE PAIN GRIMACE + CHEST CLUTCH',
      status: triggered ? 'PAIN_DISTRESS' : 'SAFE',
      alertLevel: triggered ? 'ORANGE' : 'GREEN',
      ear: 0.22,
      headTiltDeg: Number((12 + ramp * 6).toFixed(1)),
      painScore,
      eyesClosedSec: 0,
      chestClutchDetected: ramp > 0.55,
      progressRatio: Math.min(1, localT / 1.8),
      aiTriageNote: triggered
        ? 'CCTV Demo Stage 3 — Acute pain grimace (82%) paired with bilateral upper-chest clutching posture. Prioritize immediate triage nurse intervention.'
        : 'CCTV Demo Stage 3 — Detecting rising facial grimace & hand movement toward chest...',
      cycleSec: t,
    };
  }

  // 15.0 - 20.0s: Critical Faint / Syncope
  const localT = t - 15.0;
  const slumpRamp = Math.min(1, localT / 1.3);
  const headTiltDeg = Number((12 + slumpRamp * 28.5).toFixed(1));
  const triggered = localT >= 1.6;
  return {
    phaseIndex: 3,
    phaseLabel: 'STAGE 4/4 • SUDDEN SYNCOPE / FAINTING (CODE BLUE)',
    status: triggered ? 'CRITICAL_FAINT' : 'PAIN_DISTRESS',
    alertLevel: triggered ? 'RED' : 'ORANGE',
    ear: 0.09,
    headTiltDeg,
    painScore: 74,
    eyesClosedSec: Number((localT + 2).toFixed(1)),
    chestClutchDetected: false,
    progressRatio: Math.min(1, localT / 1.6),
    aiTriageNote: triggered
      ? 'CCTV Demo Stage 4 — CODE BLUE! Acute head slump (40.5° ≥ 28°) paired with closed eyes (EAR 0.09). Rapid response medical team required immediately.'
      : 'CCTV Demo Stage 4 — Sudden loss of cervical tone detected; validating syncope threshold...',
    cycleSec: t,
  };
}

/**
 * Renders a realistic Hospital Waiting Room CCTV Demo Viewport with surveillance
 * room geometry, REC timestamp, animated patient pose/face mesh, and live CV HUD overlays.
 */
export function renderCctvDemoSequenceHud(
  ctx,
  { width, height, demoState, seatId = 'A4', privacyMode = false, nowMs = performance.now() }
) {
  if (!ctx || width <= 0 || height <= 0 || !demoState) return;

  // Base CCTV room or pure privacy wireframe backdrop
  if (privacyMode) {
    drawPrivacyGrid(ctx, width, height, nowMs);
  } else {
    ctx.save();
    // Dark cool hospital waiting hall surveillance tint
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#0B1320');
    bgGrad.addColorStop(0.58, '#0D1726');
    bgGrad.addColorStop(1, '#070C15');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle hospital corridor perspective walls & bench backrest
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.62);
    ctx.lineTo(width, height * 0.62);
    ctx.moveTo(width * 0.14, 0);
    ctx.lineTo(width * 0.14, height * 0.62);
    ctx.moveTo(width * 0.86, 0);
    ctx.lineTo(width * 0.86, height * 0.62);
    ctx.stroke();

    // Hospital waiting chair silhouette behind patient
    const chairW = width * 0.34;
    const chairH = height * 0.42;
    const chairX = width * 0.5 - chairW * 0.5;
    const chairY = height * 0.46;
    drawRoundedRect(ctx, chairX, chairY, chairW, chairH, 16);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
    ctx.stroke();

    // Subtle CCTV horizontal scanlines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1);
    }
    ctx.restore();
  }

  const palette = STATUS_PALETTE[demoState.alertLevel] || STATUS_PALETTE.GREEN;
  const cx = width * 0.5;
  const shY = height * 0.62;
  const shHalf = Math.min(115, width * 0.14);
  const tiltRad = ((demoState.headTiltDeg || 0) * Math.PI) / 180;
  const slumpDrop = demoState.phaseIndex === 3 ? Math.min(34, (demoState.headTiltDeg - 12) * 1.1) : 0;

  // Articulated patient upper body & pose skeleton
  ctx.save();
  const neckLen = Math.min(92, height * 0.23) - slumpDrop * 0.45;
  const headX = cx + Math.sin(tiltRad) * neckLen * 1.15;
  const headY = shY - Math.cos(tiltRad) * neckLen + slumpDrop * 0.5;

  // Torso fill (hidden in privacy wireframe mode)
  if (!privacyMode) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx, shY + 64, shHalf * 0.92, 74, 0, Math.PI, 0, true);
    ctx.fill();
  }

  // Pose skeleton shoulders + arms
  const lSh = { x: cx - shHalf, y: shY };
  const rSh = { x: cx + shHalf, y: shY };
  const chestTarget = { x: cx, y: shY + 34 };

  // Wrist positions animate to chest during Stage 3 (chest clutch)
  const clutchActive = demoState.chestClutchDetected;
  const lElbow = { x: lSh.x - 24, y: shY + 58 };
  const rElbow = { x: rSh.x + 24, y: shY + 58 };
  const lWrist = clutchActive
    ? { x: chestTarget.x - 16, y: chestTarget.y + 4 }
    : { x: lSh.x - 10, y: shY + 104 };
  const rWrist = clutchActive
    ? { x: chestTarget.x + 16, y: chestTarget.y - 2 }
    : { x: rSh.x + 10, y: shY + 104 };

  // Draw pose skeleton lines
  ctx.strokeStyle = privacyMode ? 'rgba(6, 182, 212, 0.8)' : 'rgba(6, 182, 212, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(lSh.x, lSh.y);
  ctx.lineTo(lElbow.x, lElbow.y);
  ctx.lineTo(lWrist.x, lWrist.y);
  ctx.moveTo(rSh.x, rSh.y);
  ctx.lineTo(rElbow.x, rElbow.y);
  ctx.lineTo(rWrist.x, rWrist.y);
  ctx.stroke();

  // Shoulder baseline dashed
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(lSh.x, lSh.y);
  ctx.lineTo(rSh.x, rSh.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Neck-to-nose vector + tilt badge
  ctx.strokeStyle = demoState.headTiltDeg >= 28 ? '#F43F5E' : '#38BDF8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, shY);
  ctx.lineTo(headX, headY);
  ctx.stroke();

  const tiltText = `TILT: ${demoState.headTiltDeg.toFixed(1)}°`;
  ctx.font = '700 10px "JetBrains Mono", monospace';
  const tw = ctx.measureText(tiltText).width + 14;
  drawRoundedRect(ctx, cx + 12, (shY + headY) * 0.5 - 10, tw, 20, 6);
  ctx.fillStyle = 'rgba(6, 10, 18, 0.88)';
  ctx.fill();
  ctx.strokeStyle = demoState.headTiltDeg >= 28 ? '#F43F5E' : '#06B6D4';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = demoState.headTiltDeg >= 28 ? '#FDA4AF' : '#A5F3FC';
  ctx.fillText(tiltText, cx + 19, (shY + headY) * 0.5 + 3.5);

  // Chest clutch pulsing orange vector
  if (clutchActive) {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.014);
    ctx.strokeStyle = `rgba(249, 115, 22, ${0.65 + pulse * 0.35})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#F97316';
    ctx.shadowBlur = 14;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(lWrist.x, lWrist.y);
    ctx.lineTo(chestTarget.x, chestTarget.y);
    ctx.moveTo(rWrist.x, rWrist.y);
    ctx.lineTo(chestTarget.x, chestTarget.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(chestTarget.x, chestTarget.y, 13 + pulse * 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    drawRoundedRect(ctx, chestTarget.x - 42, chestTarget.y + 20, 84, 18, 5);
    ctx.fillStyle = 'rgba(124, 45, 18, 0.92)';
    ctx.fill();
    ctx.fillStyle = '#FFEDD5';
    ctx.textAlign = 'center';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillText('CHEST CLUTCH', chestTarget.x, chestTarget.y + 32);
    ctx.textAlign = 'left';
  }

  // Head & facial biometric mesh
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(tiltRad);

  if (!privacyMode) {
    ctx.fillStyle = 'rgba(51, 65, 85, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 40, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = '#06B6D4';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.ellipse(0, 0, 42, 54, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Eyes scaled by EAR
  const eyeH = Math.max(1.4, Math.min(10, (demoState.ear / 0.31) * 9));
  const eyeColor = demoState.ear < 0.18 ? '#F59E0B' : palette.primary;
  ctx.strokeStyle = eyeColor;
  ctx.shadowColor = eyeColor;
  ctx.lineWidth = 2;
  [-16, 16].forEach((ex) => {
    ctx.beginPath();
    ctx.ellipse(ex, -8, 10.5, eyeH, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Pain grimace mouth curve
  const pFactor = demoState.painScore / 100;
  ctx.strokeStyle = pFactor >= 0.62 ? '#F97316' : 'rgba(148, 163, 184, 0.8)';
  ctx.beginPath();
  ctx.moveTo(-13, 21);
  ctx.quadraticCurveTo(0, 21 - pFactor * 14 + 3, 13, 21);
  ctx.stroke();
  ctx.restore();

  // Dynamic Face Bounding Brackets + Status Pill + Countdown Progress Bar
  const bw = 132;
  const bh = 148;
  const bx = headX - bw * 0.5;
  const by = headY - bh * 0.5;
  drawCornerBrackets(ctx, bx, by, bw, bh, palette.primary, 18);

  const pillW = 212;
  const pillH = 22;
  const pillX = Math.max(10, Math.min(width - pillW - 10, headX - pillW * 0.5));
  const pillY = Math.max(44, by - 32);
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText(palette.label, pillX + pillW * 0.5, pillY + 14.5);

  if (demoState.progressRatio > 0.02) {
    const barY = pillY + pillH + 3;
    drawRoundedRect(ctx, pillX, barY, pillW, 4, 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    drawRoundedRect(ctx, pillX, barY, Math.max(6, pillW * demoState.progressRatio), 4, 2);
    ctx.fillStyle = demoState.alertLevel === 'GREEN' ? '#F59E0B' : palette.primary;
    ctx.fill();
  }

  // Top-Left Hospital CCTV Stamp
  ctx.textAlign = 'left';
  const recPulse = Math.sin(nowMs * 0.006) > 0;
  drawRoundedRect(ctx, 14, 14, 250, 42, 8);
  ctx.fillStyle = 'rgba(6, 10, 18, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.8)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = recPulse ? '#F43F5E' : 'rgba(244, 63, 94, 0.35)';
  ctx.beginPath();
  ctx.arc(28, 28, 4, 0, Math.PI * 2);
  ctx.fill();

  const tsClock = new Date().toLocaleTimeString([], { hour12: false });
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(`CAM-04 • HALL A • SEAT ${seatId} • ${tsClock}`, 38, 31);
  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(demoState.phaseLabel, 24, 47);

  ctx.restore();

  drawTopRightTelemetry(ctx, width, {
    fps: 60,
    analysis: {
      detected: true,
      alertLevel: demoState.alertLevel,
      ear: demoState.ear,
      headTiltDeg: demoState.headTiltDeg,
      painScore: demoState.painScore,
    },
    privacyMode,
    seatId,
  });
}

export default {
  renderVisionHud,
  renderSimulatorHud,
  evaluateCctvDemoPhase,
  renderCctvDemoSequenceHud,
};
