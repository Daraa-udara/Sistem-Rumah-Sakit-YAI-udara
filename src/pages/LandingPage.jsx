import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import katex from 'katex';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  Brain,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Eye,
  FileJson,
  Flame,
  HeartPulse,
  Lock,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import thresholds from '../config/thresholds.json';
import useWaitingRoomStore from '../store/useWaitingRoomStore';
import MagneticButton from '../components/ui/MagneticButton';
import TiltBentoCard from '../components/ui/TiltBentoCard';
import AnimatedMedicalBackground from '../components/ui/AnimatedMedicalBackground';

gsap.registerPlugin(ScrollTrigger);

export function LandingPage() {
  const pageRef = useRef(null);
  const canvasRef = useRef(null);

  const {
    timeWarpMode,
    toggleTimeWarpMode,
    setCurrentView,
    loginWithRole,
    updateSeatMetrics,
  } = useWaitingRoomStore();

  // Interactive HUD Sandbox State (Synced with Hero Canvas + KaTeX Bento + JSON Stream Bento)
  const [sandboxEar, setSandboxEar] = useState(0.32);
  const [sandboxTilt, setSandboxTilt] = useState(4);
  const [sandboxGrimace, setSandboxGrimace] = useState(0.1);
  const [sandboxClosedSec, setSandboxClosedSec] = useState(0);
  const [activePreset, setActivePreset] = useState('SAFE');

  const sleepThresholdSec =
    timeWarpMode === 'JUDGE_5S'
      ? thresholds.judgeModeSleepTimerSec
      : thresholds.realModeSleepTimerSec;

  // Real-time clinical decision state derived from sliders & thresholds.json
  const sandboxTriage = useMemo(() => {
    const eyesClosed = sandboxEar < thresholds.earThreshold;
    const criticalSlump = sandboxTilt >= thresholds.headTiltCriticalDeg;
    const highGrimace = sandboxGrimace >= thresholds.grimaceThreshold;

    if ((eyesClosed && criticalSlump) || (criticalSlump && highGrimace)) {
      return {
        status: 'CRITICAL_FAINT',
        alertLevel: 'RED',
        badgeText: 'RED (CRITICAL EMERGENCY DISPATCH)',
        shortTitle: 'CODE BLUE: ACUTE SYNCOPE / COLLAPSE',
        glowColor: 'rose',
        hexColor: '#f43f5e',
        secondaryHex: '#fb7185',
        geminiRecommendation:
          'URGENT TRIAGE DIRECTIVE: Probable vasovagal or cardiogenic syncope at Seat A4. Head slump (≥30°) combined with bilateral eye closure and facial distress. Dispatch resuscitation nurse with mobile vitals cart immediately.',
      };
    }

    if (eyesClosed && sandboxClosedSec >= sleepThresholdSec) {
      return {
        status: 'SLEEPING_WARNING',
        alertLevel: 'YELLOW',
        badgeText: 'YELLOW (NURSE CHECK-IN REQUIRED)',
        shortTitle: 'PROLONGED OCULAR CLOSURE (> THRESHOLD)',
        glowColor: 'amber',
        hexColor: '#f59e0b',
        secondaryHex: '#fbbf24',
        geminiRecommendation: `ADVISORY TRIAGE NOTE: Patient at Seat A4 has maintained continuous eye closure for ${sandboxClosedSec}s (exceeding ${sleepThresholdSec}s threshold) while neck posture remains upright (${sandboxTilt}°). Physiological sleep likely — schedule routine verbal responsiveness check.`,
      };
    }

    return {
      status: 'SAFE',
      alertLevel: 'GREEN',
      badgeText: 'GREEN (NORMAL)',
      shortTitle: 'CONSCIOUS & POSTURALLY STABLE',
      glowColor: 'emerald',
      hexColor: '#10b981',
      secondaryHex: '#34d399',
      geminiRecommendation:
        'NOMINAL TELEMETRY: Spontaneous blink cadence and upright cranio-cervical alignment verified at 60 FPS. No intervention required; continue passive Edge-AI monitoring.',
    };
  }, [sandboxEar, sandboxTilt, sandboxGrimace, sandboxClosedSec, sleepThresholdSec]);

  // Preset Trigger Handler
  const handleApplyPreset = (presetKey) => {
    setActivePreset(presetKey);
    if (presetKey === 'SAFE') {
      setSandboxEar(0.32);
      setSandboxTilt(4);
      setSandboxGrimace(0.1);
      setSandboxClosedSec(0);
      updateSeatMetrics('A4', {
        status: 'SAFE',
        alertLevel: 'GREEN',
        metrics: { ear: 0.32, headTiltDeg: 4, grimaceScore: 0.1, eyesClosedSec: 0 },
      });
    } else if (presetKey === 'SLEEP') {
      setSandboxEar(0.11);
      setSandboxTilt(11);
      setSandboxGrimace(0.15);
      setSandboxClosedSec(305);
      updateSeatMetrics('A4', {
        status: 'SLEEPING_WARNING',
        alertLevel: 'YELLOW',
        metrics: { ear: 0.11, headTiltDeg: 11, grimaceScore: 0.15, eyesClosedSec: 305 },
      });
    } else if (presetKey === 'FAINT') {
      setSandboxEar(0.06);
      setSandboxTilt(48);
      setSandboxGrimace(0.82);
      setSandboxClosedSec(6);
      updateSeatMetrics('A4', {
        status: 'CRITICAL_FAINT',
        alertLevel: 'RED',
        metrics: { ear: 0.06, headTiltDeg: 48, grimaceScore: 0.82, eyesClosedSec: 6 },
      });
    }
  };

  // HTML5 Canvas 2D Real-Time 60 FPS Wireframe Face & Posture HUD
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let frameCount = 0;

    const renderHud = () => {
      frameCount += 1;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const primaryColor = sandboxTriage.hexColor;
      const cyanColor = '#06b6d4';

      // 1. Subtle Tactical Grid Background
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // 2. Animated Horizontal Laser Scanline
      const scanY = (frameCount * 1.6) % h;
      const scanGrad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 4);
      scanGrad.addColorStop(0, 'rgba(6, 182, 212, 0)');
      scanGrad.addColorStop(0.85, 'rgba(6, 182, 212, 0.18)');
      scanGrad.addColorStop(1, primaryColor);
      ctx.fillStyle = scanGrad;
      ctx.fillRect(0, scanY - 18, w, 22);

      // 3. Corner Targeting Brackets
      const bLen = 22;
      const pad = 14;
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2;
      // Top-left
      ctx.beginPath();
      ctx.moveTo(pad, pad + bLen);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + bLen, pad);
      ctx.stroke();
      // Top-right
      ctx.beginPath();
      ctx.moveTo(w - pad - bLen, pad);
      ctx.lineTo(w - pad, pad);
      ctx.lineTo(w - pad, pad + bLen);
      ctx.stroke();
      // Bottom-left
      ctx.beginPath();
      ctx.moveTo(pad, h - pad - bLen);
      ctx.lineTo(pad, h - pad);
      ctx.lineTo(pad + bLen, h - pad);
      ctx.stroke();
      // Bottom-right
      ctx.beginPath();
      ctx.moveTo(w - pad - bLen, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.lineTo(w - pad, h - pad - bLen);
      ctx.stroke();

      // 4. Cervical Reference Vertical Axis & Shoulders
      const pivotX = w * 0.5;
      const pivotY = h * 0.78;

      // Stationary Shoulder Wireframe
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pivotX - 115, h - 18);
      ctx.quadraticCurveTo(pivotX - 65, pivotY + 4, pivotX, pivotY + 6);
      ctx.quadraticCurveTo(pivotX + 65, pivotY + 4, pivotX + 115, h - 18);
      ctx.stroke();

      // Shoulder Pose Landmarks
      [-95, 0, 95].forEach((offset) => {
        ctx.fillStyle = cyanColor;
        ctx.beginPath();
        ctx.arc(pivotX + offset, pivotY + (offset === 0 ? 6 : 12), 3.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Vertical 0-deg Normal Axis Line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, 26);
      ctx.stroke();
      ctx.restore();

      // 5. Rotated Head & 478-Point Inspired Facial Mesh
      const tiltRad = (sandboxTilt * Math.PI) / 180;
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(tiltRad);

      const headCenterY = -92;

      // Neck Vector Line
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, headCenterY + 55);
      ctx.stroke();

      // Outer Cranial Wireframe Polygon
      ctx.strokeStyle = primaryColor;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, headCenterY, 54, 68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner Biometric Mesh Tessellation Lines
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-48, headCenterY - 18);
      ctx.lineTo(48, headCenterY - 18);
      ctx.moveTo(0, headCenterY - 66);
      ctx.lineTo(0, headCenterY + 66);
      ctx.moveTo(-36, headCenterY - 45);
      ctx.lineTo(0, headCenterY + 8);
      ctx.lineTo(36, headCenterY - 45);
      ctx.moveTo(-40, headCenterY + 25);
      ctx.lineTo(0, headCenterY + 8);
      ctx.lineTo(40, headCenterY + 25);
      ctx.stroke();

      // 6. Dynamic Bilateral Eye Mesh (p1..p6 EAR Landmarks)
      const eyeOpenRadiusY = Math.max(1.2, (sandboxEar / 0.4) * 13.5);
      const eyeRadiusX = 15;
      const eyeY = headCenterY - 12;

      [-22, 22].forEach((eyeCenterX) => {
        ctx.strokeStyle = sandboxEar < thresholds.earThreshold ? '#f43f5e' : '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(eyeCenterX, eyeY, eyeRadiusX, eyeOpenRadiusY, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Draw 6 EAR Landmark Dots (p1..p6)
        const landmarkCoords = [
          [eyeCenterX - eyeRadiusX, eyeY], // p1
          [eyeCenterX - 6, eyeY - eyeOpenRadiusY], // p2
          [eyeCenterX + 6, eyeY - eyeOpenRadiusY], // p3
          [eyeCenterX + eyeRadiusX, eyeY], // p4
          [eyeCenterX + 6, eyeY + eyeOpenRadiusY], // p5
          [eyeCenterX - 6, eyeY + eyeOpenRadiusY], // p6
        ];

        landmarkCoords.forEach(([lx, ly]) => {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(lx, ly, 2, 0, Math.PI * 2);
          ctx.fill();
        });
      });

      // Nose Bridge & Tip
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, headCenterY - 14);
      ctx.lineTo(-5, headCenterY + 12);
      ctx.lineTo(5, headCenterY + 12);
      ctx.stroke();

      // Mouth / Grimace Tensor Curve
      const mouthY = headCenterY + 34;
      const grimaceCurve = sandboxGrimace >= thresholds.grimaceThreshold ? -12 : 6 - sandboxGrimace * 16;
      ctx.strokeStyle =
        sandboxGrimace >= thresholds.grimaceThreshold ? '#f43f5e' : 'rgba(6, 182, 212, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-18, mouthY);
      ctx.quadraticCurveTo(0, mouthY + grimaceCurve, 18, mouthY);
      ctx.stroke();

      ctx.restore();

      // 7. Angle Arc Indicator (θ)
      if (sandboxTilt > 1) {
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(
          pivotX,
          pivotY,
          44,
          -Math.PI / 2,
          -Math.PI / 2 + tiltRad,
          false
        );
        ctx.stroke();
      }

      // 8. Top-Left & Top-Right Telemetry Overlays inside Canvas
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('CAM_NODE: BAY-A4 [60.0 FPS]', 24, 30);
      ctx.fillStyle = primaryColor;
      ctx.fillText(`STATE: ${sandboxTriage.status}`, 24, 46);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`EAR: ${sandboxEar.toFixed(2)}`, w - 24, 30);
      ctx.fillStyle = sandboxTilt >= thresholds.headTiltCriticalDeg ? '#f43f5e' : '#e2e8f0';
      ctx.fillText(`TILT θ: ${sandboxTilt}°`, w - 24, 46);
      ctx.textAlign = 'left';

      animationFrameId = requestAnimationFrame(renderHud);
    };

    animationFrameId = requestAnimationFrame(renderHud);
    return () => cancelAnimationFrame(animationFrameId);
  }, [sandboxEar, sandboxTilt, sandboxGrimace, sandboxTriage]);

  // KaTeX Formula Renderings (Connected live to Hero slider values)
  const earFormulaSymbolicHtml = useMemo(() => {
    return katex.renderToString(
      `\\text{EAR} = \\frac{\\|p_2 - p_6\\| + \\|p_3 - p_5\\|}{2\\,\\|p_1 - p_4\\|}`,
      { displayMode: true, throwOnError: false }
    );
  }, []);

  const earFormulaLiveHtml = useMemo(() => {
    const v1 = (sandboxEar * 1.02).toFixed(2);
    const v2 = (sandboxEar * 0.98).toFixed(2);
    return katex.renderToString(
      `\\text{EAR}_{\\text{live}} = \\frac{${v1} + ${v2}}{2 \\times 1.00} = \\mathbf{${sandboxEar.toFixed(
        2
      )}} \\quad ${
        sandboxEar < thresholds.earThreshold
          ? '< 0.18\\;(\\text{CLOSED})'
          : '\\ge 0.18\\;(\\text{OPEN})'
      }`,
      { displayMode: false, throwOnError: false }
    );
  }, [sandboxEar]);

  const headTiltFormulaHtml = useMemo(() => {
    return katex.renderToString(
      `\\theta_{\\text{cervical}} = \\left|\\arctan2(\\Delta x_{\\text{nose-neck}}, \\Delta y_{\\text{nose-neck}})\\right| = \\mathbf{${sandboxTilt}^\\circ} \\quad ${
        sandboxTilt >= thresholds.headTiltCriticalDeg
          ? '\\ge 30^\\circ\\;(\\text{CRITICAL SLUMP})'
          : '< 30^\\circ\\;(\\text{STABLE})'
      }`,
      { displayMode: false, throwOnError: false }
    );
  }, [sandboxTilt]);

  // GSAP ScrollTrigger Animations
  useGSAP(
    () => {
      gsap.from('.hero-animate', {
        y: 26,
        opacity: 0,
        duration: 0.75,
        stagger: 0.1,
        ease: 'power3.out',
      });

      gsap.utils.toArray('.narrative-step').forEach((stepEl) => {
        gsap.from(stepEl, {
          scrollTrigger: {
            trigger: stepEl,
            start: 'top 84%',
            toggleActions: 'play none none reverse',
          },
          y: 42,
          opacity: 0,
          duration: 0.75,
          ease: 'power3.out',
        });
      });

      gsap.from('.bento-card-anim', {
        scrollTrigger: {
          trigger: '#bento-architecture',
          start: 'top 82%',
        },
        y: 36,
        opacity: 0,
        duration: 0.75,
        stagger: 0.12,
        ease: 'power3.out',
      });
    },
    { scope: pageRef }
  );

  // Live JSON Payload Preview Object
  const liveFirebasePayload = useMemo(
    () => ({
      nodeId: 'CCTV-EDGE-A4',
      seatId: 'A4',
      zone: 'Cardiology Priority',
      patientCode: 'PT-2026-089',
      status: sandboxTriage.status,
      alertLevel: sandboxTriage.alertLevel,
      timeWarpMode,
      metrics: {
        ear: Number(sandboxEar.toFixed(2)),
        headTiltDeg: sandboxTilt,
        grimaceScore: Number(sandboxGrimace.toFixed(2)),
        eyesClosedSec: sandboxClosedSec,
      },
      privacyGuard: 'ZERO_RAW_VIDEO_TRANSMITTED',
      latencyMs: 38,
    }),
    [sandboxEar, sandboxTilt, sandboxGrimace, sandboxClosedSec, sandboxTriage, timeWarpMode]
  );

  return (
    <div ref={pageRef} className="relative min-h-screen bg-[#060A12] text-slate-100 overflow-x-hidden">
      {/* =====================================================================
          0. ANIMATED INTERACTIVE BIOMETRIC & TELEMETRY BACKGROUND
         ===================================================================== */}
      <AnimatedMedicalBackground alertLevel={sandboxTriage.alertLevel} />

      {/* =====================================================================
          A. STICKY GLASSMORPHIC NAVBAR
         ===================================================================== */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#060A12]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/50 glow-cyan">
              <HeartPulse className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
                AegisMed <span className="text-cyan-400">Vision</span>
              </div>
              <div className="font-mono-tech text-[11px] text-slate-400">
                Edge AI Waiting Room Triage
              </div>
            </div>
          </div>

          {/* Live Status Badge with Pulsing Emerald Indicator */}
          <div className="hidden xl:inline-flex items-center gap-2.5 rounded-full border border-emerald-500/35 bg-emerald-950/35 px-3.5 py-1.5 text-xs text-emerald-200">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="font-mono-tech text-[11px] font-medium tracking-wide">
              100% Google Ecosystem • Zero-Video Privacy
            </span>
          </div>

          {/* Navigation Anchor Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <a
              href="#interactive-hud"
              className="hover:text-cyan-400 transition-colors"
            >
              Interactive HUD
            </a>
            <a
              href="#scrollytelling-workflow"
              className="hover:text-cyan-400 transition-colors"
            >
              Scrollytelling Workflow
            </a>
            <a
              href="#bento-architecture"
              className="hover:text-cyan-400 transition-colors"
            >
              Bento Architecture
            </a>
            <a
              href="#math-logic"
              className="hover:text-cyan-400 transition-colors"
            >
              Math &amp; Logic
            </a>
          </nav>

          {/* Portal CTA */}
          <div className="flex items-center gap-3">
            <MagneticButton
              variant="primary"
              onClick={() => setCurrentView('LOGIN')}
              className="px-4 py-2 text-xs sm:text-sm"
            >
              <span>Open System Portal</span>
              <ArrowRight className="h-4 w-4" />
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* =====================================================================
          B. SPLIT HERO SECTION WITH INTERACTIVE AI VISION HUD SANDBOX
         ===================================================================== */}
      <section
        id="interactive-hud"
        className="relative z-10 mx-auto max-w-7xl px-6 pt-12 pb-20 lg:pt-16"
      >
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          {/* Left Column: Headline + Dual Action Buttons */}
          <div className="lg:col-span-6 space-y-6">
            <div className="hero-animate inline-flex items-center gap-2 rounded-full border border-cyan-500/35 bg-cyan-950/40 px-3.5 py-1.5 text-xs text-cyan-300">
              <Radio className="h-3.5 w-3.5 animate-pulse text-cyan-400" />
              <span className="font-mono-tech uppercase tracking-wider">
                60 FPS MediaPipe Vision • Firebase RTDB • Gemini Flash
              </span>
            </div>

            <h1 className="hero-animate font-display text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[54px]">
              Detect Silent Waiting-Room{' '}
              <span className="bg-gradient-to-r from-cyan-400 via-emerald-300 to-rose-400 bg-clip-text text-transparent">
                Syncope &amp; Collapse
              </span>{' '}
              Before Seconds Turn Fatal.
            </h1>

            <p className="hero-animate text-base leading-relaxed text-slate-300 sm:text-lg">
              In overcrowded emergency waiting bays, a slumping cardiac patient looks identical to a
              sleeping visitor from across the room.{' '}
              <strong className="font-semibold text-white">AegisMed Vision</strong> runs 60 FPS
              facial &amp; skeletal biomechanics on the Edge to separate benign rest from acute
              syncope—triggering Code Blue intervention in under 45 milliseconds.
            </p>

            {/* Primary & Secondary Judge Instant Demo CTAs */}
            <div className="hero-animate flex flex-wrap items-center gap-4 pt-2">
              <MagneticButton
                variant="primary"
                onClick={() => setCurrentView('LOGIN')}
                className="px-6 py-3.5 text-sm sm:text-base"
              >
                <span>Open System Portal</span>
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>

              <MagneticButton
                variant="secondary"
                onClick={() =>
                  loginWithRole({
                    role: 'FRONTDESK',
                    user: 'Competition Judge (Instant Demo)',
                    activeSeatId: 'A4',
                    isJudgeBypass: true,
                  })
                }
                className="px-5 py-3.5 text-sm sm:text-base border-emerald-500/50 text-emerald-300"
              >
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <span>Judge Instant Demo</span>
              </MagneticButton>
            </div>

            {/* Key Architectural Highlights Strip */}
            <div className="hero-animate grid grid-cols-3 gap-3 pt-4">
              <div className="glass-panel rounded-xl p-3.5">
                <div className="font-mono-tech text-[11px] text-slate-400">OCULAR EAR LIMIT</div>
                <div className="mt-1 font-mono-tech text-xl font-bold text-cyan-300">
                  &lt; {thresholds.earThreshold}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">6-Point Euclidean Ratio</div>
              </div>
              <div className="glass-panel rounded-xl p-3.5">
                <div className="font-mono-tech text-[11px] text-slate-400">HEAD SLUMP LIMIT</div>
                <div className="mt-1 font-mono-tech text-xl font-bold text-rose-400">
                  &ge; {thresholds.headTiltCriticalDeg}&deg;
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">Acute Syncope Vector</div>
              </div>
              <div className="glass-panel rounded-xl p-3.5">
                <div className="font-mono-tech text-[11px] text-slate-400">EDGE LATENCY</div>
                <div className="mt-1 font-mono-tech text-xl font-bold text-emerald-300">
                  &lt; 45ms
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">1KB JSON Telemetry</div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive AI Vision HUD Sandbox */}
          <div className="hero-animate lg:col-span-6">
            <TiltBentoCard
              glowColor={sandboxTriage.glowColor}
              maxTilt={4}
              className={`p-5 sm:p-6 ${
                sandboxTriage.alertLevel === 'RED'
                  ? 'animate-code-blue'
                  : sandboxTriage.alertLevel === 'YELLOW'
                  ? 'glow-amber'
                  : 'glow-cyan'
              }`}
            >
              {/* Monitor Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <Eye className="h-5 w-5 text-cyan-400" />
                  <div>
                    <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                      Interactive AI Vision HUD Sandbox
                    </h2>
                    <p className="text-xs text-slate-400">
                      Test live Edge-AI posture &amp; ocular triage algorithms below
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 font-mono-tech text-[11px] font-bold uppercase tracking-wider ${
                    sandboxTriage.alertLevel === 'RED'
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-500/60'
                      : sandboxTriage.alertLevel === 'YELLOW'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-500/60'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                  }`}
                >
                  {sandboxTriage.badgeText}
                </span>
              </div>

              {/* HTML5 Canvas 2D Real-Time Wireframe Mesh */}
              <div className="relative mt-4 overflow-hidden rounded-xl border border-slate-800 bg-[#050811]">
                <canvas
                  ref={canvasRef}
                  width={540}
                  height={250}
                  className="w-full h-[230px] sm:h-[250px] block"
                />
                {/* Live Status Overlay Banner */}
                <div className="flex items-center justify-between border-t border-slate-800/90 bg-slate-950/90 px-4 py-2 font-mono-tech text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        sandboxTriage.alertLevel === 'RED'
                          ? 'bg-rose-500 animate-ping'
                          : sandboxTriage.alertLevel === 'YELLOW'
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                    />
                    <span className="font-bold text-white">{sandboxTriage.shortTitle}</span>
                  </div>
                  <span className="text-slate-400">
                    GRIMACE: <strong className="text-cyan-300">{sandboxGrimace.toFixed(2)}</strong>
                  </span>
                </div>
              </div>

              {/* 3 Scenario Preset Buttons */}
              <div className="mt-4">
                <div className="mb-2 font-mono-tech text-[11px] uppercase tracking-wider text-slate-400">
                  Clinical Scenario Presets (1-Click Judge Test):
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('SAFE')}
                    className={`rounded-xl border px-3 py-2 text-left font-mono-tech text-xs transition cursor-pointer ${
                      activePreset === 'SAFE'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="font-bold">1. Conscious Patient (Safe)</div>
                    <div className="mt-0.5 text-[10px] opacity-80">EAR 0.32 • Tilt 4&deg; • 0s</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApplyPreset('SLEEP')}
                    className={`rounded-xl border px-3 py-2 text-left font-mono-tech text-xs transition cursor-pointer ${
                      activePreset === 'SLEEP'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-amber-500/40'
                    }`}
                  >
                    <div className="font-bold">2. Sleeping &gt; 5m (Yellow)</div>
                    <div className="mt-0.5 text-[10px] opacity-80">EAR 0.11 • Tilt 11&deg; • 305s</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApplyPreset('FAINT')}
                    className={`rounded-xl border px-3 py-2 text-left font-mono-tech text-xs transition cursor-pointer ${
                      activePreset === 'FAINT'
                        ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-rose-500/40'
                    }`}
                  >
                    <div className="font-bold">3. Sudden Faint / Syncope</div>
                    <div className="mt-0.5 text-[10px] opacity-80">EAR 0.06 • Tilt 48&deg; • Red</div>
                  </button>
                </div>
              </div>

              {/* 3 Interactive Range Sliders */}
              <div className="mt-4 space-y-3 rounded-xl border border-slate-800/90 bg-slate-950/65 p-4">
                <div>
                  <div className="flex justify-between font-mono-tech text-xs">
                    <span className="text-slate-300">Eye Aspect Ratio [0.04 - 0.40]</span>
                    <span
                      className={
                        sandboxEar < thresholds.earThreshold
                          ? 'font-bold text-rose-400'
                          : 'font-bold text-emerald-300'
                      }
                    >
                      EAR = {sandboxEar.toFixed(2)}{' '}
                      {sandboxEar < thresholds.earThreshold ? '(CLOSED)' : '(OPEN)'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.04"
                    max="0.40"
                    step="0.01"
                    value={sandboxEar}
                    onChange={(e) => {
                      setActivePreset('CUSTOM');
                      setSandboxEar(parseFloat(e.target.value));
                    }}
                    className="hud-slider mt-1.5 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-tech text-xs">
                    <span className="text-slate-300">Head Slump Angle [0&deg; - 60&deg;]</span>
                    <span
                      className={
                        sandboxTilt >= thresholds.headTiltCriticalDeg
                          ? 'font-bold text-rose-400'
                          : 'font-bold text-cyan-300'
                      }
                    >
                      &theta; = {sandboxTilt}&deg;{' '}
                      {sandboxTilt >= thresholds.headTiltCriticalDeg
                        ? '(CRITICAL SLUMP)'
                        : '(STABLE)'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="60"
                    step="1"
                    value={sandboxTilt}
                    onChange={(e) => {
                      setActivePreset('CUSTOM');
                      setSandboxTilt(parseInt(e.target.value, 10));
                    }}
                    className="hud-slider mt-1.5 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-tech text-xs">
                    <span className="text-slate-300">Closed Timer [0s - 360s]</span>
                    <span
                      className={
                        sandboxClosedSec >= sleepThresholdSec
                          ? 'font-bold text-amber-300'
                          : 'font-bold text-cyan-300'
                      }
                    >
                      {sandboxClosedSec}s (Threshold: {sleepThresholdSec}s)
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="360"
                    step="1"
                    value={sandboxClosedSec}
                    onChange={(e) => {
                      setActivePreset('CUSTOM');
                      setSandboxClosedSec(parseInt(e.target.value, 10));
                    }}
                    className="hud-slider mt-1.5 w-full"
                  />
                </div>
              </div>
            </TiltBentoCard>
          </div>
        </div>
      </section>

      {/* =====================================================================
          C. GSAP SCROLLTRIGGER NARRATIVE SECTION ("HOW EDGE TRIAGE WORKS")
         ===================================================================== */}
      <section
        id="scrollytelling-workflow"
        className="relative z-10 mx-auto max-w-7xl px-6 py-20 border-t border-slate-800/70"
      >
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-950/30 px-3.5 py-1 font-mono-tech text-xs text-cyan-300">
            <Cpu className="h-3.5 w-3.5" />
            <span>SCROLLYTELLING CLINICAL WORKFLOW</span>
          </div>
          <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            How Autonomous Edge Triage Works
          </h2>
          <p className="mt-2 text-sm text-slate-400 sm:text-base">
            From 60 FPS optical landmark extraction in the waiting bay to AI-assisted nurse
            intervention in under 45 milliseconds.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-3">
          {/* Step 01 */}
          <TiltBentoCard
            glowColor="cyan"
            className="narrative-step p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-3 py-1 font-mono-tech text-xs font-bold text-cyan-300">
                  STEP 01 • 60 FPS EDGE VISION
                </span>
                <Eye className="h-5 w-5 text-cyan-400" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-white">
                Multi-Metric Edge Vision (60 FPS)
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                MediaPipe <code className="text-cyan-300">FaceLandmarker</code> &amp;{' '}
                <code className="text-cyan-300">PoseLandmarker</code> track 478 3D facial mesh
                coordinates and 33 cervical/shoulder skeletal landmarks locally inside the browser
                via WebGL GPU acceleration.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 font-mono-tech text-xs text-slate-300 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Ocular Mesh Points:</span>
                <span className="text-cyan-300">p1..p6 Bilateral</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cervical Vector:</span>
                <span className="text-emerald-300">Nose-to-Clavicle &theta;</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nociceptive Grimace:</span>
                <span className="text-amber-300">Brow + Mouth Blendshapes</span>
              </div>
            </div>
          </TiltBentoCard>

          {/* Step 02 */}
          <TiltBentoCard
            glowColor="amber"
            className="narrative-step p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-amber-500/15 border border-amber-500/40 px-3 py-1 font-mono-tech text-xs font-bold text-amber-300">
                  STEP 02 • CLINICAL DECISION TREE
                </span>
                <Sliders className="h-5 w-5 text-amber-400" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-white">
                Tiered Clinical Decision Logic
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Eliminates false alarms by separating benign natural sleep (eyes closed &gt; 5m with
                stable upright neck posture &rarr;{' '}
                <span className="text-amber-300 font-semibold">Yellow Check-in Alert</span>) from
                acute syncope or cardiac collapse (eyes closed + sudden head slump &ge; 30&deg; or
                pain grimace &rarr;{' '}
                <span className="text-rose-400 font-semibold">Instant Red Code Blue</span>).
              </p>
            </div>

            <div className="mt-6 space-y-2 font-mono-tech text-xs">
              <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-amber-200">
                IF EAR &lt; 0.18 FOR &gt; 5m &amp; &theta; &lt; 30&deg; &rarr; YELLOW
              </div>
              <div className="rounded-lg border border-rose-500/50 bg-rose-950/35 px-3 py-2 text-rose-200">
                IF EAR &lt; 0.18 &amp; &theta; &ge; 30&deg; (SLUMP) &rarr; RED CODE BLUE
              </div>
            </div>
          </TiltBentoCard>

          {/* Step 03 */}
          <TiltBentoCard
            glowColor="emerald"
            className="narrative-step p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-1 font-mono-tech text-xs font-bold text-emerald-300">
                  STEP 03 • CLOUD &amp; GEMINI TRIAGE
                </span>
                <Database className="h-5 w-5 text-emerald-400" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-white">
                Zero-Video Firebase RTDB Sync
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Raw video never leaves the camera browser. Only a 1KB anonymized JSON telemetry
                packet is pushed to Firebase Realtime Database in &lt;45ms, triggering Web Audio EKG
                alarms and Gemini Flash triage instructions at the Nurse Frontdesk.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 font-mono-tech text-xs text-emerald-300">
              <div className="flex items-center justify-between">
                <span>PACKET SIZE: 0.94 KB</span>
                <span>SYNC: &lt; 45ms</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Smart Throttler: State-Change Instant Push + 1.5s Heartbeat
              </div>
            </div>
          </TiltBentoCard>
        </div>
      </section>

      {/* =====================================================================
          D. ASYMMETRIC BENTO GRID SECTION (12-COLUMN WITH TILTBENTOCARD)
         ===================================================================== */}
      <section
        id="bento-architecture"
        className="relative z-10 mx-auto max-w-7xl px-6 pb-24 pt-6"
      >
        <div id="math-logic" className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono-tech text-xs uppercase tracking-widest text-cyan-400">
              12-Column Asymmetric Bento Telemetry Architecture
            </span>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              Mathematical Rigor &amp; Google Cloud Ecosystem
            </h2>
          </div>
          <span className="font-mono-tech text-xs text-slate-400">
            Interactive 3D Perspective Tilt • Live KaTeX &amp; JSON Binding
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* CARD 1 (col-span-7): Live Mathematical Foundation (KaTeX Integration) */}
          <TiltBentoCard
            glowColor="cyan"
            className="bento-card-anim lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
                    <Brain className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Live Mathematical Foundation (KaTeX Engine)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Connected in real time to your Hero HUD Sandbox sliders above
                    </p>
                  </div>
                </div>
                <span className="rounded-md bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-1 font-mono-tech text-[11px] text-cyan-300">
                  Euclidean Biometrics
                </span>
              </div>

              {/* Symbolic EAR Equation */}
              <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/80 p-4 overflow-x-auto">
                <div className="font-mono-tech text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  1. Eye Aspect Ratio (Soukupová &amp; Čech 6-Landmark Metric):
                </div>
                <div
                  className="text-cyan-300 text-sm"
                  dangerouslySetInnerHTML={{ __html: earFormulaSymbolicHtml }}
                />
                <div
                  className="mt-2 border-t border-slate-800/80 pt-2.5 text-xs text-emerald-300"
                  dangerouslySetInnerHTML={{ __html: earFormulaLiveHtml }}
                />
              </div>

              {/* Head Tilt Angle Equation */}
              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-4 overflow-x-auto">
                <div className="font-mono-tech text-[11px] uppercase tracking-wider text-slate-400 mb-2">
                  2. Cervical Slump Vector Angle (&theta;):
                </div>
                <div
                  className="text-xs text-rose-300"
                  dangerouslySetInnerHTML={{ __html: headTiltFormulaHtml }}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono-tech">
              <span>Move Hero sliders to dynamically recompute KaTeX variables</span>
              <span className="text-cyan-300">
                Current: EAR={sandboxEar.toFixed(2)} | &theta;={sandboxTilt}&deg;
              </span>
            </div>
          </TiltBentoCard>

          {/* CARD 2 (col-span-5): 100% Zero-Video Cloud Privacy */}
          <TiltBentoCard
            glowColor="emerald"
            className="bento-card-anim lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      100% Zero-Video Cloud Privacy
                    </h3>
                    <p className="text-xs text-slate-400">
                      Strict hardware-level optical isolation
                    </p>
                  </div>
                </div>
                <Lock className="h-4 w-4 text-emerald-400" />
              </div>

              {/* Visual Firewall Diagram */}
              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/25 p-3.5">
                  <div className="flex items-center justify-between font-mono-tech text-xs text-rose-300 font-bold">
                    <span className="flex items-center gap-2">
                      <Ban className="h-4 w-4 text-rose-400" />
                      RAW CAMERA RGB FRAMES (1080p)
                    </span>
                    <span className="rounded bg-rose-500/30 px-2 py-0.5 text-[10px]">
                      BLOCKED AT EDGE
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Processed exclusively in volatile WebGL tensor memory; dropped immediately after
                    each 16.6ms frame cycle.
                  </p>
                </div>

                <div className="flex items-center justify-center font-mono-tech text-[11px] text-cyan-400 py-1">
                  &darr; LOCAL EDGE FIREWALL (ANONYMIZED VECTOR EXTRACTION) &darr;
                </div>

                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3.5">
                  <div className="flex items-center justify-between font-mono-tech text-xs text-emerald-300 font-bold">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      1KB TELEMETRY SCALARS ONLY
                    </span>
                    <span className="rounded bg-emerald-500/30 px-2 py-0.5 text-[10px]">
                      FIREBASE RTDB PASS
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Only floating-point scalars (<code className="text-emerald-200">ear</code>,{' '}
                    <code className="text-emerald-200">headTiltDeg</code>,{' '}
                    <code className="text-emerald-200">grimaceScore</code>) cross the network.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-lg bg-slate-950/80 px-3.5 py-2 font-mono-tech text-[11px] text-slate-400">
              HIPAA / GDPR &amp; Hospital IRB Compliant by Design
            </div>
          </TiltBentoCard>

          {/* CARD 3 (col-span-4): Judge Time-Warp Engine (5m -> 5s) */}
          <TiltBentoCard
            glowColor="amber"
            className="bento-card-anim lg:col-span-4 p-6 sm:p-7 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Judge Time-Warp Engine
                    </h3>
                    <p className="text-xs text-slate-400">5m Clinical &rarr; 5s Demo</p>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-300">
                In a real hospital, sleeping alerts trigger after{' '}
                <strong className="text-white">300 seconds (5 minutes)</strong> of continuous eye
                closure. Enable <strong className="text-amber-300">Judge Time-Warp</strong> so
                competition evaluators can verify prolonged-sleep detection in just{' '}
                <strong className="text-amber-300">5 seconds</strong>.
              </p>

              <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                <div className="flex items-center justify-between font-mono-tech text-xs">
                  <span className="text-slate-400">ACTIVE STORE TIMER:</span>
                  <span
                    className={
                      timeWarpMode === 'JUDGE_5S'
                        ? 'font-bold text-amber-300'
                        : 'font-bold text-emerald-300'
                    }
                  >
                    {timeWarpMode === 'JUDGE_5S' ? '5 SECONDS (JUDGE)' : '300 SECONDS (REAL)'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={toggleTimeWarpMode}
                  className="mt-3 w-full rounded-xl border border-amber-400/50 bg-amber-500/15 py-2.5 font-mono-tech text-xs font-bold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                >
                  Toggle Mode: {timeWarpMode === 'JUDGE_5S' ? 'Switch to Real 5m' : 'Switch to Judge 5s'}
                </button>
              </div>
            </div>

            <div className="mt-4 font-mono-tech text-[11px] text-slate-400">
              Synced globally via <code className="text-cyan-300">useWaitingRoomStore</code>
            </div>
          </TiltBentoCard>

          {/* CARD 4 (col-span-8): Real-Time Firebase JSON Stream & Gemini Triage Preview */}
          <TiltBentoCard
            glowColor="cyan"
            className="bento-card-anim lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
                  <Terminal className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Real-Time Firebase RTDB Stream &amp; Gemini Flash Triage
                  </h3>
                  <p className="text-xs text-slate-400">
                    Live telemetry payload &amp; generative clinical directive
                  </p>
                </div>
              </div>
              <span className="font-mono-tech text-xs text-emerald-300">
                /waitingRoom/seats/A4.json
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
              {/* JSON Payload Stream */}
              <div className="md:col-span-7 rounded-xl border border-slate-800 bg-[#04070E] p-4 font-mono-tech text-xs text-cyan-300 overflow-x-auto">
                <pre className="leading-relaxed">
                  {JSON.stringify(liveFirebasePayload, null, 2)}
                </pre>
              </div>

              {/* Gemini AI Triage Synthesis Box */}
              <div className="md:col-span-5 flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                <div>
                  <div className="flex items-center gap-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    <span>Gemini 2.5 Flash Triage Output</span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-200">
                    {sandboxTriage.geminiRecommendation}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-3 flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] text-slate-400">
                    AUTO-DISPATCH READY
                  </span>
                  <MagneticButton
                    variant="cyan"
                    onClick={() => setCurrentView('LOGIN')}
                    className="px-3 py-1.5 text-xs"
                  >
                    <span>Open Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </MagneticButton>
                </div>
              </div>
            </div>
          </TiltBentoCard>
        </div>
      </section>
    </div>
  );
}

export default LandingPage;
