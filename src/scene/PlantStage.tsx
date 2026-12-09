import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { createMaterialBank } from './materials';
import { buildSeveroPlant, type BuiltPlant } from './plantBuilder';
import { getCutawayUnit } from './cutawayData';
import { CAMERA_VIEWS, HOTSPOTS_360 } from './plantData';
import { createProceduralTextures } from './textures';
import type { CutawayUnitId, EquipmentInfo, LightingMode, PlantController, QualityMode } from './types';

interface PlantStageProps {
  onReady: (controller: PlantController) => void;
  onSelectEquipment: (info: EquipmentInfo | null) => void;
  on360Change: (state: { active: boolean; set: 'pit' | 'mcc'; hotspotIndex: number }) => void;
  onViewChange?: (viewId: string) => void;
  onAutoRotateChange?: (rotating: boolean) => void;
  onPitEmptyChange?: (empty: boolean) => void;
  onPitCutawayChange?: (on: boolean) => void;
  onCutawayChange?: (state: { unit: CutawayUnitId | null; partIndex: number }) => void;
  onQualityChange?: (quality: QualityMode) => void;
}

const LIGHTING_PRESETS: Record<
  LightingMode,
  {
    skyTop: number;
    skyMid: number;
    skyBot: number;
    fog: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    sunColor: number;
    sunInt: number;
    sunPos: [number, number, number];
    fillInt: number;
    exp: number;
    cloudOp: number;
    cloudTint: number;
    yardInt: number;
    bulbInt: number;
  }
> = {
  day: {
    skyTop: 0x3f85cf,
    skyMid: 0xd4e7f7,
    skyBot: 0xd8c6a2,
    fog: 0xcbe0f2,
    hemiSky: 0xeef6ff,
    hemiGround: 0xc8af86,
    hemiInt: 1.35,
    sunColor: 0xfff6e5,
    sunInt: 3.05,
    sunPos: [85, 125, 55],
    fillInt: 1.12,
    exp: 1.26,
    cloudOp: 0.88,
    cloudTint: 0xffffff,
    yardInt: 0,
    bulbInt: 0.25,
  },
  sunset: {
    skyTop: 0x264b7c,
    skyMid: 0xe69868,
    skyBot: 0xb8734d,
    fog: 0xdc9d75,
    hemiSky: 0xf6be96,
    hemiGround: 0x735640,
    hemiInt: 1.15,
    sunColor: 0xffa666,
    sunInt: 2.9,
    sunPos: [-130, 34, 45],
    fillInt: 0.88,
    exp: 1.22,
    cloudOp: 0.82,
    cloudTint: 0xffccb0,
    yardInt: 0.75,
    bulbInt: 1.1,
  },
  night: {
    skyTop: 0x070d1a,
    skyMid: 0x132036,
    skyBot: 0x1a1e26,
    fog: 0x111b2c,
    hemiSky: 0x4b6c99,
    hemiGround: 0x22201b,
    hemiInt: 0.65,
    sunColor: 0xaacbff,
    sunInt: 0.9,
    sunPos: [60, 110, -50],
    fillInt: 0.4,
    exp: 1.28,
    cloudOp: 0.16,
    cloudTint: 0x4b5c78,
    yardInt: 3.8,
    bulbInt: 2.2,
  },
};

export default function PlantStage({
  onReady,
  onSelectEquipment,
  on360Change,
  onViewChange,
  onAutoRotateChange,
  onPitEmptyChange,
  onPitCutawayChange,
  onCutawayChange,
  onQualityChange,
}: PlantStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({ onReady, onSelectEquipment, on360Change, onViewChange, onAutoRotateChange, onPitEmptyChange, onPitCutawayChange, onCutawayChange, onQualityChange });
  callbacksRef.current = { onReady, onSelectEquipment, on360Change, onViewChange, onAutoRotateChange, onPitEmptyChange, onPitCutawayChange, onCutawayChange, onQualityChange };

  useEffect(() => {
    const container = containerRef.current;
    const labelsRoot = labelsRef.current;
    if (!container || !labelsRoot) return;

    // 1. Software WebGL detection (cost scaling only — identical scene content)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isSoftwareGl ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.outline = 'none';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcbe0f2);
    scene.fog = new THREE.Fog(0xcbe0f2, 220, 820);

    const camera = new THREE.PerspectiveCamera(40, (container.clientWidth || 1) / (container.clientHeight || 1), 1.2, 1250);
    camera.position.set(...CAMERA_VIEWS[0].pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_VIEWS[0].target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 6;
    controls.maxDistance = 760;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.55;

    // 2. Soft Diffuse-Blurred Ambient Fill PMREM (sun-free, no mirror reflections or glare; prevents dark PBR metals)
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const skyEnvCache = new Map<LightingMode, THREE.WebGLRenderTarget>();
    const bakeSoftAmbientEnv = (mode: LightingMode) => {
      const cached = skyEnvCache.get(mode);
      if (cached) return cached;
      const p = LIGHTING_PRESETS[mode];
      const envScene = new THREE.Scene();
      const envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          t: { value: new THREE.Color(p.hemiSky) },
          m: { value: new THREE.Color(p.skyMid) },
          b: { value: new THREE.Color(p.hemiGround) },
          boost: { value: mode === 'night' ? 1.0 : 1.18 },
        },
        vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `
          uniform vec3 t,m,b;
          uniform float boost;
          varying vec3 p;
          void main(){
            float h = p.y;
            vec3 c = h > 0. ? mix(m, t, pow(h, .6)) : mix(m, b, pow(-h, .5));
            gl_FragColor = vec4(c * boost, 1.);
          }
        `,
      });
      const envDome = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 12), envMat);
      envScene.add(envDome);
      const rt = pmrem.fromScene(envScene, 0.22);
      envDome.geometry.dispose();
      envMat.dispose();
      skyEnvCache.set(mode, rt);
      return rt;
    };
    scene.environment = bakeSoftAmbientEnv('day').texture;

    // 3. Clean Matte Sky Dome Gradient (no solar glare halo)
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        t: { value: new THREE.Color(LIGHTING_PRESETS.day.skyTop) },
        m: { value: new THREE.Color(LIGHTING_PRESETS.day.skyMid) },
        b: { value: new THREE.Color(LIGHTING_PRESETS.day.skyBot) },
      },
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
        uniform vec3 t,m,b;
        varying vec3 p;
        void main(){
          float h = p.y;
          vec3 c = h > 0. ? mix(m, t, pow(h, .55)) : mix(m, b, pow(-h, .45));
          gl_FragColor = vec4(c, 1.);
        }
      `,
    });
    const skyMain = new THREE.Mesh(new THREE.SphereGeometry(820, 32, 16), skyMat);
    skyMain.renderOrder = -10;
    scene.add(skyMain);

    const cloudMats: THREE.SpriteMaterial[] = [];
    {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const x = c.getContext('2d')!;
      for (let i = 0; i < 22; i++) {
        const cx = 40 + Math.random() * 176,
          cy = 44 + Math.random() * 44,
          r = 18 + Math.random() * 30;
        const g = x.createRadialGradient(cx, cy, 2, cx, cy, r);
        g.addColorStop(0, 'rgba(255,255,255,.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 256, 128);
      }
      const ct = new THREE.CanvasTexture(c);
      ct.colorSpace = THREE.SRGBColorSpace;
      for (let k = 0; k < 22; k++) {
        const m = new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: 0.88 });
        cloudMats.push(m);
        const sp = new THREE.Sprite(m);
        const an = Math.random() * Math.PI * 2,
          rad = 450 + Math.random() * 350,
          w = 240 + Math.random() * 260;
        sp.scale.set(w, w * 0.42, 1);
        sp.position.set(Math.cos(an) * rad, 130 + Math.random() * 190, Math.sin(an) * rad);
        sp.renderOrder = -9;
        scene.add(sp);
      }
    }

    // 4. 3-Point Warm/Cool Lighting Rig
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0xc8af86, 1.35);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e5, 2.95);
    sun.position.set(85, 125, 55);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -105;
    sc.right = 105;
    sc.top = 75;
    sc.bottom = -75;
    sc.near = 8;
    sc.far = 340;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    sun.target.position.set(4, 0, 0);
    scene.add(sun, sun.target);

    const fill = new THREE.DirectionalLight(0xd4e2f7, 1.05);
    fill.position.set(-45, 50, -35);
    scene.add(fill);

    // 5. Build Procedural Textures, Materials, and Complete Plant
    const tex = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const mats = createMaterialBank(tex, isSoftwareGl);
    const built: BuiltPlant = buildSeveroPlant(scene, camera, mats, tex, labelsRoot);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 5b. HDR Post-Processing Pipeline (GTAO Ambient Occlusion + ACES Output, zero bloom glare)
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    const composerRT = new THREE.WebGLRenderTarget(initW, initH, {
      type: THREE.HalfFloatType,
      samples: isSoftwareGl ? 0 : 4,
    });
    const composer = new EffectComposer(renderer, composerRT);
    const renderPass = new RenderPass(scene, camera);
    const gtaoPass = new GTAOPass(scene, camera, initW, initH);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.22;
    gtaoPass.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.1, scale: 1.0, samples: 8 });
    gtaoPass.updatePdMaterial({ lumaPhi: 8, depthPhi: 3, normalPhi: 3, radius: 3, rings: 2, samples: 6 });
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(gtaoPass);
    composer.addPass(outputPass);

    // Interactive state refs (zero React re-render disruption)
    let flowEnabled = true;
    let showAllLabels = false;
    let showZones = true;
    let speed = 1;
    let inK = 0;
    let lightMode: LightingMode = 'day';
    let qualityMode: QualityMode = isSoftwareGl ? 'standard' : 'ultra';
    let useComposer = qualityMode === 'ultra';

    const applyQualityPreset = (mode: QualityMode) => {
      qualityMode = mode;
      const dpr = window.devicePixelRatio || 1;
      const pr = mode === 'standard' ? 1 : mode === 'high' ? Math.min(dpr, 1.35) : Math.min(dpr, 1.65);
      renderer.setPixelRatio(pr);
      composer.setPixelRatio(pr);

      const shadowSize = mode === 'standard' ? 1024 : mode === 'high' ? 2048 : 3072;
      if (sun.shadow.mapSize.x !== shadowSize) {
        sun.shadow.mapSize.set(shadowSize, shadowSize);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }

      useComposer = mode === 'ultra';
      gtaoPass.enabled = mode === 'ultra';
      callbacksRef.current.onQualityChange?.(mode);
    };
    applyQualityPreset(qualityMode);

    // Camera transition state
    let tween: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number } | null = null;
    const goTo = (p: [number, number, number], t: [number, number, number]) => {
      tween = {
        p0: camera.position.clone(),
        t0: controls.target.clone(),
        p1: new THREE.Vector3(p[0], p[1], p[2]),
        t1: new THREE.Vector3(t[0], t[1], t[2]),
        k: 0,
      };
    };

    // Selection & X-Ray
    let selectedObj: THREE.Object3D | null = null;
    let helper: THREE.BoxHelper | null = null;
    const setShellsTransparent = (on: boolean) => {
      built.shells.forEach((m) => {
        m.transparent = on;
        m.opacity = on ? 0.16 : 1;
        m.depthWrite = !on;
        m.needsUpdate = true;
      });
    };

    const clearSelection = () => {
      selectedObj = null;
      if (helper) {
        scene.remove(helper);
        helper.dispose();
        helper = null;
      }
      built.labels.forEach((l) => l.el.classList.remove('on'));
      setShellsTransparent(false);
      callbacksRef.current.onSelectEquipment(null);
    };

    // 360° Interior Look-Around
    let in360 = false;
    let yaw = 0;
    let pit = 0;
    let lastLookPtr: [number, number] | null = null;
    let autoRotateEnabled = !isSoftwareGl;

    const setLook = () => {
      const cp = Math.cos(pit);
      camera.lookAt(camera.position.x + Math.sin(yaw) * cp, camera.position.y + Math.sin(pit), camera.position.z - Math.cos(yaw) * cp);
    };

    const syncAutoRotate = (on: boolean) => {
      autoRotateEnabled = on && !isSoftwareGl;
      controls.autoRotate = autoRotateEnabled && !in360;
      callbacksRef.current.onAutoRotateChange?.(autoRotateEnabled);
    };

    const enter360 = (idx: number) => {
      const h = HOTSPOTS_360[idx] || HOTSPOTS_360[0];
      in360 = true;
      tween = null;
      controls.enabled = false;
      controls.autoRotate = false;
      camera.near = 0.15;
      camera.far = 950;
      camera.fov = 72;
      camera.updateProjectionMatrix();
      camera.position.set(h.pos[0], h.pos[1], h.pos[2]);
      yaw = (h.yawDeg * Math.PI) / 180;
      pit = (h.pitchDeg * Math.PI) / 180;
      setLook();
      if (h.id === 'pit_slope') {
        built.setPitEmptyView(true);
        callbacksRef.current.onPitEmptyChange?.(true);
        syncAutoRotate(false);
      }
      callbacksRef.current.on360Change({ active: true, set: h.set, hotspotIndex: idx });
    };

    const exit360 = (resetView = true) => {
      if (!in360) return;
      in360 = false;
      controls.enabled = true;
      controls.autoRotate = autoRotateEnabled;
      built.setPitEmptyView(false);
      callbacksRef.current.onPitEmptyChange?.(false);
      camera.near = 1.2;
      camera.far = 1250;
      camera.fov = 40;
      camera.updateProjectionMatrix();
      const d = new THREE.Vector3();
      camera.getWorldDirection(d);
      controls.target.copy(camera.position).addScaledVector(d, 3);
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minDistance = 6;
      if (resetView) {
        const v = CAMERA_VIEWS[0]; // Overview
        goTo(v.pos, v.target);
        callbacksRef.current.onViewChange?.(v.id);
      }
      callbacksRef.current.on360Change({ active: false, set: 'pit', hotspotIndex: 0 });
    };

    const enterInside = (g: THREE.Object3D) => {
      const wp = new THREE.Vector3();
      g.getWorldPosition(wp);
      controls.autoRotate = false;
      controls.maxPolarAngle = Math.PI * 0.92;
      controls.minDistance = 1.5;

      if (g.userData.isTank) {
        setShellsTransparent(true);
        const y0 = (g.userData.y0 as number) || 2;
        const h = (g.userData.h as number) || 6;
        const r = (g.userData.r as number) || 2.8;
        goTo([wp.x + r * 0.08, wp.y + y0 + h * 0.65, wp.z + r * 0.08], [wp.x, wp.y + y0 + h * 0.2, wp.z]);
      } else if (g.userData.isPit) {
        enter360(11);
      } else if (g.userData.isControlRoom) {
        enter360(4);
      }
    };

    const focusOn = (g: THREE.Object3D) => {
      const b = new THREE.Box3().setFromObject(g);
      const c = b.getCenter(new THREE.Vector3());
      const s = b.getSize(new THREE.Vector3());
      const dist = Math.max(s.x, s.y, s.z) * 1.9 + 14;
      const dir = camera.position.clone().sub(c);
      dir.y = Math.max(dir.y, dist * 0.3);
      dir.normalize();
      tween = {
        p0: camera.position.clone(),
        t0: controls.target.clone(),
        p1: c.clone().add(dir.multiplyScalar(dist)),
        t1: c,
        k: 0,
      };
    };

    const selectObject = (g: THREE.Object3D) => {
      if (in360 && (g.userData.isPit || g.userData.isControlRoom)) return;
      if (typeof g.userData.hotspotIndex === 'number') {
        enter360(g.userData.hotspotIndex as number);
        return;
      }
      if (g.userData.cabToggle) {
        (g.userData.cabToggle as () => void)();
      }
      clearSelection();
      selectedObj = g;
      helper = new THREE.BoxHelper(g, 0xffb020);
      scene.add(helper);
      built.labels.forEach((l) => {
        if (l.key === g.userData.tag) l.el.classList.add('on');
      });

      const reg = g.userData.reg as EquipmentInfo | undefined;
      if (reg) {
        const canEnter = Boolean(g.userData.isTank || g.userData.isPit || g.userData.isControlRoom);
        const enterLabel = g.userData.isPit
          ? 'دخول الحفرة — عرض 360°'
          : g.userData.isControlRoom
          ? 'دخول غرفة التحكم — عرض 360°'
          : 'دخول داخل الخزان';
        callbacksRef.current.onSelectEquipment({ ...reg, canEnter, enterLabel });
      }

      if (g.userData.isPit || g.userData.isTank || g.userData.isControlRoom) {
        enterInside(g);
        return;
      }
      if (!in360) focusOn(g);
    };

    // Raycasting & Pointer events
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let ptrDown: { x: number; y: number } | null = null;

    const onControlsStart = () => {
      tween = null;
      if (autoRotateEnabled) syncAutoRotate(false);
    };
    controls.addEventListener('start', onControlsStart);

    const onPointerDown = (e: PointerEvent) => {
      ptrDown = { x: e.clientX, y: e.clientY };
      lastLookPtr = [e.clientX, e.clientY];
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!in360 || !lastLookPtr || !e.buttons) return;
      if (autoRotateEnabled) syncAutoRotate(false);
      const k = (0.0045 * camera.fov) / 72;
      yaw -= (e.clientX - lastLookPtr[0]) * k;
      pit = Math.max(-1.45, Math.min(1.45, pit + (e.clientY - lastLookPtr[1]) * k));
      lastLookPtr = [e.clientX, e.clientY];
      setLook();
    };

    const onPointerUp = (e: PointerEvent) => {
      lastLookPtr = null;
      if (!ptrDown) return;
      const moved = Math.hypot(e.clientX - ptrDown.x, e.clientY - ptrDown.y);
      ptrDown = null;
      if (moved >= 5) return;

      const rc = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rc.left) / rc.width) * 2 - 1;
      mouse.y = -((e.clientY - rc.top) / rc.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(built.pickables, true);
      for (let i = 0; i < hits.length; i++) {
        let o: THREE.Object3D | null = hits[i].object;
        if ((o as THREE.Points).isPoints) continue;
        while (o && !(o.userData && o.userData.tag)) o = o.parent;
        if (o) {
          selectObject(o);
          return;
        }
      }
      clearSelection();
    };

    const onWheel = (e: WheelEvent) => {
      if (!in360) return;
      e.preventDefault();
      camera.fov = Math.max(28, Math.min(95, camera.fov + e.deltaY * 0.04));
      camera.updateProjectionMatrix();
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    // Resize handling
    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    // Lighting mode transition
    const applyLightingPreset = (mode: LightingMode) => {
      lightMode = mode;
      const p = LIGHTING_PRESETS[mode];
      skyMat.uniforms.t.value.setHex(p.skyTop);
      skyMat.uniforms.m.value.setHex(p.skyMid);
      skyMat.uniforms.b.value.setHex(p.skyBot);
      (scene.background as THREE.Color).setHex(p.fog);
      if (scene.fog) scene.fog.color.setHex(p.fog);
      scene.environment = bakeSoftAmbientEnv(mode).texture;
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      sun.color.setHex(p.sunColor);
      sun.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
      renderer.toneMappingExposure = p.exp;
      cloudMats.forEach((cm) => {
        cm.color.setHex(p.cloudTint);
        cm.opacity = p.cloudOp;
      });
      built.yardLights.forEach((yl) => {
        yl.l.intensity = p.yardInt;
        yl.bulb.emissiveIntensity = p.bulbInt;
      });
    };

    // Expose controller to React HUD
    const controller: PlantController = {
      setAutoRotate: (on) => {
        syncAutoRotate(on);
      },
      setFlowEnabled: (on) => {
        flowEnabled = on;
      },
      setXRay: (on) => {
        setShellsTransparent(on);
      },
      setShowAllLabels: (on) => {
        showAllLabels = on;
      },
      setShowZones: (on) => {
        showZones = on;
        built.zonesGroup.visible = on;
      },
      setShowFence: (on) => {
        built.fenceGroup.visible = on;
      },
      setShowGreen: (on) => {
        built.greenGroup.visible = on;
      },
      setProcessOverlay: (on) => {
        built.setProcessOverlay(on);
      },
      setCabinetsOpen: (on) => {
        built.setCabinetsOpen(on);
      },
      setSpeed: (s) => {
        speed = s;
      },
      setLightingMode: (m) => {
        applyLightingPreset(m);
      },
      setQualityMode: (q) => {
        applyQualityPreset(q);
      },
      selectView: (viewId) => {
        const v = CAMERA_VIEWS.find((item) => item.id === viewId);
        if (!v) return;
        if (typeof v.hotspotIndex === 'number') {
          enter360(v.hotspotIndex);
          return;
        }
        if (in360) exit360(false);
        built.setCutawayUnit(null);
        built.setPitEmptyView(false);
        callbacksRef.current.onPitCutawayChange?.(false);
        callbacksRef.current.onPitEmptyChange?.(false);
        callbacksRef.current.onCutawayChange?.({ unit: null, partIndex: 0 });
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minDistance = 6;
        goTo(v.pos, v.target);
        syncAutoRotate(false);
      },
      enter360,
      exit360,
      enterSelectedInside: () => {
        if (selectedObj) enterInside(selectedObj);
      },
      clearSelection,
      setMainPower: built.setMainPower,
      setMccPower: built.setMccPower,
      setFirePumps: built.setFirePumps,
      igniteZone: built.igniteZone,
      triggerAlarmTest: () => built.raiseAlarm(0, true),
      triggerSprayTest: built.triggerSprayTest,
      silenceSiren: built.silenceSiren,
      resetFire: built.resetFire,
      toggleTankIso: built.toggleTankIso,
      openAllIsoValves: built.openAllIsoValves,
      setPvEnabled: built.setPvEnabled,
      setProductLoadingPoint: built.setProductLoadingPoint,
      getProductLoadingPoint: built.getProductLoadingPoint,
      focusUnloadingOperation: () => {
        if (in360) exit360(false);
        built.setCutawayUnit(null);
        callbacksRef.current.onPitCutawayChange?.(false);
        callbacksRef.current.onCutawayChange?.({ unit: null, partIndex: 0 });
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minDistance = 6;
        controls.autoRotate = false;
        built.focusUnloadingOperation();
        goTo([-56.0, 9.8, 16.0], [-48.0, 0.5, 6.2]);
      },
      focusProductOperation: () => {
        if (in360) exit360(false);
        built.setCutawayUnit(null);
        callbacksRef.current.onPitCutawayChange?.(false);
        callbacksRef.current.onCutawayChange?.({ unit: null, partIndex: 0 });
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minDistance = 6;
        controls.autoRotate = false;
        built.focusProductOperation();
        if (built.getProductLoadingPoint() === 'front') {
          goTo([17.5, 8.6, -26.5], [17.5, 2.2, -15.5]);
        } else {
          goTo([26.5, 8.6, -26.5], [26.5, 2.2, -15.5]);
        }
      },
      setPitEmptyView: (empty) => {
        built.setPitEmptyView(empty);
        callbacksRef.current.onPitEmptyChange?.(empty);
      },
      setPitCutaway: (on) => {
        if (on) {
          controller.focusCutawayUnit('t101', 0);
        } else {
          controller.exitCutaway();
        }
      },
      focusPitSlope: () => {
        controller.focusCutawayUnit('t101', 0);
      },
      focusPitPart: (part) => {
        const map: Record<'cutaway' | 'slope' | 'weir' | 'cocks' | 'pumproom', number> = {
          cutaway: 0,
          slope: 1,
          weir: 2,
          cocks: 3,
          pumproom: 4,
        };
        controller.focusCutawayUnit('t101', map[part] ?? 0);
      },
      focusCutawayUnit: (unit, partIndex = 0) => {
        if (in360) {
          in360 = false;
          controls.enabled = true;
          camera.near = 1.2;
          camera.far = 1250;
          camera.fov = 40;
          camera.updateProjectionMatrix();
          callbacksRef.current.on360Change({ active: false, set: 'pit', hotspotIndex: 0 });
        }
        const def = getCutawayUnit(unit);
        const safeIdx = Math.max(0, Math.min(partIndex, def.parts.length - 1));
        const p = def.parts[safeIdx];
        built.setCutawayUnit(unit);
        const emptyDefault = unit === 't101';
        built.setPitEmptyView(emptyDefault);
        callbacksRef.current.onPitEmptyChange?.(emptyDefault);
        callbacksRef.current.onPitCutawayChange?.(unit === 't101');
        callbacksRef.current.onCutawayChange?.({ unit, partIndex: safeIdx });
        controls.maxPolarAngle = Math.PI * 0.92;
        controls.minDistance = 1.2;
        syncAutoRotate(false);
        goTo(p.pos, p.target);
      },
      exitCutaway: () => {
        built.setCutawayUnit(null);
        built.setPitEmptyView(false);
        callbacksRef.current.onPitEmptyChange?.(false);
        callbacksRef.current.onPitCutawayChange?.(false);
        callbacksRef.current.onCutawayChange?.({ unit: null, partIndex: 0 });
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minDistance = 6;
        const v = CAMERA_VIEWS[0];
        goTo(v.pos, v.target);
        callbacksRef.current.onViewChange?.(v.id);
      },
      getSnapshot: built.getSnapshot,
    };

    callbacksRef.current.onReady(controller);

    // 6. Zero-GC Animation Loop + Software WebGL afterDraw Pacing
    const clock = new THREE.Clock();
    const tmpProj = new THREE.Vector3();
    let frameId = 0;
    let disposed = false;

    const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      frameId = window.setTimeout(cb, 80);
    };

    // Cached DOM label state to avoid redundant style writes when hidden or static
    const labelVisCache = new Int8Array(built.labels.length).fill(-1);
    const labelTxCache: string[] = new Array(built.labels.length).fill('');

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        frameId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.elapsedTime;

      if (tween) {
        tween.k = Math.min(1, tween.k + dt / 1.35);
        const e = ease(tween.k);
        camera.position.lerpVectors(tween.p0, tween.p1, e);
        controls.target.lerpVectors(tween.t0, tween.t1, e);
        if (tween.k >= 1) tween = null;
      }

      if (in360) {
        if (autoRotateEnabled) {
          yaw += dt * 0.22;
          setLook();
        }
      } else {
        controls.update();
      }

      built.updateSimulation(t, dt, speed, flowEnabled);
      if (helper) helper.update();

      // Update projected 3D DOM labels (only mutate DOM when visibility or coordinates change)
      const w = container.clientWidth;
      const h = container.clientHeight;
      const procOn = built.getProcessOn();
      const mainOn = built.getMainOn();
      const selTag = selectedObj ? (selectedObj.userData.tag as string) : null;

      for (let i = 0; i < built.labels.length; i++) {
        const L = built.labels[i];
        const isSel = Boolean(selTag && (L.key === selTag || (L.key === 'D-1A' && selTag === 'D-1B')));
        const dynOn = L.dyn ? L.dyn() : false;
        const wantsShow =
          (!L.sec || (showAllLabels && showZones)) &&
          (showAllLabels || isSel || (L.proc && procOn) || dynOn) &&
          Boolean(L.el.textContent);

        if (!wantsShow) {
          if (labelVisCache[i] !== 0) {
            labelVisCache[i] = 0;
            L.el.style.display = 'none';
          }
          continue;
        }

        tmpProj.copy(L.pos).project(camera);
        let vis = tmpProj.z < 1 && tmpProj.z > -1;
        if (vis && !L.sec && !isSel) {
          const d = camera.position.distanceTo(L.pos);
          vis = d < (L.far ? 700 : 190);
        }
        if (vis) {
          if (labelVisCache[i] !== 1) {
            labelVisCache[i] = 1;
            L.el.style.display = '';
          }
          const px = ((tmpProj.x * 0.5 + 0.5) * w).toFixed(1);
          const py = ((-tmpProj.y * 0.5 + 0.5) * h).toFixed(1);
          const tx = `translate(${px}px,${py}px) translate(-50%,-110%)`;
          if (labelTxCache[i] !== tx) {
            labelTxCache[i] = tx;
            L.el.style.transform = tx;
          }
        } else if (labelVisCache[i] !== 0) {
          labelVisCache[i] = 0;
          L.el.style.display = 'none';
        }
      }

      // Smoothly dim exterior sunlight when camera enters underground pump room or control room
      const wantIn = built.getInsideBlendTarget(camera.position);
      inK += (wantIn - inK) * (1 - Math.exp(-3.5 * dt));
      const lp = LIGHTING_PRESETS[lightMode];
      hemi.intensity = lp.hemiInt * (1 - 0.8 * inK);
      fill.intensity = lp.fillInt * (1 - 0.9 * inK);
      sun.intensity = lp.sunInt * (1 - 0.75 * inK);
      renderer.toneMappingExposure = lp.exp + 0.42 * inK;

      built.pitLights.forEach((L) => {
        const dd = L.p ? Math.hypot(camera.position.x - -47.5, camera.position.z - -18.75) : Math.hypot(camera.position.x - -48.1, camera.position.z - 8.3);
        L.l.visible = dd < (L.l.visible ? 34 : 28);
        L.l.intensity = L.i * (0.35 + 0.65 * inK) * (L.p && !(mainOn && built.cabs[4]?.on) ? 0.06 : 1);
      });

      if (useComposer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlsStart);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('webglcontextlost', onLost);
      dom.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();
      gtaoPass.dispose();
      outputPass.dispose();
      composer.dispose();
      composerRT.dispose();
      skyEnvCache.forEach((rt) => rt.dispose());
      skyEnvCache.clear();
      pmrem.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
      labelsRoot.innerHTML = '';
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="absolute inset-0 touch-none" />
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/90 text-sm text-white">
          جاري استعادة سياق الرسوميات ثلاثية الأبعاد…
        </div>
      )}
    </div>
  );
}
