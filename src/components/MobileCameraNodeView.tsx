"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  Loader2,
  Radio,
  ShieldCheck,
  SwitchCamera,
} from "lucide-react";
import { initVisionModels, type VisionModelBundle } from "@/lib/mediaPipeEngine";
import {
  createClinicalAnalyzer,
  createLuminanceSampler,
  type ClinicalAnalysisResult,
} from "@/lib/clinicalAnalyzer";
import { renderVisionHud } from "@/lib/canvasHudRenderer";
import { useWardStore } from "@/store/useWardStore";
import { wardEngine } from "@/lib/wardEngine";
import { getStatusMeta } from "@/lib/status";

const SEAT_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"];

export default function MobileCameraNodeView({ initialSeat = "A4" }: { initialSeat?: string }) {
  const validInitial = SEAT_IDS.includes(initialSeat.toUpperCase())
    ? initialSeat.toUpperCase()
    : "A4";
  const [seatId, setSeatId] = useState(validInitial);
  const seatIdRef = useRef(validInitial);
  seatIdRef.current = seatId;

  // Sync seatId whenever URL query param (?seat=B2) resolves asynchronously
  useEffect(() => {
    const normalized = initialSeat.toUpperCase();
    if (SEAT_IDS.includes(normalized)) {
      setSeatId(normalized);
      analyzerRef.current.reset();
    }
  }, [initialSeat]);

  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [privacyWireframe, setPrivacyWireframe] = useState(false);
  const privacyRef = useRef(false);
  privacyRef.current = privacyWireframe;

  const [modelState, setModelState] = useState<"loading" | "ready" | "error">("loading");
  const [camState, setCamState] = useState<"idle" | "starting" | "live">("idle");
  const [camErr, setCamErr] = useState<string | null>(null);
  const [liveHud, setLiveHud] = useState({
    fps: 0,
    ear: 0.31,
    tilt: 0,
    pain: 0,
    status: "SAFE",
    lum: 75,
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modelsRef = useRef<VisionModelBundle | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyzerRef = useRef(createClinicalAnalyzer());
  const lumSamplerRef = useRef(createLuminanceSampler(500));
  const mountedRef = useRef(true);

  const settings = useWardStore((s) => s.settings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const syncTransport = useWardStore((s) => s.syncTransport);

  useEffect(() => {
    mountedRef.current = true;
    wardEngine.attachPassive();
    initVisionModels()
      .then((bundle) => {
        if (!mountedRef.current) return;
        modelsRef.current = bundle;
        setModelState("ready");
      })
      .catch(() => {
        if (!mountedRef.current) return;
        setModelState("error");
      });

    return () => {
      mountedRef.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const startCamera = useCallback(async (dir: "user" | "environment") => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamErr(null);
    setCamState("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access requires HTTPS or localhost.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: dir },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        v.muted = true;
        v.playsInline = true;
        await v.play();
      }
      setCamState("live");
    } catch (err) {
      if (!mountedRef.current) return;
      setCamErr(err instanceof Error ? err.message : "Camera permission denied.");
      setCamState("idle");
    }
  }, []);

  useEffect(() => {
    void startCamera(facing);
  }, [facing, startCamera]);

  // Decoupled 18-20 FPS MediaPipe inference + 60 FPS Canvas HUD + 0ms/1.5s Telemetry Sync
  // Only spins rAF when camera stream is actually live (0% idle CPU/battery if camera is denied!)
  useEffect(() => {
    if (camState !== "live") return;
    let raf = 0;
    let lastInferAt = 0;
    let lastUiCommit = 0;
    let lastPushAt = 0;
    let lastPushedStatus = "SAFE";
    let inferCount = 0;
    let cachedFace: ReturnType<VisionModelBundle["faceLandmarker"]["detectForVideo"]> | null = null;
    let cachedPose: ReturnType<VisionModelBundle["poseLandmarker"]["detectForVideo"]> | null = null;
    let lastAnalysis: ClinicalAnalysisResult | null = null;
    let fpsFrames = 0;
    let fpsStart = performance.now();
    let fpsVal = 30;

    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c || v.readyState < 2 || v.videoWidth === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rectW = c.clientWidth || 640;
      const rectH = c.clientHeight || 480;
      const tw = Math.round(rectW * dpr);
      const th = Math.round(rectH * dpr);
      if (c.width !== tw || c.height !== th) {
        c.width = tw;
        c.height = th;
      }

      fpsFrames += 1;
      if (now - fpsStart >= 1000) {
        fpsVal = Math.round((fpsFrames * 1000) / (now - fpsStart));
        fpsFrames = 0;
        fpsStart = now;
      }

      const curSettings = settingsRef.current;
      const activeThresholds = {
        earClosedThreshold: curSettings.earClosedThreshold,
        headTiltFaintDeg: curSettings.headTiltFaintDeg,
        painThreshold: curSettings.painThreshold,
        sleepJudgeSec: curSettings.sleepJudgeSec,
        sleepRealSec: curSettings.sleepRealSec,
      };

      const bundle = modelsRef.current;
      if (bundle && now - lastInferAt >= 52) {
        lastInferAt = now;
        inferCount += 1;
        try {
          cachedFace = bundle.faceLandmarker.detectForVideo(v, now);
          if (inferCount % 2 === 1 || !cachedPose) {
            cachedPose = bundle.poseLandmarker.detectForVideo(v, now);
          }
          const lum = lumSamplerRef.current.sampleVideoLuminance(v, now);
          lastAnalysis = analyzerRef.current.analyzeFrame({
            faceResult: cachedFace,
            poseResult: cachedPose,
            timeWarpMode: curSettings.timeWarpMode,
            thresholds: activeThresholds,
            aspectRatio: v.videoWidth / Math.max(1, v.videoHeight),
            luminancePct: lum,
            nowMs: now,
          });
        } catch {
          /* ignore frame error */
        }
      }

      const faceLandmarks = cachedFace?.faceLandmarks?.[0] ?? null;
      const poseLandmarks = cachedPose?.landmarks?.[0] ?? null;

      if (lastAnalysis) {
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderVisionHud(ctx, {
            width: rectW,
            height: rectH,
            videoWidth: v.videoWidth,
            videoHeight: v.videoHeight,
            faceLandmarks,
            poseLandmarks,
            analysis: lastAnalysis,
            privacyMode: privacyRef.current,
            mirrored: facing === "user",
            fps: fpsVal,
            seatId: seatIdRef.current,
            timeWarpMode: curSettings.timeWarpMode,
            thresholds: activeThresholds,
            nowMs: now,
          });
          ctx.restore();
        }

        // Smart push to Frontdesk via wardEngine (0ms on status change, 450ms steady heartbeat)
        const statusChanged = lastAnalysis.status !== lastPushedStatus;
        if (statusChanged || now - lastPushAt >= 450) {
          lastPushedStatus = lastAnalysis.status;
          lastPushAt = now;
          wardEngine.ingestVisionAnalysis(seatIdRef.current, lastAnalysis, "MOBILE_NODE");
        }

        if (now - lastUiCommit >= 250) {
          lastUiCommit = now;
          setLiveHud({
            fps: fpsVal,
            ear: lastAnalysis.ear,
            tilt: lastAnalysis.headTiltDeg,
            pain: lastAnalysis.painScore,
            status: lastAnalysis.status,
            lum: lastAnalysis.luminancePct,
          });
        }
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [facing, camState]);

  const meta = getStatusMeta(liveHud.status as "SAFE");

  return (
    <div className="min-h-dvh bg-[#F1F5F9] px-3 py-4 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-3">
        {/* Top Mobile Camera Node Bar */}
        <header className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <div className="font-display text-sm font-bold text-slate-900">
                WatchGuard Mobile CCTV Node
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500">
                <Radio className="h-3 w-3 text-emerald-600" />
                <span>
                  {syncTransport === "FIREBASE_RTDB" ? "FIREBASE RTDB LIVE" : "LOCAL SYNC LIVE"}
                </span>
                <span>·</span>
                <span>0 BYTES VIDEO UPLOADED</span>
              </div>
            </div>
          </div>

          <Link href="/dashboard" className="btn-ghost !px-2.5 !py-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Frontdesk</span>
          </Link>
        </header>

        {/* Controls Bar: Seat Selector + Flip + Privacy Wireframe */}
        <div className="panel flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex items-center gap-2">
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Seat
            </label>
            <select
              value={seatId}
              onChange={(e) => setSeatId(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              {SEAT_IDS.map((id) => (
                <option key={id} value={id}>
                  Seat {id}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
              className="btn-ghost !px-2.5 !py-1.5 text-xs"
            >
              <SwitchCamera className="h-3.5 w-3.5 text-sky-600" />
              <span>{facing === "user" ? "Front Cam" : "Rear Cam"}</span>
            </button>
            <button
              onClick={() => setPrivacyWireframe((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                privacyWireframe
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {privacyWireframe ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{privacyWireframe ? "Wireframe On" : "Privacy Mesh"}</span>
              </span>
            </button>
          </div>
        </div>

        {/* Camera + Canvas 2D HUD Viewport */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 shadow-sm">
          <video
            ref={videoRef}
            className={`h-full w-full object-cover ${privacyWireframe ? "opacity-0" : "opacity-100"} ${facing === "user" ? "-scale-x-100" : ""}`}
            playsInline
            muted
          />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

          {(camState === "starting" || modelState === "loading") && !camErr && (
            <div className="absolute inset-0 grid place-items-center bg-slate-950/75 p-4 text-center text-xs text-white">
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
                <span>Initializing Edge Vision Camera Node…</span>
              </div>
            </div>
          )}

          {camErr && (
            <div className="absolute inset-0 grid place-items-center bg-slate-950/85 p-6 text-center text-white">
              <div className="max-w-xs space-y-3">
                <CameraOff className="mx-auto h-7 w-7 text-rose-400" />
                <div className="font-display text-sm font-bold">Camera Access Unavailable</div>
                <p className="text-xs text-slate-300">{camErr}</p>
                <button
                  onClick={() => void startCamera(facing)}
                  className="btn-primary mx-auto !py-2 text-xs"
                >
                  Retry Camera Access
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Tabular Biometric Readout Strip */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: "STATUS", value: meta.shortLabel, color: meta.hex },
            { label: "EAR", value: liveHud.ear.toFixed(2), color: "#0284C7" },
            { label: "TILT", value: `${liveHud.tilt.toFixed(1)}°`, color: "#E11D48" },
            { label: "FPS", value: `${liveHud.fps}`, color: "#059669" },
          ].map((k) => (
            <div key={k.label} className="panel px-3 py-2.5 text-center">
              <div className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                {k.label}
              </div>
              <div
                className="mt-1 font-mono text-sm font-bold tabular-nums"
                style={{ color: k.color }}
              >
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {/* Low Ambient Light Warning (<30%) */}
        {camState === "live" && liveHud.lum < 30 && (
          <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-mono text-[10.5px] font-bold text-amber-900">
            <span>LOW AMBIENT LIGHT ({liveHud.lum}% &lt; 30%) — INCREASE ROOM LIGHTING OR IR ASSIST</span>
          </div>
        )}

        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Streaming compact ~450B anonymous telemetry packets for Seat {seatId}
          </span>
          <Activity className="h-3.5 w-3.5" />
        </div>
      </div>
    </div>
  );
}
