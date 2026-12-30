"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useWardStore } from "@/store/useWardStore";
import { isGuardianVisionEnabled } from "@/lib/guardian/config";
import { isEmergencyCommandEnabled, EMERGENCY_CONFIG } from "@/lib/emergency/config";
import { computeSeatFramingPose, ROOM_OVERVIEW_FRAMING } from "@/lib/emergency/routes";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";
import NeonLightingRig from "./NeonLightingRig";
import HospitalEnvironment from "./HospitalEnvironment";
import WaitingRoomInterior, { SEAT_COORDS } from "./WaitingRoomInterior";
import WardCharacters, { type HeroDemoPhase } from "./WardCharacters";
import NeonTelemetryOverlays from "./NeonTelemetryOverlays";

const Guardian3DOverlay = dynamic(
  () => import("@/components/guardian/Guardian3DOverlay"),
  { ssr: false },
);

const Emergency3DOverlay = dynamic(
  () => import("@/components/emergency/Emergency3DOverlay"),
  { ssr: false },
);

export interface StationCamera {
  position: [number, number, number];
  target: [number, number, number];
}

export const STATION_CAMERAS: StationCamera[] = [
  { position: [43, 47.5, 81], target: [0, 3.85, 6.65] },
  { position: [10.1, 2.95, 45], target: [0, 4.45, 5.15] },
  { position: [0, 1.89, 6.21], target: [0, 0.35, -4.9] },
  { position: [0.09, 1.58, 1.62], target: [1.85, 1, -1.5] },
  { position: [0.28, 1.72, 4.02], target: [-1.85, 0.99, 1.55] },
];
const stops = [0, 0.165, 0.424, 0.656, 0.915];
const tour = [
  [0, ...STATION_CAMERAS[0].position, ...STATION_CAMERAS[0].target, 18.39],
  [0.165, ...STATION_CAMERAS[1].position, ...STATION_CAMERAS[1].target, 28.1],
  [0.235, 4.4, 2.63, 22.9, 0, 2.25, 4, 39],
  [0.289, 0.12, 1.71, 12.42, 0, 1.47, 0, 55],
  [0.358, 0, 1.65, 7.16, 0, 1.28, -4.9, 62],
  [0.424, ...STATION_CAMERAS[2].position, ...STATION_CAMERAS[2].target, 63],
  [0.507, ...STATION_CAMERAS[2].position, ...STATION_CAMERAS[2].target, 63],
  [0.656, ...STATION_CAMERAS[3].position, ...STATION_CAMERAS[3].target, 42],
  [0.739, ...STATION_CAMERAS[3].position, ...STATION_CAMERAS[3].target, 42],
  [0.915, ...STATION_CAMERAS[4].position, ...STATION_CAMERAS[4].target, 45],
  [1, ...STATION_CAMERAS[4].position, ...STATION_CAMERAS[4].target, 45],
];
function smoothstep01(a: number, b: number, x: number) {
  return THREE.MathUtils.smoothstep(x, a, b);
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
  return <fog attach="fog" args={["#e1effc", 111, 176]} />;
}

function UnifiedCameraRig({
  roofOpen,
  station,
  resetTick,
  focusSeatId,
  orbitEnabled,
  enableZoom,
  scrollProgressRef,
  dampedScrollRef,
  reducedMotion = false,
  enableEmergencyFraming = false,
}: {
  roofOpen: boolean;
  station: number;
  resetTick: number;
  focusSeatId: string | null;
  orbitEnabled: boolean;
  enableZoom: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
  dampedScrollRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
  enableEmergencyFraming?: boolean;
}) {
  const { camera, size } = useThree();
  const nurseMoving = useWardStore(
    (s) =>
      s.seats.some((seat) => seat.id === "A4" && seat.status === "DISPATCHED") &&
      s.activeDispatches.some((d) => d.seatId === "A4"),
  );
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const emAnimRef = useRef<{
    active: boolean;
    lastSeq: number;
    elapsedMs: number;
    durationMs: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    fromFov: number;
    toFov: number;
  }>({
    active: false,
    lastSeq: 0,
    elapsedMs: 0,
    durationMs: EMERGENCY_CONFIG.cameraTransitionMs,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromFov: 43,
    toFov: 40,
  });

  // Cancel any in-progress one-shot Emergency camera glide immediately when user drags OrbitControls
  useEffect(() => {
    if (!enableEmergencyFraming || !orbitEnabled) return;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const onStart = () => {
      if (emAnimRef.current.active) {
        emAnimRef.current.active = false;
      }
      useEmergencyStore.getState().markUserOverrodeCamera();
    };
    ctrl.addEventListener("start", onStart);
    return () => ctrl.removeEventListener("start", onStart);
  }, [enableEmergencyFraming, orbitEnabled]);
  const motion = useMemo(
    () => ({
      phase: stops[station],
      goal: stops[station],
      start: stops[station],
      mix: 1,
      t: 0,
      lastOrbit: false,
      position: new THREE.Vector3(),
      target: new THREE.Vector3(),
      look: new THREE.Vector3(0, 1, 0),
      old: new THREE.Vector3(),
      oldLook: new THREE.Vector3(),
      dispatchPos: new THREE.Vector3(1.46, 2.85, 5.81),
      dispatchLook: new THREE.Vector3(-1.12, 0.87, 0.48),
      oldFov: 30,
      scrolling: false,
      cutaway: roofOpen,
      reset: resetTick,
    }),
    [],
  );
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.06),
      rig = motion,
      controls = controlsRef.current;
    const cam = camera as THREE.PerspectiveCamera;
    const raw = scrollProgressRef?.current ?? 0;
    const scroll = reducedMotion ? raw : THREE.MathUtils.damp(dampedScrollRef.current, raw, 10, dt);
    dampedScrollRef.current = Math.abs(scroll - raw) < 0.0005 ? raw : scroll;
    const scrolling = raw > 0.001 || scroll > 0.001,
      orbit = orbitEnabled && !scrolling;
    const aspect = size.width / size.height;
    const updateFov = (fov: number) => {
      if (Math.abs(cam.fov - fov) > 0.001) {
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
    };
    if (controls) controls.enabled = orbit;
    if (orbit && controls) {
      if (!rig.lastOrbit || rig.scrolling || rig.cutaway !== roofOpen || rig.reset !== resetTick) {
        rig.cutaway = roofOpen;
        rig.reset = resetTick;
        if (rig.scrolling) {
          camera.position.copy(rig.old);
          controls.target.copy(rig.oldLook);
          updateFov(rig.oldFov);
        } else if (roofOpen) {
          controls.target.set(0, 0.75, 0);
          camera.position.set(6, 10.75, 12.9);
          updateFov(aspect < 1 ? 61 : 43);
        } else {
          controls.target.set(...STATION_CAMERAS[0].target);
          camera.position.set(...STATION_CAMERAS[0].position);
          updateFov(aspect < 1 ? 49 : 19);
        }
        controls.update();
      }
      // Dashboard-only one-shot Emergency Command camera framing (never affects public landing tour!)
      if (enableEmergencyFraming && isEmergencyCommandEnabled()) {
        const emStore = useEmergencyStore.getState();
        const cmd = emStore.cameraCommand;
        const anim = emAnimRef.current;
        if (cmd && cmd.seq !== anim.lastSeq) {
          anim.lastSeq = cmd.seq;
          let goalPos: readonly [number, number, number] | null = null;
          let goalTarget: readonly [number, number, number] | null = null;
          let goalFov = cam.fov;

          if (cmd.kind === "focus_seat" && cmd.seatId) {
            emStore.saveCameraViewIfEmpty({
              position: [cam.position.x, cam.position.y, cam.position.z],
              target: [controls.target.x, controls.target.y, controls.target.z],
              fov: cam.fov,
              roofOpen,
            });
            const pose = computeSeatFramingPose(cmd.seatId);
            if (pose) {
              goalPos = pose.position;
              goalTarget = pose.target;
              goalFov = pose.fov;
            }
          } else if (cmd.kind === "room_overview") {
            emStore.saveCameraViewIfEmpty({
              position: [cam.position.x, cam.position.y, cam.position.z],
              target: [controls.target.x, controls.target.y, controls.target.z],
              fov: cam.fov,
              roofOpen,
            });
            goalPos = ROOM_OVERVIEW_FRAMING.position;
            goalTarget = ROOM_OVERVIEW_FRAMING.target;
            goalFov = ROOM_OVERVIEW_FRAMING.fov;
          } else if (cmd.kind === "restore_view" && emStore.savedCameraView) {
            goalPos = emStore.savedCameraView.position;
            goalTarget = emStore.savedCameraView.target;
            goalFov = emStore.savedCameraView.fov;
          }

          if (goalPos && goalTarget) {
            if (cmd.immediate || reducedMotion) {
              cam.position.set(goalPos[0], goalPos[1], goalPos[2]);
              controls.target.set(goalTarget[0], goalTarget[1], goalTarget[2]);
              updateFov(goalFov);
              controls.update();
              anim.active = false;
            } else {
              anim.fromPos.copy(cam.position);
              anim.toPos.set(goalPos[0], goalPos[1], goalPos[2]);
              anim.fromTarget.copy(controls.target);
              anim.toTarget.set(goalTarget[0], goalTarget[1], goalTarget[2]);
              anim.fromFov = cam.fov;
              anim.toFov = goalFov;
              anim.elapsedMs = 0;
              anim.durationMs = EMERGENCY_CONFIG.cameraTransitionMs;
              anim.active = true;
            }
          }
          emStore.clearCameraCommand();
        }

        if (anim.active) {
          anim.elapsedMs += dt * 1000;
          const u = Math.min(1, anim.elapsedMs / Math.max(1, anim.durationMs));
          const ease = 1 - Math.pow(1 - u, 3);
          cam.position.lerpVectors(anim.fromPos, anim.toPos, ease);
          controls.target.lerpVectors(anim.fromTarget, anim.toTarget, ease);
          updateFov(THREE.MathUtils.lerp(anim.fromFov, anim.toFov, ease));
          controls.update();
          if (u >= 1) anim.active = false;
        }
      }
      rig.lastOrbit = true;
      rig.scrolling = false;
      rig.look.copy(controls.target);
      return;
    }
    const { position: pos, target: aim } = rig;
    if (scrolling && !rig.scrolling) {
      rig.old.copy(cam.position);
      rig.oldLook.copy(rig.look);
      rig.oldFov = cam.fov;
    }
    if (rig.lastOrbit && !scrolling) {
      rig.phase = stops[station];
      rig.mix = 1;
    }
    rig.lastOrbit = false;
    rig.scrolling = scrolling;
    const goal = stops[station] ?? 0;
    if (rig.goal !== goal) {
      rig.goal = goal;
      rig.start = rig.phase;
      rig.mix = 0;
    }
    rig.mix = reducedMotion ? 1 : Math.min(1, rig.mix + dt / (0.98 + Math.abs(rig.start - goal) * 1.54));
    rig.phase = THREE.MathUtils.lerp(rig.start, goal, smoothstep01(0, 1, rig.mix));
    const p = scrolling ? dampedScrollRef.current : rig.phase;
    let i = 1;
    while (i < tour.length - 1 && p > tour[i][0]) i++;
    const a = tour[i - 1],
      b = tour[i],
      fraction = (p - a[0]) / (b[0] - a[0]);
    const k = THREE.MathUtils.lerp(fraction, smoothstep01(0, 1, fraction), i > 5 ? 1 : 0.29);
    const at = (j: number) => a[j] + (b[j] - a[j]) * k;
    pos.set(at(1), at(2), at(3));
    aim.set(at(4), at(5), at(6));
    let fov = at(7);
    const focus = focusSeatId ? SEAT_COORDS[focusSeatId] : null;
    if (focus && !scrolling) {
      const [x, z] = focus;
      pos.set(x * 0.7, 1.88, z + 2.36);
      aim.set(x, 1, z);
      fov = 49;
    } else if (!scrolling && roofOpen) {
      pos.set(5, 11, 13.8);
      aim.set(0, 0.77, 0);
      fov = 43;
    }
    // Open up the aisle once the nurse is on the way. Keep the same path on either side of the doors.
    const dispatchView = scrolling
      ? smoothstep01(0.91, 0.99, p)
      : station === 4 && nurseMoving
        ? smoothstep01(0.78, 0.91, p)
        : 0;
    if (dispatchView && (!focus || scrolling) && (!roofOpen || scrolling)) {
      pos.lerp(rig.dispatchPos, dispatchView);
      aim.lerp(rig.dispatchLook, dispatchView);
      fov = THREE.MathUtils.lerp(fov, 53, dispatchView);
    }
    const room = smoothstep01(0.3, 0.414, p) * (1 - smoothstep01(0.51, 0.646, p));
    const widen =
      focus || (roofOpen && !scrolling) ? 1.2 : THREE.MathUtils.lerp(1.73, 1.04, smoothstep01(0.51, 0.65, p));
    if (aspect < widen)
      fov = Math.min(
        111 + 19 * room,
        (360 / Math.PI) * Math.atan((Math.tan((fov * Math.PI) / 360) * widen) / aspect),
      );
    if (scrolling && p < 0.105) {
      const s = smoothstep01(0, 0.105, p);
      pos.lerp(rig.old, 1 - s);
      aim.lerp(rig.oldLook, 1 - s);
      fov = THREE.MathUtils.lerp(rig.oldFov, fov, s);
    }
    const t = rig.t === 0 || reducedMotion || scrolling ? 1 : 1 - Math.exp(-dt * (dispatchView ? 4 : 12));
    rig.t += dt;
    cam.position.lerp(pos, t);
    rig.look.lerp(aim, t);
    cam.lookAt(rig.look);
    updateFov(THREE.MathUtils.lerp(cam.fov, fov, t));
  });
  return orbitEnabled ? (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enableDamping
      enableZoom={enableZoom}
      dampingFactor={0.095}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI * 0.496}
      minDistance={roofOpen ? 4 : 24}
      maxDistance={roofOpen ? 45 : 128}
      panSpeed={0.65}
      enablePan={false}
    />
  ) : null;
}

/** Instanced invisible seat hit-targets (0 wasted draw calls via colorWrite=false/visible raycast -> 1 InstancedMesh!) */
function SeatHitTargets({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const gl = useThree((st) => st.gl);
  const instRef = useRef<THREE.InstancedMesh>(null);
  const orderedIds = useMemo(() => Object.keys(SEAT_COORDS), []);

  const shared = useMemo(
    () => ({
      hitBoxGeo: new THREE.BoxGeometry(1.35, 1.5, 1.35),
      hitBoxMat: new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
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
  scrollBeat = -1,
  scrollInside = false,
  inScrollZoom = false,
  reducedMotion = false,
  enableGuardianOverlay = false,
  enableEmergencyOverlay = false,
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
  scrollBeat?: number;
  scrollInside?: boolean;
  inScrollZoom?: boolean;
  reducedMotion?: boolean;
  enableGuardianOverlay?: boolean;
  enableEmergencyOverlay?: boolean;
}) {
  const [contextLost, setContextLost] = useState(false);
  const dampedScrollRef = useRef(0);
  const guardianOverlayAllowed = enableGuardianOverlay && isGuardianVisionEnabled();
  const emergencyOverlayAllowed = enableEmergencyOverlay && isEmergencyCommandEnabled();
  const storePrivacy = useWardStore((s) => s.settings.privacyWireframe);
  const seatA4CodeBlue = useWardStore(
    (s) => s.seats.find((seat) => seat.id === "A4")?.status === "CRITICAL_FAINT",
  );
  const effectiveStation = inScrollZoom ? scrollBeat - 1 : orbitEnabled || roofOpen ? undefined : station;
  const phase = inScrollZoom ? (scrollBeat === 5 ? "dispatch" : null) : heroDemoPhase;
  const alertActive =
    heroDemoPhase === "slump" ||
    heroDemoPhase === "alert" ||
    heroDemoPhase === "dispatch" ||
    scrollInside ||
    (!orbitEnabled && station === 4) ||
    (orbitEnabled && seatA4CodeBlue);
  const showAiDetection = aiMeshOverride || storePrivacy || scrollInside;

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows="soft"
        dpr={1}
        camera={{
          fov: orbitEnabled ? 34 : 28,
          near: 0.045,
          far: 210,
          position: orbitEnabled
            ? [11.5, 11.2, 13.0]
            : (STATION_CAMERAS[station]?.position ?? STATION_CAMERAS[0].position),
        }}
        gl={{
          alpha: false,
          antialias: true,
          stencil: false,
          powerPreference: "high-performance",
          toneMapping: THREE.NoToneMapping,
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
        className={orbitEnabled ? "h-full w-full" : "h-full w-full !touch-pan-y"}
      >
        <color attach="background" args={["#cee4f7"]} />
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
          roofOpen={roofOpen}
          station={station}
          resetTick={resetTick}
          focusSeatId={focusSeatId}
          orbitEnabled={orbitEnabled}
          enableZoom={enableZoom}
          scrollProgressRef={scrollProgressRef}
          dampedScrollRef={dampedScrollRef}
          reducedMotion={reducedMotion}
          enableEmergencyFraming={emergencyOverlayAllowed}
        />

        <HospitalEnvironment reducedMotion={reducedMotion} />
        <WaitingRoomInterior
          reducedMotion={reducedMotion}
          roofOpen={roofOpen}
          emphasizeCameras={(!orbitEnabled && station === 3) || scrollInside}
          alertActive={alertActive}
          scrollProgressRef={scrollProgressRef ? dampedScrollRef : undefined}
        />
        <WardCharacters
          reducedMotion={reducedMotion}
          heroDemoPhase={phase}
          showAiDetection={showAiDetection}
        />
        <NeonTelemetryOverlays
          roofOpen={roofOpen || (effectiveStation ?? 0) >= 2 || !!focusSeatId}
          showLabels={showLabels}
          selectedSeatId={focusSeatId}
          heroDemoPhase={phase}
          minimalMode={
            minimalMode ||
            (!showLabels &&
              !aiMeshOverride &&
              !storePrivacy &&
              !focusSeatId &&
              (effectiveStation ?? 0) < 3 &&
              !roofOpen)
          }
          station={effectiveStation}
          scrollInside={scrollInside}
          scrollProgressRef={scrollProgressRef ? dampedScrollRef : undefined}
        />
        {onSelectSeat && <SeatHitTargets selected={focusSeatId} onSelect={onSelectSeat} />}
        {guardianOverlayAllowed && <Guardian3DOverlay roofOpen={roofOpen} />}
        {emergencyOverlayAllowed && <Emergency3DOverlay />}
      </Canvas>
      {contextLost && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#E8F0F8]/92 p-4 text-center">
          <div className="rounded-2xl border border-amber-300 bg-white px-5 py-4 text-xs text-slate-700 shadow-lg">
            <div className="font-display text-sm font-bold text-slate-900">
              WebGL Graphics Context Interrupted
            </div>
            <p className="mt-1 text-slate-600">
              Your browser paused the 3D GPU context. Telemetry remains active — reload or switch to 2D
              Simulation.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(HospitalDiorama);
