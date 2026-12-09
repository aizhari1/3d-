import type * as THREE from 'three';

export type EquipmentStatus = 'HOLD' | 'CLOSED' | 'FIN' | 'ASSUMED';
export type LightingMode = 'day' | 'sunset' | 'night';
export type QualityMode = 'standard' | 'high' | 'ultra';
export type ProductLoadingPoint = 'front' | 'tanks';

export interface EquipmentInfo {
  tag: string;
  name: string;
  status: EquipmentStatus;
  rows: [string, string][];
  note?: string;
  canEnter?: boolean;
  enterLabel?: string;
}

export interface CameraViewPreset {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
  hotspotIndex?: number;
}

export interface Hotspot360 {
  id: string;
  label: string;
  pos: [number, number, number];
  yawDeg: number;
  pitchDeg: number;
  set: 'pit' | 'mcc';
}

export interface LabelEntry {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  key: string;
  sec: boolean;
  far?: boolean;
  proc?: boolean;
  dyn?: () => boolean;
}

export interface SimTelemetry {
  hotIn: number;
  hotOut: number;
  duty: number;
  vP: number;
  vT: number;
  vL: number;
  cond: number;
  drain: number;
  e201: number;
}

export interface MccCabinetState {
  idx: number;
  tag: string;
  title: string;
  load: string;
  on: boolean;
  warn: boolean;
  tgt: number;
  door: THREE.Group;
}

export interface FireZoneSnapshot {
  index: number;
  ar: string;
  en: string;
  mcc: number;
  on: boolean;
  spray: boolean;
}

export interface TankIsoSnapshot {
  index: number;
  name: string;
  isoS: boolean;
  isoT: boolean;
}

export interface ControlSnapshot {
  mainOn: boolean;
  cabs: { idx: number; tag: string; load: string; on: boolean; warn: boolean; open: boolean }[];
  fire: {
    alarm: boolean;
    zone: number;
    zoneName: string;
    pumps: boolean;
    state: string;
    silenced: boolean;
    level: number;
    press: number;
    zones: FireZoneSnapshot[];
  };
  iso: TankIsoSnapshot[];
  pv: {
    on: boolean;
    n: number;
    kwp: number;
    kw: number;
  };
  sim: SimTelemetry;
}

export interface PlantController {
  setAutoRotate: (on: boolean) => void;
  setFlowEnabled: (on: boolean) => void;
  setXRay: (on: boolean) => void;
  setShowAllLabels: (on: boolean) => void;
  setShowZones: (on: boolean) => void;
  setShowFence: (on: boolean) => void;
  setShowGreen: (on: boolean) => void;
  setProcessOverlay: (on: boolean) => void;
  setCabinetsOpen: (on: boolean) => void;
  setSpeed: (speed: number) => void;
  setLightingMode: (mode: LightingMode) => void;
  setQualityMode: (mode: QualityMode) => void;
  selectView: (viewId: string) => void;
  enter360: (hotspotIndex: number) => void;
  exit360: (resetView?: boolean) => void;
  enterSelectedInside: () => void;
  clearSelection: () => void;
  // Electrical / Fire / Isolation / PV actions
  setMainPower: (on: boolean) => void;
  setMccPower: (idx: number, on: boolean) => void;
  setFirePumps: (on: boolean) => void;
  igniteZone: (idx: number) => void;
  triggerAlarmTest: () => void;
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
  focusPitSlope: () => void;
  focusPitPart: (part: 'cutaway' | 'slope' | 'weir' | 'cocks' | 'pumproom') => void;
  focusCutawayUnit: (unit: CutawayUnitId, partIndex?: number) => void;
  exitCutaway: () => void;
  getSnapshot: () => ControlSnapshot;
}

export type CutawayUnitId =
  | 't101'
  | 'tk901'
  | 'v301'
  | 'exchangers'
  | 'heaters'
  | 'ct801'
  | 'settlers'
  | 'blenders'
  | 'd302'
  | 'storage'
  | 'mcc';
