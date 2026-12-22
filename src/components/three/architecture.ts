import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  createContactShadowTexture,
  createSeatFabricTexture,
  createSandstoneTexture,
  createSolarPanelTexture,
  createOakWoodTexture,
  createFountainWaterTexture,
} from "./proceduralTextures";

export type V = [number, number, number];
export const pi = Math.PI,
  floor: V = [-pi / 2, 0, 0];
export const white = "#fffaf3",
  steel = "#888582",
  frame = "#31363b",
  dark = "#1b2026",
  red = "#be1a2a",
  teal = "#138889";
export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function sign(
  text: string,
  bg: string,
  ink = "#fff",
  width = 1024,
  height = 120,
  tracking = 5,
  weight = 700,
) {
  return paint(width, height, (c) => {
    if (bg) {
      c.fillStyle = bg;
      c.fillRect(0, 0, width, height);
      const g = c.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, "#ffffff16");
      g.addColorStop(1, "#00000021");
      c.fillStyle = g;
      c.fillRect(0, 0, width, height);
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.letterSpacing = tracking + "px";
    c.font = weight + " " + Math.round(height * 0.68) + "px Arial";
    c.fillStyle = ink;
    c.shadowColor = "#0007";
    c.shadowBlur = 4;
    c.shadowOffsetY = 3;
    c.fillText(text, width / 2, height * 0.55, width * 0.93);
  });
}
type Layer = { p: number[]; n: number[]; uv: number[]; c: number[]; i: number[] };
const cube = new T.BoxGeometry(),
  plane = new T.PlaneGeometry(),
  sphere = new T.SphereGeometry(1, 12, 9),
  bud = new T.SphereGeometry(1, 7, 5);
const cache = new Map<number, T.CylinderGeometry>();
const rgb = new T.Color(),
  v = new T.Vector3(),
  m = new T.Matrix4(),
  nm = new T.Matrix3(),
  q = new T.Quaternion(),
  up = new T.Vector3(0, 1, 0);
const zero: V = [0, 0, 0],
  unit: V = [1, 1, 1];
function material(kind: string) {
  const opts = { vertexColors: true };
  if (kind === "lit") return new T.MeshBasicMaterial(opts);
  if (kind === "shade")
    return new T.MeshBasicMaterial({
      ...opts,
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
  if (kind === "metal") return new T.MeshPhongMaterial({ ...opts, specular: 0xaaa59a, shininess: 34 });
  if (kind === "glass")
    return new T.MeshPhongMaterial({
      ...opts,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      specular: 0xddefff,
      shininess: 65,
      side: T.DoubleSide,
    });
  const maps: Record<string, () => T.Texture | undefined> = {
    fabric: createSeatFabricTexture,
    stone: () => createSandstoneTexture(1, 2),
    oak: () => createOakWoodTexture(2, 1),
    solar: createSolarPanelTexture,
    water: createFountainWaterTexture,
  };
  return new T.MeshLambertMaterial({
    ...opts,
    map: maps[kind]?.() ?? null,
    side: kind === "leaf" ? T.DoubleSide : T.FrontSide,
  });
}
// Indexed geometry in local coordinates. Batch by material, retaining separate groups for animated parts.
export class Parts {
  layers = new Map<string, Layer>();
  group = new T.Group();
  materials = new Map<string, T.Material>();
  transform = new T.Matrix4();
  at(pos: V, yaw = 0) {
    this.transform.makeRotationY(yaw).setPosition(...pos);
    return this;
  }
  reset() {
    this.transform.identity();
  }
  texture(name: string, t: T.Texture, mode: "lit" | "matte" | "cutout" | "glaze" = "lit") {
    if (mode === "cutout") t.anisotropy = 1;
    const opts = {
      map: t,
      vertexColors: true,
      alphaTest: mode === "cutout" ? 0.42 : 0,
      side: mode === "cutout" ? T.DoubleSide : T.FrontSide,
    };
    this.materials.set(
      name,
      mode === "matte"
        ? new T.MeshLambertMaterial(opts)
        : new T.MeshBasicMaterial({
            ...opts,
            transparent: mode === "glaze" || mode === "lit",
            depthWrite: mode !== "glaze",
            alphaTest: mode === "lit" ? 0.08 : opts.alphaTest,
          }),
    );
    return name;
  }
  add(
    geo: T.BufferGeometry,
    pos: V,
    color: string,
    size: V = unit,
    rot: V | T.Quaternion = zero,
    kind: string = "solid",
  ) {
    let a = this.layers.get(kind);
    if (!a) {
      a = { p: [], n: [], uv: [], c: [], i: [] };
      this.layers.set(kind, a);
    }
    const idx = a.p.length / 3,
      { position, normal, uv } = geo.attributes;
    if (rot instanceof T.Quaternion) q.copy(rot);
    else q.setFromEuler(new T.Euler(...rot));
    m.compose(v.set(...pos), q, new T.Vector3(...size)).premultiply(this.transform);
    nm.getNormalMatrix(m);
    rgb.set(color);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      a.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nm);
      a.n.push(v.x, v.y, v.z);
      a.uv.push(uv?.getX(i) ?? 0, uv?.getY(i) ?? 0);
      const light = geo === cube && position.getY(i) < 0 && kind === "solid" ? 0.87 : 1;
      a.c.push(rgb.r * light, rgb.g * light, rgb.b * light);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) a.i.push(idx + geo.index.getX(i));
    else for (let i = 0; i < position.count; i++) a.i.push(idx + i);
  }
  box(pos: V, size: V, color: string, kind: string = "solid", rot: V = zero) {
    this.add(cube, pos, color, size, rot, kind);
  }
  soft(pos: V, size: V, color: string, r = 0.04, kind: string = "solid", rot: V = zero) {
    this.add(new RoundedBoxGeometry(...size, 1, r), pos, color, unit, rot, kind);
  }
  sheet(pos: V, w: number, h: number, kind: string, rot: V = zero, tint = "#ffffff") {
    this.add(plane, pos, tint, [w, h, 1], rot, kind);
  }
  oval(pos: V, size: V, color: string, rot: V = zero, kind: string = "solid", low = false) {
    this.add(low ? bud : sphere, pos, color, size, rot, kind);
  }
  cyl(pos: V, r: number, h: number, color: string, kind: string = "solid", seg = 16, rot: V = zero) {
    let g = cache.get(seg);
    if (!g) {
      g = new T.CylinderGeometry(1, 1, 1, seg);
      cache.set(seg, g);
    }
    this.add(g, pos, color, [r, h, r], rot, kind);
  }
  rod(p: V, end: V, r: number, color: string, kind: string = "solid", seg = 7, r2 = r) {
    const d = new T.Vector3(...end).sub(new T.Vector3(...p));
    const len = d.length();
    const rot = new T.Quaternion().setFromUnitVectors(up, d.normalize());
    const geo = (r === r2 && cache.get(seg)) || new T.CylinderGeometry(r2 / r, 1, 1, seg);
    if (r === r2) cache.set(seg, geo);
    this.add(
      geo,
      [(p[0] + end[0]) / 2, (p[1] + end[1]) / 2, (p[2] + end[2]) / 2],
      color,
      [r, len, r],
      rot,
      kind,
    );
  }
  ring(pos: V, r: number, t: number, color: string, kind: string = "solid", rot: V = floor) {
    this.add(new T.TorusGeometry(r, t, 6, 40), pos, color, unit, rot, kind);
  }
  shadow(x: number, z: number, w: number, d: number, y = 0.009) {
    this.sheet([x, y, z], w, d, "shade", floor);
  }
  finish(cast = true, receive = true) {
    for (const [key, a] of this.layers) {
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(a.p, 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(a.n, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(a.uv, 2));
      geo.setAttribute("color", new T.Float32BufferAttribute(a.c, 3));
      geo.setIndex(a.i);
      const mat = this.materials.get(key) ?? material(key);
      const mesh = new T.Mesh(geo, mat);
      mesh.name = key;
      mesh.castShadow = cast && !mat.transparent && key !== "lit";
      mesh.receiveShadow = receive;
      this.group.add(mesh);
    }
    this.layers.clear();
    return this.group;
  }
}
// Shared resources on cloned cars, trees and people are released only once per scene.
export function release(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      resources.add(o.geometry);
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
      if (o instanceof T.InstancedMesh) o.dispose();
    }
  });
  resources.forEach((r) => r.dispose());
}
export function scatter(parent: T.Group, model: T.Group, transforms: T.Matrix4[]) {
  for (const part of model.children) {
    if (!(part instanceof T.Mesh)) continue;
    const mesh = new T.InstancedMesh(part.geometry, part.material, transforms.length);
    transforms.forEach((t, i) => mesh.setMatrixAt(i, t));
    mesh.castShadow = part.castShadow;
    mesh.receiveShadow = part.receiveShadow;
    parent.add(mesh);
  }
}
export function plant(
  b: Parts,
  x: number,
  y: number,
  z: number,
  h: number,
  seed: number,
  pot = false,
  bloom = false,
) {
  const rand = random(seed + 29);
  if (pot) {
    b.rod([x, y, z], [x, y + h * 0.32, z], h * 0.118, "#d9c7af", "solid", 20, h * 0.15);
    b.cyl([x, y + h * 0.32, z], h * 0.14, 0.02, "#49352b");
    b.shadow(x, z, h * 0.72, h * 0.72, y + 0.009);
    y += h * 0.32;
    h *= 0.68;
  }
  for (let i = 0; i < (pot ? 17 : 10); i++) {
    const angle = i * 2.4 + seed,
      spread = 0.12 + rand() * 0.45,
      len = 1.03 - spread + rand() * 0.22;
    const col =
      bloom && i % 3 === 0 ? "#c03928" : ["#2b4317", "#62932a", "#acc34a", "#12461e", "#4a7823"][i % 5];
    const g = new T.PlaneGeometry(1, 1, 2, pot ? 5 : 3),
      p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const t = p.getY(j) + 0.5;
      p.setXYZ(
        j,
        p.getX(j) * h * (pot ? 0.29 : 0.245) * Math.pow(Math.sin(t * pi), 0.65),
        h * len * (t - t * t * t * spread * 0.99),
        h * (spread * t * t - 0.085 * Math.abs(p.getX(j)) * Math.sin(t * pi)),
      );
    }
    g.computeVertexNormals();
    b.add(g, [x, y, z], col, unit, [0, angle, 0], "leaf");
  }
}
