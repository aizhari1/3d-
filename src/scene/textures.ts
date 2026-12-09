import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureBank {
  concreteColor: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  pitConcreteColor: THREE.CanvasTexture;
  pitConcreteBump: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  desertColor: THREE.CanvasTexture;
  desertBump: THREE.CanvasTexture;
  brushedMetalColor: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  brushedMetalRough: THREE.CanvasTexture;
  tankCladdingColor: THREE.CanvasTexture;
  tankCladdingBump: THREE.CanvasTexture;
  masonryColor: THREE.CanvasTexture;
  masonryBump: THREE.CanvasTexture;
  paverColor: THREE.CanvasTexture;
  barkColor: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  palmBarkColor: THREE.CanvasTexture;
  palmBarkBump: THREE.CanvasTexture;
  leafColor: THREE.CanvasTexture;
  leafClusterColor: THREE.CanvasTexture;
  palmFrondColor: THREE.CanvasTexture;
  shrubClusterColor: THREE.CanvasTexture;
  soilColor: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  gratingAlpha: THREE.CanvasTexture;
  roadArrow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleDot: THREE.CanvasTexture;
  pvCell: THREE.CanvasTexture;
  stainDecal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  makeStripeTexture: (a: string, b: string, stripes: number) => THREE.CanvasTexture;
  makeCorrugatedTexture: (baseHex: string) => { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  anisotropy: number;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureBank {
  const aniso = Math.min(maxAnisotropy || 4, 16);

  // 1. Industrial Concrete Slab (Albedo + Bump)
  const [cc, cx] = makeCanvas(512, 512);
  const [cb, cbx] = makeCanvas(512, 512);
  cx.fillStyle = '#c4bfb4';
  cx.fillRect(0, 0, 512, 512);
  cbx.fillStyle = '#808080';
  cbx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 24 + Math.random() * 70;
    const shade = 165 + Math.random() * 45;
    const g = cx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(${shade},${shade - 3},${shade - 10},0.16)`);
    g.addColorStop(1, 'rgba(180,175,165,0)');
    cx.fillStyle = g;
    cx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 18000; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const sz = 1 + Math.random() * 2.5;
    const d = Math.random() > 0.5 ? 255 : 40;
    const a = 0.05 + Math.random() * 0.14;
    cx.fillStyle = `rgba(${d},${d - 2},${d - 5},${a})`;
    cx.fillRect(px, py, sz, sz);
    cbx.fillStyle = `rgba(${d},${d},${d},${a * 1.4})`;
    cbx.fillRect(px, py, sz, sz);
  }
  cx.strokeStyle = 'rgba(72,68,60,0.45)';
  cx.lineWidth = 2.5;
  cbx.strokeStyle = '#303030';
  cbx.lineWidth = 3;
  for (let k = 0; k < 4; k++) {
    const p = k * 128;
    cx.beginPath(); cx.moveTo(p, 0); cx.lineTo(p, 512); cx.stroke();
    cx.beginPath(); cx.moveTo(0, p); cx.lineTo(512, p); cx.stroke();
    cbx.beginPath(); cbx.moveTo(p, 0); cbx.lineTo(p, 512); cbx.stroke();
    cbx.beginPath(); cbx.moveTo(0, p); cbx.lineTo(512, p); cbx.stroke();
  }
  cx.strokeStyle = 'rgba(60,55,48,0.22)';
  cx.lineWidth = 1;
  for (let cr = 0; cr < 8; cr++) {
    cx.beginPath();
    let sx = Math.random() * 512;
    let sy = Math.random() * 512;
    cx.moveTo(sx, sy);
    for (let s = 0; s < 5; s++) {
      sx += (Math.random() - 0.5) * 45;
      sy += (Math.random() - 0.5) * 45;
      cx.lineTo(sx, sy);
    }
    cx.stroke();
  }
  const concreteColor = finalizeTexture(cc, true, aniso, 1, 1);
  const concreteBump = finalizeTexture(cb, false, aniso, 1, 1);

  // 2. Pit / Formwork Concrete
  const [pc, px] = makeCanvas(512, 512);
  const [pb, pbx] = makeCanvas(512, 512);
  px.fillStyle = '#aba69c';
  px.fillRect(0, 0, 512, 512);
  pbx.fillStyle = '#808080';
  pbx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const tone = 158 + (row % 3) * 8;
    px.fillStyle = `rgb(${tone},${tone - 4},${tone - 10})`;
    px.fillRect(0, y, 512, 62);
    px.fillStyle = 'rgba(55,50,45,0.35)';
    px.fillRect(0, y + 62, 512, 2);
    pbx.fillStyle = '#404040';
    pbx.fillRect(0, y + 62, 512, 2);
  }
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = Math.random() > 0.5 ? 230 : 50;
    px.fillStyle = `rgba(${v},${v},${v},0.09)`;
    px.fillRect(x, y, 2, 2);
    pbx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    pbx.fillRect(x, y, 2, 2);
  }
  for (let ry = 32; ry < 512; ry += 64) {
    for (let rx = 64; rx < 512; rx += 128) {
      px.fillStyle = 'rgba(45,42,38,0.55)';
      px.beginPath(); px.arc(rx, ry, 4, 0, Math.PI * 2); px.fill();
      pbx.fillStyle = '#181818';
      pbx.beginPath(); pbx.arc(rx, ry, 4, 0, Math.PI * 2); pbx.fill();
    }
  }
  const pitConcreteColor = finalizeTexture(pc, true, aniso, 1, 1);
  const pitConcreteBump = finalizeTexture(pb, false, aniso, 1, 1);

  // 3. Asphalt Road (aggregate + worn tire lanes + markings)
  const [ac, ax] = makeCanvas(256, 512);
  const [ab, abx] = makeCanvas(256, 512);
  ax.fillStyle = '#33363a';
  ax.fillRect(0, 0, 256, 512);
  abx.fillStyle = '#808080';
  abx.fillRect(0, 0, 256, 512);
  ax.fillStyle = 'rgba(20,22,24,0.34)';
  ax.fillRect(44, 0, 34, 512);
  ax.fillRect(178, 0, 34, 512);
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const g = 30 + Math.random() * 115;
    ax.fillStyle = `rgba(${g},${g},${g + 2},0.28)`;
    ax.fillRect(x, y, 1.5, 1.5);
    const bv = 90 + Math.random() * 110;
    abx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    abx.fillRect(x, y, 1.5, 1.5);
  }
  // Subtle repaired tar crack lines
  ax.strokeStyle = 'rgba(18,18,20,0.5)';
  ax.lineWidth = 1.4;
  for (let c = 0; c < 4; c++) {
    ax.beginPath();
    let cx2 = 30 + Math.random() * 196;
    let cy2 = Math.random() * 512;
    ax.moveTo(cx2, cy2);
    for (let s = 0; s < 5; s++) {
      cx2 += (Math.random() - 0.5) * 28;
      cy2 += 20 + Math.random() * 35;
      ax.lineTo(cx2, cy2);
    }
    ax.stroke();
  }
  ax.fillStyle = '#ebebe4';
  ax.fillRect(10, 0, 7, 512);
  ax.fillRect(239, 0, 7, 512);
  ax.fillStyle = '#ebb814';
  ax.fillRect(124, 24, 8, 210);
  ax.fillRect(124, 280, 8, 210);
  const asphaltColor = finalizeTexture(ac, true, aniso, 1, 1);
  const asphaltBump = finalizeTexture(ab, false, aniso, 1, 1);

  // 4. Desert Sand & Gravel Terrain (rich wind ripples + scattered stones)
  const [dc, dx] = makeCanvas(512, 512);
  const [db, dbx] = makeCanvas(512, 512);
  dx.fillStyle = '#cbb692';
  dx.fillRect(0, 0, 512, 512);
  dbx.fillStyle = '#808080';
  dbx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 42; i++) {
    const px2 = Math.random() * 512;
    const py2 = Math.random() * 512;
    const pr = 25 + Math.random() * 75;
    const gr = dx.createRadialGradient(px2, py2, 4, px2, py2, pr);
    const dk = Math.random() > 0.5;
    gr.addColorStop(0, dk ? 'rgba(155,130,96,0.2)' : 'rgba(225,204,170,0.18)');
    gr.addColorStop(1, 'rgba(200,180,145,0)');
    dx.fillStyle = gr;
    dx.fillRect(px2 - pr, py2 - pr, pr * 2, pr * 2);
  }
  for (let y = 0; y < 512; y += 6) {
    const wave = Math.sin(y * 0.08) * 10;
    dx.fillStyle = `rgba(175,148,108,${0.08 + 0.05 * Math.sin(y * 0.14)})`;
    dx.fillRect(0, y, 512, 3);
    dbx.fillStyle = `rgba(${128 + wave * 2},${128 + wave * 2},${128 + wave * 2},0.3)`;
    dbx.fillRect(0, y, 512, 3);
  }
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random() > 0.94 ? 3.2 : 1.6;
    const bright = Math.random() > 0.48;
    dx.fillStyle = bright ? 'rgba(235,218,186,0.24)' : 'rgba(122,98,68,0.24)';
    dx.fillRect(x, y, r, r);
    dbx.fillStyle = bright ? 'rgba(215,215,215,0.32)' : 'rgba(62,62,62,0.32)';
    dbx.fillRect(x, y, r, r);
  }
  const desertColor = finalizeTexture(dc, true, aniso, 110, 110);
  const desertBump = finalizeTexture(db, false, aniso, 110, 110);

  // 5. Brushed Stainless Steel / Aluminum Cladding
  const [mc, mx] = makeCanvas(512, 512);
  const [mb, mbx] = makeCanvas(512, 512);
  const [mr, mrx] = makeCanvas(512, 512);
  const mGrd = mx.createLinearGradient(0, 0, 0, 512);
  mGrd.addColorStop(0, '#cfd7de');
  mGrd.addColorStop(0.5, '#b8c3cd');
  mGrd.addColorStop(1, '#d3dbe2');
  mx.fillStyle = mGrd;
  mx.fillRect(0, 0, 512, 512);
  mbx.fillStyle = '#808080';
  mbx.fillRect(0, 0, 512, 512);
  mrx.fillStyle = '#484848';
  mrx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const y = Math.random() * 512;
    const v = 135 + Math.random() * 110;
    mx.fillStyle = `rgba(${v},${v + 4},${v + 10},0.22)`;
    mx.fillRect(0, y, 512, 1 + Math.random() * 1.5);
    const rv = 40 + Math.random() * 75;
    mrx.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
    mrx.fillRect(0, y, 512, 1.5);
  }
  for (let sx = 0; sx < 512; sx += 128) {
    mx.fillStyle = 'rgba(45,55,65,0.28)';
    mx.fillRect(sx, 0, 2, 512);
    mbx.fillStyle = '#282828';
    mbx.fillRect(sx, 0, 2, 512);
    for (let ry = 16; ry < 512; ry += 32) {
      mx.fillStyle = 'rgba(235,242,248,0.6)';
      mx.fillRect(sx + 5, ry, 2, 2);
      mbx.fillStyle = '#d8d8d8';
      mbx.fillRect(sx + 5, ry, 2, 2);
    }
  }
  const brushedMetalColor = finalizeTexture(mc, true, aniso, 2, 1);
  const brushedMetalBump = finalizeTexture(mb, false, aniso, 2, 1);
  const brushedMetalRough = finalizeTexture(mr, false, aniso, 2, 1);

  // 6. Tank Insulated Cladding
  const [tc, tx] = makeCanvas(512, 512);
  const [tb, tbx] = makeCanvas(512, 512);
  tx.fillStyle = '#ecece6';
  tx.fillRect(0, 0, 512, 512);
  tbx.fillStyle = '#808080';
  tbx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    const v = 210 + Math.random() * 38;
    tx.fillStyle = `rgba(${v},${v},${v - 4},0.18)`;
    tx.fillRect(0, Math.random() * 512, 512, 1.5);
  }
  for (let y = 0; y < 512; y += 128) {
    tx.fillStyle = 'rgba(90,95,100,0.24)';
    tx.fillRect(0, y, 512, 2);
    tbx.fillStyle = '#363636';
    tbx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 64) {
    tx.fillStyle = 'rgba(90,95,100,0.16)';
    tx.fillRect(x, 0, 1.5, 512);
    tbx.fillStyle = '#484848';
    tbx.fillRect(x, 0, 1.5, 512);
  }
  const tankCladdingColor = finalizeTexture(tc, true, aniso, 3, 2);
  const tankCladdingBump = finalizeTexture(tb, false, aniso, 3, 2);

  // 7. Masonry / Concrete Block Perimeter Wall
  const [bc, bx] = makeCanvas(256, 256);
  const [bb, bbx] = makeCanvas(256, 256);
  bx.fillStyle = '#92877a';
  bx.fillRect(0, 0, 256, 256);
  bbx.fillStyle = '#454545';
  bbx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * 21;
    for (let k = -1; k < 7; k++) {
      const shade = 152 + ((r * 7 + k * 13) % 28);
      bx.fillStyle = `rgb(${shade},${shade - 12},${shade - 22})`;
      bx.fillRect(k * 42 + off + 1, r * 16 + 1, 40, 14);
      bbx.fillStyle = '#9e9e9e';
      bbx.fillRect(k * 42 + off + 1, r * 16 + 1, 40, 14);
    }
  }
  const masonryColor = finalizeTexture(bc, true, aniso, 1, 1);
  const masonryBump = finalizeTexture(bb, false, aniso, 1, 1);

  // 8. Interlock Sidewalk Pavers
  const [pvc, pvx] = makeCanvas(128, 128);
  pvx.fillStyle = '#7b7369';
  pvx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) {
    const po = (r % 2) * 16;
    for (let k = -1; k < 5; k++) {
      const s = 140 + ((r * 11 + k * 19) % 35);
      pvx.fillStyle = `rgb(${s + 14},${s - 4},${s - 18})`;
      pvx.fillRect(k * 32 + po + 1, r * 16 + 1, 30, 14);
    }
  }
  const paverColor = finalizeTexture(pvc, true, aniso, 2, 70);

  // 9. Realistic Hardwood Bark (Color + Deep Fissure Bump)
  const [bkc, bkx] = makeCanvas(256, 256);
  const [bkb, bkbx] = makeCanvas(256, 256);
  bkx.fillStyle = '#534134';
  bkx.fillRect(0, 0, 256, 256);
  bkbx.fillStyle = '#808080';
  bkbx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const bx2 = Math.random() * 256;
    const by2 = Math.random() * 256;
    const bw = 1.2 + Math.random() * 4;
    const bh = 18 + Math.random() * 75;
    const dark = Math.random() > 0.45;
    const g = dark ? 35 + Math.random() * 35 : 85 + Math.random() * 45;
    bkx.fillStyle = `rgba(${g + 14},${g + 4},${g - 6},0.48)`;
    bkx.fillRect(bx2, by2, bw, bh);
    bkbx.fillStyle = dark ? 'rgba(35,35,35,0.65)' : 'rgba(210,210,210,0.45)';
    bkbx.fillRect(bx2, by2, bw, bh);
  }
  const barkColor = finalizeTexture(bkc, true, aniso, 1, 2);
  const barkBump = finalizeTexture(bkb, false, aniso, 1, 2);

  // 9b. Date Palm Trunk Diamond Leaf-Base Bark (Color + Bump)
  const [pbc, pbx2] = makeCanvas(256, 256);
  const [pbb, pbbx] = makeCanvas(256, 256);
  pbx2.fillStyle = '#6c523c';
  pbx2.fillRect(0, 0, 256, 256);
  pbbx.fillStyle = '#484848';
  pbbx.fillRect(0, 0, 256, 256);
  const cols = 6;
  const rows = 10;
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let r = -1; r <= rows; r++) {
    const ox = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cx2 = c * cw + ox;
      const cy2 = r * rh;
      const tone = 92 + ((r * 7 + c * 11) % 34);
      pbx2.fillStyle = `rgb(${tone + 26},${tone + 6},${tone - 14})`;
      pbx2.beginPath();
      pbx2.moveTo(cx2, cy2 - rh * 0.62);
      pbx2.lineTo(cx2 + cw * 0.48, cy2);
      pbx2.lineTo(cx2, cy2 + rh * 0.56);
      pbx2.lineTo(cx2 - cw * 0.48, cy2);
      pbx2.closePath();
      pbx2.fill();
      pbx2.strokeStyle = 'rgba(42,28,18,0.75)';
      pbx2.lineWidth = 2.4;
      pbx2.stroke();

      // Fibrous rim highlight at top edge of petiole scar
      pbx2.strokeStyle = 'rgba(180,145,105,0.45)';
      pbx2.lineWidth = 1.5;
      pbx2.beginPath();
      pbx2.moveTo(cx2 - cw * 0.4, cy2);
      pbx2.lineTo(cx2, cy2 - rh * 0.52);
      pbx2.lineTo(cx2 + cw * 0.4, cy2);
      pbx2.stroke();

      const bVal = 155 + ((r * 5 + c * 9) % 45);
      pbbx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      pbbx.beginPath();
      pbbx.moveTo(cx2, cy2 - rh * 0.58);
      pbbx.lineTo(cx2 + cw * 0.45, cy2);
      pbbx.lineTo(cx2, cy2 + rh * 0.52);
      pbbx.lineTo(cx2 - cw * 0.45, cy2);
      pbbx.closePath();
      pbbx.fill();
    }
  }
  const palmBarkColor = finalizeTexture(pbc, true, aniso, 1, 3);
  const palmBarkBump = finalizeTexture(pbb, false, aniso, 1, 3);

  // 9c. Legacy solid leaf tile (fallback)
  const [lfc, lfx] = makeCanvas(128, 128);
  lfx.fillStyle = '#2d581c';
  lfx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 750; i++) {
    const h = 80 + Math.random() * 35;
    const l = 15 + Math.random() * 22;
    lfx.fillStyle = `hsla(${h},55%,${l}%,0.65)`;
    lfx.beginPath();
    lfx.arc(Math.random() * 128, Math.random() * 128, 1.5 + Math.random() * 4.5, 0, Math.PI * 2);
    lfx.fill();
  }
  const leafColor = finalizeTexture(lfc, true, aniso, 1, 1);

  // 9d. Alpha-Tested Botanical Shade-Tree Leaf Spray Cluster (256x256)
  const [lcc, lcx] = makeCanvas(256, 256);
  lcx.clearRect(0, 0, 256, 256);
  // Woody central twigs
  lcx.strokeStyle = '#5a432d';
  lcx.lineWidth = 4;
  lcx.lineCap = 'round';
  const twigs: [number, number, number, number][] = [
    [128, 242, 128, 80],
    [128, 185, 65, 115],
    [128, 165, 195, 95],
    [128, 125, 82, 55],
    [128, 118, 178, 52],
  ];
  twigs.forEach(([x0, y0, x1, y1]) => {
    lcx.beginPath();
    lcx.moveTo(x0, y0);
    lcx.lineTo(x1, y1);
    lcx.stroke();
  });
  const drawLeaf = (ctx: CanvasRenderingContext2D, lx: number, ly: number, len: number, wid: number, ang: number, hue: number, lit: number) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    const lg = ctx.createLinearGradient(0, 0, 0, -len);
    lg.addColorStop(0, `hsl(${hue}, 48%, ${lit - 6}%)`);
    lg.addColorStop(0.6, `hsl(${hue + 4}, 54%, ${lit}%)`);
    lg.addColorStop(1, `hsl(${hue + 9}, 60%, ${lit + 10}%)`);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(wid, -len * 0.42, 0, -len);
    ctx.quadraticCurveTo(-wid, -len * 0.42, 0, 0);
    ctx.closePath();
    ctx.fill();
    // Midrib vein
    ctx.strokeStyle = `hsla(${hue + 14}, 55%, ${lit + 16}%, 0.55)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -len * 0.88);
    ctx.stroke();
    ctx.restore();
  };
  // Seeded pseudo-random for crisp deterministic botanical clusters
  let lSeed = 42;
  const lrnd = () => ((lSeed = (lSeed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 62; i++) {
    const tw = twigs[i % twigs.length];
    const f = 0.15 + lrnd() * 0.92;
    const bx2 = tw[0] + (tw[2] - tw[0]) * f + (lrnd() - 0.5) * 34;
    const by2 = tw[1] + (tw[3] - tw[1]) * f + (lrnd() - 0.5) * 32;
    const dist = Math.hypot(bx2 - 128, by2 - 122);
    if (dist > 108) continue;
    const ang = Math.atan2(bx2 - 128, 128 - by2) + (lrnd() - 0.5) * 1.4;
    const len = 26 + lrnd() * 20;
    const wid = len * (0.34 + lrnd() * 0.12);
    drawLeaf(lcx, bx2, by2, len, wid, ang, 86 + lrnd() * 24, 24 + lrnd() * 19);
  }
  const leafClusterColor = finalizeTexture(lcc, true, aniso, 1, 1, true);

  // 9e. Alpha-Tested Pinnate Date Palm Frond Blade (512x512, UV.x along rachis 0->1, UV.y across blade)
  const [pfc, pfx] = makeCanvas(512, 512);
  pfx.clearRect(0, 0, 512, 512);
  // Central arched petiole/rachis running left-to-right at y=256
  const rachisGrad = pfx.createLinearGradient(0, 256, 512, 256);
  rachisGrad.addColorStop(0, '#72803a');
  rachisGrad.addColorStop(0.5, '#597b2c');
  rachisGrad.addColorStop(1, '#79a838');
  pfx.strokeStyle = rachisGrad;
  pfx.lineWidth = 8;
  pfx.beginPath();
  pfx.moveTo(0, 256);
  pfx.lineTo(504, 256);
  pfx.stroke();
  // 40 pairs of sharp pinnate sword leaflets
  for (let i = 1; i < 40; i++) {
    const u = i / 40;
    const rx = 18 + u * 484;
    const env = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const bladeLen = 40 + 198 * env;
    const bladeWid = 5 + 6 * env;
    const sweep = 18 + u * 34;
    [-1, 1].forEach((side) => {
      const shade = 25 + Math.round(u * 14 + (i % 3) * 3);
      const lg = pfx.createLinearGradient(rx, 256, rx + sweep, 256 + side * bladeLen);
      lg.addColorStop(0, `hsl(90, 52%, ${shade - 4}%)`);
      lg.addColorStop(0.65, `hsl(94, 58%, ${shade + 4}%)`);
      lg.addColorStop(1, `hsl(84, 62%, ${shade + 11}%)`);
      pfx.fillStyle = lg;
      pfx.beginPath();
      pfx.moveTo(rx - bladeWid * 0.55, 256);
      pfx.quadraticCurveTo(rx + sweep * 0.45, 256 + side * bladeLen * 0.56, rx + sweep, 256 + side * bladeLen);
      pfx.quadraticCurveTo(rx + sweep * 0.3 + bladeWid * 0.85, 256 + side * bladeLen * 0.42, rx + bladeWid * 0.65, 256);
      pfx.closePath();
      pfx.fill();
    });
  }
  const palmFrondColor = finalizeTexture(pfc, true, aniso, 1, 1, true);

  // 9f. Flowering Desert Hedge / Oleander Shrub Cluster (256x256 alpha-cutout)
  const [shc, shx] = makeCanvas(256, 256);
  shx.clearRect(0, 0, 256, 256);
  let sSeed = 99;
  const srnd = () => ((sSeed = (sSeed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 72; i++) {
    const a = srnd() * Math.PI * 2;
    const r = Math.pow(srnd(), 0.65) * 92;
    const lx = 128 + Math.cos(a) * r;
    const ly = 136 + Math.sin(a) * r * 0.85;
    drawLeaf(shx, lx, ly, 22 + srnd() * 14, 7 + srnd() * 4, a + Math.PI / 2 + (srnd() - 0.5) * 0.8, 94 + srnd() * 20, 22 + srnd() * 16);
  }
  // Subtle pink & cream desert blossoms
  for (let b = 0; b < 14; b++) {
    const a = srnd() * Math.PI * 2;
    const r = 18 + srnd() * 75;
    const fx2 = 128 + Math.cos(a) * r;
    const fy2 = 130 + Math.sin(a) * r * 0.8;
    const isCream = b % 3 === 0;
    shx.fillStyle = isCream ? '#f7f2e8' : '#e05b7b';
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      shx.beginPath();
      shx.arc(fx2 + Math.cos(pa) * 3.8, fy2 + Math.sin(pa) * 3.8, 3.2, 0, Math.PI * 2);
      shx.fill();
    }
    shx.fillStyle = '#f5d256';
    shx.beginPath();
    shx.arc(fx2, fy2, 2, 0, Math.PI * 2);
    shx.fill();
  }
  const shrubClusterColor = finalizeTexture(shc, true, aniso, 1, 1, true);

  // 9g. Rich Soil / Bark Mulch Bed
  const [slc, slx] = makeCanvas(256, 256);
  const [slb, slbx] = makeCanvas(256, 256);
  slx.fillStyle = '#473628';
  slx.fillRect(0, 0, 256, 256);
  slbx.fillStyle = '#757575';
  slbx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const dark = Math.random() > 0.4;
    slx.fillStyle = dark ? 'rgba(34,24,16,0.45)' : 'rgba(110,82,56,0.38)';
    slx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 2);
    slbx.fillStyle = dark ? 'rgba(40,40,40,0.5)' : 'rgba(210,210,210,0.45)';
    slbx.fillRect(x, y, 2.5, 2.5);
  }
  const soilColor = finalizeTexture(slc, true, aniso, 6, 2);
  const soilBump = finalizeTexture(slb, false, aniso, 6, 2);

  // 9h. Woven Fabric Micro-Bump (for realistic workwear & vests)
  const [fbc, fbx] = makeCanvas(128, 128);
  fbx.fillStyle = '#808080';
  fbx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    fbx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(30,30,30,0.18)';
    fbx.fillRect(0, y, 128, 1);
  }
  for (let x = 0; x < 128; x += 2) {
    fbx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.15)' : 'rgba(30,30,30,0.15)';
    fbx.fillRect(x, 0, 1, 128);
  }
  const fabricBump = finalizeTexture(fbc, false, aniso, 8, 8);

  // 10. Open-Mesh Grating Alpha Texture
  const [grc, grx] = makeCanvas(32, 32);
  grx.fillStyle = '#ffffff';
  grx.fillRect(0, 0, 32, 5);
  grx.fillRect(0, 0, 5, 32);
  const gratingAlpha = finalizeTexture(grc, false, aniso, 77, 28);

  // 11. Road Arrow
  const [arc, arx] = makeCanvas(64, 128);
  arx.fillStyle = '#f2f2ea';
  arx.beginPath();
  arx.moveTo(32, 4);
  arx.lineTo(60, 60);
  arx.lineTo(40, 60);
  arx.lineTo(40, 124);
  arx.lineTo(24, 124);
  arx.lineTo(24, 60);
  arx.lineTo(4, 60);
  arx.closePath();
  arx.fill();
  const roadArrow = finalizeTexture(arc, true, aniso, 1, 1, true);

  // 12. Soft Radial Contact Shadow
  const [csc, csx] = makeCanvas(128, 128);
  const csGrd = csx.createRadialGradient(64, 64, 8, 64, 64, 62);
  csGrd.addColorStop(0, 'rgba(10,14,18,0.85)');
  csGrd.addColorStop(0.55, 'rgba(10,14,18,0.36)');
  csGrd.addColorStop(1, 'rgba(10,14,18,0)');
  csx.fillStyle = csGrd;
  csx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csc);

  // 13. Soft Particle Sprite
  const [ptc, ptx] = makeCanvas(64, 64);
  const ptGrd = ptx.createRadialGradient(32, 32, 2, 32, 32, 30);
  ptGrd.addColorStop(0, 'rgba(255,255,255,1)');
  ptGrd.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  ptGrd.addColorStop(1, 'rgba(255,255,255,0)');
  ptx.fillStyle = ptGrd;
  ptx.fillRect(0, 0, 64, 64);
  const particleDot = new THREE.CanvasTexture(ptc);

  // 14. Solar PV Cell
  const [pvc2, pvx2] = makeCanvas(128, 256);
  pvx2.fillStyle = '#c8d2dc';
  pvx2.fillRect(0, 0, 128, 256);
  pvx2.fillStyle = '#0d2b57';
  pvx2.fillRect(5, 5, 118, 246);
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 12; j++) {
      pvx2.fillStyle = '#133e7a';
      pvx2.fillRect(8 + i * 19.5, 8 + j * 20.2, 17, 18);
      pvx2.fillStyle = '#2d62a4';
      pvx2.fillRect(8 + i * 19.5, 8 + j * 20.2, 17, 2);
    }
  }
  const pvCell = finalizeTexture(pvc2, true, aniso, 1, 1);

  // 15. Pit Water/Oil Wall Stain Decal
  const [stc, stx] = makeCanvas(64, 128);
  const stGrd = stx.createLinearGradient(0, 0, 0, 128);
  stGrd.addColorStop(0, 'rgba(20,14,8,0)');
  stGrd.addColorStop(0.5, 'rgba(20,14,8,0.34)');
  stGrd.addColorStop(1, 'rgba(10,7,4,0.72)');
  stx.fillStyle = stGrd;
  stx.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 40; i++) {
    stx.fillStyle = `rgba(10,8,5,${Math.random() * 0.25})`;
    stx.fillRect(Math.random() * 64, Math.random() * 90, 1 + Math.random() * 3, 20 + Math.random() * 60);
  }
  const stainDecal = new THREE.CanvasTexture(stc);
  stainDecal.colorSpace = THREE.SRGBColorSpace;

  function makeStripeTexture(a: string, b: string, stripes: number): THREE.CanvasTexture {
    const [sc, sx] = makeCanvas(128, 32);
    for (let i = 0; i < stripes; i++) {
      sx.fillStyle = i % 2 ? a : b;
      sx.fillRect((i * 128) / stripes, 0, 128 / stripes, 32);
    }
    return finalizeTexture(sc, true, aniso, 1, 1);
  }

  function makeCorrugatedTexture(baseHex: string) {
    const [cc2, cx2] = makeCanvas(256, 256);
    const [cb2, cbx2] = makeCanvas(256, 256);
    cx2.fillStyle = baseHex;
    cx2.fillRect(0, 0, 256, 256);
    cbx2.fillStyle = '#808080';
    cbx2.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 32; i++) {
      cx2.fillStyle = 'rgba(255,255,255,0.12)';
      cx2.fillRect(i * 8, 0, 3, 256);
      cx2.fillStyle = 'rgba(0,0,0,0.14)';
      cx2.fillRect(i * 8 + 4, 0, 3, 256);
      cbx2.fillStyle = '#d0d0d0';
      cbx2.fillRect(i * 8, 0, 4, 256);
      cbx2.fillStyle = '#404040';
      cbx2.fillRect(i * 8 + 4, 0, 4, 256);
    }
    const wGrd = cx2.createLinearGradient(0, 180, 0, 256);
    wGrd.addColorStop(0, 'rgba(90,65,40,0)');
    wGrd.addColorStop(1, 'rgba(75,52,32,0.28)');
    cx2.fillStyle = wGrd;
    cx2.fillRect(0, 180, 256, 76);
    return {
      map: finalizeTexture(cc2, true, aniso, 1, 1),
      bump: finalizeTexture(cb2, false, aniso, 1, 1),
    };
  }

  // 16. Seamless Tangent-Space Water/Oil Ripple Normal Map (256x256)
  const [wnc, wnx] = makeCanvas(256, 256);
  const wImg = wnx.createImageData(256, 256);
  const wData = wImg.data;
  const tau = Math.PI * 2;
  const hSample = (x: number, y: number) => {
    const u = (x / 256) * tau;
    const v = (y / 256) * tau;
    return (
      Math.sin(u * 3 + v * 2) * 0.35 +
      Math.cos(u * 5 - v * 4) * 0.25 +
      Math.sin(u * 8 + v * 7) * 0.16 +
      Math.cos(u * 13 - v * 11) * 0.12
    );
  };
  for (let py = 0; py < 256; py++) {
    for (let px = 0; px < 256; px++) {
      const dx = (hSample(px + 1, py) - hSample(px - 1, py)) * 1.4;
      const dy = (hSample(px, py + 1) - hSample(px, py - 1)) * 1.4;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const idx = (py * 256 + px) * 4;
      wData[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      wData[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      wData[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      wData[idx + 3] = 255;
    }
  }
  wnx.putImageData(wImg, 0, 0);
  const waterNormal = finalizeTexture(wnc, false, aniso, 5, 5);

  return {
    concreteColor,
    concreteBump,
    pitConcreteColor,
    pitConcreteBump,
    asphaltColor,
    asphaltBump,
    desertColor,
    desertBump,
    brushedMetalColor,
    brushedMetalBump,
    brushedMetalRough,
    tankCladdingColor,
    tankCladdingBump,
    masonryColor,
    masonryBump,
    paverColor,
    barkColor,
    barkBump,
    palmBarkColor,
    palmBarkBump,
    leafColor,
    leafClusterColor,
    palmFrondColor,
    shrubClusterColor,
    soilColor,
    soilBump,
    fabricBump,
    gratingAlpha,
    roadArrow,
    contactShadow,
    particleDot,
    pvCell,
    stainDecal,
    waterNormal,
    makeStripeTexture,
    makeCorrugatedTexture,
    anisotropy: aniso,
  };
}
