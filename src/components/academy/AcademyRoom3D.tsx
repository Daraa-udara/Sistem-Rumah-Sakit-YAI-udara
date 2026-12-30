"use client";

import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { ACADEMY_SEAT_IDS, type AcademySeatId } from "@/lib/academy/config";
import { ACADEMY_SEAT_COORDS, computeAcademyNurseRoute } from "@/lib/academy/routes";
import type { AcademyCaseRuntimeState, AcademyEvaluatedState } from "@/lib/academy/types";
import AcademyRoom2D from "./AcademyRoom2D";

interface AcademyRoom3DProps {
  evaluated: AcademyEvaluatedState;
  selectedCaseId: string | null;
  onSelectCase: (caseId: string) => void;
}

function probeWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class AcademyWebGLBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Articulated seated synthetic avatar sampled strictly from deterministic exercise time `atMs`
 * (zero wall-clock animation or randomness -> exact repeatable seek!).
 */
function ArticulatedPatientAvatar({
  seatId,
  activeCase,
  atMs,
  selected,
  onSelect,
}: {
  seatId: AcademySeatId;
  activeCase: AcademyCaseRuntimeState | undefined;
  atMs: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const [x, z] = ACADEMY_SEAT_COORDS[seatId];
  const visible = Boolean(activeCase?.visible);
  const kind = visible ? activeCase!.spec.kind : "neutral";
  const done = Boolean(activeCase?.fulfilledAtMs !== null);
  const tSec = atMs / 1000;
  const elapsedSinceCueSec = visible ? Math.max(0, (atMs - activeCase!.spec.onsetMs) / 1000) : 0;
  const ramp = Math.min(1, elapsedSinceCueSec / 1.1);

  // Subtle deterministic breathing / idle motion driven solely by exerciseMs
  const breath = Math.sin(tSec * 1.6 + x) * 0.012;

  let torsoRollZ = 0;
  let torsoPitchX = 0;
  let headPitchX = 0;
  let armPose: "rest" | "phone" | "clutch" | "wave" = "rest";
  let ringColor: string | null = null;
  let shirtColor = "#475569";

  if (visible) {
    if (kind === "code_blue") {
      torsoRollZ = ramp * 0.56; // 32° sideways slump supported by chair
      headPitchX = ramp * 0.35;
      ringColor = done ? "#10B981" : "#E11D48";
      shirtColor = done ? "#047857" : "#BE123C";
    } else if (kind === "discomfort") {
      torsoPitchX = ramp * 0.22;
      headPitchX = ramp * 0.18;
      armPose = "clutch";
      ringColor = done ? "#10B981" : "#EA580C";
      shirtColor = done ? "#047857" : "#C2410C";
    } else if (kind === "sleeping_check") {
      headPitchX = ramp * 0.42;
      ringColor = done ? "#10B981" : "#D97706";
      shirtColor = "#64748B";
    } else if (kind === "phone_guard") {
      headPitchX = ramp * 0.36;
      armPose = "phone";
      ringColor = done ? "#10B981" : "#0284C7";
      shirtColor = "#0369A1";
    } else if (kind === "patient_request") {
      armPose = "wave";
      ringColor = done ? "#10B981" : "#0D9488";
      shirtColor = "#0F766E";
    } else if (kind === "signal_gap") {
      ringColor = done ? "#10B981" : "#475569";
    }
  }

  return (
    <group
      position={[x, 0, z]}
      onClick={(e) => {
        if (visible) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      {/* Floor status halo ring */}
      {(ringColor || selected) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
          <ringGeometry args={[0.56, 0.72, 24]} />
          <meshBasicMaterial
            color={selected ? "#312E81" : ringColor ?? "#0284C7"}
            transparent
            opacity={selected ? 0.95 : 0.78}
          />
        </mesh>
      )}

      {/* Familiar blue clinical waiting chair */}
      <mesh position={[0, 0.36, 0]}>
        <boxGeometry args={[0.92, 0.14, 0.76]} />
        <meshStandardMaterial color="#304a70" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.78, -0.32]} rotation={[-0.12, 0, 0]}>
        <boxGeometry args={[0.92, 0.78, 0.14]} />
        <meshStandardMaterial color="#304a70" roughness={0.5} />
      </mesh>
      {/* Brushed armrests */}
      <mesh position={[-0.48, 0.58, 0]}>
        <boxGeometry args={[0.07, 0.06, 0.62]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.35} />
      </mesh>
      <mesh position={[0.48, 0.58, 0]}>
        <boxGeometry args={[0.07, 0.06, 0.62]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.35} />
      </mesh>

      {/* Seated Legs (supported by chair) */}
      <mesh position={[-0.14, 0.28, 0.36]}>
        <boxGeometry args={[0.14, 0.42, 0.14]} />
        <meshStandardMaterial color="#1E293B" roughness={0.7} />
      </mesh>
      <mesh position={[0.14, 0.28, 0.36]}>
        <boxGeometry args={[0.14, 0.42, 0.14]} />
        <meshStandardMaterial color="#1E293B" roughness={0.7} />
      </mesh>

      {/* Articulated Upper Torso + Shoulders + Head + Arms (pivots at hips on seat cushion) */}
      <group position={[0, 0.46 + breath, 0.02]} rotation={[torsoPitchX, 0, torsoRollZ]}>
        {/* Spine/Torso */}
        <mesh position={[0, 0.28, 0]}>
          <capsuleGeometry args={[0.18, 0.3, 6, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>

        {/* Articulated Head */}
        <group position={[0, 0.58, 0.02]} rotation={[headPitchX, 0, 0]}>
          <mesh position={[0, 0.11, 0]}>
            <sphereGeometry args={[0.15, 12, 10]} />
            <meshStandardMaterial color="#F1D5BD" roughness={0.5} />
          </mesh>
        </group>

        {/* Left & Right Arms */}
        <mesh
          position={[-0.24, 0.32, armPose === "phone" ? 0.22 : armPose === "clutch" ? 0.16 : 0.08]}
          rotation={[armPose === "phone" ? -0.9 : armPose === "clutch" ? -0.7 : -0.25, 0, 0.18]}
        >
          <capsuleGeometry args={[0.055, 0.28, 4, 8]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>
        <mesh
          position={[
            0.24,
            armPose === "wave" ? 0.52 : 0.32,
            armPose === "phone" ? 0.22 : armPose === "clutch" ? 0.16 : 0.08,
          ]}
          rotation={[
            armPose === "wave" ? -2.2 : armPose === "phone" ? -0.9 : armPose === "clutch" ? -0.7 : -0.25,
            0,
            armPose === "wave" ? -0.25 : -0.18,
          ]}
        >
          <capsuleGeometry args={[0.055, 0.28, 4, 8]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>

        {/* Glowing smartphone when in Phone Guard posture */}
        {armPose === "phone" && (
          <mesh position={[0, 0.28, 0.38]} rotation={[-0.6, 0, 0]}>
            <boxGeometry args={[0.11, 0.18, 0.02]} />
            <meshStandardMaterial color="#0284C7" emissive="#38BDF8" emissiveIntensity={0.65} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function AcademyScene3DContent({
  evaluated,
  selectedCaseId,
  onSelectCase,
  controlsRef,
}: {
  evaluated: AcademyEvaluatedState;
  selectedCaseId: string | null;
  onSelectCase: (caseId: string) => void;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  const visibleCaseBySeat = useMemo(() => {
    const map = new Map<AcademySeatId, AcademyCaseRuntimeState>();
    for (const c of Object.values(evaluated.cases)) {
      if (c.visible) map.set(c.spec.seatId, c);
    }
    return map;
  }, [evaluated.cases]);

  // Active nurse paths as cleanly disposed THREE.Line objects
  const nurseRoutes = useMemo(() => {
    return evaluated.nurses
      .filter((n) => n.status !== "free" && n.seatId)
      .map((n) => {
        const spec = computeAcademyNurseRoute(n.seatId!);
        const pts = spec.points.map((p) => new THREE.Vector3(p[0], 0.06, p[2]));
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: n.nurseIndex === 1 ? "#4F46E5" : "#0F766E",
        });
        const line = new THREE.Line(geo, mat);
        return { key: `nline-${n.nurseIndex}`, geo, mat, line };
      });
  }, [evaluated.nurses]);

  useEffect(() => {
    return () => {
      nurseRoutes.forEach((r) => {
        r.geo.dispose();
        r.mat.dispose();
      });
    };
  }, [nurseRoutes]);

  return (
    <>
      <color attach="background" args={["#EEF4FA"]} />
      <ambientLight intensity={0.95} />
      <directionalLight position={[6, 12, 8]} intensity={0.9} color="#FFFBF0" />
      <hemisphereLight args={["#E0F2FE", "#CBD5E1", 0.55]} />

      {/* Floor slab & subtle clinical grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.6]}>
        <planeGeometry args={[12.5, 9.2]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
      </mesh>
      <gridHelper args={[12, 12, "#CBD5E1", "#E2E8F0"]} position={[0, 0.01, -0.6]} />

      {/* Low cutaway walls */}
      <mesh position={[0, 1.0, -5.15]}>
        <boxGeometry args={[12.5, 2.0, 0.18]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.75} />
      </mesh>
      <mesh position={[-6.2, 1.0, -0.6]}>
        <boxGeometry args={[0.18, 2.0, 9.2]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.75} />
      </mesh>

      {/* Central aisle floor strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0.1]}>
        <planeGeometry args={[1.15, 6.2]} />
        <meshStandardMaterial color="#E0E7FF" roughness={0.5} />
      </mesh>

      {/* Frontdesk Triage Console */}
      <group position={[-2.6, 0, -4.0]}>
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[2.8, 1.04, 0.78]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.52, 0.4]}>
          <boxGeometry args={[2.65, 0.88, 0.06]} />
          <meshStandardMaterial color="#D6A97B" roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.06, 0]}>
          <boxGeometry args={[2.9, 0.08, 0.84]} />
          <meshStandardMaterial color="#4F46E5" roughness={0.35} />
        </mesh>
      </group>

      {/* Doctor Door Accent */}
      <mesh position={[3.1, 1.1, -5.02]}>
        <boxGeometry args={[2.2, 2.1, 0.08]} />
        <meshStandardMaterial color="#E0F2FE" roughness={0.3} />
      </mesh>

      {/* 8 Articulated Seated Patients */}
      {ACADEMY_SEAT_IDS.map((seatId) => {
        const activeCase = visibleCaseBySeat.get(seatId);
        return (
          <ArticulatedPatientAvatar
            key={seatId}
            seatId={seatId}
            activeCase={activeCase}
            atMs={evaluated.atMs}
            selected={Boolean(activeCase && selectedCaseId === activeCase.spec.caseId)}
            onSelect={() => activeCase && onSelectCase(activeCase.spec.caseId)}
          />
        );
      })}

      {/* Modeled Nurse Route Polylines */}
      {nurseRoutes.map((nr) => (
        <primitive key={nr.key} object={nr.line} />
      ))}

      {/* Two Distinct Modeled Virtual Nurses (N1 Indigo, N2 Teal) with deterministic walk stride */}
      {evaluated.nurses.map((nurse) => {
        const walking = nurse.status === "outbound" || nurse.status === "returning";
        const stride = walking ? Math.sin(evaluated.atMs / 160 + nurse.nurseIndex * 2) * 0.25 : 0;
        const suit = nurse.nurseIndex === 1 ? "#4F46E5" : "#0F766E";
        return (
          <group
            key={`n3d-${nurse.nurseIndex}`}
            position={[nurse.x, 0, nurse.z]}
            rotation={[0, nurse.facingRad, 0]}
          >
            {/* Floor marker ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
              <ringGeometry args={[0.26, 0.36, 18]} />
              <meshBasicMaterial color={suit} transparent opacity={0.85} />
            </mesh>
            {/* Legs */}
            <mesh position={[-0.09, 0.26, 0]} rotation={[stride, 0, 0]}>
              <boxGeometry args={[0.1, 0.48, 0.1]} />
              <meshStandardMaterial color="#1E293B" roughness={0.6} />
            </mesh>
            <mesh position={[0.09, 0.26, 0]} rotation={[-stride, 0, 0]}>
              <boxGeometry args={[0.1, 0.48, 0.1]} />
              <meshStandardMaterial color="#1E293B" roughness={0.6} />
            </mesh>
            {/* Clinical Scrubs Torso */}
            <mesh position={[0, 0.74, 0]}>
              <capsuleGeometry args={[0.17, 0.36, 6, 10]} />
              <meshStandardMaterial color={suit} roughness={0.45} />
            </mesh>
            {/* Head */}
            <mesh position={[0, 1.18, 0]}>
              <sphereGeometry args={[0.14, 12, 10]} />
              <meshStandardMaterial color="#F1D5BD" roughness={0.45} />
            </mesh>
          </group>
        );
      })}

      <OrbitControls
        ref={controlsRef}
        enablePan={true}
        enableZoom={true}
        maxPolarAngle={Math.PI / 2.2}
        minDistance={5}
        maxDistance={17}
        target={[0, 0.3, -0.4]}
      />
    </>
  );
}

export default function AcademyRoom3D({
  evaluated,
  selectedCaseId,
  onSelectCase,
}: AcademyRoom3DProps) {
  const [webglOk] = useState<boolean>(() => probeWebGL());
  const [contextLost, setContextLost] = useState(false);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const resetOverview = () => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.object.position.set(0.2, 8.6, 8.6);
    ctrl.target.set(0, 0.3, -0.4);
    ctrl.update();
  };

  const fallback = (
    <div data-academy-webgl-fallback="true" className="space-y-2">
      <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>3D view unavailable (WebGL disabled or context lost)</strong> — training attempt preserved in full 2D view.
        </span>
      </div>
      <AcademyRoom2D
        evaluated={evaluated}
        selectedCaseId={selectedCaseId}
        onSelectCase={onSelectCase}
      />
    </div>
  );

  if (!webglOk || contextLost) return fallback;

  return (
    <div className="space-y-2" data-academy-room-3d="true">
      <div className="flex items-center justify-between text-[11px] text-slate-600">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
          TRAINING 3D CUTAWAY · CLICK ACTIVE SEATS TO INSPECT · DRAG TO ORBIT
        </span>
        <button
          type="button"
          onClick={resetOverview}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Room overview
        </button>
      </div>

      <AcademyWebGLBoundary fallback={fallback}>
        <div className="h-[310px] w-full overflow-hidden rounded-xl border border-indigo-200 bg-slate-100">
          <Canvas
            dpr={[1, 1.25]}
            camera={{ position: [0.2, 8.6, 8.6], fov: 42 }}
            gl={{ antialias: true, powerPreference: "default" }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (e) => {
                e.preventDefault();
                setContextLost(true);
              });
            }}
          >
            <AcademyScene3DContent
              evaluated={evaluated}
              selectedCaseId={selectedCaseId}
              onSelectCase={onSelectCase}
              controlsRef={controlsRef}
            />
          </Canvas>
        </div>
      </AcademyWebGLBoundary>
    </div>
  );
}
