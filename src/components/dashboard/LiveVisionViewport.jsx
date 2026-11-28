import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Clapperboard,
  Eye,
  EyeOff,
  Film,
  FlaskConical,
  Grid2x2,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Radio,
  Square,
  SunMedium,
  Upload,
} from 'lucide-react';
import useWaitingRoomStore from '../../store/useWaitingRoomStore';
import { initVisionModels } from '../../core/vision/mediaPipeEngine';
import {
  createClinicalAnalyzer,
  createLuminanceSampler,
} from '../../core/vision/clinicalAnalyzer';
import {
  renderSimulatorHud,
  renderVisionHud,
} from '../../core/vision/canvasHudRenderer';
import { createTelemetryBridge } from '../../core/throttler/telemetryBridge';
import { unlockAudio } from '../../core/audio/medicalAlarmSynth';

const BUILTIN_CCTV_CLIPS = [
  {
    id: 'pain',
    label: 'CAM-01 • Pain / Distress',
    src: '/samples/cctv-pain-demo.mp4',
    fileName: 'cctv-pain-demo.mp4',
  },
  {
    id: 'sleep',
    label: 'CAM-02 • Sleeping / Slump',
    src: '/samples/cctv-sleep-demo.mp4',
    fileName: 'cctv-sleep-demo.mp4',
  },
  {
    id: 'waiting',
    label: 'CAM-03 • Waiting Patient',
    src: '/samples/cctv-waiting-demo.mp4',
    fileName: 'cctv-waiting-demo.mp4',
  },
];

const SIMULATOR_PRESETS = [
  {
    key: 'SAFE',
    label: 'Safe',
    activeClass:
      'border-emerald-500 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200',
    idleClass:
      'border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-200',
  },
  {
    key: 'SLEEPING_WARNING',
    label: 'Sleep >5m',
    activeClass:
      'border-amber-500 bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200',
    idleClass:
      'border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-200',
  },
  {
    key: 'PAIN_DISTRESS',
    label: 'Pain / Grimace',
    activeClass:
      'border-orange-500 bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200',
    idleClass:
      'border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-orange-400 hover:text-orange-700 dark:hover:text-orange-200',
  },
  {
    key: 'CRITICAL_FAINT',
    label: 'Critical Faint',
    activeClass:
      'border-rose-500 bg-rose-100 dark:bg-rose-500/25 text-rose-800 dark:text-rose-100',
    idleClass:
      'border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-200',
  },
];

/**
 * Secondary CCTV Surveillance Tile for 2x2 Wall Mode (Tiles 2, 3, 4)
 * Renders synchronized live biometric wireframe radar from Zustand/Firebase state.
 */
function SecondaryCctvTile({ seat, isRemoteLive, onSelectSeat, onFocusSingle }) {
  const tileCanvasRef = useRef(null);
  const tileWrapRef = useRef(null);
  const seatRef = useRef(seat);

  useEffect(() => {
    seatRef.current = seat;
  }, [seat]);

  useEffect(() => {
    let active = true;
    let rafId = null;

    const renderTile = (nowMs) => {
      if (!active) return;
      const canvas = tileCanvasRef.current;
      const wrap = tileWrapRef.current;
      if (canvas && wrap) {
        const rect = wrap.getBoundingClientRect();
        const w = Math.max(240, Math.round(rect.width));
        const h = Math.max(135, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx && seatRef.current) {
          renderSimulatorHud(ctx, {
            width: w,
            height: h,
            seat: seatRef.current,
            privacyMode: true,
            nowMs,
          });
        }
      }
      rafId = window.requestAnimationFrame(renderTile);
    };

    rafId = window.requestAnimationFrame(renderTile);
    return () => {
      active = false;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (!seat) return null;

  const borderClass =
    seat.alertLevel === 'RED'
      ? 'border-rose-500/80 ring-1 ring-rose-500/40'
      : seat.alertLevel === 'ORANGE'
      ? 'border-orange-500/75'
      : seat.alertLevel === 'YELLOW'
      ? 'border-amber-500/70'
      : 'border-slate-800';

  return (
    <div
      ref={tileWrapRef}
      onClick={() => onSelectSeat(seat.id)}
      className={`group relative aspect-video w-full overflow-hidden rounded-2xl border ${borderClass} bg-[#060A12] cursor-pointer select-none transition hover:border-cyan-400/70`}
    >
      <canvas ref={tileCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />

      {/* Top-Left Tile Identifier */}
      <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#060A12]/82 px-2.5 py-1 backdrop-blur-md font-mono-tech text-[10px] font-semibold text-slate-200">
        <span
          className={`h-2 w-2 rounded-full ${
            isRemoteLive ? 'bg-emerald-400 animate-ping' : 'bg-cyan-400'
          }`}
        />
        <span>SEAT {seat.id}</span>
        {isRemoteLive && (
          <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[8.5px] font-bold text-emerald-300">
            REMOTE LIVE
          </span>
        )}
      </div>

      {/* Bottom Bar: Luminance + Focus Button */}
      <div className="absolute inset-x-2.5 bottom-2.5 z-10 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#060A12]/80 px-2 py-0.5 font-mono-tech text-[9.5px] text-slate-300 border border-slate-800">
          <SunMedium className="h-3 w-3 text-amber-400" />
          LIGHT {Math.round(seat.metrics?.luminancePct ?? 74)}%
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectSeat(seat.id);
            onFocusSingle();
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-950/80 px-2 py-1 font-mono-tech text-[9.5px] font-bold text-cyan-200 opacity-0 group-hover:opacity-100 transition cursor-pointer"
        >
          <Maximize2 className="h-2.5 w-2.5" />
          <span>Focus</span>
        </button>
      </div>
    </div>
  );
}

export function LiveVisionViewport() {
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const seats = useWaitingRoomStore((s) => s.seats);
  const timeWarpMode = useWaitingRoomStore((s) => s.timeWarpMode);
  const remoteNodesConnected = useWaitingRoomStore((s) => s.remoteNodesConnected);
  const setSelectedSeatId = useWaitingRoomStore((s) => s.setSelectedSeatId);
  const updateSeatMetrics = useWaitingRoomStore((s) => s.updateSeatMetrics);
  const simulateSeatEvent = useWaitingRoomStore((s) => s.simulateSeatEvent);
  const recordEdgePerf = useWaitingRoomStore((s) => s.recordEdgePerf);

  const selectedSeat = seats[selectedSeatId] || seats.A4;

  // 'SINGLE' | 'WALL_2X2'
  const [layoutMode, setLayoutMode] = useState('SINGLE');
  // 'BUILTIN_CCTV' | 'WEBCAM' | 'VIDEO' | 'SIMULATOR'
  const [sourceMode, setSourceMode] = useState('BUILTIN_CCTV');
  const [activeClipId, setActiveClipId] = useState('pain');
  const [isStreamActive, setIsStreamActive] = useState(false);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isVideoPaused, setIsVideoPaused] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const fileInputRef = useRef(null);

  const streamRef = useRef(null);
  const videoObjectUrlRef = useRef(null);
  const rafIdRef = useRef(null);
  const modelsRef = useRef(null);
  const analyzerRef = useRef(createClinicalAnalyzer());
  const luminanceSamplerRef = useRef(createLuminanceSampler(500));
  const telemetryBridgeRef = useRef(
    createTelemetryBridge({ defaultSourceNode: 'FRONTDESK_OPTICAL' })
  );

  const lastInferTsRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const lastStorePushMsRef = useRef(0);
  const lastPushedStatusRef = useRef(null);

  const fpsCountRef = useRef(0);
  const fpsWindowStartRef = useRef(performance.now());
  const currentFpsRef = useRef(60);

  const selectedSeatIdRef = useRef(selectedSeatId);
  const selectedSeatRef = useRef(selectedSeat);
  const timeWarpModeRef = useRef(timeWarpMode);
  const privacyModeRef = useRef(privacyMode);
  const sourceModeRef = useRef(sourceMode);
  const isStreamActiveRef = useRef(isStreamActive);

  useEffect(() => {
    selectedSeatIdRef.current = selectedSeatId;
    analyzerRef.current.reset();
    telemetryBridgeRef.current.reset(selectedSeatId);
    lastPushedStatusRef.current = null;
  }, [selectedSeatId]);

  useEffect(() => {
    selectedSeatRef.current = selectedSeat;
  }, [selectedSeat]);

  useEffect(() => {
    timeWarpModeRef.current = timeWarpMode;
  }, [timeWarpMode]);

  useEffect(() => {
    privacyModeRef.current = privacyMode;
  }, [privacyMode]);

  useEffect(() => {
    sourceModeRef.current = sourceMode;
  }, [sourceMode]);

  useEffect(() => {
    isStreamActiveRef.current = isStreamActive;
  }, [isStreamActive]);

  // Pick 3 distinct companion seats for Tiles 2, 3, 4 in 2x2 CCTV Wall mode
  const wallCompanionSeats = useMemo(() => {
    const priorityOrder = ['A4', 'A3', 'A2', 'A1', 'B1', 'B2', 'C1'];
    const picked = [];
    for (const id of priorityOrder) {
      if (id !== selectedSeatId && seats[id]) {
        picked.push(seats[id]);
      }
      if (picked.length === 3) break;
    }
    return picked;
  }, [seats, selectedSeatId]);

  const stopMediaResources = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      } catch {
        // Ignore
      }
    }

    if (videoObjectUrlRef.current) {
      URL.revokeObjectURL(videoObjectUrlRef.current);
      videoObjectUrlRef.current = null;
    }

    lastVideoTimeRef.current = -1;
    setIsStreamActive(false);
    setIsVideoPaused(false);
  }, []);

  const syncCanvasDimensions = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return null;

    const rect = container.getBoundingClientRect();
    const targetW = Math.max(260, Math.round(rect.width));
    const targetH = Math.max(146, Math.round(rect.height));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    return { width: canvas.width, height: canvas.height };
  }, []);

  const ensureModelsLoaded = useCallback(async () => {
    if (modelsRef.current) return modelsRef.current;
    setIsLoadingModels(true);
    setErrorMessage('');
    try {
      const bundle = await initVisionModels();
      modelsRef.current = bundle;
      return bundle;
    } catch (err) {
      setErrorMessage(
        err?.message ||
          'Failed to initialize MediaPipe models. Check connection or use Manual Simulator.'
      );
      throw err;
    } finally {
      setIsLoadingModels(false);
    }
  }, []);

  const playBuiltInClip = useCallback(
    async (clip) => {
      setErrorMessage('');
      stopMediaResources();
      setSourceMode('BUILTIN_CCTV');
      setActiveClipId(clip.id);
      setUploadedFileName(clip.fileName);

      try {
        await ensureModelsLoaded();
        const video = videoRef.current;
        if (!video) return;

        video.src = clip.src;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        await video.play();

        analyzerRef.current.reset();
        lastPushedStatusRef.current = null;
        lastVideoTimeRef.current = -1;
        setIsVideoPaused(false);
        setIsStreamActive(true);
      } catch (err) {
        stopMediaResources();
        setErrorMessage(
          err?.message || 'Unable to start built-in CCTV sample clip with MediaPipe.'
        );
      }
    },
    [ensureModelsLoaded, stopMediaResources]
  );

  useEffect(() => {
    playBuiltInClip(BUILTIN_CCTV_CLIPS[0]);
  }, [playBuiltInClip]);

  // Main 60 FPS requestAnimationFrame loop (zero setState per frame)
  useEffect(() => {
    let active = true;

    const loop = (nowMs) => {
      if (!active) return;

      const dims = syncCanvasDimensions();
      const canvas = canvasRef.current;
      const ctx = canvas ? canvas.getContext('2d') : null;

      if (ctx && dims) {
        fpsCountRef.current += 1;
        const fpsElapsed = nowMs - fpsWindowStartRef.current;
        if (fpsElapsed >= 500) {
          currentFpsRef.current = Math.min(60, (fpsCountRef.current * 1000) / fpsElapsed);
          fpsCountRef.current = 0;
          fpsWindowStartRef.current = nowMs;
        }

        const video = videoRef.current;
        const models = modelsRef.current;
        const liveMode =
          isStreamActiveRef.current &&
          (sourceModeRef.current === 'WEBCAM' ||
            sourceModeRef.current === 'VIDEO' ||
            sourceModeRef.current === 'BUILTIN_CCTV');

        if (liveMode && video && models && video.readyState >= 2 && video.videoWidth > 0) {
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const videoTime = video.currentTime;

          if (videoTime !== lastVideoTimeRef.current && !video.paused && !video.ended) {
            lastVideoTimeRef.current = videoTime;
            const inferStart = performance.now();
            const inferTs = Math.max(Math.round(nowMs), lastInferTsRef.current + 1);
            lastInferTsRef.current = inferTs;

            // Zero-FPS-cost offscreen 32x18 luminance sample (every 500ms)
            const luminancePct = luminanceSamplerRef.current.sampleVideoLuminance(video, nowMs);

            let faceResult = null;
            let poseResult = null;

            try {
              faceResult = models.faceLandmarker.detectForVideo(video, inferTs);
            } catch {
              faceResult = null;
            }
            try {
              poseResult = models.poseLandmarker.detectForVideo(video, inferTs);
            } catch {
              poseResult = null;
            }

            const inferLatencyMs = performance.now() - inferStart;

            const analysis = analyzerRef.current.analyzeFrame({
              faceResult,
              poseResult,
              timeWarpMode: timeWarpModeRef.current,
              aspectRatio: vw / Math.max(1, vh),
              luminancePct,
              nowMs,
            });

            renderVisionHud(ctx, {
              width: dims.width,
              height: dims.height,
              videoWidth: vw,
              videoHeight: vh,
              faceLandmarks: faceResult?.faceLandmarks?.[0] || null,
              poseLandmarks: poseResult?.landmarks?.[0] || null,
              analysis,
              privacyMode: privacyModeRef.current,
              mirrored: sourceModeRef.current === 'WEBCAM',
              fps: currentFpsRef.current,
              seatId: selectedSeatIdRef.current,
              nowMs,
            });

            if (analysis.detected) {
              const statusChanged = analysis.status !== lastPushedStatusRef.current;
              const elapsedSincePush = nowMs - lastStorePushMsRef.current;

              if (statusChanged || elapsedSincePush >= 250) {
                lastStorePushMsRef.current = nowMs;
                lastPushedStatusRef.current = analysis.status;

                const nextPayload = {
                  status: analysis.status,
                  alertLevel: analysis.alertLevel,
                  postureContext: analysis.postureContext,
                  aiTriageNote: analysis.aiTriageNote,
                  metrics: {
                    ear: analysis.ear,
                    headTiltDeg: analysis.headTiltDeg,
                    painScore: analysis.painScore,
                    eyesClosedSec: analysis.eyesClosedSec,
                    chestClutchDetected: analysis.chestClutchDetected,
                    luminancePct: analysis.luminancePct,
                  },
                };

                updateSeatMetrics(selectedSeatIdRef.current, nextPayload);
                recordEdgePerf(inferLatencyMs);

                // Smart throttled cloud/cross-tab push (0ms on change, 1500ms heartbeat)
                telemetryBridgeRef.current.pushFrameTelemetry(
                  selectedSeatIdRef.current,
                  nextPayload
                );
              }
            }
          }
        } else if (!liveMode) {
          renderSimulatorHud(ctx, {
            width: dims.width,
            height: dims.height,
            seat: selectedSeatRef.current,
            privacyMode: privacyModeRef.current,
            nowMs,
          });
        }
      }

      rafIdRef.current = window.requestAnimationFrame(loop);
    };

    rafIdRef.current = window.requestAnimationFrame(loop);

    return () => {
      active = false;
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      stopMediaResources();
    };
  }, [recordEdgePerf, stopMediaResources, syncCanvasDimensions, updateSeatMetrics]);

  const handleStartWebcam = async () => {
    unlockAudio();
    setErrorMessage('');
    stopMediaResources();
    setSourceMode('WEBCAM');

    try {
      await ensureModelsLoaded();

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Webcam API (getUserMedia) is unavailable in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();
      }

      analyzerRef.current.reset();
      lastPushedStatusRef.current = null;
      lastVideoTimeRef.current = -1;
      setIsStreamActive(true);
    } catch (err) {
      stopMediaResources();
      if (err?.name === 'NotAllowedError') {
        setErrorMessage('Camera permission denied. Allow access or use Built-in CCTV Clips.');
      } else if (err?.name === 'NotFoundError') {
        setErrorMessage('No webcam detected. Use Built-in CCTV Clips or Upload MP4.');
      } else {
        setErrorMessage(err?.message || 'Unable to start live webcam stream.');
      }
    }
  };

  const handleStopStream = () => {
    stopMediaResources();
    analyzerRef.current.reset();
    lastPushedStatusRef.current = null;
    setSourceMode('SIMULATOR');
    setErrorMessage('');
  };

  const handleTriggerVideoUpload = () => {
    unlockAudio();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleVideoFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage('');
    stopMediaResources();
    setSourceMode('VIDEO');
    setUploadedFileName(file.name);

    try {
      await ensureModelsLoaded();

      const objUrl = URL.createObjectURL(file);
      videoObjectUrlRef.current = objUrl;

      const video = videoRef.current;
      if (video) {
        video.src = objUrl;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        await video.play();
      }

      analyzerRef.current.reset();
      lastPushedStatusRef.current = null;
      lastVideoTimeRef.current = -1;
      setIsVideoPaused(false);
      setIsStreamActive(true);
    } catch (err) {
      stopMediaResources();
      setErrorMessage(err?.message || 'Could not load the selected CCTV video.');
    }
  };

  const handleToggleVideoPlayback = () => {
    const video = videoRef.current;
    if (!video || (sourceMode !== 'VIDEO' && sourceMode !== 'BUILTIN_CCTV')) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsVideoPaused(false);
    } else {
      video.pause();
      setIsVideoPaused(true);
    }
  };

  const handleSelectSimulatorMode = () => {
    unlockAudio();
    stopMediaResources();
    setSourceMode('SIMULATOR');
    setErrorMessage('');
  };

  const handleSimulateScenario = (scenarioKey) => {
    unlockAudio();
    if (isStreamActive) {
      stopMediaResources();
    }
    setSourceMode('SIMULATOR');
    simulateSeatEvent(selectedSeatId, scenarioKey);
  };

  const isMirrored = sourceMode === 'WEBCAM';
  const showRawVideo = isStreamActive && !privacyMode;
  const isVideoSource = sourceMode === 'VIDEO' || sourceMode === 'BUILTIN_CCTV';
  const isWall = layoutMode === 'WALL_2X2';

  return (
    <section className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 backdrop-blur-xl shadow-xs overflow-hidden transition-colors duration-300">
      {/* Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#A6E3E9]/60 dark:border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isStreamActive ? 'bg-emerald-500 animate-pulse' : 'bg-teal-500 dark:bg-cyan-400'
            }`}
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-slate-800 dark:text-white">
                Seat {selectedSeatId} • {selectedSeat?.patientCode || 'UNASSIGNED'}
              </h2>
              {selectedSeat?.postureContext === 'LOOKING_DOWN_PHONE' && (
                <span className="rounded-md bg-cyan-500/15 border border-cyan-500/35 px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold text-teal-800 dark:text-cyan-300">
                  PHONE FILTER ACTIVE
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedSeat?.zone} • Light {Math.round(selectedSeat?.metrics?.luminancePct ?? 74)}%
              {isVideoSource && uploadedFileName ? ` • ${uploadedFileName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Single Focus vs. 2x2 CCTV Wall Switcher */}
          <div className="flex items-center gap-1 rounded-2xl border border-[#A6E3E9]/80 dark:border-slate-800 bg-[#E3FDFD]/75 dark:bg-slate-950/75 p-1">
            <button
              type="button"
              onClick={() => setLayoutMode('SINGLE')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                !isWall
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Single Focus</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('WALL_2X2')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isWall
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              <span>2x2 CCTV Wall</span>
            </button>
          </div>

          {/* Source Switcher */}
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#A6E3E9]/80 dark:border-slate-800 bg-[#E3FDFD]/75 dark:bg-slate-950/75 p-1">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                const currentClip =
                  BUILTIN_CCTV_CLIPS.find((c) => c.id === activeClipId) || BUILTIN_CCTV_CLIPS[0];
                playBuiltInClip(currentClip);
              }}
              disabled={isLoadingModels}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                sourceMode === 'BUILTIN_CCTV'
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Clapperboard className="h-3.5 w-3.5" />
              <span>CCTV</span>
            </button>

            <button
              type="button"
              onClick={handleStartWebcam}
              disabled={isLoadingModels}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                sourceMode === 'WEBCAM' && isStreamActive
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Webcam</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerVideoUpload}
              disabled={isLoadingModels}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                sourceMode === 'VIDEO' && isStreamActive
                  ? 'bg-emerald-500 dark:bg-emerald-500/20 text-white dark:text-emerald-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={handleSelectSimulatorMode}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                sourceMode === 'SIMULATOR'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Manual</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              onChange={handleVideoFileSelected}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Built-in Real CCTV Clip Selector Bar */}
      {sourceMode === 'BUILTIN_CCTV' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A6E3E9]/50 dark:border-slate-800/70 bg-[#E3FDFD]/45 dark:bg-slate-950/50 px-5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-cyan-300">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span>Real CCTV Test Feed (MediaPipe AI):</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {BUILTIN_CCTV_CLIPS.map((clip) => {
              const isSelected = activeClipId === clip.id;
              return (
                <button
                  key={clip.id}
                  type="button"
                  disabled={isLoadingModels}
                  onClick={() => {
                    unlockAudio();
                    playBuiltInClip(clip);
                  }}
                  className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                    isSelected
                      ? 'border-cyan-500/70 bg-[#71C9CE]/25 dark:bg-cyan-500/20 text-teal-900 dark:text-cyan-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 hover:border-cyan-400/60 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {clip.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Viewport Body: Single Focus OR 2x2 Multi-Cam CCTV Wall (Preserves live video ref seamlessly!) */}
      <div className={isWall ? 'grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-[#05080F]' : 'block'}>
        {/* Tile 1: Primary Bound Optical Stream */}
        <div
          ref={containerRef}
          className={`relative aspect-video w-full bg-[#060A12] overflow-hidden select-none ${
            isWall ? 'rounded-2xl border border-cyan-500/60 ring-1 ring-cyan-400/30' : ''
          }`}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
              showRawVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
            } ${isMirrored ? '-scale-x-100' : ''}`}
          />

          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full pointer-events-none"
          />

          {/* Top-Left Authentic CCTV Live Stamp */}
          {isStreamActive && (
            <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#060A12]/78 px-2.5 py-1 backdrop-blur-md font-mono-tech text-[10px] font-semibold text-slate-200">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              <span>
                {sourceMode === 'WEBCAM'
                  ? `LIVE WEBCAM • SEAT ${selectedSeatId}`
                  : `PRIMARY • SEAT ${selectedSeatId}`}
              </span>
            </div>
          )}

          {isLoadingModels && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#060A12]/88 backdrop-blur-md p-6 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              <p className="mt-3 font-display text-sm font-semibold text-white">
                Initializing Google MediaPipe Edge Models...
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Loading FaceLandmarker &amp; PoseLandmarker locally
              </p>
            </div>
          )}

          {errorMessage && (
            <div className="absolute top-12 left-3 right-3 z-20 flex items-start gap-2 rounded-2xl border border-rose-500/50 bg-rose-950/85 px-3 py-2 backdrop-blur-md">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <p className="text-xs leading-relaxed text-rose-100">{errorMessage}</p>
            </div>
          )}

          {/* Bottom Floating Controls */}
          <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {isStreamActive ? (
                <button
                  type="button"
                  onClick={handleStopStream}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/60 bg-rose-950/80 px-3 py-1.5 text-[11px] font-semibold text-rose-200 backdrop-blur-md hover:bg-rose-900/80 transition cursor-pointer"
                >
                  <Square className="h-3 w-3 fill-rose-400 text-rose-400" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartWebcam}
                  disabled={isLoadingModels}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-3.5 py-1.5 text-[11px] font-bold text-slate-950 shadow-md shadow-cyan-500/25 hover:from-cyan-400 hover:to-teal-400 transition cursor-pointer disabled:opacity-50"
                >
                  {isLoadingModels ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Camera className="h-3 w-3" />
                  )}
                  <span>Start AI Webcam</span>
                </button>
              )}

              {isVideoSource && isStreamActive && (
                <button
                  type="button"
                  onClick={handleToggleVideoPlayback}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/85 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 backdrop-blur-md hover:border-slate-600 transition cursor-pointer"
                >
                  {isVideoPaused ? (
                    <>
                      <Play className="h-3 w-3 text-emerald-400" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3 text-amber-400" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setPrivacyMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition cursor-pointer ${
                  privacyMode
                    ? 'border-emerald-400/70 bg-emerald-950/80 text-emerald-200'
                    : 'border-slate-700/80 bg-slate-950/80 text-slate-200 hover:border-slate-600'
                }`}
              >
                {privacyMode ? (
                  <EyeOff className="h-3 w-3 text-emerald-300" />
                ) : (
                  <Eye className="h-3 w-3 text-cyan-300" />
                )}
                <span>{privacyMode ? 'Wireframe ON' : 'Wireframe'}</span>
              </button>
            </div>

            {!isWall && (
              <button
                type="button"
                onClick={handleTriggerVideoUpload}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-1.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md hover:border-emerald-400/60 hover:text-emerald-200 transition cursor-pointer"
              >
                <Upload className="h-3 w-3 text-emerald-400" />
                <span>Upload Video</span>
              </button>
            )}
          </div>
        </div>

        {/* Tiles 2, 3, 4 in 2x2 CCTV Wall Mode */}
        {isWall &&
          wallCompanionSeats.map((companionSeat) => {
            const lastRemoteTs = remoteNodesConnected[companionSeat.id] || 0;
            const isRemoteLive = Date.now() - lastRemoteTs < 15000;
            return (
              <SecondaryCctvTile
                key={companionSeat.id}
                seat={companionSeat}
                isRemoteLive={isRemoteLive}
                onSelectSeat={setSelectedSeatId}
                onFocusSingle={() => setLayoutMode('SINGLE')}
              />
            );
          })}
      </div>

      {/* Minimal Quick Simulator Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#A6E3E9]/60 dark:border-slate-800/80 px-5 py-3.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Manual Trigger (Seat {selectedSeatId}):
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {SIMULATOR_PRESETS.map((preset) => {
            const isActive = selectedSeat?.status === preset.key && sourceMode === 'SIMULATOR';
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => handleSimulateScenario(preset.key)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isActive ? preset.activeClass : preset.idleClass
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default LiveVisionViewport;
