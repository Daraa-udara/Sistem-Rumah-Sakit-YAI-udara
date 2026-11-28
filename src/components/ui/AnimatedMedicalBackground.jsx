import React, { useEffect, useRef } from 'react';

const DARK_PALETTES = {
  GREEN: {
    primary: '#06b6d4',
    secondary: '#10b981',
    rgbPrimary: '6, 182, 212',
    rgbSecondary: '16, 185, 129',
    orb1: 'bg-cyan-500/14',
    orb2: 'bg-emerald-500/12',
    orb3: 'bg-sky-500/10',
    ekgSpeed: 2.2,
  },
  YELLOW: {
    primary: '#f59e0b',
    secondary: '#06b6d4',
    rgbPrimary: '245, 158, 11',
    rgbSecondary: '6, 182, 212',
    orb1: 'bg-amber-500/16',
    orb2: 'bg-cyan-500/12',
    orb3: 'bg-yellow-500/10',
    ekgSpeed: 2.8,
  },
  ORANGE: {
    primary: '#f97316',
    secondary: '#fb923c',
    rgbPrimary: '249, 115, 22',
    rgbSecondary: '251, 146, 60',
    orb1: 'bg-orange-500/18',
    orb2: 'bg-amber-500/12',
    orb3: 'bg-cyan-500/10',
    ekgSpeed: 3.4,
  },
  RED: {
    primary: '#f43f5e',
    secondary: '#fb7185',
    rgbPrimary: '244, 63, 94',
    rgbSecondary: '251, 113, 133',
    orb1: 'bg-rose-500/20',
    orb2: 'bg-red-500/15',
    orb3: 'bg-cyan-500/10',
    ekgSpeed: 4.2,
  },
};

const LIGHT_PALETTES = {
  GREEN: {
    primary: '#0891b2',
    secondary: '#0d9488',
    rgbPrimary: '8, 145, 178',
    rgbSecondary: '13, 148, 136',
    orb1: 'bg-[#71C9CE]/30',
    orb2: 'bg-teal-300/25',
    orb3: 'bg-sky-300/22',
    ekgSpeed: 2.0,
  },
  YELLOW: {
    primary: '#d97706',
    secondary: '#0891b2',
    rgbPrimary: '217, 119, 6',
    rgbSecondary: '8, 145, 178',
    orb1: 'bg-amber-300/28',
    orb2: 'bg-[#71C9CE]/24',
    orb3: 'bg-yellow-200/24',
    ekgSpeed: 2.6,
  },
  ORANGE: {
    primary: '#ea580c',
    secondary: '#f97316',
    rgbPrimary: '234, 88, 12',
    rgbSecondary: '249, 115, 22',
    orb1: 'bg-orange-300/28',
    orb2: 'bg-amber-200/24',
    orb3: 'bg-[#71C9CE]/20',
    ekgSpeed: 3.2,
  },
  RED: {
    primary: '#e11d48',
    secondary: '#f43f5e',
    rgbPrimary: '225, 29, 72',
    rgbSecondary: '244, 63, 94',
    orb1: 'bg-rose-300/30',
    orb2: 'bg-pink-300/24',
    orb3: 'bg-[#71C9CE]/18',
    ekgSpeed: 3.8,
  },
};

function sampleEcgWave(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p > 0.18 && p < 0.28) {
    return -Math.sin(((p - 0.18) / 0.1) * Math.PI) * 10;
  }
  if (p >= 0.33 && p < 0.36) {
    return ((p - 0.33) / 0.03) * 12;
  }
  if (p >= 0.36 && p < 0.4) {
    const t = (p - 0.36) / 0.04;
    return 12 - Math.sin(t * Math.PI) * 58;
  }
  if (p >= 0.4 && p < 0.44) {
    const t = (p - 0.4) / 0.04;
    return Math.sin(t * Math.PI) * 20;
  }
  if (p >= 0.52 && p < 0.66) {
    return -Math.sin(((p - 0.52) / 0.14) * Math.PI) * 15;
  }
  return 0;
}

export function AnimatedMedicalBackground({
  alertLevel = 'GREEN',
  theme = 'dark',
  subtle = false,
}) {
  const canvasRef = useRef(null);
  const isLight = theme === 'light';
  const paletteSet = isLight ? LIGHT_PALETTES : DARK_PALETTES;
  const currentPalette = paletteSet[alertLevel] || paletteSet.GREEN;

  const paletteRef = useRef(currentPalette);
  const isLightRef = useRef(isLight);
  const subtleRef = useRef(subtle);

  useEffect(() => {
    paletteRef.current = currentPalette;
    isLightRef.current = isLight;
    subtleRef.current = subtle;
  }, [currentPalette, isLight, subtle]);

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

    const nodeCount = Math.min(46, Math.max(24, Math.floor((width * height) / 36000)));
    const nodes = Array.from({ length: nodeCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      radius: Math.random() * 1.8 + 1.2,
      pulseOffset: Math.random() * Math.PI * 2,
      isSecondary: i % 3 === 0,
      hasRing: i < 8,
    }));

    const crosshairs = Array.from({ length: 10 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      phase: Math.random() * Math.PI * 2,
    }));

    let tick = 0;
    let ecgOffset = 0;

    const render = () => {
      tick += 0.016;
      const pal = paletteRef.current;
      const light = isLightRef.current;
      const intensity = subtleRef.current ? 0.72 : 1.0;

      ecgOffset += pal.ekgSpeed * (subtleRef.current ? 0.85 : 1);
      ctx.clearRect(0, 0, width, height);

      // 1. Interactive Mouse Spotlight Halo
      if (mouse.active) {
        const spotGrad = ctx.createRadialGradient(
          mouse.x,
          mouse.y,
          10,
          mouse.x,
          mouse.y,
          280
        );
        spotGrad.addColorStop(0, `rgba(${pal.rgbPrimary}, ${(light ? 0.13 : 0.11) * intensity})`);
        spotGrad.addColorStop(0.5, `rgba(${pal.rgbSecondary}, ${0.04 * intensity})`);
        spotGrad.addColorStop(1, light ? 'rgba(235, 248, 250, 0)' : 'rgba(6, 10, 18, 0)');
        ctx.fillStyle = spotGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Subtle Calibration Crosshairs (+)
      ctx.lineWidth = 1;
      crosshairs.forEach((ch) => {
        const alpha = (0.11 + 0.1 * Math.sin(tick * 1.5 + ch.phase)) * intensity;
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
        lineGrad.addColorStop(
          0.5,
          `rgba(${pal.rgbPrimary}, ${(opacity * (light ? 1.4 : 1) * intensity).toFixed(3)})`
        );
        lineGrad.addColorStop(1, `rgba(${pal.rgbSecondary}, 0.02)`);

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        if (headX >= 0 && headX <= width) {
          const headY =
            baseY +
            sampleEcgWave((headX + ecgOffset + phaseShift) / periodPx) * amplitudeScale;
          ctx.fillStyle = pal.primary;
          ctx.shadowColor = pal.primary;
          ctx.shadowBlur = light ? 8 : 12;
          ctx.beginPath();
          ctx.arc(headX, headY, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      };

      drawEcgLine(height * 0.28, 0.78, 0.13, 0);
      drawEcgLine(height * 0.78, 0.58, 0.1, 420);

      // 4. Drifting Biometric Constellation Nodes
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < -20) n.x = width + 20;
        if (n.x > width + 20) n.x = -20;
        if (n.y < -20) n.y = height + 20;
        if (n.y > height + 20) n.y = -20;

        for (let j = i + 1; j < nodes.length; j += 1) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const distSq = dx * dx + dy * dy;
          const maxDist = 145;

          if (distSq < maxDist * maxDist) {
            const dist = Math.sqrt(distSq);
            const alpha = (1 - dist / maxDist) * (light ? 0.2 : 0.16) * intensity;
            ctx.strokeStyle = n.isSecondary
              ? `rgba(${pal.rgbSecondary}, ${alpha.toFixed(3)})`
              : `rgba(${pal.rgbPrimary}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }

        if (mouse.active) {
          const mdx = n.x - mouse.x;
          const mdy = n.y - mouse.y;
          const mDistSq = mdx * mdx + mdy * mdy;
          const mouseMaxDist = 185;

          if (mDistSq < mouseMaxDist * mouseMaxDist) {
            const mDist = Math.sqrt(mDistSq);
            const mAlpha = (1 - mDist / mouseMaxDist) * (light ? 0.32 : 0.34) * intensity;
            ctx.strokeStyle = `rgba(${pal.rgbPrimary}, ${mAlpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
          }
        }

        const pulse = 0.65 + 0.35 * Math.sin(tick * 2.4 + n.pulseOffset);
        const rgb = n.isSecondary ? pal.rgbSecondary : pal.rgbPrimary;
        ctx.fillStyle = `rgba(${rgb}, ${((light ? 0.5 : 0.45) * pulse * intensity).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius * (0.85 + 0.25 * pulse), 0, Math.PI * 2);
        ctx.fill();

        if (n.hasRing) {
          ctx.strokeStyle = `rgba(${rgb}, ${(0.22 * intensity).toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 4.5, 0, Math.PI * 2);
          ctx.stroke();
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

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none transition-colors duration-500"
    >
      {/* Layer 1: Animated Panning Clinical Grid */}
      <div
        className={`absolute inset-0 ${
          isLight ? 'bg-medical-grid-animated-light opacity-95' : 'bg-medical-grid-animated opacity-90'
        }`}
      />

      {/* Layer 2: Floating Aurora Orbs (State & Theme Reactive) */}
      <div
        className={`blurred-aurora-orb animate-aurora-float-1 -top-32 -left-24 h-[460px] w-[460px] rounded-full blur-[120px] transition-colors duration-1000 ${currentPalette.orb1}`}
      />
      <div
        className={`blurred-aurora-orb animate-aurora-float-2 top-1/4 -right-28 h-[420px] w-[420px] rounded-full blur-[130px] transition-colors duration-1000 ${currentPalette.orb2}`}
      />
      <div
        className={`blurred-aurora-orb animate-aurora-float-3 -bottom-36 left-1/3 h-[500px] w-[500px] rounded-full blur-[140px] transition-colors duration-1000 ${currentPalette.orb3}`}
      />

      {/* Layer 3: Animated Optical Telemetry Sweeps */}
      <div
        className={`absolute inset-x-0 h-[1px] bg-gradient-to-r from-transparent ${
          isLight ? 'via-cyan-500/30' : 'via-cyan-400/35'
        } to-transparent animate-telemetry-beam-y`}
      />
      <div
        className={`absolute inset-y-0 w-[1px] bg-gradient-to-b from-transparent ${
          isLight ? 'via-teal-500/25' : 'via-emerald-400/25'
        } to-transparent animate-telemetry-beam-x`}
      />

      {/* Layer 4: 60 FPS Interactive Constellation & Live ECG Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full block" />

      {/* Layer 5: Soft Theme-Aware Edge Vignette */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isLight
            ? 'radial-gradient(circle at 50% 35%, transparent 48%, rgba(215, 244, 248, 0.55) 100%)'
            : 'radial-gradient(circle at 50% 35%, transparent 45%, rgba(6, 10, 18, 0.7) 100%)',
        }}
      />
    </div>
  );
}

export default AnimatedMedicalBackground;
