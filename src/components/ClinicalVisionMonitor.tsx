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
import { deriveMinimalPoseAngles } from "@/lib/rewind/poseExtractor";
import { rewindBridge } from "@/lib/rewind/bridge";
import { guardianBridge } from "@/lib/guardian/bridge";
import type { GuardianLifecycle, GuardianSourceKind } from "@/lib/guardian/signalTypes";
import { oracleBridge } from "@/lib/oracle/bridge";
import type { OracleSourceKind } from "@/lib/oracle/types";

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
  const guardianGenRef = useRef(0);
  const guardianSourceKindRef = useRef<GuardianSourceKind>("none");
  const guardianLifecycleRef = useRef<GuardianLifecycle>("unassigned");
  const guardianLastFrameMediaTimeRef = useRef(-1);
  const oracleGenRef = useRef(0);
  const oracleSourceKindRef = useRef<OracleSourceKind>("unassigned");
  const oracleFrameSeqRef = useRef(0);
  const trackCleanupRef = useRef<(() => void) | null>(null);

  const seats = useWardStore((s) => s.seats);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const settings = useWardStore((s) => s.settings);
  const updateSettings = useWardStore((s) => s.updateSettings);

  const selectedSeatIdRef = useRef(selectedSeatId);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const bindGuardianSource = useCallback(
    (
      sourceKind: GuardianSourceKind,
      lifecycle: GuardianLifecycle,
      seatId = selectedSeatIdRef.current,
      errorMessage?: string | null,
    ) => {
      guardianSourceKindRef.current = sourceKind;
      guardianLifecycleRef.current = lifecycle;
      guardianLastFrameMediaTimeRef.current = -1;
      const gen = guardianBridge.bindOpticalSource({
        seatId,
        sourceKind,
        lifecycle,
        errorMessage,
        privacyWireframeOverlay: settingsRef.current.privacyWireframe,
      });
      guardianGenRef.current = gen;
      const oracleKind: OracleSourceKind =
        sourceKind === "none" ? "unassigned" : (sourceKind as OracleSourceKind);
      oracleSourceKindRef.current = oracleKind;
      oracleGenRef.current = oracleBridge.bindOpticalSource({
        seatId,
        sourceKind: oracleKind,
        mediaTimeSec: videoRef.current?.currentTime,
        lifecycle: lifecycle === "paused" ? "paused" : lifecycle === "stopped" ? "stopped" : "active",
      });
      return gen;
    },
    [],
  );

  useEffect(() => {
    const prev = selectedSeatIdRef.current;
    if (prev && prev !== selectedSeatId) {
      rewindBridge.onCameraSeatRebound(prev);
      guardianBridge.unassignSeat(prev, "Reassigned");
      oracleBridge.unassignSeat(prev);
      if (guardianSourceKindRef.current !== "none" && guardianLifecycleRef.current !== "stopped") {
        bindGuardianSource(
          guardianSourceKindRef.current,
          guardianLifecycleRef.current,
          selectedSeatId,
        );
      }
    }
    selectedSeatIdRef.current = selectedSeatId;
  }, [selectedSeatId, bindGuardianSource]);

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
      guardianBridge.unassignSeat(selectedSeatIdRef.current, "Vision monitor unmounted");
      guardianGenRef.current = 0;
      oracleBridge.unassignSeat(selectedSeatIdRef.current);
      oracleGenRef.current = 0;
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
        if (guardianGenRef.current > 0) {
          guardianBridge.onFreshFaceRun({
            seatId: selectedSeatIdRef.current,
            generationId: guardianGenRef.current,
            failed: true,
            errorMessage: msg,
          });
        }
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
    if (trackCleanupRef.current) {
      trackCleanupRef.current();
      trackCleanupRef.current = null;
    }
    if (guardianGenRef.current > 0) {
      guardianBridge.updateLifecycle({
        seatId: selectedSeatIdRef.current,
        generationId: guardianGenRef.current,
        lifecycle: "stopped",
      });
      guardianGenRef.current = 0;
      guardianLifecycleRef.current = "stopped";
    }
    if (oracleGenRef.current > 0) {
      oracleBridge.setLifecycle({
        seatId: selectedSeatIdRef.current,
        generationId: oracleGenRef.current,
        lifecycle: "stopped",
      });
      oracleGenRef.current = 0;
    }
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
    guardianLastFrameMediaTimeRef.current = -1;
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
      const gen = bindGuardianSource("demo_clip", "starting");
      const clip = DEMO_CLIPS.find((c) => c.id === clipId) ?? DEMO_CLIPS[0];
      const v = videoRef.current;
      if (!v) return;
      v.loop = true;
      v.muted = true;
      v.playsInline = true;
      v.src = clip.src;
      v.play()
        .then(() => {
          setNeedsPlayTap(false);
          if (guardianGenRef.current === gen) {
            guardianLifecycleRef.current = "active";
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "active",
            });
          }
        })
        .catch(() => {
          setNeedsPlayTap(true);
          if (guardianGenRef.current === gen) {
            guardianLifecycleRef.current = "paused";
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "paused",
            });
          }
        });
    },
    [stopMedia, bindGuardianSource],
  );

  const handleUploadFile = useCallback(
    (file: File) => {
      stopMedia();
      setSyntheticFallback(false);
      setMirrored(false);
      setCamErr(null);
      setCustomFileName(file.name);
      const gen = bindGuardianSource("uploaded_file", "starting");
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
          if (guardianGenRef.current === gen) {
            guardianLifecycleRef.current = "active";
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "active",
            });
          }
        })
        .catch(() => {
          setNeedsPlayTap(true);
          if (guardianGenRef.current === gen) {
            guardianLifecycleRef.current = "paused";
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "paused",
            });
          }
        });
    },
    [mode, stopMedia, bindGuardianSource],
  );

  const startWebcam = useCallback(
    async (faceMode: "user" | "environment" = facing) => {
      stopMedia();
      const reqId = ++mediaReqIdRef.current;
      setSyntheticFallback(false);
      setCustomFileName(null);
      setCamErr(null);
      const gen = bindGuardianSource("webcam", "starting");
      if (!navigator.mediaDevices?.getUserMedia) {
        const msg = "Browser does not expose camera access on this origin. Switch to Demo CCTV, 2D Simulation, or upload a local video.";
        setCamErr(msg);
        setCamState("idle");
        guardianLifecycleRef.current = "error";
        guardianBridge.updateLifecycle({
          seatId: selectedSeatIdRef.current,
          generationId: gen,
          lifecycle: "error",
          errorMessage: msg,
        });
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
        const vTrack = stream.getVideoTracks()[0];
        if (vTrack) {
          const onMute = () => {
            if (!isMountedRef.current || guardianGenRef.current !== gen) return;
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "active",
              trackMuted: true,
            });
          };
          const onUnmute = () => {
            if (!isMountedRef.current || guardianGenRef.current !== gen) return;
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "active",
              trackMuted: false,
            });
          };
          const onEnded = () => {
            if (!isMountedRef.current || guardianGenRef.current !== gen) return;
            guardianLifecycleRef.current = "track_ended";
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "track_ended",
            });
            setCamState("idle");
          };
          vTrack.addEventListener("mute", onMute);
          vTrack.addEventListener("unmute", onUnmute);
          vTrack.addEventListener("ended", onEnded);
          trackCleanupRef.current = () => {
            vTrack.removeEventListener("mute", onMute);
            vTrack.removeEventListener("unmute", onUnmute);
            vTrack.removeEventListener("ended", onEnded);
          };
        }
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.muted = true;
          v.playsInline = true;
          await v.play().catch(() => {});
        }
        if (isMountedRef.current && mediaReqIdRef.current === reqId) {
          setCamState("live");
          guardianLifecycleRef.current = "active";
          guardianBridge.updateLifecycle({
            seatId: selectedSeatIdRef.current,
            generationId: gen,
            lifecycle: "active",
            trackMuted: Boolean(vTrack?.muted),
          });
        }
      } catch (err) {
        if (!isMountedRef.current || mediaReqIdRef.current !== reqId) return;
        setCamState("idle");
        const isDenied =
          err instanceof Error &&
          (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
        const msg =
          err instanceof Error
            ? `Camera unavailable: ${err.message}`
            : "Camera permission denied or no webcam detected.";
        setCamErr(msg);
        guardianLifecycleRef.current = isDenied ? "permission_denied" : "error";
        guardianBridge.updateLifecycle({
          seatId: selectedSeatIdRef.current,
          generationId: gen,
          lifecycle: isDenied ? "permission_denied" : "error",
          errorMessage: msg,
        });
      }
    },
    [facing, stopMedia, bindGuardianSource],
  );

  const startScreenShare = useCallback(async () => {
    stopMedia();
    const reqId = ++mediaReqIdRef.current;
    setSyntheticFallback(false);
    setCamErr(null);
    const gen = bindGuardianSource("screen_share", "starting");
    if (!navigator.mediaDevices?.getDisplayMedia) {
      const msg = "Screen/NVR capture is not supported in this browser.";
      setCamErr(msg);
      guardianLifecycleRef.current = "error";
      guardianBridge.updateLifecycle({
        seatId: selectedSeatIdRef.current,
        generationId: gen,
        lifecycle: "error",
        errorMessage: msg,
      });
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
      const sTrack = stream.getVideoTracks()[0];
      if (sTrack) {
        const onEnded = () => {
          if (!isMountedRef.current) return;
          if (guardianGenRef.current === gen) {
            guardianLifecycleRef.current = "track_ended";
            guardianBridge.updateLifecycle({
              seatId: selectedSeatIdRef.current,
              generationId: gen,
              lifecycle: "track_ended",
            });
            guardianGenRef.current = 0;
          }
          stopMedia();
          setCamState("idle");
        };
        sTrack.addEventListener("ended", onEnded);
        trackCleanupRef.current = () => sTrack.removeEventListener("ended", onEnded);
      }
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      if (isMountedRef.current && mediaReqIdRef.current === reqId) {
        setCamState("live");
        guardianLifecycleRef.current = "active";
        guardianBridge.updateLifecycle({
          seatId: selectedSeatIdRef.current,
          generationId: gen,
          lifecycle: "active",
        });
      }
    } catch {
      if (!isMountedRef.current || mediaReqIdRef.current !== reqId) return;
      setCamState("idle");
      const msg = "Screen/NVR share cancelled or unavailable.";
      setCamErr(msg);
      guardianLifecycleRef.current = "stopped";
      guardianBridge.updateLifecycle({
        seatId: selectedSeatIdRef.current,
        generationId: gen,
        lifecycle: "stopped",
        errorMessage: msg,
      });
    }
  }, [stopMedia, bindGuardianSource]);

  // Auto-load sample CCTV when entering Demo CCTV mode
  useEffect(() => {
    if (mode === "demo") {
      loadDemoClip("waiting");
    } else {
      stopMedia();
      setCamState("idle");
      guardianSourceKindRef.current = "none";
      guardianLifecycleRef.current = "unassigned";
      guardianBridge.unassignSeat(selectedSeatIdRef.current, "Webcam idle");
    }
    return () => stopMedia();
  }, [mode, loadDemoClip, stopMedia]);

  // Observe distinct decoded video frames via requestVideoFrameCallback when supported
  useEffect(() => {
    const video = videoRef.current as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (
            cb: (now: number, meta: { mediaTime: number }) => void,
          ) => number;
          cancelVideoFrameCallback?: (id: number) => void;
        })
      | null;
    if (!video || typeof video.requestVideoFrameCallback !== "function") return;
    let active = true;
    let handle = 0;
    const onFrame = (_now: number, meta: { mediaTime: number }) => {
      if (!active) return;
      if (guardianGenRef.current > 0 && !syntheticRef.current) {
        guardianLastFrameMediaTimeRef.current = meta.mediaTime;
        guardianBridge.onVideoFrame({
          seatId: selectedSeatIdRef.current,
          generationId: guardianGenRef.current,
          mediaTimeSec: meta.mediaTime,
          viaRvfc: true,
        });
      }
      if (video.requestVideoFrameCallback) {
        handle = video.requestVideoFrameCallback(onFrame);
      }
    };
    handle = video.requestVideoFrameCallback(onFrame);
    return () => {
      active = false;
      if (handle && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(handle);
      }
    };
  }, []);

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

            // Fallback frame progression observation when requestVideoFrameCallback is unavailable
            const supportsRvfc =
              typeof (video as HTMLVideoElement & { requestVideoFrameCallback?: unknown })
                .requestVideoFrameCallback === "function";
            if (!supportsRvfc && guardianGenRef.current > 0 && vTime !== guardianLastFrameMediaTimeRef.current) {
              guardianLastFrameMediaTimeRef.current = vTime;
              guardianBridge.onVideoFrame({
                seatId,
                generationId: guardianGenRef.current,
                mediaTimeSec: vTime,
                viaRvfc: false,
              });
            }

            // Run MediaPipe inference at clean ~18-20 FPS (>= 52ms interval) to protect 60 FPS GPU headroom
            const canInfer =
              nowMs - lastInferMs >= 52 &&
              (vTime !== lastVideoTimeRef.current || mode === "webcam");

            if (canInfer) {
              const inferStart = performance.now();
              const guardianGen = guardianGenRef.current;
              const prevVTime = lastVideoTimeRef.current;
              // Start a fresh clean Oracle session on clip loop discontinuity
              if (
                oracleGenRef.current > 0 &&
                (oracleSourceKindRef.current === "demo_clip" ||
                  oracleSourceKindRef.current === "uploaded_file") &&
                prevVTime >= 0 &&
                vTime < prevVTime - 0.5
              ) {
                oracleGenRef.current = oracleBridge.bindOpticalSource({
                  seatId,
                  sourceKind: oracleSourceKindRef.current,
                  mediaTimeSec: vTime,
                  lifecycle: "active",
                });
              }
              const oracleGen = oracleGenRef.current;
              lastInferMs = nowMs;
              lastVideoTimeRef.current = vTime;
              inferTick += 1;
              try {
                const faceRes = modelsRef.current.faceLandmarker.detectForVideo(video, nowMs);
                guardianBridge.onFreshFaceRun({
                  seatId,
                  generationId: guardianGen,
                  faceLandmarks: faceRes.faceLandmarks?.[0] ?? null,
                });
                // Run PoseLandmarker on alternating inference ticks (~10 FPS), reusing latest pose between ticks
                const poseRanThisTick = inferTick % 2 === 1 || !lastPoseRes;
                if (poseRanThisTick) {
                  lastPoseRes = modelsRef.current.poseLandmarker.detectForVideo(video, nowMs);
                  guardianBridge.onFreshPoseRun({
                    seatId,
                    generationId: guardianGen,
                    poseLandmarks: lastPoseRes?.landmarks?.[0] ?? null,
                  });
                }
                const prevLumMs = lumSamplerRef.current.getLastSampleMs();
                const lum = lumSamplerRef.current.sampleVideoLuminance(video, nowMs);
                const isFreshLum = lumSamplerRef.current.getLastSampleMs() !== prevLumMs;
                guardianBridge.onLuminanceRead({
                  seatId,
                  generationId: guardianGen,
                  luminancePct: lum,
                  isFreshSample: isFreshLum,
                });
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

                // Feed Oracle strictly with fresh derived scalars/booleans BEFORE visualMeta is discarded
                if (oracleGen > 0) {
                  oracleFrameSeqRef.current += 1;
                  const activeZones =
                    poseRanThisTick && analysis.visualMeta?.activeClutchWrists
                      ? Array.from(new Set(analysis.visualMeta.activeClutchWrists.map((w) => w.zone)))
                      : [];
                  oracleBridge.onFreshVisionFrame({
                    seatId,
                    generationId: oracleGen,
                    sourceKind: oracleSourceKindRef.current,
                    mediaTimeSec: vTime,
                    frameId: oracleFrameSeqRef.current,
                    faceRan: true,
                    faceDetected: analysis.detected,
                    hasFaceBlendshapes: Boolean(analysis.visualMeta?.hasFaceBlendshapes),
                    facialIndex: analysis.detected ? analysis.painScore : null,
                    hasValidEyeLandmarks: Boolean(analysis.visualMeta?.hasValidEyeLandmarks),
                    headRollDeg: analysis.detected ? analysis.headTiltDeg : null,
                    isEyesClosed: analysis.visualMeta ? analysis.visualMeta.isEyesClosed : null,
                    isPhoneLookdownGuard: analysis.visualMeta
                      ? analysis.visualMeta.isPhoneLookdownSafe
                      : null,
                    poseRan: poseRanThisTick,
                    poseDetected:
                      poseRanThisTick && Boolean(lastPoseLandmarks && lastPoseLandmarks.length > 0),
                    severeBodySlump: poseRanThisTick
                      ? Boolean(analysis.visualMeta?.severeBodySlump)
                      : null,
                    gestureDetected: poseRanThisTick ? analysis.chestClutchDetected : null,
                    gestureZones: activeZones,
                    luminanceFresh: isFreshLum,
                    luminancePct: lum,
                  });
                }

                const inferMs = Math.round(performance.now() - inferStart);
                const statusChanged = analysis.status !== lastStatusRef.current;
                if (statusChanged || nowMs - lastStoreCommitRef.current >= 260) {
                  lastStoreCommitRef.current = nowMs;
                  lastStatusRef.current = analysis.status;
                  const minimalPose = analysis.detected
                    ? deriveMinimalPoseAngles(
                        lastFaceLandmarks,
                        video.videoWidth / Math.max(1, video.videoHeight),
                      )
                    : undefined;
                  wardEngine.ingestVisionAnalysis(
                    seatId,
                    analysis,
                    mode === "demo" ? "DEMO_CCTV" : "LIVE_CAM",
                    minimalPose,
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
              } catch (err) {
                guardianBridge.onFreshFaceRun({
                  seatId,
                  generationId: guardianGen,
                  failed: true,
                  errorMessage: err instanceof Error ? err.message : "Detector runtime error",
                });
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
                const next = !syntheticFallback;
                setSyntheticFallback(next);
                if (next) {
                  bindGuardianSource("synthetic_fallback", "active");
                } else {
                  loadDemoClip(activeClipId);
                }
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
                bindGuardianSource("synthetic_fallback", "active");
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
            onPlay={() => {
              if (!isMountedRef.current || syntheticRef.current) return;
              if (guardianGenRef.current > 0) {
                guardianLifecycleRef.current = "active";
                guardianBridge.updateLifecycle({
                  seatId: selectedSeatIdRef.current,
                  generationId: guardianGenRef.current,
                  lifecycle: "active",
                });
              }
              if (oracleGenRef.current > 0) {
                oracleBridge.setLifecycle({
                  seatId: selectedSeatIdRef.current,
                  generationId: oracleGenRef.current,
                  lifecycle: "active",
                  mediaTimeSec: videoRef.current?.currentTime,
                });
              }
            }}
            onPause={() => {
              if (!isMountedRef.current || syntheticRef.current) return;
              if (guardianGenRef.current > 0) {
                guardianLifecycleRef.current = "paused";
                guardianBridge.updateLifecycle({
                  seatId: selectedSeatIdRef.current,
                  generationId: guardianGenRef.current,
                  lifecycle: "paused",
                });
              }
              if (oracleGenRef.current > 0) {
                oracleBridge.setLifecycle({
                  seatId: selectedSeatIdRef.current,
                  generationId: oracleGenRef.current,
                  lifecycle: "paused",
                  mediaTimeSec: videoRef.current?.currentTime,
                });
              }
            }}
            onSeeked={(e) => {
              if (!isMountedRef.current || syntheticRef.current) return;
              if (guardianGenRef.current > 0) {
                guardianBridge.onVideoFrame({
                  seatId: selectedSeatIdRef.current,
                  generationId: guardianGenRef.current,
                  mediaTimeSec: e.currentTarget.currentTime,
                  isSeekOrLoop: true,
                });
              }
              if (
                oracleGenRef.current > 0 &&
                (oracleSourceKindRef.current === "demo_clip" ||
                  oracleSourceKindRef.current === "uploaded_file")
              ) {
                oracleGenRef.current = oracleBridge.bindOpticalSource({
                  seatId: selectedSeatIdRef.current,
                  sourceKind: oracleSourceKindRef.current,
                  mediaTimeSec: e.currentTarget.currentTime,
                  lifecycle: e.currentTarget.paused ? "paused" : "active",
                });
              }
            }}
            onError={() => {
              if (!isMountedRef.current) return;
              setNeedsPlayTap(false);
              setSyntheticFallback(true);
              setCamErr("Video stream could not be decoded — switched safely to Biometric Wireframe Simulator.");
              bindGuardianSource("synthetic_fallback", "active", selectedSeatIdRef.current, "Video decode error");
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
            {hudSummary.lum < 30 && (
              <span className="chip border border-amber-300 bg-amber-50/95 font-mono text-amber-900 shadow-sm">
                LOW LIGHT ({hudSummary.lum}% &lt; 30%)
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
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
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
            LIGHT{" "}
            <b className={hudSummary.lum < 30 ? "text-amber-700" : "text-emerald-700"}>
              {hudSummary.lum}%
            </b>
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
