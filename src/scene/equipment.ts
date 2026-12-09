import * as THREE from 'three';
import type { MaterialBank } from './materials';
import { stdMat } from './materials';
import type { ProceduralTextureBank } from './textures';
import type { EquipmentInfo } from './types';

const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

export interface FlowSegment {
  ax: number;
  ay: number;
  az: number;
  dx: number;
  dy: number;
  dz: number;
  u0: number;
  u1: number;
}

export interface FlowRecord {
  segs: FlowSegment[];
  len: number;
  n: number;
  pos: Float32Array;
  geo: THREE.BufferGeometry;
  v: number;
  pts: THREE.Points;
  off: number;
  muted?: boolean;
}

export interface SceneBuildContext {
  plant: THREE.Group;
  pipeGroup: THREE.Group;
  shells: THREE.Material[];
  flows: FlowRecord[];
  anim: Array<(t: number, dt: number) => void>;
  pickables: THREE.Object3D[];
  registry: Record<string, THREE.Object3D>;
  register: (
    g: THREE.Object3D,
    tag: string,
    name: string,
    status: EquipmentInfo['status'],
    rows?: [string, string][],
    note?: string
  ) => THREE.Object3D;
  addLabel: (
    text: string,
    x: number,
    y: number,
    z: number,
    cls?: string,
    key?: string,
    color?: string
  ) => void;
  mats: MaterialBank;
  tex: ProceduralTextureBank;
  pvState: { on: boolean; n: number; kwp: number; kw: number };
}

export function placeMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  shadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

export function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  shadow = true
): THREE.Mesh {
  return placeMesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, shadow);
}

export function makeCyl(
  rt: number,
  rb: number,
  h: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 36,
  open = false,
  shadow = true
): THREE.Mesh {
  return placeMesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat, x, y, z, shadow);
}

export function boxUV(w: number, h: number, d: number, tileSize: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const u = g.attributes.uv;
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      u.setXY(i, (u.getX(i) * dims[f][0]) / tileSize, (u.getY(i) * dims[f][1]) / tileSize);
    }
  }
  return g;
}

export function addContactShadow(
  parent: THREE.Object3D,
  tex: ProceduralTextureBank,
  x: number,
  z: number,
  radius: number,
  opacity = 0.42
) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.162, z);
  m.renderOrder = 2;
  parent.add(m);
}

export function buildRailing(
  mats: MaterialBank,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  h: number,
  skipSides?: number[]
): THREE.Group {
  const g = new THREE.Group();
  const pts: [number, number][] = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
    [x0, z0],
  ];
  for (let i = 0; i < 4; i++) {
    if (skipSides && skipSides.includes(i)) continue;
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 1.5));
    for (let k = 0; k <= n; k++) {
      g.add(makeBox(0.07, h, 0.07, mats.yellow, a[0] + (dx * k) / n, y + h / 2, a[1] + (dz * k) / n, false));
    }
    [h, h * 0.52].forEach((hh) => {
      g.add(
        makeBox(
          Math.abs(dx) || 0.055,
          0.055,
          Math.abs(dz) || 0.055,
          mats.yellow,
          (a[0] + b[0]) / 2,
          y + hh,
          (a[1] + b[1]) / 2,
          false
        )
      );
    });
    // Kickplate
    g.add(
      makeBox(
        Math.abs(dx) || 0.03,
        0.12,
        Math.abs(dz) || 0.03,
        mats.yellow,
        (a[0] + b[0]) / 2,
        y + 0.06,
        (a[1] + b[1]) / 2,
        false
      )
    );
  }
  return g;
}

export interface TankNozzleSpec {
  sizeIn: number;
  y: number;
  deg: number;
  proj?: number;
  blind?: boolean;
  color?: number;
  vertical?: 'up' | 'down';
  offsetR?: number;
  angledY?: number;
  gooseneck?: boolean;
  flameArrester?: boolean;
  valve?: boolean;
}

export interface TankManwaySpec {
  sizeIn: 30 | 20 | 18;
  y?: number;
  deg: number;
  offsetFrac?: number;
}

export interface TankOptions {
  r: number;
  h: number;
  cone?: number;
  leg?: number;
  level?: number;
  liq?: number;
  water?: boolean;
  contact?: boolean;
  ss?: boolean;
  labelTag?: string;
  skipAgitator?: boolean;
  // Rev P2 mechanical & structural options
  topHeadType?: 'cone' | 'fnd' | 'ellipsoidal' | 'loose' | 'flat';
  bottomHeadType?: 'flat' | 'cone' | 'ellipsoidal';
  headDepth?: number;
  roofSlope?: number;
  roofRise?: number;
  plinthH?: number;
  plinthRecess?: boolean;
  ringWall?: boolean;
  legCount?: number;
  legToc?: number;
  legStartDeg?: number;
  ringGirder?: boolean;
  legsOnShell?: boolean;
  noLegs?: boolean;
  toroidalKnuckle?: boolean;
  skipShellManway?: boolean;
  skipSightWindow?: boolean;
  skipLevelGauge?: boolean;
  skipDefaultVent?: boolean;
  noLadder?: boolean;
  noRoofHandrail?: boolean;
  noRoofGratings?: boolean;
  toeBoard?: boolean;
  ladderDeg?: number;
  shellManway?: TankManwaySpec;
  roofManway?: TankManwaySpec;
  skipConeWater?: boolean;
  nozzles?: TankNozzleSpec[];
  cutawayTopCover?: boolean;
}

export function compassXZ(deg: number, radius: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [Math.sin(rad) * radius, -Math.cos(rad) * radius];
}

export function addManwayDavit(
  mats: MaterialBank,
  parent: THREE.Object3D,
  opts: {
    sizeIn: 30 | 20 | 18;
    mode: 'shell' | 'roof';
    r: number;
    y: number;
    deg: number;
    offsetFrac?: number;
    roofRise?: number;
    headDepth?: number;
    topHeadType?: string;
  }
) {
  const mwR = (opts.sizeIn * 0.0254) / 2;
  const g = new THREE.Group();
  if (opts.mode === 'shell') {
    const [nx, nz] = compassXZ(opts.deg, opts.r);
    g.position.set(nx, opts.y, nz);
    g.rotation.y = Math.atan2(nx, nz);
    // Reinforcing pad + neck + flange + bolted hinged cover
    const pad = makeCyl(mwR + 0.11, mwR + 0.11, 0.03, mats.steelDark, 0, 0, 0.01, 20, false, false);
    pad.rotation.x = Math.PI / 2;
    const neck = makeCyl(mwR, mwR, 0.26, mats.steelDark, 0, 0, 0.13, 20, false, false);
    neck.rotation.x = Math.PI / 2;
    const fl = makeCyl(mwR + 0.06, mwR + 0.06, 0.045, mats.steelSS, 0, 0, 0.25, 20, false, false);
    fl.rotation.x = Math.PI / 2;
    const cov = makeCyl(mwR + 0.055, mwR + 0.055, 0.035, mats.steelDark, 0, 0, 0.285, 20, false, false);
    cov.rotation.x = Math.PI / 2;
    // Hinge on left + Davit base & swinging arm on right
    const hinge = makeBox(0.14, 0.18, 0.09, mats.safetyY, -(mwR + 0.04), 0, 0.27, false);
    const davitBase = makeCyl(0.04, 0.045, 0.34, mats.steelDark, mwR + 0.09, 0.1, 0.18, 10, false, false);
    const davitPost = makeCyl(0.03, 0.03, 0.56, mats.safetyY, mwR + 0.09, 0.35, 0.18, 10, false, false);
    const davitArm = makeBox(mwR + 0.16, 0.045, 0.045, mats.safetyY, 0.05, 0.62, 0.23, false);
    g.add(pad, neck, fl, cov, hinge, davitBase, davitPost, davitArm);
  } else {
    const frac = opts.offsetFrac ?? 0.55;
    const radPos = opts.r * frac;
    const [nx, nz] = compassXZ(opts.deg, radPos);
    let yLocal = opts.y;
    if (opts.topHeadType === 'cone' && opts.roofRise) {
      yLocal = opts.y + opts.roofRise * (1 - frac);
    } else if ((opts.topHeadType === 'fnd' || opts.topHeadType === 'ellipsoidal') && opts.headDepth) {
      yLocal = opts.y + opts.headDepth * Math.sqrt(Math.max(0, 1 - frac * frac));
    }
    g.position.set(nx, yLocal, nz);
    g.add(
      makeCyl(mwR + 0.1, mwR + 0.1, 0.03, mats.steelDark, 0, 0.02, 0, 20, false, false),
      makeCyl(mwR, mwR, 0.34, mats.steelDark, 0, 0.18, 0, 20, false, false),
      makeCyl(mwR + 0.06, mwR + 0.06, 0.045, mats.steelSS, 0, 0.35, 0, 20, false, false),
      makeCyl(mwR + 0.055, mwR + 0.055, 0.035, mats.steelDark, 0, 0.39, 0, 20, false, false),
      makeBox(0.14, 0.08, 0.14, mats.safetyY, -(mwR + 0.03), 0.38, 0, false),
      // Davit base + post + arm for vertical entry / rescue
      makeCyl(0.042, 0.048, 0.36, mats.steelDark, mwR + 0.09, 0.18, 0, 10, false, false),
      makeCyl(0.03, 0.03, 0.65, mats.safetyY, mwR + 0.09, 0.55, 0, 10, false, false),
      makeBox(mwR + 0.18, 0.045, 0.045, mats.safetyY, 0.04, 0.87, 0, false)
    );
  }
  parent.add(g);
  return g;
}

export function addVesselNozzle(
  mats: MaterialBank,
  parent: THREE.Object3D,
  spec: TankNozzleSpec,
  rWall: number
) {
  const nR = Math.max(0.032, (spec.sizeIn * 0.0254) / 2);
  const proj = spec.proj ?? 0.24;
  const neckMat = spec.color ? stdMat(spec.color, { roughness: 0.4, metalness: 0.3 }) : mats.steelSS;
  const g = new THREE.Group();

  if (spec.vertical) {
    const off = spec.offsetR ?? 0;
    const [nx, nz] = compassXZ(spec.deg, off);
    const sgn = spec.vertical === 'up' ? 1 : -1;
    g.position.set(nx, spec.y, nz);
    g.add(makeCyl(nR, nR, proj, neckMat, 0, (sgn * proj) / 2, 0, 12, false, false));
    g.add(makeCyl(nR + 0.04, nR + 0.04, 0.035, mats.steelDark, 0, sgn * proj, 0, 12, false, false));
    if (spec.blind) {
      g.add(makeCyl(nR + 0.04, nR + 0.04, 0.028, mats.steelSS, 0, sgn * (proj + 0.03), 0, 12, false, false));
    }
    if (spec.gooseneck) {
      g.add(
        makeCyl(nR, nR, 0.32, neckMat, 0, proj + 0.16, 0, 12, false, false),
        makeCyl(nR * 1.35, nR, 0.14, mats.steelDark, nR * 0.65, proj + 0.3, 0, 12, false, false)
      );
    }
    if (spec.flameArrester) {
      g.add(makeCyl(nR * 1.45, nR * 1.45, 0.24, mats.safetyY, 0, proj + 0.14, 0, 14, false, false));
    }
  } else {
    const [nx, nz] = compassXZ(spec.deg, rWall);
    g.position.set(nx, spec.y, nz);
    g.rotation.y = Math.atan2(nx, nz);
    if (spec.angledY) g.rotation.x = spec.angledY;
    g.add(
      makeCyl(nR, nR, proj, neckMat, 0, 0, proj / 2, 12, false, false),
      makeCyl(nR + 0.038, nR + 0.038, 0.035, mats.steelDark, 0, 0, proj, 12, false, false)
    );
    g.children[0].rotation.x = Math.PI / 2;
    g.children[1].rotation.x = Math.PI / 2;
    if (spec.blind) {
      const bl = makeCyl(nR + 0.038, nR + 0.038, 0.028, mats.steelSS, 0, 0, proj + 0.03, 12, false, false);
      bl.rotation.x = Math.PI / 2;
      g.add(bl);
    }
    if (spec.valve) {
      const hw = placeMesh(new THREE.TorusGeometry(Math.max(0.08, nR * 1.3), 0.018, 6, 12), stdMat(0xc62828), 0, nR + 0.12, proj * 0.72, false);
      g.add(hw);
    }
  }
  parent.add(g);
  return g;
}

export function buildCagedLadder(
  mats: MaterialBank,
  r: number,
  yBottom: number,
  yTop: number,
  deg: number,
  withRestLanding = true
): THREE.Group {
  const ladG = new THREE.Group();
  const totalH = Math.max(1.2, yTop - yBottom);
  const [lx, lz] = compassXZ(deg, r + 0.26);
  ladG.position.set(lx, yBottom, lz);
  ladG.rotation.y = Math.atan2(lx, lz);

  const railH = totalH + 1.05;
  ladG.add(
    makeBox(0.045, railH, 0.045, mats.steelDark, -0.19, railH / 2, 0, false),
    makeBox(0.045, railH, 0.045, mats.steelDark, 0.19, railH / 2, 0, false)
  );
  const numRungs = Math.floor(totalH / 0.32) + 2;
  for (let i = 0; i < numRungs; i++) {
    ladG.add(makeBox(0.38, 0.03, 0.04, mats.steelDark, 0, 0.28 + i * 0.32, 0, false));
  }
  // Cage hoops starting at 2.1 m above grade
  for (let cy = 2.2; cy < totalH + 0.9; cy += 1.05) {
    const hoop = placeMesh(new THREE.TorusGeometry(0.4, 0.025, 5, 14), mats.steelDark, 0, cy, 0.18, false);
    hoop.rotation.x = Math.PI / 2;
    ladG.add(hoop);
  }
  // Mid rest landing where climb exceeds ~6 m per ISO 14122-4 / DS-001 §1.8
  if (withRestLanding && totalH > 6.0) {
    const midY = totalH * 0.52;
    ladG.add(makeBox(0.95, 0.08, 0.85, mats.steelDark, 0.35, midY, 0.12, false));
    ladG.add(buildRailing(mats, -0.1, -0.28, 0.82, 0.52, midY + 0.04, 1.0));
  }
  return ladG;
}

export function buildTank(ctx: SceneBuildContext, x: number, z: number, o: TankOptions): THREE.Group {
  const { mats, tex, shells, anim, plant } = ctx;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const r = o.r;
  const h = o.h;
  const cone = o.cone || 0;
  const leg = o.leg || 0;
  const y0 = leg + cone;

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: o.ss ? 0xf1f3ee : 0xf4f4ef,
    map: tex.tankCladdingColor,
    bumpMap: tex.tankCladdingBump,
    bumpScale: 0.015,
    roughness: o.ss ? 0.26 : 0.34,
    metalness: o.ss ? 0.28 : 0.14,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.65,
  });
  shells.push(shellMat);

  // 1. Primary cylindrical shell
  g.add(makeCyl(r, r, h, shellMat, 0, y0 + h / 2, 0, 40, true));

  // 2. Bottom cone, bottom 2:1 ellipsoidal head, ring wall w/ 1:50 sloped sand pad, or concrete plinth
  if (o.bottomHeadType === 'ellipsoidal') {
    const hd = o.headDepth ?? r * 0.5;
    const botCap = placeMesh(
      new THREE.SphereGeometry(r, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      shellMat,
      0,
      y0,
      0,
      true
    );
    botCap.scale.set(1, -(hd / r), 1);
    g.add(botCap);
  } else if (cone > 0) {
    g.add(makeCyl(r, 0.22, cone, shellMat, 0, leg + cone / 2, 0, 40, true));
    if (o.toroidalKnuckle) {
      const knuckle = placeMesh(new THREE.TorusGeometry(r, 0.12, 10, 40), shellMat, 0, y0, 0, false);
      knuckle.rotation.x = Math.PI / 2;
      g.add(knuckle);
    } else {
      [0.32, 0.68].forEach((f) => {
        const tr = placeMesh(new THREE.TorusGeometry(r * (1 - f * 0.65) + 0.04, 0.055, 6, 32), mats.steelDark, 0, leg + cone * f, 0, false);
        tr.rotation.x = Math.PI / 2;
        g.add(tr);
      });
    }
  } else if (o.ringWall) {
    const rwH = o.plinthH ?? 0.5;
    // Outer concrete ring wall + compacted fill & 1:50 sloped sand pad + sump recess at 0 deg (North -Z)
    g.add(
      makeCyl(r + 0.28, r + 0.34, rwH, mats.pitConcrete, 0, rwH / 2, 0, 40, true),
      makeCyl(r + 0.02, r + 0.02, rwH - 0.04, mats.soil, 0, (rwH - 0.04) / 2, 0, 36)
    );
    const botPlate = makeCyl(r + 0.02, r + 0.02, 0.05, mats.steelDark, 0, rwH + 0.03, 0, 36);
    botPlate.rotation.x = 0.02; // 1:50 single bottom slope falling toward North (0 deg, -Z) sump
    g.add(botPlate);
    // Sump recess & N6 sleeve on North (0 deg) rim
    g.add(makeBox(0.75, 0.28, 0.75, mats.steelDark, 0, rwH - 0.14, -r + 0.42));
  } else {
    const pH = o.plinthH ?? 0.26;
    const pR = r + (o.plinthRecess ? 0.52 : 0.28);
    g.add(makeCyl(pR, pR + 0.06, pH, mats.concrete, 0, pH / 2, 0, 36));
    const bt = placeMesh(new THREE.CircleGeometry(r, 36), mats.steelDark, 0, y0 + 0.02, 0, false);
    bt.rotation.x = -Math.PI / 2;
    g.add(bt);
  }

  // 3. Top head / roof (1:4 cone, F&D / 2:1 ellipsoidal, loose unsealed cover, or flat)
  const headDepth = o.headDepth ?? r * 0.5;
  const roofRise = o.roofRise ?? (o.roofSlope ? r * o.roofSlope : Math.min(0.875, r * 0.25));
  if (o.topHeadType === 'fnd' || o.topHeadType === 'ellipsoidal') {
    const topCap = placeMesh(
      new THREE.SphereGeometry(r, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      shellMat,
      0,
      y0 + h,
      0,
      true
    );
    topCap.scale.set(1, headDepth / r, 1);
    g.add(topCap);
  } else if (o.topHeadType === 'loose') {
    // Top stiffening angle + 2 mm loose unsealed cover (TK-302)
    const rimAng = placeMesh(new THREE.TorusGeometry(r + 0.02, 0.03, 6, 32), mats.steelSS, 0, y0 + h, 0, false);
    rimAng.rotation.x = Math.PI / 2;
    const looseCov = makeCyl(r + 0.05, r + 0.05, 0.025, shellMat, 0, y0 + h + 0.025, 0, 32);
    g.add(rimAng, looseCov);
    if (o.cutawayTopCover) g.userData.looseCover = looseCov;
  } else if (o.topHeadType !== 'flat') {
    g.add(makeCyl(0.18, r + 0.05, roofRise, shellMat, 0, y0 + h + roofRise / 2, 0, 40));
  }

  if (!o.skipDefaultVent) {
    const vY = o.topHeadType === 'fnd' || o.topHeadType === 'ellipsoidal' ? y0 + h + headDepth : y0 + h + roofRise;
    g.add(makeCyl(0.12, 0.14, 0.52, mats.steelSS, r * 0.35, vY + 0.12, -r * 0.18, 12, false, false));
    g.add(makeCyl(0.2, 0.2, 0.12, mats.steelDark, r * 0.35, vY + 0.4, -r * 0.18, 12, false, false));
  }

  // 4. Circumferential structural stiffener rings (+ ring girder at cone/shell junction if requested)
  [0.2, 0.45, 0.7, 0.98].forEach((f) => {
    const ring = placeMesh(new THREE.TorusGeometry(r + 0.03, 0.042, 6, 36), mats.steelDark, 0, y0 + h * f, 0, false);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  });
  if (o.ringGirder) {
    const girder = placeMesh(new THREE.TorusGeometry(r + 0.16, 0.11, 8, 40), mats.steelDark, 0, y0, 0, false);
    girder.rotation.x = Math.PI / 2;
    g.add(girder);
    const girderWeb = makeCyl(r + 0.22, r + 0.22, 0.22, mats.steelDark, 0, y0, 0, 40, true, false);
    g.add(girderWeb);
  }

  // 5. External agitator drive assembly (omitted for static vessels)
  if (!o.skipAgitator) {
    const drive = new THREE.Group();
    drive.position.set(0, y0 + h + roofRise, 0);
    drive.add(makeBox(1.15, 0.12, 1.15, mats.steelDark, 0, 0, 0));
    drive.add(makeBox(0.82, 0.56, 0.7, mats.steelDark, 0, 0.34, 0));
    const motorBody = makeCyl(0.32, 0.32, 1.08, mats.blueMotor, 0.56, 0.56, 0, 20);
    motorBody.rotation.z = Math.PI / 2;
    drive.add(motorBody);
    drive.add(makeBox(0.34, 0.22, 0.34, mats.blueMotor, 1.02, 0.9, 0));
    for (let fi = 0; fi < 7; fi++) {
      drive.add(makeBox(0.04, 0.52, 0.04, mats.steelDark, 0.2 + fi * 0.1, 0.56, 0.34, false));
    }
    const coupling = new THREE.Group();
    coupling.position.set(0, 0.56, 0);
    coupling.add(makeCyl(0.18, 0.18, 0.28, mats.yellow, 0, 0, 0, 10, false, false));
    for (let ci = 0; ci < 4; ci++) {
      const ca = (ci * Math.PI) / 2;
      coupling.add(makeBox(0.06, 0.06, 0.24, mats.steelDark, Math.cos(ca) * 0.2, 0, Math.sin(ca) * 0.2, false));
    }
    drive.add(coupling);
    drive.add(makeCyl(0.08, 0.08, 0.55, mats.steelDark, 0, -0.15, 0, 10, false, false));
    drive.add(
      placeMesh(
        new THREE.SphereGeometry(0.08, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x22cc44, emissive: 0x16a34a, emissiveIntensity: 0.9 }),
        0.4,
        0.95,
        0.35,
        false
      )
    );
    g.add(drive);
    anim.push((_t, dt) => {
      coupling.rotation.y += dt * 4.5;
    });
  }

  // 6. Sight-glass inspection port + external magnetic level indicator
  if (!o.skipSightWindow) {
    const winAng = Math.PI * 1.1;
    const winX = Math.sin(winAng) * r * 1.01;
    const winZ = Math.cos(winAng) * r * 1.01;
    const win = placeMesh(new THREE.PlaneGeometry(0.85, 1.05), mats.glass, winX, y0 + h * 0.46, winZ, false);
    win.lookAt(0, y0 + h * 0.46, 0);
    g.add(win);
    const wFrame = placeMesh(new THREE.TorusGeometry(0.55, 0.045, 6, 18), mats.steelDark, winX * 1.015, y0 + h * 0.46, winZ * 1.015, false);
    wFrame.lookAt(0, y0 + h * 0.46, 0);
    g.add(wFrame);
  }

  if (!o.skipLevelGauge) {
    const lgX = r + 0.22;
    g.add(makeCyl(0.042, 0.042, h * 0.72, mats.steelSS, lgX, y0 + h * 0.5, 0, 8, false, false));
    g.add(makeBox(0.24, 0.05, 0.05, mats.steelDark, r + 0.1, y0 + h * 0.16, 0, false));
    g.add(makeBox(0.24, 0.05, 0.05, mats.steelDark, r + 0.1, y0 + h * 0.84, 0, false));
  }

  // 7. Structural I-beam / pipe legs + concrete pedestals + cross-bracing
  if (leg > 0 && !o.noLegs) {
    const nLegs = o.legCount ?? 4;
    const startDeg = o.legStartDeg ?? 45;
    const toc = o.legToc ?? 0.18;
    const lr = o.legsOnShell ? r + 0.06 : o.ringGirder ? r + 0.12 : r * 0.82;
    const legTopY = o.legsOnShell ? y0 + 0.35 : o.ringGirder ? y0 - 0.08 : leg + cone * 0.42;
    const legH = Math.max(0.2, legTopY - toc);
    const legPos: [number, number][] = [];

    for (let i = 0; i < nLegs; i++) {
      const deg = startDeg + (i * 360) / nLegs;
      const [lx, lz] = compassXZ(deg, lr);
      legPos.push([lx, lz]);
      const colW = nLegs >= 8 ? 0.24 : 0.22;
      g.add(makeBox(colW, legH, colW, mats.steelDark, lx, toc + legH / 2, lz));
      if (toc > 0.05) {
        g.add(makeBox(0.54, toc, 0.54, mats.concrete, lx, toc / 2, lz, false));
      }
      g.add(makeBox(0.42, 0.05, 0.42, mats.steelDark, lx, toc + 0.025, lz, false));
      for (let b = 0; b < 4; b++) {
        const ba = (b * Math.PI) / 2 + Math.PI / 4;
        g.add(makeCyl(0.02, 0.02, 0.11, mats.steelSS, lx + Math.cos(ba) * 0.15, toc + 0.07, lz + Math.sin(ba) * 0.15, 6, false, false));
      }
    }
    // Cross-bracing rods between adjacent legs for elevated 8-leg settling tanks
    if (o.ringGirder && legPos.length >= 4) {
      const braceY = toc + legH * 0.52;
      for (let i = 0; i < legPos.length; i++) {
        const a = legPos[i];
        const b = legPos[(i + 1) % legPos.length];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const mx = (a[0] + b[0]) / 2;
        const mz = (a[1] + b[1]) / 2;
        const bar = makeCyl(0.032, 0.032, len, mats.steelDark, mx, braceY, mz, 6, false, false);
        bar.lookAt(b[0], braceY, b[1]);
        bar.rotateX(Math.PI / 2);
        g.add(bar);
      }
    }
  }

  // 8. Bolted shell & roof manways with hinged covers and davit bases
  if (o.shellManway) {
    addManwayDavit(mats, g, {
      sizeIn: o.shellManway.sizeIn,
      mode: 'shell',
      r,
      y: o.shellManway.y ?? y0 + h * 0.45,
      deg: o.shellManway.deg,
    });
  } else if (!o.skipShellManway) {
    const mhAng = Math.PI * 0.15;
    const mhX = Math.sin(mhAng) * r;
    const mhZ = Math.cos(mhAng) * r;
    const mh = makeCyl(0.38, 0.38, 0.22, mats.steelDark, mhX, y0 + h * 0.52, mhZ, 16, false, false);
    mh.lookAt(0, y0 + h * 0.52, 0);
    mh.rotateX(Math.PI / 2);
    g.add(mh);
  }
  if (o.roofManway) {
    addManwayDavit(mats, g, {
      sizeIn: o.roofManway.sizeIn,
      mode: 'roof',
      r,
      y: y0 + h,
      deg: o.roofManway.deg,
      offsetFrac: o.roofManway.offsetFrac ?? 0.55,
      roofRise,
      headDepth,
      topHeadType: o.topHeadType ?? 'cone',
    });
  }

  // Custom Nozzle Schedule
  if (o.nozzles) {
    o.nozzles.forEach((ns) => addVesselNozzle(mats, g, ns, r));
  }

  // 9. Caged vertical access ladder
  if (!o.noLadder) {
    const lDeg = o.ladderDeg ?? 215;
    const ladTop = o.topHeadType === 'fnd' || o.topHeadType === 'ellipsoidal' ? y0 + h + headDepth : y0 + h;
    g.add(buildCagedLadder(mats, r, 0.15, ladTop, lDeg, true));
  }

  // 10. Top perimeter safety handrail (+ knee rail + toe board) & grating walkway
  if (!o.noRoofHandrail) {
    const rg = new THREE.Group();
    const np = Math.max(12, Math.round(r * 7));
    for (let q = 0; q < np; q++) {
      const an = (q / np) * Math.PI * 2;
      rg.add(makeBox(0.05, 1.08, 0.05, mats.safetyY, Math.cos(an) * (r - 0.1), y0 + h + 0.54, Math.sin(an) * (r - 0.1), false));
    }
    [0.52, 1.05].forEach((hh) => {
      const rr = placeMesh(new THREE.TorusGeometry(r - 0.1, 0.032, 5, 36), mats.safetyY, 0, y0 + h + hh, 0, false);
      rr.rotation.x = Math.PI / 2;
      rg.add(rr);
    });
    if (o.toeBoard) {
      rg.add(makeCyl(r - 0.08, r - 0.08, 0.13, mats.safetyY, 0, y0 + h + 0.07, 0, 36, true, false));
    }
    if (!o.noRoofGratings) {
      for (let wp = 0; wp < 10; wp++) {
        const wa = (wp / 10) * Math.PI * 2;
        const plank = makeBox(0.42, 0.04, 0.24, mats.steelDark, Math.cos(wa) * (r * 0.58), y0 + h + 0.09, Math.sin(wa) * (r * 0.58), false);
        plank.rotation.y = -wa;
        rg.add(plank);
      }
    }
    g.add(rg);
  }

  // 11. Internal liquid volume + glossy top meniscus
  const oilCol = o.liq != null ? o.liq : 0x2d1e0e;
  const lm = new THREE.MeshStandardMaterial({
    color: oilCol,
    roughness: 0.14,
    metalness: 0.06,
    envMapIntensity: 0.5,
  });
  const og = new THREE.CylinderGeometry(r * 0.95, r * 0.95, 1, 28);
  og.translate(0, 0.5, 0);
  const oil = placeMesh(og, lm, 0, y0, 0, false);
  oil.scale.y = h * (o.level || 0.55);
  g.add(oil);

  const oilSurf = placeMesh(
    new THREE.CircleGeometry(r * 0.945, 28),
    new THREE.MeshPhysicalMaterial({
      color: oilCol,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.5,
    }),
    0,
    y0 + h * (o.level || 0.55) + 0.02,
    0,
    false
  );
  oilSurf.rotation.x = -Math.PI / 2;
  g.add(oilSurf);

  if (cone > 0 && o.water !== false && !o.skipConeWater) {
    g.add(makeCyl(r * 0.95, 0.2, cone * 0.95, mats.waterClear, 0, leg + cone / 2, 0, 28, false, false));
  }

  // 12. Internal rotating dual-tier agitator + baffles + CIP spray balls (omitted when vessel uses custom internals)
  if (!o.skipAgitator) {
    const inner = new THREE.Group();
    inner.name = 'internals';
    const shaftH = h + cone * 0.45;
    inner.add(makeCyl(0.085, 0.085, shaftH, mats.steelSS, 0, y0 + shaftH / 2, 0, 10, false, false));

    const imp1 = new THREE.Group();
    imp1.position.set(0, y0 + h * 0.52, 0);
    for (let bi = 0; bi < 6; bi++) {
      const ba = (bi / 6) * Math.PI * 2;
      const blade = makeBox(r * 0.62, 0.05, 0.22, mats.steelSS, Math.cos(ba) * r * 0.32, 0, Math.sin(ba) * r * 0.32, false);
      blade.rotation.y = ba;
      blade.rotation.z = 0.26;
      imp1.add(blade);
    }
    imp1.add(makeCyl(0.18, 0.18, 0.14, mats.steelDark, 0, 0, 0, 10, false, false));
    inner.add(imp1);

    const imp2 = new THREE.Group();
    imp2.position.set(0, y0 + h * 0.16, 0);
    for (let bi2 = 0; bi2 < 4; bi2++) {
      const ba2 = (bi2 / 4) * Math.PI * 2;
      const blade2 = makeBox(r * 0.48, 0.04, 0.16, mats.steelSS, Math.cos(ba2) * r * 0.26, 0, Math.sin(ba2) * r * 0.26, false);
      blade2.rotation.y = ba2;
      imp2.add(blade2);
    }
    imp2.add(makeCyl(0.14, 0.14, 0.1, mats.steelDark, 0, 0, 0, 8, false, false));
    inner.add(imp2);

    for (let bf = 0; bf < 4; bf++) {
      const bang = (bf * Math.PI) / 2 + Math.PI / 4;
      const baffle = makeBox(0.05, h * 0.86, r * 0.14, mats.steelDark, Math.cos(bang) * (r - 0.18), y0 + h * 0.45, Math.sin(bang) * (r - 0.18), false);
      baffle.rotation.y = bang;
      inner.add(baffle);
    }
    for (let sb = 0; sb < 3; sb++) {
      const sa = (sb / 3) * Math.PI * 2;
      inner.add(placeMesh(new THREE.SphereGeometry(0.1, 8, 6), mats.steelSS, Math.cos(sa) * r * 0.55, y0 + h * 0.9, Math.sin(sa) * r * 0.55, false));
    }
    const sparger = makeCyl(0.1, 0.1, r * 0.85, mats.steelDark, 0, y0 + h * 0.22, r * 0.3, 10, false, false);
    sparger.rotation.z = Math.PI / 2;
    inner.add(sparger);
    g.add(inner);

    anim.push((t, dt) => {
      imp1.rotation.y += dt * 1.25;
      imp2.rotation.y -= dt * 1.65;
      oilSurf.position.y = y0 + oil.scale.y + 0.025 + Math.sin(t * 2.1) * 0.007;
    });
  } else {
    anim.push((t) => {
      oilSurf.position.y = y0 + oil.scale.y + 0.025 + Math.sin(t * 1.8) * 0.007;
    });
  }

  // Nameplate plaque
  g.add(makeBox(0.95, 0.3, 0.05, stdMat(0x16293d, { roughness: 0.4 }), r * 0.15, y0 + h * 0.35, r + 0.05));

  if (o.contact !== false) {
    addContactShadow(plant, tex, x, z, r * 1.48, 0.46);
  }

  g.userData.oil = oil;
  g.userData.oilSurf = oilSurf;
  g.userData.shellMat = shellMat;
  g.userData.h = h;
  g.userData.top = y0 + h;
  g.userData.y0 = y0;
  g.userData.r = r;
  g.userData.isTank = true;
  plant.add(g);
  return g;
}

export function buildHeatExchanger(
  ctx: SceneBuildContext,
  x: number,
  y: number,
  z: number,
  len: number,
  r: number,
  bandColor: number
): THREE.Group {
  const { mats, shells, plant, tex } = ctx;
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const sm = mats.steel.clone();
  shells.push(sm);

  // Main outer shell + bolted channel heads (tracked in userData.cutawayShells for unit cutaway)
  const shell = makeCyl(r, r, len, sm, 0, 0, 0, 32);
  shell.rotation.z = Math.PI / 2;
  g.add(shell);
  const cutawayShells: THREE.Object3D[] = [shell];

  // Internal Shell-and-Tube Bundle (Tube Sheets + 12 Stainless/Copper Tubes + 5 Segmented Baffles + Pass Plate)
  const hxInternals = new THREE.Group();
  hxInternals.name = 'internals';
  const tubeMat = stdMat(0xd97706, { roughness: 0.3, metalness: 0.75 });
  const sheetMat = mats.steelSS;
  [-1, 1].forEach((sgn) => {
    const ts = makeCyl(r * 0.92, r * 0.92, 0.1, sheetMat, sgn * (len * 0.44), 0, 0, 24, false, false);
    ts.rotation.z = Math.PI / 2;
    hxInternals.add(ts);
  });
  const tubeOffsets: [number, number][] = [
    [0, 0],
    [0.42, 0],
    [-0.42, 0],
    [0, 0.42],
    [0, -0.42],
    [0.32, 0.32],
    [-0.32, 0.32],
    [0.32, -0.32],
    [-0.32, -0.32],
    [0.64, 0.18],
    [-0.64, -0.18],
    [0.18, -0.64],
  ];
  tubeOffsets.forEach(([oy, oz]) => {
    const tb = makeCyl(r * 0.055, r * 0.055, len * 0.9, tubeMat, 0, oy * r, oz * r, 8, false, false);
    tb.rotation.z = Math.PI / 2;
    hxInternals.add(tb);
  });
  for (let bi = -2; bi <= 2; bi++) {
    const bf = makeCyl(r * 0.88, r * 0.88, 0.05, mats.steelDark, (bi * len) / 6.5, (bi % 2 === 0 ? 1 : -1) * r * 0.08, 0, 20, false, false);
    bf.rotation.z = Math.PI / 2;
    hxInternals.add(bf);
  }
  // Pass partition baffle inside channel head
  hxInternals.add(makeBox(0.45, 0.06, r * 1.65, mats.steelSS, len * 0.48, 0, 0, false));
  g.add(hxInternals);

  // Hemispherical bolted channel heads + concrete piers & steel saddles
  [-1, 1].forEach((sgn) => {
    const head = placeMesh(
      new THREE.SphereGeometry(r * 1.02, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      mats.steelDark,
      sgn * (len / 2),
      0,
      0
    );
    head.rotation.z = (-sgn * Math.PI) / 2;
    g.add(head);
    cutawayShells.push(head);

    // Girth flange ring
    const fl = placeMesh(new THREE.TorusGeometry(r * 1.05, 0.075, 10, 28), mats.steelDark, sgn * (len / 2 - 0.12), 0, 0);
    fl.rotation.y = Math.PI / 2;
    g.add(fl);

    // Saddle support + concrete pier
    const sx = sgn * len * 0.32;
    g.add(makeBox(0.5, Math.max(0.2, y - 0.35), r * 1.35, mats.steelDark, sx, -(y + 0.35) / 2, 0));
    if (y > 0.5) {
      g.add(makeBox(0.75, 0.4, r * 1.55, mats.concrete, sx, -y + 0.2, 0));
    }
  });

  // Stiffener / expansion rings
  for (let i = -3; i <= 3; i++) {
    const rb = placeMesh(new THREE.TorusGeometry(r + 0.025, 0.05, 6, 24), mats.steelDark, (i * len) / 8, 0, 0, false);
    rb.rotation.y = Math.PI / 2;
    g.add(rb);
  }

  // Service color band
  const bd = makeCyl(r * 1.012, r * 1.012, len * 0.13, stdMat(bandColor, { roughness: 0.42, metalness: 0.25 }), -len * 0.28, 0, 0, 24, false, false);
  bd.rotation.z = Math.PI / 2;
  g.add(bd);
  cutawayShells.push(bd);

  // Top flanged nozzles + lifting lugs + pressure gauge stem
  [-1, 1].forEach((sgn) => {
    g.add(makeCyl(0.2, 0.2, 0.72, mats.steelDark, sgn * len * 0.3, r + 0.3, 0, 12, false, false));
    const nf = placeMesh(new THREE.TorusGeometry(0.26, 0.045, 6, 12), mats.steelSS, sgn * len * 0.3, r + 0.66, 0, false);
    nf.rotation.x = Math.PI / 2;
    g.add(nf);
    // Welded lifting lug plate on top of shell
    g.add(makeBox(0.24, 0.28, 0.06, mats.steelDark, sgn * len * 0.14, r + 0.12, 0, false));
  });
  // Channel head Bourdon pressure gauge
  g.add(makeCyl(0.02, 0.02, 0.32, mats.steelSS, len * 0.45, r + 0.16, 0, 8, false, false));
  const hxGauge = makeCyl(0.14, 0.14, 0.06, stdMat(0xf8fafc, { roughness: 0.25 }), len * 0.45, r + 0.36, 0, 12, false, false);
  hxGauge.rotation.x = Math.PI / 2;
  g.add(hxGauge);

  g.userData.cutawayShells = cutawayShells;
  g.userData.shellMat = sm;
  addContactShadow(plant, tex, x, z, len * 0.55, 0.35);
  plant.add(g);
  return g;
}

export interface PumpTagOpts {
  y?: number;
  id: string;
  name: string;
  status?: EquipmentInfo['status'];
  rows?: [string, string][];
  note?: string;
}

export function buildPumpSkid(
  ctx: SceneBuildContext,
  x: number,
  z: number,
  rot: number,
  tag?: PumpTagOpts
): THREE.Group {
  const { mats, plant, register } = ctx;
  const g = new THREE.Group();
  g.position.set(x, (tag && tag.y) || 0, z);
  g.rotation.y = rot || 0;

  // Concrete plinth + grouted steel skid
  g.add(makeBox(2.45, 0.12, 1.2, mats.concrete, 0, 0.06, 0, false));
  g.add(makeBox(2.25, 0.12, 1.02, mats.steelDark, 0, 0.16, 0));
  g.add(makeBox(2.05, 0.05, 0.88, stdMat(0x454c52, { roughness: 0.5 }), 0, 0.24, 0, false));

  // Electric drive motor with cooling fins & terminal box
  const mt = makeCyl(0.32, 0.32, 1.05, mats.blueMotor, 0.6, 0.64, 0, 16);
  mt.rotation.z = Math.PI / 2;
  g.add(mt);
  g.add(makeBox(0.4, 0.22, 0.4, mats.blueMotor, 0.6, 1.02, 0, false));
  for (let fi = 0; fi < 10; fi++) {
    const fa = (fi / 10) * Math.PI * 2;
    const fn = makeBox(0.8, 0.1, 0.03, mats.steelDark, 0.6, 0.64 + Math.sin(fa) * 0.35, Math.cos(fa) * 0.35, false);
    fn.rotation.x = Math.PI / 2 - fa;
    g.add(fn);
  }

  // Pump volute casing + discharge nozzle + flanges
  g.add(makeCyl(0.38, 0.38, 0.55, mats.steelSS, -0.38, 0.62, 0, 16));
  g.add(makeBox(0.55, 0.4, 0.4, mats.steelSS, -0.38, 0.46, 0, false));
  g.add(makeCyl(0.11, 0.11, 0.5, mats.steelSS, -0.38, 1.05, 0, 12, false, false));
  const dfl = placeMesh(new THREE.TorusGeometry(0.17, 0.04, 6, 12), mats.steelDark, -0.38, 1.32, 0, false);
  dfl.rotation.x = Math.PI / 2;
  g.add(dfl);
  g.add(placeMesh(new THREE.TorusGeometry(0.22, 0.05, 6, 12), mats.steelDark, -0.38, 0.62, 0.45, false));
  g.add(placeMesh(new THREE.TorusGeometry(0.18, 0.04, 6, 12), mats.steelDark, -0.85, 0.62, 0, false));

  // Yellow OSHA coupling guard
  g.add(makeBox(0.36, 0.28, 0.36, mats.yellow, 0.12, 0.62, 0, false));

  // Discharge Bourdon Pressure Gauge (stem + bezel + white dial)
  g.add(makeCyl(0.018, 0.018, 0.24, mats.steelSS, -0.38, 1.46, 0.12, 8, false, false));
  const pgBezel = makeCyl(0.11, 0.11, 0.05, mats.steelSS, -0.38, 1.62, 0.12, 12, false, false);
  pgBezel.rotation.x = Math.PI / 2;
  const pgDial = makeCyl(0.09, 0.09, 0.056, stdMat(0xf8fafc, { roughness: 0.25 }), -0.38, 1.62, 0.12, 12, false, false);
  pgDial.rotation.x = Math.PI / 2;
  g.add(pgBezel, pgDial);

  plant.add(g);
  if (tag) {
    register(g, tag.id, tag.name, tag.status || 'ASSUMED', tag.rows, tag.note);
  }
  return g;
}

export interface PipeOptions {
  r?: number;
  gap?: number;
  ps?: number;
  pc?: number;
  v?: number;
  insulated?: boolean;
  info?: {
    name: string;
    status?: EquipmentInfo['status'];
    rows?: [string, string][];
    note?: string;
  };
}

export function buildPipe(
  ctx: SceneBuildContext,
  id: string,
  pts: [number, number, number][],
  col: number,
  o: PipeOptions = {}
): THREE.Group {
  const { mats, pipeGroup, flows, tex, register } = ctx;
  const r = o.r || 0.22;
  const isHot = o.insulated || col === 0xe08a1a || col === 0xc93030;
  const mat = isHot
    ? stdMat(col, {
        map: tex.brushedMetalColor,
        roughness: 0.22,
        metalness: 0.45,
        envMapIntensity: 0.62,
      })
    : stdMat(col, { roughness: 0.26, metalness: 0.38, envMapIntensity: 0.62 });

  const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const g = new THREE.Group();
  const rawSegs: { ax: number; ay: number; az: number; dx: number; dy: number; dz: number; len: number }[] = [];
  let totalLen = 0;
  const castMain = r >= 0.16;

  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const d = b.clone().sub(a);
    const l = d.length();
    if (l < 1e-4) continue;

    rawSegs.push({ ax: a.x, ay: a.y, az: a.z, dx: d.x, dy: d.y, dz: d.z, len: l });
    totalLen += l;

    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 12, 1), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    m.castShadow = castMain;
    m.receiveShadow = true;
    g.add(m);

    // Flanged couplings near segment ends (no shadow overhead)
    if (l > 1.4) {
      const dn = d.clone().normalize();
      [0.45, l - 0.45].forEach((off) => {
        const fl = placeMesh(new THREE.TorusGeometry(r * 1.62, r * 0.26, 6, 12), mats.steelDark, 0, 0, 0, false);
        fl.position.copy(a).addScaledVector(dn, off);
        fl.quaternion.setFromUnitVectors(Z_AXIS, dn);
        g.add(fl);
      });
    }

    // Structural steel stanchion supports for elevated horizontal runs
    if (a.y > 1.8 && Math.abs(d.y) < 0.08 && l > 2.5) {
      const n = Math.floor(l / 5.5);
      for (let k = 1; k < n; k++) {
        const f = k / n;
        const q = a.clone().lerp(b, f);
        g.add(makeBox(0.14, q.y - r - 0.05, 0.14, mats.steelDark, q.x, (q.y - r - 0.05) / 2, q.z, false));
        const cl = placeMesh(new THREE.TorusGeometry(r * 1.15, r * 0.18, 5, 10), mats.steelDark, q.x, q.y, q.z, false);
        cl.rotation.x = Math.PI / 2;
        g.add(cl);
        g.add(makeBox(0.48, 0.08, 0.48, mats.concrete, q.x, 0.04, q.z, false));
      }
    }
  }

  // Smooth elbow spheres (no shadow)
  for (let j = 1; j < P.length - 1; j++) {
    g.add(placeMesh(new THREE.SphereGeometry(r * 1.1, 10, 8), mat, P[j].x, P[j].y, P[j].z, false));
  }

  totalLen = Math.max(0.1, totalLen);
  let acc = 0;
  const segs: FlowSegment[] = rawSegs.map((s) => {
    const u0 = acc / totalLen;
    acc += s.len;
    const u1 = acc / totalLen;
    return { ax: s.ax, ay: s.ay, az: s.az, dx: s.dx, dy: s.dy, dz: s.dz, u0, u1 };
  });

  const n2 = Math.max(2, Math.round(totalLen / (o.gap || 3.2)));
  const pos = new Float32Array(n2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pc = new THREE.Color(o.pc || col).lerp(new THREE.Color(0xffffff), 0.52);
  const pm = new THREE.PointsMaterial({
    color: pc,
    size: o.ps || 0.55,
    map: tex.particleDot,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.04,
    sizeAttenuation: true,
  });
  const pt = new THREE.Points(geo, pm);
  pt.frustumCulled = false;
  g.add(pt);

  flows.push({
    segs,
    len: totalLen,
    n: n2,
    pos,
    geo,
    v: o.v || 1,
    pts: pt,
    off: Math.random(),
  });

  pipeGroup.add(g);
  if (o.info) {
    register(g, id, o.info.name, o.info.status || 'ASSUMED', o.info.rows, o.info.note);
  }
  return g;
}

export function buildValve(ctx: SceneBuildContext, x: number, y: number, z: number, col = 0xc62828) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const wheelMat = stdMat(col, { roughness: 0.3, metalness: 0.35 });
  const body = makeCyl(0.24, 0.24, 0.64, ctx.mats.steelDark, 0, 0, 0, 12, false, false);
  body.rotation.z = Math.PI / 2;
  g.add(
    body,
    makeCyl(0.16, 0.22, 0.42, ctx.mats.steelDark, 0, 0.28, 0, 10, false, false),
    makeCyl(0.045, 0.045, 0.46, ctx.mats.steelSS, 0, 0.62, 0, 8, false, false)
  );
  const w = placeMesh(new THREE.TorusGeometry(0.32, 0.045, 6, 14), wheelMat, 0, 0.85, 0, false);
  w.rotation.x = Math.PI / 2;
  g.add(w, makeBox(0.6, 0.035, 0.045, wheelMat, 0, 0.85, 0, false), makeBox(0.045, 0.035, 0.6, wheelMat, 0, 0.85, 0, false));
  ctx.pipeGroup.add(g);
}

export function buildCabinet(ctx: SceneBuildContext, x: number, z: number, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  g.add(makeBox(0.95, 1.85, 0.62, ctx.mats.greyBox, 0, 0.925, 0));
  g.add(makeBox(0.74, 1.52, 0.05, stdMat(0xdce3e7, { roughness: 0.4 }), 0, 0.94, 0.33));
  g.add(makeBox(1.02, 0.14, 0.7, ctx.mats.concrete, 0, 0.07, 0));
  ctx.plant.add(g);
}

export interface PersonOptions {
  seated?: boolean;
  skin?: number;
  shirt?: number;
  pants?: number;
  hair?: number;
  hat?: number;
  vest?: boolean;
  vestColor?: number;
  beard?: boolean;
  glasses?: boolean;
  tablet?: boolean;
  clipboard?: boolean;
  wrench?: boolean;
  radio?: boolean;
  securityCap?: boolean;
  walkPath?: [number, number][];
  walkSpeed?: number;
  externalAnim?: boolean;
  s?: number;
}

// Cached shared procedural fabric micro-bump and head/torso lathe geometries for Person
let _personShared: {
  headGeo: THREE.LatheGeometry;
  torsoGeo: THREE.LatheGeometry;
  vestGeo: THREE.LatheGeometry;
  hatDomeGeo: THREE.SphereGeometry;
  fabricBump: THREE.CanvasTexture;
} | null = null;

function getPersonShared() {
  if (_personShared) return _personShared;

  // Sculpted cranium + cheekbones + tapered jaw & chin profile
  const hp: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.105),
    new THREE.Vector2(0.042, -0.098),
    new THREE.Vector2(0.068, -0.075),
    new THREE.Vector2(0.086, -0.032),
    new THREE.Vector2(0.094, 0.015),
    new THREE.Vector2(0.096, 0.055),
    new THREE.Vector2(0.085, 0.095),
    new THREE.Vector2(0.055, 0.122),
    new THREE.Vector2(0.0, 0.13),
  ];
  const headGeo = new THREE.LatheGeometry(hp, 22);

  // Sculpted anatomical torso (hips -> tapered waist -> athletic chest -> shoulders -> base of neck)
  const tp: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.168, 0.02),
    new THREE.Vector2(0.156, 0.16),
    new THREE.Vector2(0.168, 0.31),
    new THREE.Vector2(0.194, 0.45),
    new THREE.Vector2(0.205, 0.54),
    new THREE.Vector2(0.16, 0.59),
    new THREE.Vector2(0.072, 0.61),
    new THREE.Vector2(0.0, 0.61),
  ];
  const torsoGeo = new THREE.LatheGeometry(tp, 22);

  const vp: THREE.Vector2[] = [
    new THREE.Vector2(0.168, 0.09),
    new THREE.Vector2(0.172, 0.24),
    new THREE.Vector2(0.198, 0.43),
    new THREE.Vector2(0.208, 0.53),
    new THREE.Vector2(0.172, 0.58),
  ];
  const vestGeo = new THREE.LatheGeometry(vp, 22);

  const hatDomeGeo = new THREE.SphereGeometry(0.118, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);

  const fc = document.createElement('canvas');
  fc.width = fc.height = 64;
  const fx = fc.getContext('2d')!;
  fx.fillStyle = '#808080';
  fx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    fx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(20,20,20,0.22)';
    fx.fillRect(0, y, 64, 1);
  }
  for (let x = 0; x < 64; x += 2) {
    fx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(20,20,20,0.18)';
    fx.fillRect(x, 0, 1, 64);
  }
  const fabricBump = new THREE.CanvasTexture(fc);
  fabricBump.wrapS = fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.repeat.set(6, 6);

  _personShared = { headGeo, torsoGeo, vestGeo, hatDomeGeo, fabricBump };
  return _personShared;
}

export function buildPerson(
  anim: Array<(t: number, dt: number) => void>,
  x: number,
  y: number,
  z: number,
  ry = 0,
  o: PersonOptions = {}
): THREE.Group {
  const shared = getPersonShared();
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.y = ry;
  p.scale.setScalar(o.s || 0.98);

  const Mt = (c: number, r = 0.85, bump = false, metal = 0) =>
    new THREE.MeshStandardMaterial({
      color: c,
      roughness: r,
      metalness: metal,
      bumpMap: bump ? shared.fabricBump : null,
      bumpScale: bump ? 0.008 : 0,
    });

  const sk = Mt(o.skin || 0xc98f6a, 0.56);
  const sh = Mt(o.shirt || 0x3a5f8a, 0.84, true);
  const pn = Mt(o.pants || 0x2b3440, 0.88, true);
  const bt = Mt(0x1f1916, 0.52);
  const soleM = Mt(0x0f1012, 0.86);
  const hr = Mt(o.hair || 0x1a1410, 0.9);
  const hatM = new THREE.MeshStandardMaterial({
    color: o.hat || 0xf2c200,
    roughness: 0.24,
    metalness: 0.12,
  });

  const st = !o.seated;
  const hipY = st ? 0.94 : 0.56;
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  const arms: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];

  const limb = (m: THREE.Material, r1: number, r2: number, len: number, seg = 10) =>
    placeMesh(new THREE.CylinderGeometry(r1, r2, len, seg), m, 0, -len / 2, 0);

  // Articulated legs + knee joints + trouser cuffs + steel-toe leather work boots
  [-1, 1].forEach((s2) => {
    const hip = new THREE.Group();
    hip.position.set(s2 * 0.095, hipY, 0);
    const kn = new THREE.Group();
    if (st) {
      hip.add(limb(pn, 0.084, 0.064, 0.45));
      kn.position.set(0, -0.45, 0);
    } else {
      const th = limb(pn, 0.084, 0.064, 0.45);
      th.rotation.x = -Math.PI / 2;
      th.position.set(0, 0, -0.225);
      hip.add(th);
      kn.position.set(0, 0, -0.45);
    }

    const shin = limb(pn, 0.064, 0.048, 0.42);
    const pantCuff = makeCyl(0.056, 0.058, 0.035, pn, 0, -0.4, 0, 10, false, false);
    const kneeCap = placeMesh(new THREE.SphereGeometry(0.063, 8, 6), pn, 0, 0, 0, false);

    // Work boot: upper ankle collar, vamp, steel toe cap, tread sole
    const bootG = new THREE.Group();
    bootG.position.set(0, -0.42, 0);
    bootG.add(
      makeCyl(0.048, 0.052, 0.09, bt, 0, -0.02, 0.01, 10, false, false),
      makeBox(0.096, 0.06, 0.21, bt, 0, -0.055, -0.05, false),
      placeMesh(new THREE.SphereGeometry(0.048, 8, 6), bt, 0, -0.052, -0.14, false),
      makeBox(0.104, 0.024, 0.26, soleM, 0, -0.088, -0.062, false)
    );

    kn.add(shin, pantCuff, kneeCap, bootG);
    hip.add(kn);
    p.add(hip);
    legs.push(hip);
    knees.push(kn);
  });

  // Sculpted torso, shirt collar, pockets, belt + metallic buckle, optional hi-vis vest + radio
  const tz = new THREE.Group();
  tz.position.set(0, hipY, 0);
  p.add(tz);

  const tor = placeMesh(shared.torsoGeo, sh, 0, 0, 0);
  tor.scale.z = 0.65;
  tz.add(tor);

  const pv = placeMesh(new THREE.SphereGeometry(0.168, 10, 8), pn, 0, 0.01, 0, false);
  pv.scale.set(1.0, 0.65, 0.66);
  tz.add(pv);

  // Shirt collar & placket seam
  const collar = placeMesh(new THREE.TorusGeometry(0.066, 0.016, 6, 12), sh, 0, 0.59, 0.005, false);
  collar.rotation.x = Math.PI / 2 + 0.14;
  tz.add(collar);
  tz.add(makeBox(0.024, 0.44, 0.012, Mt(o.shirt || 0x3a5f8a, 0.9, true), 0, 0.36, -0.125, false));

  // Belt & brass/steel buckle
  const bl = makeCyl(0.166, 0.166, 0.042, Mt(0x181512, 0.5), 0, 0.055, 0, 14, false, false);
  bl.scale.z = 0.68;
  tz.add(bl, makeBox(0.055, 0.046, 0.022, Mt(0xcbd2d8, 0.25, false, 0.85), 0, 0.055, -0.114, false));

  if (o.vest) {
    const vestCol = o.vestColor ?? 0xff6a00;
    const vs = placeMesh(shared.vestGeo, Mt(vestCol, 0.62, true), 0, 0, 0, false);
    vs.scale.set(1.03, 1.0, 0.69);
    tz.add(vs);
    const refl = Mt(0xe4ecf2, 0.22, false, 0.55);
    [0.2, 0.36].forEach((yy) => {
      const band = makeCyl(0.194, 0.184, 0.036, refl, 0, yy, 0, 14, false, false);
      band.scale.set(1.05, 1.0, 0.72);
      tz.add(band);
    });
    // Shoulder reflective stripes + ID badge
    [-0.1, 0.1].forEach((sx) => {
      tz.add(makeBox(0.036, 0.18, 0.14, refl, sx, 0.51, -0.01, false));
    });
    tz.add(makeBox(0.055, 0.075, 0.01, Mt(0xf8fafc, 0.3), -0.09, 0.41, -0.138, false));
  }

  if (o.radio) {
    // Shoulder walkie-talkie with antenna
    tz.add(
      makeBox(0.042, 0.09, 0.028, Mt(0x16181c, 0.5), 0.125, 0.46, -0.125, false),
      makeCyl(0.005, 0.006, 0.1, Mt(0x16181c, 0.5), 0.135, 0.55, -0.125, 6, false, false)
    );
  }

  // Neck + Sculpted Anatomical Head
  tz.add(makeCyl(0.046, 0.054, 0.11, sk, 0, 0.635, 0, 10, false, false));
  const head = new THREE.Group();
  head.position.set(0, 0.77, 0);
  tz.add(head);

  const hd = placeMesh(shared.headGeo, sk, 0, 0, 0);
  hd.scale.set(0.95, 1.02, 1.04);
  head.add(hd);

  // Eyes (sclera + colored iris + pupil), eyebrows, sculpted ears
  const scleraM = Mt(0xfafafa, 0.25);
  const irisM = Mt(0x3a281c, 0.2);
  const browM = hr;
  [-1, 1].forEach((s2) => {
    head.add(
      placeMesh(new THREE.SphereGeometry(0.016, 6, 6), scleraM, s2 * 0.036, 0.022, -0.088, false),
      placeMesh(new THREE.SphereGeometry(0.009, 6, 6), irisM, s2 * 0.036, 0.022, -0.098, false),
      makeBox(0.036, 0.007, 0.01, browM, s2 * 0.036, 0.048, -0.092, false),
      // Ears with inner lobe curvature
      placeMesh(new THREE.TorusGeometry(0.016, 0.0065, 5, 10, Math.PI * 1.4), sk, s2 * 0.092, 0.005, 0.005, false)
    );
  });

  // Sculpted nose bridge + nostrils/tip + natural lips
  const noseBridge = makeCyl(0.007, 0.012, 0.042, sk, 0, 0.006, -0.098, 6, false, false);
  noseBridge.rotation.x = 0.25;
  head.add(
    noseBridge,
    placeMesh(new THREE.SphereGeometry(0.013, 6, 6), sk, 0, -0.012, -0.104, false),
    makeBox(0.034, 0.008, 0.01, Mt(0x965448, 0.45), 0, -0.045, -0.094, false)
  );

  // Natural hair volume wrapping back & sides
  const hc = placeMesh(new THREE.SphereGeometry(0.099, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hr, 0, 0.026, 0.01, false);
  hc.scale.set(0.97, 1.05, 1.05);
  head.add(hc);

  if (o.beard) {
    const bd = placeMesh(new THREE.SphereGeometry(0.082, 10, 8, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), hr, 0, -0.032, -0.016, false);
    bd.scale.set(0.98, 0.92, 0.98);
    head.add(bd);
    head.add(makeBox(0.046, 0.009, 0.012, hr, 0, -0.032, -0.097, false)); // mustache
  }

  if (o.glasses) {
    const frameM = Mt(0x22262c, 0.3, false, 0.4);
    const lensM = new THREE.MeshStandardMaterial({ color: 0xd8eefc, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.42 });
    [-1, 1].forEach((s2) => {
      head.add(
        makeBox(0.044, 0.026, 0.006, lensM, s2 * 0.036, 0.022, -0.108, false),
        makeBox(0.004, 0.005, 0.095, frameM, s2 * 0.068, 0.026, -0.06, false)
      );
    });
    head.add(makeBox(0.024, 0.005, 0.006, frameM, 0, 0.026, -0.108, false));
  }

  // Headgear: Security peaked cap OR detailed ANSI safety helmet
  if (o.securityCap) {
    const capM = Mt(0x162436, 0.72);
    head.add(
      makeCyl(0.098, 0.104, 0.065, capM, 0, 0.08, 0, 12, false, false),
      makeCyl(0.11, 0.11, 0.012, Mt(0x0c131d, 0.4), 0, 0.05, -0.055, 12, false, false),
      makeBox(0.028, 0.024, 0.006, Mt(0xe5c158, 0.25, false, 0.8), 0, 0.085, -0.104, false)
    );
  } else {
    const helmetG = new THREE.Group();
    helmetG.position.set(0, 0.058, 0);
    const shell = placeMesh(shared.hatDomeGeo, hatM, 0, 0, 0, false);
    shell.scale.set(0.96, 1.04, 1.08);
    // Front curved brim visor + rear rain rim + raised center crown ridge + nape strap
    const visor = makeCyl(0.125, 0.128, 0.01, hatM, 0, 0.0, -0.04, 14, false, false);
    visor.scale.set(0.92, 1, 0.85);
    const brim = placeMesh(new THREE.TorusGeometry(0.114, 0.009, 5, 16), hatM, 0, 0.002, 0.004, false);
    brim.rotation.x = Math.PI / 2;
    brim.scale.set(0.96, 1.08, 1);
    const ridge = makeBox(0.026, 0.018, 0.19, hatM, 0, 0.12, 0.004, false);
    const nape = placeMesh(new THREE.TorusGeometry(0.088, 0.008, 5, 12, Math.PI), Mt(0x1b1f24, 0.75), 0, -0.025, 0.03, false);
    nape.rotation.x = Math.PI * 0.68;
    helmetG.add(shell, visor, brim, ridge, nape);
    head.add(helmetG);
  }

  // Sculpted arms with elbows, rolled shirt cuffs, articulated palms + fingers + held tools
  [-1, 1].forEach((s2) => {
    const sg = new THREE.Group();
    sg.position.set(s2 * 0.228, 0.53, 0);
    const upper = limb(sh, 0.058, 0.047, 0.28);
    const shoulderCap = placeMesh(new THREE.SphereGeometry(0.057, 10, 8), sh, 0, -0.01, 0);
    sg.add(upper, shoulderCap);

    const el = new THREE.Group();
    el.position.set(0, -0.28, 0);
    const elbowCap = placeMesh(new THREE.SphereGeometry(0.047, 10, 8), sh, 0, 0, 0);
    const fore = limb(sh, 0.046, 0.038, 0.24);
    const cuff = makeCyl(0.042, 0.042, 0.025, sh, 0, -0.22, 0, 10);
    // Detailed hand: wrist + palm + thumb + finger cluster
    const handG = new THREE.Group();
    handG.position.set(0, -0.255, 0);
    handG.add(
      makeBox(0.034, 0.068, 0.052, sk, 0, -0.02, -0.005),
      makeCyl(0.009, 0.01, 0.038, sk, -s2 * 0.018, -0.02, -0.032, 6),
      makeBox(0.03, 0.042, 0.044, sk, 0, -0.068, -0.006)
    );
    el.add(elbowCap, fore, cuff, handG);
    sg.add(el);

    if (!st) {
      sg.rotation.x = -1.12;
      el.rotation.x = -0.35;
    } else if (o.tablet && s2 > 0) {
      sg.rotation.x = -0.58;
      el.rotation.x = -1.18;
      el.add(
        makeBox(0.28, 0.19, 0.018, Mt(0x16191e, 0.35), -0.04, -0.29, -0.11),
        makeBox(0.24, 0.15, 0.004, new THREE.MeshStandardMaterial({ color: 0x0e4f78, emissive: 0x1c92d2, emissiveIntensity: 0.45 }), -0.04, -0.29, -0.12)
      );
    } else if (o.clipboard && s2 < 0) {
      sg.rotation.x = -0.52;
      el.rotation.x = -1.1;
      el.add(
        makeBox(0.22, 0.3, 0.015, Mt(0x5c3c20, 0.7), 0.02, -0.29, -0.11),
        makeBox(0.18, 0.24, 0.006, Mt(0xf6f5ef, 0.85), 0.02, -0.29, -0.121),
        makeBox(0.07, 0.025, 0.012, Mt(0xbec6cc, 0.25, false, 0.85), 0.02, -0.18, -0.125)
      );
    } else if (o.wrench && s2 > 0) {
      sg.rotation.x = -0.45;
      el.rotation.x = -0.85;
      el.add(
        makeBox(0.022, 0.022, 0.36, Mt(0xb62d22, 0.4, false, 0.4), 0, -0.3, -0.14),
        makeBox(0.048, 0.052, 0.07, Mt(0xb8c2cc, 0.3, false, 0.85), 0, -0.3, -0.32)
      );
    } else {
      sg.rotation.z = s2 * 0.075;
    }

    tz.add(sg);
    arms.push(sg);
    elbows.push(el);
  });

  p.userData.head = head;
  p.userData.legs = legs;
  p.userData.knees = knees;
  p.userData.arms = arms;
  p.userData.torso = tz;
  p.userData.hipY = hipY;

  const ph = Math.random() * 6.28;
  const walk = o.walkPath && o.walkPath.length >= 2 ? o.walkPath : null;

  if (o.externalAnim) {
    return p;
  }

  if (walk) {
    const segLens: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < walk.length; i++) {
      const a = walk[i];
      const b = walk[(i + 1) % walk.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segLens.push(l);
      totalLen += l;
    }
    const wSpd = o.walkSpeed || 1.35;
    let distAcc = Math.random() * totalLen;
    let curYaw = ry;

    anim.push((t, dt) => {
      distAcc = (distAcc + dt * wSpd) % totalLen;
      let s = distAcc;
      let idx = 0;
      while (s > segLens[idx] && idx < segLens.length - 1) {
        s -= segLens[idx];
        idx++;
      }
      const a = walk[idx];
      const b = walk[(idx + 1) % walk.length];
      const u = segLens[idx] > 0.001 ? s / segLens[idx] : 0;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      p.position.x = a[0] + dx * u;
      p.position.z = a[1] + dz * u;

      const tgtYaw = Math.atan2(-dx, -dz);
      const diff = Math.atan2(Math.sin(tgtYaw - curYaw), Math.cos(tgtYaw - curYaw));
      curYaw += diff * Math.min(1, dt * 5);
      p.rotation.y = curYaw;

      const stride = t * wSpd * 3.8 + ph;
      const sw = Math.sin(stride);
      legs[0].rotation.x = sw * 0.44;
      legs[1].rotation.x = -sw * 0.44;
      knees[0].rotation.x = Math.max(0, -sw) * 0.48;
      knees[1].rotation.x = Math.max(0, sw) * 0.48;
      if (!o.clipboard) arms[0].rotation.x = -sw * 0.34;
      if (!o.tablet && !o.wrench) arms[1].rotation.x = sw * 0.34;
      tz.position.y = hipY + Math.abs(Math.cos(stride)) * 0.025;
      head.rotation.y = Math.sin(t * 0.55 + ph) * 0.24;
    });
  } else {
    anim.push((t) => {
      head.rotation.y = Math.sin(t * 0.52 + ph) * 0.36;
      head.rotation.x = Math.sin(t * 0.38 + ph) * 0.08;
      tz.scale.y = 1 + Math.sin(t * 1.7 + ph) * 0.005;
      if (st && !o.tablet && !o.clipboard && !o.wrench) {
        arms[0].rotation.x = Math.sin(t * 0.9 + ph) * 0.04;
        arms[1].rotation.x = -Math.sin(t * 0.9 + ph) * 0.04;
      }
    });
  }
  return p;
}

export function buildPVArray(
  ctx: SceneBuildContext,
  parent: THREE.Object3D,
  x0: number,
  z0: number,
  cols: number,
  rows: number,
  dx: number,
  dz: number,
  y: number,
  tilt: number,
  baseY: number
): THREE.InstancedMesh {
  const { mats, pvState } = ctx;
  const n = cols * rows;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.04, 1.7), mats.pvMat, n);
  const m4 = new THREE.Matrix4();
  const e = new THREE.Euler(tilt, 0, 0);
  const qq = new THREE.Quaternion().setFromEuler(e);
  const one = new THREE.Vector3(1, 1, 1);
  let k = 0;

  for (let r = 0; r < rows; r++) {
    for (let c2 = 0; c2 < cols; c2++) {
      m4.compose(new THREE.Vector3(x0 + c2 * dx, y, z0 + r * dz), qq, one);
      im.setMatrixAt(k++, m4);
    }
    parent.add(makeBox(cols * dx, 0.08, 0.08, mats.steelDark, x0 + ((cols - 1) * dx) / 2, y - 0.12, z0 + r * dz));
    const ph = y - 0.12 - baseY;
    if (ph > 0.05) {
      [0, cols - 1].forEach((cc) => {
        parent.add(makeBox(0.08, ph, 0.08, mats.steelDark, x0 + cc * dx, baseY + ph / 2, z0 + r * dz));
      });
    }
  }
  im.castShadow = true;
  im.receiveShadow = true;
  im.computeBoundingSphere();
  parent.add(im);
  pvState.n += n;
  pvState.kwp += n * 0.55;
  return im;
}

export interface RoadTankerOptions {
  liqColor?: number;
  liqEmissive?: number;
}

export function buildRoadTanker(
  mats: MaterialBank,
  cabColor = 0x1565c0,
  tankColor = 0xe9eef2,
  opts?: RoadTankerOptions
): THREE.Group {
  const tg = new THREE.Group();
  const cabMat = new THREE.MeshPhysicalMaterial({
    color: cabColor,
    roughness: 0.22,
    metalness: 0.24,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.65,
  });
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: tankColor,
    metalness: 0.42,
    roughness: 0.18,
    clearcoat: 0.55,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.68,
  });
  const rimMat = mats.steelSS;
  const darkTrim = stdMat(0x1e2228, { roughness: 0.65, metalness: 0.2 });

  // Chassis frame + saddle fuel tanks + front/rear bumpers + mudflaps
  tg.add(makeBox(2.38, 0.42, 9.8, mats.steelDark, 0, 0.88, 0));
  tg.add(makeBox(2.54, 0.3, 0.42, darkTrim, 0, 0.72, -4.9, false)); // heavy front bumper
  tg.add(makeBox(0.45, 0.12, 0.03, stdMat(0xf5f5f5), 0, 0.72, -5.12, false)); // license plate
  tg.add(makeBox(2.48, 0.24, 0.24, mats.steelDark, 0, 0.72, 4.9, false)); // rear underrun bumper
  [-1.08, 1.08].forEach((sx) => {
    const fuelTk = makeCyl(0.28, 0.28, 1.45, mats.steelSS, sx, 0.82, -1.75, 12, false, false);
    fuelTk.rotation.x = Math.PI / 2;
    tg.add(fuelTk);
    // Mudflaps behind rear tires
    tg.add(makeBox(0.44, 0.52, 0.04, darkTrim, sx, 0.52, 3.68, false));
    // Rear brake / signal taillights
    tg.add(
      makeBox(0.28, 0.14, 0.04, new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xaa1111, emissiveIntensity: 0.4 }), sx * 0.85, 0.72, 5.03, false),
      makeBox(0.12, 0.14, 0.04, new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.3 }), sx * 1.06, 0.72, 5.03, false)
    );
  });

  // Contoured Cab + aerodynamic roof fairing + sloped windshield + side windows + boarding steps
  tg.add(makeBox(2.46, 2.24, 2.36, cabMat, 0, 2.15, -3.55));
  // Aerodynamic roof spoiler
  const fairing = makeBox(2.38, 0.55, 1.75, cabMat, 0, 3.48, -3.28);
  fairing.rotation.x = 0.22;
  tg.add(fairing);
  // Amber roof safety strobe
  tg.add(makeCyl(0.11, 0.13, 0.12, new THREE.MeshStandardMaterial({ color: 0xffa000, emissive: 0xff8800, emissiveIntensity: 0.6 }), 0, 3.84, -3.7, 10, false, false));

  // Windshield + dark frame + twin wipers
  tg.add(
    makeBox(2.28, 0.96, 0.08, darkTrim, 0, 2.74, -4.74, false),
    makeBox(2.14, 0.84, 0.04, mats.glass, 0, 2.74, -4.77, false),
    makeBox(0.55, 0.025, 0.03, darkTrim, -0.5, 2.38, -4.79, false),
    makeBox(0.55, 0.025, 0.03, darkTrim, 0.5, 2.38, -4.79, false)
  );
  // Side door windows + door handles + wheel fenders + boarding steps
  [-1, 1].forEach((s) => {
    tg.add(
      makeBox(0.05, 0.72, 1.08, mats.glass, s * 1.24, 2.7, -3.9, false),
      makeBox(0.04, 0.04, 0.18, darkTrim, s * 1.25, 2.02, -3.55, false),
      makeBox(0.24, 0.06, 0.72, mats.steelSS, s * 1.18, 1.15, -3.45, false),
      makeBox(0.24, 0.06, 0.72, mats.steelSS, s * 1.18, 0.82, -3.45, false)
    );
  });

  // Front grille slats + headlights + turn signals + side mirrors on twin arms
  tg.add(makeBox(1.92, 0.65, 0.06, darkTrim, 0, 1.66, -4.74, false));
  for (let g = 0; g < 4; g++) {
    tg.add(makeBox(1.78, 0.04, 0.03, mats.steelSS, 0, 1.44 + g * 0.14, -4.77, false));
  }
  [-0.95, 0.95].forEach((hx) => {
    tg.add(
      makeBox(0.32, 0.16, 0.05, new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffe4a0, emissiveIntensity: 0.65 }), hx, 1.16, -4.76, false),
      makeBox(0.12, 0.16, 0.05, stdMat(0xf59e0b, { roughness: 0.3 }), hx * 1.18, 1.16, -4.75, false),
      makeBox(0.07, 0.48, 0.16, darkTrim, hx * 1.44, 2.7, -4.3, false),
      makeBox(0.24, 0.03, 0.03, mats.steelDark, hx * 1.32, 2.9, -4.3, false),
      makeBox(0.24, 0.03, 0.03, mats.steelDark, hx * 1.32, 2.5, -4.3, false)
    );
  });
  tg.add(
    makeCyl(0.06, 0.06, 2.55, mats.steelSS, 1.2, 2.75, -2.5, 8, false, false),
    makeCyl(0.095, 0.095, 1.3, mats.steelDark, 1.2, 2.3, -2.5, 8, false, false)
  );

  // Cylindrical tanker barrel + hemispherical end caps + optional cutaway glass viewing tank
  const hasCutaway = opts?.liqColor != null;
  if (hasCutaway) {
    // Solid front & rear painted barrel collars (0.75m each) + clear inspection glass midsection (4.7m)
    [-2.725, 2.725].forEach((dz) => {
      const collar = makeCyl(1.26, 1.26, 0.75, tankMat, 0, 2.5, 1.35 + dz, 24);
      collar.rotation.x = Math.PI / 2;
      tg.add(collar);
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe6f2f5,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glassBarrel = makeCyl(1.25, 1.25, 4.7, glassMat, 0, 2.5, 1.35, 24, true, false);
    glassBarrel.rotation.x = Math.PI / 2;
    tg.add(glassBarrel);

    // Internal 3D multi-slab rising/draining liquid inside the barrel + glossy meniscus + top fill jet
    const R = 1.17;
    const N = 10;
    const L = 5.4;
    const liqMat = new THREE.MeshStandardMaterial({
      color: opts.liqColor,
      emissive: opts.liqEmissive ?? 0x000000,
      emissiveIntensity: 0.42,
      roughness: 0.16,
      metalness: 0.06,
    });
    const surfMat = new THREE.MeshStandardMaterial({
      color: opts.liqColor,
      emissive: opts.liqEmissive ?? 0x000000,
      emissiveIntensity: 0.72,
      roughness: 0.08,
    });
    const slabs: THREE.Mesh[] = [];
    const dh = (2 * R) / N;
    for (let i = 0; i < N; i++) {
      const dy = -R + (i + 0.5) * dh;
      const chordW = 2 * Math.sqrt(Math.max(0.06, R * R - dy * dy)) * 0.96;
      const slab = makeBox(chordW, dh + 0.02, L, liqMat, 0, 2.5 + dy, 1.35, false);
      tg.add(slab);
      slabs.push(slab);
    }
    const surf = makeBox(1, 0.05, L, surfMat, 0, 2.5, 1.35, false);
    tg.add(surf);

    // Internal falling stream from top fill dome during loading
    const innerJetGeo = new THREE.CylinderGeometry(0.11, 0.16, 1, 10);
    innerJetGeo.translate(0, -0.5, 0);
    const innerJet = new THREE.Mesh(innerJetGeo, surfMat);
    innerJet.position.set(0, 3.68, 1.35);
    innerJet.visible = false;
    tg.add(innerJet);

    tg.userData.setLiquidState = (frac: number, pouringIn: boolean, t = 0) => {
      const f = Math.max(0.04, Math.min(0.98, frac));
      const dySurf = -R + f * 2 * R;
      const surfW = 2 * Math.sqrt(Math.max(0.04, R * R - dySurf * dySurf)) * 0.96;
      const ySurf = 2.5 + dySurf;
      for (let i = 0; i < N; i++) {
        slabs[i].visible = (i + 0.35) / N <= f;
      }
      surf.position.y = ySurf;
      surf.scale.x = surfW;
      innerJet.visible = pouringIn;
      if (pouringIn) {
        const dropH = Math.max(0.1, 3.68 - ySurf);
        innerJet.scale.set(0.9 + Math.sin(t * 16) * 0.12, dropH, 0.9 + Math.cos(t * 16) * 0.12);
      }
    };
  } else {
    const tk = makeCyl(1.26, 1.26, 6.2, tankMat, 0, 2.5, 1.35, 32);
    tk.rotation.x = Math.PI / 2;
    tg.add(tk);
  }
  [-1, 1].forEach((sgn) => {
    const cap = placeMesh(new THREE.SphereGeometry(1.26, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), tankMat, 0, 2.5, 1.35 + sgn * 3.1);
    cap.rotation.x = (sgn * Math.PI) / 2;
    tg.add(cap);
  });
  [-0.4, 1.35, 3.1].forEach((dz) => {
    const ring = placeMesh(new THREE.TorusGeometry(1.27, 0.038, 8, 32), mats.steelDark, 0, 2.5, dz);
    tg.add(ring);
    tg.add(makeCyl(0.28, 0.3, 0.16, mats.steelDark, 0, 3.82, dz, 16));
  });
  // Top catwalk + safety folding handrail
  tg.add(makeBox(0.72, 0.05, 5.6, mats.steelDark, 0, 3.78, 1.35));
  [-0.42, 0.42].forEach((rx) => {
    tg.add(makeCyl(0.022, 0.022, 5.4, mats.safetyY, rx, 4.3, 1.35, 8));
    tg.children[tg.children.length - 1].rotation.x = Math.PI / 2;
    [-1.2, 1.35, 3.9].forEach((pz) => tg.add(makeCyl(0.02, 0.02, 0.55, mats.safetyY, rx, 4.04, pz, 8)));
  });

  // Hazmat diamond placards (Flammable Liquid Class 3) on front/rear collars so glass side window stays clear
  const hazM = stdMat(0xdc2626, { roughness: 0.45 });
  [-1.28, 1.28].forEach((sx) => {
    const p = makeBox(0.03, 0.38, 0.38, hazM, sx, 2.5, hasCutaway ? -1.35 : 1.35);
    p.rotation.x = Math.PI / 4;
    tg.add(p);
  });
  const rearHaz = makeBox(0.38, 0.38, 0.04, hazM, 0, 2.5, 5.68);
  rearHaz.rotation.z = Math.PI / 4;
  tg.add(rearHaz);

  // Side hose storage tube
  const hoseTube = makeCyl(0.11, 0.11, 4.6, mats.steelSS, -1.26, 1.48, 1.35, 12);
  hoseTube.rotation.x = Math.PI / 2;
  tg.add(hoseTube);

  // Multi-axle wheels with deep rims & hubs
  [-3.6, -0.4, 1.5, 3.0].forEach((zz) => {
    [-1.2, 1.2].forEach((xx) => {
      const w = makeCyl(0.58, 0.58, 0.42, mats.rubberTire, xx, 0.58, zz, 22);
      w.rotation.z = Math.PI / 2;
      tg.add(w);
      const rim = makeCyl(0.32, 0.32, 0.44, rimMat, xx, 0.58, zz, 16);
      rim.rotation.z = Math.PI / 2;
      tg.add(rim);
      const hub = makeCyl(0.12, 0.12, 0.47, mats.steelDark, xx, 0.58, zz, 10);
      hub.rotation.z = Math.PI / 2;
      tg.add(hub);
    });
  });

  return tg;
}

export function buildPickupTruck(mats: MaterialBank, bodyColor = 0xf4f4ee): THREE.Group {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.65,
  });
  const trimM = stdMat(0x1c2026, { roughness: 0.65, metalness: 0.2 });

  // Lower chassis + bumpers
  g.add(
    makeBox(1.88, 0.24, 5.1, trimM, 0, 0.48, 0),
    makeBox(1.96, 0.2, 0.26, trimM, 0, 0.5, -2.62),
    makeBox(1.96, 0.2, 0.24, trimM, 0, 0.5, 2.58)
  );
  // Crew-cab lower body + sloped hood + cargo bed walls
  g.add(
    makeBox(1.92, 0.72, 1.28, bodyM, 0, 0.96, -1.94), // engine hood
    makeBox(1.94, 0.85, 2.02, bodyM, 0, 1.02, -0.32), // cab lower
    makeBox(1.9, 0.74, 1.98, bodyM, 0, 1.02, 1.58), // cargo bed outer
    makeBox(1.68, 0.12, 1.85, trimM, 0, 0.76, 1.56) // bed liner
  );
  // Cabin roof & pillars + sloped windshield + side windows
  g.add(
    makeBox(1.76, 0.62, 1.72, bodyM, 0, 1.72, -0.22),
    makeBox(1.62, 0.54, 0.05, mats.glass, 0, 1.66, -1.12),
    makeBox(1.62, 0.44, 0.05, mats.glass, 0, 1.7, 0.64)
  );
  g.children[g.children.length - 2].rotation.x = 0.42;

  [-1, 1].forEach((s) => {
    g.add(
      makeBox(0.05, 0.46, 1.38, mats.glass, s * 0.92, 1.68, -0.26),
      makeBox(0.18, 0.12, 0.08, trimM, s * 1.02, 1.46, -0.96), // mirrors
      makeBox(0.28, 0.14, 0.05, new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffe4a0, emissiveIntensity: 0.6 }), s * 0.7, 0.96, -2.61),
      makeBox(0.14, 0.24, 0.05, new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.4 }), s * 0.84, 0.98, 2.58)
    );
  });

  // Grille + site safety orange stripe + roof amber lightbar
  g.add(
    makeBox(1.06, 0.34, 0.06, trimM, 0, 0.96, -2.6),
    makeBox(1.97, 0.1, 4.9, mats.safetyY, 0, 0.88, 0.02),
    makeBox(0.95, 0.1, 0.18, new THREE.MeshStandardMaterial({ color: 0xffa000, emissive: 0xff8c00, emissiveIntensity: 0.65 }), 0, 2.08, -0.2)
  );

  // 4 Rugged Tires & Alloy Rims
  [-1.65, 1.55].forEach((zz) => {
    [-0.92, 0.92].forEach((xx) => {
      const tire = makeCyl(0.42, 0.42, 0.28, mats.rubberTire, xx, 0.42, zz, 20);
      tire.rotation.z = Math.PI / 2;
      const rim = makeCyl(0.24, 0.24, 0.3, mats.steelSS, xx, 0.42, zz, 14);
      rim.rotation.z = Math.PI / 2;
      g.add(tire, rim);
    });
  });

  return g;
}

export function buildSafetyShower(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  const greenM = stdMat(0x16a34a, { roughness: 0.35, metalness: 0.35 });
  g.add(
    makeCyl(0.18, 0.2, 0.06, mats.steelDark, 0, 0.03, 0, 14),
    makeCyl(0.032, 0.032, 2.45, greenM, 0, 1.25, 0, 10),
    makeBox(0.55, 0.04, 0.04, greenM, 0.25, 2.42, 0),
    makeCyl(0.14, 0.04, 0.12, mats.safetyY, 0.48, 2.28, 0, 14), // showerhead cone
    makeCyl(0.008, 0.008, 0.55, mats.steelSS, 0.26, 2.1, 0, 6), // pull rod
    makeBox(0.14, 0.12, 0.02, mats.safetyY, 0.26, 1.82, 0), // pull triangle handle
    makeBox(0.28, 0.04, 0.04, greenM, -0.14, 1.05, 0),
    makeCyl(0.16, 0.12, 0.1, mats.safetyY, -0.26, 1.08, 0, 14), // eyewash bowl
    makeBox(0.45, 0.32, 0.03, greenM, 0, 2.02, 0.04) // safety sign
  );
  return g;
}

export function buildPipeRackSupport(mats: MaterialBank, width: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const hw = width / 2;
  g.add(
    makeBox(0.32, 0.25, 0.32, mats.concrete, -hw, 0.125, 0),
    makeBox(0.32, 0.25, 0.32, mats.concrete, hw, 0.125, 0),
    makeBox(0.14, height, 0.14, mats.steelDark, -hw, height / 2, 0),
    makeBox(0.14, height, 0.14, mats.steelDark, hw, height / 2, 0),
    makeBox(width + 0.36, 0.16, 0.18, mats.steelDark, 0, height, 0)
  );
  return g;
}

export function buildDosingSkid(
  ctx: SceneBuildContext,
  x: number,
  z: number,
  tankColor = 0x2563eb,
  rot = 0
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  const { mats } = ctx;
  const peMat = stdMat(tankColor, { roughness: 0.42, metalness: 0.08 });
  const pumpMat = stdMat(0xd97706, { roughness: 0.36, metalness: 0.4 });
  g.add(
    makeBox(2.2, 0.14, 1.45, mats.concrete, 0, 0.07, 0),
    makeBox(2.05, 0.08, 1.32, mats.steelDark, 0, 0.18, 0),
    // HDPE Chemical Day Tank + Calibration Cylinder
    makeCyl(0.42, 0.44, 1.15, peMat, -0.52, 0.8, 0, 20),
    makeCyl(0.46, 0.46, 0.08, mats.steelDark, -0.52, 1.4, 0, 20),
    makeCyl(0.06, 0.06, 0.82, mats.glass, 0.05, 0.85, 0.35, 12),
    // Twin Metering Diaphragm Pumps + Pulsation Dampener
    makeBox(0.36, 0.32, 0.28, pumpMat, 0.52, 0.42, -0.28),
    makeBox(0.36, 0.32, 0.28, pumpMat, 0.52, 0.42, 0.28),
    makeCyl(0.11, 0.11, 0.34, mats.steelSS, 0.74, 0.72, 0, 12),
    makeBox(0.42, 0.56, 0.24, mats.greyBox, -0.52, 1.05, -0.52)
  );
  ctx.plant.add(g);
  return g;
}

export function buildDuplexStrainer(
  ctx: SceneBuildContext,
  x: number,
  y: number,
  z: number,
  rot = 0
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  const { mats } = ctx;
  const bodyM = stdMat(0x475569, { roughness: 0.38, metalness: 0.55 });
  g.add(
    makeBox(1.5, 0.18, 0.9, mats.concrete, 0, 0.09, 0),
    makeCyl(0.28, 0.28, 1.05, bodyM, -0.36, 0.72, 0, 20),
    makeCyl(0.28, 0.28, 1.05, bodyM, 0.36, 0.72, 0, 20),
    makeCyl(0.32, 0.32, 0.1, mats.steelDark, -0.36, 1.26, 0, 20),
    makeCyl(0.32, 0.32, 0.1, mats.steelDark, 0.36, 1.26, 0, 20),
    makeBox(1.25, 0.18, 0.24, mats.steelDark, 0, 0.78, 0),
    makeBox(0.55, 0.06, 0.08, mats.safetyY, 0, 1.38, 0), // changeover valve handle
    placeMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14), mats.steelSS, 0, 1.56, 0.22) // PDG ΔP gauge
  );
  g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  ctx.plant.add(g);
  return g;
}

export function buildHotOilHeater(
  ctx: SceneBuildContext,
  x: number,
  z: number,
  rot = 0
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  const { mats, shells } = ctx;
  const shellM = new THREE.MeshStandardMaterial({
    color: 0xd6d3cb,
    roughness: 0.38,
    metalness: 0.35,
  });
  shells.push(shellM);
  const burnerM = stdMat(0xc2410c, { roughness: 0.36, metalness: 0.35 });
  const stackM = stdMat(0x525860, { roughness: 0.44, metalness: 0.5 });

  // Heavy Concrete Plinth + Skid Beams
  g.add(
    makeBox(6.8, 0.22, 3.2, mats.concrete, 0, 0.11, 0, false),
    makeBox(6.4, 0.2, 2.7, mats.steelDark, 0, 0.32, 0)
  );
  // Horizontal Helical-Coil Fired Furnace Shell
  const cyl = makeCyl(1.18, 1.18, 4.4, shellM, -0.35, 1.62, 0, 24);
  cyl.rotation.z = Math.PI / 2;
  g.add(cyl);

  // Internal Helical Thermal-Oil Coil + Inner Combustion Baffle + Burner Flame Cone
  const heaterInternals = new THREE.Group();
  heaterInternals.name = 'internals';
  const coilMat = stdMat(0xe08a1a, { roughness: 0.28, metalness: 0.68, emissive: 0x5c2604, emissiveIntensity: 0.25 });
  for (let ci = 0; ci < 13; ci++) {
    const cx = -2.2 + ci * 0.31;
    const turn = placeMesh(new THREE.TorusGeometry(0.84, 0.075, 8, 22), coilMat, cx, 1.62, 0, false);
    turn.rotation.y = Math.PI / 2;
    heaterInternals.add(turn);
  }
  // Inner pass helical coil + refractory combustion core + diesel flame plume
  for (let ci = 0; ci < 10; ci++) {
    const cx = -1.9 + ci * 0.35;
    const turn2 = placeMesh(new THREE.TorusGeometry(0.54, 0.055, 7, 18), mats.steelSS, cx, 1.62, 0, false);
    turn2.rotation.y = Math.PI / 2;
    heaterInternals.add(turn2);
  }
  const flameMat = new THREE.MeshStandardMaterial({ color: 0xff9a2e, emissive: 0xff5a00, emissiveIntensity: 2.2, roughness: 0.2 });
  const flameCone = makeCyl(0.05, 0.34, 1.85, flameMat, 0.75, 1.62, 0, 14, false, false);
  flameCone.rotation.z = Math.PI / 2;
  heaterInternals.add(flameCone);
  ctx.anim.push((t) => {
    flameMat.emissiveIntensity = 1.9 + Math.sin(t * 14 + x) * 0.35 + Math.cos(t * 23) * 0.2;
  });
  g.add(heaterInternals);
  g.userData.cutawayShells = [cyl];
  g.userData.shellMat = shellM;

  [-1.9, -0.7, 0.5, 1.5].forEach((rx) => {
    const r = placeMesh(new THREE.TorusGeometry(1.2, 0.05, 6, 24), mats.steelDark, rx, 1.62, 0, false);
    r.rotation.y = Math.PI / 2;
    g.add(r);
  });
  // Saddles under heater vessel
  [-1.7, 1.0].forEach((sx) => g.add(makeBox(0.32, 0.72, 1.9, mats.steelDark, sx, 0.72, 0)));

  // Diesel Burner + FD Fan + Gas/Fuel Train + BMS Control Cabinet
  const burner = makeCyl(0.54, 0.62, 1.25, burnerM, 2.45, 1.62, 0, 16);
  burner.rotation.z = Math.PI / 2;
  g.add(
    burner,
    makeCyl(0.36, 0.36, 0.62, mats.blueMotor, 3.05, 1.28, 0.45, 12, false, false), // FD air blower
    makeBox(0.75, 1.45, 0.55, mats.greyBox, 2.65, 1.15, -0.85, false), // BMS-A/B local panel
    placeMesh(
      new THREE.SphereGeometry(0.11, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xff7a00, emissive: 0xff5500, emissiveIntensity: 1.5 }),
      2.35,
      1.98,
      0.56,
      false
    ) // flame sight port
  );

  // Exhaust Flue Stack + Rain Cap + Sampling Platform Band
  g.add(
    makeCyl(0.42, 0.52, 0.9, stackM, -2.15, 2.85, 0, 14),
    makeCyl(0.38, 0.42, 6.2, stackM, -2.15, 6.2, 0, 14),
    makeCyl(0.5, 0.5, 0.08, mats.steelDark, -2.15, 9.45, 0, 14, false, false)
  );
  ctx.plant.add(g);
  return g;
}

export interface HorizontalDrumOptions {
  ellipsoidal?: boolean;
  pierToc?: number;
  saddleHeight?: number;
  manwaySizeIn?: 30 | 20 | 18;
  topPlatform?: boolean;
  cagedLadder?: boolean;
  nozzles?: { tag: string; sizeIn: number; pos: 'top' | 'bottom' | 'head' | 'side'; xOff?: number; yOff?: number; blind?: boolean; psv?: boolean }[];
}

export function buildHorizontalDrum(
  ctx: SceneBuildContext,
  x: number,
  yCenter: number,
  z: number,
  len: number,
  r: number,
  frameHeight = 0,
  col = 0xe8eae6,
  opts: HorizontalDrumOptions = {}
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const { mats, shells } = ctx;
  const sm = new THREE.MeshPhysicalMaterial({
    color: col,
    map: ctx.tex.tankCladdingColor,
    roughness: 0.34,
    metalness: 0.24,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });
  shells.push(sm);
  g.userData.shellMat = sm;

  const body = makeCyl(r, r, len, sm, 0, yCenter, 0, 32);
  body.rotation.z = Math.PI / 2;
  g.add(body);

  const headXScale = opts.ellipsoidal ? 0.5 : 1.0;
  const saddleBase = frameHeight > 0 ? frameHeight : (opts.pierToc ?? 0.22);
  const sh = opts.saddleHeight ?? Math.max(0.25, yCenter - r * 0.85 - saddleBase);

  [-1, 1].forEach((sgn) => {
    const cap = placeMesh(
      new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      sm,
      sgn * (len / 2),
      yCenter,
      0
    );
    cap.rotation.z = (-sgn * Math.PI) / 2;
    cap.scale.set(1, headXScale, 1);
    g.add(cap);
    // Saddles
    const sx = sgn * len * 0.31;
    g.add(makeBox(0.32, sh, r * 1.45, mats.steelDark, sx, saddleBase + sh / 2, 0));
    if (opts.pierToc && frameHeight === 0) {
      g.add(makeBox(0.56, opts.pierToc, r * 1.68, mats.concrete, sx, opts.pierToc / 2, 0));
    }
  });

  if (frameHeight > 0) {
    const fw = len * 0.88;
    const fd = r * 1.85;
    [
      [-fw / 2, -fd / 2],
      [fw / 2, -fd / 2],
      [-fw / 2, fd / 2],
      [fw / 2, fd / 2],
    ].forEach(([px, pz]) => {
      g.add(makeBox(0.24, frameHeight, 0.24, mats.steelDark, px, frameHeight / 2, pz));
      g.add(makeBox(0.55, 0.22, 0.55, mats.concrete, px, 0.11, pz));
    });
    g.add(makeBox(fw + 0.4, 0.22, fd + 0.4, mats.steelDark, 0, frameHeight, 0));
    // Horizontal cross-bracing on elevated TK-701 steel structure
    g.add(
      makeBox(fw, 0.16, 0.16, mats.steelDark, 0, frameHeight * 0.5, -fd / 2),
      makeBox(fw, 0.16, 0.16, mats.steelDark, 0, frameHeight * 0.5, fd / 2)
    );
  } else if (!opts.pierToc) {
    g.add(makeBox(len + 0.6, 0.22, r * 2.2, mats.concrete, 0, 0.11, 0));
  }

  // Top platform + handrail + caged ladder (DS-001/DS-002 TK-701 & TK-702)
  if (opts.topPlatform) {
    const platY = yCenter + r + 0.12;
    const platW = len * 0.86;
    g.add(makeBox(platW, 0.08, r * 1.25, mats.steelDark, 0, platY, 0));
    g.add(buildRailing(mats, -platW / 2, -r * 0.62, platW / 2, r * 0.62, platY + 0.04, 1.02));
    if (opts.cagedLadder) {
      const ladX = len / 2 + r * 0.55 + 0.35;
      const ladG = new THREE.Group();
      ladG.position.set(ladX, 0.15, 0);
      ladG.rotation.y = Math.PI / 2;
      const totalH = platY - 0.15;
      ladG.add(
        makeBox(0.045, totalH + 1.0, 0.045, mats.steelDark, -0.18, (totalH + 1.0) / 2, 0, false),
        makeBox(0.045, totalH + 1.0, 0.045, mats.steelDark, 0.18, (totalH + 1.0) / 2, 0, false)
      );
      for (let ry = 0.25; ry < totalH + 0.2; ry += 0.32) {
        ladG.add(makeBox(0.36, 0.03, 0.04, mats.steelDark, 0, ry, 0, false));
      }
      for (let cy = 2.1; cy < totalH + 0.8; cy += 1.0) {
        const hoop = placeMesh(new THREE.TorusGeometry(0.38, 0.025, 5, 14), mats.steelDark, 0, cy, 0.15, false);
        hoop.rotation.x = Math.PI / 2;
        ladG.add(hoop);
      }
      g.add(ladG);
    }
  }

  // Top Manway M-1 + davit base
  if (opts.manwaySizeIn) {
    const mwR = (opts.manwaySizeIn * 0.0254) / 2;
    const mwX = len * 0.24;
    const mwY = yCenter + r;
    g.add(
      makeCyl(mwR, mwR, 0.35, mats.steelDark, mwX, mwY + 0.17, 0, 18, false, false),
      makeCyl(mwR + 0.055, mwR + 0.055, 0.045, mats.steelSS, mwX, mwY + 0.34, 0, 18, false, false),
      makeCyl(mwR + 0.05, mwR + 0.05, 0.035, mats.steelDark, mwX, mwY + 0.38, 0, 18, false, false),
      makeBox(0.12, 0.07, 0.12, mats.safetyY, mwX - mwR - 0.02, mwY + 0.37, 0, false),
      makeCyl(0.035, 0.04, 0.55, mats.safetyY, mwX + mwR + 0.08, mwY + 0.42, 0, 8, false, false),
      makeBox(mwR + 0.14, 0.04, 0.04, mats.safetyY, mwX + 0.04, mwY + 0.68, 0, false)
    );
  }

  if (opts.nozzles) {
    opts.nozzles.forEach((nz) => {
      const nR = Math.max(0.035, (nz.sizeIn * 0.0254) / 2);
      if (nz.pos === 'top') {
        g.add(
          makeCyl(nR, nR, 0.35, nz.psv ? stdMat(0xc62828) : mats.steelSS, nz.xOff ?? 0, yCenter + r + 0.16, 0, 12, false, false),
          makeCyl(nR + 0.035, nR + 0.035, 0.035, mats.steelDark, nz.xOff ?? 0, yCenter + r + 0.34, 0, 12, false, false)
        );
      } else if (nz.pos === 'bottom') {
        g.add(
          makeCyl(nR, nR, 0.28, mats.steelSS, nz.xOff ?? 0, yCenter - r - 0.12, 0, 12, false, false),
          makeCyl(nR + 0.035, nR + 0.035, 0.035, mats.steelDark, nz.xOff ?? 0, yCenter - r - 0.26, 0, 12, false, false)
        );
      } else if (nz.pos === 'head') {
        const hx = -(len / 2 + r * headXScale);
        const hy = yCenter + (nz.yOff ?? 0);
        const p = makeCyl(nR, nR, 0.26, mats.steelSS, hx - 0.12, hy, 0, 10, false, false);
        p.rotation.z = Math.PI / 2;
        const f = makeCyl(nR + 0.032, nR + 0.032, 0.035, mats.steelDark, hx - 0.25, hy, 0, 10, false, false);
        f.rotation.z = Math.PI / 2;
        g.add(p, f);
      } else {
        const p = makeCyl(nR, nR, 0.24, mats.steelSS, nz.xOff ?? 0, yCenter, r + 0.1, 10, false, false);
        p.rotation.x = Math.PI / 2;
        g.add(p);
      }
    });
  }

  ctx.plant.add(g);
  return g;
}

export function buildEmergencyGenerator(ctx: SceneBuildContext, x: number, z: number, rot = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  const { mats } = ctx;
  const bodyM = stdMat(0xd97706, { roughness: 0.36, metalness: 0.32 });
  const trimM = stdMat(0x1f2937, { roughness: 0.55, metalness: 0.35 });
  g.add(
    makeBox(6.2, 0.22, 3.6, mats.concrete, 0, 0.11, 0),
    makeBox(5.8, 0.36, 3.1, trimM, 0, 0.4, 0), // belly diesel tank
    makeBox(5.8, 2.35, 3.0, bodyM, 0, 1.75, 0), // acoustic canopy
    makeBox(5.95, 0.16, 3.15, trimM, 0, 2.98, 0), // roof overhang
    // Radiator front grille & Exhaust silencer + vertical stack
    makeBox(0.08, 1.7, 2.2, trimM, 2.92, 1.75, 0),
    makeCyl(0.32, 0.32, 2.4, mats.steelSS, -0.4, 3.45, 0, 16),
    makeCyl(0.14, 0.14, 1.6, mats.steelDark, -1.9, 3.8, 0, 12),
    // Side inspection doors + viewing panel
    makeBox(1.1, 1.7, 0.06, trimM, -1.5, 1.65, 1.52),
    makeBox(1.1, 1.7, 0.06, trimM, 0.1, 1.65, 1.52),
    makeBox(0.55, 0.42, 0.04, mats.glass, 1.75, 1.85, 1.52)
  );
  g.children[g.children.length - 5].rotation.z = Math.PI / 2;
  ctx.plant.add(g);
  return g;
}

export function buildSludgeSkip(ctx: SceneBuildContext, x: number, z: number, rot = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  const { mats } = ctx;
  const skipM = stdMat(0x374151, { roughness: 0.58, metalness: 0.48 });
  const sludgeM = stdMat(0x271c12, { roughness: 0.92, metalness: 0.02 });
  // 7.0 × 4.0 m curbed concrete pad
  g.add(
    makeBox(7.0, 0.16, 4.0, mats.concrete, 0, 0.08, 0),
    makeBox(7.0, 0.28, 0.22, mats.pitConcrete, 0, 0.22, -1.89),
    makeBox(7.0, 0.28, 0.22, mats.pitConcrete, 0, 0.22, 1.89),
    makeBox(0.22, 0.28, 4.0, mats.pitConcrete, -3.39, 0.22, 0),
    // 10 m3 Heavy Steel Roll-Off Skip Body + Exterior Ribs
    makeBox(4.4, 1.55, 2.35, skipM, -0.2, 0.95, 0),
    makeBox(4.1, 0.35, 2.05, sludgeM, -0.2, 1.58, 0) // dark dewatered sludge load
  );
  [-1.8, -0.8, 0.2, 1.2].forEach((rx) => {
    g.add(makeBox(0.12, 1.58, 2.48, mats.steelDark, rx, 0.96, 0));
  });
  // Rear hooklift A-frame & bottom steel rollers
  g.add(
    makeBox(0.14, 1.15, 0.14, mats.safetyY, 2.1, 0.85, 0),
    makeCyl(0.16, 0.16, 2.2, mats.steelDark, -2.1, 0.3, 0, 12)
  );
  g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  ctx.plant.add(g);
  return g;
}

export function buildPipeBridge(
  ctx: SceneBuildContext,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  width: number,
  height: number
): THREE.Group {
  const g = new THREE.Group();
  const { mats } = ctx;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const ang = Math.atan2(dx, dz);

  g.position.set(mx, 0, mz);
  g.rotation.y = ang;

  const hw = width / 2;
  const nBents = Math.max(2, Math.round(len / 9) + 1);
  for (let i = 0; i < nBents; i++) {
    const zz = -len / 2 + (len * i) / (nBents - 1);
    g.add(
      makeBox(0.45, 0.24, 0.45, mats.concrete, -hw, 0.12, zz),
      makeBox(0.45, 0.24, 0.45, mats.concrete, hw, 0.12, zz),
      makeBox(0.18, height, 0.18, mats.steelDark, -hw, height / 2, zz),
      makeBox(0.18, height, 0.18, mats.steelDark, hw, height / 2, zz),
      makeBox(width + 0.3, 0.18, 0.22, mats.steelDark, 0, height - 0.1, zz),
      makeBox(width + 0.3, 0.14, 0.18, mats.steelDark, 0, height + 0.9, zz)
    );
  }
  // Longitudinal top & bottom chord girders + cross braces
  [-hw, hw].forEach((sx) => {
    g.add(
      makeBox(0.14, 0.18, len, mats.steelDark, sx, height - 0.1, 0),
      makeBox(0.14, 0.16, len, mats.steelDark, sx, height + 0.9, 0)
    );
  });
  ctx.plant.add(g);
  return g;
}

export function buildStaircase(
  mats: MaterialBank,
  height: number,
  run: number,
  width = 0.9
): THREE.Group {
  const g = new THREE.Group();
  const nSteps = Math.max(3, Math.round(height / 0.22));
  const diag = Math.hypot(run, height);
  const pitch = Math.atan2(height, run);

  // Twin steel stringers + yellow handrails
  [-width / 2, width / 2].forEach((sx) => {
    const str = makeBox(0.06, 0.16, diag, mats.steelDark, sx, height / 2, run / 2);
    str.rotation.x = -pitch;
    g.add(str);

    const rail = makeBox(0.04, 0.04, diag, mats.safetyY, sx, height / 2 + 0.95, run / 2);
    rail.rotation.x = -pitch;
    g.add(rail);

    [0.08, 0.5, 0.92].forEach((f) => {
      g.add(makeBox(0.04, 0.98, 0.04, mats.safetyY, sx, height * f + 0.48, run * f));
    });
  });

  // Steps
  for (let i = 0; i < nSteps; i++) {
    const f = (i + 0.5) / nSteps;
    g.add(makeBox(width - 0.06, 0.045, Math.min(0.28, (run / nSteps) * 1.1), mats.steelSS, 0, height * f, run * f));
  }
  return g;
}
