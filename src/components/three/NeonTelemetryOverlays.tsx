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

/** Expanding neon violet/cyan pulse ring above Frontdesk Console whenever a nurse is dispatched. */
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
    mat.opacity = 0.85 * (1 - p);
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
        color="#00F0FF"
        transparent
        opacity={0}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}

/** Floating Holographic Glowing Status Halo hovering above every 3D waiting seat */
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
      haloRef.current.position.y = 1.62 + Math.sin(t * (isCodeBlue ? 4.2 : 2.1) + x) * 0.05;
      haloRef.current.rotation.z = t * (isCodeBlue ? 1.8 : 0.65);
    }
    if (isCodeBlue && strobeRingRef.current && strobeMatRef.current) {
      const wave = (t * 1.45) % 1;
      const s = 0.65 + wave * 1.25;
      strobeRingRef.current.scale.set(s, s, 1);
      strobeMatRef.current.opacity = 0.9 * (1 - wave);
    }
  });

  return (
    <group position={[x, 0, z]}>
      {/* Hovering Holographic Halo Ring */}
      <group ref={haloRef} position={[0, 1.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.42, isCodeBlue ? 0.032 : 0.02, 10, 32]} />
          <meshStandardMaterial
            color={hex}
            emissive={hex}
            emissiveIntensity={isCodeBlue ? 3.2 : isAlert ? 2.4 : 1.7}
            toneMapped={false}
          />
        </mesh>
        {/* Additive Bloom Glow Disc */}
        <mesh>
          <ringGeometry args={[0.3, 0.56, 32]} />
          <meshBasicMaterial
            color={hex}
            transparent
            opacity={isCodeBlue ? 0.42 : isAlert ? 0.28 : 0.16}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Floor Neon Strobe Ring + Vertical Code Blue Hologram Beam */}
      {isCodeBlue && (
        <>
          <mesh
            ref={strobeRingRef}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.02, 0]}
          >
            <ringGeometry args={[0.68, 0.84, 32]} />
            <meshBasicMaterial
              ref={strobeMatRef}
              color="#FF0055"
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 1.55, 0]}>
            <cylinderGeometry args={[0.16, 0.62, 3.05, 18, 1, true]} />
            <meshBasicMaterial
              color="#FF0055"
              transparent
              opacity={0.14}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* Subtle Alert Floor Aura for Pain / Sleeping / Dispatched */}
      {isAlert && !isCodeBlue && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <ringGeometry args={[0.68, 0.78, 28]} />
          <meshBasicMaterial
            color={hex}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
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
  const maxSegments = 8 * 8;

  // Instanced neon floor corner brackets around all 8 seats (1 draw call total!)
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
      const color = new THREE.Color(getStatusMeta(seat.status).hex);
      for (const [sx, sz] of corners) {
        const cx = coords[0] + sx * halfW;
        const cz = coords[1] + sz * halfD;
        dummy.position.set(cx - sx * (armLen / 2), y, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(armLen, 0.006, barThick);
        dummy.updateMatrix();
        bracketRef.current.setMatrixAt(idx, dummy.matrix);
        bracketRef.current.setColorAt(idx, color);
        idx += 1;

        dummy.position.set(cx, y, cz - sz * (armLen / 2));
        dummy.scale.set(barThick, 0.006, armLen);
        dummy.updateMatrix();
        bracketRef.current.setMatrixAt(idx, dummy.matrix);
        bracketRef.current.setColorAt(idx, color);
        idx += 1;
      }
    }

    bracketRef.current.instanceMatrix.needsUpdate = true;
    if (bracketRef.current.instanceColor) {
      bracketRef.current.instanceColor.needsUpdate = true;
    }
  }, [seats, dummy]);

  return (
    <group>
      <FrontdeskDispatchPulseRing />

      {/* Instanced Neon Corner Perimeter Brackets */}
      <instancedMesh ref={bracketRef} args={[undefined, undefined, maxSegments]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </instancedMesh>

      {/* Floating Holographic Status Halos above Every Seat */}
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

      {/* Floating High-Neon Dark-Glass <Html> Biometric Pills */}
      {showLabels &&
        roofOpen &&
        seats.map((seat: SeatState) => {
          const coords = SEAT_COORDS[seat.id];
          if (!coords) return null;
          const meta = getStatusMeta(seat.status);
          const isCodeBlue = seat.status === "CRITICAL_FAINT";
          const isSel = selectedSeatId === seat.id;

          return (
            <Html
              key={`pill-${seat.id}`}
              position={[coords[0], 1.98, coords[1]]}
              center
              zIndexRange={[18, 0]}
            >
              <div
                className={`pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold backdrop-blur-md ${
                  isCodeBlue
                    ? "border-[#FF0055] bg-[#360318]/92 text-[#FF85AE] shadow-[0_0_16px_rgba(255,0,85,0.65)]"
                    : isSel
                      ? "border-[#00F0FF] bg-[#04182B]/92 text-[#00F0FF] shadow-[0_0_14px_rgba(0,240,255,0.5)]"
                      : "border-cyan-400/35 bg-[#050C1C]/90 text-slate-100"
                }`}
              >
                {isCodeBlue ? (
                  <AlertTriangle className="h-3 w-3 text-[#FF0055]" />
                ) : (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.hex, boxShadow: `0 0 8px ${meta.hex}` }}
                  />
                )}
                <span>{seat.id}</span>
                <span className="font-mono text-[9.5px]" style={{ color: meta.hex }}>
                  {meta.shortLabel}
                </span>
                {seat.status !== "EMPTY" && (
                  <span className="font-mono text-[9.5px] text-cyan-200/80">
                    {seat.metrics.headTiltDeg.toFixed(0)}°
                  </span>
                )}
              </div>
            </Html>
          );
        })}
    </group>
  );
}
