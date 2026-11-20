import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import katex from 'katex';
import {
  ArrowRight,
  Ban,
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Eye,
  HeartPulse,
  Lock,
  Radio,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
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

  // State Simulasi Interaktif (Tersinkronisasi dengan Canvas Hero, Rumus KaTeX, dan JSON Stream)
  const [sandboxEar, setSandboxEar] = useState(0.32);
  const [sandboxTilt, setSandboxTilt] = useState(4);
  const [sandboxGrimace, setSandboxGrimace] = useState(0.1);
  const [sandboxClosedSec, setSandboxClosedSec] = useState(0);
  const [activePreset, setActivePreset] = useState('SAFE');

  const sleepThresholdSec =
    timeWarpMode === 'JUDGE_5S'
      ? thresholds.judgeModeSleepTimerSec
      : thresholds.realModeSleepTimerSec;

  // Keputusan klinis real-time berdasarkan slider & thresholds.json
  const sandboxTriage = useMemo(() => {
    const eyesClosed = sandboxEar < thresholds.earThreshold;
    const criticalSlump = sandboxTilt >= thresholds.headTiltCriticalDeg;
    const highGrimace = sandboxGrimace >= thresholds.grimaceThreshold;

    if ((eyesClosed && criticalSlump) || (criticalSlump && highGrimace)) {
      return {
        status: 'CRITICAL_FAINT',
        alertLevel: 'RED',
        badgeText: 'DARURAT • CODE BLUE',
        shortTitle: 'TERDETEKSI PINGSAN / TERKULAI',
        glowColor: 'rose',
        hexColor: '#f43f5e',
        secondaryHex: '#fb7185',
        geminiRecommendation:
          'TINDAKAN SEGERA: Indikasi pingsan mendadak di Kursi A4. Kepala terkulai (≥30°) disertai mata tertutup dan ekspresi kesakitan. Segera kirim perawat dengan peralatan pemeriksaan tanda vital.',
      };
    }

    if (eyesClosed && sandboxClosedSec >= sleepThresholdSec) {
      return {
        status: 'SLEEPING_WARNING',
        alertLevel: 'YELLOW',
        badgeText: 'PERHATIAN • TERTIDUR',
        shortTitle: 'MATA TERTUTUP TERLALU LAMA',
        glowColor: 'amber',
        hexColor: '#f59e0b',
        secondaryHex: '#fbbf24',
        geminiRecommendation: `CATATAN PEMANTAUAN: Pasien di Kursi A4 memejamkan mata selama ${sandboxClosedSec} detik (melewati batas ${sleepThresholdSec} detik) dengan posisi leher tetap tegak (${sandboxTilt}°). Kemungkinan tertidur — jadwalkan pengecekan respons singkat oleh perawat.`,
      };
    }

    return {
      status: 'SAFE',
      alertLevel: 'GREEN',
      badgeText: 'AMAN • NORMAL',
      shortTitle: 'SADAR & POSTUR STABIL',
      glowColor: 'emerald',
      hexColor: '#10b981',
      secondaryHex: '#34d399',
      geminiRecommendation:
        'KONDISI NORMAL: Kedipan mata dan posisi kepala terpantau stabil pada 60 FPS. Tidak diperlukan tindakan darurat; sistem terus memantau secara pasif.',
    };
  }, [sandboxEar, sandboxTilt, sandboxGrimace, sandboxClosedSec, sleepThresholdSec]);

  // Preset 1-Klik untuk Demo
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

  // HTML5 Canvas 2D Real-Time 60 FPS Wireframe Wajah & Postur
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

      // 1. Grid Halus
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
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

      // 2. Garis Pemindai Laser Horizontal
      const scanY = (frameCount * 1.5) % h;
      const scanGrad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 4);
      scanGrad.addColorStop(0, 'rgba(6, 182, 212, 0)');
      scanGrad.addColorStop(0.85, 'rgba(6, 182, 212, 0.16)');
      scanGrad.addColorStop(1, primaryColor);
      ctx.fillStyle = scanGrad;
      ctx.fillRect(0, scanY - 18, w, 22);

      // 3. Bracket Sudut Kamera
      const bLen = 20;
      const pad = 14;
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, pad + bLen);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + bLen, pad);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w - pad - bLen, pad);
      ctx.lineTo(w - pad, pad);
      ctx.lineTo(w - pad, pad + bLen);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pad, h - pad - bLen);
      ctx.lineTo(pad, h - pad);
      ctx.lineTo(pad + bLen, h - pad);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w - pad - bLen, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.lineTo(w - pad, h - pad - bLen);
      ctx.stroke();

      // 4. Sumbu Leher & Bahu
      const pivotX = w * 0.5;
      const pivotY = h * 0.78;

      ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pivotX - 115, h - 18);
      ctx.quadraticCurveTo(pivotX - 65, pivotY + 4, pivotX, pivotY + 6);
      ctx.quadraticCurveTo(pivotX + 65, pivotY + 4, pivotX + 115, h - 18);
      ctx.stroke();

      [-95, 0, 95].forEach((offset) => {
        ctx.fillStyle = cyanColor;
        ctx.beginPath();
        ctx.arc(pivotX + offset, pivotY + (offset === 0 ? 6 : 12), 3.5, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, 26);
      ctx.stroke();
      ctx.restore();

      // 5. Mesh Kepala & Kemiringan
      const tiltRad = (sandboxTilt * Math.PI) / 180;
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(tiltRad);

      const headCenterY = -92;

      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, headCenterY + 55);
      ctx.stroke();

      ctx.strokeStyle = primaryColor;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, headCenterY, 54, 68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(6, 182, 212, 0.25)';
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

      // 6. Titik Landmark Mata (EAR p1..p6)
      const eyeOpenRadiusY = Math.max(1.2, (sandboxEar / 0.4) * 13.5);
      const eyeRadiusX = 15;
      const eyeY = headCenterY - 12;

      [-22, 22].forEach((eyeCenterX) => {
        ctx.strokeStyle = sandboxEar < thresholds.earThreshold ? '#f43f5e' : '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(eyeCenterX, eyeY, eyeRadiusX, eyeOpenRadiusY, 0, 0, Math.PI * 2);
        ctx.stroke();

        const landmarkCoords = [
          [eyeCenterX - eyeRadiusX, eyeY],
          [eyeCenterX - 6, eyeY - eyeOpenRadiusY],
          [eyeCenterX + 6, eyeY - eyeOpenRadiusY],
          [eyeCenterX + eyeRadiusX, eyeY],
          [eyeCenterX + 6, eyeY + eyeOpenRadiusY],
          [eyeCenterX - 6, eyeY + eyeOpenRadiusY],
        ];

        landmarkCoords.forEach(([lx, ly]) => {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(lx, ly, 2, 0, Math.PI * 2);
          ctx.fill();
        });
      });

      // Hidung
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, headCenterY - 14);
      ctx.lineTo(-5, headCenterY + 12);
      ctx.lineTo(5, headCenterY + 12);
      ctx.stroke();

      // Ekspresi Mulut
      const mouthY = headCenterY + 34;
      const grimaceCurve =
        sandboxGrimace >= thresholds.grimaceThreshold ? -12 : 6 - sandboxGrimace * 16;
      ctx.strokeStyle =
        sandboxGrimace >= thresholds.grimaceThreshold ? '#f43f5e' : 'rgba(6, 182, 212, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-18, mouthY);
      ctx.quadraticCurveTo(0, mouthY + grimaceCurve, 18, mouthY);
      ctx.stroke();

      ctx.restore();

      // 7. Indikator Sudut Kemiringan (θ)
      if (sandboxTilt > 1) {
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 44, -Math.PI / 2, -Math.PI / 2 + tiltRad, false);
        ctx.stroke();
      }

      // 8. Overlay Telemetri Ringkas
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('KAMERA: KURSI-A4 [60 FPS]', 24, 30);
      ctx.fillStyle = primaryColor;
      ctx.fillText(`STATUS: ${sandboxTriage.alertLevel}`, 24, 46);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`EAR: ${sandboxEar.toFixed(2)}`, w - 24, 30);
      ctx.fillStyle = sandboxTilt >= thresholds.headTiltCriticalDeg ? '#f43f5e' : '#e2e8f0';
      ctx.fillText(`MIRING: ${sandboxTilt}°`, w - 24, 46);
      ctx.textAlign = 'left';

      animationFrameId = requestAnimationFrame(renderHud);
    };

    animationFrameId = requestAnimationFrame(renderHud);
    return () => cancelAnimationFrame(animationFrameId);
  }, [sandboxEar, sandboxTilt, sandboxGrimace, sandboxTriage]);

  // Rumus KaTeX Real-Time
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
      `\\text{EAR}_{\\text{aktif}} = \\frac{${v1} + ${v2}}{2 \\times 1.00} = \\mathbf{${sandboxEar.toFixed(
        2
      )}} \\quad ${
        sandboxEar < thresholds.earThreshold
          ? '< 0.18\\;(\\text{TERTUTUP})'
          : '\\ge 0.18\\;(\\text{TERBUKA})'
      }`,
      { displayMode: false, throwOnError: false }
    );
  }, [sandboxEar]);

  const headTiltFormulaHtml = useMemo(() => {
    return katex.renderToString(
      `\\theta_{\\text{leher}} = \\left|\\arctan2(\\Delta x, \\Delta y)\\right| = \\mathbf{${sandboxTilt}^\\circ} \\quad ${
        sandboxTilt >= thresholds.headTiltCriticalDeg
          ? '\\ge 30^\\circ\\;(\\text{TERKULAI})'
          : '< 30^\\circ\\;(\\text{TEGAK})'
      }`,
      { displayMode: false, throwOnError: false }
    );
  }, [sandboxTilt]);

  // Animasi GSAP ScrollTrigger
  useGSAP(
    () => {
      gsap.from('.hero-animate', {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
      });

      gsap.utils.toArray('.narrative-step').forEach((stepEl) => {
        gsap.from(stepEl, {
          scrollTrigger: {
            trigger: stepEl,
            start: 'top 86%',
            toggleActions: 'play none none reverse',
          },
          y: 32,
          opacity: 0,
          duration: 0.65,
          ease: 'power3.out',
        });
      });

      gsap.from('.bento-card-anim', {
        scrollTrigger: {
          trigger: '#arsitektur',
          start: 'top 84%',
        },
        y: 28,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
        ease: 'power3.out',
      });
    },
    { scope: pageRef }
  );

  // Pratinjau Payload JSON Firebase
  const liveFirebasePayload = useMemo(
    () => ({
      nodeId: 'CCTV-RUANG-A4',
      kursi: 'A4',
      zona: 'Prioritas Kardiologi',
      status: sandboxTriage.status,
      tingkatPeringatan: sandboxTriage.alertLevel,
      metrik: {
        ear: Number(sandboxEar.toFixed(2)),
        kemiringanKepalaDeg: sandboxTilt,
        skorNyeri: Number(sandboxGrimace.toFixed(2)),
        durasiTertutupDetik: sandboxClosedSec,
      },
      privasi: 'TANPA_VIDEO_MENTAH',
      latensiMs: 38,
    }),
    [sandboxEar, sandboxTilt, sandboxGrimace, sandboxClosedSec, sandboxTriage]
  );

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen bg-[#060A12] text-slate-100 overflow-x-hidden"
    >
      {/* Background Animasi Biometrik & EKG Reaktif */}
      <AnimatedMedicalBackground alertLevel={sandboxTriage.alertLevel} />

      {/* =====================================================================
          1. NAVBAR RINGKAS & TERFOKUS
         ===================================================================== */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#060A12]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          {/* Logo & Nama Website */}
          <a href="#simulasi" className="flex items-center gap-3 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/50 glow-cyan transition-transform group-hover:scale-105">
              <HeartPulse className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <div className="font-display text-lg font-bold tracking-tight text-white">
                Waiting <span className="text-cyan-400">Guard</span>
              </div>
              <div className="text-xs text-slate-400">Pemantau AI Ruang Tunggu</div>
            </div>
          </a>

          {/* Navigasi Utama (3 Tautan Inti) */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#simulasi" className="hover:text-cyan-300 transition-colors">
              Simulasi Live
            </a>
            <a href="#cara-kerja" className="hover:text-cyan-300 transition-colors">
              Cara Kerja
            </a>
            <a href="#arsitektur" className="hover:text-cyan-300 transition-colors">
              Privasi &amp; Data
            </a>
          </nav>

          {/* Tombol Aksi Utama */}
          <div className="flex items-center gap-3">
            <MagneticButton
              variant="primary"
              onClick={() => setCurrentView('LOGIN')}
              className="px-4 py-2.5 text-sm font-semibold"
            >
              <span>Buka Portal</span>
              <ArrowRight className="h-4 w-4" />
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* =====================================================================
          2. HERO SECTION — HIERARKI VISUAL TAJAM & SIMULASI INTERAKTIF
         ===================================================================== */}
      <section
        id="simulasi"
        className="relative z-10 mx-auto max-w-7xl px-6 pt-14 pb-24 lg:pt-20 lg:pb-28"
      >
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          {/* Kolom Kiri: Headline Singkat, Penjelasan Jelas, CTA, Angka Kunci */}
          <div className="lg:col-span-6 space-y-7">
            <div className="hero-animate inline-flex items-center gap-2.5 rounded-full border border-cyan-500/30 bg-cyan-950/50 px-4 py-1.5 text-xs font-medium text-cyan-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span>Sistem Pemantauan Darurat Ruang Tunggu • 100% Tanpa Video</span>
            </div>

            {/* Judul Utama Singkat & Langsung ke Inti */}
            <h1 className="hero-animate font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[56px]">
              <span className="bg-gradient-to-r from-cyan-300 via-emerald-300 to-cyan-400 bg-clip-text text-transparent">
                Waiting Guard.
              </span>
              <span className="mt-2 block text-white">
                Deteksi Pasien Pingsan Lebih Cepat.
              </span>
            </h1>

            {/* Subheadline Ringkas & Mudah Dibaca */}
            <p className="hero-animate max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Kamera AI real-time untuk ruang tunggu rumah sakit. Membedakan pasien yang sekadar
              tertidur dari kondisi pingsan mendadak, lalu mengirim peringatan instan ke meja
              perawat.
            </p>

            {/* Hierarki Tombol CTA (Utama & Sekunder) */}
            <div className="hero-animate flex flex-wrap items-center gap-4 pt-1">
              <MagneticButton
                variant="primary"
                onClick={() => setCurrentView('LOGIN')}
                className="px-6 py-3.5 text-sm font-semibold sm:text-base"
              >
                <span>Buka Portal Sistem</span>
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>

              <MagneticButton
                variant="secondary"
                onClick={() =>
                  loginWithRole({
                    role: 'FRONTDESK',
                    user: 'Demo Cepat (Mode Evaluasi)',
                    activeSeatId: 'A4',
                    isJudgeBypass: true,
                  })
                }
                className="px-5 py-3.5 text-sm font-medium sm:text-base border-emerald-500/45 text-emerald-200 hover:bg-emerald-950/40"
              >
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <span>Coba Demo Cepat</span>
              </MagneticButton>
            </div>

            {/* 3 Ringkasan Metrik Utama yang Rapi & Terbaca */}
            <div className="hero-animate grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-7">
              <div>
                <div className="font-mono-tech text-2xl font-bold text-cyan-300 sm:text-3xl">
                  &lt; 45 md
                </div>
                <div className="mt-1 text-xs text-slate-400 sm:text-sm">Respon Peringatan</div>
              </div>
              <div>
                <div className="font-mono-tech text-2xl font-bold text-emerald-300 sm:text-3xl">
                  100%
                </div>
                <div className="mt-1 text-xs text-slate-400 sm:text-sm">Privasi Tanpa Video</div>
              </div>
              <div>
                <div className="font-mono-tech text-2xl font-bold text-white sm:text-3xl">
                  60 FPS
                </div>
                <div className="mt-1 text-xs text-slate-400 sm:text-sm">Deteksi Real-Time</div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Kartu Simulasi Live yang Bersih & Terstruktur */}
          <div className="hero-animate lg:col-span-6">
            <TiltBentoCard
              glowColor={sandboxTriage.glowColor}
              maxTilt={3}
              className={`bg-slate-950/80 p-5 sm:p-6 ${
                sandboxTriage.alertLevel === 'RED'
                  ? 'animate-code-blue'
                  : sandboxTriage.alertLevel === 'YELLOW'
                  ? 'glow-amber'
                  : 'glow-cyan'
              }`}
            >
              {/* Header Simulasi */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300">
                    <Eye className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-white">
                      Simulasi Deteksi Live
                    </h2>
                    <p className="text-xs text-slate-400">
                      Uji respon AI berdasarkan kondisi pasien di bawah
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 font-mono-tech text-xs font-bold ${
                    sandboxTriage.alertLevel === 'RED'
                      ? 'bg-rose-500/20 text-rose-200 border border-rose-500/60'
                      : sandboxTriage.alertLevel === 'YELLOW'
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/60'
                      : 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/50'
                  }`}
                >
                  {sandboxTriage.badgeText}
                </span>
              </div>

              {/* Canvas Wireframe 60 FPS */}
              <div className="relative mt-4 overflow-hidden rounded-xl border border-slate-800 bg-[#050811]">
                <canvas
                  ref={canvasRef}
                  width={540}
                  height={235}
                  className="block h-[220px] w-full sm:h-[235px]"
                />
                <div className="flex items-center justify-between border-t border-slate-800/90 bg-slate-950/95 px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        sandboxTriage.alertLevel === 'RED'
                          ? 'bg-rose-500 animate-ping'
                          : sandboxTriage.alertLevel === 'YELLOW'
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                    />
                    <span className="font-semibold text-white">{sandboxTriage.shortTitle}</span>
                  </div>
                  <span className="font-mono-tech text-slate-400">
                    Nyeri: <strong className="text-cyan-300">{sandboxGrimace.toFixed(2)}</strong>
                  </span>
                </div>
              </div>

              {/* 3 Tombol Skenario Cepat */}
              <div className="mt-5">
                <div className="mb-2.5 text-xs font-medium text-slate-400">
                  Pilih Skenario Pengujian:
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('SAFE')}
                    className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      activePreset === 'SAFE'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="text-xs font-semibold sm:text-sm">1. Sadar</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">Kondisi aman</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApplyPreset('SLEEP')}
                    className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      activePreset === 'SLEEP'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-amber-500/40'
                    }`}
                  >
                    <div className="text-xs font-semibold sm:text-sm">2. Tertidur</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">&gt; 5 menit</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApplyPreset('FAINT')}
                    className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      activePreset === 'FAINT'
                        ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                        : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-rose-500/40'
                    }`}
                  >
                    <div className="text-xs font-semibold sm:text-sm">3. Pingsan</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">Darurat merah</div>
                  </button>
                </div>
              </div>

              {/* 3 Slider Parameter yang Bersih */}
              <div className="mt-4 space-y-3.5 rounded-xl border border-slate-800/90 bg-slate-900/60 p-4">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-300">Bukaan Mata (EAR)</span>
                    <span
                      className={`font-mono-tech font-semibold ${
                        sandboxEar < thresholds.earThreshold ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      {sandboxEar.toFixed(2)}{' '}
                      {sandboxEar < thresholds.earThreshold ? '(Tertutup)' : '(Terbuka)'}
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
                    className="hud-slider mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-300">Kemiringan Kepala</span>
                    <span
                      className={`font-mono-tech font-semibold ${
                        sandboxTilt >= thresholds.headTiltCriticalDeg
                          ? 'text-rose-400'
                          : 'text-cyan-300'
                      }`}
                    >
                      {sandboxTilt}&deg;{' '}
                      {sandboxTilt >= thresholds.headTiltCriticalDeg ? '(Terkulai)' : '(Stabil)'}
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
                    className="hud-slider mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-300">Durasi Mata Tertutup</span>
                    <span
                      className={`font-mono-tech font-semibold ${
                        sandboxClosedSec >= sleepThresholdSec ? 'text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      {sandboxClosedSec} dtk (Batas: {sleepThresholdSec} dtk)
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
                    className="hud-slider mt-2 w-full"
                  />
                </div>
              </div>
            </TiltBentoCard>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. CARA KERJA — TATA LETAK 3 LANGKAH LINEAR & MUDAH DIPINDAI
         ===================================================================== */}
      <section
        id="cara-kerja"
        className="relative z-10 border-t border-slate-800/80 py-24"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan-400">
              <Cpu className="h-4 w-4" />
              <span>Cara Kerja Sistem</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Tiga Langkah Perlindungan Otomatis
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-400">
              Alur kerja sederhana dari kamera ruang tunggu hingga notifikasi cepat di meja perawat
              tanpa mengganggu privasi pasien.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* Langkah 01 */}
            <TiltBentoCard
              glowColor="cyan"
              className="narrative-step flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-2xl font-bold text-cyan-400">01</span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                    <Eye className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="mt-6 font-display text-xl font-bold text-white">
                  Pantau Postur &amp; Mata
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                  Kamera memindai titik wajah dan posisi leher langsung di browser perangkat pada 60
                  FPS. Tidak ada rekaman video yang disimpan atau diunggah.
                </p>
              </div>
              <div className="mt-6 border-t border-slate-800/80 pt-4 text-xs font-medium text-cyan-300">
                Pemrosesan Lokal • WebGL Edge AI
              </div>
            </TiltBentoCard>

            {/* Langkah 02 */}
            <TiltBentoCard
              glowColor="amber"
              className="narrative-step flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-2xl font-bold text-amber-400">02</span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                    <Sliders className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="mt-6 font-display text-xl font-bold text-white">
                  Bedakan Tidur &amp; Pingsan
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                  Mengurangi alarm palsu dengan memisahkan pasien tidur wajar (leher tegak &rarr;{' '}
                  <span className="font-semibold text-amber-300">Kuning</span>) dari pasien pingsan
                  (kepala terkulai &ge;30&deg; &rarr;{' '}
                  <span className="font-semibold text-rose-400">Merah</span>).
                </p>
              </div>
              <div className="mt-6 border-t border-slate-800/80 pt-4 text-xs font-medium text-amber-300">
                Logika Triase Bertingkat • Minim Alarm Palsu
              </div>
            </TiltBentoCard>

            {/* Langkah 03 */}
            <TiltBentoCard
              glowColor="emerald"
              className="narrative-step flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-2xl font-bold text-emerald-400">03</span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    <Database className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="mt-6 font-display text-xl font-bold text-white">
                  Peringatan Instan Perawat
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                  Hanya data angka (&lt; 1 KB) yang dikirim ke Firebase dalam milidetik untuk
                  membunyikan alarm meja perawat lengkap dengan panduan tindakan AI.
                </p>
              </div>
              <div className="mt-6 border-t border-slate-800/80 pt-4 text-xs font-medium text-emerald-300">
                Firebase Realtime Sync • Latensi &lt; 45 md
              </div>
            </TiltBentoCard>
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. ARSITEKTUR & PRIVASI — BENTO GRID SEIMBANG & MUDAH DIBACA
         ===================================================================== */}
      <section
        id="arsitektur"
        className="relative z-10 border-t border-slate-800/80 py-24"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Privasi &amp; Transparansi</span>
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Aman untuk Pasien, Jelas Secara Matematis
              </h2>
            </div>
            <p className="text-sm text-slate-400">
              Ubah slider di bagian atas untuk melihat perubahan rumus dan data secara langsung.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* KARTU 1 (6 Kolom): Privasi 100% Tanpa Video */}
            <TiltBentoCard
              glowColor="emerald"
              className="bento-card-anim lg:col-span-6 flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-800/90 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        Privasi 100% Tanpa Video
                      </h3>
                      <p className="text-xs text-slate-400">
                        Gambar wajah pasien tidak pernah dikirim ke server
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-4">
                  <div className="rounded-xl border border-rose-500/35 bg-rose-950/25 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-rose-200">
                        <Ban className="h-4 w-4 text-rose-400" />
                        Video Kamera Mentah (RGB)
                      </span>
                      <span className="rounded-md bg-rose-500/25 px-2.5 py-0.5 font-mono-tech text-[11px] font-semibold text-rose-200">
                        DIBLOKIR
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      Diproses hanya di memori lokal perangkat lalu langsung dihapus setiap frame.
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Angka Telemetri Ringan (&lt; 1 KB)
                      </span>
                      <span className="rounded-md bg-emerald-500/25 px-2.5 py-0.5 font-mono-tech text-[11px] font-semibold text-emerald-200">
                        DIKIRIM
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      Hanya nilai rasio mata, sudut kepala, dan status darurat yang dikirim ke
                      Firebase.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 text-xs text-slate-400">
                Dirancang sesuai prinsip perlindungan data medis (HIPAA / GDPR).
              </div>
            </TiltBentoCard>

            {/* KARTU 2 (6 Kolom): Rumus Deteksi Real-Time (KaTeX) */}
            <TiltBentoCard
              glowColor="cyan"
              className="bento-card-anim lg:col-span-6 flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-800/90 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300">
                      <Brain className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        Perhitungan Matematis Real-Time
                      </h3>
                      <p className="text-xs text-slate-400">
                        Tersinkron langsung dengan slider Simulasi Live
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-4">
                  <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/75 p-4">
                    <div className="mb-1 text-xs font-medium text-slate-400">
                      1. Rasio Bukaan Mata (Eye Aspect Ratio)
                    </div>
                    <div
                      className="text-sm text-cyan-300"
                      dangerouslySetInnerHTML={{ __html: earFormulaSymbolicHtml }}
                    />
                    <div
                      className="mt-2 border-t border-slate-800 pt-2.5 text-xs text-emerald-300"
                      dangerouslySetInnerHTML={{ __html: earFormulaLiveHtml }}
                    />
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/75 p-4">
                    <div className="mb-2 text-xs font-medium text-slate-400">
                      2. Sudut Kemiringan Kepala (&theta;)
                    </div>
                    <div
                      className="text-xs text-rose-300"
                      dangerouslySetInnerHTML={{ __html: headTiltFormulaHtml }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
                <span>Nilai aktif saat ini</span>
                <span className="font-mono-tech font-semibold text-cyan-300">
                  EAR = {sandboxEar.toFixed(2)} • &theta; = {sandboxTilt}&deg;
                </span>
              </div>
            </TiltBentoCard>

            {/* KARTU 3 (5 Kolom): Mode Demo Cepat (Time-Warp) */}
            <TiltBentoCard
              glowColor="amber"
              className="bento-card-anim lg:col-span-5 flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div>
                <div className="flex items-center gap-3 border-b border-slate-800/90 pb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Mode Uji Cepat (Time-Warp)
                    </h3>
                    <p className="text-xs text-slate-400">5 Menit Klinis &rarr; 5 Detik Demo</p>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-slate-300">
                  Di rumah sakit asli, peringatan tidur aktif setelah{' '}
                  <strong className="text-white">5 menit (300 detik)</strong> mata tertutup.
                  Aktifkan mode demo agar penguji dapat mencoba deteksi tidur hanya dalam{' '}
                  <strong className="text-amber-300">5 detik</strong>.
                </p>

                <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Mode Timer Aktif:</span>
                    <span
                      className={`font-mono-tech font-bold ${
                        timeWarpMode === 'JUDGE_5S' ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {timeWarpMode === 'JUDGE_5S' ? '5 DETIK (DEMO)' : '300 DETIK (KLINIS)'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={toggleTimeWarpMode}
                    className="mt-4 w-full rounded-xl border border-amber-400/50 bg-amber-500/15 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                  >
                    {timeWarpMode === 'JUDGE_5S'
                      ? 'Ubah ke Mode Klinis (5 Menit)'
                      : 'Ubah ke Mode Demo (5 Detik)'}
                  </button>
                </div>
              </div>

              <div className="mt-6 text-xs text-slate-400">
                Pengaturan tersinkron otomatis ke seluruh portal Waiting Guard.
              </div>
            </TiltBentoCard>

            {/* KARTU 4 (7 Kolom): Aliran Data Firebase & Rekomendasi AI */}
            <TiltBentoCard
              glowColor="cyan"
              className="bento-card-anim lg:col-span-7 flex flex-col justify-between bg-slate-950/75 p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300">
                    <Terminal className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Data Firebase &amp; Saran Tindakan AI
                    </h3>
                    <p className="text-xs text-slate-400">
                      Pratinjau paket JSON dan arahan klinis otomatis
                    </p>
                  </div>
                </div>
                <span className="font-mono-tech text-xs text-emerald-300">
                  /waitingRoom/seats/A4
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
                <div className="md:col-span-6 overflow-x-auto rounded-xl border border-slate-800 bg-[#04070E] p-4 font-mono-tech text-xs text-cyan-300">
                  <pre className="leading-relaxed">
                    {JSON.stringify(liveFirebasePayload, null, 2)}
                  </pre>
                </div>

                <div className="md:col-span-6 flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      <span>Rekomendasi AI</span>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-200">
                      {sandboxTriage.geminiRecommendation}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-3">
                    <span className="text-xs text-slate-400">Siap diteruskan ke perawat</span>
                    <MagneticButton
                      variant="cyan"
                      onClick={() => setCurrentView('LOGIN')}
                      className="px-3.5 py-2 text-xs font-semibold"
                    >
                      <span>Buka Konsol</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </MagneticButton>
                  </div>
                </div>
              </div>
            </TiltBentoCard>
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. FOOTER RINGKAS
         ===================================================================== */}
      <footer className="relative z-10 border-t border-slate-800/80 bg-[#050811]/80 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <HeartPulse className="h-5 w-5 text-cyan-400" />
            <span className="font-display text-base font-bold text-white">
              Waiting <span className="text-cyan-400">Guard</span>
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Sistem Pemantauan Darurat Ruang Tunggu Berbasis AI • React, Tailwind CSS &amp; Firebase
          </p>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
