"use client";
import { memo, useEffect, useMemo } from "react";
import * as T from "three";
import { useFrame } from "@react-three/fiber";
import { buildAtrium, slidingDoor } from "./Atrium";
import {
  Parts,
  type V,
  white,
  steel,
  frame,
  dark,
  red,
  pi,
  floor,
  plant,
  paint,
  random,
  release,
  sign,
} from "./architecture";
import { createClinicalTerrazzoTexture } from "./proceduralTextures";

export const SEAT_COORDS: Record<string, [number, number]> = {
  A1: [-4.1, -1.5],
  A2: [-1.85, -1.5],
  A3: [-4.1, 1.55],
  A4: [-1.85, 1.55],
  B1: [1.85, -1.5],
  B2: [4.1, -1.5],
  B3: [1.85, 1.55],
  B4: [4.1, 1.55],
};

export const FRONTDESK_STATION = {
  x: -3.0,
  z: -4.1,
  width: 2.8,
  depth: 0.72,
  height: 1.02,
  nurseX: -3.0,
  nurseZ: -4.8,
  consoleX: -2.8,
  consoleZ: -4.05,
} as const;

export const DOCTOR_DOOR = {
  x: 3.1,
  z: -5.22,
  width: 2.4,
  height: 2.55,
} as const;

// The floor marking and the walking animation use the same waypoints. Approach aisle seats
// from beside the armrest, and reach the outer seats via the gap in front of their row.
export function nurseRoute(seatId: string, returnToER = true) {
  const [x, z] = SEAT_COORDS[seatId] ?? SEAT_COORDS.A4;
  const inner = Math.abs(x) < 3;
  const aisle: V = [0, 0.04, z + 1.04];
  const junction: V = [0, 0.04, -3.06];
  const stop: V = [x - Math.sign(x) * (inner ? 0.97 : 0.4), 0.04, z + (inner ? 0.34 : 1.04)];
  const points: V[] = [[-1.58, 0.04, -3.06], junction, aisle, stop];
  if (returnToER)
    points.push(
      aisle,
      junction,
      [DOCTOR_DOOR.x, 0.04, junction[2]],
      [DOCTOR_DOOR.x, 0.04, DOCTOR_DOOR.z + 0.7],
    );
  return { points, facing: Math.atan2(x - stop[0], z - stop[2]) };
}

const chrome = "#c8c6c0",
  blue = "#304a70",
  oak = "#e6af76",
  navy = "#172c4b";
function seating(b: Parts) {
  for (const [x, z] of Object.values(SEAT_COORDS)) {
    b.soft([x, 0.452, z + 0.042], [1.05, 0.166, 0.8], blue, 0.078, "fabric");
    b.soft([x, 0.851, z - 0.319], [1.044, 0.872, 0.174], blue, 0.086, "fabric", [-0.14, 0, 0]);
    b.soft([x, 0.38, z + 0.021], [1.07, 0.067, 0.766], chrome, 0.032, "metal");
    b.box([x, 0.331, z + 0.36], [0.15, 0.03, 0.015], "#d7e7fc", "lit");
    for (const s of [-1, 1]) {
      const u = x + s * 0.56;
      for (const t of [-1, 1])
        b.rod([u, 0.394, z + 0.035 + t * 0.294], [u, 0.76, z + 0.035 + t * 0.294], 0.024, chrome, "metal");

      b.soft([u, 0.773, z + 0.039], [0.083, 0.052, 0.66], frame, 0.02);
      for (const k of [-1, 1]) {
        b.rod(
          [x + s * 0.5, 0.036, z + k * 0.376],
          [x + s * 0.495, 0.378, z + k * 0.284],
          0.029,
          chrome,
          "metal",
          10,
        );
        b.cyl([x + s * 0.5, 0.033, z + k * 0.376], 0.047, 0.043, dark);
        b.shadow(x + s * 0.5, z + k * 0.376, 0.27, 0.26);
      }
    }
    b.shadow(x, z, 2.55, 1.72);
    b.shadow(x, z + 0.05, 2.21, 1.44);
    b.shadow(x, z + 0.32, 1.83, 1.22);
  }
  for (const x of [-2.975, 2.975])
    for (const z of [-1.5, 1.55]) {
      b.box([x, 0.323, z], [3.34, 0.093, 0.165], steel, "metal");
      b.soft([x, 0.572, z], [1.046, 0.074, 0.652], "#a28568", 0.035, "oak");
      b.box([x, 0.447, z], [0.099, 0.224, 0.18], chrome, "metal");
    }
  for (const s of [-1, 1]) {
    const zone = s === -1 ? "ZONE A" : "ZONE B";
    b.texture(zone, sign(zone, s < 0 ? "#253d69" : "#765579", "#ffffff", 512, 123, 7));
    b.sheet([s * 2.62, 0.012, 2.85], 1.8, 0.445, zone, floor);
  }
}
function triage(b: Parts) {
  b.box([-3.72, 1.75, -5.29], [6.73, 3.54, 0.23], oak, "oak");
  for (let i = 0; i < 85; i++) b.box([-6.46 + i * 0.072, 1.754, -5.146], [0.045, 3.47, 0.17], "#dbac80");
  b.texture("watch", sign("WatchGuard", "", navy, 1024, 188, 0, 800));
  b.texture("triage", sign("FRONTDESK TRIAGE", "", navy, 1024, 115, 14));
  b.sheet([-3.02, 2.74, -5.013], 3.55, 0.76, "watch");
  b.sheet([-3.05, 2.29, -5.01], 3.23, 0.306, "triage");
  b.box([-4.91, 2.74, -5.01], [0.465, 0.143, 0.118], red);
  b.box([-4.91, 2.74, -5.014], [0.142, 0.466, 0.117], red);
  b.box([-3.56, 3.41, -5.066], [6.2, 0.05, 0.06], "#ffe2ab", "lit");
  const end = -1.65;
  for (const [y, h, r, c] of [
    [0.1, 0.185, 0.48, "#756251"],
    [0.18, 0.038, 0.5, "#ffe0a2"],
    [0.6, 0.8, 0.494, oak],
    [0.932, 0.056, 0.537, "#ffe6bf"],
    [1, 0.137, 0.588, white],
  ] as const) {
    const kind = c[0] === "#" && c.startsWith("#ffe") ? "lit" : "solid";
    b.box([-3.73, y, -4.12], [4.16, h, r * 2], c, kind);
    b.cyl([end, y, -4.12], r, h, c, kind, 40);
  }
  for (let i = 0; i < 80; i++) b.box([-5.77 + i * 0.052, 0.56, -3.61], [0.037, 0.715, 0.037], "#e7b579");
  for (let i = 0; i < 29; i++) {
    const a = i * 0.108;
    b.cyl([end + 0.51 * Math.sin(a), 0.56, -4.12 + 0.51 * Math.cos(a)], 0.022, 0.72, "#ebbc83", "solid", 6);
  }
  b.shadow(-3.38, -3.88, 7, 2.1);
  for (const x of [-4.07, -2.3]) {
    b.box([x, 1.17, -4.04], [0.067, 0.25, 0.073], frame);
    b.soft([x, 1.348, -4.04], [0.66, 0.394, 0.078], dark, 0.024);
    b.box([x, 1.348, -3.998], [0.105, 0.055, 0.009], steel);
  }
  plant(b, -5.15, 1.069, -3.98, 0.658, 23, true);
  for (let i = 0; i < 4; i++) {
    const x = -5.32 + i * 0.124,
      y = 1.754 + Math.sin(i) * 0.15;
    b.rod([-5.15, 1.19, -3.99], [x, y, -3.99], 0.009, "#466730");
    for (let j = 0; j < 5; j++)
      b.oval(
        [x + 0.05 * Math.cos(j * 1.256), y + 0.046 * Math.sin(j * 1.256), -3.99],
        [0.04, 0.047, 0.03],
        white,
      );
  }
  b.texture(
    "display",
    paint(384, 452, (c) => {
      c.fillStyle = "#102044";
      c.fillRect(0, 0, 384, 452);
      c.fillStyle = "#f0f6ff";
      for (const [i, line] of [
        "TICKET        COUNTER",
        "A037          1",
        "A036          2",
        "B015          3",
        "B014          2",
      ].entries()) {
        c.font = i ? "bold 42px monospace" : "bold 30px Arial";
        c.fillText(line, 31, 66 + i * 89, 320);
        c.fillRect(24, 86 + i * 89, 336, 1);
      }
    }),
  );
  b.box([0.58, 2.46, -5.178], [1.15, 1.31, 0.17], dark);
  b.sheet([0.58, 2.46, -5.084], 1.09, 1.24, "display");
  b.box([3.1, 1.47, -5.171], [2.998, 2.96, 0.2], frame);
  b.texture("er", sign("EMERGENCY", "#9a1425", white, 768, 110, 2));
  b.sheet([3.1, 2.937, -5.036], 2.997, 0.394, "er");
  for (const s of [-1, 1]) {
    const x = 3.1 + s * 0.682;
    b.box([x, 1.312, -5.045], [1.29, 2.5, 0.094], "#b3beba");
    b.box([x, 1.36, -4.988], [1.29, 0.23, 0.024], "#dbe2d9");
    b.box([3.1 + s * 0.082, 1.19, -4.962], [0.035, 0.33, 0.065], steel, "metal");
  }
  b.box([3.1, 2.64, -4.981], [0.331, 0.085, 0.044], dark);
  plant(b, 0.58, 0.002, -4.56, 1.48, 49, true);
}
function equipment(b: Parts) {
  b.at([5.342, 0, -4.52]);
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      b.cyl([s * 0.34, 0.092, k * 0.22], 0.081, 0.061, dark, "solid", 12, [pi / 2, 0, 0]);
  b.soft([0, 0.694, 0], [0.886, 1.04, 0.572], red, 0.052);
  for (let i = 0; i < 6; i++) {
    b.box([0, 0.316 + i * 0.155, 0.297], [0.756, 0.134, 0.024], "#cc3441");
    b.box([0, 0.33 + i * 0.155, 0.319], [0.354, 0.025, 0.02], chrome, "metal");
  }
  b.box([0, 1.232, 0], [0.99, 0.067, 0.674], steel);
  b.rod([0.29, 0.57, 0], [0.29, 2.23, 0], 0.018, chrome);
  b.rod([0.14, 2.23, 0], [0.47, 2.23, 0], 0.015, chrome);
  b.soft([-0.09, 1.496, 0], [0.58, 0.437, 0.267], white, 0.045);
  b.box([-0.09, 1.51, 0.138], [0.494, 0.321, 0.025], dark);
  for (let j = 0; j < 16; j++)
    b.box([-0.298 + 0.027 * j, 1.51, 0.162], [0.011, j % 6 === 0 ? 0.137 : 0.032, 0.008], "#6efcad", "lit");
  b.reset();
  b.at([5.76, 0, 0.03], -0.56);
  for (const s of [-1, 1]) {
    const x = 0.34 * s;
    b.ring([x, 0.358, 0], 0.332, 0.036, dark, "solid", [0, pi / 2, 0]);
    b.ring([x + s * 0.05, 0.358, 0], 0.259, 0.013, chrome, "metal", [0, pi / 2, 0]);
    for (let j = 0; j < 16; j++)
      b.rod(
        [x, 0.358, 0],
        [x, 0.358 + 0.32 * Math.sin((j * pi) / 8), 0.32 * Math.cos((j * pi) / 8)],
        0.005,
        steel,
        "metal",
        4,
      );
    b.rod([x, 0.231, 0], [x, 1.039, -0.21], 0.023, chrome, "metal");
    b.rod([x, 1.034, -0.21], [x, 1.034, -0.39], 0.032, dark);
    b.rod([x, 0.099, 0.52], [x, 0.723, 0.36], 0.018, chrome, "metal");
    b.rod([x, 0.69, 0.37], [x, 0.69, -0.125], 0.03, dark);
    b.rod([x, 0.136, 0.68], [x, 0.433, 0.39], 0.02, steel, "metal");
    b.cyl([x, 0.103, 0.51], 0.098, 0.04, dark, "solid", 14, [0, 0, pi / 2]);
    b.box([0.18 * s, 0.126, 0.69], [0.29, 0.036, 0.182], dark);
  }
  b.soft([0, 0.468, 0.19], [0.59, 0.062, 0.534], dark, 0.025);
  b.soft([0, 0.766, -0.118], [0.637, 0.43, 0.055], dark, 0.022, "solid", [-0.17, 0, 0]);
  b.shadow(0, 0.1, 1.5, 1.5);
  b.reset();
}
function interior() {
  const b = new Parts();
  const tiles = createClinicalTerrazzoTexture(6, 5)!;
  b.texture("tile", tiles, "matte");
  b.sheet([0, 0, 0.45], 13.2, 11.9, "tile", floor, "#dcd0c5");
  b.box([0, 1.735, -5.47], [13.13, 3.49, 0.43], "#ebdcca");
  b.box([0, 0.048, -5.22], [13, 0.096, 0.087], steel);
  b.box([-6.53, 1.752, 0.45], [0.17, 3.5, 11.9], oak, "oak");
  for (let i = 0; i < 110; i++) b.box([-6.436, 1.753, -5.1 + i * 0.104], [0.029, 3.42, 0.009], "#a57347");
  b.box([6.51, 1.77, 0.44], [0.023, 3.51, 11.83], "#ccdeeb", "glass");
  b.box([6.47, 1.32, 0.44], [0.033, 0.408, 11.82], "#e6ece8", "glass");
  for (let i = 0; i < 9; i++) {
    const z = -5.39 + i * 1.47;
    b.box([6.456, 1.731, z], [0.134, 3.52, 0.079], frame);
    plant(b, 7.04, 0.016, z, 2.18 + (i % 3) * 0.47, 67 * i);
    b.box([7.59, 1.67, z], [0.173, 3.34, 0.182], oak);
  }
  for (const y of [0.04, 2.935, 3.411]) b.box([6.47, y, 0.45], [0.12, 0.076, 11.9], frame);
  plant(b, -5.84, 0, -1.42, 2.57, 5, true);
  plant(b, 5.832, 0, 2.88, 1.93, 8, true);
  plant(b, -5.93, 0, 3.98, 2.1, 41, true);
  for (const x of [-5.47, 5.47]) {
    b.box([x, 1.79, 5.36], [2.11, 3.58, 0.052], "#accad1", "glass");
    b.box([x, 1.79, 5.42], [0.082, 3.54, 0.12], dark);
  }
  // Baked strips of dappled afternoon light from the courtyard windows.
  b.texture(
    "sun",
    paint(768, 768, (c) => {
      const rand = random(38);
      c.fillStyle = "#fff7dfb8";
      c.translate(211, 0);
      c.transform(1, -0.24, -0.29, 1, 0, 0);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) c.fillRect(j * 189, i * 125, 173, 117);
      c.globalCompositeOperation = "destination-out";
      c.fillStyle = "#0008";
      for (let j = 0; j < 70; j++) {
        const x = rand() * 765,
          y = rand() * 960;
        for (let k = 0; k < 58; k++) {
          c.beginPath();
          c.ellipse(x + rand() * 89 - 40, y + rand() * 85 - 42, 4, 13, rand() * pi, 0, pi * 2);
          c.fill();
        }
      }
    }),
    "glaze",
  );
  b.sheet([2.1, 0.005, 0.2], 10.7, 10.48, "sun", floor);
  triage(b);
  equipment(b);
  seating(b);
  return b.finish(false, false);
}
function soffit() {
  const b = new Parts();
  b.texture(
    "acoustic",
    paint(128, 128, (c) => {
      c.fillStyle = "#f9ebdc";
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = "#cbbdad";
      for (let i = 0; i < 128; i += 5) for (let j = 0; j < 128; j += 5) c.fillRect(i, j, 1.5, 1.5);
    }),
  );
  for (let i = 0; i < 11; i++)
    for (let j = 0; j < 10; j++) {
      const x = i * 1.2 - 6,
        z = j * 1.2 - 4.9;
      b.sheet([x, 3.433, z], 1.194, 1.194, "acoustic", [pi / 2, 0, 0], "#e1d9d2");
      if (i % 4 === 1 && j % 3 === 1)
        for (let k = 0; k < 8; k++) b.box([x + k * 0.031, 3.429, z], [0.021, 0.01, 0.42], "#817369");
    }
  for (const s of [-1, 1])
    for (const z of [-3.12, -0.27, 2.5, 5.21]) {
      b.box([s * 2.08, 3.415, z], [1.94, 0.037, 0.103], "#fffaf2", "lit");
      b.cyl([s * 4.94, 3.4, z], 0.091, 0.03, "#fffbea", "lit");
    }
  b.box([0, 3.49, 0.25], [13.27, 0.08, 12.6], "#ab9885");
  return b.finish(false);
}
function WaitingRoomInterior({
  roofOpen,
  emphasizeCameras = false,
  alertActive = false,
  scrollProgressRef,
  reducedMotion = false,
}: {
  roofOpen: boolean;
  emphasizeCameras?: boolean;
  alertActive?: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
  reducedMotion?: boolean;
}) {
  const model = useMemo(() => {
    const shell = buildAtrium(),
      room = interior(),
      ceiling = soffit(),
      cams = new Parts();
    const doors = [slidingDoor(-1), slidingDoor(1)];
    shell.add(...doors);
    for (const s of [-1, 1])
      for (const z of [2.22, -2.92]) {
        const x = s * 3.43;
        cams.cyl([x, 3.39, z], 0.169, 0.079, white);
        cams.cyl([x, 3.34, z], 0.141, 0.069, steel, "metal");
        cams.oval([x, 3.319, z], [0.122, 0.122, 0.122], dark, [0, 0, 0], "metal");
        cams.oval([x - 0.04 * s, 3.276, z + 0.083], [0.037, 0.038, 0.033], "#57677e");
      }
    ceiling.add(cams.finish(false));
    const group = new T.Group();
    group.add(room, ceiling, shell);
    return { group, shell, doors, ceiling, room };
  }, []);
  useEffect(() => () => release(model.group), [model]);
  useFrame(({ camera }, dt) => {
    const { x, y, z } = camera.position,
      p = scrollProgressRef?.current ?? 0;
    const inside = z < 6.31 && y < 3.44 && Math.abs(x) < 6.5;
    const cutaway = roofOpen && p < 0.001;
    // Above the entrance the slab and canopy fully occlude the seating and reception.
    // Restore them before the camera can see under the canopy on the descent.
    const highApproach = y > 28 && z > 54 && !cutaway;
    model.room.visible = !highApproach;
    model.shell.visible = !cutaway && !inside;
    model.ceiling.visible = !highApproach && (!cutaway || inside);
    const open = 1 - T.MathUtils.smoothstep(Math.abs(z - 6.35), 1, 4.58);
    model.doors.forEach((d, i) => {
      const tx = (i ? 1 : -1) * (0.75 + 1.47 * open);
      d.position.x =
        reducedMotion || Math.abs(z - 6.35) < 1 ? tx : T.MathUtils.damp(d.position.x, tx, 15, dt);
    });
  });
  return (
    <group>
      <primitive object={model.group} />
      {emphasizeCameras &&
        !roofOpen &&
        [-1, 1].map((s) => (
          <mesh key={s} position={[s * 3.391, 3.293, 2.343]}>
            <sphereGeometry args={[0.022, 6, 5]} />
            <meshBasicMaterial color={alertActive ? "#fb334e" : "#3df6b5"} />
          </mesh>
        ))}
    </group>
  );
}
export default memo(WaitingRoomInterior);
