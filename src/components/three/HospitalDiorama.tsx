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
  DOCTOR_DOOR,
  SEAT_COORDS,
} from "./WaitingRoomInterior";
import WardCharacters, { type HeroDemoPhase } from "./WardCharacters";
import NeonTelemetryOverlays, { SpatialCalloutLayer } from "./NeonTelemetryOverlays";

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

function framePull(size: { width: number; height: number }) {
  return Math.min(2.3, Math.max(1, DESIGN_ASPECT / (size.width / Math.max(1, size.height))));
}

/** Freezes static shadow map auto-updates after initial render and refreshes once when roof cutaway toggles. */
function StaticShadowBaker({ roofOpen }: { roofOpen: boolean }) {
  const gl = useThree((st) => st.gl);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    // Schedule one crisp refresh after textures & roof settle
    const id = window.setTimeout(() => {
      gl.shadowMap.needsUpdate = true;
    }, 450);
    return () => window.clearTimeout(id);
  }, [gl, roofOpen]);

  return null;
}

function NeonFog() {
  const size = useThree((st) => st.size);
  const pull = framePull(size);
  return <fog attach="fog" args={["#DDE8F2", 46 * pull, 114 * pull]} />;
}

function TourCameraRig({
  station,
  resetTick,
  focusSeatId,
}: {
  station: number;
  resetTick: number;
  focusSeatId: string | null;
}) {
  const { camera, size } = useThree();
  const pull = framePull(size);
  const lookAtCurrent = useRef(new THREE.Vector3(...STATION_CAMERAS[0].target));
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

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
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

  return null;
}

/** OrbitControls clamped strictly inside hospital campus bounds so users never clip under the floor. */
function ClampedOrbitControls({ enableZoom = false }: { enableZoom?: boolean }) {
  const ref = useRef<OrbitControlsImpl>(null);

  const clampTarget = () => {
    const controls = ref.current;
    if (!controls) return;
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -9.0, 9.0);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.3, 5.2);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -7.0, 9.0);
  };

  return (
    <OrbitControls
      ref={ref}
      makeDefault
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

function SeatHitTargets({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const seats = useWardStore((s) => s.seats);
  const [hover, setHover] = useState<string | null>(null);
  const gl = useThree((st) => st.gl);

  const shared = useMemo(
    () => ({
      hitBoxGeo: new THREE.BoxGeometry(1.35, 1.5, 1.35),
      hitBoxMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      ringGeo: new THREE.RingGeometry(0.78, 0.88, 36),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      shared.hitBoxGeo.dispose();
      shared.hitBoxMat.dispose();
      shared.ringGeo.dispose();
    };
  }, [shared]);

  useEffect(() => {
    gl.domElement.style.cursor = hover ? "pointer" : "";
    return () => {
      gl.domElement.style.cursor = "";
    };
  }, [hover, gl]);

  return (
    <group>
      {seats.map((seat) => {
        const coords = SEAT_COORDS[seat.id];
        if (!coords) return null;
        const on = hover === seat.id || selected === seat.id;
        return (
          <group key={seat.id} position={[coords[0], 0, coords[1]]}>
            <mesh
              position={[0, 0.72, 0]}
              geometry={shared.hitBoxGeo}
              material={shared.hitBoxMat}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(seat.id);
              }}
              onPointerOut={() => setHover((h) => (h === seat.id ? null : h))}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(seat.id);
              }}
            />
            {on && (
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.026, 0]}
                geometry={shared.ringGeo}
              >
                <meshBasicMaterial
                  color={selected === seat.id ? "#0284C7" : "#475569"}
                  transparent
                  opacity={selected === seat.id ? 0.9 : 0.45}
                />
              </mesh>
            )}
          </group>
        );
      })}
      <mesh position={[DOCTOR_DOOR.x, 0.015, DOCTOR_DOOR.z + 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.9, 0.98, 32]} />
        <meshBasicMaterial color="#E11D48" transparent opacity={0.35} />
      </mesh>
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
}) {
  const [contextLost, setContextLost] = useState(false);
  const overlayDomRef = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const storePrivacy = useWardStore((s) => s.settings.privacyWireframe);
  const seatA4CodeBlue = useWardStore(
    (s) => s.seats.find((seat) => seat.id === "A4")?.status === "CRITICAL_FAINT",
  );
  const alertActive =
    heroDemoPhase === "slump" ||
    heroDemoPhase === "alert" ||
    heroDemoPhase === "dispatch" ||
    (!orbitEnabled && station === 4) ||
    (orbitEnabled && seatA4CodeBlue);
  const showAiDetection = aiMeshOverride || storePrivacy || (!orbitEnabled && (station === 3 || station === 4));

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{
          fov: orbitEnabled ? 34 : 28,
          near: 0.6,
          far: 165,
          position: orbitEnabled
            ? [11.5, 11.2, 13.0]
            : STATION_CAMERAS[station]?.position ?? STATION_CAMERAS[0].position,
        }}
        gl={{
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

        <NeonLightingRig
          heroAlertSeatId={
            heroDemoPhase === "slump" || heroDemoPhase === "alert" || heroDemoPhase === "dispatch"
              ? "A4"
              : null
          }
        />

        {orbitEnabled ? (
          <ClampedOrbitControls enableZoom={enableZoom} />
        ) : (
          <TourCameraRig
            station={station}
            resetTick={resetTick}
            focusSeatId={focusSeatId}
          />
        )}

        <HospitalEnvironment />
        <WaitingRoomInterior
          roofOpen={roofOpen}
          emphasizeCameras={!orbitEnabled && station === 3}
          alertActive={alertActive}
        />
        <WardCharacters heroDemoPhase={heroDemoPhase} showAiDetection={showAiDetection} />
        <NeonTelemetryOverlays
          roofOpen={roofOpen}
          heroDemoPhase={heroDemoPhase}
          minimalMode={minimalMode}
          station={orbitEnabled ? undefined : station}
          domRegistry={overlayDomRef}
        />
        {onSelectSeat && (
          <SeatHitTargets selected={focusSeatId} onSelect={onSelectSeat} />
        )}
      </Canvas>
      <SpatialCalloutLayer
        roofOpen={roofOpen}
        showLabels={showLabels}
        selectedSeatId={focusSeatId}
        heroDemoPhase={heroDemoPhase}
        minimalMode={minimalMode}
        station={orbitEnabled ? undefined : station}
        domRegistry={overlayDomRef}
      />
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
