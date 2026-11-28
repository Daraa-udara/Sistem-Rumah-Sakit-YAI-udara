import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Cloud,
  Eye,
  EyeOff,
  HeartPulse,
  Loader2,
  RefreshCw,
  Square,
  SunMedium,
  Wifi,
} from 'lucide-react';
import useWaitingRoomStore from '../store/useWaitingRoomStore';
import { isRtdbReady } from '../config/firebase.config';
import { initVisionModels } from '../core/vision/mediaPipeEngine';
import {
  createClinicalAnalyzer,
  createLuminanceSampler,
} from '../core/vision/clinicalAnalyzer';
import { renderVisionHud } from '../core/vision/canvasHudRenderer';
import { createTelemetryBridge } from '../core/throttler/telemetryBridge';

export function MobileCameraNodePage({ initialSeatId = 'A4', onExitNode }) {
  const seats = useWaitingRoomStore((s) => s.seats);
  const timeWarpMode = useWaitingRoomStore((s) => s.timeWarpMode);
  const updateSeatMetrics = useWaitingRoomStore((s) => s.updateSeatMetrics);

  const [boundSeatId, setBoundSeatId] = useState(() =>
    seats[initialSeatId] ? initialSeatId : 'A4'
  );
  const [facingMode, setFacingMode] = useState('user'); // 'user' | 'environment'
  const [privacyMode, setPrivacyMode] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [displayFps, setDisplayFps] = useState(60);
  const [packetsSent, setPacketsSent] = useState(0);
  const [liveLuminance, setLiveLuminance] = useState(74);
  const [liveStatus, setLiveStatus] = useState('SAFE');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const modelsRef = useRef(null);
  const analyzerRef = useRef(createClinicalAnalyzer());
  const luminanceSamplerRef = useRef(createLuminanceSampler(500));
  const bridgeRef = useRef(null);

  const lastInferTsRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const fpsFramesRef = useRef(0);
  const fpsStartMsRef = useRef(performance.now());
  const currentFpsRef = useRef(60);

  const boundSeatRef = useRef(boundSeatId);
  const privacyRef = useRef(privacyMode);
  const facingRef = useRef(facingMode);
  const timeWarpRef = useRef(timeWarpMode);
  const streamingRef = useRef(isStreaming);

  if (!bridgeRef.current) {
    bridgeRef.current = createTelemetryBridge({
      defaultSourceNode: 'WIRELESS_MOBILE_NODE',
      onTransmit: ({ totalPacketsSent }) => {
        setPacketsSent(totalPacketsSent);
      },
    });
  }

  useEffect(() => {
    boundSeatRef.current = boundSeatId;
    analyzerRef.current.reset();
    bridgeRef.current?.reset(boundSeatId);
  }, [boundSeatId]);

  useEffect(() => {
    privacyRef.current = privacyMode;
  }, [privacyMode]);

  useEffect(() => {
    facingRef.current = facingMode;
  }, [facingMode]);

  useEffect(() => {
    timeWarpRef.current = timeWarpMode;
  }, [timeWarpMode]);

  useEffect(() => {
    streamingRef.current = isStreaming;
  }, [isStreaming]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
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
      } catch {
        // Ignore
      }
    }
    lastVideoTimeRef.current = -1;
    setIsStreaming(false);
  }, []);

  const startCameraStream = useCallback(
    async (requestedFacing = facingRef.current) => {
      setErrorMsg('');
      stopCameraStream();
      setIsLoadingModels(true);

      try {
        if (!modelsRef.current) {
          modelsRef.current = await initVisionModels();
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Camera access requires HTTPS or localhost. Deploy via Firebase Hosting for remote phone Wi-Fi scanning.'
          );
        }

        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;
          await video.play();
        }

        analyzerRef.current.reset();
        lastVideoTimeRef.current = -1;
        setIsStreaming(true);
      } catch (err) {
        stopCameraStream();
        setErrorMsg(
          err?.message ||
            'Unable to access camera. Please grant browser camera permission and ensure HTTPS.'
        );
      } finally {
        setIsLoadingModels(false);
      }
    },
    [stopCameraStream]
  );

  // Auto-start mobile camera node on mount
  useEffect(() => {
    startCameraStream('environment');
    setFacingMode('environment');
    return () => {
      stopCameraStream();
    };
  }, [startCameraStream, stopCameraStream]);

  // 60 FPS MediaPipe Inference + Canvas 2D + Smart Throttled Telemetry Stream
  useEffect(() => {
    let active = true;

    const loop = (nowMs) => {
      if (!active) return;

      const canvas = canvasRef.current;
      const viewport = viewportRef.current;
      const video = videoRef.current;
      const models = modelsRef.current;

      if (canvas && viewport) {
        const rect = viewport.getBoundingClientRect();
        const cw = Math.max(280, Math.round(rect.width));
        const ch = Math.max(220, Math.round(rect.height));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }

        fpsFramesRef.current += 1;
        const elapsed = nowMs - fpsStartMsRef.current;
        if (elapsed >= 600) {
          const calcFps = Math.min(60, Math.round((fpsFramesRef.current * 1000) / elapsed));
          currentFpsRef.current = calcFps;
          setDisplayFps(calcFps);
          fpsFramesRef.current = 0;
          fpsStartMsRef.current = nowMs;
        }

        const ctx = canvas.getContext('2d');
        if (
          ctx &&
          streamingRef.current &&
          video &&
          models &&
          video.readyState >= 2 &&
          video.videoWidth > 0
        ) {
          if (video.currentTime !== lastVideoTimeRef.current && !video.paused) {
            lastVideoTimeRef.current = video.currentTime;
            const inferTs = Math.max(Math.round(nowMs), lastInferTsRef.current + 1);
            lastInferTsRef.current = inferTs;

            const lumPct = luminanceSamplerRef.current.sampleVideoLuminance(video, nowMs);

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

            const analysis = analyzerRef.current.analyzeFrame({
              faceResult,
              poseResult,
              timeWarpMode: timeWarpRef.current,
              aspectRatio: video.videoWidth / Math.max(1, video.videoHeight),
              luminancePct: lumPct,
              nowMs,
            });

            renderVisionHud(ctx, {
              width: cw,
              height: ch,
              videoWidth: video.videoWidth,
              videoHeight: video.videoHeight,
              faceLandmarks: faceResult?.faceLandmarks?.[0] || null,
              poseLandmarks: poseResult?.landmarks?.[0] || null,
              analysis,
              privacyMode: privacyRef.current,
              mirrored: facingRef.current === 'user',
              fps: currentFpsRef.current,
              seatId: boundSeatRef.current,
              nowMs,
            });

            const payload = {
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

            const pushed = bridgeRef.current?.pushFrameTelemetry(boundSeatRef.current, payload);
            if (pushed) {
              updateSeatMetrics(boundSeatRef.current, payload);
              setLiveLuminance(analysis.luminancePct);
              setLiveStatus(analysis.status);
            }
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(loop);
    };

    rafRef.current = window.requestAnimationFrame(loop);
    return () => {
      active = false;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [updateSeatMetrics]);

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    startCameraStream(nextFacing);
  };

  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex flex-col justify-between">
      {/* Crisp Mobile Status Header */}
      <header className="border-b border-slate-800/90 bg-[#080D18]/95 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            {onExitNode && (
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  onExitNode();
                }}
                className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white cursor-pointer"
                title="Return to Dashboard"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm sm:text-base font-bold text-white">
                  Wireless CCTV Node
                </span>
                <span className="rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-cyan-300">
                  SEAT {boundSeatId}
                </span>
              </div>
              <p className="font-mono-tech text-[10px] text-slate-400">
                Zero-Video JSON Telemetry • {packetsSent} pkts synced
              </p>
            </div>
          </div>

          {/* Telemetry & Cloud Badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono-tech text-[10px] font-bold text-emerald-300">
              <Wifi className="h-3 w-3" />
              <span>{displayFps} FPS</span>
            </span>

            <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-tech text-[10px] font-semibold text-amber-300">
              <SunMedium className="h-3 w-3" />
              <span>{liveLuminance}%</span>
            </span>

            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono-tech text-[10px] font-bold ${
                isRtdbReady
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              <Cloud className="h-3 w-3" />
              <span>{isRtdbReady ? 'CLOUD SYNC: LIVE' : 'LOCAL SYNC'}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Main Responsive Camera Viewport */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-3 sm:p-5 gap-3">
        {/* Quick Seat Binding Bar */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 px-3.5 py-2">
          <span className="text-xs font-medium text-slate-400">Assigned Waiting Bay:</span>
          <select
            value={boundSeatId}
            onChange={(e) => setBoundSeatId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono-tech text-xs font-bold text-cyan-300 focus:border-cyan-400 focus:outline-none cursor-pointer"
          >
            {Object.values(seats).map((s) => (
              <option key={s.id} value={s.id}>
                Seat {s.id} ({s.zone})
              </option>
            ))}
          </select>
        </div>

        {/* Camera + 60 FPS HUD Canvas */}
        <div
          ref={viewportRef}
          className="relative flex-1 min-h-[340px] sm:min-h-[460px] w-full overflow-hidden rounded-3xl border border-slate-800 bg-[#05080F]"
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
              isStreaming && !privacyMode ? 'opacity-100' : 'opacity-0 pointer-events-none'
            } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
          />
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full pointer-events-none"
          />

          {isLoadingModels && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#060A12]/90 p-6 text-center backdrop-blur-md">
              <Loader2 className="h-9 w-9 animate-spin text-cyan-400" />
              <p className="mt-3 font-display text-sm font-bold text-white">
                Initializing Edge-AI Camera Node...
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Loading MediaPipe FaceLandmarker &amp; PoseLandmarker on device
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="absolute inset-x-4 top-4 z-20 flex items-start gap-2.5 rounded-2xl border border-rose-500/60 bg-rose-950/90 p-3.5 backdrop-blur-md">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <span className="text-xs text-rose-100 leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Live Status Chip */}
          <div className="absolute bottom-3 left-3 z-10 rounded-xl border border-slate-700/80 bg-[#060A12]/85 px-3 py-1.5 font-mono-tech text-[11px] font-bold text-slate-200 backdrop-blur-md">
            STATUS: <span className="text-cyan-300">{liveStatus}</span>
          </div>
        </div>
      </main>

      {/* Large Touch-Friendly Mobile Control Bar */}
      <footer className="border-t border-slate-800/90 bg-[#080D18]/95 px-4 py-3.5 backdrop-blur-xl">
        <div className="mx-auto grid max-w-4xl grid-cols-3 gap-2.5">
          {isStreaming ? (
            <button
              type="button"
              onClick={stopCameraStream}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-500/60 bg-rose-500/20 py-3 px-3 text-xs sm:text-sm font-bold text-rose-200 hover:bg-rose-500/30 transition cursor-pointer"
            >
              <Square className="h-4 w-4 fill-rose-400 text-rose-400" />
              <span>Stop Node</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startCameraStream(facingMode)}
              disabled={isLoadingModels}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-teal-500 py-3 px-3 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/25 cursor-pointer disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>Start Node</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleFlipCamera}
            disabled={isLoadingModels}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 py-3 px-3 text-xs sm:text-sm font-semibold text-slate-100 hover:border-cyan-400/60 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4 text-cyan-400" />
            <span>Flip Camera</span>
          </button>

          <button
            type="button"
            onClick={() => setPrivacyMode((p) => !p)}
            className={`inline-flex items-center justify-center gap-2 rounded-2xl border py-3 px-3 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              privacyMode
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
            }`}
          >
            {privacyMode ? (
              <EyeOff className="h-4 w-4 text-emerald-300" />
            ) : (
              <Eye className="h-4 w-4 text-cyan-300" />
            )}
            <span>{privacyMode ? 'Wireframe ON' : 'Wireframe'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

export default MobileCameraNodePage;
