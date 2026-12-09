export type ArrivalPattern = 'sludge_water_first' | 'uniform' | 'oil_first';
export type P102Mode = 'auto_lit107' | 'manual' | 'off';
export type P103Mode = 'auto_lsll103' | 'manual' | 'off';
export type WpCock = 'a' | 'b' | 'c';
export type P101Target = 'skip' | 'recycle';

export interface T101Setup {
  numTankers: number;
  tankerLoadT: number;
  changeoverMin: number;
  unloadingRateSet: number;
  downcomersInService: 1 | 2;
  waterInFeedPct: number;
  emulsifiedSharePct: number;
  sludgeInFeedPct: number;
  arrivalPattern: ArrivalPattern;
  d50Um: number;
  sigmaG: number;
  holdSopWp102b: boolean;
  pitTempC: number;
  visc50Cst: number;
  oilDensity: number;
  p102FlowSet: number;
  p101FlowSet: number;
  p103FlowSet: number;
}

export interface Droplet {
  xFrac: number; // 0.08..0.92 across C1 width
  el: number; // current elevation (m)
  dUm: number; // diameter in microns
  vtMps: number; // terminal settling velocity m/s
}

export interface T101State {
  setup: T101Setup;
  simTimeSec: number;
  running: boolean;
  speedSecPerSec: number; // sim seconds per real second (e.g. 60 = 1 min/s)

  // Operator controls
  tankerValveOpen: boolean;
  p102Mode: P102Mode;
  p102ManualOn: boolean;
  p102Active: boolean;
  p102Cock: WpCock;
  p101On: boolean;
  p101Target: P101Target;
  p103Mode: P103Mode;
  p103ManualOn: boolean;
  p103Active: boolean;
  uLinkOpen: boolean;

  // Batch progress
  currentTanker: number; // 1..numTankers
  tankerDischargedM3: number;
  tankerTotalM3: number;
  changeoverRemainSec: number;
  waitingSop: boolean;
  allTankersDone: boolean;
  tankerStatus: 'unloading' | 'changeover' | 'waiting_sop' | 'valve_closed' | 'completed';
  actualUnloadRateM3h: number;
  downcomerCapM3h: number;

  // Compartment C1 volumes (m3)
  c1SludgeM3: number;
  c1WaterM3: number;
  c1OilM3: number; // dry oil + emulsified water + suspended free water
  c1EmulWaterM3: number;
  c1SuspWaterM3: number;

  // Compartment C2 volumes (m3)
  c2SettledWaterM3: number;
  c2OilM3: number; // dry oil + emulsified water + suspended free water
  c2EmulWaterM3: number;
  c2SuspWaterM3: number;

  // Derived elevations & telemetry
  c1SludgeTopEl: number;
  c1InterfaceEl: number;
  c1LevelEl: number;
  c1OilThickness: number;
  c1WaterInOilPct: number;

  c2LevelEl: number;
  c2WaterEmulPct: number;
  c2WaterSuspPct: number;
  c2WaterTotalOilPct: number;
  c2TotalWaterInclBottomPct: number;
  c2AboveLsllM3: number;

  // C1 separation metrics
  oilViscCp: number;
  deltaRho: number;
  weirFlowM3h: number;
  surfaceLoadingMh: number;
  lah101Alarm: boolean;

  // Cock phase reads
  cockPhase: Record<WpCock, 'air' | 'oil' | 'water' | 'sludge'>;

  // Visual droplets
  droplets: Droplet[];
}

export const T101_CONSTS = {
  GRADE_EL: 0.0,
  LAH_101_EL: -0.35,
  WEIR_CREST_EL: -1.9,
  WP_102C_EL: -2.3,
  WP_102B_EL: -2.6,
  WP_102A_EL: -2.9,
  LSLL_103_EL: -3.1,
  C1_FLOOR_HIGH_EL: -3.19,
  C1_FLOOR_LOW_EL: -3.35,
  SUMP_BOTTOM_EL: -4.63,
  C2_FLOOR_EL: -3.3,
  A_C1: 42.15, // m² effective C1 surface area
  A_C2: 22.0, // m² effective C2 surface area
  SUMP_CAP_M3: 4.9, // volume between EL -4.63 and C1 sloped floor (~-3.27)
};

export const DEFAULT_T101_SETUP: T101Setup = {
  numTankers: 3,
  tankerLoadT: 50,
  changeoverMin: 15,
  unloadingRateSet: 75,
  downcomersInService: 2,
  waterInFeedPct: 50,
  emulsifiedSharePct: 30,
  sludgeInFeedPct: 5,
  arrivalPattern: 'sludge_water_first',
  d50Um: 3000,
  sigmaG: 2.5,
  holdSopWp102b: true,
  pitTempC: 25,
  visc50Cst: 103,
  oilDensity: 866,
  p102FlowSet: 40,
  p101FlowSet: 40,
  p103FlowSet: 35,
};

// Map C1 total liquid/sludge/water volume (from SUMP_BOTTOM_EL -4.63 upward) -> Elevation (m)
export function c1VolumeToEl(volM3: number): number {
  const v = Math.max(0, volM3);
  const { SUMP_BOTTOM_EL, C1_FLOOR_LOW_EL, C1_FLOOR_HIGH_EL, A_C1, SUMP_CAP_M3 } = T101_CONSTS;
  const floorAvg = (C1_FLOOR_LOW_EL + C1_FLOOR_HIGH_EL) * 0.5; // -3.27
  if (v <= SUMP_CAP_M3) {
    // Sump trapezoid/prism below floorAvg
    const frac = Math.pow(v / SUMP_CAP_M3, 0.72);
    return SUMP_BOTTOM_EL + frac * (floorAvg - SUMP_BOTTOM_EL);
  }
  return floorAvg + (v - SUMP_CAP_M3) / A_C1;
}

export function elToC1Volume(el: number): number {
  const { SUMP_BOTTOM_EL, C1_FLOOR_LOW_EL, C1_FLOOR_HIGH_EL, A_C1, SUMP_CAP_M3 } = T101_CONSTS;
  const floorAvg = (C1_FLOOR_LOW_EL + C1_FLOOR_HIGH_EL) * 0.5;
  if (el <= SUMP_BOTTOM_EL) return 0;
  if (el <= floorAvg) {
    const frac = (el - SUMP_BOTTOM_EL) / (floorAvg - SUMP_BOTTOM_EL);
    return SUMP_CAP_M3 * Math.pow(frac, 1 / 0.72);
  }
  return SUMP_CAP_M3 + (el - floorAvg) * A_C1;
}

function calcFeedDensity(setup: T101Setup): number {
  const w = Math.max(0, Math.min(95, setup.waterInFeedPct)) / 100;
  const s = Math.max(0, Math.min(30, setup.sludgeInFeedPct)) / 100;
  const o = Math.max(0.01, 1 - w - s);
  return o * (setup.oilDensity / 1000) + w * 1.0 + s * 1.38;
}

function calcOilViscosityCp(tempC: number, visc50Cst: number, oilDensity: number): number {
  const mu50 = Math.max(2, visc50Cst) * (oilDensity / 1000);
  // ASTM / Andrade exponential temperature relationship tuned to 103 cSt @ 50°C -> ~424 cP @ 25°C
  const invT = 1 / (tempC + 273.15) - 1 / (50 + 273.15);
  return Math.max(2, mu50 * Math.exp(6100 * invT));
}

function stokesVelocityMps(dUm: number, deltaRho: number, viscCp: number): number {
  const dM = dUm * 1e-6;
  const muPas = viscCp * 1e-3;
  return (9.81 * Math.max(10, deltaRho) * dM * dM) / (18 * Math.max(0.001, muPas));
}

function sampleDroplets(setup: T101Setup, c1InterfaceEl: number, c1LevelEl: number, viscCp: number, deltaRho: number, count = 34): Droplet[] {
  const drops: Droplet[] = [];
  const thick = Math.max(0.05, c1LevelEl - c1InterfaceEl);
  for (let i = 0; i < count; i++) {
    // Deterministic spread across log-normal range
    const z = ((i % 7) - 3) * 0.48;
    const dUm = Math.max(120, Math.min(12000, setup.d50Um * Math.exp(z * Math.log(Math.max(1.05, setup.sigmaG)))));
    drops.push({
      xFrac: 0.1 + ((i * 37) % 83) / 100,
      el: c1InterfaceEl + (((i * 23) % 95) / 100) * thick,
      dUm,
      vtMps: stokesVelocityMps(dUm, deltaRho, viscCp),
    });
  }
  return drops;
}

export function createInitialT101State(setup: T101Setup = DEFAULT_T101_SETUP): T101State {
  const s = { ...setup };
  const feedRho = calcFeedDensity(s);
  const tankerTotalM3 = s.tankerLoadT / feedRho;
  const viscCp = calcOilViscosityCp(s.pitTempC, s.visc50Cst, s.oilDensity);
  const deltaRho = Math.max(10, 1000 - s.oilDensity);

  // Start with a realistic empty/minimal heel or ready-to-run initial pit (EL -3.10 in C2 heel, clean sump heel in C1)
  const initSludge = 0.4;
  const initWater = 0.6;
  const initOil = 2.0;
  const initEmul = initOil * (s.waterInFeedPct / 100) * (s.emulsifiedSharePct / 100) * 0.5;

  const state: T101State = {
    setup: s,
    simTimeSec: 0,
    running: true,
    speedSecPerSec: 60, // 1 min / s default

    tankerValveOpen: true,
    p102Mode: 'auto_lit107',
    p102ManualOn: false,
    p102Active: false,
    p102Cock: 'a',
    p101On: false,
    p101Target: 'skip',
    p103Mode: 'auto_lsll103',
    p103ManualOn: false,
    p103Active: false,
    uLinkOpen: false,

    currentTanker: 1,
    tankerDischargedM3: 0,
    tankerTotalM3,
    changeoverRemainSec: 0,
    waitingSop: false,
    allTankersDone: false,
    tankerStatus: 'unloading',
    actualUnloadRateM3h: s.unloadingRateSet,
    downcomerCapM3h: s.downcomersInService === 2 ? 195 : 97.5,

    c1SludgeM3: initSludge,
    c1WaterM3: initWater,
    c1OilM3: initOil,
    c1EmulWaterM3: initEmul,
    c1SuspWaterM3: 0.05,

    c2SettledWaterM3: 0,
    c2OilM3: 4.4, // EL -3.10 heel at LSLL-103
    c2EmulWaterM3: 1.1,
    c2SuspWaterM3: 0,

    c1SludgeTopEl: -4.1,
    c1InterfaceEl: -3.5,
    c1LevelEl: -3.15,
    c1OilThickness: 0.35,
    c1WaterInOilPct: 25,

    c2LevelEl: T101_CONSTS.LSLL_103_EL,
    c2WaterEmulPct: 25,
    c2WaterSuspPct: 0,
    c2WaterTotalOilPct: 25,
    c2TotalWaterInclBottomPct: 25,
    c2AboveLsllM3: 0,

    oilViscCp: viscCp,
    deltaRho,
    weirFlowM3h: 0,
    surfaceLoadingMh: 0,
    lah101Alarm: false,

    cockPhase: { a: 'air', b: 'air', c: 'air' },
    droplets: sampleDroplets(s, -3.5, -3.15, viscCp, deltaRho, 32),
  };

  recomputeDerived(state);
  return state;
}

function getCockPhase(cockEl: number, s: T101State): 'air' | 'oil' | 'water' | 'sludge' {
  if (cockEl > s.c1LevelEl) return 'air';
  if (cockEl > s.c1InterfaceEl) return 'oil';
  if (cockEl > s.c1SludgeTopEl) return 'water';
  return 'sludge';
}

export function recomputeDerived(st: T101State) {
  const { A_C1, A_C2, C2_FLOOR_EL, LSLL_103_EL, LAH_101_EL, WP_102A_EL, WP_102B_EL, WP_102C_EL } = T101_CONSTS;
  const setup = st.setup;

  st.oilViscCp = calcOilViscosityCp(setup.pitTempC, setup.visc50Cst, setup.oilDensity);
  st.deltaRho = Math.max(10, 1000 - setup.oilDensity);
  st.downcomerCapM3h = setup.downcomersInService === 2 ? 195 : 97.5;

  const feedRho = calcFeedDensity(setup);
  st.tankerTotalM3 = setup.tankerLoadT / feedRho;

  st.c1SludgeTopEl = c1VolumeToEl(st.c1SludgeM3);
  st.c1InterfaceEl = c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3);
  st.c1LevelEl = c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3 + st.c1OilM3);
  st.c1OilThickness = Math.max(0, st.c1LevelEl - st.c1InterfaceEl);

  const c1TotalWaterInOil = Math.min(st.c1OilM3, st.c1EmulWaterM3 + st.c1SuspWaterM3);
  st.c1WaterInOilPct = st.c1OilM3 > 1e-4 ? (c1TotalWaterInOil / st.c1OilM3) * 100 : 0;

  const c2TotVol = st.c2SettledWaterM3 + st.c2OilM3;
  st.c2LevelEl = C2_FLOOR_EL + c2TotVol / A_C2;
  const lsllVol = (LSLL_103_EL - C2_FLOOR_EL) * A_C2;
  st.c2AboveLsllM3 = Math.max(0, c2TotVol - lsllVol);

  st.c2WaterEmulPct = st.c2OilM3 > 1e-4 ? (st.c2EmulWaterM3 / st.c2OilM3) * 100 : 0;
  st.c2WaterSuspPct = st.c2OilM3 > 1e-4 ? (st.c2SuspWaterM3 / st.c2OilM3) * 100 : 0;
  st.c2WaterTotalOilPct = st.c2WaterEmulPct + st.c2WaterSuspPct;
  st.c2TotalWaterInclBottomPct =
    c2TotVol > 1e-4 ? ((st.c2EmulWaterM3 + st.c2SuspWaterM3 + st.c2SettledWaterM3) / c2TotVol) * 100 : 0;

  st.lah101Alarm = st.c1LevelEl >= LAH_101_EL || st.c2LevelEl >= LAH_101_EL;
  st.surfaceLoadingMh = st.actualUnloadRateM3h / A_C1;

  st.cockPhase = {
    a: getCockPhase(WP_102A_EL, st),
    b: getCockPhase(WP_102B_EL, st),
    c: getCockPhase(WP_102C_EL, st),
  };
}

function feedSplitAtFrac(setup: T101Setup, f: number): { oilFrac: number; emulFrac: number; freeWaterFrac: number; sludgeFrac: number } {
  const sBase = Math.max(0, Math.min(35, setup.sludgeInFeedPct)) / 100;
  const wBase = Math.max(0, Math.min(95, setup.waterInFeedPct)) / 100;
  const emulShare = Math.max(0, Math.min(100, setup.emulsifiedSharePct)) / 100;
  const oBase = Math.max(0.01, 1 - sBase - wBase);

  let wMult = 1;
  let sMult = 1;
  if (setup.arrivalPattern === 'sludge_water_first') {
    // Early half of tanker carries higher sludge & free water slug (bottom settling in road tanker!)
    sMult = f < 0.35 ? 2.1 : f < 0.65 ? 0.6 : 0.2;
    wMult = f < 0.45 ? 1.38 : 0.69;
  } else if (setup.arrivalPattern === 'oil_first') {
    sMult = f > 0.65 ? 2.1 : 0.4;
    wMult = f > 0.55 ? 1.38 : 0.69;
  }

  const s = Math.min(0.45, sBase * sMult);
  const w = Math.min(0.9, wBase * wMult);
  const o = Math.max(0.05, 1 - s - w);
  const norm = s + w + o;
  const sN = s / norm;
  const wN = w / norm;
  const oN = o / norm;

  const emulW = wN * emulShare;
  const freeW = wN * (1 - emulShare);
  // Emulsified water sits dispersed in the oil phase
  return {
    oilFrac: oN + emulW,
    emulFrac: emulW,
    freeWaterFrac: freeW,
    sludgeFrac: sN,
  };
}

export function stepT101State(st: T101State, simDtSec: number) {
  if (simDtSec <= 0) return;

  // Sub-step to keep Euler integration rock-solid even at +10 min or +1 h jumps
  const maxStep = 4.0;
  const steps = Math.max(1, Math.ceil(simDtSec / maxStep));
  const dt = simDtSec / steps;

  const { A_C1, A_C2, WEIR_CREST_EL, WP_102A_EL, WP_102B_EL, WP_102C_EL, LSLL_103_EL, C2_FLOOR_EL, LAH_101_EL } = T101_CONSTS;
  const setup = st.setup;

  for (let iter = 0; iter < steps; iter++) {
    st.simTimeSec += dt;
    st.oilViscCp = calcOilViscosityCp(setup.pitTempC, setup.visc50Cst, setup.oilDensity);
    st.deltaRho = Math.max(10, 1000 - setup.oilDensity);
    st.downcomerCapM3h = setup.downcomersInService === 2 ? 195 : 97.5;
    const feedRho = calcFeedDensity(setup);
    st.tankerTotalM3 = setup.tankerLoadT / feedRho;

    // 1. Evaluate SOP hold & changeover state
    const wp102bPhase = getCockPhase(WP_102B_EL, st);
    const sopClear = !setup.holdSopWp102b || wp102bPhase === 'oil' || wp102bPhase === 'air' || st.c1WaterM3 < 2.0;

    let unloadM3h = 0;
    if (st.allTankersDone) {
      st.tankerStatus = 'completed';
      st.waitingSop = false;
    } else if (st.changeoverRemainSec > 0) {
      st.changeoverRemainSec = Math.max(0, st.changeoverRemainSec - dt);
      st.tankerStatus = 'changeover';
      st.waitingSop = false;
    } else if (!sopClear && st.tankerDischargedM3 < 0.01) {
      st.waitingSop = true;
      st.tankerStatus = 'waiting_sop';
    } else if (!st.tankerValveOpen) {
      st.waitingSop = false;
      st.tankerStatus = 'valve_closed';
    } else if (st.c1LevelEl >= LAH_101_EL) {
      // High level interlock stops tanker feed
      st.waitingSop = false;
      st.tankerStatus = 'valve_closed';
    } else {
      st.waitingSop = false;
      st.tankerStatus = 'unloading';
      unloadM3h = Math.min(setup.unloadingRateSet, st.downcomerCapM3h);
      const maxWant = st.tankerTotalM3 - st.tankerDischargedM3;
      const dVol = Math.min(maxWant, (unloadM3h * dt) / 3600);
      const frac = st.tankerTotalM3 > 0 ? (st.tankerDischargedM3 + dVol * 0.5) / st.tankerTotalM3 : 0.5;
      const sp = feedSplitAtFrac(setup, frac);

      st.tankerDischargedM3 += dVol;
      st.c1SludgeM3 += dVol * sp.sludgeFrac;
      // Free water initially enters oil/settling zone as suspended free-water droplets!
      st.c1OilM3 += dVol * (sp.oilFrac + sp.freeWaterFrac);
      st.c1EmulWaterM3 += dVol * sp.emulFrac;
      st.c1SuspWaterM3 += dVol * sp.freeWaterFrac;

      if (st.tankerDischargedM3 >= st.tankerTotalM3 - 1e-4) {
        if (st.currentTanker < setup.numTankers) {
          st.currentTanker += 1;
          st.tankerDischargedM3 = 0;
          st.changeoverRemainSec = setup.changeoverMin * 60;
        } else {
          st.tankerDischargedM3 = st.tankerTotalM3;
          st.allTankersDone = true;
        }
      }
    }
    st.actualUnloadRateM3h = unloadM3h;

    // 2. Stokes' law settling of suspended free water inside C1 oil layer -> Settled free water
    const oilThick = Math.max(0.06, c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3 + st.c1OilM3) - c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3));
    const v50 = stokesVelocityMps(setup.d50Um, st.deltaRho, st.oilViscCp);
    // Effective residence / settling decay rate (1/s)
    const kSettle = Math.min(0.25, (v50 / oilThick) * 1.15);
    const settledVol = Math.min(st.c1SuspWaterM3, st.c1SuspWaterM3 * (1 - Math.exp(-kSettle * dt)));
    st.c1SuspWaterM3 -= settledVol;
    st.c1OilM3 = Math.max(0, st.c1OilM3 - settledVol);
    st.c1WaterM3 += settledVol;

    // 3. Weir overflow from C1 -> C2 when C1 level > -1.90 m
    st.c1LevelEl = c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3 + st.c1OilM3);
    let weirM3h = 0;
    if (st.c1LevelEl > WEIR_CREST_EL && st.c1OilM3 > 0.01) {
      const headM = st.c1LevelEl - WEIR_CREST_EL;
      // Francis rectangular weir (effective crest length ~3.8 m) capped smoothly by available excess above crest
      weirM3h = Math.min(180, 1.84 * 3.8 * Math.pow(headM, 1.5) * 3600);
      const excessAboveCrest = Math.max(0, (st.c1LevelEl - WEIR_CREST_EL) * A_C1);
      const dWeir = Math.min(excessAboveCrest, st.c1OilM3, (weirM3h * dt) / 3600);
      if (dWeir > 0 && st.c1OilM3 > 1e-5) {
        const emulR = st.c1EmulWaterM3 / st.c1OilM3;
        const suspR = st.c1SuspWaterM3 / st.c1OilM3;
        st.c1OilM3 -= dWeir;
        st.c1EmulWaterM3 = Math.max(0, st.c1EmulWaterM3 - dWeir * emulR);
        st.c1SuspWaterM3 = Math.max(0, st.c1SuspWaterM3 - dWeir * suspR);

        st.c2OilM3 += dWeir;
        st.c2EmulWaterM3 += dWeir * emulR;
        st.c2SuspWaterM3 += dWeir * suspR;
      }
      weirM3h = (dWeir / dt) * 3600;
    }
    st.weirFlowM3h = weirM3h;

    // Settle suspended free water that carried over into C2
    if (st.c2SuspWaterM3 > 1e-5) {
      const c2Thick = Math.max(0.08, st.c2OilM3 / A_C2);
      const kC2 = Math.min(0.2, (v50 / c2Thick) * 1.1);
      const c2Set = Math.min(st.c2SuspWaterM3, st.c2SuspWaterM3 * (1 - Math.exp(-kC2 * dt)));
      st.c2SuspWaterM3 -= c2Set;
      st.c2OilM3 = Math.max(0, st.c2OilM3 - c2Set);
      st.c2SettledWaterM3 += c2Set;
    }

    // 4. Optional U-link HV-115/116 LC equalization (normally locked closed)
    if (st.uLinkOpen) {
      const c1El = c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3 + st.c1OilM3);
      const c2El = C2_FLOOR_EL + (st.c2SettledWaterM3 + st.c2OilM3) / A_C2;
      const dh = c1El - c2El;
      if (Math.abs(dh) > 0.005) {
        const qLink = Math.sign(dh) * Math.min(90, Math.sqrt(Math.abs(dh)) * 65);
        const dv = (qLink * dt) / 3600;
        if (dv > 0 && st.c1WaterM3 > dv) {
          st.c1WaterM3 -= dv;
          st.c2SettledWaterM3 += dv;
        } else if (dv < 0 && st.c2SettledWaterM3 > -dv) {
          st.c2SettledWaterM3 += dv;
          st.c1WaterM3 -= dv;
        }
      }
    }

    // 5. P-102 Water Draw-Off Pump (through selected WP-102a / b / c cock)
    const cockEl = st.p102Cock === 'a' ? WP_102A_EL : st.p102Cock === 'b' ? WP_102B_EL : WP_102C_EL;
    const ifEl = c1VolumeToEl(st.c1SludgeM3 + st.c1WaterM3);
    if (st.p102Mode === 'auto_lit107') {
      // LIT-107 turns P-102 ON when interface > cockEl + 0.16 m, OFF when interface <= cockEl + 0.01 m
      if (ifEl >= cockEl + 0.16) st.p102Active = true;
      else if (ifEl <= cockEl + 0.01) st.p102Active = false;
    } else if (st.p102Mode === 'manual') {
      st.p102Active = st.p102ManualOn;
    } else {
      st.p102Active = false;
    }

    if (st.p102Active) {
      const dDraw = (setup.p102FlowSet * dt) / 3600;
      const waterAboveCock = Math.max(0, elToC1Volume(ifEl) - elToC1Volume(Math.max(cockEl, c1VolumeToEl(st.c1SludgeM3))));
      if (waterAboveCock > 0.001) {
        st.c1WaterM3 = Math.max(0, st.c1WaterM3 - Math.min(dDraw, waterAboveCock, st.c1WaterM3));
      } else if (st.p102Mode === 'manual' && st.c1LevelEl > cockEl && st.c1OilM3 > 0.05) {
        // Manual over-pumping below interface pulls oil into water line!
        const pull = Math.min(dDraw * 0.4, st.c1OilM3);
        const emR = st.c1EmulWaterM3 / Math.max(1e-4, st.c1OilM3);
        st.c1OilM3 -= pull;
        st.c1EmulWaterM3 = Math.max(0, st.c1EmulWaterM3 - pull * emR);
      }
    }

    // 6. P-101 Sludge / Bottom Pump -> Sludge Skip
    if (st.p101On && st.c1SludgeM3 > 0.01) {
      const dSludge = Math.min(st.c1SludgeM3, (setup.p101FlowSet * dt) / 3600);
      st.c1SludgeM3 -= dSludge;
      if (st.c1SludgeM3 <= 0.01) {
        st.c1SludgeM3 = 0;
        st.p101On = false;
      }
    }

    // 7. P-103 Oil Transfer Pump (C2 -> PS-02 Heated Settling Tanks, interlocked on LSLL-103 -3.10 m)
    const c2ElNow = C2_FLOOR_EL + (st.c2SettledWaterM3 + st.c2OilM3) / A_C2;
    if (st.p103Mode === 'auto_lsll103') {
      if (c2ElNow >= LSLL_103_EL + 0.22) st.p103Active = true;
      else if (c2ElNow <= LSLL_103_EL + 0.01) st.p103Active = false;
    } else if (st.p103Mode === 'manual') {
      st.p103Active = st.p103ManualOn && c2ElNow > LSLL_103_EL;
    } else {
      st.p103Active = false;
    }

    if (st.p103Active && c2ElNow > LSLL_103_EL) {
      const aboveLsll = Math.max(0, (c2ElNow - LSLL_103_EL) * A_C2);
      const dPump = Math.min(aboveLsll, st.c2OilM3, (setup.p103FlowSet * dt) / 3600);
      if (dPump > 0 && st.c2OilM3 > 1e-4) {
        const emR = st.c2EmulWaterM3 / st.c2OilM3;
        const suR = st.c2SuspWaterM3 / st.c2OilM3;
        st.c2OilM3 -= dPump;
        st.c2EmulWaterM3 = Math.max(0, st.c2EmulWaterM3 - dPump * emR);
        st.c2SuspWaterM3 = Math.max(0, st.c2SuspWaterM3 - dPump * suR);
      }
    }
  }

  recomputeDerived(st);

  // Advance visual droplet settling in C1 oil layer
  const topEl = st.c1LevelEl - 0.03;
  const botEl = st.c1InterfaceEl + 0.02;
  const hasDrops = st.c1SuspWaterM3 > 0.02 && topEl > botEl;
  for (let i = 0; i < st.droplets.length; i++) {
    const dr = st.droplets[i];
    dr.vtMps = stokesVelocityMps(dr.dUm, st.deltaRho, st.oilViscCp);
    if (!hasDrops) continue;
    dr.el -= dr.vtMps * simDtSec;
    if (dr.el < botEl || dr.el > topEl) {
      dr.el = topEl - (Math.random() * 0.25 * (topEl - botEl));
    }
  }
}

export function formatSimClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
