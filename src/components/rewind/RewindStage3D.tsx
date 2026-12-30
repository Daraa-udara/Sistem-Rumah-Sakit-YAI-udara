"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Parts, type V, pi, dark, white, frame as frameColor, release } from "@/components/three/architecture";
import type { RewindCameraPreset, RewindEvaluatedFrame, RewindPoseState } from "@/lib/rewind/types";
import RewindStage2DFallback from "./RewindStage2DFallback";

/**
 * Isolated, purely deterministic 3D Replay Stage for WatchGuard Rewind.
 * - Zero useWardStore imports, zero wall-clock drift, zero random motion.
 * - Reuses WatchGuard blue seating and articulated patient proportions via `Parts`.
 * - Uses `frameloop="demand"` so paused playback consumes 0 GPU frames.
 * - Renders both Single and Side-by-Side Comparison in ONE lightweight Canvas.
 */

const CHAIR_BLUE = "#304a70";
const CHROME = "#c8c6c0";
const SEAT_INDEX_MAP: Record<string, number> = {
  A1: 0,
  A2: 1,
  A3: 2,
  A4: 3,
  B1: 4,
  B2: 5,
  B3: 6,
  B4: 7,
};

const SHIRTS = ["#647e91", "#d0986f", "#ebd2af", "#7e4e49", "#686957", "#7f9ea9", "#36526b", "#e4d6c4"];
const SKINS = ["#c2825c", "#efb381", "#bc835e", "#d49668", "#df9e71", "#ae7050", "#ce875e", "#eda97b"];
const TROUSERS = ["#2e3848", "#635441", "#4b4039", "#273448", "#363238", "#6a594a", "#293841", "#bba78f"];
const HAIR_DARK = "#282321";

function form(b: Parts, rows: [number, number, number, number?][], color: string, n = 14) {
  const p: number[] = [];
  const indices: number[] = [];
  rows.forEach(([y, w, d, off = 0], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * pi) / n;
      p.push(Math.cos(a) * w, y, off + Math.sin(a) * d);
      if (j) {
        const k = j * n + i;
        const l = j * n + ((i + 1) % n);
        indices.push(k - n, k, l, l, l - n, k - n);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(g, [0, 0, 0], color);
}

function buildChairMesh(): T.Group {
  const b = new Parts();
  b.soft([0, 0.452, 0.042], [1.05, 0.166, 0.8], CHAIR_BLUE, 0.078, "fabric");
  b.soft([0, 0.851, -0.319], [1.044, 0.872, 0.174], CHAIR_BLUE, 0.086, "fabric", [-0.14, 0, 0]);
  b.soft([0, 0.38, 0.021], [1.07, 0.067, 0.766], CHROME, 0.032, "metal");
  b.box([0, 0.331, 0.36], [0.15, 0.03, 0.015], "#d7e7fc", "lit");
  for (const s of [-1, 1]) {
    const u = s * 0.56;
    for (const t of [-1, 1]) {
      b.rod([u, 0.394, 0.035 + t * 0.294], [u, 0.76, 0.035 + t * 0.294], 0.024, CHROME, "metal");
    }
    b.soft([u, 0.773, 0.039], [0.083, 0.052, 0.66], frameColor, 0.02);
    for (const k of [-1, 1]) {
      b.rod([s * 0.5, 0.036, k * 0.376], [s * 0.495, 0.378, k * 0.284], 0.029, CHROME, "metal", 10);
      b.cyl([s * 0.5, 0.033, k * 0.376], 0.047, 0.043, dark);
    }
  }
  b.shadow(0, 0.04, 1.9, 1.45, 0.004);
  return b.finish(true, true);
}

function buildReplayPatient(
  index: number,
  holdingPhone: boolean,
  clutchingChest: boolean,
  eyesClosed: boolean,
  overlayHex: string,
) {
  const safeIdx = Math.abs(index) % 8;
  const shirt = SHIRTS[safeIdx];
  const skin = SKINS[safeIdx];
  const trouser = TROUSERS[safeIdx];
  const hair = safeIdx === 2 ? "#877f76" : HAIR_DARK;

  const base = new Parts();
  const body = new Parts();

  // Torso sculpted cross-sections matching WatchGuard WardCharacters
  form(
    body,
    [
      [-0.034, 0.183, 0.104],
      [0.064, 0.204, 0.142],
      [0.18, 0.18, 0.119],
      [0.37, 0.216, 0.133],
      [0.465, 0.227, 0.113],
      [0.496, 0.204, 0.095],
      [0.535, 0.085, 0.077],
      [0.54, 0.026, 0.021],
    ],
    shirt,
  );
  body.cyl([0, 0.557, 0], 0.07, 0.157, skin);
  for (const s of [-1, 1]) {
    body.oval([s * 0.065, 0.495, 0.086], [0.061, 0.067, 0.018], shirt, [0.22, 0, s * 0.51]);
  }
  for (let i = 0; i < 4; i++) {
    body.oval([0, 0.432 - i * 0.074, 0.13], [0.006, 0.006, 0.006], white, [0, 0, 0], "solid", true);
  }

  // Seated legs & arms
  for (const s of [-1, 1]) {
    const hip: V = [s * 0.107, 0.625, 0];
    const knee: V = [s * 0.131, 0.596, 0.437];
    const ankle: V = [s * 0.116, 0.126, 0.526];
    base.rod(hip, knee, 0.117, trouser, "solid", 11, 0.091);
    base.oval(knee, [0.092, 0.093, 0.097], trouser);
    base.rod(knee, ankle, 0.091, trouser, "solid", 10, 0.072);
    const shoeColor = safeIdx % 2 ? "#423528" : "#303037";
    base.oval([ankle[0], 0.073, ankle[2] + 0.077], [0.084, 0.065, 0.166], shoeColor);
    base.oval([ankle[0], 0.038, ankle[2] + 0.074], [0.085, 0.029, 0.171], "#29282c");

    const shoulder: V = [s * 0.202, 0.434, 0];
    const elbow: V = [s * 0.244, 0.138, 0.108];
    const wrist: V = holdingPhone
      ? [s * 0.073, 0.207, 0.363]
      : clutchingChest && s === -1
        ? [0.077, 0.34, 0.169]
        : [s * 0.054, eyesClosed ? 0.19 : 0.112, 0.326];
    body.rod(shoulder, elbow, 0.078, shirt, "solid", 12, 0.059);
    body.oval(shoulder, [0.08, 0.072, 0.077], shirt);
    body.oval(elbow, [0.06, 0.058, 0.061], shirt);
    body.rod(elbow, wrist, 0.059, skin, "solid", 10, 0.036);
    body.oval(wrist, [0.049, 0.033, 0.067], skin, [holdingPhone ? -0.64 : 0, 0.16 * s, 0]);
  }

  if (holdingPhone) {
    body.soft([0, 0.24, 0.373], [0.109, 0.194, 0.017], "#19212c", 0.008, "solid", [-0.42, 0, 0]);
    body.box([0, 0.24, 0.362], [0.098, 0.163, 0.006], "#71cdee", "lit", [-0.42, 0, 0]);
  }

  // Head
  const headParts = new Parts();
  form(
    headParts,
    [
      [-0.127, 0.03, 0.043, 0.046],
      [-0.102, 0.075, 0.074, 0.024],
      [-0.05, 0.097, 0.108, 0.01],
      [0.012, 0.106, 0.119],
      [0.087, 0.099, 0.111],
      [0.127, 0.083, 0.088],
      [0.15, 0.001, 0.001],
    ],
    skin,
    18,
  );
  headParts.oval([0, -0.031, 0.117], [0.019, 0.036, 0.023], skin);
  headParts.oval([0, -0.068, 0.111], [0.029, 0.004, 0.005], "#854c37");
  for (const s of [-1, 1]) {
    headParts.oval([s * 0.103, -0.011, -0.012], [0.019, 0.035, 0.021], skin);
    headParts.oval([s * 0.044, 0.027, 0.108], [0.028, 0.004, 0.007], hair, [0, 0, s * 0.11]);
    headParts.oval(
      [s * 0.043, 0.001, 0.11],
      [0.021, eyesClosed ? 0.003 : 0.009, 0.006],
      eyesClosed ? HAIR_DARK : "#fae5cd",
    );
    if (!eyesClosed) {
      headParts.oval([s * 0.043, 0.001, 0.116], [0.009, 0.01, 0.005], "#291c19");
    }
  }
  headParts.oval([0, 0.046, -0.057], [0.122, 0.133, 0.115], hair);
  headParts.oval([0, 0.105, -0.018], [0.116, 0.069, 0.147], hair, [0.21, 0, safeIdx % 2 ? 0.14 : -0.19]);

  // Simplified pose vector overlay in articulated torso space
  const overlay = new Parts();
  for (const s of [-1, 1]) {
    const path: V[] = [
      [0, 0.047, 0.152],
      [s * 0.196, 0.432, 0.116],
      [s * 0.244, 0.142, 0.19],
      holdingPhone
        ? [s * 0.074, 0.208, 0.42]
        : clutchingChest && s === -1
          ? [0.077, 0.34, 0.212]
          : [s * 0.046, eyesClosed ? 0.197 : 0.118, 0.397],
    ];
    path.forEach((pt, i) => {
      if (i) overlay.rod(path[i - 1], pt, 0.006, overlayHex, "lit", 5);
      overlay.oval(pt, [0.018, 0.018, 0.018], overlayHex, [0, 0, 0], "lit", true);
    });
  }
  overlay.rod([0, 0.46, 0.09], [0, 0.69, 0.09], 0.006, overlayHex, "lit", 5);

  const upper = body.finish(true, false);
  const face = headParts.finish(true, false);
  const lines = overlay.finish(false, false);
  face.position.set(0, 0.689, 0.012);
  upper.position.set(0, 0.629, -0.066);
  upper.add(face);
  upper.add(lines);

  const group = base.finish(true, false);
  group.add(upper);

  return { group, upper, face, lines };
}

const ReplayPatientUnit = memo(function ReplayPatientUnit({
  xOffset,
  seatId,
  pose,
  showPoseOverlay,
}: {
  xOffset: number;
  seatId: string;
  pose: RewindPoseState;
  showPoseOverlay: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const chair = useMemo(() => buildChairMesh(), []);
  useEffect(() => () => release(chair), [chair]);

  const seatIdx = SEAT_INDEX_MAP[seatId] ?? 3;
  const overlayHex = pose.holdingPhone
    ? "#10B981"
    : pose.status === "CRITICAL_FAINT"
      ? "#E11D48"
      : pose.status === "PAIN_DISTRESS"
        ? "#EA580C"
        : pose.status === "SLEEPING_WARNING"
          ? "#D97706"
          : "#0284C7";

  const patient = useMemo(
    () =>
      buildReplayPatient(
        seatIdx,
        pose.holdingPhone,
        pose.clutchingChest,
        pose.eyesClosed,
        overlayHex,
      ),
    [seatIdx, pose.holdingPhone, pose.clutchingChest, pose.eyesClosed, overlayHex],
  );
  useEffect(() => () => release(patient.group), [patient]);

  // Apply purely deterministic rotations from RewindPoseState and trigger single demand render
  useEffect(() => {
    patient.group.visible = pose.reliable;
    patient.lines.visible = showPoseOverlay && pose.reliable;
    patient.upper.rotation.set(pose.torsoPitchRad, 0, pose.torsoRollRad);
    patient.face.rotation.set(pose.headPitchRad, pose.headYawRad, pose.headRollRad);
    invalidate();
  }, [
    patient,
    pose.reliable,
    pose.torsoPitchRad,
    pose.torsoRollRad,
    pose.headPitchRad,
    pose.headYawRad,
    pose.headRollRad,
    showPoseOverlay,
    invalidate,
  ]);

  const ringColor = !pose.reliable
    ? "#94A3B8"
    : pose.holdingPhone
      ? "#10B981"
      : pose.status === "CRITICAL_FAINT"
        ? "#E11D48"
        : pose.status === "PAIN_DISTRESS"
          ? "#EA580C"
          : pose.status === "SLEEPING_WARNING"
            ? "#D97706"
            : "#0284C7";

  return (
    <group position={[xOffset, 0, 0]}>
      <primitive object={chair} />
      <primitive object={patient.group} />
      {/* Subtle grounded status halo ring on clinical floor */}
      <mesh position={[0, 0.008, 0.08]} rotation={[-pi / 2, 0, 0]}>
        <ringGeometry args={[0.7, 0.78, 36]} />
        <meshBasicMaterial color={ringColor} transparent opacity={pose.reliable ? 0.85 : 0.3} />
      </mesh>
    </group>
  );
});

function CameraRig({
  preset,
  compareMode,
}: {
  preset: RewindCameraPreset;
  compareMode: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (compareMode) {
      if (preset === "front") {
        camera.position.set(0, 1.38, 3.85);
      } else if (preset === "side") {
        camera.position.set(2.9, 1.5, 2.7);
      } else {
        camera.position.set(0.6, 1.58, 3.65);
      }
      camera.lookAt(0, 0.96, 0.05);
    } else {
      if (preset === "front") {
        camera.position.set(0, 1.24, 2.42);
      } else if (preset === "side") {
        camera.position.set(2.15, 1.26, 0.78);
      } else {
        // Close, readable three-quarter view fitting head, hands, upper body & blue WatchGuard chair
        camera.position.set(1.22, 1.46, 2.15);
      }
      camera.lookAt(0, 0.96, 0.06);
    }
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, preset, compareMode, invalidate]);

  return null;
}

function RewindGpuProbe({ containerRef }: { containerRef: React.RefObject<HTMLDivElement | null> }) {
  const gl = useThree((s) => s.gl);

  useFrame(() => {
    const el = containerRef.current;
    if (!el) return;
    el.dataset.rewindGpu = JSON.stringify({
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
    });
  });

  return null;
}

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export interface RewindStage3DProps {
  mode: "single" | "compare";
  primarySeatId: string;
  primaryLabel: string;
  primarySubtitle?: string;
  primaryFrame: RewindEvaluatedFrame;
  secondarySeatId?: string;
  secondaryLabel?: string;
  secondarySubtitle?: string;
  secondaryFrame?: RewindEvaluatedFrame;
  cameraPreset: RewindCameraPreset;
  showPoseOverlay: boolean;
}

function RewindStage3D({
  mode,
  primarySeatId,
  primaryLabel,
  primarySubtitle,
  primaryFrame,
  secondarySeatId = "B1",
  secondaryLabel = "Seat B1 · Phone example",
  secondarySubtitle,
  secondaryFrame,
  cameraPreset,
  showPoseOverlay,
}: RewindStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglReady, setWebglReady] = useState<boolean | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    setWebglReady(detectWebGLSupport());
  }, []);

  if (webglReady === false || contextLost) {
    return (
      <RewindStage2DFallback
        mode={mode}
        primaryLabel={primaryLabel}
        primarySubtitle={primarySubtitle}
        primaryFrame={primaryFrame}
        secondaryLabel={secondaryLabel}
        secondarySubtitle={secondarySubtitle}
        secondaryFrame={secondaryFrame}
        showPoseOverlay={showPoseOverlay}
        reasonNote={
          contextLost
            ? "WebGL context interrupted — showing synchronized 2D posture fallback."
            : "WebGL unavailable — showing synchronized 2D posture fallback."
        }
      />
    );
  }

  return (
    <div
      ref={containerRef}
      data-rewind-stage="3d"
      className="relative h-[270px] w-full overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-b from-[#EBF2F8] to-[#DCE7F2] sm:h-[310px]"
    >
      {webglReady && (
        <Canvas
          frameloop="demand"
          shadows="percentage"
          dpr={[1, 1.5]}
          camera={{ fov: 36, near: 0.1, far: 30, position: [1.22, 1.46, 2.15] }}
          gl={{
            alpha: false,
            antialias: true,
            stencil: false,
            powerPreference: "default",
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = T.SRGBColorSpace;
            gl.toneMapping = T.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.02;
            const dom = gl.domElement;
            dom.addEventListener("webglcontextlost", (ev) => {
              ev.preventDefault();
              setContextLost(true);
            });
            dom.addEventListener("webglcontextrestored", () => {
              setContextLost(false);
            });
          }}
          className="h-full w-full"
        >
          <color attach="background" args={["#E8F0F7"]} />
          <hemisphereLight args={["#F8FBFF", "#CBD5E1", 0.95]} />
          <directionalLight
            castShadow
            position={[3.2, 5.4, 3.8]}
            intensity={1.55}
            color="#FFFDF8"
            shadow-mapSize={[512, 512]}
            shadow-bias={-0.0004}
          />
          <directionalLight position={[-3.0, 2.8, -2.2]} intensity={0.42} color="#CFE5FF" />

          {/* Clean lightweight clinical floor pad + subtle rear wall (no second hospital!) */}
          <mesh position={[0, 0, 0]} rotation={[-pi / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[9, 7]} />
            <meshLambertMaterial color="#EDF3F9" />
          </mesh>
          <gridHelper args={[8, 16, "#CBD5E1", "#DCE6F0"]} position={[0, 0.002, 0]} />
          <mesh position={[0, 1.6, -1.65]} receiveShadow>
            <planeGeometry args={[9, 3.4]} />
            <meshLambertMaterial color="#F8FAFC" />
          </mesh>

          <CameraRig preset={cameraPreset} compareMode={mode === "compare"} />
          <RewindGpuProbe containerRef={containerRef} />

          {mode === "single" ? (
            <ReplayPatientUnit
              xOffset={0}
              seatId={primarySeatId}
              pose={primaryFrame.pose}
              showPoseOverlay={showPoseOverlay}
            />
          ) : (
            <>
              <ReplayPatientUnit
                xOffset={-0.95}
                seatId={primarySeatId}
                pose={primaryFrame.pose}
                showPoseOverlay={showPoseOverlay}
              />
              {secondaryFrame && (
                <ReplayPatientUnit
                  xOffset={0.95}
                  seatId={secondarySeatId}
                  pose={secondaryFrame.pose}
                  showPoseOverlay={showPoseOverlay}
                />
              )}
            </>
          )}
        </Canvas>
      )}

      {/* Non-blocking badges for compare labels or gap notices */}
      {mode === "compare" && (
        <div className="pointer-events-none absolute inset-x-3 top-2.5 flex items-center justify-between gap-2 text-[10.5px] font-bold">
          <span className="rounded-lg border border-rose-200 bg-white/95 px-2 py-0.5 text-rose-700 shadow-2xs">
            A4 · Alert example
          </span>
          <span className="rounded-lg border border-emerald-200 bg-white/95 px-2 py-0.5 text-emerald-700 shadow-2xs">
            B1 · Phone example (SAFE)
          </span>
        </div>
      )}

      {mode === "single" && !primaryFrame.reliable && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-slate-100/55">
          <div className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-center shadow-sm">
            <div className="text-xs font-bold text-slate-800">No reliable observation</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Tracking was unavailable at this timestamp.
            </div>
          </div>
        </div>
      )}

      {/* Bottom-left posture fidelity tag */}
      <div className="pointer-events-none absolute bottom-2 left-2.5 rounded-md border border-slate-200 bg-white/90 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600">
        {primaryFrame.pose.isIllustrative
          ? "Illustrative seated pose from unsigned telemetry"
          : "Reconstructed pose from derived angles"}
      </div>
    </div>
  );
}

export default memo(RewindStage3D);
