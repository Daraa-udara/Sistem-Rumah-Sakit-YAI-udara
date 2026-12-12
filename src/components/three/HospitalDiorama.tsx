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
  FRONTDESK_STATION,
  SEAT_COORDS,
} from "./WaitingRoomInterior";
import WardCharacters from "./WardCharacters";
import NeonTelemetryOverlays from "./NeonTelemetryOverlays";

export interface StationCamera {
  position: [number, number, number];
  target: [number, number, number];
}

export const STATION_CAMERAS: StationCamera[] = [
  // 0: Exterior Architectural Showcase (2-Story Hospital, Porte-Cochere, Ambulance, Road & Skyline)
  { position: [22.5, 14.5, 26.8], target: [-3.8, 0.8, 4.8] },
  // 1: Cutaway Roof -> Live Waiting Room (A1-A4, B1-B4)
  { position: [11.2, 14.6, 14.4], target: [-1.2, 0.5, 0.5] },
  // 2: Code Blue Syncope Focus (Seat A4)
  { position: [-7.2, 6.2, 8.8], target: [-2.2, 0.55, 1.85] },
  // 3: Emergency / Doctor Room Entrance & Illuminated Guidance Path
  { position: [10.8, 9.6, 11.4], target: [3.2, 1.3, -3.8] },
  // 4: Frontdesk Triage Console & HITL Dispatch Gate
  {
    position: [FRONTDESK_STATION.x - 4.8, 6.8, FRONTDESK_STATION.z + 9.4],
    target: [FRONTDESK_STATION.x - 0.1, 0.85, FRONTDESK_STATION.z + 0.7],
  },
  // 5: Full Urban Medical Campus Aerial Command View
  { position: [22.8, 19.2, 23.8], target: [-1.2, 0.8, 0.6] },
];

const DESIGN_ASPECT = 1.35;

function framePull(size: { width: number; height: number }) {
  return Math.min(2.3, Math.max(1, DESIGN_ASPECT / (size.width / Math.max(1, size.height))));
}

function NeonFog() {
  const size = useThree((st) => st.size);
  const pull = framePull(size);
  return <fog attach="fog" args={["#DCEAF7", 48 * pull, 118 * pull]} />;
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
    const closeUp = Boolean(picked) || station === 2;
    const shotPos: [number, number, number] = closeUp
      ? [focus[0] - 5.2, 6.0, focus[1] + 7.4]
      : base.position;
    const targetLook: [number, number, number] = closeUp
      ? [focus[0] - 0.55, 0.55, focus[1] + 0.35]
      : base.target;
    const targetPos = shotPos.map(
      (v, i) => targetLook[i] + (v - targetLook[i]) * pull,
    ) as [number, number, number];

    if (!initRef.current) {
      camera.position.set(...targetPos);
      lookAtCurrent.current.set(...targetLook);
      camera.lookAt(lookAtCurrent.current);
      initRef.current = true;
      return;
    }

    const px = pointer.current.x * 0.45;
    const py = pointer.current.y * 0.25;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPos[0] + px, 4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPos[1] - py, 4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPos[2] + px * 0.3, 4, dt);

    lookAtCurrent.current.x = THREE.MathUtils.damp(lookAtCurrent.current.x, targetLook[0], 4, dt);
    lookAtCurrent.current.y = THREE.MathUtils.damp(lookAtCurrent.current.y, targetLook[1], 4, dt);
    lookAtCurrent.current.z = THREE.MathUtils.damp(lookAtCurrent.current.z, targetLook[2], 4, dt);
    camera.lookAt(lookAtCurrent.current);
  });

  return null;
}

/** OrbitControls clamped strictly inside the hospital campus bounds so judges never clip under floor or lose sight of the ward. */
function ClampedOrbitControls() {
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
      dampingFactor={0.07}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2.12}
      minDistance={5.5}
      maxDistance={38}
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

  // Share hit-box & hover ring geometry across all 8 seats and dispose cleanly on unmount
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
                position={[0, 0.024, 0]}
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
      {/* Subtle marker ring at Emergency / Doctor Door */}
      <mesh position={[DOCTOR_DOOR.x, 0.015, DOCTOR_DOOR.z + 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.9, 0.98, 32]} />
        <meshBasicMaterial color="#E11D48" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

function HospitalDiorama({
  station = 1,
  roofOpen = true,
  resetTick = 0,
  showLabels = true,
  focusSeatId = null,
  onSelectSeat,
  orbitEnabled = false,
  active = true,
}: {
  station?: number;
  roofOpen?: boolean;
  resetTick?: number;
  showLabels?: boolean;
  focusSeatId?: string | null;
  onSelectSeat?: (id: string) => void;
  orbitEnabled?: boolean;
  active?: boolean;
}) {
  const [contextLost, setContextLost] = useState(false);

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.15]}
        camera={{
          fov: orbitEnabled ? 34 : 28,
          near: 0.6,
          far: 165,
          position: orbitEnabled ? [11.5, 11.2, 13.0] : STATION_CAMERAS[station]?.position ?? [13, 13, 14],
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
        <color attach="background" args={["#DCEAF7"]} />
        <NeonFog />

        <NeonLightingRig />

        {orbitEnabled ? (
          <ClampedOrbitControls />
        ) : (
          <TourCameraRig
            station={station}
            resetTick={resetTick}
            focusSeatId={focusSeatId}
          />
        )}

        <HospitalEnvironment />
        <WaitingRoomInterior roofOpen={roofOpen} />
        <WardCharacters />
        <NeonTelemetryOverlays
          roofOpen={roofOpen}
          showLabels={showLabels}
          selectedSeatId={focusSeatId}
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
