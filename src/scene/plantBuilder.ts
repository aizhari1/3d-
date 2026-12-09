import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  addContactShadow,
  boxUV,
  buildCabinet,
  buildCagedLadder,
  buildDosingSkid,
  buildDuplexStrainer,
  buildEmergencyGenerator,
  buildHeatExchanger,
  buildHorizontalDrum,
  buildHotOilHeater,
  buildPerson,
  buildPickupTruck,
  buildPipe,
  buildPipeBridge,
  buildPipeRackSupport,
  buildPumpSkid,
  buildPVArray,
  buildRailing,
  buildRoadTanker,
  buildSafetyShower,
  buildSludgeSkip,
  buildStaircase,
  buildTank,
  buildValve,
  compassXZ,
  makeBox,
  makeCyl,
  placeMesh,
  type FlowRecord,
  type SceneBuildContext,
} from './equipment';
import { stdMat, type MaterialBank } from './materials';
import type { ProceduralTextureBank } from './textures';
import type {
  ControlSnapshot,
  CutawayUnitId,
  EquipmentInfo,
  LabelEntry,
  MccCabinetState,
  ProductLoadingPoint,
  SimTelemetry,
} from './types';

export interface BuiltPlant {
  plant: THREE.Group;
  fenceGroup: THREE.Group;
  greenGroup: THREE.Group;
  zonesGroup: THREE.Group;
  pipeGroup: THREE.Group;
  pickables: THREE.Object3D[];
  registry: Record<string, THREE.Object3D>;
  labels: LabelEntry[];
  shells: THREE.Material[];
  flows: FlowRecord[];
  anim: Array<(t: number, dt: number) => void>;
  settlers: THREE.Group[];
  stor: THREE.Group[];
  v301: THREE.Group;
  pitLights: { l: THREE.PointLight; i: number; p?: boolean }[];
  yardLights: { l: THREE.PointLight; bulb: THREE.MeshStandardMaterial }[];
  cabs: MccCabinetState[];
  sim: SimTelemetry;
  // Mutable simulation controls
  setMainPower: (on: boolean) => void;
  setMccPower: (idx: number, on: boolean) => void;
  setCabinetsOpen: (on: boolean) => void;
  setProcessOverlay: (on: boolean) => void;
  setFirePumps: (on: boolean) => void;
  igniteZone: (idx: number) => void;
  raiseAlarm: (idx: number, manual: boolean) => void;
  triggerSprayTest: () => void;
  silenceSiren: () => void;
  resetFire: () => void;
  toggleTankIso: (idx: number, kind: 'S' | 'T') => void;
  openAllIsoValves: () => void;
  setPvEnabled: (on: boolean) => void;
  setProductLoadingPoint: (mode: ProductLoadingPoint) => void;
  getProductLoadingPoint: () => ProductLoadingPoint;
  focusUnloadingOperation: () => void;
  focusProductOperation: () => void;
  setPitEmptyView: (empty: boolean) => void;
  setPitCutaway: (on: boolean) => void;
  setCutawayUnit: (unit: CutawayUnitId | null) => void;
  getSnapshot: () => ControlSnapshot;
  updateSimulation: (t: number, dt: number, sp: number, flowEnabled: boolean) => void;
  getInsideBlendTarget: (camPos: THREE.Vector3) => number;
  getProcessOn: () => boolean;
  getMainOn: () => boolean;
}

const UP = new THREE.Vector3(0, 1, 0);

function scHead(c: CanvasRenderingContext2D, w: number, t1: string, t2: string, col: string) {
  c.fillStyle = '#07131c';
  c.fillRect(0, 0, w, 2000);
  c.fillStyle = col;
  c.fillRect(0, 0, w, 34);
  c.fillStyle = '#ffffff';
  c.font = '700 21px Arial';
  c.textAlign = 'left';
  c.fillText(t1, 12, 24);
  c.textAlign = 'right';
  c.fillText(t2, w - 12, 24);
}

function scTrend(
  c: CanvasRenderingContext2D,
  a: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  mn: number,
  mx: number,
  col: string
) {
  c.strokeStyle = '#26414f';
  c.lineWidth = 1;
  c.strokeRect(x, y, w, h);
  c.strokeStyle = col;
  c.lineWidth = 2;
  c.beginPath();
  a.forEach((v, i) => {
    const px = x + (w * i) / 59;
    const py = y + h - ((v - mn) / (mx - mn)) * h;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  });
  c.stroke();
}

function scBar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: number, col: string) {
  c.fillStyle = '#16303d';
  c.fillRect(x, y, w, h);
  c.fillStyle = col;
  c.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h);
}

function scTxt(
  c: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  col: string,
  sz = 36,
  al: CanvasTextAlign = 'left'
) {
  c.fillStyle = col;
  c.font = `700 ${sz}px Arial`;
  c.textAlign = al;
  c.fillText(t, x, y);
}

export function buildSeveroPlant(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  mats: MaterialBank,
  tex: ProceduralTextureBank,
  labelsRoot: HTMLElement
): BuiltPlant {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const plant = new THREE.Group();
  scene.add(plant);
  const fenceGroup = new THREE.Group();
  scene.add(fenceGroup);
  const greenGroup = new THREE.Group();
  scene.add(greenGroup);
  const zonesGroup = new THREE.Group();
  plant.add(zonesGroup);
  const pipeGroup = new THREE.Group();
  plant.add(pipeGroup);

  const pickables: THREE.Object3D[] = [];
  const registry: Record<string, THREE.Object3D> = {};
  const labels: LabelEntry[] = [];
  const shells: THREE.Material[] = [];
  const flows: FlowRecord[] = [];
  const anim: Array<(t: number, dt: number) => void> = [];
  const pitLights: { l: THREE.PointLight; i: number; p?: boolean }[] = [];
  const yardLights: { l: THREE.PointLight; bulb: THREE.MeshStandardMaterial }[] = [];
  const cabs: MccCabinetState[] = [];
  const hotParts: THREE.MeshStandardMaterial[] = [];
  const beacons: THREE.MeshStandardMaterial[] = [];
  const pvState = { on: true, n: 0, kwp: 0, kw: 0 };

  let mainOn = true;
  let procOn = false;
  let elapsedClock = 0;
  let productMode: ProductLoadingPoint = 'front';
  let prodCycleTime = 20.0;
  let unloadCycleTime = 19.8;
  const barrierVehicles: THREE.Object3D[] = [];
  let setProductLoadingPoint: (mode: ProductLoadingPoint) => void = (m) => {
    productMode = m;
  };
  let focusUnloadingOperation: () => void = () => {
    if (unloadCycleTime < 19.8 || unloadCycleTime > 31.5) unloadCycleTime = 20.2;
  };
  let focusProductOperation: () => void = () => {
    if (prodCycleTime < 19.8 || prodCycleTime > 31.5) prodCycleTime = 20.2;
  };

  // Zero-GC polyline helpers for smooth articulated tanker & driver motion
  const buildSegMeta = (pts: [number, number][]) => {
    const segLens: number[] = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segLens.push(l);
      total += l;
    }
    return { pts, segLens, total: Math.max(0.01, total) };
  };
  const sampleSeg = (
    meta: { pts: [number, number][]; segLens: number[]; total: number },
    frac: number,
    out: { x: number; z: number; dx: number; dz: number }
  ) => {
    let s = Math.max(0, Math.min(1, frac)) * meta.total;
    let i = 0;
    while (i < meta.segLens.length - 1 && s > meta.segLens[i]) {
      s -= meta.segLens[i];
      i++;
    }
    const a = meta.pts[i];
    const b = meta.pts[i + 1];
    const l = meta.segLens[i] || 1;
    const u = Math.max(0, Math.min(1, s / l));
    out.dx = b[0] - a[0];
    out.dz = b[1] - a[1];
    out.x = a[0] + out.dx * u;
    out.z = a[1] + out.dz * u;
  };
  const easeInOut = (u: number) => {
    const c = Math.max(0, Math.min(1, u));
    return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  };
  const turnYawToward = (cur: number, tgt: number, rate: number, dt: number) =>
    cur + Math.atan2(Math.sin(tgt - cur), Math.cos(tgt - cur)) * Math.min(1, dt * rate);

  const poseDriverWalk = (p: THREE.Group, stridePhase: number) => {
    const legs = p.userData.legs as THREE.Group[];
    const knees = p.userData.knees as THREE.Group[];
    const arms = p.userData.arms as THREE.Group[];
    const head = p.userData.head as THREE.Group;
    const torso = p.userData.torso as THREE.Group;
    const hipY = (p.userData.hipY as number) || 0.94;
    const sw = Math.sin(stridePhase);
    legs[0].rotation.x = sw * 0.44;
    legs[1].rotation.x = -sw * 0.44;
    knees[0].rotation.x = Math.max(0, -sw) * 0.48;
    knees[1].rotation.x = Math.max(0, sw) * 0.48;
    arms[0].rotation.x = -sw * 0.34;
    arms[1].rotation.x = sw * 0.34;
    torso.position.y = hipY + Math.abs(Math.cos(stridePhase)) * 0.024;
    head.rotation.y = Math.sin(stridePhase * 0.25) * 0.14;
  };
  const poseDriverIdle = (p: THREE.Group, t: number, workReach = false) => {
    const legs = p.userData.legs as THREE.Group[];
    const knees = p.userData.knees as THREE.Group[];
    const arms = p.userData.arms as THREE.Group[];
    const head = p.userData.head as THREE.Group;
    const torso = p.userData.torso as THREE.Group;
    const hipY = (p.userData.hipY as number) || 0.94;
    legs[0].rotation.x = 0;
    legs[1].rotation.x = 0;
    knees[0].rotation.x = 0;
    knees[1].rotation.x = 0;
    torso.position.y = hipY;
    if (workReach) {
      arms[0].rotation.x = -0.82 + Math.sin(t * 4.5) * 0.14;
      arms[1].rotation.x = -0.88 - Math.sin(t * 4.5) * 0.14;
      head.rotation.y = Math.sin(t * 1.4) * 0.15;
    } else {
      arms[0].rotation.x = Math.sin(t * 1.1) * 0.06;
      arms[1].rotation.x = -Math.sin(t * 1.1) * 0.06;
      head.rotation.y = Math.sin(t * 0.8) * 0.34;
    }
  };

  const sim: SimTelemetry = {
    hotIn: 200,
    hotOut: 170,
    duty: 4.14,
    vP: 0.7,
    vT: 90,
    vL: 60,
    cond: 52,
    drain: 8.5,
    e201: 71,
  };

  const register = (
    g: THREE.Object3D,
    tag: string,
    name: string,
    status: EquipmentInfo['status'],
    rows: [string, string][] = [],
    note?: string
  ) => {
    g.userData.tag = tag;
    g.userData.reg = { tag, name, status, rows, note } as EquipmentInfo;
    pickables.push(g);
    registry[tag] = g;
    return g;
  };

  const addLabel = (
    text: string,
    x: number,
    y: number,
    z: number,
    cls = '',
    key = '',
    color = ''
  ): LabelEntry => {
    const el = document.createElement('div');
    el.className = `lab ${cls}`;
    el.textContent = text;
    if (color) el.style.background = color;
    if (key) el.dataset.key = key;
    labelsRoot.appendChild(el);
    const entry: LabelEntry = {
      el,
      pos: new THREE.Vector3(x, y, z),
      key,
      sec: cls === 'sec',
    };
    labels.push(entry);
    return entry;
  };

  const ctx: SceneBuildContext = {
    plant,
    pipeGroup,
    shells,
    flows,
    anim,
    pickables,
    registry,
    register,
    addLabel,
    mats,
    tex,
    pvState,
  };

  const bb = (g: THREE.Object3D) => {
    const b = new THREE.Box3().setFromObject(g);
    return { c: b.getCenter(new THREE.Vector3()), m: b.max.y };
  };

  /* ---------- 1. SCENARIO B SITE (110 x 50 m), SINGLE WEST GATE G1, SPINE + CLOCKWISE LOOP, WEST STREET & NEIGHBOURS ---------- */
  const SX0 = -55.0,
    SX1 = 55.0,
    SZ0 = -25.0,
    SZ1 = 25.0;
  // Scenario B coordinates:
  // Spine Road (7 m two-way): Z = -5.5 .. +1.5 (center GZ1 = -2.0)
  // Clockwise 6 m One-Way Loop around Tank Island:
  //   West leg:  X = +5.5 .. +11.5 (center +8.5)
  //   North leg: Z = -24.0 .. -18.0 (center -21.0)
  //   East leg:  X = +47.5 .. +53.5 (center +50.5)
  //   South leg: Z = +18.0 .. +24.0 (center +21.0)
  const GZ1 = -2.0;
  const SPINE_Z0 = -5.5,
    SPINE_Z1 = 1.5;
  const LOOP_W_X = 8.5,
    LOOP_E_X = 50.5,
    LOOP_N_Z = -21.0,
    LOOP_S_Z = 21.0;

  // PS-01 T-101 Pit center in Scenario B: X = -48.1, Z = +8.35
  const PIT_X = -48.1,
    PIT_Z = 8.35;
  // Main Building (Control Room + MCC + Fire-Pump Room + QC Lab) in Scenario B:
  // 24.0 x 9.5 m at X = -53.5 .. -29.5, Z = -23.5 .. -14.0
  const BLD_CX = -41.5,
    BLD_CZ = -18.75;
  const CTRL_X = -50.2,
    CTRL_Z = -18.75;

  const pitCutawayObjs: THREE.Object3D[] = [];
  let pitCutawayOn = false;
  let activeCutaway: CutawayUnitId | null = null;
  let mccOpenedByCutaway = false;
  const tk901CutawayObjs: THREE.Object3D[] = [];
  const tk901LiquidObjs: THREE.Object3D[] = [];
  const ct801CutawayObjs: THREE.Object3D[] = [];
  const ct801LiquidObjs: THREE.Object3D[] = [];
  const mccCutawayObjs: THREE.Object3D[] = [];
  const hxUnits: THREE.Group[] = [];
  const heaterUnits: THREE.Group[] = [];
  const blenders: THREE.Group[] = [];
  const storageTanks: THREE.Group[] = [];
  const d302StackObjs: THREE.Group[] = [];
  let v301CutawayLight: THREE.PointLight | null = null;

  {
    // Surrounding desert ground built as 4 clean subdivided quadrants OUTSIDE the 110 x 50 m plant slab
    const addDesertPatch = (x0: number, x1: number, z0: number, z1: number, segX: number, segZ: number) => {
      const w = x1 - x0;
      const d = z1 - z0;
      const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      const cx2 = (x0 + x1) / 2;
      const cz2 = (z0 + z1) / 2;
      for (let i = 0; i < pos.count; i++) {
        const wx = cx2 + pos.getX(i);
        const wz = cz2 + pos.getZ(i);
        uv.setXY(i, (wx + 750) / 1500, (wz + 750) / 1500);
      }
      const m = new THREE.Mesh(geo, mats.ground);
      m.position.set(cx2, -0.08, cz2);
      m.receiveShadow = true;
      scene.add(m);
    };
    addDesertPatch(-750, 750, -750, SZ0, 28, 16);
    addDesertPatch(-750, 750, SZ1, 750, 28, 16);
    addDesertPatch(-750, SX0, SZ0, SZ1, 16, 8);
    addDesertPatch(SX1, 750, SZ0, SZ1, 16, 8);

    const W = SX1 - SX0,
      D = SZ1 - SZ0,
      cx = (SX0 + SX1) / 2,
      cz = (SZ0 + SZ1) / 2;

    // 110 x 50 m Concrete Plant Slab with clean below-grade openings for:
    //  1) PS-01 T-101 + Dry Gallery (X = -53.9..-42.3, Z = +5.1..+16.4)
    //  2) TK-901 Effluent Water Pit 6.85 x 6.20 m open top (X = -53.975..-47.125, Z = +17.5..+23.7)
    //  3) Below-Grade Fire-Water Reservoir 16 x 6 x 4.5 m (430 m3) under Staff Parking (X = -42.5..-26.5, Z = -12.8..-6.8)
    const addSlabPiece = (x0: number, x1: number, z0: number, z1: number) => {
      if (x1 - x0 <= 0.01 || z1 - z0 <= 0.01) return;
      const m = new THREE.Mesh(boxUV(x1 - x0, 0.6, z1 - z0, 14), mats.slab);
      m.position.set((x0 + x1) / 2, -0.2, (z0 + z1) / 2);
      m.receiveShadow = true;
      m.castShadow = false;
      plant.add(m);
    };
    const pitX0 = -53.9,
      pitX1 = -42.3,
      pitZ0 = 5.1,
      pitZ1 = 16.4;
    const tk9X0 = -53.975,
      tk9X1 = -47.125,
      tk9Z0 = 17.5,
      tk9Z1 = 23.7;
    const fwX0 = -42.5,
      fwX1 = -26.5,
      fwZ0 = -12.8,
      fwZ1 = -6.8;

    addSlabPiece(SX0, tk9X0, SZ0, SZ1);
    addSlabPiece(tk9X0, pitX0, SZ0, tk9Z0);
    addSlabPiece(tk9X0, pitX0, tk9Z1, SZ1);
    addSlabPiece(pitX0, tk9X1, SZ0, 1.5);
    addSlabPiece(pitX0, tk9X1, pitZ1, tk9Z0);
    addSlabPiece(pitX0, tk9X1, tk9Z1, SZ1);
    addSlabPiece(tk9X1, fwX0, SZ0, 1.5);
    addSlabPiece(tk9X1, fwX0, pitZ1, SZ1);
    addSlabPiece(fwX0, pitX1, SZ0, fwZ0);
    addSlabPiece(fwX0, pitX1, fwZ1, 1.5);
    addSlabPiece(fwX0, pitX1, pitZ1, SZ1);
    addSlabPiece(pitX1, fwX1, SZ0, fwZ0);
    addSlabPiece(pitX1, fwX1, fwZ1, SZ1);
    addSlabPiece(fwX1, SX1, SZ0, SZ1);
    {
      const northApron = new THREE.Mesh(boxUV(pitX1 - pitX0, 0.6, pitZ0 - 1.5, 14), mats.slab);
      northApron.position.set((pitX0 + pitX1) / 2, -0.2, (1.5 + pitZ0) / 2);
      northApron.receiveShadow = true;
      northApron.castShadow = false;
      plant.add(northApron);
      pitCutawayObjs.push(northApron);
    }

    // Equipment concrete foundation pads (top y = +0.13) — intentionally excludes T-101 pit, dry gallery, TK-901 pit & 430 m3 reservoir
    const padMat = mats.concrete.clone();
    padMat.polygonOffset = true;
    padMat.polygonOffsetFactor = -1;
    padMat.polygonOffsetUnits = -1;
    [
      [-44.2, 20.4, 5.2, 7.2], // PS-01 SE pad (P-902 / TK-106 / P-106) beside TK-901 open pit
      [-30.45, 12.85, 20.1, 20.1], // PS-02 bund footprint
      [-7.0, 13.2, 23.0, 22.0], // PS-03 Main Separator pad (23 x 22 m)
      [-7.5, -9.4, 22.0, 6.8], // PS-02 Heater Block pad (22 x 6.8 m)
      [-5.0, -19.05, 19.0, 9.5], // PS-07 Hot-Oil Heaters pad (19 x 9.5 m)
      [20.25, -9.1, 14.5, 7.4], // TK-303A/B bund footprint
      [37.5, -9.1, 16.0, 7.4], // TK-801/802 bund footprint
      [20.2, -1.8, 13.5, 5.8], // Central Pump Pad inside Island
      [18.0, 8.2, 8.6, 13.4], // CT-801 Cooling Tower pad (8 x 13 m)
      [37.15, 7.35, 18.3, 18.3], // PS-06 bund footprint (18.3 x 18.3 m)
    ].forEach((p) => {
      const pad = new THREE.Mesh(boxUV(p[2], 0.1, p[3], 6), padMat);
      pad.position.set(p[0], 0.08, p[1]);
      pad.receiveShadow = true;
      plant.add(pad);
    });

    // Subtle oil/water weathering stain decals around T-101 pit apron, pump pads and heater bay
    [
      [PIT_X, 3.25, 4.4, 3.4, 0.3],
      [-45.6, 17.5, 3.4, 2.2, 0.24],
      [-14.5, -9.2, 4.8, 2.8, 0.2],
      [20.2, -1.5, 4.4, 2.6, 0.22],
    ].forEach(([sx, sz, sw, sd, sop]) => {
      const dec = new THREE.Mesh(
        new THREE.PlaneGeometry(sw, sd),
        new THREE.MeshBasicMaterial({
          map: tex.stainDecal,
          transparent: true,
          opacity: sop,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      dec.rotation.x = -Math.PI / 2;
      dec.position.set(sx, 0.145, sz);
      plant.add(dec);
    });

    // Safety hazard curbs inside property boundaries
    const st = tex.makeStripeTexture('#f2b705', '#1a1a1a', 8);
    const kerb = (w: number, d: number, x: number, z: number, rep: number) => {
      const t = st.clone();
      t.needsUpdate = true;
      t.repeat.set(rep, 1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.65 }));
      m.position.set(x, 0.08, z);
      m.receiveShadow = true;
      plant.add(m);
    };
    kerb(W, 0.6, cx, SZ0 + 0.3, W / 3);
    kerb(W, 0.6, cx, SZ1 - 0.3, W / 3);
    kerb(0.6, D, SX1 - 0.3, cz, D / 3);

    // Perimeter masonry wall with concrete coping, pilasters & barbed wire
    // Neighbors on NORTH (SZ0), EAST (SX1), SOUTH (SZ1); STREET on WEST (SX0) with G1 (8 m) + Pedestrian Gate
    const capM = stdMat(0xbdb7aa, { roughness: 0.88, metalness: 0 });
    const pilM = stdMat(0xcac5b8, { roughness: 0.88, metalness: 0 });
    const wireM = new THREE.LineBasicMaterial({ color: 0x4b5158 });

    const wall = (x0: number, z0: number, x1: number, z1: number) => {
      const ax = Math.abs(z1 - z0) < 1e-6;
      const L = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
      if (L < 0.2) return;
      const mx = (x0 + x1) / 2,
        mz = (z0 + z1) / 2;
      const t = tex.masonryColor.clone();
      t.needsUpdate = true;
      t.repeat.set(L / 2.4, 1);
      const tb = tex.masonryBump.clone();
      tb.needsUpdate = true;
      tb.repeat.set(L / 2.4, 1);
      const pan = new THREE.Mesh(
        ax ? new THREE.BoxGeometry(L, 3, 0.36) : new THREE.BoxGeometry(0.36, 3, L),
        new THREE.MeshStandardMaterial({ map: t, bumpMap: tb, bumpScale: 0.04, roughness: 0.88 })
      );
      pan.position.set(mx, 1.5, mz);
      pan.castShadow = true;
      pan.receiveShadow = true;
      fenceGroup.add(pan);
      fenceGroup.add(makeBox(ax ? L + 0.1 : 0.56, 0.18, ax ? 0.56 : L + 0.1, capM, mx, 3.09, mz, false));

      const n = Math.max(1, Math.round(L / 6));
      for (let i = 0; i <= n; i++) {
        const px = ax ? x0 + ((x1 - x0) * i) / n : x0;
        const pz = ax ? z0 : z0 + ((z1 - z0) * i) / n;
        fenceGroup.add(makeBox(0.62, 3.35, 0.62, pilM, px, 1.68, pz, false), makeBox(0.74, 0.14, 0.74, capM, px, 3.42, pz, false));
      }
      const pts: THREE.Vector3[] = [];
      const m2 = Math.max(1, Math.round(L / 1.5));
      for (let k = 0; k < m2; k++) {
        const f0 = k / m2,
          f1 = (k + 1) / m2;
        const a = ax ? [x0 + (x1 - x0) * f0, 0, z0] : [x0, 0, z0 + (z1 - z0) * f0];
        const b = ax ? [x0 + (x1 - x0) * f1, 0, z0] : [x0, 0, z0 + (z1 - z0) * f1];
        pts.push(new THREE.Vector3(a[0], 3.55 + (k % 2) * 0.35, a[2]), new THREE.Vector3(b[0], 3.55 + ((k + 1) % 2) * 0.35, b[2]));
        pts.push(new THREE.Vector3(a[0], 3.9, a[2]), new THREE.Vector3(b[0], 3.9, b[2]));
      }
      fenceGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    };

    const WX = SX0 - 0.15;
    const PED_Z = -8.4;
    // North, East, South solid walls (Neighbours on 3 sides)
    wall(WX, SZ0 - 0.15, SX1 + 0.15, SZ0 - 0.15);
    wall(SX1 + 0.15, SZ0 - 0.15, SX1 + 0.15, SZ1 + 0.15);
    wall(WX, SZ1 + 0.15, SX1 + 0.15, SZ1 + 0.15);
    // West 50 m street wall with Pedestrian Gate (-9.3..-7.5) and Single Combined Gate G1 (-6.0..+2.0, 8 m wide)
    wall(WX, SZ0 - 0.15, WX, PED_Z - 0.9);
    wall(WX, PED_Z + 0.9, WX, GZ1 - 4.0);
    wall(WX, GZ1 + 4.0, WX, SZ1 + 0.15);

    // Gate G1 (8 m IN + OUT) + Pedestrian Gate + Automated Boom Barriers + Guardhouse at West Gate
    const barrierStripe = tex.makeStripeTexture('#d71920', '#f5f5f0', 10);
    barrierStripe.repeat.set(4, 1);
    const barrierArms: { arm: THREE.Group; z: number }[] = [];
    const bollardStripe = tex.makeStripeTexture('#f2b705', '#1a1a1a', 4);
    const addBollard = (bx: number, bz: number) => {
      const b = new THREE.Group();
      b.position.set(bx, 0, bz);
      b.add(
        makeCyl(0.11, 0.12, 0.92, mats.safetyY, 0, 0.46, 0, 12),
        makeCyl(0.115, 0.115, 0.18, new THREE.MeshStandardMaterial({ map: bollardStripe, roughness: 0.5 }), 0, 0.72, 0, 12),
        placeMesh(new THREE.SphereGeometry(0.11, 10, 8), mats.safetyY, 0, 0.92, 0)
      );
      fenceGroup.add(b);
    };

    [GZ1 - 4.0, GZ1 + 4.0].forEach((pz) => {
      fenceGroup.add(makeBox(1.0, 5.4, 1.0, pilM, WX, 2.7, pz), makeBox(1.3, 0.25, 1.3, capM, WX, 5.52, pz));
      addBollard(WX + 1.0, pz + (pz < GZ1 ? -0.45 : 0.45));
    });
    // Pedestrian steel gate door beside Guardhouse
    fenceGroup.add(
      makeBox(0.55, 3.2, 0.55, pilM, WX, 1.6, PED_Z - 0.9),
      makeBox(0.55, 3.2, 0.55, pilM, WX, 1.6, PED_Z + 0.9),
      makeBox(0.12, 2.35, 1.65, stdMat(0x283645, { metalness: 0.55, roughness: 0.42 }), WX, 1.2, PED_Z)
    );

    // Twin Boom Barriers across 8 m G1 (North OUT lane + South IN lane)
    [
      [GZ1 - 3.6, 1],
      [GZ1 + 3.6, -1],
    ].forEach(([pedZ, dirSign]) => {
      const ped = new THREE.Group();
      ped.position.set(WX + 1.4, 0, pedZ);
      ped.add(
        makeBox(0.4, 1.05, 0.4, mats.safetyY, 0, 0.525, 0),
        makeBox(0.44, 0.1, 0.44, mats.steelDark, 0, 1.08, 0),
        placeMesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: 0x22cc55, emissive: 0x22cc55, emissiveIntensity: 0.8 }), 0, 1.18, 0)
      );
      const armPivot = new THREE.Group();
      armPivot.position.set(0, 0.92, 0);
      const barLen = 3.5;
      const bar = makeBox(0.08, 0.1, barLen, new THREE.MeshStandardMaterial({ map: barrierStripe, roughness: 0.45 }), 0, 0, dirSign * (barLen / 2));
      armPivot.add(bar);
      ped.add(armPivot);
      fenceGroup.add(ped);
      barrierArms.push({ arm: armPivot, z: GZ1 });
    });

    // Overhead Gate Sign on G1: G1 8 m · IN + OUT
    {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 96;
      const q2 = c.getContext('2d')!;
      q2.fillStyle = '#12365e';
      q2.fillRect(0, 0, 512, 96);
      q2.fillStyle = '#f59e0b';
      q2.fillRect(0, 80, 512, 16);
      q2.fillStyle = '#ffffff';
      q2.textAlign = 'center';
      q2.font = '700 38px Arial';
      q2.fillText('G1 (8 m) · IN + OUT', 256, 56);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = tex.anisotropy;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.2), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.48 }));
      m.position.set(WX - 0.32, 6.7, GZ1);
      m.rotation.y = -Math.PI / 2;
      fenceGroup.add(m);
      fenceGroup.add(makeBox(0.4, 0.3, 8.6, mats.steelDark, WX, 6.0, GZ1));
    }

    // Architectural Gatehouse immediately inside G1 North side beside pedestrian gate (-52.2, -10.5)
    const gh = new THREE.Group();
    gh.position.set(-52.2, 0, -10.5);
    gh.rotation.y = 0; // faces +Z (toward G1 spine road)
    const ghFrame = stdMat(0x283038, { roughness: 0.45, metalness: 0.5 });
    gh.add(
      makeBox(4.0, 0.18, 2.8, mats.concrete, 0, 0.09, 0),
      makeBox(3.6, 2.75, 2.5, stdMat(0xeeede6, { roughness: 0.8 }), 0, 1.5, 0),
      makeBox(4.3, 0.22, 3.2, stdMat(0x2d3640, { roughness: 0.55 }), 0, 2.98, 0),
      makeBox(4.42, 0.08, 3.32, mats.steelDark, 0, 3.1, 0),
      // Observation windows facing G1 (+Z) and street (-X)
      makeBox(2.1, 1.2, 0.08, ghFrame, -0.35, 1.72, 1.26),
      makeBox(1.94, 1.04, 0.04, mats.glass, -0.35, 1.72, 1.29),
      makeBox(0.06, 1.04, 0.06, ghFrame, -0.35, 1.72, 1.3),
      makeBox(1.25, 1.05, 0.08, ghFrame, -1.81, 1.72, 0),
      makeBox(0.04, 0.92, 1.12, mats.glass, -1.83, 1.72, 0),
      // Steel security door
      makeBox(0.92, 2.02, 0.07, stdMat(0x3a4956, { roughness: 0.45, metalness: 0.3 }), 1.2, 1.18, 1.26),
      makeBox(0.38, 0.52, 0.04, mats.glass, 1.2, 1.7, 1.29),
      makeBox(0.28, 0.14, 0.16, new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe090, emissiveIntensity: 0.8 }), 1.2, 2.48, 1.35)
    );
    gh.children[gh.children.length - 5].rotation.y = Math.PI / 2;
    fenceGroup.add(gh);
    register(gh, 'GATEHOUSE', 'بوابة الدخول وغرفة الأمن G1 (8 م · دخول + خروج)', 'FIN', [
      ['البوابة', 'بوابة وحيدة G1 بعرض 8 م على الضلع الغربي (الشارع 50 م)'],
      ['المشاة', 'بوابة مشاة مستقلة بجوار غرفة الأمن'],
      ['الانتظار', 'صف انتظار الصهاريج خارج السور بالشارع العام'],
    ]);
    addLabel('GATEHOUSE · G1', -52.2, 3.9, -10.5, '', 'GATEHOUSE');

    // Security Guard stationed outside Gatehouse + Flagpole & Windsock (prevailing wind NW -> NNW)
    plant.add(
      buildPerson(anim, -53.2, 0.12, -6.3, -Math.PI * 0.25, {
        shirt: 0x1e3a5f,
        pants: 0x111827,
        securityCap: true,
        radio: true,
        clipboard: true,
        beard: true,
        skin: 0xb9825d,
      })
    );

    {
      const fg = new THREE.Group();
      fg.position.set(-53.5, 0, 3.2);
      fg.add(makeCyl(0.06, 0.1, 8.2, mats.steelSS, 0, 4.1, 0, 12), placeMesh(new THREE.SphereGeometry(0.12, 10, 8), mats.safetyY, 0, 8.25, 0));
      const fc = document.createElement('canvas');
      fc.width = 256;
      fc.height = 128;
      const fx2 = fc.getContext('2d')!;
      fx2.fillStyle = '#0f2744';
      fx2.fillRect(0, 0, 256, 128);
      fx2.fillStyle = '#d71920';
      fx2.fillRect(0, 96, 256, 32);
      fx2.fillStyle = '#ffffff';
      fx2.textAlign = 'center';
      fx2.font = '900 48px Arial';
      fx2.fillText('SEVERO', 128, 66);
      const ft = new THREE.CanvasTexture(fc);
      ft.colorSpace = THREE.SRGBColorSpace;
      const flagGeo = new THREE.PlaneGeometry(2.5, 1.25, 12, 4);
      flagGeo.translate(1.25, 0, 0);
      const flagMesh = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: ft, roughness: 0.72, side: THREE.DoubleSide }));
      flagMesh.position.set(0.06, 7.35, 0);
      flagMesh.castShadow = true;
      fg.add(flagMesh);
      plant.add(fg);

      // Windsock near NW upwind corner showing prevailing NW->SE wind
      const wg = new THREE.Group();
      wg.position.set(-28.0, 0, -23.5);
      wg.add(makeCyl(0.05, 0.08, 7.0, mats.steelDark, 0, 3.5, 0, 10));
      const sockTex = tex.makeStripeTexture('#f97316', '#f8fafc', 5);
      const sockGeo = new THREE.CylinderGeometry(0.12, 0.3, 1.8, 12, 6, true);
      sockGeo.rotateZ(-Math.PI / 2);
      sockGeo.translate(0.95, 0, 0);
      const sock = new THREE.Mesh(sockGeo, new THREE.MeshStandardMaterial({ map: sockTex, roughness: 0.75, side: THREE.DoubleSide }));
      sock.position.set(0, 6.9, 0);
      wg.add(sock);
      plant.add(wg);

      const posAttr = flagGeo.attributes.position as THREE.BufferAttribute;
      anim.push((t) => {
        for (let i = 0; i < posAttr.count; i++) {
          const px2 = posAttr.getX(i);
          posAttr.setZ(i, Math.sin(t * 4.2 - px2 * 2.4) * 0.14 * (px2 / 2.5));
        }
        posAttr.needsUpdate = true;
        sock.rotation.y = -0.78 + Math.sin(t * 0.7) * 0.22; // NW -> SE prevailing wind
        sock.rotation.z = -0.14 + Math.sin(t * 3.1) * 0.08;
      });
    }

    // Yard CCTV Camera Poles at perimeter corners
    [
      [WX + 1.8, GZ1 - 5.2, Math.PI * 0.25],
      [SX1 - 2, SZ0 + 2, -Math.PI * 0.75],
      [SX1 - 2, SZ1 - 2, -Math.PI * 0.25],
    ].forEach(([cx2, cz2, rot]) => {
      const cp = new THREE.Group();
      cp.position.set(cx2, 0, cz2);
      cp.rotation.y = rot;
      cp.add(
        makeCyl(0.05, 0.07, 5.2, mats.steelDark, 0, 2.6, 0, 10),
        makeBox(0.16, 0.14, 0.42, stdMat(0xf1f5f9, { roughness: 0.4 }), 0, 5.25, 0.18),
        makeCyl(0.05, 0.05, 0.06, stdMat(0x111827), 0, 5.25, 0.4, 10)
      );
      cp.children[cp.children.length - 1].rotation.x = Math.PI / 2;
      fenceGroup.add(cp);
    });

    // SCENARIO B ROADS: 7 m Two-Way Spine + 6 m Clockwise One-Way Loop + Widened Corners + Lay-bys (RU, SK, PL, DU)
    const makeRoad = (x: number, z: number, w: number, len: number, alongX: boolean, yPos = 0.145) => {
      const t = tex.asphaltColor.clone();
      t.needsUpdate = true;
      t.repeat.set(1, Math.max(1, len / 6));
      const tb = tex.asphaltBump.clone();
      tb.needsUpdate = true;
      tb.repeat.set(1, Math.max(1, len / 6));
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, len),
        new THREE.MeshStandardMaterial({
          map: t,
          bumpMap: tb,
          bumpScale: 0.03,
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      m.rotation.x = -Math.PI / 2;
      if (alongX) m.rotation.z = Math.PI / 2;
      m.position.set(x, yPos, z);
      m.receiveShadow = true;
      scene.add(m);
    };

    // 7 m two-way Spine Road from West fence (-55) to West loop leg (+5.5)
    makeRoad(-24.75, GZ1, 7.0, 60.5, true);
    // Dashed yellow divider line along 7 m two-way Spine Road
    for (let dx = -52; dx <= 2; dx += 4) {
      const dl = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
      );
      dl.rotation.x = -Math.PI / 2;
      dl.position.set(dx, 0.165, GZ1);
      scene.add(dl);
    }

    // 6 m Clockwise One-Way Loop around Tank Island
    makeRoad(LOOP_W_X, 0, 6.0, 48.0, false); // West leg (X = 5.5..11.5, Z = -24..+24)
    makeRoad(LOOP_E_X, 0, 6.0, 48.0, false); // East leg (X = 47.5..53.5, Z = -24..+24)
    makeRoad(29.5, LOOP_N_Z, 6.0, 48.0, true); // North leg (Z = -24..-18, X = 5.5..53.5)
    makeRoad(29.5, LOOP_S_Z, 6.0, 48.0, true); // South leg (Z = +18..+24, X = 5.5..53.5)

    // Note 10: Widened swept-path loop corner fillets
    [
      [5.5, -24.0],
      [53.5, -24.0],
      [53.5, 24.0],
      [5.5, 24.0],
    ].forEach(([kx, kz]) => {
      makeRoad(kx + (kx < 30 ? 2.8 : -2.8), kz + (kz < 0 ? 2.8 : -2.8), 6.2, 6.2, true, 0.144);
    });

    // Lay-bys (Truck stops off running lane, zero reversing):
    // 1) RU Lay-by (3.5 m deep, X = -53.2..-41.6, Z = +1.5..+5.0) fronting PS-01 HOP-101
    makeRoad(-47.4, 3.25, 3.5, 11.6, true, 0.146);
    // 2) SK Lay-by (2.5 m deep, X = -50.0..-42.8, Z = -8.0..-5.5) fronting SK-901
    makeRoad(-46.4, -6.75, 2.5, 7.2, true, 0.146);
    // 3) PL + DU Lay-by (4.0 m deep, X = +13.0..+45.5, Z = -18.0..-14.0) fronting TK-303 & TK-801/802
    makeRoad(29.25, -16.0, 4.0, 32.5, true, 0.146);

    // Painted Lay-by edge stripes & labels (RU / SK / PL / DU)
    const layLineM = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    [
      [-47.4, 4.95, 11.4, 0.14],
      [-46.4, -7.95, 7.0, 0.14],
      [29.25, -14.05, 32.2, 0.14],
    ].forEach(([lx, lz, lw, ld]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(lw, ld), layLineM);
      m.rotation.x = -Math.PI / 2;
      m.position.set(lx, 0.165, lz);
      scene.add(m);
    });

    // Note 8: Road-crossing pipe & cable culverts (flush steel-grated trench plates across asphalt, ZERO overhead rack bridges)
    const addRoadCulvert = (cx2: number, cz2: number, w: number, len: number, alongX: boolean) => {
      const g = new THREE.Group();
      g.position.set(cx2, 0.155, cz2);
      if (alongX) g.rotation.y = Math.PI / 2;
      g.add(
        makeBox(w + 0.36, 0.08, len, mats.pitConcrete, 0, -0.02, 0, false),
        makeBox(w, 0.05, len - 0.1, mats.steelDark, 0, 0.015, 0, false)
      );
      for (let gi = -len / 2 + 0.6; gi <= len / 2 - 0.5; gi += 0.9) {
        g.add(makeBox(w - 0.12, 0.02, 0.12, mats.steelSS, 0, 0.042, gi, false));
      }
      plant.add(g);
    };
    addRoadCulvert(-47.2, GZ1, 1.3, 7.0, false); // PS-01 <-> SK-901 sludge & drain culvert
    addRoadCulvert(-29.0, GZ1, 1.4, 7.0, false); // PS-02 N <-> S transfer culvert
    addRoadCulvert(-14.5, GZ1, 1.4, 7.0, false); // E-201 / P-703 culvert
    addRoadCulvert(-5.5, GZ1, 1.6, 7.0, false); // PS-07 <-> E-301 hot oil loop culvert
    addRoadCulvert(LOOP_W_X, -9.5, 1.4, 6.0, true); // PS-03 -> TK-303 / TK-801/802 culvert
    addRoadCulvert(LOOP_W_X, 7.5, 1.6, 6.0, true); // CT-801 <-> E-302 / CH-301 cooling water culvert
    addRoadCulvert(LOOP_E_X, 11.9, 1.2, 6.0, true); // PS-06 -> FQI-607 / Owner Kiln culvert

    // Speed bumps & pedestrian crosswalk at West Gate / Main Building
    const bumpTex = tex.makeStripeTexture('#f2b705', '#1a1a1a', 12);
    const bumpM = new THREE.MeshStandardMaterial({ map: bumpTex, roughness: 0.6 });
    [
      [WX + 3.8, GZ1, 0.65, 6.6],
      [-28.0, GZ1, 0.65, 6.6],
    ].forEach(([bx2, bz2, bw, bd]) => {
      const sb = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, bd), bumpM);
      sb.position.set(bx2, 0.165, bz2);
      sb.receiveShadow = true;
      scene.add(sb);
    });
    for (let s = -3; s <= 3; s++) {
      const cw = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xf1f1ea, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
      );
      cw.rotation.x = -Math.PI / 2;
      cw.position.set(-44.0 + s * 0.9, 0.165, -4.6);
      scene.add(cw);
    }

    // One-way & two-way directional road arrows (clockwise loop + spine IN/OUT)
    const addArrow = (x: number, z: number, th: number) => {
      const ag = new THREE.Group();
      ag.position.set(x, 0.17, z);
      ag.rotation.y = th;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, 3.6),
        new THREE.MeshBasicMaterial({ map: tex.roadArrow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
      );
      m.rotation.x = -Math.PI / 2;
      ag.add(m);
      scene.add(ag);
    };
    // Spine: IN (+X East) on South lane (-0.25), OUT (-X West) on North lane (-3.75)
    [-46, -24, -4].forEach((ax) => {
      addArrow(ax, SPINE_Z1 - 1.65, -Math.PI / 2); // IN -> East
      addArrow(ax, SPINE_Z0 + 1.65, Math.PI / 2); // OUT <- West
    });
    // Clockwise 6 m Loop arrows (Right turns only!):
    addArrow(LOOP_W_X, -10, 0); // West leg going North (-Z)
    addArrow(LOOP_W_X, 10, 0); // West leg going North (-Z)
    [18, 34, 46].forEach((ax) => addArrow(ax, LOOP_N_Z, -Math.PI / 2)); // North leg going East (+X)
    [-10, 8].forEach((az) => addArrow(LOOP_E_X, az, Math.PI)); // East leg going South (+Z)
    [42, 26, 14].forEach((ax) => addArrow(ax, LOOP_S_Z, Math.PI / 2)); // South leg going West (-X)

    // Neighboring industrial plots outside the 110 x 50 m boundary (North, East, South neighbours; West = 50 m Public Street)
    const showFar = () => camera.position.y > 105;
    const nlab = (txt: string, x: number, y: number, z: number) => {
      const L = addLabel(txt, x, y, z, '', '', '#fff7d6');
      L.far = true;
      L.dyn = showFar;
    };

    const makeBld = (x0: number, x1: number, z0: number, z1: number, h: number, colHex: string) => {
      const corr = tex.makeCorrugatedTexture(colHex);
      const mat = new THREE.MeshStandardMaterial({
        map: corr.map,
        bumpMap: corr.bump,
        bumpScale: 0.05,
        roughness: 0.68,
        metalness: 0.38,
      });
      const bw = x1 - x0;
      const bd = z1 - z0;
      const m = new THREE.Mesh(boxUV(bw, h, bd, 4), mat);
      m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
      m.receiveShadow = true;
      m.castShadow = false;
      scene.add(m);
      if (bw > 15 && bd > 15) {
        const roofTrim = makeBox(bw + 0.3, 0.25, bd + 0.3, mats.steelDark, (x0 + x1) / 2, h + 0.1, (z0 + z1) / 2, false);
        scene.add(roofTrim);
        for (let vx = -1; vx <= 1; vx += 2) {
          scene.add(makeBox(2.2, 0.65, 2.2, mats.steelSS, (x0 + x1) / 2 + vx * bw * 0.22, h + 0.45, (z0 + z1) / 2, false));
        }
      }
    };

    const ntank = (x: number, z: number, r: number, h: number, col = 0xe6e3da) => {
      const m = stdMat(col, { roughness: 0.48, metalness: 0.28 });
      scene.add(makeCyl(r, r, h, m, x, h / 2, z, 24), makeCyl(r * 0.12, r, r * 0.2, m, x, h + r * 0.1, z, 24));
    };

    // North neighbour plots (Z < -32)
    makeBld(-48, -10, -76, -42, 11, '#a8a79f');
    nlab('مصنع الجوار الشمالي (North Neighbour)', -29, 13, -59);
    makeBld(6, 48, -74, -40, 12, '#aeb0aa');
    // East neighbour plots (X > 65)
    makeBld(74, 122, -46, -12, 13, '#aaa79f');
    nlab('منطقة الجوار الشرقي (East Neighbour)', 98, 15, -28);
    // South neighbour plots (Z > 32)
    makeBld(-46, -6, 36, 74, 10, '#b0aca2');
    nlab('مصنع الجوار الجنوبي (South Neighbour)', -26, 12, 55);
    makeBld(10, 50, 38, 72, 11, '#b7b0a2');
    [[64, -22], [70, -22], [64, -14], [70, -14]].forEach(([tx2, tz2]) => ntank(tx2, tz2, 3.2, 6.5));

    nlab('N ↑ شمال', 0, 2, -36);
    nlab('الشارع العام (50 م غرباً · مدخل G1)', SX0 - 13.4, 2, GZ1);

    // Desert horizon ridges & scattered boulders + roadside utility poles along West public street
    const mmM = new THREE.MeshStandardMaterial({ color: 0xb7a38a, roughness: 0.96, flatShading: true });
    for (let mi = 0; mi < 18; mi++) {
      const ma = (mi / 18) * Math.PI * 2 + Math.random() * 0.3;
      const mr = 520 + Math.random() * 140;
      const mh = 55 + Math.random() * 95;
      const mw = 145 + Math.random() * 125;
      const mt = new THREE.Mesh(new THREE.ConeGeometry(mw, mh, 5 + ((Math.random() * 3) | 0)), mmM);
      mt.position.set(Math.cos(ma) * mr, mh / 2 - 8, Math.sin(ma) * mr);
      mt.rotation.y = Math.random() * 3;
      mt.scale.z = 0.6 + Math.random() * 0.7;
      scene.add(mt);
    }

    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockPos = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let ri = 0; ri < rockPos.count; ri++) {
      const rx2 = rockPos.getX(ri),
        ry2 = rockPos.getY(ri),
        rz2 = rockPos.getZ(ri);
      const n = 0.8 + 0.35 * Math.sin(rx2 * 4.1 + ry2 * 2.7 + rz2 * 3.3);
      rockPos.setXYZ(ri, rx2 * n, ry2 * n, rz2 * n);
    }
    rockGeo.computeVertexNormals();
    const rockIM = new THREE.InstancedMesh(rockGeo, stdMat(0x9e8c74, { roughness: 0.95, metalness: 0 }), 48);
    const rDummy = new THREE.Object3D();
    for (let k = 0; k < 48; k++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 92 + rnd() * 130;
      let rx2 = Math.cos(ang) * dist;
      const rz2 = Math.sin(ang) * dist;
      if (rx2 < SX0 + 2 && rx2 > SX0 - 24 && Math.abs(rz2) < 150) rx2 = SX0 - 28 - rnd() * 55;
      rDummy.position.set(rx2, -0.15, rz2);
      const sc = 0.5 + rnd() * 2.0;
      rDummy.scale.set(sc * (0.9 + rnd() * 0.5), sc * (0.4 + rnd() * 0.35), sc * (0.8 + rnd() * 0.5));
      rDummy.rotation.set(rnd() * 0.4, rnd() * Math.PI * 2, rnd() * 0.4);
      rDummy.updateMatrix();
      rockIM.setMatrixAt(k, rDummy.matrix);
    }
    rockIM.castShadow = false;
    rockIM.receiveShadow = true;
    rockIM.computeBoundingSphere();
    scene.add(rockIM);

    // West Side Public Street (along the 50 m short side X < -55): Interlock sidewalk + Curb + Two-way Highway + Poles
    for (let pz = -135; pz <= 135; pz += 45) {
      const up = new THREE.Group();
      up.position.set(SX0 - 21.8, 0, pz);
      up.add(
        makeCyl(0.14, 0.21, 9.6, mats.concrete, 0, 4.8, 0, 10),
        makeBox(0.14, 0.14, 2.2, mats.steelDark, 0, 9.1, 0),
        makeCyl(0.05, 0.05, 0.24, stdMat(0xdce3e7, { roughness: 0.3 }), 0, 9.28, -0.85, 8),
        makeCyl(0.05, 0.05, 0.24, stdMat(0xdce3e7, { roughness: 0.3 }), 0, 9.28, 0, 8),
        makeCyl(0.05, 0.05, 0.24, stdMat(0xdce3e7, { roughness: 0.3 }), 0, 9.28, 0.85, 8)
      );
      scene.add(up);
    }

    const sw = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 420),
      new THREE.MeshStandardMaterial({ map: tex.paverColor, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    sw.rotation.x = -Math.PI / 2;
    sw.position.set(SX0 - 3.2, 0.06, 0);
    sw.receiveShadow = true;
    scene.add(sw);
    scene.add(makeBox(0.3, 0.22, 420, stdMat(0xb8b4aa, { roughness: 0.9 }), SX0 - 6.1, 0.08, 0));

    const st2 = tex.asphaltColor.clone();
    st2.needsUpdate = true;
    st2.repeat.set(1, 420 / 6);
    const stM = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 420),
      new THREE.MeshStandardMaterial({ map: st2, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    );
    stM.rotation.x = -Math.PI / 2;
    stM.position.set(SX0 - 13.4, 0.02, 0);
    stM.receiveShadow = true;
    scene.add(stM);

    // Paved apron connecting public street through Gate G1 (8 m wide) & Pedestrian path
    const rp = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 8.2),
      new THREE.MeshStandardMaterial({ color: 0x35383c, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    );
    rp.rotation.x = -Math.PI / 2;
    rp.position.set(SX0 - 3.1, 0.11, GZ1);
    scene.add(rp);

    // Passing highway tanker + waiting outside queue along the 50 m West Public Street
    const SXT = SX0 - 13.4;
    const passTanker = buildRoadTanker(mats, 0x1565c0, 0xf2f2ec);
    scene.add(passTanker);
    let passS = 0;

    anim.push((_t, dt) => {
      passS = (passS + dt * 9.5) % 340;
      passTanker.position.set(SXT - 3.2, 0.05, -170 + passS);
      passTanker.rotation.y = Math.PI;

      // Lift G1 boom barriers automatically when any plant tanker approaches Gate G1
      barrierArms.forEach((ba, bi) => {
        const near = barrierVehicles.some((tr) => Math.abs(tr.position.x - WX) < 16 && Math.abs(tr.position.z - ba.z) < 7.5);
        const tgtAngle = near ? (bi === 0 ? 1.25 : -1.25) : 0;
        ba.arm.rotation.x += (tgtAngle - ba.arm.rotation.x) * Math.min(1, dt * 4.5);
      });
    });

    // Yard lamp posts (all positioned off roads and clear of TK-901 pit)
    [
      [-41.2, 23.7],
      [-20, 23.7],
      [4.8, 24.4],
      [35, 24.4],
      [-48, -24.4],
      [-20, -24.4],
      [8, -24.4],
      [35, -24.4],
      [54.1, 0],
    ].forEach((p, idx) => {
      const lp = new THREE.Group();
      lp.position.set(p[0], 0, p[1]);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff3c0,
        emissive: 0xffe090,
        emissiveIntensity: 0.4,
      });
      lp.add(
        makeCyl(0.11, 0.18, 8.2, mats.steelDark, 0, 4.1, 0, 10),
        makeBox(1.6, 0.12, 0.12, mats.steelDark, 0.7, 8.2, 0),
        makeBox(0.85, 0.16, 0.42, bulbMat, 1.35, 8.1, 0)
      );
      if (idx % 3 === 0) {
        const pl = new THREE.PointLight(0xffdfb0, 0, 42, 1.6);
        pl.position.set(1.35, 7.6, 0);
        lp.add(pl);
        yardLights.push({ l: pl, bulb: bulbMat });
      } else {
        yardLights.push({ l: new THREE.PointLight(0xffdfb0, 0, 1), bulb: bulbMat });
        yardLights[yardLights.length - 1].l.visible = false;
      }
      plant.add(lp);
    });

    // Botanical perimeter landscaping strips around 110 x 50 m boundary (clear of West Gate G1 & Ped Gate)
    const gstrip = (x0: number, x1: number, z0: number, z1: number) => {
      const w = x1 - x0;
      const d = z1 - z0;
      const cx2 = (x0 + x1) / 2;
      const cz2 = (z0 + z1) / 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.soil);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx2, 0.16, cz2);
      m.receiveShadow = true;
      greenGroup.add(m);
      const curbM = mats.concrete;
      const borderT = 0.14;
      if (w > d) {
        greenGroup.add(makeBox(w, 0.18, borderT, curbM, cx2, 0.16, z0), makeBox(w, 0.18, borderT, curbM, cx2, 0.16, z1));
      } else {
        greenGroup.add(makeBox(borderT, 0.18, d, curbM, x0, 0.16, cz2), makeBox(borderT, 0.18, d, curbM, x1, 0.16, cz2));
      }
    };
    gstrip(SX0 + 1.0, SX1 - 1.0, SZ0 + 0.25, SZ0 + 0.9);
    gstrip(SX0 + 1.0, SX1 - 1.0, SZ1 - 0.9, SZ1 - 0.25);
    gstrip(SX1 - 0.9, SX1 - 0.25, SZ0 + 0.95, SZ1 - 0.95);
    gstrip(SX0 + 0.25, SX0 + 0.9, GZ1 + 4.8, SZ1 - 0.95);

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const leafy: [number, number, number][] = [];
    const palms: [number, number][] = [];
    const BX0 = SX0 + 1.2,
      BX1 = SX1 - 1.2,
      BZ0 = SZ0 + 0.55,
      BZ1 = SZ1 - 0.55;

    for (let i = 0; i < 16; i++) leafy.push([BX0 + ((i + 0.5) * (BX1 - BX0)) / 16 + (rnd() - 0.5) * 1.2, BZ0, 0.55 + rnd() * 0.22]);
    for (let i = 0; i < 16; i++) leafy.push([BX0 + ((i + 0.5) * (BX1 - BX0)) / 16 + (rnd() - 0.5) * 1.2, BZ1, 0.55 + rnd() * 0.22]);
    for (let i = 0; i < 8; i++) leafy.push([SX1 - 0.55, BZ0 + ((i + 0.5) * (BZ1 - BZ0)) / 8, 0.55 + rnd() * 0.22]);
    for (let i = 0; i < 10; i++) palms.push([BX0 + 6 + (i * (BX1 - BX0 - 12)) / 9, i % 2 ? BZ0 : BZ1]);
    palms.push([SX0 + 2.2, PED_Z - 3.6], [SX0 + 2.2, GZ1 + 6.0]);

    const trunkParts: THREE.BufferGeometry[] = [];
    const mainTrunk = new THREE.CylinderGeometry(0.11, 0.24, 2.5, 9);
    mainTrunk.translate(0, 1.25, 0);
    trunkParts.push(mainTrunk);
    [
      [0.48, 0.42, 0.15, 0.65, 1.9],
      [-0.52, 0.36, -0.2, -0.62, 2.15],
      [0.12, 0.5, -0.5, 0.28, 2.35],
      [-0.18, 0.46, 0.48, -0.22, 2.05],
    ].forEach(([rx2, rz2, tx2, tz2, by]) => {
      const br = new THREE.CylinderGeometry(0.04, 0.095, 1.7, 7);
      br.translate(0, 0.85, 0);
      br.rotateZ(rx2);
      br.rotateX(rz2);
      br.translate(tx2 * 0.25, by, tz2 * 0.25);
      trunkParts.push(br);
    });
    const treeTrunkGeo = mergeGeometries(trunkParts, false);
    trunkParts.forEach((g) => g.dispose());

    const CARDS_PER_TREE = 22;
    const leafCardGeo = new THREE.PlaneGeometry(1.95, 1.95);
    const fol = new THREE.InstancedMesh(leafCardGeo, mats.leafCard, leafy.length * CARDS_PER_TREE);
    const trk = new THREE.InstancedMesh(treeTrunkGeo, mats.bark, leafy.length);

    let fi = 0;
    leafy.forEach((p, i) => {
      const s = p[2];
      const baseYaw = rnd() * Math.PI * 2;
      dummy.rotation.set((rnd() - 0.5) * 0.08, baseYaw, (rnd() - 0.5) * 0.08);
      dummy.position.set(p[0], 0.1, p[1]);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trk.setMatrixAt(i, dummy.matrix);

      for (let k = 0; k < CARDS_PER_TREE; k++) {
        const theta = (k / CARDS_PER_TREE) * Math.PI * 2 + i * 1.1 + rnd() * 0.55;
        const phi = 0.28 + (k % 4) * 0.26 + rnd() * 0.2;
        const rad = (0.35 + rnd() * 1.15) * s;
        const cx2 = p[0] + Math.cos(theta) * Math.sin(phi) * rad;
        const cy2 = (3.15 + Math.cos(phi) * 1.1 + rnd() * 0.65) * s;
        const cz2 = p[1] + Math.sin(theta) * Math.sin(phi) * rad;

        dummy.position.set(cx2, cy2, cz2);
        dummy.rotation.set((rnd() - 0.5) * 1.1, theta + (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.9);
        const cardScale = (0.85 + rnd() * 0.55) * s;
        dummy.scale.set(cardScale, cardScale, cardScale);
        dummy.updateMatrix();
        fol.setMatrixAt(fi, dummy.matrix);
        const heightNorm = Math.min(1, (cy2 / s - 2.3) / 2.2);
        col.setHSL(0.24 + rnd() * 0.06, 0.35 + rnd() * 0.2, 0.66 + heightNorm * 0.28);
        fol.setColorAt(fi, col);
        fi++;
      }
    });
    if (fol.instanceColor) fol.instanceColor.needsUpdate = true;
    fol.castShadow = true;
    fol.receiveShadow = true;
    trk.castShadow = true;
    trk.receiveShadow = true;
    fol.computeBoundingSphere();
    trk.computeBoundingSphere();
    greenGroup.add(fol, trk);

    const palmTrunkSegs: THREE.BufferGeometry[] = [];
    for (let s = 0; s < 4; s++) {
      const y0 = s * 0.25;
      const rB = 0.26 - s * 0.032;
      const rT = 0.26 - (s + 1) * 0.032;
      const seg = new THREE.CylinderGeometry(rT, rB, 0.26, 12);
      seg.translate(Math.sin(s * 0.45) * 0.04, y0 + 0.125, Math.cos(s * 0.35) * 0.02);
      palmTrunkSegs.push(seg);
    }
    const palmTrunkGeo = mergeGeometries(palmTrunkSegs, false);
    palmTrunkSegs.forEach((g) => g.dispose());

    const buildArchedFrondGeo = () => {
      const segs = 10;
      const len = 4.1;
      const halfW = 0.72;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = u * len;
        const archY = Math.sin(u * Math.PI * 0.52) * 0.65 - u * u * 1.48;
        const vLift = 0.14 * Math.sin(u * Math.PI);
        positions.push(x, archY + vLift, -halfW, x, archY, 0, x, archY + vLift, halfW);
        uvs.push(u, 0, u, 0.5, u, 1);
        if (i < segs) {
          const r0 = i * 3;
          const r1 = (i + 1) * 3;
          indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
          indices.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    };

    const pt = new THREE.InstancedMesh(palmTrunkGeo, mats.palmBark, palms.length);
    const frondGeo = buildArchedFrondGeo();
    const FRONDS_PER_PALM = 18;
    const pf = new THREE.InstancedMesh(frondGeo, mats.palmFrond, palms.length * FRONDS_PER_PALM);
    const dateClusterGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const dateClusters = new THREE.InstancedMesh(
      dateClusterGeo,
      stdMat(0xb46218, { roughness: 0.75, metalness: 0 }),
      palms.length * 4
    );

    const q1 = new THREE.Quaternion(),
      q2 = new THREE.Quaternion(),
      AZ = new THREE.Vector3(0, 0, 1);
    let dci = 0;
    palms.forEach((p, i) => {
      const h = 7.2 + rnd() * 4.5;
      const leanYaw = rnd() * Math.PI * 2;
      const leanTilt = (rnd() - 0.5) * 0.09;
      dummy.rotation.set(leanTilt, leanYaw, leanTilt * 0.5);
      dummy.position.set(p[0], 0.05, p[1]);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      pt.setMatrixAt(i, dummy.matrix);

      const crownX = p[0] + Math.sin(leanTilt) * h * 0.18;
      const crownZ = p[1] + Math.sin(leanTilt) * h * 0.18;

      for (let k = 0; k < FRONDS_PER_PALM; k++) {
        const isUpper = k < 7;
        const yaw = ((k % (isUpper ? 7 : 11)) / (isUpper ? 7 : 11)) * Math.PI * 2 + (isUpper ? 0.25 : 0) + rnd() * 0.35;
        const pitchUp = isUpper ? 0.45 + rnd() * 0.35 : -0.1 + rnd() * 0.28;
        q1.setFromAxisAngle(UP, yaw);
        q2.setFromAxisAngle(AZ, pitchUp);
        q1.multiply(q2);
        dummy.position.set(crownX, h * 0.99, crownZ);
        dummy.quaternion.copy(q1);
        const fLen = isUpper ? 0.78 + rnd() * 0.16 : 0.96 + rnd() * 0.24;
        dummy.scale.set(fLen, 1, 0.9 + rnd() * 0.25);
        dummy.updateMatrix();
        pf.setMatrixAt(i * FRONDS_PER_PALM + k, dummy.matrix);
        col.setHSL(0.24 + rnd() * 0.04, 0.25 + rnd() * 0.15, isUpper ? 0.96 : 0.82 + rnd() * 0.16);
        pf.setColorAt(i * FRONDS_PER_PALM + k, col);
      }

      for (let d = 0; d < 4; d++) {
        const da = (d / 4) * Math.PI * 2 + i;
        dummy.rotation.set(0, da, 0);
        dummy.position.set(crownX + Math.cos(da) * 0.35, h * 0.93, crownZ + Math.sin(da) * 0.35);
        dummy.scale.set(0.8, 1.35, 0.8);
        dummy.updateMatrix();
        dateClusters.setMatrixAt(dci++, dummy.matrix);
      }
    });
    if (pf.instanceColor) pf.instanceColor.needsUpdate = true;
    pt.castShadow = true;
    pt.receiveShadow = true;
    pf.castShadow = true;
    pf.receiveShadow = true;
    dateClusters.castShadow = false;
    pt.computeBoundingSphere();
    pf.computeBoundingSphere();
    dateClusters.computeBoundingSphere();
    greenGroup.add(pt, pf, dateClusters);

    const hed: [number, number][] = [];
    for (let hx2 = BX0; hx2 <= BX1; hx2 += 1.45) {
      hed.push([hx2, SZ0 + 0.8], [hx2, SZ1 - 0.8]);
    }
    for (let hz = SZ0 + 1.4; hz <= SZ1 - 1.4; hz += 1.45) {
      hed.push([SX1 - 0.8, hz]);
    }
    const shrubPlanes: THREE.BufferGeometry[] = [];
    for (let a = 0; a < 3; a++) {
      const pl = new THREE.PlaneGeometry(1.55, 1.35);
      pl.translate(0, 0.58, 0);
      pl.rotateY((a * Math.PI) / 3);
      shrubPlanes.push(pl);
    }
    const shrubGeo = mergeGeometries(shrubPlanes, false);
    shrubPlanes.forEach((g) => g.dispose());

    const hd = new THREE.InstancedMesh(shrubGeo, mats.shrubCard, hed.length);
    hed.forEach((p, i) => {
      dummy.rotation.set((rnd() - 0.5) * 0.12, rnd() * Math.PI, (rnd() - 0.5) * 0.12);
      dummy.position.set(p[0], 0.12, p[1]);
      const sc = 0.82 + rnd() * 0.38;
      dummy.scale.set(sc, sc * (0.85 + rnd() * 0.3), sc);
      dummy.updateMatrix();
      hd.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.25 + rnd() * 0.05, 0.2 + rnd() * 0.15, 0.78 + rnd() * 0.22);
      hd.setColorAt(i, col);
    });
    if (hd.instanceColor) hd.instanceColor.needsUpdate = true;
    hd.castShadow = false;
    hd.receiveShadow = true;
    hd.computeBoundingSphere();
    greenGroup.add(hd);

    // Planters flanking Gatehouse & Main Building entrance
    [
      [-49.5, -13.6],
      [-45.0, -13.6],
      [-53.6, -13.0],
    ].forEach(([px2, pz2]) => {
      const pot = new THREE.Group();
      pot.position.set(px2, 0.1, pz2);
      pot.add(
        makeCyl(0.42, 0.3, 0.62, stdMat(0x9a5b3c, { roughness: 0.82, metalness: 0 }), 0, 0.31, 0, 14),
        makeCyl(0.39, 0.39, 0.08, mats.soil, 0, 0.59, 0, 14),
        placeMesh(shrubGeo, mats.shrubCard, 0, 0.52, 0)
      );
      pot.children[2].scale.setScalar(0.65);
      greenGroup.add(pot);
    });
  }


  /* ---------- 2. PS-01 RECEIVING PIT T-101 (11.8 x 6.3 roofed) + DRY GALLERY (11.8 x 4.9 open top) + ROAD TANKER ---------- */
  {
    const g = new THREE.Group();
    g.position.set(PIT_X, 0, PIT_Z);
    const pitW = 11.2,
      pitD = 6.2,
      pitH = 3.4,
      wallT = 0.35;
    const outerDepth = 4.95;

    // Outer concrete perimeter walls extending below deep sludge sump (North wall & curb toggleable for cutaway inspection)
    const pitNorthWall = makeBox(pitW, outerDepth, wallT, mats.pitConcrete, 0, -outerDepth / 2, -pitD / 2 + wallT / 2);
    const pitNorthCurb = makeBox(pitW + 0.6, 0.35, 0.4, mats.pitConcrete, 0, 0.15, -pitD / 2 - 0.1);
    g.add(pitNorthWall, pitNorthCurb);
    pitCutawayObjs.push(pitNorthWall, pitNorthCurb);

    g.add(makeBox(pitW, outerDepth, wallT, mats.pitConcrete, 0, -outerDepth / 2, pitD / 2 - wallT / 2));
    g.add(makeBox(wallT, outerDepth, pitD, mats.pitConcrete, -pitW / 2 + wallT / 2, -outerDepth / 2, 0));
    g.add(makeBox(wallT, outerDepth, pitD, mats.pitConcrete, pitW / 2 - wallT / 2, -outerDepth / 2, 0));

    // Concrete curb at grade (South / West / East)
    g.add(makeBox(pitW + 0.6, 0.35, 0.4, mats.pitConcrete, 0, 0.15, pitD / 2 + 0.1));
    g.add(makeBox(0.4, 0.35, pitD + 0.8, mats.pitConcrete, -pitW / 2 - 0.1, 0.15, 0));
    g.add(makeBox(0.4, 0.35, pitD + 0.8, mats.pitConcrete, pitW / 2 + 0.1, 0.15, 0));

    // Scenario B CAD: PS-01 PIT T-101 (11.8 x 6.3, roofed canopy — removable in cutaway); dry gallery stays OPEN TOP
    const pitCanopy = new THREE.Group();
    const canopyMat = stdMat(0x64748b, { roughness: 0.48, metalness: 0.55 });
    [[-5.45, -2.95], [-5.45, 0], [-5.45, 2.95], [5.45, -2.95], [5.45, 0], [5.45, 2.95]].forEach(([cxp, czp]) => {
      pitCanopy.add(makeBox(0.22, 3.85, 0.22, mats.steelDark, cxp, 1.92, czp));
    });
    pitCanopy.add(
      makeBox(11.6, 0.18, 0.24, mats.steelDark, 0, 3.82, -2.95),
      makeBox(11.6, 0.18, 0.24, mats.steelDark, 0, 3.82, 0),
      makeBox(11.6, 0.18, 0.24, mats.steelDark, 0, 3.82, 2.95),
      makeBox(11.8, 0.12, 6.4, canopyMat, 0, 3.98, 0),
      makeBox(11.9, 0.08, 0.14, mats.safetyY, 0, 3.96, -3.22),
      makeBox(11.9, 0.08, 0.14, mats.safetyY, 0, 3.96, 3.22)
    );
    g.add(pitCanopy);
    pitCutawayObjs.push(pitCanopy);

    // Extruded longitudinal concrete profile: C1 deep sludge sump (-4.55) + 1:20 sloped floor (-3.45 -> -3.08) + Weir crest (-1.90) + C2 floor (-3.30)
    const innerSpanZ = pitD - wallT * 2; // 5.50 m
    const pitFloorShape = new THREE.Shape();
    pitFloorShape.moveTo(-5.25, -4.95);
    pitFloorShape.lineTo(5.25, -4.95);
    pitFloorShape.lineTo(5.25, -3.30);
    pitFloorShape.lineTo(0.15, -3.30);
    pitFloorShape.lineTo(0.15, -1.90);
    pitFloorShape.lineTo(-0.15, -1.90);
    pitFloorShape.lineTo(-0.15, -3.08);
    pitFloorShape.lineTo(-3.80, -3.45);
    pitFloorShape.lineTo(-4.20, -4.55);
    pitFloorShape.lineTo(-4.85, -4.55);
    pitFloorShape.lineTo(-5.25, -3.45);
    pitFloorShape.closePath();

    const pitFloorGeo = new THREE.ExtrudeGeometry(pitFloorShape, {
      depth: innerSpanZ,
      bevelEnabled: false,
      steps: 1,
    });
    pitFloorGeo.translate(0, 0, -innerSpanZ / 2);
    const pitFloorMesh = new THREE.Mesh(pitFloorGeo, mats.pitConcrete);
    pitFloorMesh.receiveShadow = true;
    g.add(pitFloorMesh);

    const benchGeo = new THREE.BoxGeometry(3.65, 0.24, 0.85);
    const benchN = new THREE.Mesh(benchGeo, mats.pitConcrete);
    benchN.position.set(-1.95, -3.22, -2.42);
    benchN.rotation.set(0.28, 0, 0.1);
    const benchS = new THREE.Mesh(benchGeo, mats.pitConcrete);
    benchS.position.set(-1.95, -3.22, 2.42);
    benchS.rotation.set(-0.28, 0, 0.1);
    g.add(benchN, benchS);

    g.add(makeBox(0.55, 0.14, 0.9, mats.pitConcrete, 0, 0.05, -2.4));

    // Painted engineering slope arrow decal resting flush on C1 sloped concrete ramp
    {
      const sc = document.createElement('canvas');
      sc.width = 512;
      sc.height = 160;
      const sx = sc.getContext('2d')!;
      sx.clearRect(0, 0, 512, 160);
      sx.fillStyle = 'rgba(245, 180, 18, 0.94)';
      sx.fillRect(18, 124, 476, 12);
      sx.beginPath();
      sx.moveTo(490, 80);
      sx.lineTo(405, 36);
      sx.lineTo(405, 62);
      sx.lineTo(25, 62);
      sx.lineTo(25, 98);
      sx.lineTo(405, 98);
      sx.lineTo(405, 122);
      sx.closePath();
      sx.fill();
      sx.fillStyle = '#0f172a';
      sx.font = 'bold 28px Arial';
      sx.textAlign = 'center';
      sx.fillText('ميل القاع 1:20 ➔ حوض الحمأة (-4.63 م)', 222, 89);
      const stex = new THREE.CanvasTexture(sc);
      stex.colorSpace = THREE.SRGBColorSpace;
      const slopeDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(2.55, 0.8),
        new THREE.MeshBasicMaterial({ map: stex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      const slopePlane = new THREE.Group();
      slopePlane.position.set(-1.52, -3.25, 0);
      slopePlane.rotation.z = Math.atan2(0.37, 2.75);
      slopeDecal.position.set(0, 0.015, 0);
      slopeDecal.rotation.order = 'YXZ';
      slopeDecal.rotation.set(-Math.PI / 2, Math.PI, 0);
      slopePlane.add(slopeDecal);
      g.add(slopePlane);
    }

    // Painted vertical depth / elevation ruler on C1 South inner concrete wall
    {
      const rc = document.createElement('canvas');
      rc.width = 220;
      rc.height = 512;
      const rx = rc.getContext('2d')!;
      rx.fillStyle = '#1e293b';
      rx.fillRect(0, 0, 220, 512);
      rx.strokeStyle = '#f59e0b';
      rx.lineWidth = 4;
      rx.strokeRect(4, 4, 212, 504);
      const ticks: [number, string, string][] = [
        [24, '0.00 Grade', '#e2e8f0'],
        [62, '-0.35 LAH-101', '#f87171'],
        [210, '-1.90 Crest', '#fbbf24'],
        [254, '-2.30 WP-102c', '#93c5fd'],
        [288, '-2.60 WP-102b', '#93c5fd'],
        [322, '-2.90 WP-102a', '#93c5fd'],
        [350, '-3.19 C1 High', '#fde047'],
        [374, '-3.30 C2 Floor', '#cbd5e1'],
        [480, '-4.63 Sump', '#d97706'],
      ];
      rx.font = 'bold 20px monospace';
      ticks.forEach(([py, label, col2]) => {
        rx.fillStyle = col2;
        rx.fillRect(8, py - 2, 26, 4);
        rx.fillText(label, 42, py + 6);
      });
      const rtex = new THREE.CanvasTexture(rc);
      rtex.colorSpace = THREE.SRGBColorSpace;
      const ruler = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 4.45),
        new THREE.MeshBasicMaterial({ map: rtex, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      ruler.position.set(-2.55, -2.35, pitD / 2 - wallT - 0.02);
      ruler.rotation.y = Math.PI;
      g.add(ruler);
    }

    // 3D WP-102a / b / c Draw-Off Cocks along C1 wall + riser manifold
    [
      [-2.9, -1.85],
      [-2.6, -1.4],
      [-2.3, -0.95],
    ].forEach(([wy, wx]) => {
      g.add(
        makeCyl(0.06, 0.06, 0.55, mats.steelSS, wx, wy, 2.55, 10),
        placeMesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), stdMat(0xdc2626), wx, wy + 0.14, 2.55)
      );
    });

    const pitLiquidsGroup = new THREE.Group();
    pitLiquidsGroup.name = 'T101_PIT_LIQUIDS';
    g.add(pitLiquidsGroup);

    const basins: [number, number, number, string, string, number][] = [
      [-2.5, 1.35, 0x7c4a12, 'حوض استقبال 1', 'BSK-101A', 8],
      [2.5, 0.65, 0x925414, 'حوض استقبال 2', 'BSK-101B', 9],
    ];
    let basin2Oil: THREE.Mesh | null = null;
    let basin2Surf: THREE.Mesh | null = null;
    basins.forEach(([bx, lh, colHex, arName, bskTag, hi], bIdx) => {
      const bg = new THREE.Group();
      const oilMat = new THREE.MeshStandardMaterial({
        color: colHex,
        emissive: 0x3a1c06,
        emissiveIntensity: 0.18,
        roughness: 0.18,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      if (bIdx === 1) {
        const b2Geo = new THREE.BoxGeometry(4.8, 1, innerSpanZ - 0.1);
        b2Geo.translate(0, 0.5, 0);
        basin2Oil = new THREE.Mesh(b2Geo, oilMat);
        basin2Oil.position.set(bx, -3.28, 0);
        basin2Oil.scale.y = lh;
        basin2Surf = new THREE.Mesh(
          new THREE.PlaneGeometry(4.76, innerSpanZ - 0.14),
          new THREE.MeshStandardMaterial({
            color: 0xb45309,
            emissive: 0x451a03,
            emissiveIntensity: 0.25,
            roughness: 0.12,
            transparent: true,
            opacity: 0.48,
            depthWrite: false,
          })
        );
        basin2Surf.rotation.x = -Math.PI / 2;
        basin2Surf.position.set(bx, -3.28 + lh + 0.006, 0);
        pitLiquidsGroup.add(basin2Oil, basin2Surf);
        pitLiquidsGroup.add(makeBox(4.75, 0.22, innerSpanZ - 0.12, mats.waterClear, bx, -3.19, 0, false));
      } else {
        pitLiquidsGroup.add(
          makeBox(4.8, lh, innerSpanZ - 0.1, oilMat, bx, -3.05 + lh / 2, 0, false),
          makeBox(4.75, 0.32, innerSpanZ - 0.14, mats.waterClear, bx, -3.24, 0, false),
          makeBox(0.75, 0.85, innerSpanZ - 0.18, stdMat(0x4a3525, { roughness: 0.7, transparent: true, opacity: 0.65 }), -4.52, -4.1, 0, false)
        );
      }
      const basket = new THREE.Group();
      basket.position.set(bx, -0.58, -1.65);
      basket.add(makeBox(1.15, 0.72, 1.05, mats.steelDark, 0, 0, 0));
      for (let mi = 0; mi < 5; mi++) basket.add(makeBox(1.02, 0.03, 0.03, mats.steelSS, 0, -0.26 + mi * 0.14, 0.54));
      basket.add(makeBox(1.24, 0.08, 1.12, mats.steelDark, 0, 0.39, 0));
      bg.add(basket);
      bg.add(
        makeCyl(0.11, 0.11, 2.55, mats.steelSS, bx, -1.25, -2.25, 14),
        makeCyl(0.16, 0.24, 0.35, mats.steelDark, bx, -2.45, -2.25, 16)
      );
      if (bIdx === 0) {
        bg.add(
          makeCyl(0.09, 0.09, 4.35, mats.steelDark, -3.58, -2.25, 0.9, 12),
          makeCyl(0.16, 0.22, 0.26, mats.steelDark, -3.58, -4.35, 0.9, 14),
          makeCyl(0.075, 0.075, 2.75, stdMat(0x1f8a45, { roughness: 0.4 }), bx + 0.95, -1.45, -1.8, 12)
        );
      } else {
        bg.add(
          makeCyl(0.11, 0.11, 2.55, mats.steelSS, bx, -1.25, -2.25, 14),
          makeCyl(0.16, 0.24, 0.35, mats.steelDark, bx, -2.45, -2.25, 16)
        );
      }
      g.add(
        makeBox(0.95, 0.08, 0.95, mats.steelSS, bx, 0.36, 1.85),
        makeBox(0.98, 0.05, 0.08, mats.safetyY, bx, 0.42, 1.4),
        makeCyl(0.09, 0.09, 1.55, mats.steelSS, bx - 1.25, 0.95, -2.55, 12),
        makeCyl(0.13, 0.09, 0.25, mats.steelDark, bx - 1.25, 1.72, -2.38, 12)
      );

      const signCanvas = document.createElement('canvas');
      signCanvas.width = 360;
      signCanvas.height = 80;
      const sx = signCanvas.getContext('2d')!;
      sx.fillStyle = '#12365e';
      sx.fillRect(0, 0, 360, 80);
      sx.fillStyle = '#ffffff';
      sx.textAlign = 'center';
      sx.font = '700 34px Arial';
      sx.fillText(arName, 180, 36);
      sx.font = '500 22px Arial';
      sx.fillText(bskTag, 180, 66);
      const sTex = new THREE.CanvasTexture(signCanvas);
      sTex.colorSpace = THREE.SRGBColorSpace;
      const tg2 = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.4), new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.55 }));
      tg2.position.set(bx, 0.55, -pitD / 2 - 0.3);
      g.add(tg2, makeBox(0.06, 0.55, 0.06, mats.steelDark, bx - 0.8, 0.27, -pitD / 2 - 0.3), makeBox(0.06, 0.55, 0.06, mats.steelDark, bx + 0.8, 0.27, -pitD / 2 - 0.3));
      g.add(makeCyl(0.13, 0.13, 0.95, mats.steelDark, bx, 0.05, -2.55, 12));
      g.add(bg);
      register(
        bg,
        bskTag.replace('BSK', 'BASIN'),
        `${arName} (${bskTag})`,
        'FIN',
        [
          ['الوظيفة', 'استقبال الشحنة من الصهريج بالجاذبية'],
          ['سلة الشوائب', `${bskTag} خشنة 12 مم + DC-101 Downcomer`],
          ['التجهيزات', `${bIdx === 0 ? 'قمع HOP-101 + ميل 1:20 للحمأة + WP-101 + VT-1111' : 'RH-102 + VT-1127 + سحب الزيت P-103'}`],
          ['الدخول', 'اضغط للدخول 360° داخل الحوض'],
        ]
      );
      bg.userData.hotspotIndex = hi;
    });

    // HOP-101 (DS-001 Rev P2: 1.70 x 1.00 x 1.60 m Receiving Hopper over Pit C1 + BSK-101A/B + Twin 6" DC-101A/B)
    const hop = new THREE.Group();
    hop.position.set(-2.2, 0.0, -1.65);
    hop.add(
      makeBox(2.4, 0.22, 0.32, mats.pitConcrete, 0, -0.11, -0.68),
      makeBox(2.4, 0.22, 0.32, mats.pitConcrete, 0, -0.11, 0.68),
      makeBox(0.35, 0.22, 1.06, mats.pitConcrete, -1.03, -0.11, 0),
      makeBox(0.35, 0.22, 1.06, mats.pitConcrete, 1.03, -0.11, 0)
    );
    hop.add(
      makeBox(1.82, 0.035, 0.08, mats.steelDark, 0, 0.015, -0.52),
      makeBox(1.82, 0.035, 0.08, mats.steelDark, 0, 0.015, 0.52),
      makeBox(0.08, 0.035, 1.06, mats.steelDark, -0.87, 0.015, 0),
      makeBox(0.08, 0.035, 1.06, mats.steelDark, 0.87, 0.015, 0),
      makeBox(1.72, 0.5, 0.025, mats.steelDark, 0, -0.25, -0.5),
      makeBox(1.72, 0.5, 0.025, mats.steelDark, 0, -0.25, 0.5),
      makeBox(0.025, 0.5, 1.02, mats.steelDark, -0.86, -0.25, 0),
      makeBox(0.025, 0.5, 1.02, mats.steelDark, 0.86, -0.25, 0),
      makeBox(1.68, 0.02, 0.06, mats.steelSS, 0, -0.47, -0.47),
      makeBox(1.68, 0.02, 0.06, mats.steelSS, 0, -0.47, 0.47),
      makeBox(0.06, 0.02, 0.98, mats.steelSS, -0.82, -0.47, 0),
      makeBox(0.06, 0.02, 0.98, mats.steelSS, 0.82, -0.47, 0),
      makeBox(0.06, 0.015, 0.98, mats.steelSS, 0, -0.47, 0),
      makeBox(0.015, 0.05, 0.98, mats.steelSS, 0, -0.5, 0)
    );
    const hopCover = makeBox(1.82, 0.045, 1.12, stdMat(0x475569, { roughness: 0.4 }), 0, 0.055, 0);
    const hopHandle = makeBox(0.28, 0.05, 0.05, mats.safetyY, 0, 0.09, 0.48);
    hop.add(hopCover, hopHandle);
    pitCutawayObjs.push(hopCover, hopHandle);
    [-0.425, 0.425].forEach((bxOff) => {
      const bsk = new THREE.Group();
      bsk.position.set(bxOff, -0.32, 0);
      bsk.add(
        makeBox(0.835, 0.04, 0.98, mats.steelDark, 0, -0.13, 0),
        makeBox(0.835, 0.04, 0.04, mats.steelSS, 0, 0.13, -0.47),
        makeBox(0.835, 0.04, 0.04, mats.steelSS, 0, 0.13, 0.47),
        makeBox(0.04, 0.04, 0.94, mats.steelSS, -0.395, 0.13, 0),
        makeBox(0.04, 0.04, 0.94, mats.steelSS, 0.395, 0.13, 0),
        makeBox(0.04, 0.28, 0.04, mats.steelSS, -0.395, 0, -0.47),
        makeBox(0.04, 0.28, 0.04, mats.steelSS, 0.395, 0, -0.47),
        makeBox(0.04, 0.28, 0.04, mats.steelSS, -0.395, 0, 0.47),
        makeBox(0.04, 0.28, 0.04, mats.steelSS, 0.395, 0, 0.47),
        makeBox(0.55, 0.035, 0.035, mats.safetyY, 0, 0.18, 0)
      );
      hop.add(bsk);
    });
    const pyrFrontBack = makeBox(1.1, 0.96, 0.03, mats.steelDark, 0, -0.97, 0.36);
    pyrFrontBack.rotation.x = 0.26;
    const pyrBack = makeBox(1.1, 0.96, 0.03, mats.steelDark, 0, -0.97, -0.36);
    pyrBack.rotation.x = -0.26;
    const pyrLeft = makeBox(0.03, 1.12, 0.72, mats.steelDark, -0.55, -0.97, 0);
    pyrLeft.rotation.z = -0.56;
    const pyrRight = makeBox(0.03, 1.12, 0.72, mats.steelDark, 0.55, -0.97, 0);
    pyrRight.rotation.z = 0.56;
    hop.add(pyrFrontBack, pyrBack, pyrLeft, pyrRight);
    pitCutawayObjs.push(pyrBack);
    hop.add(
      makeBox(0.5, 0.16, 0.5, mats.steelDark, 0, -1.52, 0),
      makeBox(0.45, 0.55, 0.03, stdMat(0xd97706, { roughness: 0.45 }), 0, -0.95, 0.24),
      makeCyl(0.085, 0.085, 0.95, mats.steelSS, -0.15, -2.05, 0, 12),
      makeCyl(0.085, 0.085, 0.95, mats.steelSS, 0.15, -2.05, 0, 12),
      makeCyl(0.11, 0.14, 0.18, mats.steelDark, -0.15, -2.52, 0, 12),
      makeCyl(0.11, 0.14, 0.18, mats.steelDark, 0.15, -2.52, 0, 12)
    );
    g.add(hop);
    register(hop, 'HOP-101', 'قمع الاستقبال HOP-101 + السلتان BSK-101A/B + فاصلا DC-101A/B', 'FIN', [
      ['الأبعاد', 'طوق 1.70×1.00×0.50 م + هرم 0.95 م (58°/75°) + رقبة 0.50×0.50 م (إجمالي 1.60 م)'],
      ['السلال', '2 × BSK-101A/B ستانلس 316L (835×980×300 مم · ثقوب 12 مم · 40.3% مفتوحة)'],
      ['المقعد', 'حافة مسطحة 60×10 + فاصل مركزي T لمنع مرور المخلفات (بدون تجاوز)'],
      ['النزول والغطاء', 'أنبوبا DC-101A/B قطر 6" إلى C1 + غطاء بمفصلات وقفل + تأريض M12'],
    ]);
    g.add(makeCyl(0.08, 0.08, 0.55, mats.steelSS, -2.2, 0.45, 2.5, 10));
    g.add(makeCyl(0.07, 0.07, 1.45, mats.steelSS, 0, 0.88, -2.4, 10));

    const earthBeaconMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.4 });
    const levelHornBeaconMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.35 });
    const bayPanel = new THREE.Group();
    bayPanel.position.set(5.85, 0, -3.25);
    bayPanel.add(
      makeCyl(0.06, 0.08, 1.85, mats.steelDark, 0, 0.92, 0, 10),
      makeBox(0.45, 0.58, 0.18, mats.greyBox, 0, 1.45, 0),
      placeMesh(new THREE.SphereGeometry(0.11, 12, 10), earthBeaconMat, 0, 1.98, 0.08),
      placeMesh(new THREE.SphereGeometry(0.11, 12, 10), levelHornBeaconMat, 0, 1.98, -0.08),
      makeBox(0.14, 0.2, 0.12, mats.safetyY, 0.24, 1.15, 0)
    );
    g.add(bayPanel);
    register(bayPanel, 'XL-101', 'لوحة تأريض وإنذار مستوى التانك LIT-101 / XL-101', 'FIN', [
      ['الوظيفة', 'تحقق التأريض الأرضي للصهريج + بوق وضوء إنذار امتلاء الحفرة'],
      ['المستشعر', 'LIT-101 + LI-101 على T-101'],
    ]);

    const hd = makeCyl(0.13, 0.13, 6.7, mats.steelDark, -0.95, 0.55, -2.55, 14);
    hd.rotation.z = Math.PI / 2;
    g.add(hd);
    [-3.9, -0.95, 2.2].forEach((bx) => g.add(makeBox(0.1, 0.1, 0.3, mats.steelDark, bx, 0.5, -2.7)));

    const ladX = -pitW / 2 + 0.55;
    for (let li = 0; li < 11; li++) g.add(makeBox(0.48, 0.04, 0.05, mats.steelDark, ladX, -0.15 - li * 0.3, pitD / 2 - 0.55));
    g.add(
      makeBox(0.05, 3.3, 0.05, mats.steelDark, ladX - 0.2, -1.55, pitD / 2 - 0.55),
      makeBox(0.05, 3.3, 0.05, mats.steelDark, ladX + 0.2, -1.55, pitD / 2 - 0.55),
      buildRailing(mats, -pitW / 2 - 0.25, -pitD / 2 - 0.25, pitW / 2 + 0.25, pitD / 2 + 0.25, 0.35, 1.05, [2])
    );

    // Underground open-top dry pump gallery (11.8 x 4.9 m bay)
    const FY = -3.15;
    const cb = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(boxUV(w, h, d, 2.6), mats.pitConcrete);
      o.position.set(x, y, z);
      o.castShadow = false;
      o.receiveShadow = true;
      g.add(o);
      return o;
    };
    cb(11.2, 0.25, 5.05, 0, FY - 0.12, 5.625);
    cb(0.35, 3.4, 5.05, -5.425, -1.7, 5.625);
    cb(0.35, 3.4, 5.05, 5.425, -1.7, 5.625);
    cb(11.2, 3.4, 0.35, 0, -1.7, 7.975);

    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 4.7),
      new THREE.MeshStandardMaterial({ color: 0x56645f, roughness: 0.36, metalness: 0.08 })
    );
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, FY + 0.008, 5.55);
    fl.receiveShadow = true;
    g.add(fl);
    [6.65, 7.78].forEach((z) => {
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 0.09), new THREE.MeshBasicMaterial({ color: 0xf2b705 }));
      ln.rotation.x = -Math.PI / 2;
      ln.position.set(0, FY + 0.012, z);
      g.add(ln);
    });

    const stm = new THREE.MeshStandardMaterial({
      map: tex.stainDecal,
      transparent: true,
      roughness: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const stain = (w: number, x: number, z: number, ry: number) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.5), stm);
      p.position.set(x, FY + 0.75, z);
      p.rotation.y = ry;
      g.add(p);
    };
    stain(10.5, 0, 3.12, 0);
    stain(10.5, 0, 7.79, Math.PI);
    stain(4.7, -5.24, 5.55, Math.PI / 2);
    stain(4.7, 5.24, 5.55, -Math.PI / 2);

    // Narrow open-top inspection catwalk grating along North wall only, leaving pumps below clearly visible from above!
    const grt = new THREE.Mesh(
      new THREE.PlaneGeometry(9.8, 1.35),
      new THREE.MeshStandardMaterial({
        map: tex.gratingAlpha,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        color: 0x9aa2a8,
        metalness: 0.85,
        roughness: 0.32,
      })
    );
    grt.rotation.x = -Math.PI / 2;
    grt.position.set(0, 0.03, 3.85);
    g.add(grt);
    g.add(makeBox(9.8, 0.15, 0.12, mats.steelDark, 0, -0.05, 3.2), makeBox(9.8, 0.15, 0.12, mats.steelDark, 0, -0.05, 4.5));
    g.add(buildRailing(mats, -5.5, 3.15, 5.5, 8.05, 0.12, 1.08, [0]));
    const galStair = buildStaircase(mats, 3.25, 3.1, 0.92);
    galStair.position.set(2.85, FY + 0.02, 7.25);
    galStair.rotation.y = -Math.PI / 2;
    g.add(galStair);

    const sumpx = -3.75;
    g.add(
      makeBox(0.85, 0.08, 0.85, mats.waterClear, sumpx, FY + 0.04, 7.45),
      makeBox(0.96, 0.14, 0.96, mats.steelDark, sumpx, FY + 0.1, 7.45),
      makeCyl(0.16, 0.16, 0.42, mats.blueMotor, sumpx, FY + 0.32, 7.45, 14),
      makeCyl(0.05, 0.05, 3.55, mats.steelSS, sumpx, FY + 1.95, 7.45, 10)
    );
    const efFan = new THREE.Group();
    efFan.position.set(-3.9, 0.55, 7.6);
    efFan.add(
      makeCyl(0.2, 0.2, 3.4, mats.steelSS, 0, -1.7, 0, 14),
      makeCyl(0.32, 0.28, 0.48, mats.blueMotor, 0, 0.2, 0, 16),
      makeCyl(0.45, 0.22, 0.22, mats.steelDark, 0, 0.55, 0, 16)
    );
    g.add(efFan);
    register(efFan, 'EF-101', 'مروحة سحب الغازات EF-101 و طلمبة الحوض P-105 — ممر الطرمبات', 'FIN', [
      ['الخدمة', 'سحب الأبخرة الثقيلة من أرضية الممر الجاف ← تصريف آمن'],
      ['الطوارئ', 'طلمبة الغمر P-105 ← خط 3"-DR-1112 إلى TK-901'],
      ['الكواشف', 'كاشفا غاز GD-101 / GD-102 + إنذار مدخل الممر XA-106'],
    ]);
    g.add(
      makeBox(0.22, 0.26, 0.12, mats.safetyY, -2.5, FY + 0.55, 7.92),
      makeBox(0.22, 0.26, 0.12, mats.safetyY, 2.2, FY + 0.55, 7.92),
      placeMesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7 }), 2.25, 1.35, 7.95)
    );

    const ulink = new THREE.Group();
    ulink.position.set(0, FY + 0.95, 3.55);
    const uCyl = makeCyl(0.11, 0.11, 3.2, mats.steelSS, 0, 0, 0, 14);
    uCyl.rotation.z = Math.PI / 2;
    ulink.add(
      uCyl,
      makeCyl(0.11, 0.11, 0.65, mats.steelSS, -1.6, 0, -0.32, 12),
      makeCyl(0.11, 0.11, 0.65, mats.steelSS, 1.6, 0, -0.32, 12),
      placeMesh(new THREE.TorusGeometry(0.19, 0.03, 6, 14), stdMat(0xc62828), -0.75, 0.26, 0),
      placeMesh(new THREE.TorusGeometry(0.19, 0.03, 6, 14), stdMat(0xc62828), 0.75, 0.26, 0)
    );
    ulink.children[1].rotation.x = Math.PI / 2;
    ulink.children[2].rotation.x = Math.PI / 2;
    g.add(ulink);
    register(ulink, 'U-LINK', 'وصلة موازنة C1↔C2 (WP-104 + DBB MV-115/MV-116 LC)', 'FIN', [
      ['المقاس', '8" U-LINK مع صمامات عزل مزدوجة MV-115 / MV-116 (LC)'],
      ['العينة', 'محبس تنفيس SP-102'],
    ]);

    [-2.6, -0.2, 2.4].forEach((x) => {
      const l = new THREE.PointLight(0xfff0d8, 1.8, 9, 2);
      l.position.set(x, -0.7, 5.6);
      g.add(l);
      pitLights.push({ l, i: 1.8 });
      g.add(makeBox(0.9, 0.1, 0.25, new THREE.MeshStandardMaterial({ color: 0xfffbe8, emissive: 0xfff2c8, emissiveIntensity: 1.4 }), x, -0.34, 5.6));
    });
    const pl1 = new THREE.PointLight(0xfff3dd, 2.2, 13, 1.6);
    pl1.position.set(-2.0, -0.5, 0);
    const pl2 = new THREE.PointLight(0xfff3dd, 2.0, 13, 1.6);
    pl2.position.set(2.0, -0.5, 0);
    g.add(pl1, pl2);
    pitLights.push({ l: pl1, i: 2.2 }, { l: pl2, i: 2.0 });

    [-3.5, -2.2, -0.9, 0.4, 1.7, 3].forEach((x) => {
      const sp2 = makeCyl(0.13, 0.13, 2.15, mats.steelDark, x, -2.6, 3.325, 16);
      sp2.rotation.x = Math.PI / 2;
      g.add(sp2, placeMesh(new THREE.TorusGeometry(0.2, 0.04, 8, 16), mats.steelDark, x, -2.6, 3.45));
      g.add(
        makeBox(0.3, 0.4, 0.12, mats.greyBox, x, -1.7, 3.26),
        makeBox(0.06, 0.06, 0.04, new THREE.MeshStandardMaterial({ color: 0x22dd55, emissive: 0x22dd55, emissiveIntensity: 1.2 }), x, -1.55, 3.33),
        makeCyl(0.19, 0.19, 0.48, mats.steelSS, x, -2.55, 4.15, 12)
      );
    });
    [[-2, -2.2], [0, -2.2], [2, -2.2]].forEach((pp) => g.add(makeCyl(0.11, 0.11, 2.6, mats.steelDark, pp[0], -1.3, pp[1], 12)));

    plant.add(g);
    g.userData.isPit = true;
    g.userData.pitDepth = pitH;
    register(g, 'T-101', 'حفرة الاستقبال T-101 (Receiving Pit) — PS-01', 'FIN', [
      ['الأبعاد (Scenario B)', '11.8 × 6.3 م مسقوف + ممر جاف مفتوح 11.8 × 4.9 م · عمق ≈3.3 م'],
      ['الاستقبال', 'HOP-101 (1.7×1.0 م) على لسان RU (3.5 م) + سلال BSK-101A/B + DC-101A/B'],
      ['الموازنة والتهوية', 'U-LINK (MV-115/116) · فتحات RH-101/102 · هوايات VT-1111/1127'],
      ['السلامة', 'درج ISO 14122-3 · EF-101 · GD-101/102 · LIT-101/XL-101 · طلمبة P-105'],
      ['المضخات', 'P-101 حمأة · P-102 ماء حر · P-103 زيت 80 م³/س · مصافي ST-101..103'],
      ['المرجع', 'Scenario B · PS01-LAY-001 Rev.7 · GEN-LAY-001'],
    ]);
    addLabel('T-101 RECEIVING PIT', PIT_X, 2.8, PIT_Z, '', 'T-101');
    addLabel('حوض استقبال 1', PIT_X - 2.2, 1.6, PIT_Z);
    addLabel('حوض استقبال 2', PIT_X + 2.2, 1.6, PIT_Z);
    [
      ['بئر الحمأة (-4.63 م) + سحب P-101', PIT_X - 3.6, -3.9, PIT_Z + 0.4],
      ['حوض C1 · قاع مائل 1:20 (-3.19 ➔ -3.45 م)', PIT_X - 1.5, -2.95, PIT_Z],
      ['جدار الهدّار الفاصل (Crest -1.90 م)', PIT_X, -1.65, PIT_Z],
      ['حوض الزيت C2 (-3.30 م) + سحب P-103', PIT_X + 2.2, -2.85, PIT_Z],
      ['محابس سحب المياه WP-102a/b/c', PIT_X - 1.4, -2.25, PIT_Z + 2.5],
      ['سلال الشوائب BSK-101A/B + DC-101', PIT_X - 2.0, -0.4, PIT_Z - 1.65],
      ['وصلة التوازن U-LINK (MV-115/116)', PIT_X, -1.85, PIT_Z + 3.55],
      ['غرفة الطرمبات P-101 / P-102 / P-103', PIT_X, -2.1, PIT_Z + 5.8],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => pitCutawayOn;
    });

    // At-grade Wash-Water System TK-106 (10 m3) + P-106 (18 m3/h, 4 kW) + HS-1/HS-2 Hose Stations (E of TK-901)
    const tk106 = buildTank(ctx, -43.0, 18.2, { r: 1.15, h: 2.8, cone: 0, leg: 0.25, level: 0.72, liq: 0x38bdf8, water: false, skipAgitator: true });
    register(tk106, 'TK-106', 'خزان مياه الغسيل TK-106 (≈10 م³) — PS-01', 'FIN', [
      ['السعة', '≈ 10 م³ (PE / GRP)'],
      ['الخدمة', 'مياه غسيل الحفرة والسلال ومحطات HS-1 / HS-2'],
      ['المضخة', 'P-106 : 18 م³/س · 4 kW'],
    ]);
    addLabel('TK-106 · 10 m³', -43.0, 4.2, 18.2, '', 'TK-106');
    buildPumpSkid(ctx, -43.0, 21.6, Math.PI / 2, { id: 'P-106', name: 'طلمبة غسيل PS-01 (P-106)', status: 'FIN', rows: [['التدفق', '18 م³/س'], ['القدرة', '4 kW'], ['الخدمة', 'تغذية خراطيم الغسيل HS-1/HS-2']] });
    [
      [PIT_X - 4.2, PIT_Z + 3.6],
      [PIT_X + 4.2, PIT_Z + 3.6],
    ].forEach(([hx, hz]) => {
      const reel = new THREE.Group();
      reel.position.set(hx, 0.12, hz);
      reel.add(
        makeCyl(0.05, 0.05, 1.05, mats.steelDark, 0, 0.52, 0, 8),
        makeCyl(0.28, 0.28, 0.24, mats.fireRed, 0, 0.92, 0, 16)
      );
      reel.children[1].rotation.z = Math.PI / 2;
      plant.add(reel);
    });

    const galPumpsY = -3.15;
    const galPumpsZ = PIT_Z + 5.25;
    buildPumpSkid(ctx, PIT_X - 3.8, galPumpsZ, -Math.PI / 2, { y: galPumpsY, id: 'P-101', name: 'مضخات الحمأة P-101A/B', rows: [['النوع', 'lobe (1+1) + PSV + ST-101'], ['الخدمة', 'حمأة → SK-901 (4"-SL-1120)'], ['التدفق', '20–30 م³/س [A]']], status: 'FIN' });
    buildPumpSkid(ctx, PIT_X - 2.3, galPumpsZ, -Math.PI / 2, { y: galPumpsY, id: 'P-101', name: 'مضخات الحمأة P-101A/B', rows: [['النوع', 'lobe (1+1) + PSV + ST-101'], ['الخدمة', 'حمأة → SK-901 (4"-SL-1120)'], ['التدفق', '20–30 م³/س [A]']], status: 'FIN' });
    buildPumpSkid(ctx, PIT_X - 0.8, galPumpsZ, -Math.PI / 2, { y: galPumpsY, id: 'P-102', name: 'مضخات الماء الحر P-102A/B', rows: [['النوع', 'submersible (1+1) + ST-102'], ['الخدمة', 'ماء حر → TK-901'], ['التدفق', '≥ 40 م³/س']], status: 'FIN' });
    buildPumpSkid(ctx, PIT_X + 0.7, galPumpsZ, -Math.PI / 2, { y: galPumpsY, id: 'P-102', name: 'مضخات الماء الحر P-102A/B', rows: [['النوع', 'submersible (1+1) + ST-102'], ['الخدمة', 'ماء حر → TK-901'], ['التدفق', '≥ 40 م³/س']], status: 'FIN' });
    buildPumpSkid(ctx, PIT_X + 2.2, galPumpsZ, -Math.PI / 2, { y: galPumpsY, id: 'P-103', name: 'مضخات الزيت P-103A/B', rows: [['النوع', 'rotary lobe 80 م³/س'], ['التشغيل', 'DOL + integral PSV + PSH'], ['الخدمة', 'زيت → ST-201 → PS-02']], status: 'FIN' });
    buildPumpSkid(ctx, PIT_X + 3.7, galPumpsZ, -Math.PI / 2, { y: galPumpsY, id: 'P-103', name: 'مضخات الزيت P-103A/B', rows: [['النوع', 'rotary lobe 80 م³/س'], ['التشغيل', 'DOL + integral PSV + PSH'], ['الخدمة', 'زيت → ST-201 → PS-02']], status: 'FIN' });

    // Full-Cycle Unloading 50t Road Tanker in RU Lay-by (3.5 m wide at Z = 3.25) — ZERO REVERSING, clockwise loop exit!
    const RU_X = PIT_X; // -48.1
    const RU_Z = 3.25;
    const tanker = buildRoadTanker(mats, 0xf2f2ec, 0xd8dfe4, { liqColor: 0x92400e, liqEmissive: 0x451a03 });
    const unloadShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 11.8),
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    unloadShadow.rotation.x = -Math.PI / 2;
    unloadShadow.position.set(0, 0.02, 0.2);
    tanker.add(unloadShadow);
    tanker.rotation.y = -Math.PI / 2; // nose East (+X)
    tanker.position.set(RU_X, 0.14, RU_Z);
    plant.add(tanker);
    barrierVehicles.push(tanker);

    const unloadChocks = [
      makeBox(0.24, 0.18, 0.32, mats.safetyY, RU_X + 3.0, 0.14, RU_Z - 1.25),
      makeBox(0.24, 0.18, 0.32, mats.safetyY, RU_X + 3.0, 0.14, RU_Z + 1.25),
    ];
    unloadChocks.forEach((c) => {
      c.visible = false;
      plant.add(c);
    });

    // Receiving Operator & Tanker Driver (exits cab right/south side onto pit apron away from Spine Road)
    const unloadDriver = buildPerson(anim, RU_X + 3.55, 0.12, RU_Z + 1.65, Math.PI, {
      vest: true,
      vestColor: 0xff6a00,
      hat: 0xf2c200,
      shirt: 0x2f4f73,
      wrench: true,
      beard: true,
      skin: 0xb9825d,
      externalAnim: true,
    });
    unloadDriver.visible = false;
    plant.add(
      unloadDriver,
      buildPerson(anim, PIT_X + 4.9, 0.12, PIT_Z - 1.6, -Math.PI * 0.65, {
        vest: true,
        vestColor: 0xc8ef1a,
        hat: 0xffffff,
        shirt: 0x3b5878,
        clipboard: true,
        radio: true,
        skin: 0xd6a07b,
      })
    );

    const ss1 = buildSafetyShower(mats);
    ss1.position.set(-41.5, 0.1, 6.2);
    plant.add(ss1);
    [
      [PIT_X - 4.7, PIT_Z - 3.3],
      [PIT_X + 4.7, PIT_Z - 3.3],
    ].forEach(([bx2, bz2]) => plant.add(makeCyl(0.11, 0.11, 0.95, mats.safetyY, bx2, 0.48, bz2, 10)));

    const setTankerLiquid = tanker.userData.setLiquidState as (frac: number, pouringIn: boolean, t?: number) => void;

    register(tanker, 'ROAD TANKER', 'صهريج النقل (Road Tanker 50 t) — لسان RU', 'FIN', [
      ['السعة', '50 طن'],
      ['الخام الوارد', '≈ 407 طن/يوم ≈ 8.1 صهريج'],
      ['الحركة', 'دخول أمامي من G1 ← توقف في لسان RU (بدون رجوع للخلف) ← دوران بالحلقة الشرقية ← خروج G1'],
    ]);
    const unloadLabel = addLabel('صهريج الخام · لسان RU', RU_X, 5.4, RU_Z, '', 'ROAD TANKER');
    unloadLabel.dyn = () => true;
    let lastUnloadLbl = '';

    // Route flexible unloading hose from tanker manifold over north curb into open Basin 2
    const pourX = PIT_X + 2.4; // -45.7
    const pourZ = PIT_Z + 0.6; // 8.9
    const pourTopY = -0.32;
    const s101Pipe = buildPipe(
      ctx,
      'S-101',
      [[RU_X - 1.1, 1.45, RU_Z + 1.15], [RU_X - 0.3, 1.05, RU_Z + 2.1], [pourX, 0.68, PIT_Z - 1.2], [pourX, 0.48, pourZ], [pourX, pourTopY, pourZ]],
      0x2a2a2a,
      {
        r: 0.16,
        ps: 0.85,
        gap: 0.82,
        v: 1.7,
        pc: 0xf59e0b,
        info: {
          name: 'Stream 101 — خام وارد (raw feed)',
          status: 'FIN',
          rows: [
            ['من → إلى', 'صهريج (لسان RU) → قمع HOP-101 / حفرة T-101'],
            ['الحالة', 'سائل (زيت/ماء)'],
            ['درجة الحرارة', '10–38 °C'],
            ['التدفق', '407.4 طن/يوم · 75 م³/س'],
            ['قطر الخط', 'hose [A]'],
          ],
        },
      }
    );
    const s101Flow = flows[flows.length - 1];
    s101Pipe.visible = false;
    s101Flow.muted = true;

    const pourGroup = new THREE.Group();
    const pourJetGeo = new THREE.CylinderGeometry(0.14, 0.21, 1, 16);
    pourJetGeo.translate(0, -0.5, 0);
    const pourJetMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.65,
      roughness: 0.1,
      clearcoat: 1.0,
      envMapIntensity: 0.5,
    });
    const pourJet = new THREE.Mesh(pourJetGeo, pourJetMat);
    pourJet.position.set(pourX, pourTopY, pourZ);

    const dropGeo = new THREE.SphereGeometry(0.095, 10, 8);
    const pourDrops: THREE.Mesh[] = [];
    for (let di = 0; di < 6; di++) {
      const dm = new THREE.Mesh(dropGeo, pourJetMat);
      dm.position.set(pourX + (di % 2 === 0 ? 0.13 : -0.13), pourTopY - 0.3, pourZ + (di % 3 === 0 ? 0.12 : -0.1));
      pourGroup.add(dm);
      pourDrops.push(dm);
    }

    const rippleMat1 = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const rippleMat2 = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    const ripple1 = placeMesh(new THREE.RingGeometry(0.22, 0.42, 28), rippleMat1, pourX, -2.4, pourZ, false);
    ripple1.rotation.x = -Math.PI / 2;
    const ripple2 = placeMesh(new THREE.RingGeometry(0.22, 0.42, 28), rippleMat2, pourX, -2.39, pourZ, false);
    ripple2.rotation.x = -Math.PI / 2;
    pourGroup.add(pourJet, ripple1, ripple2);
    pourGroup.visible = false;
    plant.add(pourGroup);

    // Scenario B traffic: enter G1 IN -> pull forward into RU lay-by (NO REVERSING) -> pull out onto Spine -> Clockwise Loop -> Spine OUT -> G1 OUT
    const uEnterMeta = buildSegMeta([[-65.2, 42.0], [-65.2, -0.25], [-55.0, -0.25], [-51.8, 1.8], [RU_X, RU_Z]]);
    const uWalkToPitMeta = buildSegMeta([[RU_X + 3.55, RU_Z + 1.65], [RU_X + 0.5, RU_Z + 2.0], [RU_X - 1.2, PIT_Z - 1.8]]);
    const uWalkToCabMeta = buildSegMeta([[RU_X - 1.2, PIT_Z - 1.8], [RU_X + 0.5, RU_Z + 2.0], [RU_X + 3.55, RU_Z + 1.65]]);
    const uExitMeta = buildSegMeta([
      [RU_X, RU_Z],
      [-39.0, -0.25],
      [LOOP_W_X, -0.25],
      [LOOP_W_X, LOOP_N_Z],
      [LOOP_E_X, LOOP_N_Z],
      [LOOP_E_X, LOOP_S_Z],
      [LOOP_W_X, LOOP_S_Z],
      [LOOP_W_X, -3.75],
      [-55.0, -3.75],
      [-65.2, -3.75],
      [-65.2, -48.0],
    ]);
    const uScratch = { x: 0, z: 0, dx: 0, dz: 0 };
    const U_CYCLE = 48.0;
    let uYaw = -Math.PI / 2;
    let uDriverYaw = Math.PI;

    focusUnloadingOperation = () => {
      if (unloadCycleTime < 15.8 || unloadCycleTime > 27.5) {
        unloadCycleTime = 16.2;
        uYaw = -Math.PI / 2;
      }
    };

    anim.push((t, dt) => {
      unloadCycleTime = (unloadCycleTime + dt) % U_CYCLE;
      const ph = unloadCycleTime;

      let showHose = false;
      let showChocks = false;
      let chockAlpha = 0;
      let tankLevel = 0.95;
      let lbl = 'صهريج الخام · قادم لبوابة G1';

      if (ph < 9.5) {
        lbl = 'صهريج الخام · دخول G1 ← لسان RU';
        sampleSeg(uEnterMeta, easeInOut(ph / 9.5), uScratch);
        tanker.position.set(uScratch.x, 0.14, uScratch.z);
        const tgtYaw = Math.atan2(-uScratch.dx, -uScratch.dz);
        uYaw = ph < 0.08 ? tgtYaw : turnYawToward(uYaw, tgtYaw, 5.2, dt);
        tanker.rotation.y = uYaw;
        unloadDriver.visible = false;
        tankLevel = 0.96;
      } else if (ph < 33.5) {
        tanker.position.set(RU_X, 0.14, RU_Z);
        uYaw = turnYawToward(uYaw, -Math.PI / 2, 7.0, dt);
        tanker.rotation.y = uYaw;

        if (ph < 10.3) {
          showChocks = true;
          chockAlpha = (ph - 9.5) / 0.8;
        } else if (ph < 32.7) {
          showChocks = true;
          chockAlpha = 1;
        } else {
          showChocks = true;
          chockAlpha = Math.max(0, 1 - (ph - 32.7) / 0.8);
        }

        if (ph < 10.3) {
          lbl = 'صهريج الخام · تثبيت المصدات في RU';
          unloadDriver.visible = false;
          tankLevel = 0.96;
        } else if (ph < 11.3) {
          lbl = 'صهريج الخام · نزول السواق';
          const k = easeInOut((ph - 10.3) / 1.0);
          unloadDriver.visible = true;
          unloadDriver.position.set(RU_X + 3.55, 0.72 + (0.12 - 0.72) * k, RU_Z + 1.2 + 0.45 * k);
          uDriverYaw = Math.PI;
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverIdle(unloadDriver, t, false);
          tankLevel = 0.96;
        } else if (ph < 14.8) {
          lbl = 'صهريج الخام · السواق يوصّل الخرطوم';
          const u = (ph - 11.3) / 3.5;
          sampleSeg(uWalkToPitMeta, u, uScratch);
          unloadDriver.visible = true;
          unloadDriver.position.set(uScratch.x, 0.12, uScratch.z);
          uDriverYaw = turnYawToward(uDriverYaw, Math.atan2(-uScratch.dx, -uScratch.dz), 8.0, dt);
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverWalk(unloadDriver, u * 24);
          tankLevel = 0.96;
        } else if (ph < 15.8) {
          lbl = 'صهريج الخام · توصيل بفتحة الاستقبال';
          unloadDriver.visible = true;
          unloadDriver.position.set(RU_X - 1.2, 0.12, PIT_Z - 1.8);
          uDriverYaw = turnYawToward(uDriverYaw, Math.PI, 8.0, dt);
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverIdle(unloadDriver, t, true);
          if (ph >= 15.4) showHose = true;
          tankLevel = 0.96;
        } else if (ph < 28.0) {
          const drainFrac = (ph - 15.8) / 12.2;
          tankLevel = 0.96 - drainFrac * 0.88;
          lbl = `صهريج الخام · جاري التفريغ ↓ ${Math.round(tankLevel * 100)}%`;
          showHose = true;
          unloadDriver.visible = true;
          unloadDriver.position.set(RU_X - 1.2, 0.12, PIT_Z - 1.8);
          uDriverYaw = turnYawToward(uDriverYaw, Math.PI, 6.0, dt);
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverIdle(unloadDriver, t, false);
        } else if (ph < 29.0) {
          lbl = 'صهريج الخام · فصل الخرطوم';
          tankLevel = 0.08;
          if (ph < 28.6) showHose = true;
          unloadDriver.visible = true;
          unloadDriver.position.set(RU_X - 1.2, 0.12, PIT_Z - 1.8);
          uDriverYaw = turnYawToward(uDriverYaw, Math.PI, 8.0, dt);
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverIdle(unloadDriver, t, true);
        } else if (ph < 32.3) {
          lbl = 'صهريج الخام · السواق راجع للكابينة';
          tankLevel = 0.08;
          const u = (ph - 29.0) / 3.3;
          sampleSeg(uWalkToCabMeta, u, uScratch);
          unloadDriver.visible = true;
          unloadDriver.position.set(uScratch.x, 0.12, uScratch.z);
          uDriverYaw = turnYawToward(uDriverYaw, Math.atan2(-uScratch.dx, -uScratch.dz), 8.0, dt);
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverWalk(unloadDriver, u * 24);
        } else {
          lbl = 'صهريج الخام · ركوب السواق';
          tankLevel = 0.08;
          const k = easeInOut((ph - 32.3) / 1.2);
          unloadDriver.visible = true;
          unloadDriver.position.set(RU_X + 3.55, 0.12 + (0.72 - 0.12) * k, RU_Z + 1.65 - 0.45 * k);
          uDriverYaw = turnYawToward(uDriverYaw, 0, 10.0, dt);
          unloadDriver.rotation.y = uDriverYaw;
          poseDriverIdle(unloadDriver, t, false);
        }
      } else {
        lbl = 'صهريج الخام · دوران بالحلقة ومغادرة G1';
        tankLevel = 0.08;
        sampleSeg(uExitMeta, (ph - 33.5) / (U_CYCLE - 33.5), uScratch);
        tanker.position.set(uScratch.x, 0.14, uScratch.z);
        const tgtYaw = Math.atan2(-uScratch.dx, -uScratch.dz);
        uYaw = turnYawToward(uYaw, tgtYaw, 6.2, dt);
        tanker.rotation.y = uYaw;
        unloadDriver.visible = false;
      }

      unloadChocks[0].visible = showChocks;
      unloadChocks[1].visible = showChocks;
      if (showChocks) {
        const off = (1 - chockAlpha) * 0.45;
        unloadChocks[0].position.set(RU_X + 3.0, 0.14, RU_Z - 1.25 - off);
        unloadChocks[1].position.set(RU_X + 3.0, 0.14, RU_Z + 1.25 + off);
      }
      s101Pipe.visible = showHose;
      s101Flow.muted = !showHose;
      pourGroup.visible = showHose;

      let basinFillFrac = 0.0;
      if (ph >= 15.8 && ph < 28.0) {
        basinFillFrac = (ph - 15.8) / 12.2;
      } else if (ph >= 28.0) {
        basinFillFrac = Math.max(0, 1 - (ph - 28.0) / (U_CYCLE - 28.0));
      }
      const b2Height = 0.65 + basinFillFrac * 1.25;
      const b2SurfY = -3.28 + b2Height;
      if (basin2Oil && basin2Surf) {
        basin2Oil.scale.y = b2Height;
        basin2Surf.position.y = b2SurfY + 0.006;
      }

      if (showHose) {
        const dropH = Math.max(0.25, pourTopY - b2SurfY);
        pourJet.scale.set(0.92 + Math.sin(t * 20) * 0.14, dropH, 0.92 + Math.cos(t * 20) * 0.14);
        for (let di = 0; di < pourDrops.length; di++) {
          const dp = (t * 2.1 + di / pourDrops.length) % 1;
          pourDrops[di].position.y = pourTopY - dp * dropH;
        }
        const pulse1 = (t * 1.5) % 1;
        const pulse2 = (t * 1.5 + 0.5) % 1;
        ripple1.position.y = b2SurfY + 0.025;
        ripple2.position.y = b2SurfY + 0.03;
        ripple1.scale.setScalar(0.8 + pulse1 * 3.1);
        ripple2.scale.setScalar(0.8 + pulse2 * 3.1);
        rippleMat1.opacity = (1 - pulse1) * 0.85;
        rippleMat2.opacity = (1 - pulse2) * 0.8;
      }
      earthBeaconMat.emissiveIntensity = showHose ? 2.1 : 0.3;
      levelHornBeaconMat.emissiveIntensity = showHose && Math.sin(t * 9) > 0 ? 2.2 : 0.25;
      setTankerLiquid(tankLevel, false, t);
      unloadLabel.pos.set(tanker.position.x, 5.4, tanker.position.z);
      if (lbl !== lastUnloadLbl) {
        lastUnloadLbl = lbl;
        unloadLabel.el.textContent = lbl;
      }
    });
  }

  /* ---------- 3. PS-02 SETTLING TANKS (20.1 x 20.1 m) + NORTH HEATER BLOCK (22 x 7 m) ---------- */
  const settlers: THREE.Group[] = [];
  {
    // PS-02 bund: 20.1 x 20.1 m, wall ~0.6 m (X = -40.5..-20.4, Z = 2.8..22.9)
    const bh = 0.6,
      x0 = -40.5,
      x1 = -20.4,
      z0 = 2.8,
      z1 = 22.9,
      bx = (x0 + x1) / 2,
      bz = (z0 + z1) / 2;
    const bg = new THREE.Group();
    bg.add(
      makeBox(x1 - x0, bh, 0.4, mats.pitConcrete, bx, bh / 2, z0),
      makeBox(x1 - x0, bh, 0.4, mats.pitConcrete, bx, bh / 2, z1),
      makeBox(0.4, bh, z1 - z0, mats.pitConcrete, x0, bh / 2, bz),
      makeBox(0.4, bh, z1 - z0, mats.pitConcrete, x1, bh / 2, bz)
    );
    const fl = placeMesh(new THREE.PlaneGeometry(x1 - x0 - 0.4, z1 - z0 - 0.4), mats.concrete, bx, 0.155, bz, false);
    fl.rotation.x = -Math.PI / 2;
    bg.add(fl);
    const yt = tex.makeStripeTexture('#f2b705', '#1a1a1a', 8);
    yt.repeat.set((x1 - x0) / 1.5, 1);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.06, 0.5), new THREE.MeshStandardMaterial({ map: yt, roughness: 0.6 }));
    cap.position.set(bx, bh + 0.03, z0);
    bg.add(cap);
    plant.add(bg);

    // 4 x D 7.0 m (cone 45 deg, on legs); T-201/202 at Z = 18.4 -> South shell at 21.9 (3.1 m to South fence 25.0, NFPA 30 >= 3.05 m)
    const T4: [string, number, number][] = [
      ['T-203', -35.5, 8.3],
      ['T-204', -25.4, 8.3],
      ['T-201', -35.5, 18.4],
      ['T-202', -25.4, 18.4],
    ];
    T4.forEach((d) => {
      const tg = buildTank(ctx, d[1], d[2], {
        r: 3.5,
        h: 2.89,
        cone: 3.5,
        leg: 1.5,
        level: 0.65,
        liq: 0x382510,
        contact: false,
        ss: true,
        skipAgitator: true,
        topHeadType: 'cone',
        roofSlope: 0.25,
        legCount: 8,
        legToc: 0.3,
        legStartDeg: 22.5,
        ringGirder: true,
        toeBoard: true,
        ladderDeg: 255,
        skipShellManway: true,
        skipSightWindow: true,
        skipLevelGauge: true,
        skipDefaultVent: true,
        skipConeWater: true,
        roofManway: { sizeIn: 30, deg: 300, offsetFrac: 0.56 },
        nozzles: [
          { sizeIn: 8, y: 5.5, deg: 90 }, // N1 Fill
          { sizeIn: 8, y: 5.5, deg: 0 }, // N2-HIGH
          { sizeIn: 8, y: 5.5, deg: 180 }, // N3 Tangential return
          { sizeIn: 8, y: 7.49, deg: 45 }, // N10 Overflow
          { sizeIn: 3, y: 6.3, deg: 112, blind: true }, // N14a Spare
          { sizeIn: 1.5, y: 4.5, deg: 135 }, // N8a TG-2k8A
          { sizeIn: 1.5, y: 5.8, deg: 135 }, // N8b TG-2k8B
          { sizeIn: 1.5, y: 2.0, deg: 135 }, // N8c TT-2k8C
          { sizeIn: 2, y: 3.5, deg: 20 }, // N16a Wall wash
          { sizeIn: 2, y: 3.5, deg: 200 }, // N16b Wall wash
          { sizeIn: 2, y: 1.85, deg: 315, valve: true, blind: true }, // N13 Cone flush
          { sizeIn: 4, y: 7.89, deg: 60, offsetR: 1.2, vertical: 'up' }, // N6 Radar LIT-2k7
          { sizeIn: 8, y: 8.2, deg: 350, offsetR: 0.8, vertical: 'up' }, // N7 Gauge hatch
          { sizeIn: 6, y: 8.65, deg: 165, offsetR: 0.35, vertical: 'up', gooseneck: true }, // N9 Free vent
          { sizeIn: 3, y: 7.95, deg: 105, offsetR: 1.45, vertical: 'up', blind: true }, // N14b Spare roof
        ],
      });

      // Under-cone N4 Manifold (CT +1.50 -> flange +1.30 -> knife-gate +1.24 -> 6" cross +1.10 -> 4" drain +0.59 -> tundish rim +0.50)
      tg.add(
        makeCyl(0.1, 0.1, 0.2, mats.steelSS, 0, 1.4, 0, 14),
        makeCyl(0.16, 0.16, 0.04, mats.steelDark, 0, 1.3, 0, 14),
        makeBox(0.28, 0.1, 0.28, stdMat(0xc62828), 0, 1.24, 0),
        makeCyl(0.1, 0.1, 0.32, mats.steelSS, 0, 1.1, 0, 12),
        makeCyl(0.08, 0.08, 0.65, mats.steelSS, 0, 1.1, 0, 12),
        makeCyl(0.06, 0.06, 0.42, mats.steelDark, 0, 0.8, 0, 10),
        makeCyl(0.24, 0.1, 0.24, mats.steelSS, 0, 0.38, 0, 16)
      );
      tg.children[tg.children.length - 3].rotation.z = Math.PI / 2;

      // Rev P2 Internals
      const sInner = new THREE.Group();
      sInner.name = 'internals';
      const dipDrop = makeCyl(0.11, 0.11, 1.0, mats.steelSS, 2.35, 5.05, 0, 12, false, false);
      const dipArm = makeCyl(0.11, 0.11, 1.15, mats.steelSS, 2.9, 5.5, 0, 12, false, false);
      dipArm.rotation.z = Math.PI / 2;
      const diffuser = makeCyl(0.32, 0.16, 0.18, mats.steelDark, 2.35, 4.6, 0, 16, false, false);
      const waterZone = makeCyl(2.61, 0.2, 2.61, mats.waterClear, 0, 1.5 + 1.305, 0, 32, false, false);
      const iface = placeMesh(new THREE.CylinderGeometry(3.41, 3.41, 0.14, 32), stdMat(0x2d7da1, { transparent: true, opacity: 0.58, roughness: 0.2 }), 0, 4.11, 0, false);
      const nllRing = placeMesh(new THREE.TorusGeometry(3.4, 0.04, 6, 36), stdMat(0xf59e0b), 0, 6.88, 0, false);
      nllRing.rotation.x = Math.PI / 2;
      const vb1 = makeBox(0.55, 0.22, 0.04, mats.steelSS, 0, 1.65, 0, false);
      const vb2 = makeBox(0.04, 0.22, 0.55, mats.steelSS, 0, 1.65, 0, false);
      const vbHigh = makeBox(0.35, 0.22, 0.35, mats.steelDark, 0, 5.5, -3.28, false);
      sInner.add(dipDrop, dipArm, diffuser, waterZone, iface, nllRing, vb1, vb2, vbHigh);
      tg.add(sInner);

      settlers.push(tg);
      register(
        tg,
        d[0],
        `خزان ترسيب مسخّن ${d[0]} — PS-02 (API 620)`,
        'HOLD',
        [
          ['الأبعاد', 'Ø7.00 م · مخروط 45° (3.50 م) · شل 2.89 م · سقف 1:4 (+8.76 م)'],
          ['السعة', '155.9 م³ إجمالي / 136.7 م³ تشغيل / 117 م³ شحنة (80 °C)'],
          ['الارتكاز', '8 أرجل مع Ring Girder على قواعد خرسانية (T.O.C. +0.30 م · CT +1.50 م)'],
          ['الفتحات', 'بدون فتحة شل — فتحة سقف N12 30" + ذراع إنقاذ Davit فقط'],
          ['الداخلية', 'ماسورة نزول N1 إلى موزع EL 3.10 + كاسر دوامات N4 + مجموعة الصرف'],
          ['المرجع', 'DS-001 Rev P2 · API 620 · علامة 80 °C عند TT-2k8C'],
        ],
        'قسم PS-02 معلّق (HOLD) لحين إغلاق مواصفات جانب الزيت الساخن في E-201 (1.5 MW).'
      );
      addLabel(`${d[0]} · 117 m³ · 45°`, d[1], 10.4, d[2], '', d[0]);
      addContactShadow(plant, tex, d[1], d[2], 5.2, 0.5);
    });
    [
      ['طبقة الزيت الساخن NLL (EL 5.38)', -35.5, 6.88, 18.4],
      ['حدّ الفصل زيت / ماء (EL 2.61)', -35.5, 4.11, 18.4],
      ['ماسورة N1 وموزع EL 3.10', -35.5, 5.1, 18.4],
      ['المخروط 45° ومجموعة N4 + Tundish', -35.5, 1.5, 18.4],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => activeCutaway === 'settlers';
    });

    // PS-02 HEATER BLOCK (22 x 7 m) North of Spine Road (X = -18.5..+3.5, Z = -12.8..-5.8)
    // E-201 (1.5 MW) oriented N-S so front tube bundle pulls South (+Z) directly onto Spine Road
    const e201 = buildHeatExchanger(ctx, -14.2, 1.9, -9.3, 4.6, 0.95, 0xe08a1a);
    e201.rotation.y = -Math.PI / 2;
    hxUnits.push(e201);
    register(e201, 'E-201', 'مسخّن خارجي E-201 (1.5 MW) — PS-02', 'HOLD', [
      ['المساحة والقدرة', '≈ 110 م² · 1.5 ميجاوات (من دائرة PS-07 الملطّفة ≤ 130 °C)'],
      ['الصيانة', 'سحب الحزمة الأنبوبية جنوباً على الطريق المحوري (Spine Road)'],
      ['التحكم', 'صمام ضغط خلفي PV-253 + VFD SC-275'],
      ['الدائرة', 'خزان ← P-202 ← E-201 ← PV-253 ← الخزان'],
    ]);
    addLabel('E-201 (1.5 MW)', -14.2, 4.3, -9.3, '', 'E-201');

    // E-201 Bundle Pull Maintenance Envelope on Spine Road (South of E-201)
    const bpMarker = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 5.2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.24, depthWrite: false })
    );
    bpMarker.rotation.x = -Math.PI / 2;
    bpMarker.position.set(-14.2, 0.17, -3.4);
    plant.add(bpMarker);

    // PV-253 Back-Pressure Valve + SC-275 VFD station beside E-201
    const pv253 = new THREE.Group();
    pv253.position.set(-10.2, 1.2, -9.3);
    pv253.add(
      makeCyl(0.24, 0.24, 0.35, stdMat(0xc2410c), 0, 0.45, 0, 14),
      makeCyl(0.06, 0.06, 0.45, mats.steelSS, 0, 0.25, 0, 10),
      makeBox(0.55, 0.72, 0.32, mats.greyBox, 0, -0.45, 0.9) // SC-275 VFD
    );
    plant.add(pv253);
    register(pv253, 'PV-253', 'صمام الضغط الخلفي PV-253 + مغير التردد SC-275', 'HOLD', [
      ['الوظيفة', 'ضبط الضغط الخلفي لـ E-201 ومنع الغليان داخل المبادل'],
      ['الربط', 'متصل مع مغير التردد SC-275 على P-202A/B'],
    ]);

    buildPumpSkid(ctx, -7.0, -9.3, Math.PI / 2, {
      id: 'P-202',
      name: 'مضخات P-202A/B (low-shear)',
      status: 'HOLD',
      rows: [
        ['النوع', 'مضخة قص منخفض (1+1) + VFD SC-275'],
        ['الخدمة', 'دائرة التسخين الخارجية (PS-02)'],
        ['التصريف', '45–75 م³/س'],
      ],
    });
    buildPumpSkid(ctx, -3.8, -9.3, Math.PI / 2, {
      id: 'P-201',
      name: 'مضخات التحويل P-201A/B',
      status: 'HOLD',
      rows: [
        ['الخدمة', 'نقل من PS-02 إلى PS-03'],
        ['التدفق', '45–75 م³/س عند ≥ 70 °C'],
        ['ملاحظة', 'فصل P-201 عند ≤ 5.0 bar(g)'],
      ],
    });
    addLabel('P-201A/B', -3.8, 3, -9.3, '', 'P-201');

    // X-201 Demulsifier Dosing Package & ST-201 (8" Duplex Basket Strainer) inside Heater Block 22 x 7 m
    const x201 = buildDosingSkid(ctx, -0.5, -9.3, 0x2563eb, 0);
    register(x201, 'X-201', 'وحدة حقن مزيل الاستحلاب X-201 (T-205 / P-205A/B / IQ-201)', 'FIN', [
      ['الخزان', 'T-205 (200 لتر HDPE) + عمود معايرة CC-205'],
      ['المضخات', 'P-205A/B حاجز غشائي + مخمد نبضات PD-205'],
      ['الحقن', 'ريشة حقن IQ-201 على خط 8"-P-1115 (10–30 ppm)'],
    ]);
    addLabel('X-201', -0.5, 2.4, -9.3, '', 'X-201');

    const st201 = buildDuplexStrainer(ctx, 2.2, 0.1, -9.3, Math.PI / 2);
    register(st201, 'ST-201', 'مصفاة مزدوجة ST-201 (8" Duplex Strainer) — PS-02', 'FIN', [
      ['المقاس', '8" Duplex Basket Strainer على خط S-102'],
      ['الأجهزة', 'عداد فرق الضغط PDG-203'],
    ]);
    addLabel('ST-201', 2.2, 2.4, -9.3, '', 'ST-201');

    [[-19.6, 22.0], [-39.5, 22.0], [-17.5, -6.5]].forEach((p) => buildCabinet(ctx, p[0], p[1], 0));

    // Culvert-routed S-102 (PS-01 P-103 -> Spine Culvert X=-29.0 -> ST-201 / X-201 -> Culvert X=-29.0 -> PS-02 Header)
    buildPipe(
      ctx,
      'S-102',
      [
        [-45.1, -1.85, 13.55],
        [-45.1, 1.2, 13.55],
        [-42.0, 1.2, 1.8],
        [-29.0, 1.2, 1.8],
        [-29.0, -0.25, 1.8],
        [-29.0, -0.25, -6.0],
        [-29.0, 1.2, -6.0],
        [2.2, 1.2, -9.3],
        [2.2, 1.2, -6.0],
        [-29.0, 1.2, -6.0],
        [-29.0, -0.25, -6.0],
        [-29.0, -0.25, 2.0],
        [-29.0, 9.2, 2.0],
        [-29.0, 9.2, 13.35],
        [-35.5, 9.2, 13.35],
      ],
      0x7a4a1f,
      {
        r: 0.24,
        info: {
          name: 'Stream 102 — زيت PS-01 ← معبر النفق ← ST-201 / X-201 ← PS-02',
          status: 'FIN',
          rows: [
            ['من → إلى', 'PS-01 ← نفق الطريق -29.0 ← ST-201 ← حقن X-201 ← فوهة N1'],
            ['الحالة', 'سائل (زيت/ماء)'],
            ['درجة الحرارة', '10–38 °C'],
            ['التدفق', '325.0 طن/يوم · ≥ 55.6 م³/س'],
            ['قطر الخط', '8"-P-1115 Sch40 [D]'],
          ],
        },
      }
    );
    buildPipe(ctx, 'S-102-HDR-E', [[-29.0, 9.2, 13.35], [-25.4, 9.2, 13.35]], 0x7a4a1f, { r: 0.22 });
    buildPipe(ctx, 'S-X201', [[-0.5, 0.9, -9.3], [2.2, 0.9, -9.3]], 0x2563eb, { r: 0.06, v: 1.5 });

    // N10 8" Gravity Overflow Return (keeps Scenario B Note 4 gravity link: PS-02 -> T-101 C1 without pumps)
    buildPipe(ctx, 'S-N10', [[-35.5, 7.49, 18.4], [-41.5, 7.49, 18.4], [-41.5, 0.6, 8.35], [-50.3, 0.6, 8.35]], 0x7a4a1f, {
      r: 0.16,
      v: 0.6,
      info: {
        name: 'خط الفائض N10 (8" Gravity Overflow Return)',
        status: 'FIN',
        rows: [
          ['من → إلى', 'خزانات PS-02 (N10 EL 5.99) ← حوض T-101 C1'],
          ['الحماية', 'منع فيضان التانكات بالجاذبية بدون صمام (Note 4)'],
        ],
      },
    });

    T4.forEach((d) => {
      buildPipe(ctx, `S-102-${d[0]}`, [[d[1], 9.2, 13.35], [d[1], 9.2, d[2]], [d[1], 5.5, d[2]]], 0x7a4a1f, { r: 0.2 });
      buildValve(ctx, d[1], 9.2, (d[2] + 13.35) / 2, 0xc62828);
    });

    // PS-02 Cone Drains -> South gravity trough -> TK-901 (-50.55, -0.35, 20.6) (Scenario B Note 4)
    [-35.5, -25.4].forEach((x) => {
      buildPipe(ctx, `S-202-${x}`, [[x, 0.59, 8.3], [x, 0.4, 8.3], [x, 0.4, 23.6], [-47.2, 0.4, 23.6], [-50.55, -0.35, 20.6]], 0x3a8fd0, {
        r: 0.16,
        v: 0.7,
        info: {
          name: 'Stream 202 — سحب ماء/مخروط PS-02 ← TK-901',
          status: 'HOLD',
          rows: [
            ['من → إلى', 'مجموعة N4 (+1.10) ← قمع Tundish (+0.50) ← حوض TK-901 بالجاذبية'],
            ['الحالة', 'سائل + مواد صلبة'],
            ['التدفق', '55.8 طن/يوم (على دفعات)'],
            ['قطر الخط', '4" تصريف من صليب 6" [A]'],
          ],
        },
      });
      buildPipe(ctx, `S-202b-${x}`, [[x, 0.59, 18.4], [x, 0.4, 18.4], [x, 0.4, 23.6]], 0x3a8fd0, { r: 0.16, v: 0.7 });
      buildValve(ctx, x, 0.8, 8.3, 0x1e5aa8);
      buildValve(ctx, x, 0.8, 18.4, 0x1e5aa8);
    });

    [8.3, 18.4].forEach((zz) => {
      buildPipe(ctx, `S-DEC-W${zz}`, [[-35.5, 5.5, zz], [-30.45, 5.5, zz]], 0x7a4a1f, { r: 0.2 });
      buildPipe(ctx, `S-DEC-E${zz}`, [[-25.4, 5.5, zz], [-30.45, 5.5, zz]], 0x7a4a1f, { r: 0.2 });
    });
    // Stream 301: PS-02 -> culvert X=-14.5 -> P-201 -> culvert X=-14.5 -> V-301 (-13.8, 3.2, 10.2)
    buildPipe(
      ctx,
      'S-DEC',
      [
        [-30.45, 5.5, 18.4],
        [-30.45, 5.5, 8.3],
        [-14.5, 5.5, 8.3],
        [-14.5, 1.2, 2.0],
        [-14.5, -0.25, 2.0],
        [-14.5, -0.25, -6.0],
        [-14.5, 1.2, -6.0],
        [-3.8, 1.2, -9.3],
        [-3.8, 1.2, -6.0],
        [-14.5, 1.2, -6.0],
        [-14.5, -0.25, -6.0],
        [-14.5, -0.25, 2.0],
        [-14.5, 3.2, 2.0],
        [-14.2, 3.2, 10.2],
      ],
      0x7a4a1f,
      {
        r: 0.24,
        info: {
          name: 'Stream 301 — شحنة الزيت الرطب ← V-301 (N-F 6")',
          status: 'HOLD',
          rows: [
            ['من → إلى', 'سحب N4/PS-02 ← نفق -14.5 ← P-201 ← فوهة N-F 6" (V-301)'],
            ['الحالة', 'سائل (زيت/ماء)'],
            ['درجة الحرارة', '≥ 70 °C'],
            ['التدفق', '269.1 طن/يوم · 89.713 طن/دفعة'],
            ['قطر الخط', '6" Sch40'],
          ],
        },
      }
    );

    // E-201 External Heating Loop via culvert X=-14.5 (y=-0.25 under Spine)
    buildPipe(
      ctx,
      'L1',
      [
        [-25.4, 1.1, 8.3],
        [-19.8, 1.1, 8.3],
        [-19.8, 1.1, 2.0],
        [-14.5, -0.25, 2.0],
        [-14.5, -0.25, -6.0],
        [-7.0, 1.2, -6.0],
        [-7.0, 1.2, -9.3],
      ],
      0x7a4a1f,
      { r: 0.2, v: 1.2 }
    );
    buildPipe(ctx, 'L2', [[-7.0, 1.2, -9.3], [-14.2, 1.2, -9.3]], 0x7a4a1f, { r: 0.2, v: 1.2 });
    buildPipe(
      ctx,
      'L3',
      [
        [-14.2, 1.2, -6.5],
        [-14.5, -0.25, -6.0],
        [-14.5, -0.25, 2.0],
        [-21.2, 1.2, 2.0],
        [-21.2, 5.5, 8.3],
        [-25.4, 5.5, 8.3],
      ],
      0xe08a1a,
      {
        r: 0.2,
        v: 1.2,
        insulated: true,
        info: {
          name: 'دائرة تسخين الخزان (E-201 loop → N3 عبر النفق -14.5)',
          status: 'HOLD',
          rows: [
            ['المسار', 'سحب منخفض N4 ← نفق -14.5 ← P-202 ← E-201 ← PV-253 ← فوهة N3'],
            ['الغرض', 'رفع الحرارة إلى 80 °C (خزان واحد في كل مرة)'],
          ],
        },
      }
    );
  }

  /* ---------- 4. PS-03 MAIN SEPARATOR (23 x 22 m), PS-07 (19 x 9.5 m) & TANK ISLAND ---------- */
  let v301!: THREE.Group;
  {
    // V-301 Main Separator inside PS-03 (X = -18.5..+4.5, Z = +2.2..+24.2)
    v301 = buildTank(ctx, -14.2, 10.2, {
      r: 2.647,
      h: 7.704,
      cone: 2.217,
      leg: 1.5,
      level: 0.5,
      liq: 0xe8cf98,
      skipAgitator: true,
      topHeadType: 'fnd',
      headDepth: 0.896,
      toroidalKnuckle: true,
      noLegs: true,
      skipShellManway: true,
      skipSightWindow: true,
      skipLevelGauge: true,
      skipDefaultVent: true,
      noLadder: true,
      noRoofHandrail: true,
      skipConeWater: true,
      shellManway: { sizeIn: 30, y: 4.5, deg: 265 },
      roofManway: { sizeIn: 30, deg: 315, offsetFrac: 0.55 },
      nozzles: [
        { sizeIn: 12, y: 1.5, deg: 0, vertical: 'down', proj: 0.28 }, // N-S cone tip
        { sizeIn: 2, y: 2.0, deg: 325 }, // N-LS LSLL-345
        { sizeIn: 6, y: 3.2, deg: 225 }, // N-F dry-oil charge
        { sizeIn: 1.5, y: 4.2, deg: 145 }, // N-T TI-301
        { sizeIn: 2, y: 6.0, deg: 180 }, // N-L1 LG-301 bottom
        { sizeIn: 2, y: 8.0, deg: 180 }, // N-L2 LG-301 top
        { sizeIn: 2, y: 7.85, deg: 172 }, // N-LH LSHH-348
        { sizeIn: 2, y: 7.2, deg: 135 }, // N-LT LT-301
        { sizeIn: 8, y: 10.82, deg: 90, valve: true }, // N-R PV-303 flash return
        { sizeIn: 18, y: 12.317, deg: 0, offsetR: 0, vertical: 'up', proj: 0.35 }, // N-V DN450 vapour
        { sizeIn: 4, y: 12.16, deg: 235, offsetR: 1.0, vertical: 'up', color: 0xc62828, proj: 0.45 }, // N-P PSV-301
        { sizeIn: 3, y: 12.16, deg: 110, offsetR: 1.0, vertical: 'up', blind: true }, // N-D spare
        { sizeIn: 1, y: 12.24, deg: 60, offsetR: 0.72, vertical: 'up' }, // N-G PG-302
        { sizeIn: 1, y: 12.24, deg: 75, offsetR: 0.72, vertical: 'up' }, // N-TR TRV-302
      ],
    });

    // External LG-301 sight glass bar at 180 deg (+6.00 to +8.00)
    const [lgx, lgz] = compassXZ(180, 2.88);
    v301.add(makeCyl(0.038, 0.038, 2.0, mats.steelSS, lgx, 7.0, lgz, 10, false, false));

    // Structural Steel Access Column Frame (4 columns + support lugs + 3 platforms + caged ladder)
    [
      [-2.95, -2.95],
      [2.95, -2.95],
      [-2.95, 2.95],
      [2.95, 2.95],
    ].forEach(([cx, cz]) => {
      v301.add(
        makeBox(0.32, 12.5, 0.32, mats.steelDark, cx, 6.25, cz),
        makeBox(0.75, 0.15, 0.75, mats.concrete, cx, 0.075, cz),
        makeBox(0.45, 0.05, 0.45, mats.steelDark, cx, 0.175, cz)
      );
    });
    const supRing = placeMesh(new THREE.TorusGeometry(2.82, 0.11, 8, 36), mats.steelDark, 0, 3.717, 0, false);
    supRing.rotation.x = Math.PI / 2;
    v301.add(supRing);
    [45, 135, 225, 315].forEach((ad) => {
      const [ax, az] = compassXZ(ad, 2.95);
      v301.add(makeBox(0.55, 0.5, 0.38, mats.steelDark, ax, 3.717, az, false));
    });
    [
      [5.6, -2.95, 2.95, 2.9, 4.15],
      [9.8, 2.2, 3.6, -2.95, 2.95],
      [12.45, -2.95, 2.95, -2.95, 2.95],
    ].forEach(([py, x0, x1, z0, z1]) => {
      const pw = x1 - x0;
      const pd = z1 - z0;
      v301.add(
        makeBox(pw, 0.12, pd, mats.steelDark, (x0 + x1) / 2, py, (z0 + z1) / 2, false),
        buildRailing(mats, x0, z0, x1, z1, py + 0.06, 1.05)
      );
    });
    v301.add(buildCagedLadder(mats, 3.05, 0.15, 12.45, 215, true));

    // Exact DS-002 V-301 Internals (Demister 11.17-11.42, Flash box Ø1.40, N-R 10.82, Trays T-1..T-5, Collector T-6)
    const v301Inner = new THREE.Group();
    v301Inner.name = 'internals';
    v301Inner.add(makeCyl(2.55, 2.55, 0.25, stdMat(0xcbd5e1, { roughness: 0.38, metalness: 0.72 }), 0, 11.295, 0, 32));
    v301Inner.add(makeCyl(0.7, 0.7, 0.48, mats.steelSS, 0, 10.82, 0, 24));
    const nrBox = makeBox(2.2, 0.34, 0.34, mats.steelDark, 1.65, 10.82, 0.28);
    nrBox.rotation.y = 0.12;
    v301Inner.add(nrBox);
    [10.42, 9.62, 8.82].forEach((ty) => {
      v301Inner.add(makeCyl(1.9, 1.9, 0.07, mats.steelSS, 0, ty, 0, 32));
    });
    [10.02, 9.22].forEach((ty) => {
      const ring = placeMesh(new THREE.RingGeometry(1.18, 2.58, 32), mats.steelSS, 0, ty, 0, false);
      ring.rotation.x = -Math.PI / 2;
      v301Inner.add(ring);
    });
    const t6Ring = placeMesh(new THREE.RingGeometry(1.95, 2.6, 32), mats.steelDark, 0, 8.42, 0, false);
    t6Ring.rotation.x = -Math.PI / 2;
    const maxLiqBand = placeMesh(new THREE.TorusGeometry(2.58, 0.035, 6, 32), stdMat(0x22d3ee), 0, 7.561, 0, false);
    maxLiqBand.rotation.x = Math.PI / 2;
    v301Inner.add(t6Ring, makeCyl(2.58, 2.58, 0.26, mats.steelDark, 0, 8.24, 0, 32, true), maxLiqBand);
    v301.add(v301Inner);

    v301CutawayLight = new THREE.PointLight(0xfff1d6, 2.4, 14, 1.5);
    v301CutawayLight.position.set(0, 9.8, 0);
    v301CutawayLight.visible = false;
    v301.add(v301CutawayLight);

    register(
      v301,
      'V-301',
      'الفاصل الرئيسي V-301 (Main Separator) — ASME VIII-1',
      'FIN',
      [
        ['الأبعاد (DS-002)', 'Ø5.294 × 7.704 + 2.217 مخروط 40° (رأس F&D 0.896 · ≈198 م³)'],
        ['الضغط/الحرارة', 'تصميم 5.0 bar(g) & FV / 150 °C · تشغيل 0.70 bar(a) / ≤ 90 °C'],
        ['السماكات والارتكاز', 'شل ومخروط 25 مم · F&D 24/22 مم + Toroidal Knuckle + هيكل 3 منصات'],
        ['الداخلية', 'Vane-Pack (+11.17) + Flash Box Ø1.40 + صواني T-1..T-5 + مجمّع T-6 (+8.42)'],
        ['الفتحات والأمان', 'فتحتا M-1 و M-2 مقاس 30" + Davit + صمام أمان PSV-301 (5.0 bar(g))'],
        ['الشحنة والقدرة', '89.713 طن/دفعة (3 دفعات/يوم = 200 طن/يوم زيت جاف)'],
      ],
      'مواصفات Rev P2: وصلة Toroidal Knuckle + فتحتا M-1/M-2 30" + هيكل صيانة بثلاث منصات.'
    );
    addLabel('V-301 · Ø5.294 · 0.70 bar(a)', -14.2, 14.8, 10.2, '', 'V-301');
    [
      ['مصفّي الرذاذ (+11.17..11.42)', -14.2, 11.45, 10.2],
      ['صندوق الوميض Ø1.40 + N-R (+10.82)', -13.4, 10.85, 10.5],
      ['صواني T-1..T-5 (+8.82..10.42)', -14.2, 9.62, 10.2],
      ['مجمّع T-6 (+8.42) + حد 7.561', -14.2, 8.42, 10.2],
      ['Toroidal Knuckle (+3.717) + مخروط 40°', -14.2, 3.6, 10.2],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => activeCutaway === 'v301';
    });

    // E-301 (4.14 MW) centered in PS-03 (-7.2, 13.8) oriented N-S so front tube bundle pulls North (-Z) onto Spine Road
    const e1 = buildHeatExchanger(ctx, -7.2, 1.9, 13.8, 6.8, 1.35, 0xe08a1a);
    e1.rotation.y = Math.PI / 2;
    hxUnits.push(e1);
    register(e1, 'E-1', 'المسخّن الخارجي E-301 (E-1) — PS-03', 'FIN', [
      ['الكود والأبعاد', 'E-301 (E-1) · مساحة التبادل 241.5 م²'],
      ['القدرة', '4.14 ميجاوات (سحب الحزمة شمالاً نحو الطريق المحوري)'],
      ['الوسيط الساخن', 'زيت ساخن PS-07 (H-701A/B: 200 ← 170 °C)'],
      ['الاستهلاك', '55.7 جيجاجول/دفعة = 167 جيجاجول/يوم'],
    ]);
    registry['E-301'] = e1;
    addLabel('E-301 (4.14 MW) · 241.5 m²', -7.2, 4.6, 13.8, '', 'E-1');

    // E-301 Bundle Pull Corridor from E-301 North onto Spine Road (Scenario B CAD)
    const e301BpMarker = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 10.8),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.2, depthWrite: false })
    );
    e301BpMarker.rotation.x = -Math.PI / 2;
    e301BpMarker.position.set(-7.2, 0.17, 4.4);
    plant.add(e301BpMarker);

    buildPumpSkid(ctx, -14.2, 20.6, 0, {
      id: 'P-3',
      name: 'مضخات الدوران P-301A/B/C (2+1)',
      status: 'FIN',
      rows: [
        ['الكود', 'P-301A/B/C (P-3)'],
        ['التصريف', '217.2 م³/س × 51 م'],
        ['القدرة', '55 kW (2+1) + Mazout Flush 3"-MZ-8302'],
        ['الخدمة', 'دائرة V-301 ← E-301، ونقل المنتج + التفريغ بالمازوت'],
      ],
    });
    registry['P-301'] = registry['P-3'];
    addLabel('P-301A/B/C', -14.2, 2.8, 20.6, '', 'P-3');

    // E-302 (E-2) elevated surface condenser on structural steel frame above D-301A/B (PS-03 NE corner: Z = 6.2)
    const fr = new THREE.Group();
    [[-4.3, 4.3], [-4.3, 8.1], [3.3, 4.3], [3.3, 8.1]].forEach((p) => {
      fr.add(makeBox(0.4, 11.8, 0.4, mats.steelDark, p[0], 5.9, p[1]));
      fr.add(makeBox(0.75, 0.3, 0.75, mats.concrete, p[0], 0.15, p[1]));
    });
    fr.add(makeBox(8.4, 0.3, 4.6, mats.steelDark, -0.5, 11.7, 6.2));
    fr.add(buildRailing(mats, -4.6, 4.0, 3.6, 8.4, 11.85, 1.0));
    plant.add(fr);

    const e2 = buildHeatExchanger(ctx, -0.5, 13.2, 6.2, 6.6, 1.25, 0x2a5fd0);
    e2.rotation.z = 0.04; // slight free-draining tilt
    hxUnits.push(e2);
    register(e2, 'E-2', 'المكثف السطحي E-302 (E-2) — PS-03', 'FIN', [
      ['الكود', 'E-302 (E-2)'],
      ['المساحة', '120 م² + تبريد فرعي (مائل للصرف الحر)'],
      ['الخدمة', 'تكثيف بخار DN450-VA-3306 من V-301'],
      ['ماء التبريد', '238 م³/س من CT-801 (32 ← 47.8 °C)'],
      ['درجة حرارة التكثيف', '≈ 52 °C'],
    ]);
    registry['E-302'] = e2;
    addLabel('E-302 (E-2) · 120 m²', -0.5, 15.5, 6.2, '', 'E-2');
    [
      ['حزمة 12 ماسورة تبادل حراري', -7.2, 2.8, 13.8],
      ['ألواح التوجيه المقطعية (5 Baffles)', -7.2, 1.2, 14.8],
      ['صفيحة الأنابيب ولوح التقسيم (Pass Plate)', -7.2, 2.5, 10.2],
      ['حزمة أنابيب E-201 (110 م² · 1.5 MW)', -14.2, 2.7, -9.3],
      ['حزمة أنابيب المكثّف المائل E-302', -0.5, 14.3, 6.2],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => activeCutaway === 'exchangers';
    });

    // D-301A/B Condensate Receivers underneath E-302 frame (NE corner, Z = 6.2)
    [-2.1, 1.1].forEach((x, i) => {
      const dg = buildTank(ctx, x, 6.2, {
        r: 1.1,
        h: 2.48,
        cone: 0,
        leg: 1.0,
        bottomHeadType: 'ellipsoidal',
        topHeadType: 'ellipsoidal',
        headDepth: 0.55,
        legCount: 4,
        legToc: 0.15,
        legsOnShell: true,
        level: 0.45,
        liq: 0x9fd0e6,
        water: false,
        skipAgitator: true,
        skipShellManway: true,
        skipSightWindow: true,
        skipDefaultVent: true,
        noRoofHandrail: true,
        noRoofGratings: true,
        roofManway: { sizeIn: 18, deg: 295, offsetFrac: 0.45 },
        ladderDeg: 180,
        nozzles: [
          { sizeIn: 6, y: 4.03, deg: 0, offsetR: 0, vertical: 'up' },
          { sizeIn: 2, y: 3.9, deg: 55, offsetR: 0.55, vertical: 'up' },
          { sizeIn: 2, y: 3.9, deg: 130, offsetR: 0.55, vertical: 'up' },
          { sizeIn: 3, y: 0.45, deg: 0, offsetR: 0, vertical: 'down' },
          { sizeIn: 2, y: 1.2, deg: 90 },
          { sizeIn: 2, y: 3.3, deg: 90 },
          { sizeIn: 1.5, y: 1.5, deg: 270 },
        ],
      });
      dg.add(
        makeBox(2.05, 0.08, 1.05, mats.steelDark, 0, 4.08, 0.95, false),
        buildRailing(mats, -1.02, 0.42, 1.02, 1.48, 4.12, 1.0)
      );
      register(dg, `D-1${i ? 'B' : 'A'}`, `خزان مكثفات D-301${i ? 'B' : 'A'} (ASME VIII-1)`, 'FIN', [
        ['الأبعاد (DS-002)', 'Ø2.20 × 2.48 م T/T · رأسان إهليجيان 2:1 (0.55 م) · 12.2 م³'],
        ['التصميم والارتكاز', '5.0 bar(g) & FV / 100 °C · 4 أرجل ملحومة على الـ Shell فوق BTL +1.00 م'],
        ['الفتحات', 'فتحة سقف 18" M-1 + ذراع Davit + منصة علوية بسلم محمي'],
        ['التصريف', 'صرف N4 3" من قاع الرأس بالجاذبية إلى TK-901 (≈ 52 °C)'],
      ]);
      registry[`D-301${i ? 'B' : 'A'}`] = dg;
    });
    addLabel('D-301A/B · 12.2 m³', -0.5, 6.2, 6.2, '', 'D-1A');

    // E-303 (E-3) vent condenser mounted on steel stand South of D-301B
    const e3 = new THREE.Group();
    e3.position.set(2.6, 0, 10.6);
    e3.add(
      makeBox(1.5, 0.16, 1.5, mats.concrete, 0, 0.08, 0),
      makeBox(0.16, 4.4, 0.16, mats.steelDark, -0.55, 2.2, -0.55),
      makeBox(0.16, 4.4, 0.16, mats.steelDark, 0.55, 2.2, -0.55),
      makeBox(0.16, 4.4, 0.16, mats.steelDark, -0.55, 2.2, 0.55),
      makeBox(0.16, 4.4, 0.16, mats.steelDark, 0.55, 2.2, 0.55),
      makeBox(1.4, 0.18, 1.4, mats.steelDark, 0, 4.45, 0),
      makeCyl(0.48, 0.48, 2.2, mats.steelSS, 0, 5.65, 0, 24)
    );
    plant.add(e3);
    register(e3, 'E-3', 'مكثف العادم E-303 (E-3) — أعلى D-301', 'FIN', [
      ['الكود', 'E-303 (E-3)'],
      ['المساحة', '≈ 2.3 م² (مرتفع للصرف الحر)'],
      ['الخدمة', 'تبريد غازات العادم قبل VP-301'],
    ]);
    registry['E-303'] = e3;

    const vp = new THREE.Group();
    vp.position.set(-2.2, 0, 14.5);
    const vm = makeCyl(0.55, 0.55, 1.2, stdMat(0xb11f1f, { roughness: 0.36, metalness: 0.3 }), 0, 0.8, 0, 24);
    vm.rotation.z = Math.PI / 2;
    vp.add(vm, makeBox(1.8, 0.2, 1, mats.steelDark, 0, 0.1, 0), makeCyl(0.2, 0.2, 0.7, mats.steelSS, 0, 1.5, 0, 12));
    plant.add(vp);
    register(vp, 'VP-1', 'مضخة تفريغ حلقة مائية VP-301 (VP-1)', 'FIN', [
      ['الكود', 'VP-301 (VP-1)'],
      ['النوع', 'water-ring vacuum pump'],
      ['التدفق', '150 م³/س'],
      ['الخدمة', 'تفريغ V-301 (0.70 bar(a)) عبر D-302 & TK-302'],
    ]);
    registry['VP-301'] = vp;
    addLabel('VP-301 (VP-1)', -2.2, 3.2, 14.5, '', 'VP-1');

    // Stacked D-302 (BTL +1.30 m) directly ABOVE TK-302 at (-2.4, 20.2)
    const tk302 = buildTank(ctx, -2.4, 20.2, {
      r: 0.35,
      h: 0.9,
      cone: 0,
      leg: 0.1,
      plinthH: 0.1,
      plinthRecess: true,
      topHeadType: 'loose',
      cutawayTopCover: true,
      level: 0.55,
      liq: 0x38bdf8,
      water: false,
      ss: true,
      skipAgitator: true,
      skipShellManway: true,
      skipSightWindow: true,
      noLadder: true,
      noRoofHandrail: true,
      skipDefaultVent: true,
      nozzles: [
        { sizeIn: 1, y: 0.2, deg: 90 },
        { sizeIn: 1.5, y: 0.7, deg: 90 },
        { sizeIn: 1, y: 0.9, deg: 90 },
        { sizeIn: 0.75, y: 0.2, deg: 270 },
        { sizeIn: 0.75, y: 0.9, deg: 270 },
      ],
    });
    const tk302Inner = new THREE.Group();
    tk302Inner.name = 'internals';
    tk302Inner.add(
      makeCyl(0.032, 0.032, 1.05, mats.steelSS, 0, 0.775, 0, 10, false, false),
      makeCyl(0.32, 0.32, 0.04, stdMat(0xd97706, { transparent: true, opacity: 0.65 }), 0, 0.69, 0, 20, false, false)
    );
    tk302.add(tk302Inner);
    tk302.add(
      makeBox(2.05, 0.1, 1.85, mats.concrete, 0, 0.05, 0),
      makeBox(0.1, 1.2, 0.1, mats.steelDark, -0.6, 0.7, -0.52),
      makeBox(0.1, 1.2, 0.1, mats.steelDark, 0.6, 0.7, -0.52),
      makeBox(0.1, 1.2, 0.1, mats.steelDark, -0.6, 0.7, 0.52),
      makeBox(0.1, 1.2, 0.1, mats.steelDark, 0.6, 0.7, 0.52),
      makeBox(1.36, 0.08, 1.18, mats.steelDark, 0, 1.26, 0),
      makeBox(0.8, 0.07, 0.85, mats.steelDark, -1.05, 1.22, 0),
      buildRailing(mats, -1.45, -0.42, -0.65, 0.42, 1.26, 0.96, [1]),
      makeBox(0.65, 0.05, 0.25, mats.steelSS, -1.05, 0.95, 0.58),
      makeBox(0.65, 0.05, 0.25, mats.steelSS, -1.05, 0.68, 0.78),
      makeBox(0.65, 0.05, 0.25, mats.steelSS, -1.05, 0.4, 0.98)
    );
    d302StackObjs.push(tk302);
    register(tk302, 'TK-302', 'خزان ماء الختم TK-302 (SS316L · غطاء حر)', 'FIN', [
      ['الأبعاد (DS-001)', 'Ø0.70 × 0.90 م (0.35 م³) على قاعدة خرسانية +0.10 م'],
      ['الغطاء والغلق', 'خزان مفتوح بغطاء حر 2 مم + أنبوب غلق مائي N1 إلى EL 0.15 م'],
      ['التصريف والفائض', 'فائض N3 (EL 0.60) ← Tundish ← TK-901 + صرف N5 في تجويف القاعدة'],
    ]);
    addLabel('TK-302', -1.45, 1.0, 20.2, '', 'TK-302');

    const d302 = buildTank(ctx, -2.4, 20.2, {
      r: 0.162,
      h: 1.0,
      cone: 0,
      leg: 1.3,
      noLegs: true,
      topHeadType: 'flat',
      contact: false,
      level: 0.05,
      liq: 0x38bdf8,
      water: false,
      ss: true,
      skipAgitator: true,
      skipShellManway: true,
      skipSightWindow: true,
      skipLevelGauge: true,
      skipDefaultVent: true,
      noLadder: true,
      noRoofHandrail: true,
      nozzles: [
        { sizeIn: 2.5, y: 1.8, deg: 270 },
        { sizeIn: 3, y: 2.35, deg: 0, offsetR: 0, vertical: 'up' },
        { sizeIn: 2, y: 1.3, deg: 0, offsetR: 0, vertical: 'down', proj: 0.2 },
      ],
    });
    const d302Inner = new THREE.Group();
    d302Inner.name = 'internals';
    d302Inner.add(
      makeCyl(0.14, 0.14, 0.22, stdMat(0xcbd5e1, { roughness: 0.45, metalness: 0.65 }), 0, 2.02, 0, 16, false, false),
      makeBox(0.18, 0.03, 0.18, mats.steelSS, -0.04, 1.72, 0, false)
    );
    d302.add(
      d302Inner,
      makeCyl(0.24, 0.24, 0.045, mats.steelSS, 0, 2.31, 0, 20, false, false),
      makeCyl(0.24, 0.24, 0.035, mats.steelDark, 0, 2.35, 0, 20, false, false)
    );
    d302StackObjs.push(d302);
    register(d302, 'D-302', 'فاصل تفريغ VP-301 M.O. D-302 (أعلى TK-302)', 'FIN', [
      ['الأبعاد (DS-001)', 'ماسورة 12" Sch10S (OD 324 مم) × 1.00 م T/T · SS316L (0.07 م³)'],
      ['الوضع والارتكاز', 'مرتفع فوق إطار فولاذي أعلى TK-302 (BTL +1.30 م · أعلى +2.35 م)'],
      ['التصميم والداخلية', 'يعمل جافاً + مصيدة رذاذ Mesh + عاكس N1 + غلق مائي إلى TK-302'],
    ]);
    addLabel('D-302 (12" Sch10S)', -2.4, 3.05, 20.2, '', 'D-302');

    buildCabinet(ctx, -16.5, 22.6, 0);
    const ch = makeBox(2, 1.6, 1.2, stdMat(0x7fb7c9, { roughness: 0.38, metalness: 0.35 }), 1.8, 0.8, 14.5);
    plant.add(ch);
    register(ch, 'CH-1', 'مبرّد CH-301 (CH-1)', 'FIN', [
      ['الكود', 'CH-301 (CH-1)'],
      ['القدرة', '12 kW (ماء تبريد CT-801: 3346/3347)'],
      ['الخدمة', 'حلقة ختم D-302 / TK-302 (أقل من حدود الحوض)'],
    ]);
    registry['CH-301'] = ch;

    // TK-301 (TK-2, 15.7 m3) Diesel Day Tank inside PS-03 (+1.8, +20.6)
    const tk2 = buildTank(ctx, 1.8, 20.6, {
      r: 1.25,
      h: 3.2,
      cone: 0,
      leg: 0.3,
      plinthH: 0.3,
      topHeadType: 'cone',
      roofSlope: 0.25,
      toeBoard: true,
      ladderDeg: 140,
      shellManway: { sizeIn: 30, y: 1.05, deg: 270 },
      roofManway: { sizeIn: 20, deg: 325, offsetFrac: 0.55 },
      level: 0.62,
      liq: 0xc9a928,
      water: false,
      skipAgitator: true,
      skipSightWindow: true,
      skipDefaultVent: true,
      nozzles: [
        { sizeIn: 2, y: 3.3, deg: 90 },
        { sizeIn: 3, y: 0.55, deg: 0 },
        { sizeIn: 2, y: 3.2, deg: 270 },
        { sizeIn: 2, y: 0.55, deg: 180 },
        { sizeIn: 2, y: 3.3, deg: 180 },
        { sizeIn: 3, y: 3.81, deg: 0, offsetR: 0, vertical: 'up' },
        { sizeIn: 1, y: 0.35, deg: 225 },
      ],
    });
    register(tk2, 'TK-2', 'خزان الديزل اليومي TK-301 (API 650)', 'FIN', [
      ['الأبعاد (DS-001)', 'Ø2.50 × 3.20 م · سقف 1:4 (+3.81 م) · 15.7 م³ (15 م³ تشغيل)'],
      ['الفتحات', 'فتحة شل M-2 (30") + فتحة سقف M-1 (20" استثناء لقطر 2.5 م) + Davit'],
      ['الخدمة', 'تغذية الديزل لمضخة P-302 إلى سحب P-303 (خزانات المزج TK-303A/B)'],
    ]);
    registry['TK-301'] = tk2;
    addLabel('TK-301 · Ø2.50 × 3.20', 1.8, 4.8, 20.6, '', 'TK-2');

    // TANK ISLAND NW BUND: TK-303A/B Blend Tanks (14.5 x 7.4 m, wall 1.5 m)
    {
      const bx0 = 13.0,
        bx1 = 27.5,
        bz0 = -12.8,
        bz1 = -5.4,
        bh = 1.5;
      const bCx = (bx0 + bx1) / 2,
        bCz = (bz0 + bz1) / 2;
      const blendBund = new THREE.Group();
      blendBund.add(
        makeBox(bx1 - bx0, bh, 0.35, mats.pitConcrete, bCx, bh / 2, bz0),
        makeBox(bx1 - bx0, bh, 0.35, mats.pitConcrete, bCx, bh / 2, bz1),
        makeBox(0.35, bh, bz1 - bz0, mats.pitConcrete, bx0, bh / 2, bCz),
        makeBox(0.35, bh, bz1 - bz0, mats.pitConcrete, bx1, bh / 2, bCz)
      );
      const blFloor = placeMesh(new THREE.PlaneGeometry(bx1 - bx0 - 0.35, bz1 - bz0 - 0.35), mats.concrete, bCx, 0.155, bCz, false);
      blFloor.rotation.x = -Math.PI / 2;
      blendBund.add(blFloor);
      const blStair = buildStaircase(mats, bh, 1.5, 0.75);
      blStair.position.set(14.2, 0, -3.9);
      blStair.rotation.y = Math.PI;
      blendBund.add(blStair);
      plant.add(blendBund);
    }

    [
      ['TK-303A', 16.8, -9.1],
      ['TK-303B', 23.7, -9.1],
    ].forEach(([bTag, bx, bz], bi) => {
      const bt = buildTank(ctx, bx as number, bz as number, {
        r: 2.5,
        h: 6.6,
        cone: 0,
        leg: 0.5,
        ringWall: true,
        plinthH: 0.5,
        topHeadType: 'cone',
        roofSlope: 0.25,
        ss: true,
        skipAgitator: true,
        skipSightWindow: true,
        skipDefaultVent: true,
        toeBoard: true,
        ladderDeg: 320,
        shellManway: { sizeIn: 30, y: 1.25, deg: 270 },
        roofManway: { sizeIn: 30, deg: 315, offsetFrac: 0.55 },
        level: 0.52 + bi * 0.14,
        liq: 0x1f8a45,
        water: false,
        nozzles: [
          { sizeIn: 10, y: 0.85, deg: 90 },
          { sizeIn: 6, y: 0.75, deg: 0 },
          { sizeIn: 3, y: 1.65, deg: 180, angledY: 0.52 },
          { sizeIn: 1.5, y: 1.5, deg: 135 },
          { sizeIn: 2, y: 6.65, deg: 225 },
          { sizeIn: 2, y: 0.35, deg: 0 },
          { sizeIn: 4, y: 7.42, deg: 40, offsetR: 1.0, vertical: 'up' },
          { sizeIn: 8, y: 7.72, deg: 0, offsetR: 0, vertical: 'up', flameArrester: true },
          { sizeIn: 8, y: 7.45, deg: 295, offsetR: 0.9, vertical: 'up' },
          { sizeIn: 3, y: 7.38, deg: 95, offsetR: 1.1, vertical: 'up', blind: true },
        ],
      });
      const bInner = new THREE.Group();
      bInner.name = 'internals';
      const jetPipe = makeCyl(0.065, 0.14, 3.6, stdMat(0xf59e0b, { transparent: true, opacity: 0.45, roughness: 0.2 }), 0, 2.55, 0.25, 14, false, false);
      jetPipe.rotation.x = 1.05;
      const n1Defl = makeBox(0.04, 0.45, 0.55, mats.steelDark, 2.25, 0.85, 0, false);
      const heelBand = placeMesh(new THREE.TorusGeometry(2.44, 0.035, 6, 32), stdMat(0x22d3ee), 0, 1.1, 0, false);
      heelBand.rotation.x = Math.PI / 2;
      const permBand = placeMesh(new THREE.TorusGeometry(2.44, 0.035, 6, 32), stdMat(0xf59e0b), 0, 2.1, 0, false);
      permBand.rotation.x = Math.PI / 2;
      bInner.add(jetPipe, n1Defl, heelBand, permBand);
      bt.add(bInner);
      blenders.push(bt);
      register(bt, bTag as string, `خزان المزج ${bTag} (Blend Tank) — جزيرة التخزين`, 'FIN', [
        ['الأبعاد (DS-001)', 'Ø5.00 × 6.60 م · سقف 1:4 (+7.72 م) · 129.6 م³ (117.8 م³ تشغيل)'],
        ['الحوض والقاعدة', 'حوض احتواء 14.5×8 م (جدار 1.5 م) + Ring Wall (+0.50 م) وميل 1:50'],
        ['الخلط بدون خلاط', 'فوهة نفاثة N3 (3" · 100 م³/س · زاوية 30° للأعلى) + عاكس N1 مغمور بالـ Heel'],
        ['الأمان والتنفيس', 'هواية N9 8" + مانع لهب Flame Arrester + LSHH-352 + رادار LT-351'],
      ]);
      addLabel(`${bTag} · 129.6 m³ · Jet`, bx as number, 8.9, bz as number, '', bTag as string);
    });

    // CENTRAL PUMP PAD (X = 13.5..27.0, Z = -4.6..+1.0)
    buildPumpSkid(ctx, 16.4, -3.2, Math.PI / 2, {
      id: 'P-303',
      name: 'مضخات المزج والضخ النفاث P-303A/B (1+1)',
      status: 'FIN',
      rows: [
        ['الخدمة', 'تدوير الخلط بالنفاثة N3 + استقبال الديزل والمازوت + الضخ إلى TK-601..604'],
        ['التدفق', '100 م³/س (خلط ≥ 30 دقيقة قبل التحليل والنقل)'],
      ],
    });
    addLabel('P-303A/B', 16.4, 2.4, -3.2, '', 'P-303');

    buildPumpSkid(ctx, 19.6, -3.2, 0, {
      id: 'P-4',
      name: 'مضخة الديزل P-302 (P-4)',
      status: 'FIN',
      rows: [
        ['الكود', 'P-302 (P-4)'],
        ['التصريف', '25 م³/س × 20 م'],
        ['الخدمة', 'ضخ الديزل إلى سحب مضخات المزج P-303A/B'],
      ],
    });
    registry['P-302'] = registry['P-4'];

    // TANK ISLAND NE BUND: TK-801 (Diesel 83.1 m3) & TK-802 (Mazout 83.1 m3 + HE-802) (16.0 x 7.4 m, wall 1.15 m)
    {
      const bx0 = 29.5,
        bx1 = 45.5,
        bz0 = -12.8,
        bz1 = -5.4,
        bh = 1.15;
      const bCx = (bx0 + bx1) / 2,
        bCz = (bz0 + bz1) / 2;
      const fmBund = new THREE.Group();
      fmBund.add(
        makeBox(bx1 - bx0, bh, 0.35, mats.pitConcrete, bCx, bh / 2, bz0),
        makeBox(bx1 - bx0, bh, 0.35, mats.pitConcrete, bCx, bh / 2, bz1),
        makeBox(0.35, bh, bz1 - bz0, mats.pitConcrete, bx0, bh / 2, bCz),
        makeBox(0.35, bh, bz1 - bz0, mats.pitConcrete, bx1, bh / 2, bCz)
      );
      const fmFloor = placeMesh(new THREE.PlaneGeometry(bx1 - bx0 - 0.35, bz1 - bz0 - 0.35), mats.concrete, bCx, 0.155, bCz, false);
      fmFloor.rotation.x = -Math.PI / 2;
      fmBund.add(fmFloor);
      const fmStairOut = buildStaircase(mats, bh, 1.5, 0.75);
      fmStairOut.position.set(31.5, 0, -3.9);
      fmStairOut.rotation.y = Math.PI;
      fmBund.add(fmStairOut);
      plant.add(fmBund);

      // TK-801 (Diesel 83.1 m3)
      const tk801 = buildTank(ctx, 34.0, -9.1, {
        r: 2.3,
        h: 5.0,
        cone: 0,
        leg: 0.3,
        plinthH: 0.3,
        topHeadType: 'cone',
        roofSlope: 0.25,
        toeBoard: true,
        ladderDeg: 195,
        shellManway: { sizeIn: 30, y: 1.05, deg: 245 },
        roofManway: { sizeIn: 30, deg: 320, offsetFrac: 0.55 },
        level: 0.68,
        liq: 0xc9a928,
        water: false,
        ss: false,
        skipAgitator: true,
        skipSightWindow: true,
        skipDefaultVent: true,
        nozzles: [
          { sizeIn: 3, y: 4.9, deg: 270 },
          { sizeIn: 2, y: 0.6, deg: 90 },
          { sizeIn: 2, y: 0.9, deg: 45 },
          { sizeIn: 2, y: 0.4, deg: 315 },
          { sizeIn: 1, y: 1.3, deg: 135 },
          { sizeIn: 1.5, y: 5.7, deg: 240, offsetR: 0.5, vertical: 'up' },
          { sizeIn: 3, y: 5.88, deg: 0, offsetR: 0, vertical: 'up' },
          { sizeIn: 4, y: 5.65, deg: 40, offsetR: 1.0, vertical: 'up' },
        ],
      });
      const tk801Inner = new THREE.Group();
      tk801Inner.name = 'internals';
      tk801Inner.add(makeCyl(0.055, 0.055, 4.4, mats.steelSS, -2.05, 2.7, 0, 12, false, false));
      tk801.add(tk801Inner);
      storageTanks.push(tk801);
      register(tk801, 'TK-801', 'خزان الديزل الرئيسي TK-801 (83.1 m³ · API 650) — المرافق', 'FIN', [
        ['الأبعاد (DS-001)', 'Ø4.60 × 5.00 م · سقف 1:4 (+5.88 م) · 83.1 م³ (≈75 م³ تشغيل)'],
        ['الحماية والداخلية', 'صلب كربوني مطلي (غير معزول) + ماسورة نزول داخلية N1 لمنع التناثر'],
        ['الفتحات والخدمة', 'فتحتا M-2 و N5 (30") + Davit · تغذية TK-301 وسخانات H-701A/B'],
      ]);
      addLabel('TK-801 Diesel · 83.1 m³', 34.0, 7.1, -9.1, '', 'TK-801');

      // TK-802 (Mazout 83.1 m3 — 50 mm insulated + 3 x 20 kW HE-802 bayonet heaters + JY-844)
      const tk802 = buildTank(ctx, 41.0, -9.1, {
        r: 2.3,
        h: 5.0,
        cone: 0,
        leg: 0.3,
        plinthH: 0.3,
        topHeadType: 'cone',
        roofSlope: 0.25,
        toeBoard: true,
        ladderDeg: 195,
        shellManway: { sizeIn: 30, y: 1.2, deg: 255 },
        roofManway: { sizeIn: 30, deg: 320, offsetFrac: 0.55 },
        level: 0.62,
        liq: 0x3b2314,
        water: false,
        ss: true,
        skipAgitator: true,
        skipSightWindow: true,
        skipDefaultVent: true,
        nozzles: [
          { sizeIn: 3, y: 4.9, deg: 270 },
          { sizeIn: 2, y: 0.65, deg: 215 },
          { sizeIn: 4, y: 0.7, deg: 90, color: 0xef4444 },
          { sizeIn: 2, y: 1.1, deg: 45 },
          { sizeIn: 1.5, y: 1.3, deg: 45 },
          { sizeIn: 1, y: 1.8, deg: 315 },
          { sizeIn: 2, y: 0.4, deg: 315 },
          { sizeIn: 3, y: 5.88, deg: 0, offsetR: 0, vertical: 'up' },
          { sizeIn: 4, y: 5.65, deg: 40, offsetR: 1.0, vertical: 'up' },
        ],
      });
      [-0.35, 0, 0.35].forEach((hz) => {
        tk802.add(makeBox(0.32, 0.24, 0.24, stdMat(0xef4444), 2.55, 0.7, hz));
      });
      tk802.add(makeBox(0.55, 0.9, 0.35, mats.greyBox, 2.95, 1.0, 0.9));
      const tk802Inner = new THREE.Group();
      tk802Inner.name = 'internals';
      tk802Inner.add(makeCyl(0.055, 0.055, 4.4, mats.steelSS, -2.05, 2.7, 0, 12, false, false));
      [-0.35, 0, 0.35].forEach((hz) => {
        const el = makeCyl(0.055, 0.055, 2.8, stdMat(0xf97316, { emissive: 0xea580c, emissiveIntensity: 0.7 }), 0.85, 0.7, hz, 12, false, false);
        el.rotation.z = Math.PI / 2;
        tk802Inner.add(el);
      });
      tk802Inner.add(makeBox(0.45, 0.06, 0.06, stdMat(0x22d3ee), 1.4, 1.1, -1.4, false));
      tk802.add(tk802Inner);
      storageTanks.push(tk802);
      register(tk802, 'TK-802', 'خزان المازوت TK-802 (83.1 m³ + سخانات HE-802 3×20 kW)', 'FIN', [
        ['الأبعاد (DS-001)', 'Ø4.60 × 5.00 م · عزل صوف صخري 50 مم + ألومنيوم · 83.1 م³'],
        ['التسخين', '3 سخانات كهربائية Bayonet HE-802 (3×20 kW عند EL 0.40) + SCR JY-844'],
        ['الحماية', 'مفتاح LSLL-843 عند EL 0.80 (فوق عناصر التسخين) + أنبوب نزول N1'],
        ['الخدمة', 'تغذية المازوت P-803A/B إلى مزج P-303 وغسيل مضخات P-301'],
      ]);
      addLabel('TK-802 Mazout · 83.1 m³', 41.0, 7.1, -9.1, '', 'TK-802');

      // Fuel Pumps: P-803A/B & P-804A/B on Central Pump Pad + P-802 unloading pump
      buildPumpSkid(ctx, 44.2, -3.5, Math.PI / 2, {
        id: 'P-802',
        name: 'مضخة تفريغ الوقود P-802 (TK-801/802)',
        status: 'FIN',
        rows: [['الخدمة', 'تفريغ صهاريج الوقود (ST-811/ST-831 في موقف DU) إلى TK-801 & TK-802']],
      });
      buildPumpSkid(ctx, 22.6, -3.2, 0, {
        id: 'P-803',
        name: 'مضخات غسيل المازوت P-803A/B',
        status: 'FIN',
        rows: [['الخدمة', 'خط 3"-MZ-8302 غسيل وتفريغ مضخات P-301A/B/C بالمازوت الساخن']],
      });
      buildPumpSkid(ctx, 25.4, -3.2, 0, {
        id: 'P-804',
        name: 'مضخات وقود السخانات P-804A/B',
        status: 'FIN',
        rows: [['الخدمة', 'تغذية حوارق H-701A/B بالديزل عبر خط 1½"-DS-8401/8402']],
      });

      // Parked Fuel Supply Tanker ST-811 inside DU Lay-By (X = 38.0, Z = -16.1) facing East clockwise
      const fuelTruck = buildRoadTanker(mats, 0xb45309, 0xfef3c7, { liqColor: 0xd97706, liqEmissive: 0x78350f });
      fuelTruck.position.set(38.0, 0.14, -16.1);
      fuelTruck.rotation.y = -Math.PI / 2;
      if (fuelTruck.userData.setLiquidState) {
        (fuelTruck.userData.setLiquidState as (f: number, p: boolean) => void)(0.75, false);
      }
      plant.add(fuelTruck);
      register(fuelTruck, 'ST-811', 'صهريج تزويد الوقود ST-811 / ST-831 (موقف DU)', 'FIN', [
        ['الموقع', 'موقف التفريغ DU شمال الجزيرة (اتجاه دوراني واحد بدون رجوع)'],
        ['الخدمة', 'تزويد خزانات TK-801 (الديزل) و TK-802 (المازوت) عبر P-802'],
      ]);

      // Fuel Piping via Culverts (Loop West X=8.5, Z=-9.1 / +7.5 at y=-0.25)
      buildPipe(ctx, 'S-TK801-301', [[34.0, 0.8, -6.8], [19.6, 0.8, -3.2]], 0xa08a20, { r: 0.13, v: 0.5 });
      buildPipe(
        ctx,
        'S-MZ-8302',
        [
          [41.0, 0.9, -6.8],
          [22.6, 0.9, -3.2],
          [11.8, 1.2, -3.2],
          [11.8, 1.2, 7.5],
          [8.5, -0.25, 7.5],
          [5.0, -0.25, 7.5],
          [3.5, 1.2, 7.5],
          [3.5, 1.2, 20.6],
          [-14.2, 1.2, 20.6],
        ],
        0x5c3614,
        {
          r: 0.13,
          v: 0.85,
          info: {
            name: 'خط 3"-MZ-8302 — Mazout Flush ← P-301 (عبر نفق الجزيرة)',
            status: 'FIN',
            rows: [
              ['من → إلى', 'TK-802 ← P-803A/B ← نفق الطريق الدائري ← P-301A/B/C'],
              ['الخدمة', 'تسييل ومنع تجمد الزيت في مضخات P-301 عند الإيقاف'],
            ],
          },
        }
      );
      buildPipe(ctx, 'S-MZ-BLEND', [[22.6, 1.1, -3.2], [16.4, 1.1, -3.2]], 0x5c3614, {
        r: 0.12,
        v: 0.9,
        info: {
          name: 'حقن المازوت للخلط — P-803 ← سحب P-303',
          status: 'FIN',
          rows: [
            ['من → إلى', 'TK-802 ← P-803A/B ← سحب مضخات المزج P-303A/B'],
            ['النسبة', '10% من الزيت الجاف عبر خط الخلط النفاث N3'],
          ],
        },
      });
      buildPipe(
        ctx,
        'S-DS-8401',
        [
          [34.0, 0.9, -6.8],
          [25.4, 0.9, -3.2],
          [25.4, 1.4, -4.8],
          [11.8, 1.4, -4.8],
          [11.8, 1.4, -9.1],
          [8.5, -0.25, -9.1],
          [5.0, -0.25, -9.1],
          [3.5, 1.4, -14.8],
          [-7.8, 1.4, -19.0],
          [-11.8, 1.4, -19.0],
        ],
        0xa08a20,
        {
          r: 0.11,
          v: 0.9,
          info: {
            name: 'خط 1½"-DS-8401/8402 — وقود الديزل ← H-701A/B',
            status: 'FIN',
            rows: [
              ['من → إلى', 'TK-801 ← P-804A/B ← نفق الطريق الدائري ← حوارق H-701A & H-701B'],
              ['الخدمة', 'تغذية الديزل لمشاعل سخانات الزيت الساخن'],
            ],
          },
        }
      );
    }

    // CT-801 (US-01) 2-Cell Cooling Tower (8 x 13 m, Air Inlets W + E) at (18.0, 0, 8.2)
    const ct = new THREE.Group();
    ct.position.set(18.0, 0, 8.2);
    const lv = tex.makeStripeTexture('#6d8aa0', '#8aa5b8', 10);
    lv.repeat.set(6, 1);
    const ctWallMat = new THREE.MeshStandardMaterial({ map: lv, roughness: 0.68, metalness: 0.2 });

    // Cold water basin walls + slab + 40 m3 clear water volume (8 x 13 m footprint)
    ct.add(
      makeBox(8.4, 0.85, 13.4, mats.pitConcrete, 0, 0.425, 0),
      makeBox(7.6, 0.18, 12.6, mats.concrete, 0, 0.25, 0)
    );
    const ctWaterVol = makeBox(7.6, 0.56, 12.6, mats.waterClear, 0, 0.64, 0, false);
    ct.add(ctWaterVol);
    ct801LiquidObjs.push(ctWaterVol);

    // Enclosure walls: Solid N + S end walls, upper casing W + E with open louvered air intakes below (y = 0.85..2.5)
    const ctNorthWall = placeMesh(new THREE.BoxGeometry(8.0, 6.6, 0.18), ctWallMat, 0, 4.15, -6.41);
    const ctSouthWall = placeMesh(new THREE.BoxGeometry(8.0, 6.6, 0.18), ctWallMat, 0, 4.15, 6.41);
    const ctCellDivider = placeMesh(new THREE.BoxGeometry(7.6, 5.2, 0.14), ctWallMat, 0, 3.6, 0);
    const ctEastUpper = placeMesh(new THREE.BoxGeometry(0.18, 4.95, 12.64), ctWallMat, 3.91, 4.97, 0);
    const ctWestUpper = placeMesh(new THREE.BoxGeometry(0.18, 4.95, 12.64), ctWallMat, -3.91, 4.97, 0);
    const ctDeckEast = placeMesh(new THREE.BoxGeometry(4.0, 0.16, 13.0), ctWallMat, 2.0, 7.45, 0);
    const ctDeckWest = placeMesh(new THREE.BoxGeometry(4.0, 0.16, 13.0), ctWallMat, -2.0, 7.45, 0);
    const ctWestLouvers = new THREE.Group();
    const ctEastLouvers = new THREE.Group();
    for (let li = 0; li < 4; li++) {
      const ly = 1.08 + li * 0.36;
      const wl = makeBox(0.24, 0.06, 12.4, mats.steelDark, -3.92, ly, 0);
      wl.rotation.z = -0.52;
      const el = makeBox(0.24, 0.06, 12.4, mats.steelDark, 3.92, ly, 0);
      el.rotation.z = 0.52;
      ctWestLouvers.add(wl);
      ctEastLouvers.add(el);
    }

    ct.add(
      ctNorthWall,
      ctSouthWall,
      ctCellDivider,
      ctEastUpper,
      ctWestUpper,
      ctDeckEast,
      ctDeckWest,
      ctWestLouvers,
      ctEastLouvers,
      makeCyl(2.2, 2.35, 1.35, stdMat(0x8d9aa4, { roughness: 0.5 }), 0, 8.1, -3.25, 32, true),
      makeCyl(2.2, 2.35, 1.35, stdMat(0x8d9aa4, { roughness: 0.5 }), 0, 8.1, 3.25, 32, true),
      // LCV-801 Makeup Float Valve & Stainless Float Ball inside Basin
      makeCyl(0.08, 0.08, 0.75, mats.steelSS, 3.2, 1.0, 4.2, 10, false, false),
      makeCyl(0.03, 0.03, 0.75, mats.steelSS, 2.85, 0.95, 4.2, 8, false, false),
      placeMesh(new THREE.SphereGeometry(0.22, 12, 10), stdMat(0xf59e0b, { metalness: 0.5, roughness: 0.3 }), 2.45, 0.94, 4.2, false)
    );
    ct.children[ct.children.length - 2].rotation.z = Math.PI / 2;
    ct801CutawayObjs.push(ctWestUpper, ctWestLouvers, ctDeckWest, ctSouthWall);

    // Internal Stages of CT-801 (2 cells)
    [
      [-3.6, -6.1],
      [3.6, -6.1],
      [-3.6, 0],
      [3.6, 0],
      [-3.6, 6.1],
      [3.6, 6.1],
    ].forEach(([px, pz]) => {
      ct.add(makeBox(0.22, 6.5, 0.22, mats.steelDark, px, 4.1, pz, false));
    });
    const pvcFillMat = stdMat(0x2563eb, { roughness: 0.75, metalness: 0.08 });
    const pvcAltMat = stdMat(0x475569, { roughness: 0.75, metalness: 0.1 });
    [-3.25, 3.25].forEach((cz) => {
      [2.0, 3.05, 4.1].forEach((fy, tierIdx) => {
        for (let pk = -2; pk <= 2; pk++) {
          ct.add(makeBox(6.8, 0.58, 1.0, tierIdx % 2 === 0 ? pvcFillMat : pvcAltMat, 0, fy, cz + pk * 1.15, false));
        }
      });
    });
    // Hot Water Spray Headers & Nozzles
    ct.add(makeCyl(0.18, 0.18, 11.8, mats.steelSS, 0, 5.2, 0, 14, false, false));
    ct.children[ct.children.length - 1].rotation.x = Math.PI / 2;
    [-2.4, -0.8, 0.8, 2.4].forEach((bx) => {
      const br = makeCyl(0.09, 0.09, 11.2, mats.steelSS, bx, 5.15, 0, 10, false, false);
      br.rotation.x = Math.PI / 2;
      ct.add(br);
      [-4.8, -2.6, 2.6, 4.8].forEach((nz) => {
        ct.add(makeCyl(0.05, 0.14, 0.22, stdMat(0xd97706, { metalness: 0.5 }), bx, 4.98, nz, 10, false, false));
      });
    });
    const sprayCurtain = makeBox(6.9, 0.35, 11.4, stdMat(0x7dd3fc, { transparent: true, opacity: 0.32, roughness: 0.1 }), 0, 4.65, 0, false);
    ct.add(sprayCurtain);
    ct801LiquidObjs.push(sprayCurtain);

    for (let li = -7; li <= 7; li++) {
      const slat = makeBox(6.8, 0.06, 0.42, mats.steelDark, 0, 6.35, li * 0.75, false);
      slat.rotation.x = 0.52;
      ct.add(slat);
    }

    const ctFans: THREE.Group[] = [];
    [-3.25, 3.25].forEach((cz) => {
      const fan = new THREE.Group();
      fan.position.set(0, 7.75, cz);
      for (let b = 0; b < 4; b++) {
        const bl = makeBox(1.9, 0.06, 0.55, stdMat(0x1c1c1c, { roughness: 0.4 }), 1.0, 0, 0);
        const pv = new THREE.Group();
        pv.rotation.y = (b * Math.PI) / 2;
        pv.add(bl);
        fan.add(pv);
      }
      ct.add(fan);
      ctFans.push(fan);
    });
    anim.push((_t, dt) => {
      ctFans.forEach((f) => {
        f.rotation.y += dt * 7;
      });
    });
    plant.add(ct);
    addContactShadow(plant, tex, 18.0, 8.2, 7.5, 0.45);
    register(ct, 'US-01', 'برج التبريد CT-801 (خليتان 8×13 م · مداخل هواء W+E)', 'FIN', [
      ['الكود والأبعاد', 'CT-801 (US-01) · خليتان (2 cells 8 × 13 م) · مداخل هواء غرب وشرق'],
      ['الحمل الكلي', '≈ 260 م³/س · حوض تجميع 40 م³ + صمام تعويض LCV-801'],
      ['الخدمة', 'E-302 (238 م³/س) + المبرّد CH-301 / TK-302'],
      ['المضخات', 'P-801A/B + وحدة جرعات X-801 جنوب البرج'],
      ['الدرجات', '32 ← 47.8 °C'],
    ]);
    registry['CT-801'] = ct;
    addLabel('CT-801 (2 Cells 8×13 · W+E)', 18.0, 9.6, 8.2, '', 'US-01');
    [
      ['مراوح السحب العلوي (خليتان Induced-Draft)', 18.0, 8.3, 4.95],
      ['مصيدة الرذاذ (Drift Eliminator)', 18.0, 6.5, 8.2],
      ['شبكة الرشاشات والفوهات (47.8 °C)', 18.0, 5.35, 8.2],
      ['حشوات التبادل الحراري (PVC Fill)', 18.0, 3.3, 8.2],
      ['مداخل الهواء (W+E) والحوض البارد LCV-801', 14.5, 1.3, 12.4],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => activeCutaway === 'ct801';
    });

    buildPumpSkid(ctx, 16.4, 16.3, 0, {
      id: 'P-801',
      name: 'مضخات تدوير مياه التبريد P-801A/B',
      status: 'FIN',
      rows: [['الخدمة', 'سحب من حوض CT-801 (40 م³) وضخ إلى E-302 & CH-301']],
    });
    const x801 = buildDosingSkid(ctx, 20.0, 16.3, 0x0ea5e9, 0);
    register(x801, 'X-801', 'وحدة معالجة مياه التبريد X-801', 'FIN', [
      ['الخدمة', 'حقن مانع التكلس والتآكل والبيوسيد في حوض CT-801'],
    ]);

    // PS-07 HOT OIL HEATERS (19 x 9.5 m: X = -14.5..+4.5, Z = -23.8..-14.3, North Center, 15.0 m from Main Building)
    {
      const h701a = buildHotOilHeater(ctx, -11.8, -19.0, Math.PI / 2);
      heaterUnits.push(h701a);
      register(h701a, 'H-701A', 'سخان الزيت الساخن H-701A (3.0 MW) — PS-07', 'FIN', [
        ['القدرة', '3.0 ميجاوات (2 × 3.0 MW) + حارق ديزل + لوحة BMS-A'],
        ['الفصل الآمن', '15.0 م عن المبنى الرئيسي · 16.1 م عن TK-303A · ≥ 21.6 م عن PS-02'],
        ['التوزيع', 'P-701A/B ← E-301 (200/170 °C) و P-703A/B ← E-201 (≤130 °C)'],
      ]);
      addLabel('H-701A · 3.0 MW', -11.8, 10.1, -19.0, '', 'H-701A');

      const h701b = buildHotOilHeater(ctx, -7.8, -19.0, Math.PI / 2);
      heaterUnits.push(h701b);
      register(h701b, 'H-701B', 'سخان الزيت الساخن H-701B (3.0 MW) — PS-07', 'FIN', [
        ['القدرة', '3.0 ميجاوات (Thermal Oil Helical Coil) + حارق ديزل + لوحة BMS-B'],
        ['الخدمة', 'التشغيل التوازي مع H-701A لتغطية أحمال PS-03 & PS-02'],
      ]);
      addLabel('H-701B · 3.0 MW', -7.8, 10.1, -19.0, '', 'H-701B');
      [
        ['الملف الحلزوني المزدوج (13+10 لفة)', -11.8, 2.75, -18.7],
        ['مخروط اللهب وحارق الديزل (H-701A)', -11.8, 2.15, -21.2],
        ['ملف H-701B وممر العادم للمدخنة', -7.8, 2.8, -16.9],
      ].forEach(([txt, lx, ly, lz]) => {
        const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
        lbl.dyn = () => activeCutaway === 'heaters';
      });

      // TK-701 stays the highest point of the hot-oil loop (y = 5.4 m, Note 8)
      const tk701 = buildHorizontalDrum(ctx, 1.0, 5.4, -16.4, 4.0, 0.9, 4.0, 0xe8eae6, {
        ellipsoidal: true,
        saddleHeight: 0.5,
        manwaySizeIn: 18,
        topPlatform: true,
        cagedLadder: true,
        nozzles: [
          { tag: 'N1', sizeIn: 3, pos: 'bottom', xOff: -0.35 },
          { tag: 'N6', sizeIn: 1, pos: 'bottom', xOff: 0.45 },
          { tag: 'N2', sizeIn: 4, pos: 'top', xOff: -1.45 },
          { tag: 'N3', sizeIn: 1.5, pos: 'top', xOff: -0.7, psv: true },
          { tag: 'N7', sizeIn: 0.75, pos: 'top', xOff: 0.0 },
          { tag: 'N4', sizeIn: 2, pos: 'head', yOff: -0.45 },
          { tag: 'N5', sizeIn: 2, pos: 'head', yOff: 0.45 },
          { tag: 'N8', sizeIn: 1, pos: 'side', xOff: 0.4 },
          { tag: 'N9', sizeIn: 1, pos: 'side', xOff: -0.5 },
        ],
      });
      storageTanks.push(tk701);
      register(tk701, 'TK-701', 'خزان تمدد الزيت الحراري TK-701 (أعلى نقطة · ASME VIII-1)', 'FIN', [
        ['الأبعاد (DS-002)', 'Ø1.80 × 4.00 م T/T · رأسان إهليجيان 2:1 · 11.71 م³ · ملء بارد 30%'],
        ['الارتفاع (Note 8)', 'مرتفع فوق الهيكل (+5.4 م) كأعلى نقطة لدائرة الزيت الساخن'],
        ['الوسادة والضغط', 'وسادة هواء مضغوطة (بدون نيتروجين) · فتحة 18" M-1 + Davit + منصة بسلم'],
        ['الصلاحية', 'دائرة زيت ساخن ≤ 26 م³ · حماية LSLL-705 (15%) ← إيقاف حوارق H-701A/B'],
      ]);
      addLabel('TK-701 Exp. (Highest Pt)', 1.0, 7.6, -16.4, '', 'TK-701');

      const tk702 = buildHorizontalDrum(ctx, 0.6, 1.9, -21.6, 3.8, 1.3, 0, 0xd97706, {
        ellipsoidal: true,
        pierToc: 0.3,
        saddleHeight: 0.3,
        manwaySizeIn: 30,
        topPlatform: true,
        cagedLadder: true,
        nozzles: [
          { tag: 'N1', sizeIn: 3, pos: 'top', xOff: -1.1 },
          { tag: 'N3', sizeIn: 3, pos: 'top', xOff: -0.25 },
          { tag: 'N2', sizeIn: 2, pos: 'bottom', xOff: 0.0 },
          { tag: 'N4', sizeIn: 2, pos: 'head', yOff: -0.65 },
          { tag: 'N5', sizeIn: 2, pos: 'head', yOff: 0.65 },
        ],
      });
      storageTanks.push(tk702);
      register(tk702, 'TK-702', 'خزان تصريف الزيت الحراري TK-702 (API 650 [A])', 'HOLD', [
        ['الأبعاد (DS-001)', 'Ø2.60 × 3.80 م T/T · رأسان 2:1 · 24.8 م³ (مخزون الدائرة ≈ 20 م³)'],
        ['الارتكاز', 'قاع الخزان +0.60 م · سرجان فولاذيان على أكتاف خرسانية T.O.C. +0.30 م'],
        ['الفتحات', 'فتحة 30" M-1 + Davit + سحب سفلي N2 في منتصف البحور ← P-702'],
        ['ملاحظة المراجعة', 'المقاس قيد الاعتماد (HOLD) لحين تثبيت سعة شبكة أنابيب وملفات التسخين'],
      ]);
      addLabel('TK-702 Drain · 24.8 m³', 0.6, 4.4, -21.6, '', 'TK-702');

      buildPumpSkid(ctx, -3.8, -16.2, 0, {
        id: 'P-701',
        name: 'مضخات الزيت الساخن الرئيسية P-701A/B + ST-701',
        status: 'FIN',
        rows: [
          ['الخدمة', 'تدوير الزيت الحراري عبر H-701A/B ← E-301 (249 م³/س · 200/170 °C)'],
          ['الحماية', 'مصفاة Y-strainer مزدوجة ST-701'],
        ],
      });
      const st701 = buildDuplexStrainer(ctx, -3.8, 0.1, -18.8, 0);
      register(st701, 'ST-701', 'مصفاة سحب مضخات الزيت الساخن ST-701', 'FIN', [['الخدمة', 'حماية P-701A/B']]);

      buildPumpSkid(ctx, 0.6, -19.0, 0, {
        id: 'P-702',
        name: 'مضخة تعبئة وتفريغ الزيت الحراري P-702',
        status: 'FIN',
        rows: [['الخدمة', 'تعبئة وتفريغ TK-702 ↔ TK-701']],
      });

      buildPumpSkid(ctx, -3.8, -21.8, 0, {
        id: 'P-703',
        name: 'مضخات الدائرة الملطّفة PS-02 — P-703A/B + FV-721',
        status: 'FIN',
        rows: [
          ['الخدمة', 'تغذية مسخّن الترسيب E-201 بدائرة زيت ملطّفة ≤ 130 °C (1.5 MW)'],
          ['التحكم', 'صمام الخلط الثلاثي FV-721 (خط 8"-HO-7012/7013)'],
        ],
      });

      // Tempered Loop Supply/Return 8"-HO-7012 / HO-7013 (PS-07 P-703 -> Heater Block E-201 without crossing Spine Road)
      buildPipe(ctx, 'S-HO-7012', [[-3.8, 2.2, -21.8], [-3.8, 2.2, -13.6], [-14.2, 2.2, -13.6], [-14.2, 2.2, -9.3]], 0xe08a1a, {
        r: 0.24,
        v: 1.0,
        insulated: true,
        info: {
          name: '8"-HO-7012 — تغذية E-201 بالدائرة الملطّفة (≤130 °C)',
          status: 'FIN',
          rows: [
            ['من → إلى', 'PS-07 (P-703A/B + FV-721) ← E-201 (PS-02 Heater Block)'],
            ['القدرة', '1.5 ميجاوات'],
          ],
        },
      });
      buildPipe(ctx, 'S-HO-7013', [[-14.2, 2.8, -9.3], [-14.2, 2.8, -14.0], [-7.8, 2.8, -14.0], [-7.8, 2.8, -16.6]], 0xd97706, {
        r: 0.24,
        v: 1.0,
        insulated: true,
      });
    }

    // PS-03 Process Piping & Underground Culvert Crossings (no rack bridges)
    buildPipe(ctx, 'S-306', [[-14.2, 12.65, 10.2], [-14.2, 14.3, 10.2], [-4.1, 14.3, 6.2], [-4.1, 13.2, 6.2]], 0xc93030, {
      r: 0.42,
      gap: 2,
      ps: 0.8,
      v: 1.4,
      insulated: true,
      info: {
        name: 'Stream 306 — بخار V-301 ← E-302 (DN450-VA-3306)',
        status: 'FIN',
        rows: [
          ['الحالة', 'بخار (H2O + NC)'],
          ['الحرارة', '89.9–98.5 °C'],
          ['الضغط', '0.70 bar(a)'],
          ['التدفق', '66.6 طن/يوم (6.53 طن/س)'],
          ['قطر الخط', 'DN450-VA-3306'],
        ],
      },
    });
    buildPipe(ctx, 'C1', [[-14.2, 1.4, 10.2], [-14.2, 1.2, 20.6]], 0x7a4a1f, { r: 0.28, v: 1.2 });
    buildPipe(ctx, 'C2', [[-14.2, 1.2, 20.6], [-10.0, 1.2, 20.6], [-10.0, 1.2, 17.2], [-7.2, 1.2, 17.2]], 0x7a4a1f, { r: 0.28, v: 1.2 });
    buildPipe(ctx, 'C3', [[-7.2, 1.2, 10.2], [-9.2, 1.2, 10.2], [-9.2, 10.82, 10.2], [-11.8, 10.82, 10.2]], 0x7a4a1f, {
      r: 0.28,
      v: 1.2,
      info: {
        name: 'دائرة الفاصل V-301 ← E-301 ← N-R (Flash Box +10.82)',
        status: 'FIN',
        rows: [
          ['الحالة', 'سائل (زيت رطب) عبر صمام PV-303 إلى صندوق الوميض'],
          ['الغرض', 'تسخين الزيت إلى 90 °C تحت تفريغ +6.5° إزاحة مماسية'],
          ['قطر الخط', '12" Sch40 / 8" N-R [D]'],
          ['الحرارة', '≈ 90 °C (bulk)'],
        ],
      },
    });
    buildPipe(ctx, 'CD', [[-0.5, 11.9, 6.2], [-0.5, 6.0, 6.2], [-2.1, 6.0, 6.2], [-2.1, 4.25, 6.2]], 0x3a8fd0, { r: 0.2 });
    buildPipe(ctx, 'CD2', [[-0.5, 6.0, 6.2], [1.1, 6.0, 6.2], [1.1, 4.25, 6.2]], 0x3a8fd0, { r: 0.2 });
    buildPipe(ctx, 'VENT', [[-2.1, 4.15, 6.2], [-2.1, 5.6, 10.6], [2.6, 5.6, 10.6]], 0xc93030, { r: 0.16, ps: 0.5 });
    buildPipe(ctx, 'VENT2', [[2.6, 4.9, 10.6], [2.6, 4.9, 14.5], [-2.2, 1.5, 14.5]], 0xc93030, { r: 0.16, ps: 0.5 });
    buildPipe(ctx, 'D302-IN', [[-2.2, 1.5, 14.5], [-2.4, 1.8, 20.2]], 0xc93030, { r: 0.14, ps: 0.5 });
    buildPipe(ctx, 'S-DR-3344', [[-2.4, 0.7, 20.2], [-2.4, 0.4, 23.6], [-47.2, 0.4, 23.6], [-50.55, -0.35, 20.6]], 0x3a8fd0, { r: 0.12, v: 0.8 });
    buildPipe(ctx, 'S-311', [[-2.4, 2.6, 20.2], [-2.4, 9.0, 20.2]], 0xc93030, {
      r: 0.16,
      ps: 0.5,
      info: {
        name: 'Stream 311 — غاز عادم VP-301 / D-302 ← الجو',
        status: 'FIN',
        rows: [
          ['الحالة', 'غاز (هواء + H2O) عبر مصيدة الرذاذ D-302 N2 3"'],
          ['التدفق', '1.40 طن/يوم ≈ 100 كجم/س'],
          ['الحرارة', '12–20 °C'],
          ['قطر الخط', '3" (D-302) [A]'],
        ],
      },
    });
    buildPipe(ctx, 'S-313', [[-2.1, 0.45, 6.2], [-2.1, 0.35, 23.6], [-47.2, 0.35, 23.6], [-50.55, -0.35, 20.6]], 0x3a8fd0, {
      r: 0.18,
      v: 0.8,
      info: {
        name: 'Stream 313 — مكثّف D-301A/B ← الصرف TK-901',
        status: 'FIN',
        rows: [
          ['الحالة', 'سائل (ماء + هيدروكربونات خفيفة)'],
          ['التدفق', '66.6 طن/يوم (صرف بالجاذبية من N4)'],
          ['الحرارة', '≈ 52 °C'],
          ['قطر الخط', '3"'],
        ],
      },
    });
    buildPipe(ctx, 'S-313B', [[1.1, 0.45, 6.2], [1.1, 0.35, 23.6], [-2.1, 0.35, 23.6]], 0x3a8fd0, { r: 0.16, v: 0.8 });

    // Cooling Water Supply/Return through Loop West Culvert (8.5, +7.5) at y = -0.25
    buildPipe(
      ctx,
      'CWS',
      [
        [16.4, 1.4, 16.3],
        [12.0, 1.4, 16.3],
        [12.0, 1.4, 7.5],
        [8.5, -0.25, 7.5],
        [5.0, -0.25, 7.5],
        [3.1, 2.0, 6.2],
        [3.1, 11.9, 6.2],
      ],
      0x2a5fd0,
      {
        r: 0.28,
        v: 1,
        info: {
          name: 'Stream 330 — ماء تبريد CT-801 ← E-302 / CH-301 (عبر نفق 8.5)',
          status: 'FIN',
          rows: [
            ['من → إلى', 'CT-801 (P-801A/B) ← نفق الطريق الدائري ← E-302 & CH-301'],
            ['الحرارة', '32 °C'],
            ['التدفق', '238 م³/س'],
            ['قطر الخط', '8" [D]'],
          ],
        },
      }
    );
    buildPipe(ctx, 'CWS-3346', [[5.0, 1.5, 7.5], [3.5, 1.5, 14.5], [1.8, 1.5, 14.5]], 0x2a5fd0, { r: 0.12, v: 0.9 });
    buildPipe(
      ctx,
      'CWR',
      [
        [-4.1, 11.9, 6.2],
        [-4.1, 2.0, 6.2],
        [5.0, -0.25, 7.5],
        [8.5, -0.25, 7.5],
        [12.0, 1.8, 7.5],
        [14.0, 7.4, 8.2],
      ],
      0x2a5fd0,
      {
        r: 0.28,
        v: 1,
        info: {
          name: 'Stream 331 — ماء تبريد راجع ← CT-801',
          status: 'FIN',
          rows: [
            ['من → إلى', 'E-302 & CH-301 (3347) ← نفق الطريق الدائري ← CT-801'],
            ['الحرارة', '47.8 °C'],
            ['التدفق', '238 م³/س'],
            ['قطر الخط', '8" [D]'],
          ],
        },
      }
    );

    // Diesel Day Tank TK-301 -> Loop West Culvert (8.5, +7.5) -> Central Pump Pad P-302 -> P-303
    buildPipe(
      ctx,
      'S-314',
      [
        [1.8, 0.55, 20.6],
        [4.2, 0.55, 20.6],
        [4.2, 0.55, 7.5],
        [8.5, -0.25, 7.5],
        [12.0, 0.85, 7.5],
        [19.6, 0.85, -3.2],
        [16.4, 0.85, -3.2],
      ],
      0xa08a20,
      {
        r: 0.16,
        v: 0.9,
        info: {
          name: 'Stream 314 — ديزل TK-301 ← P-302 ← سحب P-303',
          status: 'FIN',
          rows: [
            ['المسار', 'TK-301 ← نفق 8.5 ← P-302 ← سحب مضخات المزج P-303A/B'],
            ['التدفق', '10% من شحنة الزيت الجاف'],
            ['الحرارة', '30 °C'],
            ['قطر الخط', '3"'],
          ],
        },
      }
    );

    // Dry Oil Transfer P-301 -> Loop West Culvert (8.5, +7.5) -> TK-303A/B & Jet-Mixing Loop
    buildPipe(
      ctx,
      'S-DRY-BLEND-B',
      [
        [-14.2, 1.2, 20.6],
        [-14.2, 1.2, 22.8],
        [4.2, 1.2, 22.8],
        [4.2, 1.2, 7.5],
        [8.5, -0.25, 7.5],
        [12.2, 1.2, 7.5],
        [12.2, 1.2, -9.1],
        [23.7, 0.85, -9.1],
      ],
      0x1f8a45,
      {
        r: 0.22,
        v: 1.0,
        info: {
          name: 'نقل الزيت الجاف — P-301 ← نفق 8.5 ← TK-303A/B (N1 10")',
          status: 'FIN',
          rows: [
            ['المسار', 'V-301 (P-301) ← نفق الطريق الدائري ← تعبئة مغمورة N1 في TK-303A/B'],
            ['الكمية', '89.7 طن/دفعة (فوهة N1 + عاكس داخلي عند EL 0.35 م)'],
          ],
        },
      }
    );
    buildPipe(ctx, 'S-DRY-BLEND-A', [[12.2, 0.85, -9.1], [16.8, 0.85, -9.1]], 0x1f8a45, { r: 0.22, v: 1.0 });
    buildPipe(ctx, 'S-JET-SUC', [[16.8, 0.75, -6.6], [16.8, 0.75, -4.8], [23.7, 0.75, -4.8], [23.7, 0.75, -6.6]], 0x1f8a45, { r: 0.2, v: 1.0 });
    buildPipe(ctx, 'S-JET-SUC-HDR', [[16.4, 0.75, -4.8], [16.4, 1.1, -3.2]], 0x1f8a45, { r: 0.2, v: 1.0 });
    buildPipe(ctx, 'S-JET-RET', [[16.4, 1.35, -3.2], [16.4, 1.65, -4.8], [16.8, 1.65, -6.6]], 0x1f8a45, { r: 0.16, v: 1.2 });
    buildPipe(ctx, 'S-JET-RET-B', [[16.4, 1.65, -4.8], [23.7, 1.65, -4.8], [23.7, 1.65, -6.6]], 0x1f8a45, { r: 0.16, v: 1.2 });

    // Hot Oil Loop: PS-07 <-> Spine Culvert (-5.5, GZ1) <-> E-301 (-7.2, 13.8) (TK-701 remains highest point)
    buildPipe(
      ctx,
      'HI',
      [
        [-11.8, 2.0, -16.6],
        [-3.8, 2.0, -16.2],
        [-5.5, 2.0, -6.0],
        [-5.5, -0.25, -6.0],
        [-5.5, -0.25, 2.0],
        [-5.5, 3.4, 2.0],
        [-5.5, 3.4, 13.8],
        [-7.2, 3.4, 13.8],
      ],
      0xe08a1a,
      {
        r: 0.3,
        v: 1.1,
        insulated: true,
        info: {
          name: 'Stream 320 — زيت ساخن PS-07 ← نفق -5.5 ← E-301',
          status: 'FIN',
          rows: [
            ['من → إلى', 'H-701A/B ← P-701A/B ← نفق الطريق المحوري (-5.5) ← E-301'],
            ['الحرارة', '200 °C'],
            ['التدفق', '249 م³/س'],
            ['الحمل', '55.7 جيجاجول/دفعة'],
            ['قطر الخط', '8" [D]'],
          ],
        },
      }
    );
    buildPipe(
      ctx,
      'HO',
      [
        [-7.2, 3.4, 13.8],
        [-4.5, 3.4, 13.8],
        [-4.5, 3.4, 2.0],
        [-5.5, -0.25, 2.0],
        [-5.5, -0.25, -6.0],
        [-5.5, 2.8, -6.0],
        [-7.8, 2.8, -16.6],
      ],
      0xe08a1a,
      {
        r: 0.3,
        v: 1.1,
        insulated: true,
        info: {
          name: 'Stream 321 — زيت ساخن راجع ← PS-07 (TK-701 أعلى نقطة)',
          status: 'FIN',
          rows: [
            ['من → إلى', 'E-301 ← نفق -5.5 ← خط رجوع H-701A/B (TK-701 أعلى نقطة بالدائرة)'],
            ['الحرارة', '170 °C'],
            ['التدفق', '249 م³/س'],
            ['قطر الخط', '8" [D]'],
          ],
        },
      }
    );
  }

  /* ---------- 5. PS-06 STORAGE (BUND 18.3×18.3) + OWNER KILN + CLOCKWISE PL PRODUCT LOADING ---------- */
  const stor: THREE.Group[] = [];
  {
    // PS-06 oil-tight concrete bund (18.3 x 18.3 m, wall 1.6 m [A]): X = 28.0..46.3, Z = -1.8..+16.5 (9.8 m clear of East fence X=55)
    {
      const bx0 = 28.0,
        bx1 = 46.3,
        bz0 = -1.8,
        bz1 = 16.5,
        bh = 1.6;
      const bCx = (bx0 + bx1) / 2,
        bCz = (bz0 + bz1) / 2;
      const bund6 = new THREE.Group();
      bund6.add(
        makeBox(bx1 - bx0, bh, 0.4, mats.pitConcrete, bCx, bh / 2, bz0),
        makeBox(bx1 - bx0, bh, 0.4, mats.pitConcrete, bCx, bh / 2, bz1),
        makeBox(0.4, bh, bz1 - bz0, mats.pitConcrete, bx0, bh / 2, bCz),
        makeBox(0.4, bh, bz1 - bz0, mats.pitConcrete, bx1, bh / 2, bCz)
      );
      const fl6 = placeMesh(new THREE.PlaneGeometry(bx1 - bx0 - 0.4, bz1 - bz0 - 0.4), mats.concrete, bCx, 0.155, bCz, false);
      fl6.rotation.x = -Math.PI / 2;
      bund6.add(fl6);
      const stTex = tex.makeStripeTexture('#f2b705', '#1a1a1a', 8);
      stTex.repeat.set((bx1 - bx0) / 1.5, 1);
      bund6.add(
        placeMesh(new THREE.BoxGeometry(bx1 - bx0, 0.06, 0.48), new THREE.MeshStandardMaterial({ map: stTex, roughness: 0.6 }), bCx, bh + 0.03, bz0),
        makeCyl(0.14, 0.14, 0.3, stdMat(0xc62828), 29.0, 0.45, bz0 - 0.55, 10)
      );
      const st6Out = buildStaircase(mats, bh, 1.8, 0.8);
      st6Out.position.set(34.5, 0, bz0 - 1.8);
      bund6.add(st6Out);
      plant.add(bund6);
    }

    const tankCoords: [string, number, number][] = [
      ['TK-603', 32.6, 2.8],
      ['TK-604', 41.7, 2.8],
      ['TK-601', 32.6, 11.9],
      ['TK-602', 41.7, 11.9],
    ];
    tankCoords.forEach(([tag, tx, tz], i) => {
      const tg = buildTank(ctx, tx, tz, {
        r: 3.2,
        h: 8.3,
        cone: 0,
        leg: 0.3,
        plinthH: 0.3,
        topHeadType: 'cone',
        roofSlope: 0.25,
        toeBoard: true,
        ladderDeg: 195,
        shellManway: { sizeIn: 30, y: 1.05, deg: 270 },
        roofManway: { sizeIn: 30, deg: 320, offsetFrac: 0.55 },
        level: 0.42 + i * 0.06,
        liq: 0x1f8a45,
        water: false,
        ss: false,
        skipAgitator: true,
        skipSightWindow: true,
        skipDefaultVent: true,
        nozzles: [
          { sizeIn: 8, y: 8.0, deg: 90 },
          { sizeIn: 8, y: 0.65, deg: 75 },
          { sizeIn: 2, y: 0.4, deg: 240 },
          { sizeIn: 1.5, y: 1.3, deg: 120 },
          { sizeIn: 1, y: 1.8, deg: 300 },
          { sizeIn: 6, y: 9.4, deg: 0, offsetR: 0, vertical: 'up' },
          { sizeIn: 4, y: 9.12, deg: 40, offsetR: 1.15, vertical: 'up' },
        ],
      });
      const t6Inner = new THREE.Group();
      t6Inner.name = 'internals';
      t6Inner.add(
        makeCyl(0.11, 0.11, 7.2, mats.steelSS, 2.85, 4.4, 0, 12, false, false),
        makeBox(0.55, 0.16, 0.12, mats.steelDark, 2.75, 0.65, -0.75, false),
        makeBox(0.12, 0.16, 0.55, mats.steelDark, 2.75, 0.65, -0.75, false)
      );
      tg.add(t6Inner);
      stor.push(tg);
      storageTanks.push(tg);
      register(tg, tag, `خزان تخزين ${tag} — PS-06 (API 650 + App. M)`, 'CLOSED', [
        ['الأبعاد (DS-001)', 'Ø6.40 × 8.30 م · سقف 1:4 (+9.40 م) · 267 م³ (200 طن تشغيل)'],
        ['الحماية والداخلية', 'صلب كربوني مطلي (غير معزول) + ماسورة نزول داخلية N1 + كاسر دوامة N2 + حوض 18.3² م'],
        ['الفتحات والبعد', 'فتحة شل N5 (30") + فتحة سقف M-2 (30") + خلوص 10.1 م للسور الشرقي (NFPA ≥ 9.8)'],
        ['المنتج', 'وقود أفران مخلوط من TK-303A/B عبر P-303 (≈ 95 °C عند التعبئة)'],
      ]);
      addLabel(`${tag} · 267 m³`, tx, 10.8, tz, '', tag);
    });

    buildPumpSkid(ctx, 24.2, -0.3, Math.PI / 2, {
      id: 'P-601',
      name: 'مضخات P-601A/B (تغذية الفرن) + عداد FQI-607',
      status: 'CLOSED',
      rows: [
        ['الخدمة', 'تغذية الفرن بالوقود عبر نفق Loop الشرقي (50.5) ومحطة القياس FQI-607'],
        ['التدفق', '≈ 9.0 طن/س'],
        ['قطر الخط', '2" [D]'],
      ],
    });

    const fqi607 = new THREE.Group();
    fqi607.position.set(57.5, 0, 11.9);
    fqi607.add(
      makeBox(1.8, 0.16, 1.2, mats.concrete, 0, 0.08, 0),
      makeCyl(0.18, 0.18, 0.5, stdMat(0x1f8a45), -0.35, 1.0, 0, 12),
      makeBox(0.4, 0.55, 0.28, mats.greyBox, -0.35, 1.45, 0.25),
      makeCyl(0.16, 0.16, 0.4, stdMat(0xc62828), 0.45, 1.0, 0, 12)
    );
    plant.add(fqi607);
    register(fqi607, 'FQI-607', 'محطة قياس وعزل وقود الفرن FQI-607 / MV-616', 'CLOSED', [
      ['الأجهزة', 'عداد التدفق FQI-607 + صمام العزل MV-616 قبل شعلة الفرن خارج السور الشرقي'],
    ]);

    const kg = new THREE.Group();
    kg.position.set(71.5, 0, 11.9);
    kg.rotation.y = 0;
    const kt = tex.makeStripeTexture('#6d7379', '#7a8087', 16);
    kt.repeat.set(8, 1);
    const pivot = new THREE.Group();
    pivot.rotation.z = Math.PI / 2;
    pivot.position.set(0, 3.6, 0);
    const ks = placeMesh(new THREE.CylinderGeometry(2.1, 2.1, 14, 40), new THREE.MeshStandardMaterial({ map: kt, metalness: 0.52, roughness: 0.48 }), 0, 0, 0);
    pivot.add(ks);
    [-4.5, 0, 4.5].forEach((y) => {
      const tr = placeMesh(new THREE.TorusGeometry(2.22, 0.2, 8, 40), mats.steelDark, 0, y, 0);
      tr.rotation.x = Math.PI / 2;
      pivot.add(tr);
    });
    ks.add(makeBox(0.18, 13.8, 0.5, stdMat(0xe08a1a), 2.12, 0, 0));
    kg.add(pivot);

    [-4.5, 4.5].forEach((x) => {
      kg.add(makeBox(2.4, 1.7, 3.8, mats.concrete, x, 0.85, 0), makeBox(1.4, 0.8, 0.8, mats.steelDark, x, 1.9, -1.5));
    });
    kg.add(makeBox(3, 3.2, 3.6, mats.kilnBrick, -8.3, 1.8, 0));
    const hood = makeCyl(0.8, 1.9, 2.4, mats.steelDark, -7.4, 3.6, 0, 24);
    hood.rotation.z = Math.PI / 2;
    kg.add(hood);
    const flameCore = placeMesh(new THREE.SphereGeometry(0.95, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff8c1a }), -6.9, 3.6, 0, false);
    kg.add(flameCore);
    plant.add(kg);
    anim.push((t, dt) => {
      ks.rotation.y += dt * 0.55;
      flameCore.scale.setScalar(0.95 + Math.sin(t * 9) * 0.08);
    });
    register(kg, 'KILN', 'فرن الأسمنت (Cement Kiln) — المالك', 'ASSUMED', [
      ['الخدمة', 'يستهلك الوقود المخلوط عبر الشعلة (خارج السور الشرقي)'],
      ['الاستهلاك', '≈ 9.0 طن/س'],
      ['الوقود', '216.5 طن/يوم (Stream 601)'],
      ['الملكية', 'المالك (خارج نطاق المشروع)'],
    ]);
    addLabel('CEMENT KILN (Owner)', 71.5, 7.2, 11.9, '', 'KILN');

    buildPipe(
      ctx,
      'S-315',
      [
        [16.4, 1.2, -3.2],
        [27.2, 1.2, -3.2],
        [27.2, 1.2, 2.8],
        [35.8, 1.2, 2.8],
        [35.8, 8.0, 2.8],
      ],
      0x1f8a45,
      {
        r: 0.3,
        v: 1.1,
        info: {
          name: 'Stream 315 — منتج مخلوط P-303 ← TK-601..TK-604 (N1 8")',
          status: 'FIN',
          rows: [
            ['من → إلى', 'TK-303A/B (P-303A/B) ← TK-601..TK-604 (فوهة N1 + أنبوب نزول)'],
            ['الحالة', 'سائل مخلوط ومعتمد معملياً'],
            ['الحرارة', '≈ 90–95 °C'],
            ['التدفق', '216.5 طن/يوم'],
            ['قطر الخط', '8" [D]'],
          ],
        },
      }
    );
    buildPipe(ctx, 'S-315b', [[27.2, 1.2, 2.8], [44.9, 1.2, 2.8], [44.9, 8.0, 2.8]], 0x1f8a45, { r: 0.28, v: 1.1 });
    buildPipe(ctx, 'S-315c', [[27.2, 1.2, 2.8], [27.2, 1.2, 11.9], [35.8, 1.2, 11.9], [35.8, 8.0, 11.9]], 0x1f8a45, { r: 0.28, v: 1.1 });
    buildPipe(ctx, 'S-315d', [[27.2, 1.2, 11.9], [44.9, 1.2, 11.9], [44.9, 8.0, 11.9]], 0x1f8a45, { r: 0.28, v: 1.1 });

    buildPipe(
      ctx,
      'S-601',
      [
        [32.6, 1.0, 2.8],
        [24.2, 1.0, -0.3],
        [26.6, 1.0, 11.9],
        [46.8, 1.0, 11.9],
        [47.5, -0.25, 11.9],
        [53.5, -0.25, 11.9],
        [54.2, 1.0, 11.9],
        [57.5, 1.0, 11.9],
        [64.1, 1.0, 11.9],
        [64.1, 2.6, 11.9],
      ],
      0x1f8a45,
      {
        r: 0.22,
        v: 1,
        info: {
          name: 'Stream 601 — وقود ← الفرن (عبر نفق الطريق الشرقي 50.5)',
          status: 'CLOSED',
          rows: [
            ['من → إلى', 'TK-601..604 ← P-601A/B ← نفق الطريق الدائري (50.5) ← FQI-607 ← شعلة الفرن'],
            ['التدفق', '216.5 طن/يوم ≈ 9.0 طن/س'],
            ['قطر الخط', '2" [D]'],
          ],
        },
      }
    );

    /* ---------- PRODUCT TANKER LOADING SYSTEM ON NORTH LOOP PL LAY-BY (NON-REVERSING CLOCKWISE) ---------- */
    buildPumpSkid(ctx, 19.6, -0.3, 0, {
      id: 'P-602',
      name: 'مضخات تحميل المنتج للصهاريج P-602A/B',
      status: 'CLOSED',
      rows: [
        ['الخدمة', 'تغذية منصتي التحميل LD-FRONT و LD-TANKS على لسان PL'],
        ['المنتج', 'زيت جاف مخلوط جاهز للشحن'],
        ['التدفق', '60 م³/س'],
      ],
    });

    const LD_FRONT_X = 17.5;
    const LD_TANKS_X = 26.5;
    const PL_GANTRY_Z = -13.7;
    const PL_BAY_Z = -16.1;

    const buildLoadingGantry = (tag: string, bayX: number, title: string, subLabel: string) => {
      const lg = new THREE.Group();
      lg.position.set(bayX, 0, PL_GANTRY_Z);
      const beaconMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.25 });
      lg.add(
        makeBox(3.4, 0.16, 1.1, mats.concrete, 0, 0.08, 0),
        makeBox(3.48, 0.06, 1.18, mats.safetyY, 0, 0.16, 0),
        makeBox(0.26, 3.4, 0.26, mats.steelDark, -0.7, 1.7, 0),
        makeBox(1.5, 0.24, 0.24, mats.steelDark, 0, 3.3, 0),
        makeCyl(0.11, 0.11, 1.85, stdMat(0x1f8a45, { roughness: 0.3, metalness: 0.5 }), 0, 2.4, -0.35, 14),
        makeBox(0.42, 1.25, 0.52, mats.greyBox, 0.9, 1.15, 0),
        makeBox(0.36, 0.3, 0.04, new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x064e3b, emissiveIntensity: 0.8 }), 0.9, 1.38, -0.28),
        placeMesh(new THREE.SphereGeometry(0.13, 12, 10), beaconMat, -0.7, 3.58, 0),
        makeCyl(0.11, 0.11, 0.95, mats.safetyY, -1.5, 0.48, -0.45, 10),
        makeCyl(0.11, 0.11, 0.95, mats.safetyY, 1.5, 0.48, -0.45, 10)
      );
      plant.add(lg);

      const lineM = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
      [-1.75, 1.75].forEach((dz) => {
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 0.14), lineM);
        ln.rotation.x = -Math.PI / 2;
        ln.position.set(bayX, 0.166, PL_BAY_Z + dz);
        plant.add(ln);
      });

      register(lg, tag, title, 'CLOSED', [
        ['الوظيفة', subLabel],
        ['المنتج', 'وقود أفران مخلوط (PS-06)'],
        ['التدفق', '60 م³/س · دخول دوراني في اتجاه عقارب الساعة بدون رجوع'],
        ['التحكم', 'محبس أمان + عداد رقمي + تأريض أرضي'],
      ]);
      addLabel(tag, bayX, 4.2, PL_GANTRY_Z, '', tag);
      return beaconMat;
    };

    const beaconFront = buildLoadingGantry(
      'LD-FRONT',
      LD_FRONT_X,
      'منصة تحميل المنتج LD-FRONT — لسان PL (بداية الجزيرة)',
      'نقطة الشحن الأولى على لسان PL شمال الجزيرة'
    );
    const beaconTanks = buildLoadingGantry(
      'LD-TANKS',
      LD_TANKS_X,
      'منصة تحميل المنتج LD-TANKS — لسان PL (أمام الخزانات)',
      'نقطة شحن بجوار خزانات TK-303/801/603'
    );

    buildPipe(
      ctx,
      'S-PROD-TANKS',
      [
        [32.6, 1.2, 2.8],
        [19.6, 1.2, -0.3],
        [28.2, 1.2, -0.3],
        [28.2, 1.6, -13.7],
        [LD_TANKS_X, 1.45, PL_GANTRY_Z],
      ],
      0x1f8a45,
      {
        r: 0.2,
        v: 1.1,
        info: {
          name: 'خط شحن المنتج — لسان PL (LD-TANKS)',
          status: 'CLOSED',
          rows: [
            ['المسار', 'TK-601..604 ← P-602 ← الممر المركزي للجزيرة ← منصة LD-TANKS'],
            ['الخدمة', 'تعبئة صهريج المنتج على لسان التحميل PL'],
          ],
        },
      }
    );
    const prodTanksFlow = flows[flows.length - 1];

    buildPipe(
      ctx,
      'S-PROD-FRONT',
      [
        [LD_TANKS_X, 1.6, PL_GANTRY_Z],
        [LD_FRONT_X, 1.6, PL_GANTRY_Z],
        [LD_FRONT_X, 1.45, PL_GANTRY_Z],
      ],
      0x1f8a45,
      {
        r: 0.18,
        v: 1.2,
        info: {
          name: 'خط شحن المنتج — لسان PL (LD-FRONT)',
          status: 'CLOSED',
          rows: [
            ['المسار', 'LD-TANKS ← منصة LD-FRONT على حافة لسان PL'],
            ['الخدمة', 'تعبئة صهريج المنتج في الموقع الأول من لسان PL'],
          ],
        },
      }
    );
    const prodFrontFlow = flows[flows.length - 1];

    const hoseFrontPipe = buildPipe(
      ctx,
      'HOSE-PROD-FRONT',
      [
        [LD_FRONT_X, 1.45, PL_GANTRY_Z],
        [LD_FRONT_X - 0.3, 2.55, PL_GANTRY_Z - 0.65],
        [LD_FRONT_X - 0.85, 3.95, -14.95],
        [LD_FRONT_X - 1.35, 4.05, PL_BAY_Z],
        [LD_FRONT_X - 1.35, 3.72, PL_BAY_Z],
      ],
      0x16a34a,
      { r: 0.13, ps: 0.82, gap: 0.72, v: 1.75, pc: 0x4ade80 }
    );
    const hoseFrontFlow = flows[flows.length - 1];
    hoseFrontPipe.visible = false;
    hoseFrontFlow.muted = true;

    const hoseTanksPipe = buildPipe(
      ctx,
      'HOSE-PROD-TANKS',
      [
        [LD_TANKS_X, 1.45, PL_GANTRY_Z],
        [LD_TANKS_X - 0.3, 2.55, PL_GANTRY_Z - 0.65],
        [LD_TANKS_X - 0.85, 3.95, -14.95],
        [LD_TANKS_X - 1.35, 4.05, PL_BAY_Z],
        [LD_TANKS_X - 1.35, 3.72, PL_BAY_Z],
      ],
      0x16a34a,
      { r: 0.13, ps: 0.82, gap: 0.72, v: 1.75, pc: 0x4ade80 }
    );
    const hoseTanksFlow = flows[flows.length - 1];
    hoseTanksPipe.visible = false;
    hoseTanksFlow.muted = true;

    const prodTanker = buildRoadTanker(mats, 0x166534, 0xeaf2ed, { liqColor: 0x16a34a, liqEmissive: 0x064e3b });
    const setProdLiquid = prodTanker.userData.setLiquidState as (frac: number, pouringIn: boolean, t?: number) => void;
    const prodShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 11.8),
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    prodShadow.rotation.x = -Math.PI / 2;
    prodShadow.position.set(0, 0.02, 0.2);
    prodTanker.add(prodShadow);
    prodTanker.position.set(LD_FRONT_X, 0.14, PL_BAY_Z);
    prodTanker.rotation.y = -Math.PI / 2;
    plant.add(prodTanker);
    barrierVehicles.push(prodTanker);

    const prodChocks = [
      makeBox(0.24, 0.18, 0.32, mats.safetyY, 0, 0.14, 0),
      makeBox(0.24, 0.18, 0.32, mats.safetyY, 0, 0.14, 0),
    ];
    prodChocks.forEach((c) => {
      c.visible = false;
      plant.add(c);
    });

    const prodDriver = buildPerson(anim, LD_FRONT_X + 3.55, 0.12, PL_BAY_Z + 1.65, Math.PI, {
      vest: true,
      vestColor: 0xc8ef1a,
      hat: 0xffffff,
      shirt: 0x1e4d38,
      wrench: true,
      skin: 0xc98f6a,
      externalAnim: true,
    });
    prodDriver.visible = false;
    plant.add(prodDriver);

    register(prodTanker, 'PRODUCT TANKER', 'صهريج شحن المنتج (Product Tanker 45 t) — لسان PL', 'CLOSED', [
      ['السعة', '45 طن منتج نهائي'],
      ['الحركة', 'دخول G1 ← الطريق المحوري ← لسان PL بالحلقة ← دوران عقارب الساعة ← خروج G1 (بدون رجوع)'],
      ['نقاط التحميل', 'موقع 1: LD-FRONT (17.5) · موقع 2: LD-TANKS (26.5) على لسان PL'],
    ]);
    const prodLabel = addLabel('صهريج المنتج · لسان PL', LD_FRONT_X, 5.4, PL_BAY_Z, '', 'PRODUCT TANKER');
    prodLabel.dyn = () => true;
    let lastProdLbl = '';

    const pFrontEnterMeta = buildSegMeta([
      [-65.2, 42.0],
      [-65.2, -0.25],
      [-55.0, -0.25],
      [LOOP_W_X, -0.25],
      [LOOP_W_X, LOOP_N_Z],
      [13.5, -18.5],
      [LD_FRONT_X, PL_BAY_Z],
    ]);
    const pFrontWalkPipeMeta = buildSegMeta([
      [LD_FRONT_X + 3.55, PL_BAY_Z + 1.65],
      [LD_FRONT_X + 1.8, PL_BAY_Z + 1.9],
      [LD_FRONT_X + 0.9, PL_GANTRY_Z - 0.55],
    ]);
    const pFrontWalkCabMeta = buildSegMeta([
      [LD_FRONT_X + 0.9, PL_GANTRY_Z - 0.55],
      [LD_FRONT_X + 1.8, PL_BAY_Z + 1.9],
      [LD_FRONT_X + 3.55, PL_BAY_Z + 1.65],
    ]);
    const pFrontExitMeta = buildSegMeta([
      [LD_FRONT_X, PL_BAY_Z],
      [33.5, -19.2],
      [LOOP_E_X, LOOP_N_Z],
      [LOOP_E_X, LOOP_S_Z],
      [LOOP_W_X, LOOP_S_Z],
      [LOOP_W_X, -3.75],
      [-55.0, -3.75],
      [-65.2, -3.75],
      [-65.2, -48.0],
    ]);

    const pTanksEnterMeta = buildSegMeta([
      [-65.2, 42.0],
      [-65.2, -0.25],
      [-55.0, -0.25],
      [LOOP_W_X, -0.25],
      [LOOP_W_X, LOOP_N_Z],
      [20.0, LOOP_N_Z],
      [LD_TANKS_X, PL_BAY_Z],
    ]);
    const pTanksWalkPipeMeta = buildSegMeta([
      [LD_TANKS_X + 3.55, PL_BAY_Z + 1.65],
      [LD_TANKS_X + 1.8, PL_BAY_Z + 1.9],
      [LD_TANKS_X + 0.9, PL_GANTRY_Z - 0.55],
    ]);
    const pTanksWalkCabMeta = buildSegMeta([
      [LD_TANKS_X + 0.9, PL_GANTRY_Z - 0.55],
      [LD_TANKS_X + 1.8, PL_BAY_Z + 1.9],
      [LD_TANKS_X + 3.55, PL_BAY_Z + 1.65],
    ]);
    const pTanksExitMeta = buildSegMeta([
      [LD_TANKS_X, PL_BAY_Z],
      [35.0, -19.6],
      [LOOP_E_X, LOOP_N_Z],
      [LOOP_E_X, LOOP_S_Z],
      [LOOP_W_X, LOOP_S_Z],
      [LOOP_W_X, -3.75],
      [-55.0, -3.75],
      [-65.2, -3.75],
      [-65.2, -48.0],
    ]);

    const pScratch = { x: 0, z: 0, dx: 0, dz: 0 };
    const P_CYCLE = 48.0;
    let pYaw = -Math.PI / 2;
    let pDriverYaw = Math.PI;

    const applyProdModeVisuals = () => {
      const isFront = productMode === 'front';
      beaconFront.emissiveIntensity = isFront ? 1.6 : 0.15;
      beaconTanks.emissiveIntensity = !isFront ? 1.6 : 0.15;
      prodFrontFlow.muted = !isFront;
      prodTanksFlow.muted = false;
    };
    applyProdModeVisuals();

    setProductLoadingPoint = (mode: ProductLoadingPoint) => {
      productMode = mode;
      prodCycleTime = 16.0;
      pYaw = -Math.PI / 2;
      prodDriver.visible = false;
      hoseFrontPipe.visible = false;
      hoseTanksPipe.visible = false;
      hoseFrontFlow.muted = true;
      hoseTanksFlow.muted = true;
      prodChocks[0].visible = false;
      prodChocks[1].visible = false;
      applyProdModeVisuals();
    };

    focusProductOperation = () => {
      if (prodCycleTime < 15.8 || prodCycleTime > 28.0) {
        prodCycleTime = 16.2;
        pYaw = -Math.PI / 2;
      }
    };

    anim.push((t, dt) => {
      prodCycleTime = (prodCycleTime + dt) % P_CYCLE;
      const ph = prodCycleTime;
      const isFront = productMode === 'front';

      let showHose = false;
      let showChocks = false;
      let chockAlpha = 0;
      let prodLevel = 0.08;
      let lbl = 'صهريج المنتج · قادم لبوابة G1';

      const parkX = isFront ? LD_FRONT_X : LD_TANKS_X;
      const parkZ = PL_BAY_Z;
      const parkYaw = -Math.PI / 2;
      const enterMeta = isFront ? pFrontEnterMeta : pTanksEnterMeta;
      const walkPipeMeta = isFront ? pFrontWalkPipeMeta : pTanksWalkPipeMeta;
      const walkCabMeta = isFront ? pFrontWalkCabMeta : pTanksWalkCabMeta;
      const exitMeta = isFront ? pFrontExitMeta : pTanksExitMeta;

      const cabX = parkX + 3.55;
      const cabDoorZ = parkZ + 1.25;
      const cabGroundZ = parkZ + 1.65;
      const workX = parkX + 0.9;
      const workZ = PL_GANTRY_Z - 0.55;
      const workYaw = Math.PI;

      if (ph < 9.5) {
        lbl = isFront ? 'صهريج المنتج · دخول ← لسان PL (LD-FRONT)' : 'صهريج المنتج · دخول ← لسان PL (LD-TANKS)';
        sampleSeg(enterMeta, easeInOut(ph / 9.5), pScratch);
        prodTanker.position.set(pScratch.x, 0.14, pScratch.z);
        const tgtYaw = Math.atan2(-pScratch.dx, -pScratch.dz);
        pYaw = ph < 0.08 ? tgtYaw : turnYawToward(pYaw, tgtYaw, 5.2, dt);
        prodTanker.rotation.y = pYaw;
        prodDriver.visible = false;
        prodLevel = 0.08;
      } else if (ph < 35.0) {
        prodTanker.position.set(parkX, 0.14, parkZ);
        pYaw = turnYawToward(pYaw, parkYaw, 7.0, dt);
        prodTanker.rotation.y = pYaw;

        if (ph < 10.3) {
          showChocks = true;
          chockAlpha = (ph - 9.5) / 0.8;
        } else if (ph < 34.2) {
          showChocks = true;
          chockAlpha = 1;
        } else {
          showChocks = true;
          chockAlpha = Math.max(0, 1 - (ph - 34.2) / 0.8);
        }

        if (ph < 10.2) {
          lbl = 'صهريج المنتج · تثبيت المصدات';
          prodDriver.visible = false;
          prodLevel = 0.08;
        } else if (ph < 11.2) {
          lbl = 'صهريج المنتج · نزول السواق';
          const k = easeInOut((ph - 10.2) / 1.0);
          prodDriver.visible = true;
          prodDriver.position.set(cabX, 0.72 + (0.12 - 0.72) * k, cabDoorZ + (cabGroundZ - cabDoorZ) * k);
          pDriverYaw = Math.PI;
          prodDriver.rotation.y = pDriverYaw;
          poseDriverIdle(prodDriver, t, false);
          prodLevel = 0.08;
        } else if (ph < 15.0) {
          lbl = 'صهريج المنتج · توصيل خرطوم الشحن';
          const u = (ph - 11.2) / 3.8;
          sampleSeg(walkPipeMeta, u, pScratch);
          prodDriver.visible = true;
          prodDriver.position.set(pScratch.x, 0.12, pScratch.z);
          pDriverYaw = turnYawToward(pDriverYaw, Math.atan2(-pScratch.dx, -pScratch.dz), 8.0, dt);
          prodDriver.rotation.y = pDriverYaw;
          poseDriverWalk(prodDriver, u * 24);
          prodLevel = 0.08;
        } else if (ph < 15.8) {
          lbl = 'صهريج المنتج · فتح محبس التحميل';
          prodDriver.visible = true;
          prodDriver.position.set(workX, 0.12, workZ);
          pDriverYaw = turnYawToward(pDriverYaw, workYaw, 8.0, dt);
          prodDriver.rotation.y = pDriverYaw;
          poseDriverIdle(prodDriver, t, true);
          if (ph >= 15.5) showHose = true;
          prodLevel = 0.08;
        } else if (ph < 28.5) {
          const fillFrac = (ph - 15.8) / 12.7;
          prodLevel = 0.08 + fillFrac * 0.88;
          lbl = `صهريج المنتج · جاري التعبئة ↑ ${Math.round(prodLevel * 100)}%`;
          showHose = true;
          prodDriver.visible = true;
          prodDriver.position.set(workX, 0.12, workZ);
          pDriverYaw = turnYawToward(pDriverYaw, workYaw, 6.0, dt);
          prodDriver.rotation.y = pDriverYaw;
          poseDriverIdle(prodDriver, t, false);
        } else if (ph < 29.4) {
          lbl = 'صهريج المنتج · فصل خرطوم الشحن';
          prodLevel = 0.96;
          if (ph < 29.0) showHose = true;
          prodDriver.visible = true;
          prodDriver.position.set(workX, 0.12, workZ);
          pDriverYaw = turnYawToward(pDriverYaw, workYaw, 8.0, dt);
          prodDriver.rotation.y = pDriverYaw;
          poseDriverIdle(prodDriver, t, true);
        } else if (ph < 33.4) {
          lbl = 'صهريج المنتج · السواق راجع للكابينة';
          prodLevel = 0.96;
          const u = (ph - 29.4) / 4.0;
          sampleSeg(walkCabMeta, u, pScratch);
          prodDriver.visible = true;
          prodDriver.position.set(pScratch.x, 0.12, pScratch.z);
          pDriverYaw = turnYawToward(pDriverYaw, Math.atan2(-pScratch.dx, -pScratch.dz), 8.0, dt);
          prodDriver.rotation.y = pDriverYaw;
          poseDriverWalk(prodDriver, u * 24);
        } else if (ph < 34.4) {
          lbl = 'صهريج المنتج · ركوب السواق';
          prodLevel = 0.96;
          const k = easeInOut((ph - 33.4) / 1.0);
          prodDriver.visible = true;
          prodDriver.position.set(cabX, 0.12 + (0.72 - 0.12) * k, cabGroundZ + (cabDoorZ - cabGroundZ) * k);
          pDriverYaw = turnYawToward(pDriverYaw, 0, 10.0, dt);
          prodDriver.rotation.y = pDriverYaw;
          poseDriverIdle(prodDriver, t, false);
        } else {
          lbl = 'صهريج المنتج · مغادرة بالحلقة الدوارة';
          prodLevel = 0.96;
          prodDriver.visible = false;
        }
      } else {
        lbl = 'صهريج المنتج · دوران عقارب الساعة ← خروج G1';
        prodLevel = 0.96;
        sampleSeg(exitMeta, easeInOut((ph - 35.0) / (P_CYCLE - 35.0)), pScratch);
        prodTanker.position.set(pScratch.x, 0.14, pScratch.z);
        const tgtYaw = Math.atan2(-pScratch.dx, -pScratch.dz);
        pYaw = turnYawToward(pYaw, tgtYaw, 5.2, dt);
        prodTanker.rotation.y = pYaw;
        prodDriver.visible = false;
      }

      prodChocks[0].visible = showChocks;
      prodChocks[1].visible = showChocks;
      if (showChocks) {
        const cx = parkX + 3.0;
        const off = (1 - chockAlpha) * 0.45;
        prodChocks[0].position.set(cx, 0.14, parkZ - 1.25 - off);
        prodChocks[1].position.set(cx, 0.14, parkZ + 1.25 + off);
      }

      hoseFrontPipe.visible = isFront && showHose;
      hoseFrontFlow.muted = !(isFront && showHose);
      hoseTanksPipe.visible = !isFront && showHose;
      hoseTanksFlow.muted = !(!isFront && showHose);
      if (isFront) {
        beaconFront.emissiveIntensity = showHose ? 1.2 + Math.abs(Math.sin(t * 7)) * 1.4 : 1.3;
        beaconTanks.emissiveIntensity = 0.15;
      } else {
        beaconTanks.emissiveIntensity = showHose ? 1.2 + Math.abs(Math.sin(t * 7)) * 1.4 : 1.3;
        beaconFront.emissiveIntensity = 0.15;
      }
      setProdLiquid(prodLevel, showHose && ph >= 15.8 && ph < 28.5, t);
      prodLabel.pos.set(prodTanker.position.x, 5.4, prodTanker.position.z);
      if (lbl !== lastProdLbl) {
        lastProdLbl = lbl;
        prodLabel.el.textContent = lbl;
      }
    });
  }

  /* ---------- 6. EFFLUENT BASIN TK-901 (PS-01 SW, SUNKEN OPEN-TOP WATER PIT) + SLUDGE SKIP SK-901 ---------- */
  {
    // TK-901 at SW corner (-50.55, 0, 20.6): True Below-Grade Open-Top 2-Compartment Concrete Water Pit (6.85 x 6.20 m, y = -2.40..+0.35 m)
    const tkX = -50.55,
      tkZ = 20.6;
    const g = new THREE.Group();
    g.position.set(tkX, 0, tkZ);
    const tkNorthWall = makeBox(6.85, 2.75, 0.3, mats.pitConcrete, 0, -1.025, -2.95);
    const tkNorthCurb = makeBox(7.25, 0.28, 0.38, mats.pitConcrete, 0, 0.21, -3.02);
    const tkRailNorth = buildRailing(mats, -3.35, -2.98, 3.35, -2.98, 0.36, 1.0);
    const tkRailSides = buildRailing(mats, -3.35, -2.98, 3.35, 2.98, 0.36, 1.0, [0]);
    const tkWaterMat = mats.waterClear.clone();
    tkWaterMat.opacity = 0.84;
    const tkC1Water = makeBox(3.75, 1.85, 5.5, tkWaterMat, -1.25, -1.38, 0, false);
    const tkC1Oil = makeBox(3.75, 0.06, 5.5, stdMat(0x6b3e16, { roughness: 0.2, transparent: true, opacity: 0.72 }), -1.25, -0.42, 0, false);
    const tkC2Water = makeBox(2.25, 1.9, 5.5, tkWaterMat, 1.98, -1.35, 0, false);
    const tkSkimmer = makeCyl(0.14, 0.14, 4.4, mats.steelSS, -1.9, -0.4, 0, 14);
    tkSkimmer.rotation.x = Math.PI / 2;
    tk901CutawayObjs.push(tkNorthWall, tkNorthCurb, tkRailNorth);
    tk901LiquidObjs.push(tkC1Water, tkC1Oil, tkC2Water);

    const pitWaterGlow = new THREE.PointLight(0x7dd3fc, 1.5, 14, 1.6);
    pitWaterGlow.position.set(0, 0.4, 0);
    g.add(pitWaterGlow);

    g.add(
      makeBox(6.85, 0.26, 6.2, mats.pitConcrete, 0, -2.42, 0),
      tkNorthWall,
      tkNorthCurb,
      makeBox(6.85, 2.75, 0.3, mats.pitConcrete, 0, -1.025, 2.95),
      makeBox(0.3, 2.75, 6.2, mats.pitConcrete, -3.275, -1.025, 0),
      makeBox(0.3, 2.75, 6.2, mats.pitConcrete, 3.275, -1.025, 0),
      // Low concrete safety curb at grade around South/West/East edges (+0.07..+0.35 m)
      makeBox(7.25, 0.28, 0.38, mats.pitConcrete, 0, 0.21, 3.02),
      makeBox(0.38, 0.28, 6.4, mats.pitConcrete, -3.32, 0.21, 0),
      makeBox(0.38, 0.28, 6.4, mats.pitConcrete, 3.32, 0.21, 0),
      // Underflow baffle wall dividing Chamber 1 (70.6 m3) & Chamber 2 (30.2 m3)
      makeBox(0.24, 1.95, 5.6, mats.pitConcrete, 0.7, -0.75, 0),
      tkC1Water,
      tkC1Oil,
      tkC2Water,
      tkSkimmer,
      makeBox(0.95, 0.75, 0.95, mats.steelDark, -2.6, -0.35, -2.1),
      makeBox(6.4, 0.1, 1.15, mats.steelDark, 0, 0.36, 2.2),
      tkRailNorth,
      tkRailSides,
      // Submersible effluent pumps P-901A/B + SS guide rails inside Chamber 2
      makeCyl(0.24, 0.24, 0.95, mats.blueMotor, 1.6, -1.55, -1.0, 14),
      makeCyl(0.24, 0.24, 0.95, mats.blueMotor, 1.6, -1.55, 1.0, 14),
      makeBox(0.06, 2.9, 0.06, mats.steelSS, 1.6, -0.85, -1.2),
      makeBox(0.06, 2.9, 0.06, mats.steelSS, 1.6, -0.85, 1.2)
    );
    // Vertical steel ladder inside Chamber 2 down to -2.25 m
    for (let li = 0; li < 8; li++) {
      g.add(makeBox(0.45, 0.04, 0.05, mats.steelSS, 2.55, 0.1 - li * 0.3, 2.68));
    }
    g.add(
      makeBox(0.05, 2.6, 0.05, mats.steelSS, 2.34, -0.95, 2.68),
      makeBox(0.05, 2.6, 0.05, mats.steelSS, 2.76, -0.95, 2.68)
    );
    plant.add(g);

    register(
      g,
      'TK-901',
      'بيّارة / حوض فصل وصرف المياه TK-901 (6.85 × 6.20 م · مفتوح من الأعلى)',
      'FIN',
      [
        ['الموقع', 'ركن PS-01 الجنوبي الغربي (مغطوس تحت منسوب الأرض ومفتوح من الأعلى)'],
        ['الحوض 1 (70.6 م³)', 'فاصل زيت/ماء بحاجز سفلي + كاشط أنبوبي مشقوق (Slotted-Pipe Skimmer)'],
        ['الحوض 2 (30.2 م³)', 'غرفة تجميع وضخ المياه عبر P-901A/B (120 م³/س) على قضبان توجيه SS'],
        ['الزيت المقشوط', 'مضخة التحضير الذاتي P-902 تعيده عبر 2"-P-9101 إلى T-101 C1'],
      ],
      'GEN-LAY-002 / Scenario B — بيّارة خرسانية مفتوحة من الأعلى 6.85 × 6.20 م.'
    );
    addLabel('TK-901 · Effluent Pit (Open Top)', tkX, 2.4, tkZ, '', 'TK-901');
    [
      ['الحوض 1 (70.6 م³) — فصل بالجاذبية', tkX - 1.3, 0.2, tkZ],
      ['طبقة الزيت العائم والكاشط المشقوق', tkX - 1.9, 0.05, tkZ - 0.6],
      ['بئر الزيت المقشوط → P-902', tkX - 2.6, 0.35, tkZ - 2.1],
      ['الحاجز السفلي (Underflow Baffle)', tkX + 0.7, 0.35, tkZ],
      ['الحوض 2 (30.2 م³) + مضخات P-901A/B', tkX + 1.6, 0.2, tkZ],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => activeCutaway === 'tk901';
    });

    buildPumpSkid(ctx, -45.6, 22.0, Math.PI / 2, {
      id: 'P-901',
      name: 'منظومة مضخات الصرف P-901A/B (120 m³/h)',
      status: 'FIN',
      rows: [
        ['النوع', 'مضختان غاطستان على قضبان SS داخل الحوض 2 + صمامات فحص وعزل'],
        ['الخدمة', 'رفع المياه إلى شبكة صرف الموقع'],
      ],
    });
    buildPumpSkid(ctx, -45.6, 18.4, Math.PI / 2, {
      id: 'P-902',
      name: 'مضخة الزيت المقشوط P-902 (Self-Priming)',
      status: 'FIN',
      rows: [['الخدمة', 'إرجاع الزيت المقشوط من حوض تجميع TK-901 عبر خط 2"-P-9101 إلى T-101 C1']],
    });

    // SK-901 Sludge Skip opposite PS-01 on North side of Spine Road fronting SK lay-by (-46.4, -10.6)
    const sk901 = buildSludgeSkip(ctx, -46.4, -10.6, 0);
    sk901.scale.set(0.8, 1, 0.8);
    register(sk901, 'SK-901', 'حاوية ومنصة تجميع الحمأة SK-901 — لسان SK أمام PS-01', 'FIN', [
      ['الموقع', 'شمال الطريق المحوري بجوار غرفة الأمن ومقابل PS-01 (لسان SK)'],
      ['التغذية', 'خط 4"-SL-1120 من مضخة الحمأة P-101 عبر النفق الأرضي (-47.2) بدون جسور علوية'],
      ['الصرف', 'خط 2"-W-9104 تصريف المياه الطافية عائد عبر النفق (-47.2) إلى TK-901'],
    ]);
    addLabel('SK-901 · Skip Bay', -46.4, 3.0, -10.6, '', 'SK-901');

    // Underground Road-Crossing Culvert Pipes at X = -47.2 (y = -0.25) — Zero Overhead Pipe Bridges
    buildPipe(
      ctx,
      'S-EFF',
      [
        [-30.5, 0.4, 23.6],
        [-47.2, 0.4, 23.6],
        [-50.55, -0.35, 20.6],
      ],
      0x3a8fd0,
      {
        r: 0.2,
        v: 0.8,
        info: {
          name: 'رأس الصرف المشترك (جاذبية ← TK-901)',
          status: 'FIN',
          rows: [
            ['يجمع', 'مياه PS-01 + سحب PS-02 (N10/S-202) + مكثّف PS-03 (313) + D-302'],
            ['الخط', '6" gravity header [A] بالجاذبية نحو الجنوب الغربي'],
            ['الوجهة', 'TK-901 ← صرف الموقع'],
          ],
        },
      }
    );
    buildPipe(
      ctx,
      'S-SL-1120',
      [
        [-48.1, -1.8, 13.55],
        [-47.2, 0.8, 2.0],
        [-47.2, -0.25, 2.0],
        [-47.2, -0.25, -6.0],
        [-46.4, 1.6, -10.6],
      ],
      0x3f240e,
      {
        r: 0.14,
        v: 0.65,
        info: {
          name: 'خط 4"-SL-1120 — نقل الحمأة P-101 ← نفق -47.2 ← SK-901',
          status: 'FIN',
          rows: [['من → إلى', 'مضخة الحمأة P-101 ← نفق الطريق المحوري (-47.2) ← حاوية SK-901']],
        },
      }
    );
    buildPipe(
      ctx,
      'S-W-9104',
      [
        [-46.4, 0.5, -10.6],
        [-47.2, -0.25, -6.0],
        [-47.2, -0.25, 2.0],
        [-50.55, -0.35, 20.6],
      ],
      0x3a8fd0,
      { r: 0.11, v: 0.7 }
    );
    buildPipe(
      ctx,
      'S-P-9101',
      [
        [-45.6, 0.9, 18.4],
        [-50.55, 0.4, 18.4],
        [-50.55, 0.4, 8.35],
      ],
      0x7a4a1f,
      {
        r: 0.11,
        v: 0.75,
        info: {
          name: 'خط 2"-P-9101 — إرجاع الزيت المقشوط P-902 ← T-101 C1',
          status: 'FIN',
          rows: [['المسار', 'كاشط TK-901 ← مضخة P-902 ← حوض T-101 C1']],
        },
      }
    );
    buildPipe(
      ctx,
      'S-901',
      [
        [-45.6, 0.9, 22.0],
        [-52.5, 0.9, 24.4],
        [-54.8, 0.9, 24.4],
      ],
      0x3a8fd0,
      {
        r: 0.2,
        v: 0.8,
        info: {
          name: 'Stream 901 — صرف الموقع',
          status: 'FIN',
          rows: [
            ['التدفق', '≈ 205 طن/يوم'],
            ['الحرارة', '≈ 49 °C [A]'],
            ['قطر الخط', '3" [A]'],
          ],
        },
      }
    );
    addLabel('SITE DRAINAGE (Owner)', -52.5, 2.2, 24.4, '', 'S-901');
  }

  /* ---------- 7. FIRE SYSTEM + ZONE SETUP (shared with MCC Control Room) ---------- */
  const ZONES_DATA: {
    ar: string;
    en: string;
    mcc: number;
    pos: THREE.Vector3;
    P: THREE.Vector3;
    fire: { on: boolean; k: number };
    burn: number;
    spray: boolean;
    sprayEnd: number;
    fg: THREE.Group;
    sm: THREE.Points;
    sph: [number, number, number][];
    sp: THREE.Points;
    wj: [number, number][];
  }[] = [];

  const FIRE = {
    alarm: false,
    zone: -1,
    zoneName: '',
    pumps: false,
    state: 'NORMAL',
    silenced: false,
    level: 0.92,
    press: 7,
    arm: 0,
    pt: 0,
    testEnd: 0,
  };

  let AC: AudioContext | null = null;
  let osc: OscillatorNode | null = null;

  const siren = (on: boolean) => {
    try {
      if (on && !FIRE.silenced) {
        if (!osc) {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          AC = AC || new AudioCtx();
          osc = AC.createOscillator();
          const gn = AC.createGain();
          gn.gain.value = 0.04;
          osc.type = 'square';
          osc.connect(gn);
          gn.connect(AC.destination);
          osc.start();
        }
      } else if (osc) {
        osc.stop();
        osc = null;
      }
    } catch {
      // Ignore audio autoplay blocks
    }
  };

  const setMccPower = (i: number, on: boolean) => {
    if (cabs[i]) cabs[i].on = on;
  };
  const setMainPower = (on: boolean) => {
    mainOn = on;
  };
  const raiseAlarm = (i: number, manual: boolean) => {
    if (FIRE.alarm && FIRE.zone === i) return;
    FIRE.alarm = true;
    FIRE.zone = i;
    FIRE.zoneName = ZONES_DATA[i].ar;
    FIRE.silenced = false;
    FIRE.arm = elapsedClock + 1.5;
    siren(true);
    if (!manual) setMccPower(ZONES_DATA[i].mcc, false);
  };
  const igniteZone = (i: number) => {
    const z = ZONES_DATA[i];
    if (!z) return;
    z.fire.on = true;
    z.fire.k = 1;
    z.burn = 0;
    z.spray = false;
  };
  const setFirePumps = (on: boolean) => {
    FIRE.pumps = on;
    FIRE.pt = elapsedClock;
  };
  const triggerSprayTest = () => {
    FIRE.pumps = true;
    FIRE.pt = elapsedClock;
    FIRE.testEnd = elapsedClock + 8;
  };
  const silenceSiren = () => {
    FIRE.silenced = true;
    siren(false);
  };
  const resetFire = () => {
    ZONES_DATA.forEach((z) => {
      z.fire.on = false;
      z.spray = false;
      z.burn = 0;
    });
    FIRE.alarm = false;
    FIRE.zone = -1;
    FIRE.pumps = false;
    FIRE.testEnd = 0;
    FIRE.silenced = false;
    siren(false);
  };

  /* ---------- 8. MAIN BUILDING (24 x 9.5 m, 2 FLOORS) + BELOW-GRADE 430 m3 FIRE RESERVOIR / STAFF PARKING + UTILITIES (TR / IA / EG) ---------- */
  {
    // Main Building centered at (BLD_CX = -41.5, BLD_CZ = -18.75), spans X = -53.5..-29.5, Z = -23.5..-14.0
    // GF 4 Bays (6 m each): Control (-12..-6), Electrical MCC/LV (-6..0), Fire-Pump Room 2h Wall (0..+6), QC Lab (+6..+12)
    // FF (y = 4.2..7.7): Administration offices, meeting room, amenities
    const g = new THREE.Group();
    g.position.set(BLD_CX, 0, BLD_CZ);
    const wallMat = stdMat(0xf4f4ee, { roughness: 0.88, metalness: 0 });
    const fireWallMat = stdMat(0xe2e4e8, { roughness: 0.85, metalness: 0.02 });
    const ffWallMat = stdMat(0xeceee8, { roughness: 0.82, metalness: 0.04 });
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = tileCanvas.height = 64;
    const tcx = tileCanvas.getContext('2d')!;
    tcx.fillStyle = '#c8cdd1';
    tcx.fillRect(0, 0, 64, 64);
    tcx.strokeStyle = '#9aa0a6';
    tcx.lineWidth = 3;
    tcx.strokeRect(0, 0, 64, 64);
    const floorTex = new THREE.CanvasTexture(tileCanvas);
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(24, 9);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.anisotropy = tex.anisotropy;
    const floorM = stdMat(0xffffff, { map: floorTex, roughness: 0.35, metalness: 0.05 });

    const W = 24.0,
      D = 9.5,
      H = 4.2,
      FF_H = 3.5;
    const mccTrim = stdMat(0x2d3640, { roughness: 0.5, metalness: 0.35 });
    const mccRoofGroup = new THREE.Group();
    const mccFrontWallGroup = new THREE.Group();
    const ffGroup = new THREE.Group();

    // GF ceiling / FF floor slab (hidden during 'mcc' cutaway so Control + MCC are visible from top)
    mccRoofGroup.add(makeBox(W, 0.22, D, wallMat, 0, H, 0));

    // GF Front (South) wall with individual doors for Control/MCC (-6.0), Fire-Pump Room (+3.0), QC Lab (+9.0) & observation windows
    mccFrontWallGroup.add(
      makeBox(W, H, 0.24, wallMat, 0, H / 2, D / 2),
      // Main Control/MCC entrance door at x = -6.0
      makeBox(1.3, 2.45, 0.28, stdMat(0x2a3540, { metalness: 0.45, roughness: 0.38 }), -6.0, 1.24, D / 2 + 0.04),
      makeBox(0.55, 0.72, 0.3, mats.glass, -6.0, 1.82, D / 2 + 0.04),
      makeBox(2.4, 0.14, 1.2, mats.concrete, -6.0, 0.07, D / 2 + 0.65),
      makeBox(2.6, 0.12, 1.35, mccTrim, -6.0, 2.85, D / 2 + 0.65),
      makeBox(0.8, 0.06, 0.22, new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffe4a0, emissiveIntensity: 0.7 }), -6.0, 2.77, D / 2 + 0.8),
      // Fire-Pump Room own outside double steel door (red-accented 2 h rated) at x = +3.0
      makeBox(1.9, 2.55, 0.28, mats.fireRed, 3.0, 1.28, D / 2 + 0.04),
      makeBox(2.4, 0.14, 1.1, mats.concrete, 3.0, 0.07, D / 2 + 0.6),
      // QC Lab exterior door + South window at x = +9.0
      makeBox(1.15, 2.35, 0.28, stdMat(0x2a3540, { metalness: 0.4 }), 7.4, 1.18, D / 2 + 0.04),
      makeBox(2.2, 1.25, 0.28, mccTrim, 10.1, 2.25, D / 2 + 0.03),
      makeBox(2.05, 1.1, 0.3, mats.glass, 10.1, 2.25, D / 2 + 0.03),
      // Control room South viewing window at x = -9.5
      makeBox(2.4, 1.25, 0.28, mccTrim, -9.5, 2.25, D / 2 + 0.03),
      makeBox(2.25, 1.1, 0.3, mats.glass, -9.5, 2.25, D / 2 + 0.03)
    );

    // First Floor (FF: Administration, Meeting Room, Amenities) y = 4.2..7.7 + Exterior East Steel Staircase
    ffGroup.add(
      makeBox(W, FF_H, D, ffWallMat, 0, H + FF_H / 2, 0),
      makeBox(W + 0.35, 0.28, D + 0.35, mccTrim, 0, H + FF_H + 0.14, 0) // roof parapet
    );
    // Ribbon office windows on South & North facades of First Floor
    [-8.5, -3.0, 2.5, 8.2].forEach((wx) => {
      ffGroup.add(
        makeBox(4.2, 1.45, 0.08, mccTrim, wx, H + 1.85, D / 2 + 0.03),
        makeBox(4.0, 1.28, 0.1, mats.glass, wx, H + 1.85, D / 2 + 0.03),
        makeBox(4.2, 1.45, 0.08, mccTrim, wx, H + 1.85, -D / 2 - 0.03),
        makeBox(4.0, 1.28, 0.1, mats.glass, wx, H + 1.85, -D / 2 - 0.03)
      );
    });
    // Exterior steel staircase on East wall up to First Floor Admin Landing
    const ffStair = buildStaircase(mats, H + 0.1, 1.6, 0.9);
    ffStair.position.set(W / 2 + 0.9, 0, 2.4);
    ffStair.rotation.y = Math.PI;
    ffGroup.add(ffStair);
    ffGroup.add(makeBox(1.4, 0.16, 2.0, mats.steelDark, W / 2 + 0.7, H + 0.05, 1.2));

    // Solar PV Rooftop Array on First Floor roof (y = 7.85..8.35)
    const pvRoofGroup = new THREE.Group();
    buildPVArray(ctx, pvRoofGroup, -7.2, -2.0, 9, 2, 1.85, 3.0, H + FF_H + 0.4, 0.28, H + FF_H + 0.14);
    ffGroup.add(pvRoofGroup);

    mccCutawayObjs.push(mccRoofGroup, mccFrontWallGroup, ffGroup);

    // GF Structural Plinth, Floor, Perimeter Back/Side Walls, and Internal Partition Walls
    g.add(makeBox(W + 0.5, 0.22, D + 0.5, mats.concrete, 0, 0.11, 0));
    g.add(makeBox(W, 0.2, D, floorM, 0, 0.14, 0));
    g.add(mccRoofGroup, mccFrontWallGroup, ffGroup);
    g.add(makeBox(W, H, 0.24, wallMat, 0, H / 2, -D / 2)); // North wall
    g.add(makeBox(0.24, H, D, wallMat, -W / 2, H / 2, 0)); // West wall
    g.add(makeBox(0.24, H, D, wallMat, W / 2, H / 2, 0)); // East wall

    // Internal Partition Walls:
    // Control / Electrical divider at x = -6.0 (with wide connecting archway at z = 0..+2.8)
    g.add(makeBox(0.18, H, 4.4, wallMat, -6.0, H / 2, -2.4), makeBox(0.18, 1.6, 4.8, wallMat, -6.0, H - 0.8, 2.1));
    // 2-hour Fire-Rated Partition Walls enclosing Fire-Pump Room (x = 0.0 and x = +6.0, full height & thickness)
    g.add(makeBox(0.28, H, D - 0.2, fireWallMat, 0.0, H / 2, 0), makeBox(0.28, H, D - 0.2, fireWallMat, 6.0, H / 2, 0));
    // Red 2-hour fire rating stripe on Fire-Pump Room walls
    g.add(makeBox(6.0, 0.12, 0.26, mats.fireRed, 3.0, H - 0.35, D / 2 + 0.02));

    // North facade windows (Control & MCC)
    [-9.0, -3.0].forEach((wx) => {
      g.add(
        makeBox(1.92, 1.32, 0.12, mccTrim, wx, 2.4, -D / 2 - 0.06),
        placeMesh(new THREE.PlaneGeometry(1.8, 1.2), mats.glass, wx, 2.4, -D / 2 - 0.13, false),
        makeBox(0.06, 1.2, 0.05, mccTrim, wx, 2.4, -D / 2 - 0.11)
      );
    });
    // Twin Split-AC Condenser Units on North Wall + West Exterior Cable Ladder
    [-7.0, -2.0].forEach((ax, ai) => {
      g.add(makeBox(0.96, 0.68, 0.42, stdMat(0xe6e8ec, { roughness: 0.42 }), ax, 1.65, -D / 2 - 0.24));
      const fanBlade = makeBox(0.44, 0.08, 0.04, mats.steelDark, ax + 0.12, 1.65, -D / 2 - 0.47);
      g.add(fanBlade);
      anim.push((t) => {
        if (mainOn) fanBlade.rotation.z = t * (8 + ai * 2);
      });
    });
    g.add(makeBox(0.12, 3.6, 0.45, mats.steelDark, -W / 2 - 0.12, 1.8, -2.0));

    // Control Room Interior (Bay 1: local X = -12..-6, centered at ctrlCx = -9.0)
    const ctrlCx = -9.0;
    const desk = stdMat(0x2c333c, { roughness: 0.55 });
    g.add(makeBox(4.8, 0.12, 1.3, desk, ctrlCx, 1.0, 1.1), makeBox(4.8, 1.0, 0.14, desk, ctrlCx, 0.5, 0.5));

    const liveTex = (
      w: number,
      h: number,
      draw: (c: CanvasRenderingContext2D, w: number, h: number, hs: number[], t: number) => void,
      every = 0.45,
      always = false
    ) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d')!;
      const t0 = new THREE.CanvasTexture(c);
      t0.colorSpace = THREE.SRGBColorSpace;
      t0.anisotropy = tex.anisotropy;
      let last = -9;
      const hs: number[] = [];
      anim.push((t) => {
        if (t - last < every) return;
        if (Math.hypot(camera.position.x - CTRL_X, camera.position.z - CTRL_Z) > 48) return;
        last = t;
        if (!always && !(mainOn && cabs[4] && cabs[4].on)) {
          x.fillStyle = '#000000';
          x.fillRect(0, 0, w, h);
          x.fillStyle = '#2a2a2a';
          x.font = `700 ${Math.round(h / 9)}px Arial`;
          x.textAlign = 'center';
          x.fillText('NO POWER', w / 2, h / 2);
        } else {
          draw(x, w, h, hs, t);
        }
        if (FIRE.alarm && Math.sin(t * 7) > 0) {
          const bh = Math.round(h * 0.17);
          x.fillStyle = 'rgba(220,0,0,.9)';
          x.fillRect(0, h - bh, w, bh);
          x.fillStyle = '#ffffff';
          x.font = `700 ${Math.round(bh * 0.6)}px Arial`;
          x.textAlign = 'center';
          x.fillText(`FIRE ALARM · ${FIRE.zoneName}`, w / 2, h - bh * 0.28);
        }
        t0.needsUpdate = true;
      });
      return t0;
    };

    const scadaDrawers: Array<(c: CanvasRenderingContext2D, w: number, h: number, hs: number[], t: number) => void> = [
      (c, w, _h, hs) => {
        hs.push(sim.hotOut);
        if (hs.length > 60) hs.shift();
        scHead(c, w, 'HEATING  E-1 / US-03', 'التسخين', '#b45309');
        scTxt(c, `${sim.hotIn.toFixed(1)} → ${sim.hotOut.toFixed(1)} °C`, 14, 90, '#ffb347', 44);
        scTxt(c, `Hot oil US-03 · duty ${sim.duty.toFixed(2)} MW`, 14, 128, '#9cc', 22);
        scTrend(c, hs, 14, 150, w - 28, 100, 160, 180, '#ff7a1a');
        scTxt(c, `E-201  ${sim.e201.toFixed(1)} °C  (≥70)`, 14, 290, '#ffd28a', 26);
      },
      (c, w, _h, hs) => {
        hs.push(sim.vP);
        if (hs.length > 60) hs.shift();
        scHead(c, w, 'SEPARATION  V-301', 'الفصل', '#0e7490');
        scTxt(c, `${sim.vP.toFixed(2)} bar(a)`, 14, 90, '#7fe3ff', 44);
        scTxt(c, `${sim.vT.toFixed(0)} °C   level ${sim.vL.toFixed(0)}%`, 14, 128, '#9cc', 24);
        scBar(c, 14, 142, w - 28, 18, sim.vL / 100, '#06b6d4');
        scTrend(c, hs, 14, 175, w - 28, 90, 0.64, 0.76, '#4fd1e8');
        scTxt(c, 'PS-02 settling: water / oil split', 14, 300, '#9cc', 22);
      },
      (c, w, _h, hs) => {
        hs.push(sim.drain);
        if (hs.length > 60) hs.shift();
        scHead(c, w, 'DRAINS  TK-901 / P-901', 'التصاريف', '#1d4ed8');
        scTxt(c, `${sim.drain.toFixed(1)} t/h`, 14, 90, '#8ab4ff', 44);
        scTxt(c, '≈ 205 t/day  ·  P-901 A/B RUN', 14, 128, '#9cc', 22);
        scBar(c, 14, 142, w - 28, 18, 0.55 + 0.2 * Math.sin(hs.length / 9), '#3b82f6');
        scTrend(c, hs, 14, 175, w - 28, 90, 7, 10, '#60a5fa');
        scTxt(c, 'Site drainage (owner)', 14, 300, '#9cc', 22);
      },
      (c, w, _h, _hs, t) => {
        scHead(c, w, 'ELECTRICAL + FIRE', 'الكهرباء والحريق', '#4d7c0f');
        scTxt(c, `MAIN  ${mainOn ? 'ON' : 'OFF'}`, 14, 66, mainOn ? '#9f9' : '#f66', 22);
        for (let i = 0; i < 5; i++) {
          const y = 98 + i * 32;
          const on = cabs[i] && cabs[i].on && mainOn;
          scTxt(c, `MCC-${i + 1}`, 14, y, '#cfe', 22);
          scTxt(c, on ? 'ON' : 'TRIP', 120, y, on ? '#6c9' : '#f55', 22);
          scTxt(c, cabs[i] && cabs[i].tgt ? 'DOOR OPEN' : 'CLOSED', 200, y, '#9cc', 18);
          scBar(c, 360, y - 18, 140, 16, on ? 0.45 + 0.3 * Math.sin(t * 0.7 + i * 1.3) : 0, '#84cc16');
        }
        scTxt(c, `FIRE: ${FIRE.state}`, 14, 282, FIRE.alarm ? '#f55' : '#6c9', 24);
        scTxt(c, `FW pumps ${FIRE.pumps ? 'RUN' : 'STBY'}  ${FIRE.press.toFixed(1)} bar`, 14, 310, '#9cc', 20);
      },
    ];

    [-1.75, -0.58, 0.58, 1.75].forEach((ox, si) => {
      const sx = ctrlCx + ox;
      g.add(makeBox(1.06, 0.78, 0.08, mats.steelDark, sx, 1.82, 0.5));
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.66),
        new THREE.MeshBasicMaterial({ map: liveTex(512, 320, scadaDrawers[si]), toneMapped: false })
      );
      scr.position.set(sx, 1.82, 0.55);
      g.add(scr);
    });

    // Bay 2: Electrical Room (MCC / LV) at local X = -6..0 (5 cabinets MCC-1..MCC-5 along North wall)
    const CABN: [string, string, string][] = [
      ['MCC-1', 'مغذيات مضخات الاستقبال PS-01 (P-101/P-102/P-103)', 'قواطع MCCB + كونتاكتورات DOL لمضخات الاستقبال'],
      ['MCC-2', 'مضخات PS-02 (P-201/P-202)', 'مغذيات مضخات التحويل ودائرة التسخين الخارجي'],
      ['MCC-3', 'PS-03: مضخات الدوران P-3A/B/C + VP-1', 'P-3: 55 kW (2+1) · مضخة تفريغ حلقة مائية VP-1'],
      ['MCC-4', 'مضخات الديزل P-4 والتغذية P-601 والمبرّد CH-1', 'P-4: 4 kW Ex · CH-1: 12 kW'],
      ['MCC-5', 'التحكم والإضاءة · PLC · UPS', 'لوحة توزيع التحكم والإضاءة وإمداد SCADA'],
    ];
    const cgy = stdMat(0xc9cfd4, { roughness: 0.48, metalness: 0.42 });
    const cpl = stdMat(0xe39b3d, { roughness: 0.5, metalness: 0.2 });
    const cdk = stdMat(0x2b2f33, { roughness: 0.5, metalness: 0.3 });

    for (let ci = 0; ci < 5; ci++) {
      const cx = -5.1 + ci * 1.05;
      const c = new THREE.Group();
      c.position.set(cx, 0, -3.5);
      c.scale.set(0.72, 1, 1);
      const N = CABN[ci];
      const dr = new THREE.Group();
      const C: MccCabinetState = { idx: ci, tag: N[0], title: N[1], load: N[2], door: dr, tgt: 0, on: true, warn: false };
      cabs.push(C);

      c.add(
        makeBox(1.4, 2.6, 0.04, cgy, 0, 1.4, -0.33),
        makeBox(0.04, 2.6, 0.7, cgy, -0.68, 1.4, 0),
        makeBox(0.04, 2.6, 0.7, cgy, 0.68, 1.4, 0),
        makeBox(1.4, 0.04, 0.7, cgy, 0, 2.7, 0),
        makeBox(1.4, 0.04, 0.7, cgy, 0, 0.1, 0),
        makeBox(1.28, 2.4, 0.015, cpl, 0, 1.4, -0.3)
      );
      [[-0.58, 0xc62828], [-0.53, 0xf2c200], [-0.48, 0x1565c0]].forEach((b) =>
        c.add(makeBox(0.035, 2.1, 0.012, stdMat(b[1], { metalness: 0.7, roughness: 0.3 }), b[0], 1.45, -0.27))
      );
      c.add(makeBox(1.2, 0.03, 0.02, stdMat(0x2e9d4a), 0, 0.2, -0.27));
      for (let i = 0; i < 3; i++) {
        const bx = -0.22 + i * 0.3;
        c.add(makeBox(0.2, 0.3, 0.13, cdk, bx, 2.45, -0.2), makeBox(0.05, 0.07, 0.05, stdMat(i === 1 ? 0xc62828 : 0x111111), bx, 2.45, -0.11));
      }
      for (let i = 0; i < 3; i++) {
        const kx = -0.22 + i * 0.3;
        const km = stdMat(0x8a8f94, { roughness: 0.5 });
        const led = makeBox(0.025, 0.025, 0.02, stdMat(0x22dd55, { emissive: 0x22dd55, emissiveIntensity: 1 }), kx, 2.1, -0.13);
        hotParts.push(km);
        c.add(
          makeBox(0.16, 0.22, 0.13, km, kx, 2.05, -0.2),
          makeBox(0.1, 0.05, 0.06, stdMat(0x1d4ed8), kx, 2.18, -0.14),
          makeBox(0.13, 0.12, 0.1, stdMat(0xe7e0c8), kx, 1.85, -0.2),
          led
        );
        const ph = ci + i;
        anim.push((t) => {
          (led.material as THREE.MeshStandardMaterial).emissiveIntensity =
            C.on && mainOn ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3 + ph)) : 0.03;
        });
      }
      for (let i = 0; i < 14; i++) c.add(makeBox(0.05, 0.08, 0.05, stdMat(i % 3 ? 0x9aa2a8 : 0xe39b3d), -0.42 + i * 0.065, 1.55, -0.2));
      const vm = stdMat(0x2b2f33, { roughness: 0.5, metalness: 0.3 });
      const tm = stdMat(0x2b2f33, { roughness: 0.6, metalness: 0.2 });
      hotParts.push(vm, tm);
      c.add(
        makeBox(0.38, 0.46, 0.2, vm, -0.15, 1.1, -0.19),
        makeBox(0.2, 0.08, 0.02, stdMat(0x37f08a, { emissive: 0x37f08a, emissiveIntensity: 0.9 }), -0.15, 1.22, -0.08),
        makeBox(0.3, 0.3, 0.2, tm, 0.3, 1.1, -0.19)
      );
      for (let i = 0; i < 4; i++) c.add(makeCyl(0.025, 0.025, 0.1, stdMat(0xd8cfa8), -0.4 + i * 0.09, 0.65, -0.2, 8));
      for (let i = 0; i < 9; i++) {
        const wc = [0x111111, 0x1565c0, 0x5b3a1a, 0x111111, 0xc62828][i % 5];
        c.add(makeCyl(0.008, 0.008, 0.55, stdMat(wc, { roughness: 0.6, metalness: 0 }), -0.4 + i * 0.09, 1.82, -0.25, 6));
      }
      c.add(makeCyl(0.06, 0.06, 0.45, stdMat(0x151515, { roughness: 0.7 }), 0.45, 2.6, -0.1, 10), makeCyl(0.06, 0.06, 0.4, stdMat(0x151515, { roughness: 0.7 }), 0.45, 0.3, -0.1, 10));

      dr.position.set(-0.69, 1.4, 0.36);
      dr.add(makeBox(1.36, 2.56, 0.04, cgy, 0.68, 0, 0));
      const nc = document.createElement('canvas');
      nc.width = 256;
      nc.height = 64;
      const nx = nc.getContext('2d')!;
      nx.fillStyle = '#12365e';
      nx.fillRect(0, 0, 256, 64);
      nx.fillStyle = '#ffffff';
      nx.font = '700 40px Arial';
      nx.textAlign = 'center';
      nx.fillText(N[0], 128, 46);
      const nt = new THREE.CanvasTexture(nc);
      nt.colorSpace = THREE.SRGBColorSpace;
      const np = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.5 }));
      np.position.set(0.68, 1.0, 0.025);
      dr.add(np);

      [0x22cc44, 0xffaa00, 0xdd3333].forEach((col, kk) => {
        const l = makeBox(0.07, 0.07, 0.03, stdMat(col, { emissive: col, emissiveIntensity: 0.9 }), 0.4 + kk * 0.18, 0.6, 0.03);
        dr.add(l);
        anim.push((t) => {
          const on = C.on && mainOn;
          const v = kk === 0 ? on : kk === 1 ? C.warn : !on;
          (l.material as THREE.MeshStandardMaterial).emissiveIntensity = v ? 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(t * 4 + kk)) : 0.04;
        });
      });
      dr.add(
        makeBox(0.22, 0.22, 0.04, stdMat(0x111111), 0.68, 0.2, 0.03),
        makeBox(0.2, 0.2, 0.02, stdMat(0xe9f0ee, { emissive: 0xdfe9e6, emissiveIntensity: 0.5 }), 0.68, 0.2, 0.055),
        makeCyl(0.05, 0.05, 0.05, stdMat(0x111111), 0.35, 0.2, 0.04, 12),
        makeBox(0.04, 0.3, 0.05, mats.steelDark, 1.25, 0, 0.04)
      );
      c.add(dr);
      c.userData.cabToggle = () => {
        C.tgt = C.tgt ? 0 : -1.95;
      };
      anim.push((_t, dt) => {
        dr.rotation.y += (C.tgt - dr.rotation.y) * Math.min(1, dt * 3.5 + 0.02);
      });
      g.add(c);
      register(c, N[0], `${N[0]} — ${N[1]}`, 'ASSUMED', [
        ['الوظيفة', N[1]],
        ['الحمل', N[2]],
        ['المكوّنات', 'بسبارات 3 فاز · قواطع MCCB · كونتاكتورات · ريلايات حماية · VFD'],
        ['الباب', 'اضغط على اللوحة لفتح/غلق بابها'],
      ]);
    }

    // QC Lab Interior (Bay 4: local X = +6..+12, bench + fume hood + analytical equipment)
    const labBenchMat = stdMat(0x28323c, { roughness: 0.4 });
    g.add(
      makeBox(4.8, 0.9, 0.85, labBenchMat, 9.0, 0.55, -3.9),
      makeBox(1.4, 2.2, 0.85, stdMat(0xe5e7eb, { roughness: 0.45 }), 7.4, 1.25, -3.9), // fume hood
      makeBox(1.15, 0.75, 0.04, mats.glass, 7.4, 1.45, -3.47),
      makeBox(0.45, 0.38, 0.4, stdMat(0xdbeafe, { roughness: 0.3 }), 9.2, 1.2, -3.85), // Karl Fischer analyzer
      makeCyl(0.05, 0.05, 0.28, mats.steelSS, 10.2, 1.14, -3.8, 10),
      makeBox(4.2, 0.88, 0.9, labBenchMat, 9.3, 0.54, 1.0)
    );

    const chM = stdMat(0x23272c, { roughness: 0.7, metalness: 0.1 });
    [[-1.2, 2.2], [0, 2.6], [1.2, 2.2]].forEach((c2) => {
      g.add(
        makeCyl(0.28, 0.28, 0.04, chM, ctrlCx + c2[0], 0.24, c2[1], 16),
        makeCyl(0.04, 0.04, 0.4, mats.steelDark, ctrlCx + c2[0], 0.45, c2[1], 8),
        makeBox(0.46, 0.08, 0.46, chM, ctrlCx + c2[0], 0.7, c2[1]),
        makeBox(0.46, 0.52, 0.07, chM, ctrlCx + c2[0], 1.0, c2[1] + 0.25)
      );
    });
    [-1.2, 1.2].forEach((cx) => {
      g.add(
        makeBox(0.42, 0.03, 0.15, stdMat(0x15181c), ctrlCx + cx, 1.07, 1.3),
        makeBox(0.06, 0.03, 0.1, stdMat(0x15181c), ctrlCx + cx + 0.3, 1.07, 1.3),
        makeCyl(0.04, 0.04, 0.09, stdMat(0xffffff), ctrlCx + cx - 0.45, 1.1, 1.1, 12)
      );
    });
    g.add(makeBox(0.3, 0.015, 0.4, stdMat(0xffffff), ctrlCx + 0.2, 1.07, 1.1));
    [-9.0, -3.0, 3.0, 9.0].forEach((lx) =>
      g.add(makeBox(2.5, 0.08, 0.35, stdMat(0xffffee, { emissive: 0xffffcc, emissiveIntensity: 0.8 }), lx, H - 0.2, 0))
    );

    // Mimic Panel on North wall of Control Room (z = -4.5)
    g.add(makeBox(4.3, 1.0, 0.1, mats.steelDark, ctrlCx, 3.35, -D / 2 + 0.24));
    const mimicScr = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 0.85),
      new THREE.MeshBasicMaterial({
        map: liveTex(
          1024,
          207,
          (c, w, _h, _hs, t) => {
            c.fillStyle = '#06141c';
            c.fillRect(0, 0, w, 207);
            const X: [number, string, string, string, string, string][] = [
              [10, '#b45309', 'HEATING · التسخين', 'US-03 → E-1', `${sim.hotIn.toFixed(0)}→${sim.hotOut.toFixed(0)} °C`, '#ffb347'],
              [355, '#0e7490', 'SEPARATION · الفصل', `V-301 · ${sim.vP.toFixed(2)} bar(a)`, `level ${sim.vL.toFixed(0)}%`, '#7fe3ff'],
              [700, '#1d4ed8', 'DRAINS · التصاريف', 'TK-901 → P-901', `${sim.drain.toFixed(1)} t/h`, '#8ab4ff'],
            ];
            X.forEach((b) => {
              c.fillStyle = b[1];
              c.fillRect(b[0], 8, 314, 34);
              c.fillStyle = '#ffffff';
              c.font = '700 22px Arial';
              c.textAlign = 'left';
              c.fillText(b[2], b[0] + 10, 32);
              scTxt(c, b[3], b[0] + 10, 86, '#cfe', 26);
              scTxt(c, b[4], b[0] + 10, 150, b[5], 48);
              c.fillStyle = b[5];
              for (let k = 0; k < 5; k++) {
                const ax = b[0] + ((k * 70 + t * 50) % 300);
                c.fillRect(ax, 176, 22, 8);
              }
            });
          },
          0.4
        ),
        toneMapped: false,
      })
    );
    mimicScr.position.set(ctrlCx, 3.35, -D / 2 + 0.31);
    g.add(mimicScr);

    const skM = stdMat(0x8d949a, { roughness: 0.8, metalness: 0 });
    g.add(
      makeBox(W - 0.5, 0.12, 0.04, skM, 0, 0.26, -D / 2 + 0.15),
      makeBox(W - 0.5, 0.12, 0.04, skM, 0, 0.26, D / 2 - 0.15),
      makeBox(0.04, 0.12, D - 0.3, skM, -W / 2 + 0.15, 0.26, 0),
      makeBox(0.04, 0.12, D - 0.3, skM, W / 2 - 0.15, 0.26, 0)
    );

    const sgc = document.createElement('canvas');
    sgc.width = 512;
    sgc.height = 96;
    const sgx = sgc.getContext('2d')!;
    sgx.fillStyle = '#12365e';
    sgx.fillRect(0, 0, 512, 96);
    sgx.fillStyle = '#ffffff';
    sgx.textAlign = 'center';
    sgx.textBaseline = 'middle';
    sgx.font = '700 40px Arial';
    sgx.fillText('MAIN BLDG · 2 FLOORS', 256, 34);
    sgx.font = '400 28px Arial';
    sgx.fillText('تحكم · كهرباء · حريق · معمل', 256, 72);
    const sgt = new THREE.CanvasTexture(sgc);
    sgt.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.58), new THREE.MeshStandardMaterial({ map: sgt, roughness: 0.6 }));
    sg.position.set(0, 3.6, D / 2 + 0.15);
    g.add(sg);

    const ck = makeCyl(0.25, 0.25, 0.04, stdMat(0xffffff, { roughness: 0.5, metalness: 0 }), -W / 2 + 0.22, 3.1, 0, 24);
    ck.rotation.z = Math.PI / 2;
    g.add(ck, makeBox(0.02, 0.2, 0.02, stdMat(0x111111), -W / 2 + 0.25, 3.15, 0), makeBox(0.02, 0.02, 0.14, stdMat(0x111111), -W / 2 + 0.25, 3.1, 0.05));
    g.add(makeCyl(0.09, 0.09, 0.45, mats.fireRed, -0.45, 0.45, -3.5, 12));

    [-10.2, -7.2, -3.0].forEach((x) => {
      const l = new THREE.PointLight(0xfff4e0, 1.6, 12, 2);
      l.position.set(x, 3.6, 0);
      g.add(l);
      pitLights.push({ l, i: 1.6, p: true });
    });

    // FACP Fire Alarm Panel on Control Room West Wall
    const fp = new THREE.Group();
    fp.position.set(-W / 2 + 0.22, 1.7, -1.6);
    fp.rotation.y = Math.PI / 2;
    fp.add(makeBox(0.9, 0.7, 0.1, mats.fireRed, 0, 0, 0));
    const fps = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.39),
      new THREE.MeshBasicMaterial({
        map: liveTex(
          512,
          256,
          (c, w) => {
            c.fillStyle = '#050b10';
            c.fillRect(0, 0, w, 256);
            c.fillStyle = '#b3261e';
            c.fillRect(0, 0, w, 32);
            c.fillStyle = '#ffffff';
            c.font = '700 20px Arial';
            c.textAlign = 'left';
            c.fillText('FIRE ALARM PANEL · لوحة الإنذار', 10, 23);
            ZONES_DATA.forEach((z, i) => {
              const y = 62 + i * 30;
              const fo = z.fire.on;
              scTxt(c, `Z${i + 1}  ${z.en}`, 10, y, fo ? '#ff5555' : '#7fd18a', 20);
              scTxt(c, fo ? 'FIRE' : 'NORMAL', w - 12, y, fo ? '#ff5555' : '#7fd18a', 20, 'right');
            });
            scTxt(c, FIRE.state, 10, 224, FIRE.alarm ? '#ff5555' : '#7fd18a', 20);
            scTxt(c, `FW ${FIRE.pumps ? 'RUN' : 'STBY'}  TANK ${Math.round(FIRE.level * 100)}%`, 10, 248, '#ffd28a', 18);
          },
          0.33,
          true
        ),
        toneMapped: false,
      })
    );
    fps.position.set(0, 0.08, 0.056);
    fp.add(fps);
    [0, 1].forEach((k) => {
      const bm = stdMat(0xff2200, { emissive: 0xff2200, emissiveIntensity: 0 });
      beacons.push(bm);
      if (k === 0) fp.add(placeMesh(new THREE.SphereGeometry(0.08, 12, 8), bm, 0, 0.45, 0.02));
      else g.add(placeMesh(new THREE.SphereGeometry(0.12, 12, 8), bm, ctrlCx, 3.9, 1.2));
    });
    g.add(fp);

    // Control room operators, MCC engineer & QC Lab chemist
    g.add(
      buildPerson(anim, ctrlCx - 1.2, 0.2, 2.35, 0, { seated: true, shirt: 0x2f5d8a, hat: 0x2b2b2b, beard: true, skin: 0xb07a55 }),
      buildPerson(anim, ctrlCx + 1.2, 0.2, 2.35, 0, { seated: true, shirt: 0x6b7f5a, hat: 0x3a2b1c, skin: 0xe0b090, glasses: true }),
      buildPerson(anim, -3.2, 0.2, -1.2, 0, { vest: true, hat: 0xffffff, shirt: 0x3a5f8a, tablet: true }),
      buildPerson(anim, 9.2, 0.2, -2.5, Math.PI, { shirt: 0xf8fafc, vest: false, hat: 0xffffff, glasses: true })
    );

    plant.add(g);
    g.userData.isControlRoom = true;
    register(g, 'MCC', 'المبنى الرئيسي (دوران · 24 × 9.5 م) — تحكم / كهرباء / حريق / معمل', 'FIN', [
      ['الأبعاد', '24.0 × 9.5 م (طابقان · الدور الأول إداري واجتماعات ومرافق)'],
      ['الدور الأرضي', 'غرفة التحكم SCADA · غرفة الكهرباء MCC/LV · غرفة طلمبات الحريق (جدار 2 ساعة) · معمل QC'],
      ['الشاشات واللوحات', '4 شاشات SCADA + لوحة Mimic + 5 خزائن MCC-1..MCC-5 + لوحة FACP'],
      ['المرجع', 'Scenario B Proposal (08-Dec-2026) · Note 5'],
    ]);
    addLabel('MAIN BLDG (24×9.5m · 2F)', BLD_CX, 8.8, BLD_CZ, '', 'MCC');
    [
      ['لوحات القوى المفتوحة (MCC-1..MCC-5)', BLD_CX - 3.0, 3.1, BLD_CZ - 3.5],
      ['شاشات SCADA الأربعة ومكتب المشغلين', CTRL_X, 2.8, CTRL_Z + 1.3],
      ['مخطط المصنع الجداري Mimic Panel', CTRL_X, 3.6, CTRL_Z - 4.4],
      ['لوحة إنذار الحريق FACP', BLD_CX - 11.4, 2.4, BLD_CZ - 1.6],
    ].forEach(([txt, lx, ly, lz]) => {
      const lbl = addLabel(txt as string, lx as number, ly as number, lz as number, '', '', '#fef3c7');
      lbl.dyn = () => activeCutaway === 'mcc';
    });

    // Below-Grade Fire-Water Reservoir (16 x 6 x 4.5 m = 430 m3) under Staff Parking (6 cars)
    // Positioned South of QC Lab / Fire-Pump Room inside carved ground opening: X = -42.5..-26.5, Z = -12.8..-6.8 (center -34.5, -9.8)
    {
      const rw = 16.0,
        rd = 6.0,
        rcx = -34.5,
        rcz = -9.8;
      const fwSlab = new THREE.Group();
      fwSlab.position.set(rcx, 0, rcz);

      const fwWaterMat = mats.waterClear.clone();
      fwWaterMat.color.setHex(0x0ea5e9);
      fwWaterMat.emissive.setHex(0x0369a1);
      fwWaterMat.emissiveIntensity = 0.25;
      fwWaterMat.opacity = 0.8;

      const fwGlassDeckMat = new THREE.MeshPhysicalMaterial({
        color: 0xcbe7f7,
        roughness: 0.18,
        metalness: 0.08,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });

      const fwWaterLight = new THREE.PointLight(0x38bdf8, 2.2, 20, 1.4);
      fwWaterLight.position.set(0, -0.65, 0);

      // Sunken reinforced-concrete chamber (y = -4.55 .. +0.08 m) + baffle + 430 m3 glowing water body
      fwSlab.add(
        fwWaterLight,
        makeBox(rw, 0.24, rd, mats.pitConcrete, 0, -4.52, 0),
        makeBox(rw, 4.64, 0.28, mats.pitConcrete, 0, -2.26, -rd / 2 + 0.14),
        makeBox(rw, 4.64, 0.28, mats.pitConcrete, 0, -2.26, rd / 2 - 0.14),
        makeBox(0.28, 4.64, rd, mats.pitConcrete, -rw / 2 + 0.14, -2.26, 0),
        makeBox(0.28, 4.64, rd, mats.pitConcrete, rw / 2 - 0.14, -2.26, 0),
        // Interior concrete anti-swirl / dual-bay baffle wall
        makeBox(0.24, 3.35, rd - 0.56, mats.pitConcrete, 0, -1.75, 0),
        // Visible 430 m3 water volume inside both chambers (y = -4.38 .. -0.35 m)
        makeBox(7.52, 4.03, rd - 0.6, fwWaterMat, -3.9, -2.365, 0, false),
        makeBox(7.52, 4.03, rd - 0.6, fwWaterMat, 3.9, -2.365, 0, false),
        // Vertical SS access ladder down inside West bay
        makeBox(0.05, 4.2, 0.05, mats.steelSS, -7.45, -2.1, -2.2),
        makeBox(0.05, 4.2, 0.05, mats.steelSS, -7.05, -2.1, -2.2),
        // Submerged fire-pump suction foot-valve riser at X = -36.5 (-2.0 local)
        makeCyl(0.18, 0.18, 3.7, mats.fireRed, -2.0, -2.1, -2.15, 12),
        makeCyl(0.26, 0.32, 0.35, mats.fireRed, -2.0, -4.0, -2.15, 12),
        // Structural steel deck beams & semi-transparent top deck so 430 m3 water pit stays clearly visible under parking
        makeBox(rw + 0.3, 0.14, 0.26, mats.steelDark, 0, 0.05, -rd / 2),
        makeBox(rw + 0.3, 0.14, 0.26, mats.steelDark, 0, 0.05, rd / 2),
        makeBox(0.26, 0.14, rd, mats.steelDark, -rw / 2, 0.05, 0),
        makeBox(0.26, 0.14, rd, mats.steelDark, rw / 2, 0.05, 0),
        makeBox(0.22, 0.14, rd, mats.steelDark, 0, 0.05, 0),
        makeBox(rw - 0.4, 0.1, rd - 1.5, fwGlassDeckMat, 0, 0.09, 0.65, false),
        // Open grated viewing & maintenance shaft along North edge + raised inspection hatches & fire vent
        (() => {
          const fwGrt = new THREE.Mesh(
            new THREE.PlaneGeometry(5.2, 1.35),
            new THREE.MeshStandardMaterial({
              map: tex.gratingAlpha,
              alphaTest: 0.5,
              side: THREE.DoubleSide,
              color: 0x9aa2a8,
              metalness: 0.85,
              roughness: 0.32,
            })
          );
          fwGrt.rotation.x = -Math.PI / 2;
          fwGrt.position.set(-4.8, 0.11, -2.2);
          return fwGrt;
        })(),
        makeBox(1.1, 0.22, 1.1, mats.steelDark, -6.5, 0.22, -2.2),
        makeBox(1.1, 0.22, 1.1, mats.steelDark, -3.5, 0.22, -2.2),
        makeCyl(0.12, 0.12, 1.15, mats.fireRed, -5.0, 0.65, -2.65, 10)
      );
      for (let li = 0; li < 12; li++) {
        fwSlab.add(makeBox(0.4, 0.04, 0.04, mats.steelSS, -7.25, -0.25 - li * 0.34, -2.2));
      }

      // Dashed cyan boundary line denoting underground 16 x 6 x 4.5 m (430 m3) reservoir
      const resPts = [
        new THREE.Vector3(-rw / 2, 0.16, -rd / 2),
        new THREE.Vector3(rw / 2, 0.16, -rd / 2),
        new THREE.Vector3(rw / 2, 0.16, rd / 2),
        new THREE.Vector3(-rw / 2, 0.16, rd / 2),
        new THREE.Vector3(-rw / 2, 0.16, -rd / 2),
      ];
      const resOutline = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(resPts),
        new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.7, gapSize: 0.45 })
      );
      resOutline.computeLineDistances();
      fwSlab.add(resOutline);

      // 6 Painted Staff Parking Stalls along transparent deck over 430 m3 reservoir
      const stallMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      for (let si = 0; si <= 6; si++) {
        const sx = -7.5 + si * 2.5;
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 4.4), stallMat);
        ln.rotation.x = -Math.PI / 2;
        ln.position.set(sx, 0.155, 0.55);
        fwSlab.add(ln);
      }
      plant.add(fwSlab);
      register(fwSlab, 'FW-TK', 'بيّارة / خزان مياه الحريق الأرضي (430 م³) ومواقف الموظفين (6 سيارات)', 'ASSUMED', [
        ['الأبعاد والحجم', '16.0 × 6.0 × 4.5 م تحت سطح الأرض (≈ 430 م³ [A])'],
        ['السطح العلوي', 'سطح عرض شبكي وشفاف فوق الخزان + 6 مواقف سيارات + فتحات صيانة'],
        ['السحب', 'ماسورة سحب غاطسة مباشرة إلى غرفة طلمبات الحريق (جدار 2 ساعة) ← شبكة الإطفاء'],
        ['المرجع', 'Scenario B Proposal · Note 6'],
      ]);
      addLabel('STAFF PARKING (6) · 430 m³ FW WATER PIT (BELOW)', rcx, 2.2, rcz, '', 'FW-TK', '#bae6fd');

      // White 4x4 Site Safety / Maintenance Pickup in Stall 1 + 3 Staff Sedans in Stalls 2..5
      const pickup = buildPickupTruck(mats, 0xf3f2ea);
      pickup.position.set(rcx - 6.25, 0.14, rcz + 0.55);
      plant.add(pickup);
      addContactShadow(plant, tex, rcx - 6.25, rcz + 0.55, 2.4, 0.4);
      [
        [rcx - 3.75, 0x334155],
        [rcx - 1.25, 0xdbeafe],
        [rcx + 3.75, 0x475569],
      ].forEach(([cxPos, carHex]) => {
        const car = new THREE.Group();
        car.position.set(cxPos as number, 0.14, rcz + 0.55);
        const cm = stdMat(carHex as number, { roughness: 0.35, metalness: 0.45 });
        car.add(
          makeBox(1.75, 0.55, 4.1, cm, 0, 0.48, 0),
          makeBox(1.55, 0.48, 2.0, cm, 0, 0.96, -0.15),
          makeBox(1.5, 0.4, 1.9, mats.glass, 0, 0.96, -0.15)
        );
        [-0.78, 0.78].forEach((wx) =>
          [-1.3, 1.3].forEach((wz) => {
            const wh = makeCyl(0.28, 0.28, 0.2, mats.steelDark, wx, 0.28, wz, 12);
            wh.rotation.z = Math.PI / 2;
            car.add(wh);
          })
        );
        plant.add(car);
        addContactShadow(plant, tex, cxPos as number, rcz + 0.55, 2.0, 0.36);
      });
    }

    // Utilities beside Main Building inside 15.0 m Safety Buffer (X = -26.5..-18.5): TR, IA, and EG (Diesel)
    {
      // 1) Step-Down Transformer (TR) at (-24.8, 0, -15.4), pad 2.8 x 3.2 (clear of Main Bldg stair & PS-07)
      const tr = new THREE.Group();
      tr.position.set(-24.8, 0, -15.4);
      const trBody = stdMat(0x52606d, { roughness: 0.48, metalness: 0.42 });
      tr.add(
        makeBox(2.8, 0.2, 3.2, mats.concrete, 0, 0.1, 0),
        makeBox(2.1, 1.9, 1.8, trBody, 0, 1.15, 0),
        makeBox(2.2, 0.14, 1.9, mats.steelDark, 0, 2.15, 0)
      );
      [-1.12, 1.12].forEach((rx) => {
        for (let fi = -3; fi <= 3; fi++) tr.add(makeBox(0.22, 1.5, 0.05, mats.steelDark, rx, 1.15, fi * 0.22));
      });
      [-0.55, 0, 0.55].forEach((bx) => tr.add(makeCyl(0.08, 0.11, 0.65, stdMat(0x8c5a3c, { roughness: 0.3 }), bx, 2.52, 0.3, 10)));
      plant.add(tr);
      register(tr, 'TR', 'محول القدرة الرئيسي TR — بجانب المبنى الرئيسي', 'ASSUMED', [
        ['الخدمة', 'تغذية غرفة الكهرباء الرئيسية MCC / LV بالطاقة الكهربائية'],
        ['الموقع', 'بجوار المبنى الرئيسي وضمن منطقة المرافق والـ 15 م'],
      ]);
      addLabel('TR · Transformer', -24.8, 3.3, -15.4, '', 'TR');

      // 2) Instrument Air Skid (IA) at (-20.8, 0, -15.4), pad 3.2 x 3.0 (clear of PS-07 -14.5)
      const ia = new THREE.Group();
      ia.position.set(-20.8, 0, -15.4);
      ia.add(
        makeBox(3.2, 0.2, 3.0, mats.concrete, 0, 0.1, 0),
        makeBox(1.25, 1.35, 1.15, mats.blueMotor, -0.75, 0.88, -0.45),
        makeBox(1.25, 1.35, 1.15, mats.blueMotor, 0.75, 0.88, -0.45),
        makeCyl(0.45, 0.45, 1.85, stdMat(0x2563eb, { roughness: 0.4, metalness: 0.35 }), -0.2, 1.25, 0.72, 20), // air receiver
        makeBox(0.75, 1.4, 0.5, mats.greyBox, 1.05, 0.9, 0.7) // desiccant dryer
      );
      plant.add(ia);
      register(ia, 'IA', 'منظومة هواء الأجهزة Instrument Air (IA) — ضاغطان + مجفف + خزان', 'ASSUMED', [
        ['الخدمة', 'توفير هواء الأجهزة الجاف لصمامات التحكم والأتمتة بالمصنع'],
        ['التكوين', 'ضاغطان (Duty/Standby) + مجفف + خزان هواء مضغوط'],
      ]);
      addLabel('IA · Instrument Air', -20.8, 2.9, -15.4, '', 'IA');

      // 3) Emergency Diesel Generator (EG) at (-22.5, 0, -9.8) rotated along N-S corridor
      const eg = buildEmergencyGenerator(ctx, -22.5, -9.8, Math.PI / 2);
      register(eg, 'EG', 'مولد الديزل للطوارئ EG — تغذية طلمبات وأحمال الأمان', 'ASSUMED', [
        ['الموقع', 'شرق مواقف الموظفين وبجانب المبنى الرئيسي (خارج مسار الطوارئ)'],
        ['الوظيفة', 'توليد كهرباء الطوارئ الأوتوماتيكي عند انقطاع التغذية الرئيسية'],
      ]);
      addLabel('EG · Emergency Diesel', -22.5, 4.4, -9.8, '', 'EG');
    }

    // Outdoor Field Engineers, Process Operators & Walking Safety Inspector
    plant.add(
      // PS-02 Heated Settling Area Operator
      buildPerson(anim, -30.5, 0.12, 13.3, Math.PI, {
        vest: true,
        vestColor: 0xc8ef1a,
        hat: 0xffffff,
        shirt: 0x2c4b6e,
        tablet: true,
        glasses: true,
        skin: 0xcf946f,
      }),
      // PS-03 Separator Area Process Engineer
      buildPerson(anim, -10.0, 0.12, 16.5, 0.35, {
        vest: true,
        vestColor: 0xff6a00,
        hat: 0xffffff,
        shirt: 0x4b5563,
        clipboard: true,
        beard: true,
        skin: 0xba8058,
      }),
      // Continuous Walking Plant Safety Patrol along clear Main Building front sidewalk
      buildPerson(anim, -50.5, 0.12, -13.4, Math.PI / 2, {
        vest: true,
        vestColor: 0xff6a00,
        hat: 0xf2c200,
        shirt: 0x2f5d8a,
        radio: true,
        walkPath: [
          [-50.5, -13.4],
          [-30.0, -13.4],
        ],
        walkSpeed: 1.35,
      })
    );

    // Additional Emergency Safety Showers (PS-02 & PS-03)
    const ss2 = buildSafetyShower(mats);
    ss2.position.set(-21.2, 0.1, 13.0);
    ss2.rotation.y = -Math.PI / 2;
    const ss3 = buildSafetyShower(mats);
    ss3.position.set(3.6, 0.1, 17.0);
    plant.add(ss2, ss3);
  }

  /* ---------- 9. PFD ZONES ---------- */
  {
    const Z: [string, number, number, number, number, number, string][] = [
      ['PS-01 · RAW FEED RECEPTION', -54.2, 2.0, -41.5, 24.2, 0x7a4a1f, '#7a4a1f'],
      ['PS-02 · HEATED SETTLING TANKS · HOLD', -40.5, 2.8, -20.4, 22.9, 0xb3261e, '#b3261e'],
      ['PS-03 · MAIN SEPARATOR', -18.5, 2.2, 4.5, 24.2, 0x1f4f8f, '#1f4f8f'],
      ['PS-06 · STORAGE', 28.0, -1.8, 46.3, 16.5, 0x1c7a43, '#1c7a43'],
    ];
    Z.forEach((z) => {
      const w = z[3] - z[1],
        d = z[4] - z[2],
        cx = (z[1] + z[3]) / 2,
        cz = (z[2] + z[4]) / 2;
      const pl = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color: z[5], transparent: true, opacity: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
      );
      pl.rotation.x = -Math.PI / 2;
      pl.position.set(cx, 0.175, cz);
      zonesGroup.add(pl);
      const pts = [
        new THREE.Vector3(z[1], 0.195, z[2]),
        new THREE.Vector3(z[3], 0.195, z[2]),
        new THREE.Vector3(z[3], 0.195, z[4]),
        new THREE.Vector3(z[1], 0.195, z[4]),
        new THREE.Vector3(z[1], 0.195, z[2]),
      ];
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: z[5], dashSize: 1.4, gapSize: 0.9 }));
      ln.computeLineDistances();
      zonesGroup.add(ln);
      addLabel(z[0], z[1] + 4, 0.6, z[2] + 2.2, 'sec', '', z[6]);
    });
  }

  /* ---------- 10. STEAM & EXHAUST PLUMES ---------- */
  const plumes: {
    p: THREE.Points;
    pos: Float32Array;
    life: Float32Array;
    n: number;
    x: number;
    y: number;
    z: number;
    spread: number;
    rise: number;
    seed: number;
  }[] = [];

  const addPlume = (x: number, y: number, z: number, n: number, spread: number, rise: number, size: number) => {
    const pos = new Float32Array(n * 3);
    const life = new Float32Array(n);
    for (let i = 0; i < n; i++) life[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffffff, size, map: tex.particleDot, transparent: true, opacity: 0.48, depthWrite: false, sizeAttenuation: true })
    );
    p.frustumCulled = false;
    scene.add(p);
    plumes.push({ p, pos, life, n, x, y, z, spread, rise, seed: Math.random() * 10 });
  };
  addPlume(18.0, 8.6, 4.95, 45, 2.0, 4.6, 4.4); // CT-801 Cell 1
  addPlume(18.0, 8.6, 11.45, 45, 2.0, 4.6, 4.4); // CT-801 Cell 2
  addPlume(-2.4, 9.0, 20.2, 18, 0.4, 3, 1.6); // D-302 vent
  addPlume(-11.8, 9.6, -16.85, 20, 0.48, 4.8, 2.4); // H-701A stack
  addPlume(-7.8, 9.6, -16.85, 20, 0.48, 4.8, 2.4); // H-701B stack

  /* ---------- 11. FIRE FIGHTING SYSTEM (Pumps, Hydrants, Monitors, Smoke, Flames, Water Spray) ---------- */
  {
    const V = THREE.Vector3;
    const red = mats.fireRed;
    const yel = mats.yellow;
    const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
      const d = new V().subVectors(b, a);
      const l = d.length();
      const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 12), m);
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(UP, d.normalize());
      o.castShadow = true;
      plant.add(o);
    };

    // Fire Pumps FW-P1 / FW-P2 / FW-P3 inside Main Building Fire-Pump Room (2 h fire wall: X = -41.5..-35.5, Z = -23.5..-14.0)
    const fx = BLD_CX + 3.0, // -38.5
      fz = BLD_CZ; // -18.75
    [
      ['FW-P1', 'طلمبة حريق كهربائية (أساسية)'],
      ['FW-P2', 'طلمبة حريق كهربائية (احتياطي)'],
      ['FW-P3', 'طلمبة حريق ديزل (طوارئ)'],
    ].forEach((q, i) => {
      buildPumpSkid(ctx, fx, fz - 1.5 + i * 1.5, 0, {
        id: q[0],
        name: q[1],
        rows: [
          ['الخدمة', 'شبكة مياه الحريق (من الخزان الأرضي 430 م³)'],
          ['التشغيل', 'تلقائي عند إنذار الحريق أو يدوي من لوحة التحكم'],
          ['الموقع', 'غرفة طلمبات الحريق (جدار عازل 2 ساعة + باب مستقل)'],
          ['الضغط', '≈ 9 بار عند التشغيل [A]'],
        ],
        status: 'ASSUMED',
      });
    });

    // Suction Header from below-grade 430 m3 Fire-Water Reservoir (-34.5, -9.8) North into Fire-Pump Room (-38.5, -18.75)
    tube(new V(-36.5, -0.4, -11.95), new V(-36.5, 0.35, -11.95), 0.14, red);
    tube(new V(-36.5, 0.35, -11.95), new V(-36.5, 0.35, -14.2), 0.14, red);
    tube(new V(-36.5, 0.35, -14.2), new V(fx - 0.8, 0.35, -16.0), 0.14, red);

    // Fire Hydrant Ring Main along Spine Road & clockwise around Tank Island
    const mx0 = fx - 1.6,
      mzSpine = -5.75;
    tube(new V(mx0, 0.4, -14.2), new V(mx0, 0.4, mzSpine), 0.14, red);
    tube(new V(-53.5, 0.4, mzSpine), new V(11.6, 0.4, mzSpine), 0.14, red); // Spine North shoulder
    tube(new V(-53.5, 0.4, 1.9), new V(5.2, 0.4, 1.9), 0.14, red); // Spine South shoulder
    tube(new V(11.6, 0.4, -13.1), new V(11.6, 0.4, 17.6), 0.14, red); // Tank Island West loop verge
    tube(new V(47.0, 0.4, -13.1), new V(47.0, 0.4, 17.6), 0.14, red); // Tank Island East loop verge
    tube(new V(11.6, 0.4, -13.1), new V(47.0, 0.4, -13.1), 0.14, red); // Tank Island North verge (inside loop)
    tube(new V(11.6, 0.4, 17.6), new V(47.0, 0.4, 17.6), 0.14, red); // Tank Island South verge (inside loop)
    [0, 1, 2].forEach((i) => tube(new V(mx0, 1.1, fz - 1.5 + i * 1.5), new V(mx0, 1.1, -14.2), 0.09, red));

    // Fire Hydrants spaced along Spine Road & Tank Island Verges
    [
      [-51.0, mzSpine],
      [-32.0, mzSpine],
      [-15.0, mzSpine],
      [-2.0, mzSpine],
      [-41.0, 2.1],
      [-19.5, 2.2],
      [4.8, 1.9],
      [11.8, -10.5],
      [11.8, 8.5],
      [28.5, -13.1],
      [47.0, -5.0],
      [47.0, 12.0],
      [29.5, 17.6],
    ].forEach(([hx, hz]) => {
      const h = new THREE.Group();
      h.position.set(hx, 0, hz);
      const c1 = makeCyl(0.06, 0.06, 0.3, red, 0.18, 0.7, 0, 8);
      c1.rotation.z = Math.PI / 2;
      const c2 = makeCyl(0.06, 0.06, 0.3, red, -0.18, 0.7, 0, 8);
      c2.rotation.z = Math.PI / 2;
      h.add(makeBox(0.3, 0.12, 0.3, mats.steelDark, 0, 0.06, 0), makeCyl(0.11, 0.11, 0.85, red, 0, 0.55, 0, 12), placeMesh(new THREE.SphereGeometry(0.13, 12, 8), red, 0, 1.0, 0), c1, c2);
      plant.add(h);
    });

    const zd: [string, string, () => THREE.Vector3, number, [number, number]][] = [
      ['محطة الاستقبال PS-01', 'PS-01 Receiving', () => new V(PIT_X, 1.5, PIT_Z), 0, [-41.5, 5.8]],
      ['الفاصل V-301', 'V-301 Separator', () => new V(-14.2, 1.5, 10.2), 2, [-10.5, 2.6]],
      ['سخانات الزيت الساخن H-701A/B', 'PS-07 Hot Oil Heaters', () => new V(-9.8, 1.5, -19.0), 3, [-5.5, -13.5]],
      ['مدخل غرفة التحكم', 'Control room', () => new V(CTRL_X, 1.5, BLD_CZ + 5.6), 4, [-53.0, -13.4]],
      ['تانكات الترسيب', 'PS-02 Settlers', () => new V(-30.5, 1.5, 13.3), 1, [-30.5, 2.1]],
    ];

    const fl = new THREE.PointLight(0xff6a1a, 0, 28, 2);
    fl.visible = false;
    scene.add(fl);

    zd.forEach((d, i) => {
      const pos = d[2]();
      const P = new V(d[4][0], 0, d[4][1]);
      const pg = new THREE.Group();
      pg.position.copy(P);
      pg.add(makeCyl(0.12, 0.12, 4, mats.steelDark, 0, 2, 0, 8));
      const mg = new THREE.Group();
      mg.position.set(0, 1.5, 0);
      mg.rotation.y = Math.atan2(pos.x - P.x, pos.z - P.z);
      const br = makeCyl(0.1, 0.07, 0.9, red, 0, 0, 0.45, 10);
      br.rotation.x = Math.PI / 2;
      mg.add(br, placeMesh(new THREE.SphereGeometry(0.14, 10, 8), red, 0, 0, 0));
      pg.add(mg);
      pg.add(makeBox(0.25, 0.25, 0.25, yel, 0, 4.1, 0));
      const bm = stdMat(0xff2200, { emissive: 0xff2200, emissiveIntensity: 0 });
      beacons.push(bm);
      pg.add(placeMesh(new THREE.SphereGeometry(0.2, 12, 8), bm, 0, 4.45, 0));
      pg.add(makeCyl(0.09, 0.09, 0.4, red, 0.35, 0.35, 0, 10), makeBox(0.25, 0.1, 0.25, mats.steelDark, 0.35, 0.05, 0));
      plant.add(pg);

      const cp = new THREE.Group();
      cp.position.set(P.x, 1.2, P.z + 0.12);
      cp.add(makeBox(0.2, 0.2, 0.08, red, 0, 0, 0), makeBox(0.12, 0.12, 0.02, stdMat(0xffffff, { emissive: 0x444444 }), 0, 0, 0.05));
      plant.add(cp);
      cp.userData.cabToggle = () => raiseAlarm(i, true);
      register(cp, `MCP-${i + 1}`, `نقطة نداء يدوية MCP-${i + 1} — ${d[0]}`, 'ASSUMED', [
        ['الوظيفة', 'الضغط عليها يطلق إنذار الحريق للمنطقة'],
        ['المنطقة', `Z${i + 1} ${d[0]}`],
      ]);

      const fg = new THREE.Group();
      fg.position.copy(pos);
      fg.position.y = 0.2;
      fg.visible = false;
      [
        [0, 0, 0.8, 2.4, 0xff5a00],
        [0.35, 0.2, 0.55, 1.8, 0xffb000],
        [-0.3, -0.2, 0.5, 1.5, 0xffd84a],
      ].forEach((c) => {
        const m = new THREE.Mesh(
          new THREE.ConeGeometry(c[2], c[3], 10),
          new THREE.MeshBasicMaterial({ color: c[4], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        m.position.set(c[0], c[3] / 2, c[1]);
        fg.add(m);
      });
      scene.add(fg);

      const N = 40;
      const spArr = new Float32Array(N * 3);
      const sm = new THREE.Points(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spArr, 3)),
        new THREE.PointsMaterial({ color: 0x2b2b2b, size: 1.5, map: tex.particleDot, transparent: true, opacity: 0.5, depthWrite: false })
      );
      sm.frustumCulled = false;
      sm.visible = false;
      scene.add(sm);
      const sph: [number, number, number][] = [];
      for (let k = 0; k < N; k++) sph.push([Math.random(), (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2]);

      const M2 = 90;
      const wpArr = new Float32Array(M2 * 3);
      const sp = new THREE.Points(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wpArr, 3)),
        new THREE.PointsMaterial({ color: 0xaee0ff, size: 0.35, map: tex.particleDot, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      sp.frustumCulled = false;
      sp.visible = false;
      scene.add(sp);
      const wj: [number, number][] = [];
      for (let k = 0; k < M2; k++) wj.push([(Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4]);

      ZONES_DATA.push({
        ar: d[0],
        en: d[1],
        mcc: d[3],
        pos,
        P,
        fire: { on: false, k: 1 },
        burn: 0,
        spray: false,
        sprayEnd: 0,
        fg,
        sm,
        sph,
        sp,
        wj,
      });
    });

    // Trip status labels on pumps
    const tripGroups: RegExp[] = [/^P-10[12356]$/, /^P-20[12]$/, /^(P-3|VP-1|P-801)/, /^(P-4|P-60[12]|CH-1|P-70[123]|P-80[234]|P-90[12])/];
    tripGroups.forEach((rx, idx) => {
      Object.keys(registry).forEach((k) => {
        if (rx.test(k)) {
          const q = bb(registry[k]);
          const L = addLabel(`⚡ مفصول ${k}`, q.c.x, Math.max(q.m, 0) + 1.2, q.c.z, '', '', '#ffb3b3');
          L.dyn = () => !(mainOn && cabs[idx] && cabs[idx].on);
        }
      });
    });

    const fwp1 = bb(registry['FW-P1']);
    const fwLabel = addLabel('طلمبات الحريق تعمل', fwp1.c.x, fwp1.m + 1.8, fwp1.c.z, '', '', '#b9f6ca');
    fwLabel.dyn = () => FIRE.pumps;

    anim.push((t, dt) => {
      let activeCount = 0;
      ZONES_DATA.forEach((z, i) => {
        const f = z.fire;
        const pos = z.pos;
        if (f.on) {
          activeCount++;
          z.burn += dt;
          if (z.burn > 2.5 && !FIRE.alarm) raiseAlarm(i, false);
          if (FIRE.pumps && FIRE.alarm && t - FIRE.pt > 1) {
            z.spray = true;
            z.sprayEnd = t + 4;
          }
          if (z.spray && t < z.sprayEnd + 4) f.k = Math.max(0, f.k - dt * 0.13);
          if (f.k <= 0.02) {
            f.on = false;
            z.sprayEnd = t + 3;
          }
          z.fg.visible = true;
          z.fg.children.forEach((m, k) => {
            const s = f.k * (1 + 0.18 * Math.sin(t * 14 + k * 2));
            m.scale.set(s, s * (1 + 0.25 * Math.sin(t * 11 + k)), s);
            const mh = ((m as THREE.Mesh).geometry as THREE.ConeGeometry).parameters.height;
            m.position.y = (mh * m.scale.y) / 2;
          });
          z.sm.visible = true;
          const a = z.sm.geometry.attributes.position as THREE.BufferAttribute;
          for (let k = 0; k < z.sph.length; k++) {
            const u = (t * 0.35 + z.sph[k][0]) % 1;
            a.setXYZ(k, pos.x + z.sph[k][1] * u * 3, 2 + u * 9, pos.z + z.sph[k][2] * u * 3);
          }
          a.needsUpdate = true;
          (z.sm.material as THREE.PointsMaterial).opacity = 0.5 * f.k;
        } else {
          z.fg.visible = false;
          z.sm.visible = false;
        }
        const on = FIRE.pumps && ((z.spray && t < z.sprayEnd) || t < FIRE.testEnd);
        z.sp.visible = on;
        if (on) {
          const w = z.sp.geometry.attributes.position as THREE.BufferAttribute;
          const P = z.P;
          for (let k = 0; k < z.wj.length; k++) {
            const u = (t * 0.9 + k / z.wj.length) % 1;
            w.setXYZ(
              k,
              P.x + (pos.x - P.x) * u + z.wj[k][0] * u,
              1.7 + (pos.y - 1.7) * u + 4.5 * Math.sin(Math.PI * u),
              P.z + (pos.z - P.z) * u + z.wj[k][1] * u
            );
          }
          w.needsUpdate = true;
          FIRE.level = Math.max(0.05, FIRE.level - 0.0025 * dt);
        }
      });

      fl.visible = activeCount > 0;
      if (activeCount > 0) {
        const zz = ZONES_DATA.find((z) => z.fire.on);
        if (zz) {
          fl.position.copy(zz.pos);
          fl.position.y = 3;
          fl.intensity = (1.2 + 0.5 * Math.sin(t * 17)) * zz.fire.k * 3;
        }
      } else {
        fl.intensity = 0;
      }

      if (FIRE.alarm && !FIRE.pumps && FIRE.arm && t > FIRE.arm) setFirePumps(true);
      FIRE.press += ((FIRE.pumps ? 9.4 : 7) - FIRE.press) * Math.min(1, dt * 0.8);
      FIRE.state = !FIRE.alarm
        ? 'NORMAL'
        : ZONES_DATA.some((z) => z.fire.on)
        ? `ALARM Z${FIRE.zone + 1}${FIRE.pumps ? ' · SPRAY' : ''}`
        : 'LATCHED · RESET';
      cabs.forEach((c, i) => {
        c.warn = FIRE.alarm && FIRE.zone >= 0 && ZONES_DATA[FIRE.zone].mcc === i;
      });
      beacons.forEach((m) => {
        m.emissiveIntensity = FIRE.alarm ? (Math.sin(t * 8) > 0 ? 2.2 : 0.1) : 0;
      });
      if (osc) osc.frequency.value = (t * 2) % 1 < 0.5 ? 620 : 880;
    });
  }

  /* ---------- 12. SOLAR PV ARRAY + TANK ISOLATION VALVES ---------- */
  const ISO: { tg: THREE.Group; name: string }[] = [];
  {
    const V = THREE.Vector3;
    // Rooftop Solar PV Inverter Cabinet beside Main Building South front + Live Telemetry Label
    const ga = new THREE.Group();
    plant.add(ga);
    ga.add(
      makeBox(1.1, 1.5, 0.55, stdMat(0xd9dde0, { roughness: 0.5, metalness: 0.3 }), BLD_CX - 10.8, 0.75, BLD_CZ + 5.35),
      makeBox(0.45, 0.32, 0.04, stdMat(0x111111), BLD_CX - 10.8, 1.12, BLD_CZ + 5.64)
    );
    register(ga, 'PV-1', 'حقل الألواح الشمسية PV-1 (سقف المبنى الرئيسي)', 'ASSUMED', [
      ['الوظيفة', 'تغذية جزء من أحمال المبنى الرئيسي والتحكم'],
      ['السعة الكلية', `${pvState.kwp.toFixed(0)} kWp تقريبًا [A]`],
      ['الموقع', 'سطح الدور الأول للمبنى الرئيسي (24 × 9.5 م)'],
      ['التحكم', 'فصل/تشغيل من لوحة الكهرباء والإطفاء'],
    ]);
    const pvLabel = addLabel('☀ ألواح شمسية', BLD_CX, 10.2, BLD_CZ, '', '', '#ffe9a8');
    let lastPvTxt = '';
    let lastPvOn: boolean | null = null;
    anim.push((t) => {
      pvState.kw = pvState.on ? pvState.kwp * (0.82 + 0.08 * Math.sin(t * 0.2)) : 0;
      if (lastPvOn !== pvState.on) {
        lastPvOn = pvState.on;
        mats.pvMat.color.setHex(pvState.on ? 0xffffff : 0x555a60);
      }
      const nextTxt = `☀ ${pvState.kwp.toFixed(0)} kWp · ${pvState.kw.toFixed(1)} kW`;
      if (nextTxt !== lastPvTxt) {
        lastPvTxt = nextTxt;
        pvLabel.el.textContent = nextTxt;
      }
    });

    const seen: THREE.Group[] = [];
    const addT = (g?: THREE.Object3D) => {
      if (g && seen.indexOf(g as THREE.Group) < 0 && g.userData.tag) seen.push(g as THREE.Group);
    };
    settlers.forEach(addT);
    stor.forEach(addT);
    ['D-1A', 'D-1B', 'TK-2', 'TK-303A', 'TK-303B', 'TK-801', 'TK-802'].forEach((k) => addT(registry[k]));

    const hws: { hm: THREE.MeshStandardMaterial; tg: THREE.Group; key: 'isoS' | 'isoT' }[] = [];
    const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
      const d = new V().subVectors(b, a);
      const l = d.length();
      const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 10), m);
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(UP, d.normalize());
      plant.add(o);
    };

    seen.forEach((tg) => {
      const q = new THREE.Box3().setFromObject(tg);
      const c = q.getCenter(new V());
      const sz = q.getSize(new V());
      const r = Math.max(sz.x, sz.z) / 2;
      const nm = tg.userData.tag as string;
      ISO.push({ tg, name: nm });

      const sides: ['S' | 'T', number, number, string][] = [
        ['S', -0.7, 0x7a4a1f, 'السحب'],
        ['T', 0.7, 0x1f8a45, 'التخزين'],
      ];
      sides.forEach(([kind, ang, colHex, arSide]) => {
        const dx = Math.sin(ang),
          dz = Math.cos(ang),
          pm = stdMat(colHex, { roughness: 0.48, metalness: 0.3 });
        tube(new V(c.x + dx * (r - 0.1), 0.55, c.z + dz * (r - 0.1)), new V(c.x + dx * (r + 1.3), 0.55, c.z + dz * (r + 1.3)), 0.1, pm);
        const vg = new THREE.Group();
        vg.position.set(c.x + dx * (r + 0.7), 0, c.z + dz * (r + 0.7));
        vg.add(makeCyl(0.16, 0.16, 0.3, mats.steelDark, 0, 0.55, 0, 12), makeCyl(0.04, 0.04, 0.5, mats.steelDark, 0, 0.9, 0, 8));
        const hm = stdMat(0x22cc55, { emissive: 0x22cc55, emissiveIntensity: 0.3, roughness: 0.4, metalness: 0.2 });
        const hw = placeMesh(new THREE.TorusGeometry(0.2, 0.03, 8, 16), hm, 0, 1.15, 0);
        hw.rotation.x = Math.PI / 2;
        vg.add(hw);
        plant.add(vg);
        const key: 'isoS' | 'isoT' = kind === 'S' ? 'isoS' : 'isoT';
        vg.userData.cabToggle = () => {
          tg.userData[key] = !tg.userData[key];
        };
        register(vg, `XV-${nm}-${kind}`, `صمام عزل ${arSide} — ${nm}`, 'ASSUMED', [
          ['الوظيفة', `عزل التانك ${nm} عن خط ${arSide}`],
          ['التشغيل', 'اضغط عليه للغلق/الفتح — أخضر مفتوح، أحمر مغلق'],
        ]);
        hws.push({ hm, tg, key });
      });

      const L = addLabel('', c.x, sz.y + 1.2, c.z, '', '', '#ffb3b3');
      L.dyn = () => {
        const a = !!tg.userData.isoS;
        const b = !!tg.userData.isoT;
        if (a || b) {
          const tx = `⛔ ${nm}${a ? ' · السحب معزول' : ''}${b ? ' · التخزين معزول' : ''}`;
          if (L.el.textContent !== tx) L.el.textContent = tx;
          return true;
        }
        return false;
      };
    });

    anim.push((t) => {
      hws.forEach((h) => {
        const cl = !!h.tg.userData[h.key];
        h.hm.color.setHex(cl ? 0xdd2222 : 0x22cc55);
        h.hm.emissive.setHex(cl ? 0xdd2222 : 0x22cc55);
        h.hm.emissiveIntensity = cl ? 0.4 + 0.4 * Math.sin(t * 5) : 0.25;
      });
    });
  }

  /* ---------- 13. PROCESS OVERLAY (HEATING / SEPARATION / DRAINS) ---------- */
  const procT: { g: THREE.Object3D; col: number; orig: THREE.Material[] | null; ms?: THREE.Mesh[] }[] = [];
  const procPipes: { mat: THREE.MeshStandardMaterial; pts: THREE.Points; hot: boolean; col: number; tr: boolean; op: number; em: number; ei: number }[] = [];
  const procLabs: Array<() => void> = [];

  {
    const procTarget = (tag: string, col: number, txtFn: () => string, lc: string) => {
      const g = registry[tag];
      if (!g) return;
      procT.push({ g, col, orig: null });
      const q = bb(g);
      const L = addLabel('', q.c.x, q.m + 1.3, q.c.z, '', '', lc);
      L.proc = true;
      procLabs.push(() => {
        L.el.textContent = txtFn();
      });
    };

    pipeGroup.children.forEach((g) => {
      let pts: THREE.Points | null = null;
      let mat: THREE.MeshStandardMaterial | null = null;
      g.children.forEach((o) => {
        if ((o as THREE.Points).isPoints) pts = o as THREE.Points;
        else if ((o as THREE.Mesh).isMesh && !mat) mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
      });
      if (!pts || !mat || !(mat as THREE.MeshStandardMaterial).emissive) return;
      const m = mat as THREE.MeshStandardMaterial;
      const c = m.color.getHex();
      const hot = c === 0xe08a1a || c === 0xc93030 || c === 0x3a8fd0;
      procPipes.push({ mat: m, pts, hot, col: c, tr: m.transparent, op: m.opacity, em: m.emissive.getHex(), ei: m.emissiveIntensity });
    });

    procTarget('E-1', 0xff5a00, () => `E-1 تسخين · زيت ساخن ${sim.hotIn.toFixed(0)}→${sim.hotOut.toFixed(0)} °C`, '#ffd9a8');
    procTarget('E-201', 0xff5a00, () => `E-201 تسخين · ${sim.e201.toFixed(0)} °C`, '#ffd9a8');
    procTarget('H-701A', 0xff3a00, () => 'H-701A سخان زيت ساخن · 2.9 MW · 200 °C', '#ffd9a8');
    procTarget('H-701B', 0xff3a00, () => 'H-701B سخان زيت ساخن · 2.9 MW · 200 °C', '#ffd9a8');
    procTarget('V-301', 0x00b8d9, () => `V-301 فصل · ${sim.vP.toFixed(2)} bar(a) · ${sim.vT.toFixed(0)} °C`, '#c6f3fb');
    settlers.forEach((tg) => procT.push({ g: tg, col: 0x00b8d9, orig: null }));
    procTarget('TK-901', 0x2f6bff, () => `TK-901 تصريف · ${sim.drain.toFixed(1)} طن/س (≈205 طن/يوم)`, '#cfe0ff');
    procTarget('E-2', 0x2f6bff, () => `E-2 مكثف · ${sim.cond.toFixed(0)} °C`, '#cfe0ff');
    if (settlers[0]) {
      const q = bb(settlers[0]);
      const L = addLabel('PS-02 · فصل الماء بالترسيب', q.c.x, q.m + 1.3, q.c.z, '', '', '#c6f3fb');
      L.proc = true;
    }

    let lastProcTick = -1;
    let wasProcOn = false;
    anim.push((t) => {
      if (procOn) {
        const k = 0.25 + 0.2 * Math.sin(t * 2.2);
        procT.forEach((P) => {
          if (P.orig && P.ms) {
            P.ms.forEach((o) => {
              (o.material as THREE.MeshStandardMaterial).emissiveIntensity = k;
            });
          }
        });
        hotParts.forEach((m) => {
          m.emissive.setHex(0xff3a00);
          m.emissiveIntensity = 0.25 + 0.25 * Math.sin(t * 2);
        });
        const tick2Hz = (t * 2) | 0;
        if (tick2Hz !== lastProcTick) {
          lastProcTick = tick2Hz;
          procLabs.forEach((f) => f());
        }
        wasProcOn = true;
      } else if (wasProcOn) {
        wasProcOn = false;
        hotParts.forEach((m) => {
          m.emissive.setHex(0);
          m.emissiveIntensity = 0;
        });
      }
    });
  }

  const setProcessOverlay = (on: boolean) => {
    procOn = on;
    procT.forEach((P) => {
      const ms: THREE.Mesh[] = [];
      P.g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) ms.push(o as THREE.Mesh);
      });
      if (on && !P.orig) {
        P.orig = ms.map((o) => {
          const m = o.material as THREE.MeshStandardMaterial;
          const cl = m.clone();
          cl.emissive = new THREE.Color(P.col);
          cl.emissiveIntensity = 0.3;
          o.material = cl;
          return m;
        });
        P.ms = ms;
      } else if (!on && P.orig && P.ms) {
        P.ms.forEach((o, i) => {
          (o.material as THREE.Material).dispose();
          o.material = P.orig![i];
        });
        P.orig = null;
      }
    });
    procPipes.forEach((r) => {
      const m = r.mat;
      if (on) {
        m.transparent = true;
        m.opacity = r.hot ? 1 : 0.1;
        m.depthWrite = r.hot;
        m.emissive.setHex(r.hot ? r.col : 0);
        m.emissiveIntensity = r.hot ? 0.6 : 0;
        (r.pts.material as THREE.PointsMaterial).opacity = r.hot ? 1 : 0.04;
      } else {
        m.transparent = r.tr;
        m.opacity = r.op;
        m.depthWrite = true;
        m.emissive.setHex(r.em);
        m.emissiveIntensity = r.ei;
        (r.pts.material as THREE.PointsMaterial).opacity = 1;
      }
    });
    if (on) procLabs.forEach((f) => f());
  };

  /* ---------- 14. ANIMATION & LEVEL SIMULATION HELPERS ---------- */
  const setLevel = (tg: THREE.Group, v: number) => {
    const hh = Math.max(0.05, tg.userData.h * v);
    tg.userData.oil.scale.y = hh;
    if (tg.userData.oilSurf) tg.userData.oilSurf.position.y = (tg.userData.y0 || 0) + hh + 0.03;
  };

  const updateSimulation = (t: number, dt: number, sp: number, flowEnabled: boolean) => {
    elapsedClock = t;
    sim.hotIn = 200 + Math.sin(t * 0.3) * 1.6;
    sim.hotOut = 170 + Math.sin(t * 0.4 + 1) * 2.2;
    sim.duty = 4.14 * (0.96 + 0.04 * Math.sin(t * 0.25));
    sim.vP = 0.7 + Math.sin(t * 0.35) * 0.02;
    sim.vT = 90 + Math.sin(t * 0.2) * 1.5;
    sim.vL = 60 + Math.sin(t * 0.5) * 4;
    sim.cond = 52 + Math.sin(t * 0.3 + 2);
    sim.drain = 8.5 + Math.sin(t * 0.6) * 0.6;
    sim.e201 = 71 + Math.sin(t * 0.22) * 1.5;

    // Gentle continuous ripple drift for realistic water & crude oil surfaces
    tex.waterNormal.offset.set((t * 0.018 * sp) % 1, (t * 0.012 * sp) % 1);

    // Update flow particles along pre-baked line segments (O(1) arithmetic, zero allocations)
    const showFlow = flowEnabled && mainOn;
    for (let f = 0; f < flows.length; f++) {
      const F = flows[f];
      const active = showFlow && !F.muted;
      F.pts.visible = active;
      if (!active) continue;
      const segs = F.segs;
      const segCount = segs.length;
      if (segCount === 0) continue;
      const phase = F.off + t * 0.045 * sp * F.v;
      for (let i = 0; i < F.n; i++) {
        const u = (i / F.n + phase) % 1;
        let seg = segs[segCount - 1];
        for (let s = 0; s < segCount; s++) {
          if (u <= segs[s].u1) {
            seg = segs[s];
            break;
          }
        }
        const span = seg.u1 - seg.u0;
        const localT = span > 1e-6 ? (u - seg.u0) / span : 0;
        F.pos[i * 3] = seg.ax + seg.dx * localT;
        F.pos[i * 3 + 1] = seg.ay + seg.dy * localT;
        F.pos[i * 3 + 2] = seg.az + seg.dz * localT;
      }
      (F.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Run registered animations
    const scaledDt = dt * sp;
    for (let i = 0; i < anim.length; i++) {
      anim[i](t, scaledDt);
    }

    // Plumes
    for (let pi = 0; pi < plumes.length; pi++) {
      const P = plumes[pi];
      for (let i = 0; i < P.n; i++) {
        P.life[i] += dt * 0.14;
        if (P.life[i] > 1) P.life[i] -= 1;
        const l = P.life[i];
        P.pos[i * 3] = P.x + Math.sin(P.seed + i * 1.7) * P.spread * l + l * 1.5;
        P.pos[i * 3 + 1] = P.y + l * P.rise * 2;
        P.pos[i * 3 + 2] = P.z + Math.cos(P.seed + i * 2.3) * P.spread * l;
      }
      (P.p.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Tank levels
    settlers.forEach((tg, i) => {
      const ph = (t / 22 + i / 4) % 1;
      const v = ph < 0.34 ? 0.18 + (ph / 0.34) * 0.77 : ph < 0.66 ? 0.95 : 0.95 - ((ph - 0.66) / 0.34) * 0.77;
      if (!(tg.userData.isoS || tg.userData.isoT)) setLevel(tg, v);
    });
    const v301 = registry['V-301'] as THREE.Group;
    if (v301) setLevel(v301, 0.6 + Math.sin(t * 0.5) * 0.04);
    stor.forEach((tg, i) => {
      const ph = (t / 40 + i * 0.5) % 1;
      if (!(tg.userData.isoS || tg.userData.isoT)) setLevel(tg, 0.2 + ph * 0.7);
    });
    blenders.forEach((tg, i) => {
      const ph = (t / 28 + i * 0.5) % 1;
      const v = 0.22 + (ph < 0.5 ? ph * 1.3 : (1 - ph) * 1.3);
      if (!(tg.userData.isoS || tg.userData.isoT)) setLevel(tg, v);
    });
  };

  const getInsideBlendTarget = (camPos: THREE.Vector3) => {
    const cx0 = camPos.x - PIT_X,
      cz0 = camPos.z - PIT_Z;
    if (camPos.y < -0.3 && cx0 > -6.0 && cx0 < 6.0 && cz0 > -4.0 && cz0 < 8.5) return 1;
    if (camPos.y > 0.2 && camPos.y < 4.0 && camPos.x > -53.5 && camPos.x < -41.5 && Math.abs(camPos.z - BLD_CZ) < 4.6) return 1;
    return 0;
  };

  return {
    plant,
    fenceGroup,
    greenGroup,
    zonesGroup,
    pipeGroup,
    pickables,
    registry,
    labels,
    shells,
    flows,
    anim,
    settlers,
    stor,
    v301: registry['V-301'] as THREE.Group,
    pitLights,
    yardLights,
    cabs,
    sim,
    setMainPower,
    setMccPower,
    setCabinetsOpen: (on) => cabs.forEach((c) => (c.tgt = on ? -1.95 : 0)),
    setProcessOverlay,
    setFirePumps,
    igniteZone,
    raiseAlarm,
    triggerSprayTest,
    silenceSiren,
    resetFire,
    toggleTankIso: (idx, kind) => {
      const item = ISO[idx];
      if (!item) return;
      if (kind === 'S') item.tg.userData.isoS = !item.tg.userData.isoS;
      else item.tg.userData.isoT = !item.tg.userData.isoT;
    },
    openAllIsoValves: () => {
      ISO.forEach((item) => {
        item.tg.userData.isoS = false;
        item.tg.userData.isoT = false;
      });
    },
    setPvEnabled: (on) => {
      pvState.on = on;
    },
    setProductLoadingPoint: (mode) => setProductLoadingPoint(mode),
    getProductLoadingPoint: () => productMode,
    focusUnloadingOperation: () => focusUnloadingOperation(),
    focusProductOperation: () => focusProductOperation(),
    setPitEmptyView: (empty: boolean) => {
      const pitObj = registry['T-101'];
      if (pitObj) {
        const liq = pitObj.getObjectByName('T101_PIT_LIQUIDS');
        if (liq) liq.visible = !empty;
      }
      tk901LiquidObjs.forEach((o) => {
        o.visible = !(empty && activeCutaway === 'tk901');
      });
      ct801LiquidObjs.forEach((o) => {
        o.visible = !(empty && activeCutaway === 'ct801');
      });
      const v3 = registry['V-301'] as THREE.Group | undefined;
      if (v3) {
        const hideV3Liq = empty && activeCutaway === 'v301';
        if (v3.userData.oil) (v3.userData.oil as THREE.Object3D).visible = !hideV3Liq;
        if (v3.userData.oilSurf) (v3.userData.oilSurf as THREE.Object3D).visible = !hideV3Liq;
      }
      settlers.forEach((tg) => {
        const hideSetLiq = empty && activeCutaway === 'settlers';
        if (tg.userData.oil) (tg.userData.oil as THREE.Object3D).visible = !hideSetLiq;
        if (tg.userData.oilSurf) (tg.userData.oilSurf as THREE.Object3D).visible = !hideSetLiq;
      });
      blenders.forEach((tg) => {
        const hideBlLiq = empty && activeCutaway === 'blenders';
        if (tg.userData.oil) (tg.userData.oil as THREE.Object3D).visible = !hideBlLiq;
        if (tg.userData.oilSurf) (tg.userData.oilSurf as THREE.Object3D).visible = !hideBlLiq;
      });
      d302StackObjs.forEach((tg) => {
        const hideDLiq = empty && activeCutaway === 'd302';
        if (tg.userData.oil) (tg.userData.oil as THREE.Object3D).visible = !hideDLiq;
        if (tg.userData.oilSurf) (tg.userData.oilSurf as THREE.Object3D).visible = !hideDLiq;
      });
      storageTanks.forEach((tg) => {
        const hideStLiq = empty && activeCutaway === 'storage';
        if (tg.userData.oil) (tg.userData.oil as THREE.Object3D).visible = !hideStLiq;
        if (tg.userData.oilSurf) (tg.userData.oilSurf as THREE.Object3D).visible = !hideStLiq;
      });
    },
    setCutawayUnit: (unit: CutawayUnitId | null) => {
      activeCutaway = unit;
      pitCutawayOn = unit === 't101';

      pitCutawayObjs.forEach((o) => {
        o.visible = unit !== 't101';
      });
      tk901CutawayObjs.forEach((o) => {
        o.visible = unit !== 'tk901';
      });
      ct801CutawayObjs.forEach((o) => {
        o.visible = unit !== 'ct801';
      });
      mccCutawayObjs.forEach((o) => {
        o.visible = unit !== 'mcc';
      });

      hxUnits.forEach((hx) => {
        const sh = hx.userData.cutawayShells as THREE.Object3D[] | undefined;
        if (sh) sh.forEach((m) => (m.visible = unit !== 'exchangers'));
      });
      heaterUnits.forEach((ht) => {
        const sh = ht.userData.cutawayShells as THREE.Object3D[] | undefined;
        if (sh) sh.forEach((m) => (m.visible = unit !== 'heaters'));
      });

      const v3 = registry['V-301'] as THREE.Group | undefined;
      if (v3 && v3.userData.shellMat) {
        const sm = v3.userData.shellMat as THREE.MeshStandardMaterial;
        const onV3 = unit === 'v301';
        sm.transparent = onV3;
        sm.opacity = onV3 ? 0.14 : 1;
        sm.depthWrite = !onV3;
        sm.needsUpdate = true;
      }
      if (v301CutawayLight) {
        v301CutawayLight.visible = unit === 'v301';
      }

      settlers.forEach((tg) => {
        const sm = tg.userData.shellMat as THREE.MeshStandardMaterial | undefined;
        if (sm) {
          const onSet = unit === 'settlers';
          sm.transparent = onSet;
          sm.opacity = onSet ? 0.15 : 1;
          sm.depthWrite = !onSet;
          sm.needsUpdate = true;
        }
      });

      blenders.forEach((tg) => {
        const sm = tg.userData.shellMat as THREE.MeshStandardMaterial | undefined;
        if (sm) {
          const onBl = unit === 'blenders';
          sm.transparent = onBl;
          sm.opacity = onBl ? 0.15 : 1;
          sm.depthWrite = !onBl;
          sm.needsUpdate = true;
        }
      });

      d302StackObjs.forEach((tg) => {
        const sm = tg.userData.shellMat as THREE.MeshStandardMaterial | undefined;
        const onD = unit === 'd302';
        if (sm) {
          sm.transparent = onD;
          sm.opacity = onD ? 0.16 : 1;
          sm.depthWrite = !onD;
          sm.needsUpdate = true;
        }
        if (tg.userData.looseCover) {
          (tg.userData.looseCover as THREE.Object3D).visible = !onD;
        }
      });

      storageTanks.forEach((tg) => {
        const sm = tg.userData.shellMat as THREE.MeshStandardMaterial | undefined;
        if (sm) {
          const onSt = unit === 'storage';
          sm.transparent = onSt;
          sm.opacity = onSt ? 0.15 : 1;
          sm.depthWrite = !onSt;
          sm.needsUpdate = true;
        }
      });

      if (unit === 'mcc') {
        cabs.forEach((c) => (c.tgt = -1.95));
        mccOpenedByCutaway = true;
      } else if (mccOpenedByCutaway) {
        cabs.forEach((c) => (c.tgt = 0));
        mccOpenedByCutaway = false;
      }
    },
    setPitCutaway: (on: boolean) => {
      pitCutawayOn = on;
      activeCutaway = on ? 't101' : activeCutaway === 't101' ? null : activeCutaway;
      pitCutawayObjs.forEach((o) => {
        o.visible = !on;
      });
    },
    getSnapshot: () => ({
      mainOn,
      cabs: cabs.map((c) => ({
        idx: c.idx,
        tag: c.tag,
        load: c.load,
        on: c.on,
        warn: c.warn,
        open: c.tgt !== 0,
      })),
      fire: {
        alarm: FIRE.alarm,
        zone: FIRE.zone,
        zoneName: FIRE.zoneName,
        pumps: FIRE.pumps,
        state: FIRE.state,
        silenced: FIRE.silenced,
        level: FIRE.level,
        press: FIRE.press,
        zones: ZONES_DATA.map((z, index) => ({
          index,
          ar: z.ar,
          en: z.en,
          mcc: z.mcc,
          on: z.fire.on,
          spray: z.spray,
        })),
      },
      iso: ISO.map((q, index) => ({
        index,
        name: q.name,
        isoS: !!q.tg.userData.isoS,
        isoT: !!q.tg.userData.isoT,
      })),
      pv: { ...pvState },
      sim: { ...sim },
    }),
    updateSimulation,
    getInsideBlendTarget,
    getProcessOn: () => procOn,
    getMainOn: () => mainOn,
  };
}
