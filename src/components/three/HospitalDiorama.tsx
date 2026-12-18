"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useWardStore } from "@/store/useWardStore";
import NeonLightingRig from "./NeonLightingRig";
import HospitalEnvironment from "./HospitalEnvironment";
import WaitingRoomInterior, {
  SEAT_COORDS,
} from "./WaitingRoomInterior";
import WardCharacters, { type HeroDemoPhase } from "./WardCharacters";
import NeonTelemetryOverlays from "./NeonTelemetryOverlays";

export interface StationCamera {
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * 5-Stage Sunlit 3-Story Hospital Campus Guided Tour Choreography:
 * 0 -> 1. Campus Aerial: Full 3-story sunlit white hospital, curved driveway, fountain, ambulances, trees & 24-building skyline
 * 1 -> 2. Front Entrance Hero: Architectural facade view across the circular tiered stone fountain courtyard
 * 2 -> 3. Waiting Room Overview: Architectural cutaway straight into the bright ground-floor Waiting Room (A1-B4, Frontdesk, CCTV)
 * 3 -> 4. Phone Filter (B1): Close-up on Phone-Lookdown Safe patient with AI detection cones & Cyan/Emerald filter halo
 * 4 -> 5. Seat A4 Emergency: Close-up on Seat A4 slumping with pulsing Code Blue ring & incoming striding Triage Nurse
 */
export const STATION_CAMERAS: StationCamera[] = [
  // 0: 1. Campus Aerial (3-Story Sunlit White Hospital + Fountain + Ambulances + Skyline)
  { position: [22.0, 17.0, 27.0], target: [0.0, 3.6, 2.8] },
  // 1: 2. Front Entrance Hero (Facade Across Courtyard Fountain)
  { position: [9.2, 5.4, 22.8], target: [0.0, 4.2, 2.2] },
  // 2: 3. Waiting Room Overview (Inside Cutaway: 8 Seats, Frontdesk, CCTV)
  { position: [10.6, 13.4, 13.8], target: [-1.45, 0.45, 0.55] },
  // 3: 4. Phone Filter (B1 Phone-Lookdown Guard + AI Cones)
  { position: [8.0, 7.2, 10.0], target: [0.9, 1.15, -1.5] },
  // 4: 5. Seat A4 Emergency Focus (Syncope Slump + Incoming Triage Nurse)
  { position: [-6.8, 5.8, 8.2], target: [-2.1, 0.55, 1.85] },
];

const DESIGN_ASPECT = 1.35;

// Pre-allocated Exterior-to-Interior Zoom-In Splines (Zero per-frame heap allocations!)
const ZOOM_POS_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(12.8, 8.0, 24.5), // Beat 1: Establishing 3-story Campus Lock
  new THREE.Vector3(4.6, 3.6, 15.8),  // Beat 2: Courtyard sweep right of circular fountain
  new THREE.Vector3(0.4, 2.0, 9.2),   // Beat 2->3: Under porte-cochere colonnade approach
  new THREE.Vector3(0.0, 1.72, 5.2),  // Beat 3: Eye-level threshold penetration through open glass doors
  new THREE.Vector3(0.25, 2.38, 3.85),// Beat 4: Wide Interior Waiting Room reveal
  new THREE.Vector3(2.85, 1.98, 1.35),// Beat 5: Close-up Phone-Lookdown Guard on Seat B1
  new THREE.Vector3(0.35, 2.28, 4.15),// Beat 6: Code Blue Syncope & Nurse Dispatch on Seat A4
]);

const ZOOM_TARGET_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.0, 3.6, 2.5),
  new THREE.Vector3(0.0, 2.1, 3.5),
  new THREE.Vector3(0.0, 1.65, 1.2),
  new THREE.Vector3(0.0, 1.45, -1.6),
  new THREE.Vector3(-0.35, 1.18, -2.5),
  new THREE.Vector3(1.85, 0.98, -1.5),
  new THREE.Vector3(-1.85, 0.92, 1.45),
]);

// Reusable module-level scratch vectors for zero-GC useFrame evaluation
const _splinePos = new THREE.Vector3();
const _splineTarget = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function framePull(size: { width: number; height: number }) {
  return Math.min(2.3, Math.max(1, DESIGN_ASPECT / (size.width / Math.max(1, size.height))));
}

/** Freezes static shadow map auto-updates after initial render and refreshes once when roof cutaway toggles. */
function StaticShadowBaker({ roofOpen }: { roofOpen: boolean }) {
  const gl = useThree((st) => st.gl);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const id = window.setTimeout(() => {
      gl.shadowMap.needsUpdate = true;
    }, 450);
    return () => window.clearTimeout(id);
  }, [gl, roofOpen]);

  return null;
}

/** Pre-compiles WebGL shaders during idle time after mount so scroll-entry NEVER stalls. */
function ShaderPrecompiler() {
  const gl = useThree((st) => st.gl);
  const scene = useThree((st) => st.scene);
  const camera = useThree((st) => st.camera);

  useEffect(() => {
    const run = () => {
      try {
        gl.compile(scene, camera);
      } catch {
        /* ignore */
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 600 });
      return () => w.cancelIdleCallback?.(id);
    }
    const tid = window.setTimeout(run, 120);
    return () => window.clearTimeout(tid);
  }, [gl, scene, camera]);

  return null;
}

/**
 * Locked 1.0 DPR + Live GPU Telemetry Probe (ZERO mid-scroll backbuffer reallocations!).
 * Locking DPR at 1.0 cuts fragment shader fillrate by 36%-75% on 125%-200% Windows HiDPI laptops.
 */
function AdaptiveDprController() {
  const gl = useThree((st) => st.gl);
  const emaMsRef = useRef(16.6);
  const lastProbeRef = useRef(0);

  useFrame((_, delta) => {
    const dtMs = Math.min(delta, 0.08) * 1000;
    emaMsRef.current = emaMsRef.current * 0.92 + dtMs * 0.08;

    const now = performance.now();
    if (now - lastProbeRef.current > 500) {
      lastProbeRef.current = now;
      const stats = {
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
        fps: Math.round(1000 / Math.max(1, emaMsRef.current)),
      };
      (window as unknown as Record<string, unknown>).__WATCHGUARD_GPU__ = stats;
      if (typeof document !== "undefined") {
        document.documentElement.dataset.watchguardGpu = JSON.stringify(stats);
      }
    }
  });

  return null;
}

function NeonFog() {
  const size = useThree((st) => st.size);
  const pull = framePull(size);
  return <fog attach="fog" args={["#DDE8F2", 46 * pull, 114 * pull]} />;
}

/**
 * Unified Seamless Tour + Scroll-Driven Exterior-to-Interior Zoom-In Camera Rig.
 * - Dynamic Entry Capture: captures live camera position & OrbitControls target the moment
 *   scrollProgress > 0 so handoff has ZERO jump even if the user orbited to a custom angle.
 * - Clean OrbitControls Yield & Restore: disables manual dragging during scroll zoom and
 *   restores OrbitControls synced to currentLookAt when scrolling back to 0.
 * - Frame-rate-independent exponential damping + zero per-frame heap allocations.
 */
function UnifiedCameraRig({
  station,
  resetTick,
  focusSeatId,
  orbitEnabled,
  enableZoom,
  scrollProgressRef,
  dampedScrollRef,
  reducedMotion = false,
}: {
  station: number;
  resetTick: number;
  focusSeatId: string | null;
  orbitEnabled: boolean;
  enableZoom: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
  dampedScrollRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
}) {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const pull = framePull(size);

  const lookAtCurrent = useRef(new THREE.Vector3(...STATION_CAMERAS[0].target));
  const entryPosRef = useRef(new THREE.Vector3());
  const entryTargetRef = useRef(new THREE.Vector3());
  const wasScrollingRef = useRef(false);
  const pointer = useRef({ x: 0, y: 0 });
  const initRef = useRef(false);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useEffect(() => {
    pointer.current.x = 0;
    pointer.current.y = 0;
  }, [resetTick]);

  const clampTarget = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -9.0, 9.0);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.3, 5.2);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -7.0, 9.0);
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const persp = camera as THREE.PerspectiveCamera;
    const rawScroll = scrollProgressRef ? scrollProgressRef.current : 0;

    // Frame-rate-independent exponential damping toward raw scroll progress (snappy & responsive!)
    const lambda = reducedMotion ? 16 : 11.5;
    const alpha = 1 - Math.exp(-lambda * dt);
    dampedScrollRef.current += (rawScroll - dampedScrollRef.current) * alpha;
    if (Math.abs(rawScroll - dampedScrollRef.current) < 0.0004) {
      dampedScrollRef.current = rawScroll;
    }

    const p = dampedScrollRef.current;
    const scrollActive = rawScroll > 0.001 || p > 0.002;
    const controls = controlsRef.current;

    if (scrollActive) {
      // Dynamic Entry Capture on the exact frame we leave the interactive 3D tour
      if (!wasScrollingRef.current) {
        wasScrollingRef.current = true;
        entryPosRef.current.copy(camera.position);
        if (orbitEnabled && controls) {
          entryTargetRef.current.copy(controls.target);
          lookAtCurrent.current.copy(controls.target);
        } else {
          entryTargetRef.current.copy(lookAtCurrent.current);
        }
        if (controls) controls.enabled = false;
      }

      const clampedP = Math.max(0, Math.min(1, p));
      ZOOM_POS_CURVE.getPointAt(clampedP, _splinePos);
      ZOOM_TARGET_CURVE.getPointAt(clampedP, _splineTarget);

      // Blend seamlessly from captured tour angle into Beat 1 across [0.00 -> 0.08]
      const entryBlend = smoothstep01(0.0, 0.08, clampedP);
      _targetPos.lerpVectors(entryPosRef.current, _splinePos, entryBlend);
      _targetLookAt.lerpVectors(entryTargetRef.current, _splineTarget, entryBlend);

      camera.position.copy(_targetPos);
      lookAtCurrent.current.copy(_targetLookAt);
      camera.lookAt(lookAtCurrent.current);

      // Dynamic FOV Breathing during Beat 2-3 courtyard & entrance push-in glide
      const glideBreath = reducedMotion
        ? 0
        : Math.sin(smoothstep01(0.08, 0.32, clampedP) * Math.PI) * 8.5;
      const baseScrollFov = THREE.MathUtils.lerp(33, 39, smoothstep01(0.24, 0.34, clampedP));
      const targetFov = baseScrollFov + glideBreath;
      if (Math.abs(persp.fov - targetFov) > 0.01) {
        persp.fov = targetFov;
        persp.updateProjectionMatrix();
      }
      return;
    }

    // Restore OrbitControls cleanly upon returning to progress <= 0.001
    if (wasScrollingRef.current) {
      wasScrollingRef.current = false;
      if (controls) {
        controls.target.copy(lookAtCurrent.current);
        controls.enabled = orbitEnabled;
        controls.update();
      }
    }

    // Smoothly restore base Tour / Orbit FOV
    const baseFov = orbitEnabled ? 34 : 28;
    if (Math.abs(persp.fov - baseFov) > 0.01) {
      persp.fov = THREE.MathUtils.damp(persp.fov, baseFov, 6, dt);
      persp.updateProjectionMatrix();
    }

    // If OrbitControls is active at scroll = 0, let the user freely orbit without fighting them
    if (orbitEnabled) {
      if (controls) {
        controls.enabled = true;
        lookAtCurrent.current.copy(controls.target);
      }
      return;
    }

    if (controls) controls.enabled = false;

    const base = STATION_CAMERAS[station] ?? STATION_CAMERAS[0];
    const picked = focusSeatId ? SEAT_COORDS[focusSeatId] : undefined;
    const focus = picked ?? SEAT_COORDS.A4;
    const closeUp = Boolean(picked) || station === 4;
    const sx = closeUp ? focus[0] - 5.0 : base.position[0];
    const sy = closeUp ? 5.8 : base.position[1];
    const sz = closeUp ? focus[1] + 7.2 : base.position[2];
    const lx = closeUp ? focus[0] - 0.55 : base.target[0];
    const ly = closeUp ? 0.55 : base.target[1];
    const lz = closeUp ? focus[1] + 0.35 : base.target[2];

    const tx = lx + (sx - lx) * pull;
    const ty = ly + (sy - ly) * pull;
    const tz = lz + (sz - lz) * pull;

    if (!initRef.current) {
      camera.position.set(tx, ty, tz);
      lookAtCurrent.current.set(lx, ly, lz);
      camera.lookAt(lookAtCurrent.current);
      initRef.current = true;
      return;
    }

    const px = pointer.current.x * 0.42;
    const py = pointer.current.y * 0.22;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, tx + px, 4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, ty - py, 4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, tz + px * 0.3, 4, dt);

    lookAtCurrent.current.x = THREE.MathUtils.damp(lookAtCurrent.current.x, lx, 4, dt);
    lookAtCurrent.current.y = THREE.MathUtils.damp(lookAtCurrent.current.y, ly, 4, dt);
    lookAtCurrent.current.z = THREE.MathUtils.damp(lookAtCurrent.current.z, lz, 4, dt);
    camera.lookAt(lookAtCurrent.current);
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enableDamping
      enableZoom={enableZoom}
      dampingFactor={0.07}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2.12}
      minDistance={5.5}
      maxDistance={40}
      panSpeed={0.75}
      target={[0, 1.0, 0.2]}
      onChange={clampTarget}
    />
  );
}

/** Instanced invisible seat hit-targets (0 wasted draw calls via colorWrite=false/visible raycast -> 1 InstancedMesh!) */
function SeatHitTargets({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const gl = useThree((st) => st.gl);
  const instRef = useRef<THREE.InstancedMesh>(null);
  const orderedIds = useMemo(() => Object.keys(SEAT_COORDS), []);

  const shared = useMemo(
    () => ({
      hitBoxGeo: new THREE.BoxGeometry(1.35, 1.5, 1.35),
      hitBoxMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
      ringGeo: new THREE.RingGeometry(0.78, 0.88, 24),
    }),
    [],
  );

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    orderedIds.forEach((id, i) => {
      const coords = SEAT_COORDS[id];
      dummy.position.set(coords[0], 0.72, coords[1]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    return () => {
      shared.hitBoxGeo.dispose();
      shared.hitBoxMat.dispose();
      shared.ringGeo.dispose();
    };
  }, [orderedIds, shared]);

  useEffect(() => {
    gl.domElement.style.cursor = hover ? "pointer" : "";
    return () => {
      gl.domElement.style.cursor = "";
    };
  }, [hover, gl]);

  const activeId = selected ?? hover;
  const activeCoords = activeId ? SEAT_COORDS[activeId] : undefined;

  return (
    <group>
      <instancedMesh
        ref={instRef}
        args={[shared.hitBoxGeo, shared.hitBoxMat, orderedIds.length]}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (e.instanceId !== undefined) setHover(orderedIds[e.instanceId] ?? null);
        }}
        onPointerOut={() => setHover(null)}
        onClick={(e) => {
          e.stopPropagation();
          if (e.instanceId !== undefined && orderedIds[e.instanceId]) {
            onSelect(orderedIds[e.instanceId]);
          }
        }}
      />
      {activeCoords && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[activeCoords[0], 0.026, activeCoords[1]]}
          geometry={shared.ringGeo}
        >
          <meshBasicMaterial
            color={selected ? "#0284C7" : "#475569"}
            transparent
            opacity={selected ? 0.9 : 0.45}
          />
        </mesh>
      )}
    </group>
  );
}

function HospitalDiorama({
  station = 0,
  roofOpen = true,
  resetTick = 0,
  showLabels = true,
  focusSeatId = null,
  onSelectSeat,
  orbitEnabled = false,
  enableZoom = false,
  active = true,
  heroDemoPhase = null,
  minimalMode = false,
  aiMeshOverride = false,
  scrollProgressRef,
  scrollInside = false,
  inScrollZoom = false,
  reducedMotion = false,
}: {
  station?: number;
  roofOpen?: boolean;
  resetTick?: number;
  showLabels?: boolean;
  focusSeatId?: string | null;
  onSelectSeat?: (id: string) => void;
  orbitEnabled?: boolean;
  enableZoom?: boolean;
  active?: boolean;
  heroDemoPhase?: HeroDemoPhase;
  minimalMode?: boolean;
  aiMeshOverride?: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
  scrollInside?: boolean;
  inScrollZoom?: boolean;
  reducedMotion?: boolean;
}) {
  const [contextLost, setContextLost] = useState(false);
  const dampedScrollRef = useRef(0);
  const storePrivacy = useWardStore((s) => s.settings.privacyWireframe);
  const seatA4CodeBlue = useWardStore(
    (s) => s.seats.find((seat) => seat.id === "A4")?.status === "CRITICAL_FAINT",
  );
  const effectiveStation = scrollInside ? 4 : orbitEnabled ? undefined : station;
  const alertActive =
    heroDemoPhase === "slump" ||
    heroDemoPhase === "alert" ||
    heroDemoPhase === "dispatch" ||
    scrollInside ||
    (!orbitEnabled && station === 4) ||
    (orbitEnabled && seatA4CodeBlue);
  const showAiDetection =
    aiMeshOverride ||
    storePrivacy ||
    scrollInside ||
    (!orbitEnabled && !inScrollZoom && (station === 3 || station === 4));

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows="basic"
        dpr={1}
        camera={{
          fov: orbitEnabled ? 34 : 28,
          near: 0.6,
          far: 165,
          position: orbitEnabled
            ? [11.5, 11.2, 13.0]
            : STATION_CAMERAS[station]?.position ?? STATION_CAMERAS[0].position,
        }}
        gl={{
          alpha: false,
          antialias: true,
          stencil: false,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          dom.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          dom.addEventListener("webglcontextrestored", () => {
            setContextLost(false);
          });
        }}
        frameloop={active && !contextLost ? "always" : "never"}
        className="h-full w-full"
      >
        <color attach="background" args={["#DDE8F2"]} />
        <NeonFog />
        <StaticShadowBaker roofOpen={roofOpen} />
        <ShaderPrecompiler />
        <AdaptiveDprController />

        <NeonLightingRig
          heroAlertSeatId={
            heroDemoPhase === "slump" ||
            heroDemoPhase === "alert" ||
            heroDemoPhase === "dispatch" ||
            scrollInside
              ? "A4"
              : null
          }
          scrollProgressRef={scrollProgressRef ? dampedScrollRef : undefined}
        />

        <UnifiedCameraRig
          station={station}
          resetTick={resetTick}
          focusSeatId={focusSeatId}
          orbitEnabled={orbitEnabled}
          enableZoom={enableZoom}
          scrollProgressRef={scrollProgressRef}
          dampedScrollRef={dampedScrollRef}
          reducedMotion={reducedMotion}
        />

        <HospitalEnvironment />
        <WaitingRoomInterior
          roofOpen={roofOpen}
          emphasizeCameras={(!orbitEnabled && station === 3) || scrollInside}
          alertActive={alertActive}
          scrollProgressRef={scrollProgressRef ? dampedScrollRef : undefined}
        />
        <WardCharacters
          heroDemoPhase={scrollInside ? "dispatch" : heroDemoPhase}
          showAiDetection={showAiDetection}
        />
        <NeonTelemetryOverlays
          roofOpen={roofOpen}
          showLabels={showLabels}
          selectedSeatId={focusSeatId}
          heroDemoPhase={scrollInside ? "dispatch" : heroDemoPhase}
          minimalMode={inScrollZoom ? false : minimalMode}
          station={effectiveStation}
          scrollInside={scrollInside}
          scrollProgressRef={scrollProgressRef ? dampedScrollRef : undefined}
        />
        {onSelectSeat && (
          <SeatHitTargets selected={focusSeatId} onSelect={onSelectSeat} />
        )}
      </Canvas>
      {contextLost && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#E8F0F8]/92 p-4 text-center">
          <div className="rounded-2xl border border-amber-300 bg-white px-5 py-4 text-xs text-slate-700 shadow-lg">
            <div className="font-display text-sm font-bold text-slate-900">
              WebGL Graphics Context Interrupted
            </div>
            <p className="mt-1 text-slate-600">
              Your browser paused the 3D GPU context. Telemetry remains active — reload or switch to 2D Simulation.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(HospitalDiorama);
