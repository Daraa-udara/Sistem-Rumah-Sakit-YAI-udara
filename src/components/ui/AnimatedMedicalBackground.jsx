import React, { useEffect, useRef } from 'react';

const PALETTES = {
  GREEN: {
    primary: '#06b6d4', // cyan-500
    secondary: '#10b981', // emerald-500
    rgbPrimary: '6, 182, 212',
    rgbSecondary: '16, 185, 129',
    orb1: 'bg-cyan-500/14',
    orb2: 'bg-emerald-500/12',
    orb3: 'bg-sky-500/10',
    ekgSpeed: 2.2,
    ekgFreq: 0.018,
  },
  YELLOW: {
    primary: '#f59e0b', // amber-500
    secondary: '#06b6d4', // cyan-500
    rgbPrimary: '245, 158, 11',
    rgbSecondary: '6, 182, 212',
    orb1: 'bg-amber-500/16',
    orb2: 'bg-cyan-500/12',
    orb3: 'bg-yellow-500/10',
    ekgSpeed: 2.8,
    ekgFreq: 0.022,
  },
  RED: {
    primary: '#f43f5e', // rose-500
    secondary: '#fb7185', // rose-400
    rgbPrimary: '244, 63, 94',
    rgbSecondary: '251, 113, 133',
    orb1: 'bg-rose-500/20',
    orb2: 'bg-red-500/15',
    orb3: 'bg-cyan-500/10',
    ekgSpeed: 4.2,
    ekgFreq: 0.032,
  },
};

// Synthetic P-Q-R-S-T ECG waveform generator for a normalized phase [0..1]
function sampleEcgWave(phase) {
  const p = ((phase % 1) + 1) % 1;
  // P wave
  if (p > 0.18 && p < 0.28) {
    return -Math.sin(((p - 0.18) / 0.1) * Math.PI) * 10;
  }
  // Q dip
  if (p >= 0.33 && p < 0.36) {
    return ((p - 0.33) / 0.03) * 12;
  }
  // R spike (sharp upward peak)
  if (p >= 0.36 && p < 0.40) {
    const t = (p - 0.36) / 0.04;
    return 12 - Math.sin(t * Math.PI) * 58;
  }
  // S dip
  if (p >= 0.40 && p < 0.44) {
    const t = (p - 0.40) / 0.04;
    return Math.sin(t * Math.PI) * 20;
  }
  // T wave
  if (p >= 0.52 && p < 0.66) {
    return -Math.sin(((p - 0.52) / 0.14) * Math.PI) * 15;
  }
  return 0;
}

export function AnimatedMedicalBackground({ alertLevel = 'GREEN' }) {
  const canvasRef = useRef(null);
  const paletteRef = useRef(PALETTES[alertLevel] || PALETTES.GREEN);

  useEffect(() => {
    paletteRef.current = PALETTES[alertLevel] || PALETTES.GREEN;
  }, [alertLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const mouse = { x: -9999, y: -9999, active: false };
    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };
    const handleMouseLeave = () => {
      mouse.active = false;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    // Create floating Edge-AI Biometric Landmark Nodes
    const nodeCount = Math.min(52, Math.max(28, Math.floor((width * height) / 32000)));
    const telemetryTags = [
      'EAR_6PT',
      'POSE_33',
      'MESH_478',
      '60_FPS',
      'RTDB_1KB',
      'WEBGL_GPU',
      'ZERO_RGB',
      'CERVICAL_θ',
    ];

    const nodes = Array.from({ length: nodeCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.42,
      radius: Math.random() * 1.8 + 1.2,
      pulseOffset: Math.random() * Math.PI * 2,
      isSecondary: i % 3 === 0,
      tag: i < telemetryTags.length ? telemetryTags[i] : null,
    }));

    // Subtle calibration crosshairs (+)
    const crosshairs = Array.from({ length: 12 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      phase: Math.random() * Math.PI * 2,
    }));

    let tick = 0;
    let ecgOffset = 0;

    const render = () => {
      tick += 0.016;
      const pal = paletteRef.current;
      ecgOffset += pal.ekgSpeed;

      ctx.clearRect(0, 0, width, height);

      // 1. Interactive Mouse Spotlight Halo on Canvas
      if (mouse.active) {
        const spotGrad = ctx.createRadialGradient(
          mouse.x,
          mouse.y,
          10,
          mouse.x,
          mouse.y,
          280
        );
        spotGrad.addColorStop(0, `rgba(${pal.rgbPrimary}, 0.11)`);
        spotGrad.addColorStop(0.5, `rgba(${pal.rgbSecondary}, 0.04)`);
        spotGrad.addColorStop(1, 'rgba(6, 10, 18, 0)');
        ctx.fillStyle = spotGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Subtle Calibration Crosshairs (+)
      ctx.lineWidth = 1;
      crosshairs.forEach((ch) => {
        const alpha = 0.12 + 0.12 * Math.sin(tick * 1.5 + ch.phase);
        ctx.strokeStyle = `rgba(${pal.rgbPrimary}, ${alpha.toFixed(3)})`;
        const size = 5;
        ctx.beginPath();
        ctx.moveTo(ch.x - size, ch.y);
        ctx.lineTo(ch.x + size, ch.y);
        ctx.moveTo(ch.x, ch.y - size);
        ctx.lineTo(ch.x, ch.y + size);
        ctx.stroke();
      });

      // 3. Dual Ambient ECG / EKG Telemetry Waveforms
      const drawEcgLine = (baseY, amplitudeScale, opacity, phaseShift) => {
        ctx.save();
        ctx.beginPath();
        const periodPx = 260;
        const headX = ((ecgOffset * 1.8 + phaseShift) % (width + 200)) - 100;

        for (let x = 0; x < width; x += 3) {
          const waveY =
            baseY +
            sampleEcgWave((x + ecgOffset + phaseShift) / periodPx) * amplitudeScale;
          if (x === 0) {
            ctx.moveTo(x, waveY);
          } else {
            ctx.lineTo(x, waveY);
          }
        }

        const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
        lineGrad.addColorStop(0, `rgba(${pal.rgbPrimary}, 0.02)`);
        lineGrad.addColorStop(0.5, `rgba(${pal.rgbPrimary}, ${opacity})`);
        lineGrad.addColorStop(1, `rgba(${pal.rgbSecondary}, 0.02)`);

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Glowing Phosphor Scanner Dot along ECG Wave
        if (headX >= 0 && headX <= width) {
          const headY =
            baseY +
            sampleEcgWave((headX + ecgOffset + phaseShift) / periodPx) * amplitudeScale;
          ctx.fillStyle = pal.primary;
          ctx.shadowColor = pal.primary;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(headX, headY, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      };

      drawEcgLine(height * 0.28, 0.85, 0.18, 0);
      drawEcgLine(height * 0.76, 0.65, 0.13, 420);

      // 4. Update & Draw Biometric Landmark Constellation Nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        // Wrap smoothly around screen edges
        if (n.x < -20) n.x = width + 20;
        if (n.x > width + 20) n.x = -20;
        if (n.y < -20) n.y = height + 20;
        if (n.y > height + 20) n.y = -20;

        // Connect nearby nodes
        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const distSq = dx * dx + dy * dy;
          const maxDist = 145;

          if (distSq < maxDist * maxDist) {
            const dist = Math.sqrt(distSq);
            const alpha = (1 - dist / maxDist) * 0.16;
            ctx.strokeStyle = n.isSecondary
              ? `rgba(${pal.rgbSecondary}, ${alpha.toFixed(3)})`
              : `rgba(${pal.rgbPrimary}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }

        // Interactive Mouse Telemetry Tethers
        if (mouse.active) {
          const mdx = n.x - mouse.x;
          const mdy = n.y - mouse.y;
          const mDistSq = mdx * mdx + mdy * mdy;
          const mouseMaxDist = 190;

          if (mDistSq < mouseMaxDist * mouseMaxDist) {
            const mDist = Math.sqrt(mDistSq);
            const mAlpha = (1 - mDist / mouseMaxDist) * 0.35;
            ctx.strokeStyle = `rgba(${pal.rgbPrimary}, ${mAlpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
          }
        }

        // Draw Landmark Dot
        const pulse = 0.65 + 0.35 * Math.sin(tick * 2.4 + n.pulseOffset);
        const rgb = n.isSecondary ? pal.rgbSecondary : pal.rgbPrimary;
        ctx.fillStyle = `rgba(${rgb}, ${(0.45 * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius * (0.85 + 0.25 * pulse), 0, Math.PI * 2);
        ctx.fill();

        // Outer ring + micro-telemetry tag on selected anchor nodes
        if (n.tag) {
          ctx.strokeStyle = `rgba(${rgb}, 0.22)`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 4.5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.font = '500 9px "JetBrains Mono", monospace';
          ctx.fillStyle = `rgba(${rgb}, 0.28)`;
          ctx.fillText(n.tag, n.x + 8, n.y + 3);
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  const currentPalette = PALETTES[alertLevel] || PALETTES.GREEN;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Layer 1: Animated Panning Clinical Grid & Subgrid */}
      <div className="absolute inset-0 bg-medical-grid-animated opacity-90" />

      {/* Layer 2: Floating Bioluminescent Aurora Orbs (State-Reactive) */}
      <div
        className={` blurred-aurora-orb animate-aurora-float-1 -top-32 -left-24 h-[460px] w-[460px] rounded-full blur-[120px] transition-colors duration-1000 ${currentPalette.orb1}`}
      />
      <div
        className={`blurred-aurora-orb animate-aurora-float-2 top-1/4 -right-28 h-[420px] w-[420px] rounded-full blur-[130px] transition-colors duration-1000 ${currentPalette.orb2}`}
      />
      <div
        className={`blurred-aurora-orb animate-aurora-float-3 -bottom-36 left-1/3 h-[500px] w-[500px] rounded-full blur-[140px] transition-colors duration-1000 ${currentPalette.orb3}`}
      />

      {/* Layer 3: Animated Horizontal & Vertical Optical Telemetry Beams */}
      <div className="absolute inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-400/35 to-transparent animate-telemetry-beam-y" />
      <div className="absolute inset-y-0 w-[1px] bg-gradient-to-b from-transparent via-emerald-400/25 to-transparent animate-telemetry-beam-x" />

      {/* Layer 4: 60 FPS Interactive Biometric Constellation & Live ECG Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full block" />

      {/* Layer 5: Subtle Edge Vignette for Readability & Contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, transparent 45%, rgba(6, 10, 18, 0.72) 100%)',
        }}
      />
    </div>
  );
}

export default AnimatedMedicalBackground;
