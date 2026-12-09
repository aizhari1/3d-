import * as THREE from 'three';
import type { ProceduralTextureBank } from './textures';

export interface MaterialBank {
  steel: THREE.MeshPhysicalMaterial;
  steelSS: THREE.MeshPhysicalMaterial;
  steelDark: THREE.MeshStandardMaterial;
  yellow: THREE.MeshPhysicalMaterial;
  safetyY: THREE.MeshPhysicalMaterial;
  blueMotor: THREE.MeshPhysicalMaterial;
  greyBox: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  pitConcrete: THREE.MeshStandardMaterial;
  slab: THREE.MeshStandardMaterial;
  ground: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  palmBark: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  leafCard: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  shrubCard: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  oilDark: THREE.MeshPhysicalMaterial;
  waterClear: THREE.MeshPhysicalMaterial;
  fireRed: THREE.MeshPhysicalMaterial;
  kilnBrick: THREE.MeshStandardMaterial;
  insulationAlum: THREE.MeshPhysicalMaterial;
  rubberTire: THREE.MeshStandardMaterial;
  pvMat: THREE.MeshPhysicalMaterial;
}

export function createMaterialBank(tex: ProceduralTextureBank, _isSoftwareGl: boolean): MaterialBank {
  const steel = new THREE.MeshPhysicalMaterial({
    color: 0xd0d8df,
    map: tex.brushedMetalColor,
    bumpMap: tex.brushedMetalBump,
    bumpScale: 0.015,
    roughnessMap: tex.brushedMetalRough,
    metalness: 0.52,
    roughness: 0.24,
    clearcoat: 0.25,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
    envMapIntensity: 0.72,
  });

  const steelSS = new THREE.MeshPhysicalMaterial({
    color: 0xeaf0f5,
    map: tex.brushedMetalColor,
    bumpMap: tex.brushedMetalBump,
    bumpScale: 0.01,
    roughnessMap: tex.brushedMetalRough,
    metalness: 0.62,
    roughness: 0.16,
    anisotropy: 0.85,
    clearcoat: 0.4,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.82,
  });

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x626b75,
    bumpMap: tex.brushedMetalBump,
    bumpScale: 0.02,
    metalness: 0.42,
    roughness: 0.36,
    envMapIntensity: 0.6,
  });

  const yellow = new THREE.MeshPhysicalMaterial({
    color: 0xf2b50a,
    roughness: 0.24,
    metalness: 0.15,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.6,
  });

  const safetyY = new THREE.MeshPhysicalMaterial({
    color: 0xffc107,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.6,
  });

  const blueMotor = new THREE.MeshPhysicalMaterial({
    color: 0x165396,
    bumpMap: tex.brushedMetalBump,
    bumpScale: 0.008,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
    envMapIntensity: 0.65,
  });

  const greyBox = new THREE.MeshStandardMaterial({
    color: 0x959fa8,
    roughness: 0.34,
    metalness: 0.25,
    envMapIntensity: 0.55,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.concreteColor,
    bumpMap: tex.concreteBump,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  const pitConcrete = new THREE.MeshStandardMaterial({
    color: 0xe6e0d6,
    map: tex.pitConcreteColor,
    bumpMap: tex.pitConcreteBump,
    bumpScale: 0.06,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.35,
  });

  const slab = new THREE.MeshStandardMaterial({
    color: 0xe2dacd,
    map: tex.concreteColor,
    bumpMap: tex.concreteBump,
    bumpScale: 0.035,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  const ground = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.desertColor,
    bumpMap: tex.desertBump,
    bumpScale: 0.08,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });

  const bark = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.barkColor,
    bumpMap: tex.barkBump,
    bumpScale: 0.05,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0,
  });

  const palmBark = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.palmBarkColor,
    bumpMap: tex.palmBarkBump,
    bumpScale: 0.07,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0,
  });

  const leaf = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.leafColor,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0,
  });

  const leafCard = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.leafClusterColor,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.66,
    metalness: 0.0,
    envMapIntensity: 0,
  });

  const palmFrond = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.palmFrondColor,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.56,
    metalness: 0.02,
    envMapIntensity: 0,
  });

  const shrubCard = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.shrubClusterColor,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0.0,
    envMapIntensity: 0,
  });

  const soil = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.soilColor,
    bumpMap: tex.soilBump,
    bumpScale: 0.04,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xd6ecfa,
    metalness: 0.08,
    roughness: 0.06,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });

  const oilDark = new THREE.MeshPhysicalMaterial({
    color: 0x26180a,
    normalMap: tex.waterNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 0.5,
  });

  const waterClear = new THREE.MeshPhysicalMaterial({
    color: 0x216b82,
    normalMap: tex.waterNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.06,
    metalness: 0.04,
    ior: 1.333,
    reflectivity: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 0.55,
  });

  const fireRed = new THREE.MeshPhysicalMaterial({
    color: 0xc22222,
    roughness: 0.24,
    metalness: 0.18,
    clearcoat: 0.6,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.6,
  });

  const kilnBrick = new THREE.MeshStandardMaterial({
    color: 0x873c29,
    bumpMap: tex.masonryBump,
    bumpScale: 0.04,
    roughness: 0.78,
    metalness: 0.1,
    envMapIntensity: 0.3,
  });

  const insulationAlum = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8ee,
    map: tex.brushedMetalColor,
    bumpMap: tex.brushedMetalBump,
    bumpScale: 0.012,
    roughnessMap: tex.brushedMetalRough,
    metalness: 0.58,
    roughness: 0.2,
    anisotropy: 0.72,
    clearcoat: 0.3,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.78,
  });

  const rubberTire = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    bumpMap: tex.asphaltBump,
    bumpScale: 0.018,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.25,
  });

  const pvMat = new THREE.MeshPhysicalMaterial({
    map: tex.pvCell,
    roughness: 0.16,
    metalness: 0.38,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.58,
  });

  return {
    steel,
    steelSS,
    steelDark,
    yellow,
    safetyY,
    blueMotor,
    greyBox,
    concrete,
    pitConcrete,
    slab,
    ground,
    bark,
    palmBark,
    leaf,
    leafCard,
    palmFrond,
    shrubCard,
    soil,
    glass,
    oilDark,
    waterClear,
    fireRed,
    kilnBrick,
    insulationAlum,
    rubberTire,
    pvMat,
  };
}

export function stdMat(color: number, opts?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.38,
    metalness: 0.18,
    envMapIntensity: 0.55,
    ...opts,
  });
}
