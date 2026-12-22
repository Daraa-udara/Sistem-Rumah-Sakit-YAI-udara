"use client";
import { memo, useEffect, useMemo } from "react";
import * as T from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import type { SeatState, DispatchAnimation } from "@/lib/types";
import { SEAT_COORDS, nurseRoute } from "./WaitingRoomInterior";
import { Parts, type V, pi, dark, white, teal, release } from "./architecture";

export type HeroDemoPhase = "calm" | "slump" | "alert" | "dispatch" | null;
const colors = [
  "#647e91",
  "#d0986f",
  "#ebd2af",
  "#7e4e49",
  "#686957",
  "#7f9ea9",
  "#36526b",
  "#e4d6c4",
  teal,
  "#a3582d",
  "#87aaca",
];
const skins = [
  "#c2825c",
  "#efb381",
  "#bc835e",
  "#d49668",
  "#df9e71",
  "#ae7050",
  "#ce875e",
  "#eda97b",
  "#db9267",
];
const pants = [
  "#2e3848",
  "#635441",
  "#4b4039",
  "#273448",
  "#363238",
  "#6a594a",
  "#293841",
  "#bba78f",
  "#116770",
];
const black = "#282321";
function clothes(index: number) {
  return {
    shirt: colors[index],
    skin: skins[index % 9],
    trouser: pants[index % 9],
    hair: index === 2 ? "#877f76" : black,
  };
}
// Horizontal elliptical cross sections. Widths and depths are half dimensions in metres.
function form(b: Parts, rows: [number, number, number, number?][], color: string, n = 14) {
  const p: number[] = [],
    indices: number[] = [];
  rows.forEach(([y, w, d, off = 0], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * pi) / n;
      p.push(Math.cos(a) * w, y, off + Math.sin(a) * d);
      if (j) {
        const k = j * n + i,
          l = j * n + ((i + 1) % n);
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
function head(index: number, eyesClosed = false) {
  const b = new Parts(),
    { skin, hair } = clothes(index);
  const scarf = index === 7,
    woman = [0, 1, 5, 7, 8].includes(index);
  const cap = scarf ? "#88937e" : hair;
  form(
    b,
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
  b.oval([0, -0.031, 0.117], [0.019, 0.036, 0.023], skin);
  b.oval([0, -0.068, 0.111], [0.029, 0.004, 0.005], woman ? "#9e4943" : "#854c37");
  for (const s of [-1, 1]) {
    b.oval([s * 0.103, -0.011, -0.012], [0.019, 0.035, 0.021], skin);
    b.oval([s * 0.044, 0.027, 0.108], [0.028, 0.004, 0.007], hair, [0, 0, s * 0.11]);
    b.oval(
      [s * 0.043, 0.001, 0.11],
      [0.021, eyesClosed ? 0.003 : 0.009, 0.006],
      eyesClosed ? black : "#fae5cd",
    );
    if (!eyesClosed) b.oval([s * 0.043, 0.001, 0.116], [0.009, 0.01, 0.005], "#291c19");
    if (index === 2) {
      b.add(new T.TorusGeometry(0.038, 0.0034, 4, 16), [s * 0.046, 0, 0.125], dark, [1, 0.76, 1]);
      b.rod([s * 0.083, 0, 0.123], [s * 0.112, 0.013, -0.022], 0.004, dark);
    }
  }
  if (index === 2) b.rod([-0.014, 0.007, 0.125], [0.016, 0.007, 0.125], 0.004, dark);
  b.oval([0, 0.046, -0.057], [0.122, 0.133, 0.115], cap);
  b.oval([0, 0.105, -0.018], [0.116, 0.069, 0.147], cap, [0.21, 0, index % 2 ? 0.14 : -0.19]);
  if (!scarf)
    for (let i = 0; i < 6; i++)
      b.oval(
        [(i - 2.5) * 0.029, 0.11 + Math.cos(i) * 0.014, 0.062],
        [0.04, 0.048, 0.061],
        hair,
        [0.27, 0, -0.48],
        "solid",
        true,
      );
  if (woman || scarf) {
    for (const s of [-1, 1])
      b.oval([s * 0.112, -0.032, -0.029], [0.038, 0.168, 0.102], cap, [-0.13, 0, s * 0.11]);
    if (index === 8) b.oval([0, 0.067, -0.19], [0.093, 0.087, 0.08], cap);
    if (scarf) {
      b.oval([0, -0.153, -0.026], [0.162, 0.081, 0.171], cap, [0.3, 0, 0.06]);
      b.oval([0, -0.205, 0.016], [0.192, 0.067, 0.168], "#a6ab93", [0.45, 0, -0.12]);
    }
  }
  const h = b.finish(false, false);
  h.position.set(0, 0.689, 0.012);
  return h;
}
function torso(index: number) {
  const b = new Parts(),
    { shirt, skin } = clothes(index);
  form(
    b,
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
  b.cyl([0, 0.557, 0], 0.07, 0.157, skin);
  for (const s of [-1, 1])
    b.oval([s * 0.065, 0.495, 0.086], [0.061, 0.067, 0.018], shirt, [0.22, 0, s * 0.51]);
  if (index !== 8)
    for (let i = 0; i < 4; i++)
      b.oval([0, 0.432 - i * 0.074, 0.13], [0.006, 0.006, 0.006], white, [0, 0, 0], "solid", true);
  if (index === 8) {
    b.box([-0.129, 0.385, 0.114], [0.08, 0.082, 0.023], white);
    b.box([-0.129, 0.407, 0.127], [0.072, 0.023, 0.005], "#1363a0");
  }
  return b;
}
function boot(b: Parts, x: number, y: number, z: number, color: string) {
  b.oval([x, y + 0.073, z + 0.077], [0.084, 0.065, 0.166], color);
  b.oval([x, y + 0.038, z + 0.074], [0.085, 0.029, 0.171], "#29282c");
  b.oval([x, y + 0.112, z], [0.078, 0.05, 0.079], color);
}
function seated(index: number, phone: boolean, pain: boolean, closed: boolean) {
  const base = new Parts(),
    body = torso(index),
    { shirt, skin, trouser } = clothes(index);
  for (const s of [-1, 1]) {
    const hip: V = [s * 0.107, 0.625, 0],
      knee: V = [s * 0.131, 0.596, 0.437],
      ankle: V = [s * 0.116, 0.126, 0.526];
    base.rod(hip, knee, 0.117, trouser, "solid", 11, 0.091);
    base.oval(knee, [0.092, 0.093, 0.097], trouser);
    base.rod(knee, ankle, 0.091, trouser, "solid", 10, 0.072);
    boot(base, ankle[0], 0, ankle[2], index % 2 ? "#423528" : "#303037");
    const shoulder: V = [s * 0.202, 0.434, 0],
      elbow: V = [s * 0.244, 0.138, 0.108];
    const wrist: V = phone
      ? [s * 0.073, 0.207, 0.363]
      : pain && s === -1
        ? [0.077, 0.34, 0.169]
        : [s * 0.054, closed ? 0.19 : 0.112, 0.326];
    body.rod(shoulder, elbow, 0.078, shirt, "solid", 12, 0.059);
    body.oval(shoulder, [0.08, 0.072, 0.077], shirt);
    body.oval(elbow, [0.06, 0.058, 0.061], shirt);
    body.rod(elbow, wrist, 0.059, index === 7 ? shirt : skin, "solid", 10, 0.036);
    body.oval(wrist, [0.049, 0.033, 0.067], skin, [phone ? -0.64 : 0, 0.16 * s, 0]);
    if (phone) body.oval([s * 0.039, 0.227, 0.355], [0.014, 0.032, 0.017], skin, [0.11, 0, s * 0.3]);
  }
  if (phone) {
    body.soft([0, 0.24, 0.373], [0.109, 0.194, 0.017], "#19212c", 0.008, "solid", [-0.42, 0, 0]);
    body.box([0, 0.24, 0.362], [0.098, 0.163, 0.006], "#71cdee", "lit", [-0.42, 0, 0]);
    body.oval([-0.025, 0.306, 0.354], [0.013, 0.013, 0.011], dark);
  }
  if (index === 7) body.soft([0, 0.041, 0.255], [0.44, 0.133, 0.225], "#b29270", 0.06);
  const upper = body.finish(false, false),
    face = head(index, closed);
  upper.position.set(0, 0.629, -0.066);
  upper.add(face);
  const group = base.finish(false, false);
  group.add(upper);
  const [x, z] = Object.values(SEAT_COORDS)[index];
  group.position.set(x, 0, z);
  // Landmark links sit in the same articulated coordinate space as the torso.
  const overlay = new Parts();
  const marker = phone ? "#4efbc4" : closed ? "#ff5d70" : "#5ed6f4";
  for (const s of [-1, 1]) {
    const path: V[] = [
      [0, 0.047, 0.152],
      [s * 0.196, 0.432, 0.116],
      [s * 0.244, 0.142, 0.19],
      phone
        ? [s * 0.074, 0.208, 0.42]
        : pain && s === -1
          ? [0.077, 0.34, 0.212]
          : [s * 0.046, closed ? 0.197 : 0.118, 0.397],
    ];
    path.forEach((p, i) => {
      if (i) overlay.rod(path[i - 1], p, 0.0045, marker, "lit", 4);
      overlay.oval(p, [0.016, 0.016, 0.016], marker, [0, 0, 0], "lit", true);
    });
  }
  const lines = overlay.finish(false, false);
  upper.add(lines);
  return { group, upper, face, lines };
}
const Patient = memo(function Patient({
  seat,
  idx,
  hero,
  mesh,
  still,
}: {
  seat: SeatState;
  idx: number;
  hero: HeroDemoPhase;
  mesh: boolean;
  still: boolean;
}) {
  const status = seat.id === "A4" && hero ? (hero === "calm" ? "SAFE" : "CRITICAL_FAINT") : seat.status;
  const assisting = useWardStore((s) =>
    s.activeDispatches.some((d) => d.seatId === seat.id && d.kind === "code_blue"),
  );
  const phone = seat.postureContext === "LOOKING_DOWN_PHONE" && status === "SAFE",
    pain = status === "PAIN_DISTRESS",
    faint = status === "CRITICAL_FAINT" || (status === "DISPATCHED" && assisting);
  const closed = faint || status === "SLEEPING_WARNING";
  const model = useMemo(() => seated(idx, phone, pain, closed), [idx, phone, pain, closed]);
  useEffect(() => () => release(model.group), [model]);
  useFrame(({ clock, camera }, dt) => {
    const t = still ? 0 : clock.elapsedTime;
    const { upper, face, lines, group } = model;
    lines.visible = mesh;
    group.visible = camera.position.distanceToSquared(group.position) < 4000;
    if (!group.visible) return;
    const k = still ? 1 : 1 - Math.exp(-6 * dt);
    upper.rotation.z += ((faint ? -0.37 : 0) - upper.rotation.z) * k;
    upper.rotation.x +=
      ((faint ? 0.38 : pain ? 0.19 : phone ? 0.16 : 0.034) +
        Math.sin(t * 1.62 + idx) * 0.012 -
        upper.rotation.x) *
      k;
    face.rotation.x += ((phone ? 0.61 : closed ? 0.43 : 0.03) - face.rotation.x) * k;
    face.rotation.z += ((faint ? -0.54 : closed ? 0.16 : 0) - face.rotation.z) * k;
    face.rotation.y = closed || phone ? 0 : Math.sin(idx * 2.6) * 0.26 + Math.sin(t * 0.65 + idx) * 0.043;
  });
  return <primitive object={model.group} />;
});
function figure(idx: number) {
  const { skin, shirt, trouser } = clothes(idx),
    body = torso(idx);
  const group = new T.Group(),
    legs: T.Group[] = [],
    arms: T.Group[] = [];
  const upper = body.finish(false, false);
  upper.position.y = 0.876;
  upper.add(head(idx));
  group.add(upper);
  for (const s of [-1, 1]) {
    const b = new Parts(),
      a = new Parts();
    b.rod([0, 0, 0], [0, -0.391, 0.038], 0.101, trouser, "solid", 10, 0.079);
    b.oval([0, -0.398, 0.037], [0.078, 0.082, 0.079], trouser);
    b.rod([0, -0.399, 0.038], [0, -0.754, 0], 0.08, trouser, "solid", 10, 0.06);
    boot(b, 0, -0.875, 0, dark);
    a.oval([0, 0, 0], [0.075, 0.078, 0.078], shirt);
    a.rod([0, 0, 0], [s * 0.023, -0.299, -0.041], 0.074, shirt, "solid", 10, 0.053);
    a.rod([s * 0.023, -0.299, -0.041], [s * 0.022, -0.54, 0.097], 0.05, skin, "solid", 10, 0.033);
    a.oval([s * 0.022, -0.568, 0.118], [0.041, 0.064, 0.037], skin);
    const leg = b.finish(false, false),
      arm = a.finish(false, false);
    leg.position.set(s * 0.1, 0.875, 0);
    arm.position.set(s * 0.21, 1.319, 0);
    group.add(leg, arm);
    legs.push(leg);
    arms.push(arm);
  }
  const shadow = new Parts();
  shadow.shadow(0, 0, 1.28, 1);
  group.add(shadow.finish(false, false));
  return { group, legs, arms, upper };
}
function Walker({
  id,
  x,
  z,
  end,
  still,
  dispatch,
}: {
  id: number;
  x: number;
  z: number;
  end?: number;
  still: boolean;
  dispatch?: DispatchAnimation;
}) {
  const model = useMemo(() => figure(id), [id]);
  useEffect(() => () => release(model.group), [model]);
  const path = useMemo(() => {
    if (!dispatch) return null;
    const { points, facing } = nurseRoute(dispatch.seatId, dispatch.kind !== "sleep_check");
    const lengths = points.map(([a, _, c], i) =>
      i ? Math.hypot(a - points[i - 1][0], c - points[i - 1][2]) : 0,
    );
    return { points, facing, lengths, total: lengths.reduce((a, b) => a + b, 0) };
  }, [dispatch]);
  useFrame(({ clock, camera }) => {
    const t = still ? 0 : clock.elapsedTime;
    const { group, arms, legs, upper } = model;
    const outside = z > 6;
    group.visible = outside ? camera.position.z > 6.2 : camera.position.y < 28 || camera.position.z < 54;
    if (!group.visible) return;
    let step = 0;
    if (path && dispatch) {
      const elapsed = (Date.now() - dispatch.startedAt) * 0.001;
      const { points, lengths, total } = path;
      const demo = dispatch.id === "hero";
      const arrival = lengths[1] + lengths[2] + lengths[3];
      const distanceAtTime = (demo ? elapsed % 12 : elapsed) * 1.89;
      const travel = Math.min(
        total,
        distanceAtTime <= arrival ? distanceAtTime : Math.max(arrival, distanceAtTime - 2.84),
      );
      let distance = still ? arrival : travel;
      let j = 1;
      while (j < points.length - 1 && distance > lengths[j]) {
        distance -= lengths[j];
        j++;
      }
      const a = points[j - 1],
        b = points[j],
        k = Math.min(1, distance / lengths[j]);
      group.position.set(a[0] + (b[0] - a[0]) * k, 0.016, a[2] + (b[2] - a[2]) * k);
      const assisting = still || travel === arrival;
      group.rotation.y = assisting ? path.facing : Math.atan2(b[0] - a[0], b[2] - a[2]);
      step = assisting || travel >= total ? 0 : Math.sin(travel * 4.5);
    } else {
      const f = end !== undefined ? (t * 0.11) % 2 : 0;
      group.position.set(x, 0, z + (end === undefined ? 0 : (end - z) * (f > 1 ? 2 - f : f)));
      group.rotation.y = end !== undefined ? (f > 1 ? 0 : pi) : outside ? -0.4 : Math.sin(t * 0.47) * 0.18;
      step = end !== undefined ? Math.sin(t * 5 + x) * 0.71 : 0;
    }
    upper.position.y = 0.876 + Math.abs(step) * 0.03;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      legs[i].rotation.x = step * 0.41 * s;
      arms[i].rotation.x = -step * 0.43 * s;
    }
  });
  return (
    <>
      <primitive object={model.group} />
      {path && dispatch?.seatId !== "A4" && <Line points={path.points} lineWidth={2} color="#13878d" />}
    </>
  );
}
export default function WardCharacters({
  heroDemoPhase = null,
  showAiDetection = false,
  reducedMotion = false,
}: {
  heroDemoPhase?: HeroDemoPhase;
  showAiDetection?: boolean;
  reducedMotion?: boolean;
}) {
  const seats = useWardStore((s) => s.seats),
    dispatches = useWardStore((s) => s.activeDispatches);
  const preview = heroDemoPhase === "dispatch" && !dispatches.length;
  const demo = useMemo<DispatchAnimation | null>(
    () =>
      preview ? { seatId: "A4", kind: "code_blue", startedAt: Date.now(), label: "Nurse", id: "hero" } : null,
    [preview],
  );
  return (
    <group>
      <Walker id={8} x={-3.13} z={-4.837} still={reducedMotion} />
      <Walker id={9} x={-8.97} z={12.03} end={8.99} still={reducedMotion} />
      <Walker id={8} x={2.3} z={7.15} still={reducedMotion} />
      <Walker id={9} x={-1.48} z={11.14} end={7.62} still={reducedMotion} />
      <Walker id={10} x={-2.19} z={10.45} end={7.49} still={reducedMotion} />
      {seats.map((s, i) =>
        s.status === "EMPTY" ? null : (
          <Patient
            key={s.id}
            seat={s}
            idx={i}
            hero={heroDemoPhase}
            mesh={showAiDetection}
            still={reducedMotion}
          />
        ),
      )}
      {dispatches.map((d) => (
        <Walker key={d.id} id={8} x={0} z={0} dispatch={d} still={reducedMotion} />
      ))}
      {demo && <Walker id={8} x={0} z={0} dispatch={demo} still={reducedMotion} />}
    </group>
  );
}
