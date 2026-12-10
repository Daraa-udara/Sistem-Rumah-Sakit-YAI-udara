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
  const [hudSummary, setHudSummary] = useState<{
    fps: number;
    lum: number;
    phoneGuard: boolean;
    detected: boolean;
  }>({ fps: 60, lum: 74, phoneGuard: false, detected: false });

  // Load MediaPipe FaceLandmarker + PoseLandmarker once
  useEffect(() => {
    let alive = true;
    setModelState("loading");
    initVisionModels()
      .then((bundle) => {
        if (!alive) return;
        modelsRef.current = bundle;
        setDelegate(bundle.delegate);
        setModelState("ready");
        useWardStore.setState((s) => ({
          vision: { ...s.vision, modelStatus: "ready", delegate: bundle.delegate, error: null },
        }));
      })
      .catch((err) => {
        if (!alive) return;
        const msg = err instanceof Error ? err.message : "MediaPipe failed to initialize";
        setModelErr(msg);
        setModelState("error");
        useWardStore.setState((s) => ({
          vision: { ...s.vision, modelStatus: "error", error: msg },
        }));
      });
    return () => {
      alive = false;
    };
  }, []);

  const stopMedia = useCallback(() => {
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
      setSyntheticFallback(false);
      setCustomFileName(null);
      setCamErr(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamErr("Browser does not expose camera access on this origin. Use Upload Video or HTTPS/localhost.");
        setCamState("idle");
        return;
      }
      setCamState("starting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: faceMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setMirrored(faceMode === "user");
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.muted = true;
          v.playsInline = true;
          await v.play().catch(() => {});
        }
        setCamState("live");
      } catch (err) {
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
      streamRef.current = stream;
      setMirrored(false);
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        stopMedia();
        setCamState("idle");
      });
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      setCamState("live");
    } catch {
      setCamState("idle");
      setCamErr("Screen/NVR share cancelled.");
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

  // Dedicated 60 FPS requestAnimationFrame loop (NEVER calls React setState at 60 FPS!)
  useEffect(() => {
    let alive = true;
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
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect.width));
        const h = Math.max(180, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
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
            let analysis: ClinicalAnalysisResult | null = null;
            let faceLandmarks = null;
            let poseLandmarks = null;

            const inferStart = performance.now();
            try {
              // Detect when video clock advances or webcam frame is fresh
              if (vTime !== lastVideoTimeRef.current || mode === "webcam") {
                lastVideoTimeRef.current = vTime;
                const faceRes = modelsRef.current.faceLandmarker.detectForVideo(video, nowMs);
                const poseRes = modelsRef.current.poseLandmarker.detectForVideo(video, nowMs);
                const lum = lumSamplerRef.current.sampleVideoLuminance(video, nowMs);
                analysis = analyzerRef.current.analyzeFrame({
                  faceResult: faceRes,
                  poseResult: poseRes,
                  timeWarpMode: settingsRef.current.timeWarpMode,
                  aspectRatio: video.videoWidth / Math.max(1, video.videoHeight),
                  luminancePct: lum,
                  nowMs,
                });
                faceLandmarks = faceRes.faceLandmarks?.[0] ?? null;
                poseLandmarks = poseRes.landmarks?.[0] ?? null;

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
                      luminancePct: analysis!.luminancePct,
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
              }
            } catch {
              // Non-fatal frame drop
            }

            if (analysis) {
              renderVisionHud(ctx, {
                width: w,
                height: h,
                videoWidth: video.videoWidth,
                videoHeight: video.videoHeight,
                faceLandmarks,
                poseLandmarks,
                analysis,
                privacyMode: settingsRef.current.privacyWireframe,
                mirrored: mirroredRef.current,
                fps: fpsValueRef.current,
                seatId,
                nowMs,
              });
            }
          } else {
            // Render crisp High-Neon Seat Biometric Wireframe HUD while waiting for stream or in wireframe test
            const seat =
              useWardStore.getState().seats.find((s) => s.id === seatId) ??
              useWardStore.getState().seats[0];
            if (seat) {
              renderSeatWireframeHud(ctx, {
                width: w,
                height: h,
                seat,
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
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-cyan-400/20 bg-[#050B18] p-0.5">
              {DEMO_CLIPS.map((clip) => {
                const active = !customFileName && !syntheticFallback && activeClipId === clip.id;
                return (
                  <button
                    key={clip.id}
                    onClick={() => loadDemoClip(clip.id)}
                    title={clip.hint}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      active
                        ? "bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_12px_rgba(0,240,255,0.3)]"
                        : "text-slate-400 hover:text-white"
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
              <Upload className="h-3.5 w-3.5 text-[#00F0FF]" />
              Upload CCTV
            </button>
            <button
              onClick={() => {
                stopMedia();
                setSyntheticFallback((v) => !v);
              }}
              className={`btn-ghost !px-2.5 !py-1 !text-[11px] ${
                syntheticFallback ? "!border-[#B537F2] !bg-[#B537F2]/20 !text-[#E4B8FF]" : ""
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
              <SwitchCamera className="h-3.5 w-3.5 text-[#00F0FF]" />
              {facing === "user" ? "Front Cam" : "Rear Cam"}
            </button>
            <button
              onClick={() => void startScreenShare()}
              className="btn-ghost !px-2.5 !py-1.5 !text-[11px]"
              title="Capture hospital CCTV NVR app window"
            >
              <MonitorUp className="h-3.5 w-3.5 text-[#B537F2]" />
              NVR Window
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn-ghost !px-2.5 !py-1.5 !text-[11px]"
            >
              <FileVideo className="h-3.5 w-3.5 text-[#00FF9D]" />
              Local Video
            </button>
          </>
        )}

        {/* Zero-Video Privacy Neon Wireframe Toggle */}
        <button
          onClick={() => updateSettings({ privacyWireframe: !settings.privacyWireframe })}
          className={`ml-auto flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-all ${
            settings.privacyWireframe
              ? "border-[#00FF9D] bg-[#00FF9D]/18 text-[#00FF9D] shadow-[0_0_16px_rgba(0,255,157,0.35)]"
              : "border-cyan-400/25 bg-[#060C1C] text-slate-300 hover:border-cyan-400/60"
          }`}
        >
          {settings.privacyWireframe ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-[#00F0FF]" />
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
              ? "border-[#FFB800]/70 bg-[#FFB800]/18 text-[#FFB800] shadow-[0_0_12px_rgba(255,184,0,0.3)]"
              : "border-cyan-400/35 bg-[#00F0FF]/12 text-[#00F0FF]"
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
          <span className="font-bold uppercase tracking-wider text-cyan-300/80">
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
                    ? "border border-[#00F0FF] bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_10px_rgba(0,240,255,0.4)]"
                    : "border border-cyan-400/15 bg-[#040914] text-slate-400 hover:text-white"
                }`}
              >
                {seat.id}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 font-mono text-[10.5px]">
          {modelState === "loading" && (
            <span className="flex items-center gap-1 text-[#FFB800]">
              <Loader2 className="h-3 w-3 animate-spin" /> Loading MediaPipe Face + Pose…
            </span>
          )}
          {modelState === "ready" && (
            <span className="flex items-center gap-1 text-[#00FF9D]">
              <ShieldCheck className="h-3.5 w-3.5" />
              MediaPipe Ready ({delegate})
            </span>
          )}
          {modelState === "error" && (
            <span className="text-[#FF5C93]">{modelErr ?? "Model load failed"}</span>
          )}
        </div>
      </div>

      {camErr && (
        <div className="rounded-xl border border-[#FF0055]/50 bg-[#FF0055]/12 px-3 py-2 text-xs text-[#FF85AE]">
          {camErr}
        </div>
      )}

      {/* High-Neon Video + 60 FPS Canvas 2D Biometric HUD Stage */}
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-cyan-400/40 bg-[#03060D] shadow-[0_0_32px_rgba(0,240,255,0.16)]">
        <video
          ref={videoRef}
          muted
          playsInline
          crossOrigin="anonymous"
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
          <span className="chip border border-cyan-400/45 bg-[#040914]/90 text-[#00F0FF] backdrop-blur-md">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#00FF9D]" />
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
            <span className="chip border border-[#00F0FF]/60 bg-[#042436]/90 text-[#8DF8FF]">
              <Smartphone className="h-3 w-3" />
              Phone-Lookdown Guard Active
            </span>
          )}
        </div>

        {/* Autoplay Tap Overlay if Browser Blocked Video Autoplay */}
        {needsPlayTap && (
          <div className="absolute inset-0 grid place-items-center bg-[#03060D]/70 backdrop-blur-xs">
            <button
              onClick={() => {
                void videoRef.current?.play().then(() => setNeedsPlayTap(false));
              }}
              className="btn-primary !rounded-full !px-5 !py-2.5 text-sm"
            >
              <Play className="h-4 w-4" />
              Play Hospital CCTV Stream
            </button>
          </div>
        )}
      </div>

      {/* Bottom Live Clinical Evidence Strip */}
      <div className="panel-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-mono">
          <span style={{ color: seatMeta.hex }} className="font-bold">
            ● {boundSeat.label}: {seatMeta.shortLabel}
          </span>
          <span className="text-slate-300">
            EAR <b className="text-[#00F0FF]">{boundSeat.metrics.ear.toFixed(2)}</b>
          </span>
          <span className="text-slate-300">
            TILT <b className="text-white">{boundSeat.metrics.headTiltDeg.toFixed(1)}°</b>
          </span>
          <span className="text-slate-300">
            PAIN <b className="text-[#FF8533]">{boundSeat.metrics.painScore}%</b>
          </span>
          <span className="text-slate-300">
            EYES CLOSED <b className="text-[#FFB800]">{boundSeat.metrics.eyesClosedSec.toFixed(1)}s</b>
          </span>
          <span className="text-slate-300">
            LIGHT <b className="text-[#00FF9D]">{hudSummary.lum}%</b>
          </span>
        </div>
        <button
          onClick={() => analyzerRef.current.reset()}
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 px-2 py-0.5 text-[10.5px] font-semibold text-cyan-300 hover:border-cyan-400/60"
        >
          <RefreshCcw className="h-3 w-3" />
          Reset Timer
        </button>
      </div>
    </div>
  );
}
