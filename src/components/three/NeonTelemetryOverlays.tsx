"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { AlertTriangle } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";
import type { SeatState } from "@/lib/types";

/** Expanding clean clinical pulse ring above Frontdesk Console whenever a nurse is dispatched. */
function FrontdeskDispatchPulseRing() {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const progressRef = useRef(-1);

  useEffect(() => {
    let prevCount = useWardStore.getState().dispatches.length;
    return useWardStore.subscribe((state) => {
      if (state.dispatches.length > prevCount) {
        progressRef.current = 0;
      }
      prevCount = state.dispatches.length;
    });
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    if (progressRef.current < 0) {
      mesh.visible = false;
      return;
    }
    progressRef.current += Math.min(delta, 0.08);
    if (progressRef.current >= 1.0) {
      progressRef.current = -1;
      mesh.visible = false;
      return;
    }
    const p = progressRef.current;
    const scale = THREE.MathUtils.lerp(0.2, 1.35, 1 - Math.pow(1 - p, 2));
    mesh.visible = true;
    mesh.scale.set(scale, scale, 1);
    mat.opacity = 0.75 * (1 - p);
  });

  return (
    <mesh
      ref={meshRef}
      visible={false}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[FRONTDESK_STATION.x, FRONTDESK_STATION.height + 0.16, FRONTDESK_STATION.z]}
    >
      <ringGeometry args={[0.38, 0.52, 32]} />
      <meshBasicMaterial
        ref={matRef}
        color="#0284C7"
        transparent
        opacity={0}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Clean Floating Status Ring hovering above every 3D waiting seat */
function FloatingSeatHalo({
  x,
  z,
  hex,
  isCodeBlue,
  isAlert,
}: {
  x: number;
  z: number;
  hex: string;
  isCodeBlue: boolean;
  isAlert: boolean;
}) {
  const haloRef = useRef<THREE.Group>(null);
  const strobeRingRef = useRef<THREE.Mesh>(null);
  const strobeMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (haloRef.current) {
      haloRef.current.position.y = 1.44 + Math.sin(t * (isCodeBlue ? 3.5 : 1.8) + x) * 0.025;
      haloRef.current.rotation.z = t * (isCodeBlue ? 1.4 : 0.45);
    }
    if (isCodeBlue && strobeRingRef.current && strobeMatRef.current) {
      const wave = (t * 1.2) % 1;
      const s = 0.65 + wave * 1.1;
      strobeRingRef.current.scale.set(s, s, 1);
      strobeMatRef.current.opacity = 0.72 * (1 - wave);
    }
  });

  return (
    <group position={[x, 0, z]}>
      {/* Hovering Status Ring */}
      <group ref={haloRef} position={[0, 1.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.35, isCodeBlue ? 0.028 : isAlert ? 0.02 : 0.015, 10, 32]} />
          <meshStandardMaterial
            color={hex}
            emissive={hex}
            emissiveIntensity={isCodeBlue ? 0.85 : isAlert ? 0.55 : 0.2}
            roughness={0.3}
          />
        </mesh>
        <mesh>
          <ringGeometry args={[0.29, 0.42, 32]} />
          <meshBasicMaterial
            color={hex}
            transparent
            opacity={isCodeBlue ? 0.22 : isAlert ? 0.14 : 0.06}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Floor Code Blue Alert Ring */}
      {isCodeBlue && (
        <mesh
          ref={strobeRingRef}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.02, 0]}
        >
          <ringGeometry args={[0.68, 0.82, 32]} />
          <meshBasicMaterial
            ref={strobeMatRef}
            color="#E11D48"
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Subtle Alert Floor Ring for Pain / Sleeping / Dispatched */}
      {isAlert && !isCodeBlue && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <ringGeometry args={[0.68, 0.77, 28]} />
          <meshBasicMaterial
            color={hex}
            transparent
            opacity={0.45}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

export default function NeonTelemetryOverlays({
  roofOpen,
  showLabels,
  selectedSeatId,
}: {
  roofOpen: boolean;
  showLabels: boolean;
  selectedSeatId: string | null;
}) {
  const seats = useWardStore((s) => s.seats);
  const bracketRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const maxSegments = 8 * 8;

  // Instanced floor corner brackets around all 8 seats
  useEffect(() => {
    if (!bracketRef.current) return;
    const halfW = 0.64;
    const halfD = 0.62;
    const armLen = 0.24;
    const barThick = 0.032;
    const y = 0.014;
    let idx = 0;
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];

    for (const seat of seats.slice(0, 8)) {
      const coords = SEAT_COORDS[seat.id];
      if (!coords) continue;
      scratchColor.set(getStatusMeta(seat.status).hex);
      for (const [sx, sz] of corners) {
        const cx = coords[0] + sx * halfW;
        const cz = coords[1] + sz * halfD;
        dummy.position.set(cx - sx * (armLen / 2), y, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(armLen, 0.006, barThick);
        dummy.updateMatrix();
        bracketRef.current.setMatrixAt(idx, dummy.matrix);
        bracketRef.current.setColorAt(idx, scratchColor);
        idx += 1;

        dummy.position.set(cx, y, cz - sz * (armLen / 2));
        dummy.scale.set(barThick, 0.006, armLen);
        dummy.updateMatrix();
        bracketRef.current.setMatrixAt(idx, dummy.matrix);
        bracketRef.current.setColorAt(idx, scratchColor);
        idx += 1;
      }
    }

    bracketRef.current.instanceMatrix.needsUpdate = true;
    if (bracketRef.current.instanceColor) {
      bracketRef.current.instanceColor.needsUpdate = true;
    }
  }, [seats, dummy, scratchColor]);

  return (
    <group>
      <FrontdeskDispatchPulseRing />

      {/* Instanced Corner Perimeter Brackets */}
      <instancedMesh ref={bracketRef} args={[undefined, undefined, maxSegments]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#FFFFFF" />
      </instancedMesh>

      {/* Floating Status Halos above Every Seat */}
      {seats.map((seat) => {
        const coords = SEAT_COORDS[seat.id];
        if (!coords) return null;
        const meta = getStatusMeta(seat.status);
        return (
          <FloatingSeatHalo
            key={`halo-${seat.id}`}
            x={coords[0]}
            z={coords[1]}
            hex={meta.hex}
            isCodeBlue={seat.status === "CRITICAL_FAINT"}
            isAlert={isAlertStatus(seat.status)}
          />
        );
      })}

      {/* Floating Bright Crisp <Html> Biometric Pills */}
      {showLabels &&
        roofOpen &&
        seats.map((seat: SeatState) => {
          const coords = SEAT_COORDS[seat.id];
          if (!coords) return null;
          const meta = getStatusMeta(seat.status);
          const isCodeBlue = seat.status === "CRITICAL_FAINT";
          const isAlert = isAlertStatus(seat.status);
          const isSel = selectedSeatId === seat.id;
          const showFull = isAlert || isSel;

          return (
            <Html
              key={`pill-${seat.id}`}
              position={[coords[0], showFull ? 1.74 : 1.64, coords[1]]}
              center
              zIndexRange={isCodeBlue ? [24, 0] : isSel ? [22, 0] : [16, 0]}
            >
              {showFull ? (
                <div
                  className={`pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-md ${
                    isCodeBlue
                      ? "border-rose-400 bg-rose-50/96 text-rose-800"
                      : isSel
                        ? "border-sky-500 bg-sky-50/96 text-sky-900"
                        : "border-slate-200 bg-white/95 text-slate-800"
                  }`}
                >
                  {isCodeBlue ? (
                    <AlertTriangle className="h-3 w-3 text-rose-600" />
                  ) : (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.hex }}
                    />
                  )}
                  <span>{seat.id}</span>
                  <span className="font-mono text-[9px]" style={{ color: meta.hex }}>
                    {meta.shortLabel}
                  </span>
                  {seat.status !== "EMPTY" && (
                    <span className="font-mono text-[9px] text-slate-500">
                      {seat.metrics.headTiltDeg.toFixed(0)}°
                    </span>
                  )}
                </div>
              ) : (
                <div className="pointer-events-none flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/90 bg-white/90 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-700 shadow-sm">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: meta.hex }}
                  />
                  <span>{seat.id}</span>
                </div>
              )}
            </Html>
          );
        })}
    </group>
  );
}
