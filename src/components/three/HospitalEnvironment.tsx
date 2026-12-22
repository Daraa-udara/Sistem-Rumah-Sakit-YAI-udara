"use client";
import { memo, useEffect, useMemo } from "react";
import * as T from "three";
import { useFrame } from "@react-three/fiber";
import {
  Parts,
  type V,
  white,
  steel,
  dark,
  frame,
  red,
  pi,
  floor,
  plant,
  random,
  paint,
  scatter,
  release,
  sign,
} from "./architecture";
import { createConcretePaverTexture, createAsphaltTexture } from "./proceduralTextures";

function vehicle(b: Parts, ambulance: boolean, color: string) {
  const glass = "#263843",
    length = ambulance ? 5.35 : 4.42,
    h = ambulance ? 2.29 : 1.65;
  const back = -length * 0.5,
    front = length * 0.5;
  b.soft([0, 0.69, 0], [2.05, 0.86, length], color, 0.18);
  b.soft([0, (h + 0.89) / 2, -0.48], [1.96, h - 0.89, length - 1], color, 0.19);
  b.box([0, (h + 1.03) / 2, front - 0.74], [1.73, h - 1.02, 0.065], glass, "solid", [
    -Math.atan(0.65 / (h - 1.02)),
    0,
    0,
  ]);
  for (const s of [-1, 1]) {
    b.rod([0.911 * s, 1.03, front - 0.37], [0.836 * s, h - 0.1, front - 1.02], 0.077, color);
    b.box([s * 0.978, (h + 1.09) * 0.5, -0.45], [0.055, h - 1.35, length - 1.68], glass);
    for (let i = 0; i < 3; i++)
      b.box(
        [s * 0.999, (h + 1.05) * 0.5, back + 0.34 + (i * (length - 1.73)) / 3],
        [0.055, h - 1.17, 0.082],
        color,
      );
    b.box([s * 0.998, 1.05, front - 1.85], [0.04, 0.07, 0.21], dark);
    b.box([s * 1.04, 1.24, front - 1.14], [0.24, 0.162, 0.22], dark);
    for (const z of [back + 0.86, front - 0.9]) {
      b.cyl([s * 0.93, 0.346, z], 0.369, 0.29, "#202023", "solid", 18, [0, 0, pi / 2]);
      b.cyl([s * 1.081, 0.346, z], 0.237, 0.022, "#c7c7c3", "metal", 16, [0, 0, pi / 2]);
      b.cyl([s * 1.099, 0.346, z], 0.089, 0.023, steel, "metal", 10, [0, 0, pi / 2]);
      for (let j = 0; j < 7; j++)
        b.cyl(
          [s * 1.096, 0.346 + 0.16 * Math.cos(j * 0.898), z + 0.16 * Math.sin(j * 0.898)],
          0.04,
          0.024,
          dark,
          "solid",
          6,
          [0, 0, pi / 2],
        );
    }
    b.box([s * 0.78, 0.84, front - 0.03], [0.41, 0.186, 0.121], "#f0eedb", "metal");
    b.box([s * 0.81, 0.82, back], [0.25, 0.32, 0.07], red);
    if (ambulance) {
      b.box([s * 1.029, 0.91, -0.43], [0.024, 0.095, length - 1.16], red);
      b.box([s * 1.029, 0.785, -0.43], [0.023, 0.068, length - 1.16], "#1455ac");
      for (let i = 0; i < 3; i++)
        b.box([s * 1.032, 1.52, -1.73], [0.03, 0.62, 0.14], "#2566c4", "lit", [(i * pi) / 3, 0, 0]);
    }
  }
  b.box([0, 0.75, front], [1.16, 0.44, 0.041], dark);
  for (const y of [0.66, 0.74, 0.82, 0.9])
    b.box([0, y, front + 0.031], [1.11, 0.022, 0.035], "#b5bac0", "metal");
  b.box([0, 0.38, front], [1.87, 0.126, 0.085], frame);
  b.box([0, 0.49, front + 0.062], [0.54, 0.141, 0.03], white);
  b.shadow(0, 0, 4, 7, 0.015);
  if (ambulance) {
    if (!b.materials.has("med")) b.texture("med", sign("AMBULANCE", "#ffffff", "#c81725", 512, 92, 1, 900));
    b.sheet([0, 1.15, front - 0.222], 1.54, 0.31, "med", floor);
    b.sheet([0, 1.006, front + 0.025], 1.34, 0.157, "med");
    for (const s of [-1, 1]) {
      b.sheet([s * 1.03, 0.586, -0.24], 1.41, 0.157, "med", [0, (s * pi) / 2, 0]);
      for (const z of [-0.46, 0.55]) b.box([s * 1.027, 0.767, z], [0.008, 0.816, 0.015], "#657582");
      b.box([s * 0.84, 0.74, front + 0.028], [0.199, 0.057, 0.053], "#ffae3c", "lit");
    }
    b.box([0, h + 0.055, front - 1.54], [1.26, 0.127, 0.3], white);
    for (const x of [-0.38, 0.38])
      b.soft([x, h + 0.148, front - 1.54], [0.55, 0.167, 0.33], "#ec1323", 0.069);
  }
  b.reset();
}
function crown() {
  const b = new Parts(),
    rand = random(36542);
  b.texture(
    "canopy",
    paint(256, 256, (c) => {
      for (let j = 0; j < 55; j++) {
        const a = rand() * 6.28,
          r = Math.sqrt(rand()) * 106;
        const x = 128 + Math.cos(a) * r,
          y = 128 + Math.sin(a) * r * 0.86;
        c.strokeStyle = "#40351f";
        c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(128, 194);
        c.lineTo(x, y);
        c.stroke();
        for (let k = 0; k < 88; k++) {
          const t = rand() * 6.28,
            w = rand() * 31;
          c.fillStyle = ["#284419", "#46601c", "#7a9125", "#9eb945", "#507e26", "#3d630e"][(rand() * 6) | 0];
          c.beginPath();
          c.ellipse(x + w * Math.cos(t), y + w * Math.sin(t), 1 + rand() * 3, 2 + rand() * 4.5, t, 0, pi * 2);
          c.fill();
        }
      }
    }),
    "cutout",
  );
  b.rod([0, 0, 0], [0.1, 3.9, 0], 0.25, "#65503c", "solid", 7, 0.105);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = 1 + rand() * 1.92,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      y = 7.6 - r + rand() * 0.77;
    b.rod([0, 2.5 + rand(), 0], [x, y, z], 0.132, "#604931", "solid", 5, 0.047);
    // Cross two leaf clusters per branch. Fewer overlapping alpha-tested fragments in the aerial view.
    for (let j = 0; j < 2; j++) {
      const w = 3 + rand() * 1.6;
      b.sheet(
        [x, y + j * 0.31, z],
        w,
        w * 0.78,
        "canopy",
        [j * 0.91 + rand() * 0.51, rand() * 6.28, rand() - 0.5],
        j === 0 ? "#8aa187" : "#c6daaa",
      );
    }
  }
  return b.finish(false, false);
}
function landscape(parent: T.Group) {
  const rand = random(59),
    trees: T.Matrix4[] = [],
    shrubs: T.Matrix4[] = [],
    palms: T.Matrix4[] = [];
  const transform = (x: number, z: number, scale: number) =>
    new T.Matrix4()
      .makeRotationY(rand() * 6.28)
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(x, -0.17, z);
  const shrub = new Parts();
  plant(shrub, 0, 0, 0, 1, 25);
  plant(shrub, 0.53, 0, 0.2, 0.84, 96, false, true);
  const palm = new Parts();
  palm.rod([0, 0, 0], [0.3, 5, 0], 0.17, "#795735", "solid", 9, 0.1);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      dx = Math.sin(a),
      dz = Math.cos(a),
      l = 2.2 + rand() * 1.48;
    const pts: V[] = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8,
        f = t * l,
        p: V = [0.3 + dx * f, 5 + Math.sin(t * 2.74) * 1.39 + t * (2.46 - l) * 1.7, dz * f];
      pts.push(p);
      if (j) palm.rod(pts[j - 1], p, 0.025, "#7f9534", "solid", 3);
      for (const s of [-1, 1]) {
        const w = Math.sin(pi * (t * 0.78 + 0.12)) * 0.52;
        const blade = new T.PlaneGeometry(1, 1),
          attr = blade.attributes.position;
        for (let k = 0; k < 4; k++) {
          const f = attr.getY(k) + 0.5,
            offset = attr.getX(k) * (0.26 - f * 0.21) + 0.31 * f;
          attr.setXYZ(k, s * dz * w * f + dx * offset, -0.31 * f, -s * dx * w * f + dz * offset);
        }
        blade.computeVertexNormals();
        palm.add(blade, p, j % 2 ? "#628b20" : "#87a329", undefined, undefined, "leaf");
      }
    }
  }
  for (let j = 0; j < 2; j++) {
    for (const s of [-1, 1])
      for (let i = 0; i < 12; i++) {
        const z = i * 4.5 - 17 + rand() * 3;
        if (s === 1 && z > 16 && z < 33) continue;
        trees.push(transform(s * (22.5 + j * 6 + rand() * 2.5), z, 0.75 + rand() * 0.71));
        if (j === 0 && i % 2 === 0) palms.push(transform(s * (19 + rand()), z, 0.9 + rand() * 0.53));
      }
    for (let i = 0; i < 12; i++)
      trees.push(transform(-25 + i * 4.5, -11 - j * 7 - rand() * 3, 1 + rand() * 0.81));
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 29; i++) shrubs.push(transform(s * (18.94 + rand()), i * 1.2 - 8, 1 + rand()));
    for (let i = 0; i < 13; i++) shrubs.push(transform(s * (6.6 + i * 0.66), 6.42, 0.7 + rand() * 0.76));
    for (let i = 0; i < 10; i++) shrubs.push(transform(s * (12 + i * 0.71), 21.5, 1.34 + rand() * 0.86));
    palms.push(transform(19.48 * s, 5.81, 0.91));
  }
  // Frame the near side of the street in tall viewports and the entrance approach.
  for (let i = 0; i < 12; i++) {
    const x = -27 + i * 5.2;
    if (x < -4 || x > 18) trees.push(transform(x, 37 + rand() * 2, 0.83 + rand() * 0.48));
    shrubs.push(transform(-14 + i * 2.56, 35.22, 1 + rand() * 0.61));
  }
  for (let i = 0; i < 55; i++) {
    const r = 3.36 + rand() * 0.7;
    const a = (i * 2 * pi) / 55;
    const t = transform(r * Math.cos(a), 20 + r * Math.sin(a), 0.68 + rand() * 0.51);
    t.elements[13] = 0.049;
    shrubs.push(t);
  }
  // Draw front trees first so the depth buffer rejects obscured leaves in the rows behind.
  trees.sort((a, b) => b.elements[14] - a.elements[14]);
  scatter(parent, crown(), trees);
  scatter(parent, palm.finish(false), palms);
  scatter(parent, shrub.finish(false), shrubs);
}
function forecourt() {
  const b = new Parts(),
    rand = random(301);
  const grass = paint(256, 256, (c) => {
    c.fillStyle = "#547527";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 13000; i++) {
      c.fillStyle = i % 2 ? "#b4bd626c" : "#374f1668";
      c.fillRect(rand() * 256, rand() * 256, 1, 3);
    }
  });
  grass.wrapS = grass.wrapT = T.RepeatWrapping;
  grass.repeat.set(22, 22);
  b.texture("lawn", grass, "matte");
  const asphalt = createAsphaltTexture(8, 6)!,
    pavers = createConcretePaverTexture(8, 3)!;
  b.texture("road", asphalt, "matte");
  b.texture("plaza", pavers, "matte");
  b.sheet([0, -0.22, 0], 220, 220, "lawn", floor);
  b.sheet([0, -0.115, 34.68], 160, 1.39, "plaza", floor, "#cebea9");
  b.box([0, -0.17, 34.02], [160, 0.14, 0.13], "#ecddcb");
  b.sheet([0, -0.16, 17.05], 38, 18.1, "road", floor, "#e9d8cd");
  b.sheet([0, -0.15, 30], 162, 8, "road", floor, "#e9d8cd");
  b.sheet([0, -0.095, 1], 30, 17, "plaza", floor, "#d8c9b7");
  b.sheet([0, -0.01, 8.7], 14.4, 5.6, "plaza", floor, "#e8ceae");
  b.box([0, -0.088, 11.48], [14.4, 0.14, 0.09], "#d1c4b2");
  for (let i = 0; i < 11; i++)
    b.sheet([3.91, -0.138, 11.88 + i * 0.497], 2.36, 0.29, "lit", floor, "#f1ece4");
  for (const s of [-1, 1]) {
    b.sheet([s * 19.54, -0.147, 9], 1.04, 34, "plaza", floor, "#f2d4bd");
    b.box([s * 18.98, -0.12, 17], [0.14, 0.14, 18], "#efddd1");
    b.box([s * 11, -0.118, 8.5], [7.83, 0.14, 0.12], "#efddd1");
    b.box([s * 10.61, -0.04, 6.89], [8.37, 0.25, 1.7], "#6e8522");
    for (let j = 0; j < 4; j++)
      b.sheet(
        [s * (s > 0 ? 12.25 + j * 0.61 : 14.8), -0.144, s > 0 ? 8.51 + j * 2.96 : 9 + j * 3.56],
        6.27,
        0.095,
        "lit",
        s > 0 ? [-pi / 2, 0, 0.49] : floor,
        "#ede7dc",
      );
    for (let j = 0; j < 2; j++)
      for (const x of [12, 17.88]) b.cyl([-x, 1.21, 9.24 + j * 10.12], 0.087, 2.88, steel, "metal");
  }
  for (let i = 0; i < 47; i++) b.box([-15.03, 2.68, 9 + i * 0.234], [6.52, 0.088, 0.13], "#b0ada3", "metal");
  b.box([-15, 2.61, 14.4], [6.6, 0.14, 11.1], "#b8b5ac");
  for (const radius of [5.34, 11.43, 8.44]) {
    const dashed = radius === 8.44,
      n = dashed ? 34 : 1;
    for (let i = 0; i < n; i++) {
      if (dashed && i === 6) continue;
      b.add(
        new T.RingGeometry(
          radius,
          radius + 0.089,
          dashed ? 5 : 128,
          1,
          (2 * pi * i) / n,
          ((dashed ? 0.49 : 1) * pi * 2) / n,
        ),
        [0, -0.135, 20],
        white,
        [1, 1, 1],
        floor,
      );
    }
  }
  for (let i = -20; i < 20; i++) b.box([i * 3.7, -0.136, 30], [1.92, 0.01, 0.08], "#f2d679");
  b.cyl([0, -0.099, 20], 5, 0.21, "#dac7a7", "solid", 80);
  b.cyl([0, 0.01, 20], 4.84, 0.074, "#749637", "solid", 80);
  for (let i = 0; i < 27; i++)
    b.shadow(3.66 * Math.cos((i * 2 * pi) / 27), 20 + 3.66 * Math.sin((i * 2 * pi) / 27), 2.54, 2.44, 0.053);
  for (let i = 0; i < 10; i++) {
    const x = 4.68 * Math.cos((i * pi) / 5),
      z = 20 + 4.68 * Math.sin((i * pi) / 5);
    b.cyl([x, 0.47, z], 0.069, 0.89, dark);
    b.cyl([x, 0.79, z], 0.074, 0.21, "#fff1be", "lit");
  }
  for (const [r, y, h] of [
    [2.72, 0.31, 0.47],
    [1.3, 0.91, 0.74],
    [0.54, 1.46, 0.39],
  ]) {
    b.cyl([0, y, 20], r, h, "#e2c49d", "stone", 64);
    b.ring([0, y + h / 2, 20], r - 0.06, 0.085, "#eedcc6");
    b.cyl([0, y + h / 2 + 0.009, 20], r - 0.14, 0.032, "#82a6a2", "water", 64);
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * pi) / 4;
    const path = new T.QuadraticBezierCurve3(
      new T.Vector3(Math.cos(a) * 1.1, 1.31, 20 + Math.sin(a) * 1.1),
      new T.Vector3(Math.cos(a) * 1.74, 2.68, 20 + Math.sin(a) * 1.74),
      new T.Vector3(Math.cos(a) * 2.26, 0.56, 20 + Math.sin(a) * 2.26),
    );
    b.add(new T.TubeGeometry(path, 14, 0.014, 4), [0, 0, 0], "#c2e2ec", [1, 1, 1], [0, 0, 0], "lit");
  }
  for (let i = 0; i < 56; i++) {
    const a = (i * pi) / 28;
    b.rod(
      [1.3 * Math.cos(a), 1.3, 20 + 1.3 * Math.sin(a)],
      [1.54 * Math.cos(a), 0.56, 20 + 1.54 * Math.sin(a)],
      0.008 + rand() * 0.009,
      "#d7edf7",
      "lit",
      4,
    );
  }
  // Mottled shade below the trees. Independent of the dynamic shadow budget.
  b.texture(
    "dapple",
    paint(512, 512, (c) => {
      for (let i = 0; i < 90; i++) {
        const a = rand() * 2 * pi,
          r = rand() * 185,
          x = 256 + r * Math.cos(a),
          y = 256 + r * Math.sin(a);
        c.fillStyle = "#15182639";
        for (let j = 0; j < 44; j++) {
          c.beginPath();
          c.ellipse(
            x + rand() * 64 - 32,
            y + rand() * 64 - 32,
            rand() * 12,
            rand() * 8,
            rand() * 6,
            0,
            pi * 2,
          );
          c.fill();
        }
      }
    }),
    "glaze",
  );
  for (const s of [-1, 1])
    for (const z of [10, 17, 25, 32]) b.sheet([s * (10 + rand() * 4), -0.122, z], 20, 18, "dapple", floor);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.shadow(s * (7.4 + i * 1.27), 7.7, 4, 3, -0.075);
  for (let i = 0; i < 32; i++) {
    const h = 6 + rand() * 12,
      x = rand() * 116 - 58,
      z = -38 - rand() * 18,
      w = 4 + rand() * 5;
    b.box([x, h / 2, z], [w, h, 6], "#d5dfe5");
    for (let j = 2; j < h; j += 1.1) b.box([x, j, z + 3], [w - 0.25, 0.65, 0.06], "#91a6b5");
  }
  const g = b.finish();
  const garden = new T.Group();
  landscape(garden);
  g.add(garden);
  const vehicles = new T.Group();
  g.add(vehicles);
  // Bake the six parked vehicles together. Only the passing car needs its own transform.
  const parked = new Parts();
  for (let j = 0; j < 3; j++) {
    vehicle(parked.at([12.55 + j * 0.61, -0.14, 9.99 + j * 2.96], -0.83), true, "#f1eee9");
    vehicle(parked.at([-14.7, -0.14, 10.67 + j * 3.54], 1.35), false, ["#d7d4cc", "#353b42", "#e6e1dc"][j]);
  }
  vehicles.add(parked.finish());
  const car = new Parts();
  vehicle(car, false, "#536777");
  const moving = car.finish(false);
  moving.position.set(-9, -0.14, 31.25);
  moving.rotation.y = pi / 2;
  vehicles.add(moving);
  const drops = new Parts();
  for (let i = 0; i < 60; i++) {
    const a = rand() * pi * 2,
      r = rand() * 0.32;
    drops.oval(
      [Math.cos(a) * r, 1.55 + rand() * (0.94 - r), Math.sin(a) * r],
      [0.029, 0.103, 0.029],
      "#eaf9ff",
      [0, 0, 0],
      "lit",
      true,
    );
  }
  const mist = drops.finish(false, false);
  mist.position.z = 20;
  vehicles.add(mist);
  return {
    g,
    vehicles,
    mist,
    moving,
    water: (g.getObjectByName("water") as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>).material.map,
  };
}
function HospitalEnvironment({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const { g, vehicles, mist, moving, water } = useMemo(forecourt, []);
  useEffect(() => () => release(g), [g]);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const inside = camera.position.z < 6.4 && camera.position.y < 3.56 && Math.abs(camera.position.x) < 6.5;
    vehicles.visible = !inside;
    if (reducedMotion || inside) return;
    moving.position.x = ((t * 2.25) % 94) - 47;
    mist.rotation.y = t * 2.2;
    mist.scale.y = 1 + Math.sin(t * 12) * 0.032;
    if (water) water.offset.x = t * 0.079;
  });
  return <primitive object={g} />;
}
export default memo(HospitalEnvironment);
