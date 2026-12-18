"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Clock,
  Cpu,
  Eye,
  EyeOff,
  FileVideo,
  Film,
  LayoutGrid,
  Loader2,
  MonitorUp,
  Play,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  Upload,
} from "lucide-react";
import { initVisionModels, type VisionModelBundle } from "@/lib/mediaPipeEngine";
import {
  createClinicalAnalyzer,
  createLuminanceSampler,
  type ClinicalAnalysisResult,
} from "@/lib/clinicalAnalyzer";
import { renderSeatWireframeHud, renderVisionHud } from "@/lib/canvasHudRenderer";
import { useWardStore } from "@/store/useWardStore";
import { wardEngine } from "@/lib/wardEngine";
import { getStatusMeta } from "@/lib/status";

type VisionMode = "demo" | "webcam";

const DEMO_CLIPS = [
  {
    id: "waiting",
    label: "Multi-Phase Waiting CCTV",
    src: "/samples/cctv-waiting-demo.mp4",
    hint: "Baseline monitoring + natural posture transitions",
  },
  {
    id: "sleep",
    label: "Extended Sleeping CCTV",
    src: "/samples/cctv-sleep-demo.mp4",
    hint: "Tests eyes-closed EAR < 0.18 timer (Judge 5s / Real 5m)",
  },
  {
    id: "pain",
    label: "Acute Pain / Distress CCTV",
    src: "/samples/cctv-pain-demo.mp4",
    hint: "Tests facial grimace blendshapes & posture distress",
  },
];

export default function ClinicalVisionMonitor({ mode }: { mode: VisionMode }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const modelsRef = useRef<VisionModelBundle | null>(null);
  const analyzerRef = useRef(createClinicalAnalyzer());
  const lumSamplerRef = useRef(createLuminanceSampler(500));
  const streamRef = useRef<MediaStream | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const mediaReqIdRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const lastStoreCommitRef = useRef(0);
  const lastStatusRef = useRef<string>("SAFE");
  const fpsFramesRef = useRef(0);
  const fpsTimerRef = useRef(performance.now());
  const fpsValueRef = useRef(60);

  const seats = useWardStore((s) => s.seats);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const settings = useWardStore((s) => s.settings);
  const updateSettings = useWardStore((s) => s.updateSettings);

  const selectedSeatIdRef = useRef(selectedSeatId);
  selectedSeatIdRef.current = selectedSeatId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [modelState, setModelState] = useState<"loading" | "ready" | "error">("loading");
  const [delegate, setDelegate] = useState("WebGL/GPU");
  const [modelErr, setModelErr] = useState<string | null>(null);

  const [activeClipId, setActiveClipId] = useState<string>("waiting");
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [syntheticFallback, setSyntheticFallback] = useState(false);
  const syntheticRef = useRef(false);
  syntheticRef.current = syntheticFallback;

  const [camState, setCamState] = useState<"idle" | "starting" | "live">("idle");
  const [camErr, setCamErr] = useState<string | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mirrored, setMirrored] = useState(mode === "webcam");
  const mirroredRef = useRef(mode === "webcam");
  mirroredRef.current = mirrored;

  const [needsPlayTap, setNeedsPlayTap] = useState(false);
  const [wallView, setWallView] = useState<"single" | "wall2x2">("single");
  const [hudSummary, setHudSummary] = useState<{
    fps: number;
    lum: number;
    phoneGuard: boolean;
    detected: boolean;
  }>({ fps: 60, lum: 74, phoneGuard: false, detected: false });

  // Track mount status so async getUserMedia/getDisplayMedia never leaks a live camera stream after unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      mediaReqIdRef.current += 1;
    };
  }, []);

  // Load MediaPipe FaceLandmarker + PoseLandmarker once (with manual retry capability)
  const loadVisionModels = useCallback(() => {
    setModelState("loading");
    setModelErr(null);
    initVisionModels()
      .then((bundle) => {
        if (!isMountedRef.current) return;
        modelsRef.current = bundle;
        setDelegate(bundle.delegate);
        setModelState("ready");
        useWardStore.setState((s) => ({
          vision: { ...s.vision, modelStatus: "ready", delegate: bundle.delegate, error: null },
        }));
      })
      .catch((err) => {
        if (!isMountedRef.current) return;
        const msg = err instanceof Error ? err.message : "MediaPipe failed to initialize";
        setModelErr(msg);
        setModelState("error");
        useWardStore.setState((s) => ({
          vision: { ...s.vision, modelStatus: "error", error: msg },
        }));
      });
  }, []);

  useEffect(() => {
    loadVisionModels();
  }, [loadVisionModels]);

  const stopMedia = useCallback(() => {
    mediaReqIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const v = videoRef.current;
    if (v) {
      v.pause();
      v.srcObject = null;
      v.removeAttribute("src");
      v.load();
    }
    lastVideoTimeRef.current = -1;
    lastStatusRef.current = "SAFE";
    analyzerRef.current.reset();
  }, []);

  const loadDemoClip = useCallback(
    (clipId: string) => {
      stopMedia();
      setCustomFileName(null);
      setSyntheticFallback(false);
      setActiveClipId(clipId);
      setMirrored(false);
      setCamErr(null);
      const clip = DEMO_CLIPS.find((c) => c.id === clipId) ?? DEMO_CLIPS[0];
      const v = videoRef.current;
      if (!v) return;
      v.loop = true;
      v.muted = true;
      v.playsInline = true;
      v.src = clip.src;
      v.play()
        .then(() => setNeedsPlayTap(false))
        .catch(() => setNeedsPlayTap(true));
    },
    [stopMedia],
  );

  const handleUploadFile = useCallback(
    (file: File) => {
      stopMedia();
      setSyntheticFallback(false);
      setMirrored(false);
      setCamErr(null);
      setCustomFileName(file.name);
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      const v = videoRef.current;
      if (!v) return;
      v.loop = true;
      v.muted = true;
      v.playsInline = true;
      v.src = url;
      v.play()
        .then(() => {
          setNeedsPlayTap(false);
          if (mode === "webcam") setCamState("live");
        })
        .catch(() => setNeedsPlayTap(true));
    },
    [mode, stopMedia],
  );

  const startWebcam = useCallback(
    async (faceMode: "user" | "environment" = facing) => {
      stopMedia();
      const reqId = ++mediaReqIdRef.current;
      setSyntheticFallback(false);
      setCustomFileName(null);
      setCamErr(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamErr("Browser does not expose camera access on this origin. Switch to Demo CCTV, 2D Simulation, or upload a local video.");
        setCamState("idle");
        return;
      }
      setCamState("starting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: faceMode },
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
        // Prevent ghost camera stream if user switched modes or unmounted while permission prompt was open
        if (!isMountedRef.current || mediaReqIdRef.current !== reqId) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setMirrored(faceMode === "user");
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.muted = true;
          v.playsInline = true;
          await v.play().catch(() => {});
        }
        if (isMountedRef.current && mediaReqIdRef.current === reqId) {
          setCamState("live");
        }
      } catch (err) {
        if (!isMountedRef.current || mediaReqIdRef.current !== reqId) return;
        setCamState("idle");
        setCamErr(
          err instanceof Error
            ? `Camera unavailable: ${err.message}`
            : "Camera permission denied or no webcam detected.",
        );
      }
    },
    [facing, stopMedia],
  );

  const startScreenShare = useCallback(async () => {
    stopMedia();
    const reqId = ++mediaReqIdRef.current;
    setSyntheticFallback(false);
    setCamErr(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCamErr("Screen/NVR capture is not supported in this browser.");
      return;
    }
    setCamState("starting");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24 } },
        audio: false,
      });
      if (!isMountedRef.current || mediaReqIdRef.current !== reqId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setMirrored(false);
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (!isMountedRef.current) return;
        stopMedia();
        setCamState("idle");
      });
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      if (isMountedRef.current && mediaReqIdRef.current === reqId) {
        setCamState("live");
      }
    } catch {
      if (!isMountedRef.current || mediaReqIdRef.current !== reqId) return;
      setCamState("idle");
      setCamErr("Screen/NVR share cancelled or unavailable.");
    }
  }, [stopMedia]);

  // Auto-load sample CCTV when entering Demo CCTV mode
  useEffect(() => {
    if (mode === "demo") {
      loadDemoClip("waiting");
    } else {
      stopMedia();
      setCamState("idle");
    }
    return () => stopMedia();
  }, [mode, loadDemoClip, stopMedia]);

  // Decoupled 60 FPS Canvas HUD + Smart 18-20 FPS MediaPipe Inference (Pose alternates every 2nd tick)
  useEffect(() => {
    let alive = true;
    let cachedW = 640;
    let cachedH = 360;
    let lastInferMs = 0;
    let inferTick = 0;
    let lastPoseRes: ReturnType<VisionModelBundle["poseLandmarker"]["detectForVideo"]> | null = null;
    let lastAnalysis: ClinicalAnalysisResult | null = null;
    let lastFaceLandmarks: ReturnType<VisionModelBundle["faceLandmarker"]["detectForVideo"]>["faceLandmarks"][0] | null = null;
    let lastPoseLandmarks: ReturnType<VisionModelBundle["poseLandmarker"]["detectForVideo"]>["landmarks"][0] | null = null;

    const canvasEl = canvasRef.current;
    const syncCanvasSize = () => {
      const c = canvasRef.current;
      if (!c) return;
      const rect = c.getBoundingClientRect();
      cachedW = Math.max(320, Math.round(rect.width));
      cachedH = Math.max(180, Math.round(rect.height));
      if (c.width !== cachedW || c.height !== cachedH) {
        c.width = cachedW;
        c.height = cachedH;
      }
    };
    syncCanvasSize();
    const ro =
      typeof ResizeObserver !== "undefined" && canvasEl
        ? new ResizeObserver(syncCanvasSize)
        : null;
    if (ro && canvasEl) ro.observe(canvasEl);

    const renderLoop = (nowMs: number) => {
      if (!alive) return;

      const canvas = canvasRef.current;
      const video = videoRef.current;

      fpsFramesRef.current += 1;
      if (nowMs - fpsTimerRef.current >= 500) {
        fpsValueRef.current = Math.round(
          (fpsFramesRef.current * 1000) / (nowMs - fpsTimerRef.current),
        );
        fpsFramesRef.current = 0;
        fpsTimerRef.current = nowMs;
      }

      if (canvas) {
        const w = cachedW;
        const h = cachedH;
        const ctx = canvas.getContext("2d");

        if (ctx) {
          const seatId = selectedSeatIdRef.current;
          const liveVideoReady =
            !syntheticRef.current &&
            video &&
            video.readyState >= 2 &&
            video.videoWidth > 0 &&
            !video.paused;

          if (liveVideoReady && modelsRef.current) {
            const vTime = video.currentTime;
            const curSettings = settingsRef.current;
            const activeThresholds = {
              earClosedThreshold: curSettings.earClosedThreshold,
              headTiltFaintDeg: curSettings.headTiltFaintDeg,
              painThreshold: curSettings.painThreshold,
              sleepJudgeSec: curSettings.sleepJudgeSec,
              sleepRealSec: curSettings.sleepRealSec,
            };

            // Run MediaPipe inference at clean ~18-20 FPS (>= 52ms interval) to protect 60 FPS GPU headroom
            const canInfer =
              nowMs - lastInferMs >= 52 &&
              (vTime !== lastVideoTimeRef.current || mode === "webcam");

            if (canInfer) {
              const inferStart = performance.now();
              lastInferMs = nowMs;
              lastVideoTimeRef.current = vTime;
              inferTick += 1;
              try {
                const faceRes = modelsRef.current.faceLandmarker.detectForVideo(video, nowMs);
                // Run PoseLandmarker on alternating inference ticks (~10 FPS), reusing latest pose between ticks
                if (inferTick % 2 === 1 || !lastPoseRes) {
                  lastPoseRes = modelsRef.current.poseLandmarker.detectForVideo(video, nowMs);
                }
                const lum = lumSamplerRef.current.sampleVideoLuminance(video, nowMs);
                const analysis = analyzerRef.current.analyzeFrame({
                  faceResult: faceRes,
                  poseResult: lastPoseRes,
                  timeWarpMode: curSettings.timeWarpMode,
                  thresholds: activeThresholds,
                  aspectRatio: video.videoWidth / Math.max(1, video.videoHeight),
                  luminancePct: lum,
                  nowMs,
                });
                lastAnalysis = analysis;
                lastFaceLandmarks = faceRes.faceLandmarks?.[0] ?? null;
                lastPoseLandmarks = lastPoseRes?.landmarks?.[0] ?? null;

                const inferMs = Math.round(performance.now() - inferStart);
                const statusChanged = analysis.status !== lastStatusRef.current;
                if (statusChanged || nowMs - lastStoreCommitRef.current >= 260) {
                  lastStoreCommitRef.current = nowMs;
                  lastStatusRef.current = analysis.status;
                  wardEngine.ingestVisionAnalysis(
                    seatId,
                    analysis,
                    mode === "demo" ? "DEMO_CCTV" : "LIVE_CAM",
                  );
                  useWardStore.setState((s) => ({
                    vision: {
                      ...s.vision,
                      inferenceMs: inferMs,
                      loopFps: fpsValueRef.current,
                      luminancePct: analysis.luminancePct,
                      activeSeatId: seatId,
                    },
                  }));
                  setHudSummary({
                    fps: fpsValueRef.current,
                    lum: analysis.luminancePct,
                    phoneGuard: analysis.postureContext === "LOOKING_DOWN_PHONE",
                    detected: analysis.detected,
                  });
                }
              } catch {
                // Non-fatal frame drop
              }
            }

            if (lastAnalysis) {
              renderVisionHud(ctx, {
                width: w,
                height: h,
                videoWidth: video.videoWidth,
                videoHeight: video.videoHeight,
                faceLandmarks: lastFaceLandmarks,
                poseLandmarks: lastPoseLandmarks,
                analysis: lastAnalysis,
                privacyMode: curSettings.privacyWireframe,
                mirrored: mirroredRef.current,
                fps: fpsValueRef.current,
                seatId,
                timeWarpMode: curSettings.timeWarpMode,
                thresholds: activeThresholds,
                nowMs,
              });
            }
          } else {
            // Render crisp Clinical Seat Biometric Wireframe HUD while waiting for stream or in wireframe test
            const seat =
              useWardStore.getState().seats.find((s) => s.id === seatId) ??
              useWardStore.getState().seats[0];
            if (seat) {
              const curSettings = settingsRef.current;
              renderSeatWireframeHud(ctx, {
                width: w,
                height: h,
                seat,
                timeWarpMode: curSettings.timeWarpMode,
                thresholds: {
                  earClosedThreshold: curSettings.earClosedThreshold,
                  headTiltFaintDeg: curSettings.headTiltFaintDeg,
                  painThreshold: curSettings.painThreshold,
                  sleepJudgeSec: curSettings.sleepJudgeSec,
                  sleepRealSec: curSettings.sleepRealSec,
                },
                nowMs,
              });
            }
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(renderLoop);
    };

    rafRef.current = window.requestAnimationFrame(renderLoop);
    return () => {
      alive = false;
      ro?.disconnect();
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [mode]);

  const boundSeat = seats.find((s) => s.id === selectedSeatId) ?? seats[0];
  const seatMeta = getStatusMeta(boundSeat.status);

  return (
    <div className="space-y-3">
      {/* Mode Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {mode === "demo" ? (
          <>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              {DEMO_CLIPS.map((clip) => {
                const active = !customFileName && !syntheticFallback && activeClipId === clip.id;
                return (
                  <button
                    key={clip.id}
                    onClick={() => loadDemoClip(clip.id)}
                    title={clip.hint}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      active
                        ? "bg-sky-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Film className="h-3 w-3" />
                    {clip.label}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn-ghost !px-2.5 !py-1 !text-[11px]"
            >
              <Upload className="h-3.5 w-3.5 text-sky-600" />
              Upload CCTV
            </button>
            <button
              onClick={() => {
                stopMedia();
                setSyntheticFallback((v) => !v);
              }}
              className={`btn-ghost !px-2.5 !py-1 !text-[11px] ${
                syntheticFallback ? "!border-violet-400 !bg-violet-50 !text-violet-800" : ""
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              Wireframe Sim
            </button>
          </>
        ) : (
          <>
            {camState !== "live" ? (
              <button
                onClick={() => void startWebcam(facing)}
                disabled={camState === "starting"}
                className="btn-primary !px-3 !py-1.5 !text-[11px]"
              >
                {camState === "starting" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                {camState === "starting" ? "Opening Camera..." : "Start Live Camera"}
              </button>
            ) : (
              <button
                onClick={() => {
                  stopMedia();
                  setCamState("idle");
                }}
                className="btn-danger !px-3 !py-1.5 !text-[11px]"
              >
                <CameraOff className="h-3.5 w-3.5" />
                Stop Camera
              </button>
            )}
            <button
              onClick={() => {
                const next = facing === "user" ? "environment" : "user";
                setFacing(next);
                if (camState === "live") void startWebcam(next);
              }}
              className="btn-ghost !px-2.5 !py-1.5 !text-[11px]"
              title="Flip between front webcam and rear mobile camera"
            >
              <SwitchCamera className="h-3.5 w-3.5 text-sky-600" />
              {facing === "user" ? "Front Cam" : "Rear Cam"}
            </button>
            <button
              onClick={() => void startScreenShare()}
              className="btn-ghost !px-2.5 !py-1.5 !text-[11px]"
              title="Capture hospital CCTV NVR app window"
            >
              <MonitorUp className="h-3.5 w-3.5 text-violet-600" />
              NVR Window
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn-ghost !px-2.5 !py-1.5 !text-[11px]"
            >
              <FileVideo className="h-3.5 w-3.5 text-emerald-600" />
              Local Video
            </button>
          </>
        )}

        {/* Single Focus vs 2x2 CCTV Wall Toggle */}
        <div className="ml-auto inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
          <button
            onClick={() => setWallView("single")}
            className={`rounded-md px-2 py-1 transition-colors ${
              wallView === "single" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Single
          </button>
          <button
            onClick={() => setWallView("wall2x2")}
            className={`rounded-md px-2 py-1 transition-colors ${
              wallView === "wall2x2" ? "bg-white text-sky-700 shadow-2xs" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            2×2 Wall
          </button>
        </div>

        {/* Zero-Video Privacy Wireframe Toggle */}
        <button
          onClick={() => updateSettings({ privacyWireframe: !settings.privacyWireframe })}
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-all ${
            settings.privacyWireframe
              ? "border-emerald-400 bg-emerald-50 text-emerald-800"
              : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
          }`}
        >
          {settings.privacyWireframe ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-sky-600" />
          )}
          Zero-Video Wireframe
        </button>

        {/* Judge Time-Warp Pill */}
        <button
          onClick={() =>
            updateSettings({
              timeWarpMode: settings.timeWarpMode === "JUDGE_5S" ? "REAL_5M" : "JUDGE_5S",
            })
          }
          className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-bold transition-all ${
            settings.timeWarpMode === "JUDGE_5S"
              ? "border-amber-300 bg-amber-50 text-amber-800"
              : "border-sky-200 bg-sky-50 text-sky-800"
          }`}
        >
          <Clock className="h-3 w-3" />
          {settings.timeWarpMode === "JUDGE_5S" ? "Judge 5s" : "Real 5m"}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleUploadFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {/* Seat Binding Bar */}
      <div className="panel-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold uppercase tracking-wider text-slate-600">
            Bound Seat:
          </span>
          {seats.map((seat) => {
            const active = seat.id === selectedSeatId;
            return (
              <button
                key={seat.id}
                onClick={() => {
                  selectSeat(seat.id);
                  analyzerRef.current.reset();
                }}
                className={`rounded-lg px-2 py-0.5 font-mono text-[10.5px] font-bold transition-all ${
                  active
                    ? "border border-sky-600 bg-sky-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                {seat.id}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 font-mono text-[10.5px]">
          {modelState === "loading" && (
            <span className="flex items-center gap-1 font-semibold text-amber-700">
              <Loader2 className="h-3 w-3 animate-spin" /> Loading MediaPipe Face + Pose…
            </span>
          )}
          {modelState === "ready" && (
            <span className="flex items-center gap-1 font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              MediaPipe Ready ({delegate})
            </span>
          )}
          {modelState === "error" && (
            <span className="flex items-center gap-2 font-semibold text-rose-600">
              <span>{modelErr ?? "Model load failed"}</span>
              <button
                onClick={loadVisionModels}
                className="rounded-md border border-rose-300 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-50"
              >
                Retry AI Models
              </button>
            </span>
          )}
        </div>
      </div>

      {camErr && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <span className="font-medium">{camErr}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {mode === "webcam" && (
              <button
                onClick={() => wardEngine.setSource("demo")}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-50"
              >
                <Film className="h-3 w-3" />
                Switch to Demo CCTV
              </button>
            )}
            <button
              onClick={() => wardEngine.setSource("sim")}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50"
            >
              <LayoutGrid className="h-3 w-3" />
              2D Simulation
            </button>
            <button
              onClick={() => {
                setCamErr(null);
                setSyntheticFallback(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-white px-2.5 py-1 text-[11px] font-bold text-violet-700 hover:bg-violet-50"
            >
              <Cpu className="h-3 w-3" />
              Wireframe Sim
            </button>
          </div>
        </div>
      )}

      {/* Bright Video + 60 FPS Canvas 2D Biometric HUD Stage (Single Focus or 2x2 CCTV Wall) */}
      <div className={wallView === "wall2x2" ? "grid gap-2.5 sm:grid-cols-2" : ""}>
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#EEF4FA] shadow-inner">
          <video
            ref={videoRef}
            muted
            playsInline
            crossOrigin="anonymous"
            onError={() => {
              if (!isMountedRef.current) return;
              setNeedsPlayTap(false);
              setSyntheticFallback(true);
              setCamErr("Video stream could not be decoded — switched safely to Biometric Wireframe Simulator.");
            }}
            className={`h-full w-full object-cover transition-opacity duration-200 ${
              settings.privacyWireframe || syntheticFallback || (mode === "webcam" && camState !== "live")
                ? "opacity-0"
                : "opacity-100"
            } ${mirrored ? "-scale-x-100" : ""}`}
          />

          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Top-Left Live Feed Badge */}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <span className="chip border border-slate-200 bg-white/95 text-slate-800 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {mode === "demo"
                ? customFileName
                  ? `UPLOADED CCTV · ${customFileName}`
                  : syntheticFallback
                    ? "WIREFRAME SIMULATOR"
                    : `DEMO CCTV · ${DEMO_CLIPS.find((c) => c.id === activeClipId)?.label.toUpperCase()}`
                : camState === "live"
                  ? `LIVE CAMERA · ${boundSeat.label}`
                  : `STANDBY WIREFRAME · ${boundSeat.label}`}
            </span>

            {hudSummary.phoneGuard && (
              <span className="chip border border-sky-300 bg-sky-50/95 text-sky-800 shadow-sm">
                <Smartphone className="h-3 w-3" />
                Phone-Lookdown Guard Active
              </span>
            )}
          </div>

          {/* Autoplay Tap Overlay if Browser Blocked Video Autoplay */}
          {needsPlayTap && (
            <div className="absolute inset-0 grid place-items-center bg-slate-900/45">
              <button
                onClick={() => {
                  void videoRef.current?.play().then(() => setNeedsPlayTap(false));
                }}
                className="btn-primary !rounded-full !px-5 !py-2.5 text-sm shadow-lg"
              >
                <Play className="h-4 w-4" />
                Play Hospital CCTV Stream
              </button>
            </div>
          )}
        </div>

        {/* Tiles 2-4 in 2x2 CCTV Wall Mode: Synced Zero-Video Biometric Wireframe Feeds */}
        {wallView === "wall2x2" &&
          seats
            .filter((s) => s.id !== selectedSeatId)
            .slice(0, 3)
            .map((tileSeat) => {
              const tMeta = getStatusMeta(tileSeat.status);
              const tiltRad = Math.min(45, tileSeat.metrics.headTiltDeg) * (tileSeat.status === "CRITICAL_FAINT" ? 1 : 0.35);
              return (
                <button
                  key={`wall-${tileSeat.id}`}
                  type="button"
                  onClick={() => {
                    selectSeat(tileSeat.id);
                    analyzerRef.current.reset();
                  }}
                  className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 p-3 text-left transition-colors hover:border-sky-400"
                >
                  {/* Subtle tactical blueprint grid */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                  {/* Live Wireframe Silhouette SVG */}
                  <svg viewBox="0 0 240 135" className="absolute inset-0 h-full w-full">
                    <g transform={`translate(120, 74) rotate(${tiltRad.toFixed(1)})`}>
                      <circle cx="0" cy="-26" r="15" fill="none" stroke={tMeta.hex} strokeWidth="1.6" />
                      <line x1="-6" y1="-28" x2="-2" y2="-28" stroke={tMeta.hex} strokeWidth="1.8" />
                      <line x1="2" y1="-28" x2="6" y2="-28" stroke={tMeta.hex} strokeWidth="1.8" />
                      <line x1="0" y1="-11" x2="0" y2="28" stroke={tMeta.hex} strokeWidth="1.6" />
                      <line x1="-24" y1="0" x2="24" y2="0" stroke={tMeta.hex} strokeWidth="1.6" />
                      <line x1="-24" y1="0" x2="-30" y2="26" stroke={tMeta.hex} strokeWidth="1.4" />
                      <line x1="24" y1="0" x2="30" y2="26" stroke={tMeta.hex} strokeWidth="1.4" />
                    </g>
                  </svg>

                  {/* Top-Left Camera Channel Pill */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tMeta.hex }} />
                      {tileSeat.label} · {tileSeat.sourceNode}
                    </span>
                    <span
                      className="rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold"
                      style={{ color: tMeta.hex, backgroundColor: `${tMeta.hex}22` }}
                    >
                      {tMeta.shortLabel}
                    </span>
                  </div>

                  {/* Bottom Biometric Readout Strip */}
                  <div className="absolute inset-x-3 bottom-2.5 z-10 flex items-center justify-between rounded-md border border-white/10 bg-slate-900/90 px-2.5 py-1 font-mono text-[10px] tabular-nums text-slate-200">
                    <span>EAR {tileSeat.metrics.ear.toFixed(2)}</span>
                    <span>TILT {tileSeat.metrics.headTiltDeg.toFixed(0)}°</span>
                    <span>PAIN {tileSeat.metrics.painScore}%</span>
                  </div>
                </button>
              );
            })}
      </div>

      {/* Bottom Live Clinical Evidence Strip */}
      <div className="panel-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-mono">
          <span style={{ color: seatMeta.hex }} className="font-bold">
            ● {boundSeat.label}: {seatMeta.shortLabel}
          </span>
          <span className="text-slate-600">
            EAR <b className="text-sky-700">{boundSeat.metrics.ear.toFixed(2)}</b>
          </span>
          <span className="text-slate-600">
            TILT <b className="text-slate-900">{boundSeat.metrics.headTiltDeg.toFixed(1)}°</b>
          </span>
          <span className="text-slate-600">
            PAIN <b className="text-orange-600">{boundSeat.metrics.painScore}%</b>
          </span>
          <span className="text-slate-600">
            EYES CLOSED <b className="text-amber-700">{boundSeat.metrics.eyesClosedSec.toFixed(1)}s</b>
          </span>
          <span className="text-slate-600">
            LIGHT <b className="text-emerald-700">{hudSummary.lum}%</b>
          </span>
        </div>
        <button
          onClick={() => analyzerRef.current.reset()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700"
        >
          <RefreshCcw className="h-3 w-3" />
          Reset Timer
        </button>
      </div>
    </div>
  );
}
