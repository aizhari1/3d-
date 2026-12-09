import { useEffect, useState, type MutableRefObject } from 'react';
import { Pause, Play, RotateCcw, X, ChevronDown, ChevronRight } from 'lucide-react';
import {
  DEFAULT_T101_SETUP,
  T101_CONSTS,
  createInitialT101State,
  formatSimClock,
  recomputeDerived,
  stepT101State,
  type ArrivalPattern,
  type P101Target,
  type P102Mode,
  type P103Mode,
  type T101Setup,
  type T101State,
  type WpCock,
} from '../sim/t101Sim';

interface T101SimulatorModalProps {
  open: boolean;
  onClose: () => void;
  stateRef: MutableRefObject<T101State>;
}

// Piece-wise linear vertical coordinate mapping matching the engineering cross-section
// ("NOT TO SCALE VERTICALLY") so upper zone, weir/cocks zone, and deep sump are all legible.
function elToSvgY(el: number): number {
  const clamped = Math.max(-4.63, Math.min(0.2, el));
  // 0.00 -> 58, -1.90 -> 170, -3.30 -> 286, -4.63 -> 346
  if (clamped >= -1.9) {
    // [-1.90 .. 0.00] -> [170 .. 58]
    return 58 + ((0 - clamped) / 1.9) * (170 - 58);
  }
  if (clamped >= -3.3) {
    // [-3.30 .. -1.90] -> [286 .. 170]
    return 170 + ((-1.9 - clamped) / 1.4) * (286 - 170);
  }
  // [-4.63 .. -3.30] -> [346 .. 286]
  return 286 + ((-3.3 - clamped) / 1.33) * (346 - 286);
}

const SPEED_OPTIONS: { label: string; value: number }[] = [
  { label: '10 s / s', value: 10 },
  { label: '1 min / s', value: 60 },
  { label: '5 min / s', value: 300 },
  { label: '15 min / s', value: 900 },
];

const COCK_COLOR: Record<'air' | 'oil' | 'water' | 'sludge', string> = {
  air: '#ffffff',
  oil: '#c28416',
  water: '#2378c7',
  sludge: '#5c4433',
};

export default function T101SimulatorModal({ open, onClose, stateRef }: T101SimulatorModalProps) {
  const [setupDraft, setSetupDraft] = useState<T101Setup>(() => ({ ...stateRef.current.setup }));
  const [tick, setTick] = useState(0);
  const [batchOpen, setBatchOpen] = useState(true);
  const [fluidOpen, setFluidOpen] = useState(true);

  const forceRender = () => setTick((t) => (t + 1) % 1000000);

  // Sync draft when opening
  useEffect(() => {
    if (open) {
      setSetupDraft({ ...stateRef.current.setup });
      forceRender();
    }
  }, [open, stateRef]);

  // Simulation loop active only while modal is open and running
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastRealMs = performance.now();
    let lastUiSyncMs = lastRealMs;

    const loop = (now: number) => {
      const realDt = Math.min(0.1, Math.max(0, (now - lastRealMs) / 1000));
      lastRealMs = now;

      const st = stateRef.current;
      if (st.running && realDt > 0) {
        stepT101State(st, realDt * st.speedSecPerSec);
        if (now - lastUiSyncMs >= 75) {
          lastUiSyncMs = now;
          forceRender();
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [open, stateRef]);

  if (!open) return null;

  const sim = stateRef.current;

  const updateLiveSetup = <K extends keyof T101Setup>(key: K, val: T101Setup[K]) => {
    const next = { ...setupDraft, [key]: val };
    setSetupDraft(next);
    stateRef.current.setup = next;
    recomputeDerived(stateRef.current);
    forceRender();
  };

  const handleToggleRunning = () => {
    sim.running = !sim.running;
    forceRender();
  };

  const handleStep = (simSec: number) => {
    stepT101State(sim, simSec);
    forceRender();
  };

  const handleReset = () => {
    const fresh = createInitialT101State({ ...setupDraft });
    fresh.running = true;
    fresh.speedSecPerSec = sim.speedSecPerSec;
    stateRef.current = fresh;
    forceRender();
  };

  const handleResetDefaults = () => {
    const def = { ...DEFAULT_T101_SETUP };
    setSetupDraft(def);
    const fresh = createInitialT101State(def);
    stateRef.current = fresh;
    forceRender();
  };

  // Cross-section SVG geometry constants (LTR coordinates)
  // C1 spans x = 90 .. 524, C2 spans x = 538 .. 718, Weir wall x = 524 .. 538
  const c1Left = 90;
  const c1Right = 524;
  const weirLeft = 524;
  const weirRight = 538;
  const c2Left = 538;
  const c2Right = 718;

  const yGrade = elToSvgY(T101_CONSTS.GRADE_EL); // 58
  const yLah = elToSvgY(T101_CONSTS.LAH_101_EL); // ~78.6
  const yCrest = elToSvgY(T101_CONSTS.WEIR_CREST_EL); // 170
  const yWpC = elToSvgY(T101_CONSTS.WP_102C_EL);
  const yWpB = elToSvgY(T101_CONSTS.WP_102B_EL);
  const yWpA = elToSvgY(T101_CONSTS.WP_102A_EL);
  const yLsll = elToSvgY(T101_CONSTS.LSLL_103_EL);
  const yC1High = elToSvgY(T101_CONSTS.C1_FLOOR_HIGH_EL);
  const yC2Floor = elToSvgY(T101_CONSTS.C2_FLOOR_EL);
  const ySumpBot = elToSvgY(T101_CONSTS.SUMP_BOTTOM_EL); // 346

  // Clipped polygon for C1 inner void (including sloped 1:20 floor & deep sump on left)
  const yC1Low = elToSvgY(T101_CONSTS.C1_FLOOR_LOW_EL);
  const sumpX1 = 114;
  const sumpX2 = 148;
  const sumpX3 = 166;
  const sumpX4 = 200;
  const c1InnerPath = `M ${c1Left} ${yGrade} L ${c1Right} ${yGrade} L ${c1Right} ${yC1High} L ${sumpX4} ${yC1Low} L ${sumpX3} ${ySumpBot} L ${sumpX2} ${ySumpBot} L ${sumpX1} ${yC1Low} L ${c1Left} ${yC1Low} Z`;

  const yC1SludgeTop = elToSvgY(sim.c1SludgeTopEl);
  const yC1Interface = elToSvgY(sim.c1InterfaceEl);
  const yC1Level = elToSvgY(sim.c1LevelEl);

  const yC2Bottom = yC2Floor;
  const yC2WaterTop = elToSvgY(T101_CONSTS.C2_FLOOR_EL + sim.c2SettledWaterM3 / T101_CONSTS.A_C2);
  const yC2Level = elToSvgY(sim.c2LevelEl);

  const sludgeMinutes = sim.setup.p101FlowSet > 0 ? (sim.c1SludgeM3 / sim.setup.p101FlowSet) * 60 : 0;
  const sludgeHr = Math.floor(sludgeMinutes / 60);
  const sludgeMin = Math.round(sludgeMinutes % 60);

  const hasDrops = sim.c1SuspWaterM3 > 0.02 && sim.c1LevelEl - sim.c1InterfaceEl > 0.03;

  // Map droplet xFrac into C1 inner width
  const dropSvgX = (xFrac: number) => c1Left + 14 + xFrac * (c1Right - c1Left - 28);

  const unloadingActive = sim.tankerStatus === 'unloading';
  const showWeirOverflow = sim.weirFlowM3h > 0.25 && sim.c1LevelEl > T101_CONSTS.WEIR_CREST_EL;

  const statusBadgeColor =
    sim.tankerStatus === 'unloading'
      ? 'text-emerald-700'
      : sim.tankerStatus === 'waiting_sop' || sim.tankerStatus === 'changeover'
        ? 'text-amber-700'
        : 'text-slate-600';

  const statusLabel =
    sim.tankerStatus === 'unloading'
      ? 'unloading'
      : sim.tankerStatus === 'changeover'
        ? `changeover (${Math.ceil(sim.changeoverRemainSec / 60)}m)`
        : sim.tankerStatus === 'waiting_sop'
          ? 'waiting SOP (WP-102b)'
          : sim.tankerStatus === 'valve_closed'
            ? sim.lah101Alarm
              ? 'LAH-101 trip'
              : 'valve closed'
            : 'batch completed';

  return (
    <div
      dir="ltr"
      data-sim-tick={tick}
      className="fixed inset-0 z-50 flex flex-col bg-[#f3f6fa] text-slate-900 select-text"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Top Dark Navy Title Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-[#132943] px-4 py-2 text-white shadow-sm">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[15px] font-bold tracking-tight">
            SEVERO WM Oil — PS-01 Receiving Pit T-101 — Interactive Separation &amp; Pumping Simulator
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-slate-300 md:inline">
            Consultant: Mohamed Tarek | Rev 2 | 23-Nov-2026 | Engineering screening tool
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-500/60 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-700"
          >
            <X className="h-3.5 w-3.5" />
            <span>Back to 3D Plant</span>
          </button>
        </div>
      </header>

      {/* Secondary Clock & Simulation Control Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="mono min-w-[78px] text-xl font-bold tracking-tight text-[#1c5796] tabular-nums">
            {formatSimClock(sim.simTimeSec)}
          </span>

          <button
            type="button"
            onClick={handleToggleRunning}
            className="flex cursor-pointer items-center gap-1.5 rounded-md bg-[#1f62a8] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#174e87]"
          >
            {sim.running ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Speed</span>
            <select
              value={sim.speedSecPerSec}
              onChange={(e) => {
                sim.speedSecPerSec = Number(e.target.value);
                forceRender();
              }}
              className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
            >
              {SPEED_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => handleStep(600)}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            +10 min
          </button>
          <button
            type="button"
            onClick={() => handleStep(3600)}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            +1 h
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="cursor-pointer rounded-md border border-red-400 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
          >
            Reset (apply setup)
          </button>

          <span className="text-xs font-medium text-slate-500">{sim.running ? 'running' : 'paused'}</span>

          {sim.lah101Alarm && (
            <span className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
              LAH-101 HIGH LEVEL (-0.35 m)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          title="Restore default Rev 2 inputs"
          className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Defaults</span>
        </button>
      </div>

      {/* Main 3-Column Body */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 lg:grid-cols-[295px_minmax(0,1fr)_305px] lg:overflow-hidden">
        {/* LEFT COLUMN: SETUP */}
        <aside className="flex flex-col rounded-lg border border-slate-200 bg-white p-3 lg:overflow-y-auto">
          <div className="mb-2 border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-[#17395c]">
            SETUP
          </div>

          {/* Batch & feed (live) */}
          <div>
            <button
              type="button"
              onClick={() => setBatchOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center gap-1 py-1 text-left text-xs font-bold text-slate-800"
            >
              {batchOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>Batch &amp; feed (live)</span>
            </button>

            {batchOpen && (
              <div className="mt-1.5 space-y-2 text-xs">
                <NumRow
                  label="Number of tankers"
                  value={setupDraft.numTankers}
                  min={1}
                  max={20}
                  step={1}
                  onChange={(v) => updateLiveSetup('numTankers', Math.max(1, Math.round(v)))}
                />
                <NumRow
                  label="Tanker load, t"
                  value={setupDraft.tankerLoadT}
                  min={5}
                  max={100}
                  step={1}
                  onChange={(v) => updateLiveSetup('tankerLoadT', Math.max(5, v))}
                />
                <NumRow
                  label="Changeover between tankers, min"
                  value={setupDraft.changeoverMin}
                  min={0}
                  max={120}
                  step={1}
                  onChange={(v) => updateLiveSetup('changeoverMin', Math.max(0, v))}
                />
                <NumRow
                  label="Unloading rate (set), m³/h"
                  value={setupDraft.unloadingRateSet}
                  min={5}
                  max={250}
                  step={1}
                  onChange={(v) => updateLiveSetup('unloadingRateSet', Math.max(5, v))}
                />
                <div className="grid grid-cols-[1fr_82px] items-center gap-2">
                  <span className="text-slate-600">Downcomers in service</span>
                  <select
                    value={setupDraft.downcomersInService}
                    onChange={(e) => updateLiveSetup('downcomersInService', Number(e.target.value) as 1 | 2)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium tabular-nums"
                  >
                    <option value={2}>2</option>
                    <option value={1}>1</option>
                  </select>
                </div>
                <NumRow
                  label="Water in feed (BS&W), vol %"
                  value={setupDraft.waterInFeedPct}
                  min={0}
                  max={90}
                  step={1}
                  onChange={(v) => updateLiveSetup('waterInFeedPct', Math.max(0, Math.min(90, v)))}
                />
                <NumRow
                  label="Emulsified share of the water, %"
                  value={setupDraft.emulsifiedSharePct}
                  min={0}
                  max={100}
                  step={1}
                  onChange={(v) => updateLiveSetup('emulsifiedSharePct', Math.max(0, Math.min(100, v)))}
                />
                <NumRow
                  label="Sludge in feed, vol %"
                  value={setupDraft.sludgeInFeedPct}
                  min={0}
                  max={30}
                  step={0.5}
                  onChange={(v) => updateLiveSetup('sludgeInFeedPct', Math.max(0, Math.min(30, v)))}
                />
                <div className="grid grid-cols-[118px_1fr] items-center gap-2">
                  <span className="text-slate-600">Arrival pattern</span>
                  <select
                    value={setupDraft.arrivalPattern}
                    onChange={(e) => updateLiveSetup('arrivalPattern', e.target.value as ArrivalPattern)}
                    className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-medium text-slate-800"
                  >
                    <option value="sludge_water_first">Sludge + free water first</option>
                    <option value="uniform">Uniform</option>
                    <option value="oil_first">Oil first</option>
                  </select>
                </div>
                <NumRow
                  label="Free-water drop size d50, µm"
                  value={setupDraft.d50Um}
                  min={50}
                  max={10000}
                  step={50}
                  onChange={(v) => updateLiveSetup('d50Um', Math.max(50, v))}
                />
                <NumRow
                  label="Drop size spread σg, -"
                  value={setupDraft.sigmaG}
                  min={1.1}
                  max={5}
                  step={0.1}
                  onChange={(v) => updateLiveSetup('sigmaG', Math.max(1.1, v))}
                />
                <label className="flex cursor-pointer items-center justify-between gap-2 pt-1 text-[11.5px] leading-snug text-slate-700">
                  <span>Hold next tanker until WP-102b shows oil (SOP)</span>
                  <input
                    type="checkbox"
                    checked={setupDraft.holdSopWp102b}
                    onChange={(e) => updateLiveSetup('holdSopWp102b', e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#1f62a8]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Fluid properties (live) */}
          <div className="mt-4 border-t border-slate-200 pt-2.5">
            <button
              type="button"
              onClick={() => setFluidOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center gap-1 py-1 text-left text-xs font-bold text-slate-800"
            >
              {fluidOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>Fluid properties (live)</span>
            </button>

            {fluidOpen && (
              <div className="mt-1.5 space-y-2 text-xs">
                <NumRow
                  label="Pit temperature, °C"
                  value={setupDraft.pitTempC}
                  min={5}
                  max={90}
                  step={1}
                  onChange={(v) => updateLiveSetup('pitTempC', Math.max(5, Math.min(95, v)))}
                />
                <NumRow
                  label="Oil viscosity at 50 °C, cSt"
                  value={setupDraft.visc50Cst}
                  min={5}
                  max={1000}
                  step={1}
                  onChange={(v) => updateLiveSetup('visc50Cst', Math.max(5, v))}
                />
                <NumRow
                  label="Oil density, kg/m³"
                  value={setupDraft.oilDensity}
                  min={700}
                  max={990}
                  step={1}
                  onChange={(v) => updateLiveSetup('oilDensity', Math.max(700, Math.min(990, v)))}
                />
              </div>
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: CROSS-SECTION + PUMP / VALVE CONTROLS */}
        <main className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto">
          {/* Longitudinal Pit Cross-Section Card */}
          <section className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide text-[#17395c]">
                PIT CROSS-SECTION (LONGITUDINAL, NOT TO SCALE VERTICALLY)
              </h2>
            </div>

            {/* Legend */}
            <div className="mb-2 flex flex-wrap items-center gap-5 text-[11px] text-slate-700">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] bg-[#c28416]" />
                Oil layer (incl. emulsion)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] bg-[#2378c7]" />
                Settled free water
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] bg-[#5c4433]" />
                Sludge
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-[#1f6eb8]" />
                Suspended free-water drops
              </span>
            </div>

            {/* Interactive Engineering SVG Schematic */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 860 392"
                className="h-auto w-full min-w-[640px]"
                role="img"
                aria-label="Receiving Pit T-101 longitudinal cross-section"
              >
                <defs>
                  <pattern id="soilHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="12" height="12" fill="#e9e2d2" />
                    <line x1="0" y1="0" x2="0" y2="12" stroke="#d5cbb6" strokeWidth="2" />
                  </pattern>

                  <clipPath id="c1VoidClip">
                    <path d={c1InnerPath} />
                  </clipPath>

                  <clipPath id="c2VoidClip">
                    <rect x={c2Left} y={yGrade} width={c2Right - c2Left} height={yC2Bottom - yGrade} />
                  </clipPath>
                </defs>

                {/* Surrounding Soil */}
                <rect x="0" y={yGrade} width="860" height={392 - yGrade} fill="url(#soilHatch)" />
                <line x1="0" y1={yGrade} x2="860" y2={yGrade} stroke="#a69c86" strokeWidth="1.5" />

                {/* Concrete Pit Outer Shell */}
                <path
                  d={`M 48 ${yGrade} L 758 ${yGrade} L 758 370 L 48 370 Z`}
                  fill="#9ca5af"
                  stroke="#7b8590"
                  strokeWidth="1.5"
                />

                {/* Concrete Top Deck Band with compartment titles */}
                <rect x="48" y={yGrade - 14} width={c1Right - 48} height="14" fill="#6b747e" />
                <rect x={weirLeft} y={yGrade - 14} width={c2Right - weirLeft + 40} height="14" fill="#6b747e" />
                <text x={(c1Left + c1Right) / 2} y={yGrade - 3.5} textAnchor="middle" fill="#ffffff" fontSize="10.5" fontWeight="600">
                  C1 reception / settling
                </text>
                <text x={(c2Left + c2Right) / 2} y={yGrade - 3.5} textAnchor="middle" fill="#ffffff" fontSize="10.5" fontWeight="600">
                  C2 oil
                </text>

                {/* Compartment C1 Air / Void */}
                <path d={c1InnerPath} fill="#f4f6f8" />

                {/* Compartment C1 Stratified Layers (clipped to concrete sump + sloped floor) */}
                <g clipPath="url(#c1VoidClip)">
                  {/* Sludge layer */}
                  {sim.c1SludgeM3 > 0.005 && (
                    <rect
                      x={c1Left}
                      y={yC1SludgeTop}
                      width={c1Right - c1Left}
                      height={Math.max(0, ySumpBot - yC1SludgeTop + 2)}
                      fill="#5c4433"
                    />
                  )}
                  {/* Settled free water layer */}
                  {sim.c1WaterM3 > 0.005 && (
                    <rect
                      x={c1Left}
                      y={yC1Interface}
                      width={c1Right - c1Left}
                      height={Math.max(0, yC1SludgeTop - yC1Interface + 1)}
                      fill="#2378c7"
                    />
                  )}
                  {/* Oil layer (incl. emulsion) */}
                  {sim.c1OilM3 > 0.005 && (
                    <rect
                      x={c1Left}
                      y={yC1Level}
                      width={c1Right - c1Left}
                      height={Math.max(0, yC1Interface - yC1Level + 1)}
                      fill="#c28416"
                    />
                  )}

                  {/* Suspended free-water drops inside C1 oil layer */}
                  {hasDrops &&
                    sim.droplets.map((d, idx) => {
                      const cy = elToSvgY(d.el);
                      if (cy < yC1Level + 2 || cy > yC1Interface - 2) return null;
                      return (
                        <circle
                          key={idx}
                          cx={dropSvgX(d.xFrac)}
                          cy={cy}
                          r={d.dUm > 2500 ? 2.4 : 1.7}
                          fill="#1c5ca1"
                          opacity={0.85}
                        />
                      );
                    })}

                  {/* Active unloading jet from downcomer mouth */}
                  {unloadingActive && (
                    <rect
                      x={198}
                      y={yGrade}
                      width={8}
                      height={Math.max(10, yC1Level - yGrade + 16)}
                      fill="#d99a1e"
                      opacity={0.72}
                    />
                  )}
                </g>

                {/* Compartment C2 Air / Void + Layers */}
                <rect x={c2Left} y={yGrade} width={c2Right - c2Left} height={yC2Bottom - yGrade} fill="#f4f6f8" />
                <g clipPath="url(#c2VoidClip)">
                  {sim.c2SettledWaterM3 > 0.005 && (
                    <rect
                      x={c2Left}
                      y={yC2WaterTop}
                      width={c2Right - c2Left}
                      height={Math.max(0, yC2Bottom - yC2WaterTop)}
                      fill="#2378c7"
                    />
                  )}
                  {sim.c2OilM3 > 0.005 && (
                    <rect
                      x={c2Left}
                      y={yC2Level}
                      width={c2Right - c2Left}
                      height={Math.max(0, yC2WaterTop - yC2Level)}
                      fill="#c28416"
                    />
                  )}
                </g>

                {/* Partition Weir Wall */}
                <rect
                  x={weirLeft}
                  y={yCrest}
                  width={weirRight - weirLeft}
                  height={370 - yCrest}
                  fill="#8e98a2"
                  stroke="#68727d"
                  strokeWidth="1"
                />
                <text x={(weirLeft + weirRight) / 2} y={yCrest - 5} textAnchor="middle" fill="#334155" fontSize="10" fontWeight="600">
                  weir
                </text>

                {/* Cascading Weir Overflow Sheet into C2 */}
                {showWeirOverflow && (
                  <path
                    d={`M ${weirLeft - 2} ${yC1Level} Q ${weirRight + 4} ${yCrest - 2} ${weirRight + 8} ${yC2Level} L ${weirRight + 2} ${yC2Level} Q ${weirRight - 1} ${yCrest + 4} ${weirLeft - 2} ${yCrest} Z`}
                    fill="#d29219"
                    opacity={0.9}
                  />
                )}

                {/* Horizontal Elevation Reference Lines + Right Axis Labels */}
                {[
                  { y: yGrade, label: 'Grade ±0.00', color: '#64748b', dash: '4 3' },
                  { y: yLah, label: 'LAH-101 -0.35', color: sim.lah101Alarm ? '#dc2626' : '#94a3b8', dash: '5 4' },
                  { y: yCrest, label: 'Crest -1.90', color: '#94a3b8', dash: '3 4' },
                  { y: yWpC, label: 'WP-102c -2.30', color: '#cbd5e1', dash: '2 4' },
                  { y: yWpB, label: 'WP-102b -2.60', color: '#cbd5e1', dash: '2 4' },
                  { y: yWpA, label: 'WP-102a -2.90', color: '#cbd5e1', dash: '2 4' },
                  { y: yLsll, label: 'LSLL-103 -3.10', color: '#94a3b8', dash: '3 3' },
                ].map((ref) => (
                  <g key={ref.label}>
                    <line
                      x1={c1Left}
                      y1={ref.y}
                      x2={758}
                      y2={ref.y}
                      stroke={ref.color}
                      strokeWidth={ref.label.startsWith('LAH') && sim.lah101Alarm ? 1.5 : 0.9}
                      strokeDasharray={ref.dash}
                    />
                    <text x={764} y={ref.y + 3.5} fill={ref.color === '#dc2626' ? '#dc2626' : '#475569'} fontSize="10">
                      {ref.label}
                    </text>
                  </g>
                ))}
                <text x={764} y={yC1High + 2} fill="#475569" fontSize="10">
                  C1 floor high -3.19
                </text>
                <text x={764} y={yC2Floor + 10} fill="#475569" fontSize="10">
                  C2 floor -3.30
                </text>
                <text x={764} y={ySumpBot + 3} fill="#475569" fontSize="10">
                  Sludge sump -4.63
                </text>

                {/* Sloped floor text */}
                <text x={355} y={yC1Low + 14} textAnchor="middle" fill="#1e293b" fontSize="10">
                  floor 1:20 to trough
                </text>

                {/* Downcomers BSK-101A/B */}
                <rect
                  x={196}
                  y={14}
                  width={12}
                  height={232}
                  fill={unloadingActive ? '#b97e12' : '#94a3b8'}
                  stroke="#334155"
                  strokeWidth="1"
                />
                {sim.setup.downcomersInService === 2 && (
                  <rect
                    x={214}
                    y={14}
                    width={10}
                    height={232}
                    fill={unloadingActive ? '#b97e12' : '#cbd5e1'}
                    stroke="#475569"
                    strokeWidth="0.9"
                    opacity={0.75}
                  />
                )}
                <text x={232} y={28} fill="#1e293b" fontSize="10.5" fontWeight="500">
                  Downcomers BSK-101A/B • {sim.actualUnloadRateM3h.toFixed(0)} m³/h (oil)
                </text>

                {/* Live C1 & C2 Level / Interface Annotations */}
                <text x={385} y={Math.max(yGrade + 14, yC1Level - 4)} fill="#1e293b" fontSize="10" fontWeight="600">
                  level {sim.c1LevelEl.toFixed(2)}
                </text>
                {sim.c1WaterM3 > 0.05 && (
                  <text x={385} y={Math.min(yC1Low - 4, yC1Interface - 3)} fill="#1e293b" fontSize="10">
                    interface {sim.c1InterfaceEl.toFixed(2)}
                  </text>
                )}
                <text x={552} y={Math.max(yGrade + 14, yC2Level - 4)} fill="#1e293b" fontSize="10" fontWeight="600">
                  {sim.c2LevelEl.toFixed(2)}
                </text>

                {/* WP-102 Cocks (clickable directly!) */}
                <text x={315} y={yWpC - 16} textAnchor="middle" fill="#1e293b" fontSize="10" fontWeight="600">
                  WP-102 cocks
                </text>
                {(
                  [
                    { id: 'c' as WpCock, cx: 315, cy: yWpC, label: 'c' },
                    { id: 'b' as WpCock, cx: 295, cy: yWpB, label: 'b' },
                    { id: 'a' as WpCock, cx: 266, cy: yWpA, label: 'a' },
                  ] as const
                ).map((ck) => {
                  const selected = sim.p102Cock === ck.id;
                  const ph = sim.cockPhase[ck.id];
                  return (
                    <g
                      key={ck.id}
                      className="cursor-pointer"
                      onClick={() => {
                        sim.p102Cock = ck.id;
                        forceRender();
                      }}
                    >
                      <circle
                        cx={ck.cx}
                        cy={ck.cy}
                        r={selected ? 6.5 : 5}
                        fill={COCK_COLOR[ph]}
                        stroke={selected ? '#0f172a' : '#334155'}
                        strokeWidth={selected ? 2.4 : 1.2}
                      />
                      <text x={ck.cx + 9} y={ck.cy + 3.5} fill="#0f172a" fontSize="10" fontWeight={selected ? '700' : '500'}>
                        {ck.label}
                      </text>
                    </g>
                  );
                })}

                {/* U-link HV-115/116 LC (clickable valve) */}
                <g
                  className="cursor-pointer"
                  onClick={() => {
                    sim.uLinkOpen = !sim.uLinkOpen;
                    forceRender();
                  }}
                >
                  <line x1={496} y1={yC1Low - 4} x2={566} y2={yC1Low - 4} stroke="#475569" strokeWidth="3.5" />
                  <polygon
                    points={`522,${yC1Low - 10} 531,${yC1Low - 4} 522,${yC1Low + 2}`}
                    fill={sim.uLinkOpen ? '#16a34a' : '#b91c1c'}
                  />
                  <polygon
                    points={`540,${yC1Low - 10} 531,${yC1Low - 4} 540,${yC1Low + 2}`}
                    fill={sim.uLinkOpen ? '#16a34a' : '#b91c1c'}
                  />
                  <text x={531} y={yC1Low + 15} textAnchor="middle" fill="#1e293b" fontSize="9.5" fontWeight="600">
                    U-link HV-115/116 {sim.uLinkOpen ? 'OPEN' : 'LC'}
                  </text>
                </g>

                {/* P-101 Sludge Suction Pipe & Arrow */}
                <line x1={157} y1={ySumpBot} x2={157} y2={370} stroke="#334155" strokeWidth="2.5" />
                <polygon points="82,364 96,356 96,372" fill={sim.p101On ? '#16a34a' : '#1e293b'} />
                <polygon points="116,364 102,356 102,372" fill={sim.p101On ? '#16a34a' : '#1e293b'} />
                <text x={96} y={383} textAnchor="middle" fill="#1e293b" fontSize="10" fontWeight="600">
                  P-101 → {sim.p101Target === 'skip' ? 'skip' : 'recycle'}
                </text>

                {/* P-103 Oil Transfer Suction Pipe & Arrow */}
                <line x1={704} y1={yC2Bottom} x2={704} y2={370} stroke="#334155" strokeWidth="2.5" />
                <polygon points="695,364 709,356 709,372" fill={sim.p103Active ? '#16a34a' : '#1e293b'} />
                <polygon points="736,364 722,356 722,372" fill={sim.p103Active ? '#16a34a' : '#1e293b'} />
                <text x={715} y={383} textAnchor="middle" fill="#1e293b" fontSize="10" fontWeight="600">
                  P-103 → PS-02
                </text>
              </svg>
            </div>
          </section>

          {/* Pump & Valve Control Cards Grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {/* 1. Tanker Unloading */}
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#17395c]">Tanker unloading</h3>
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    sim.tankerStatus === 'unloading'
                      ? 'bg-emerald-600'
                      : sim.tankerStatus === 'waiting_sop' || sim.tankerStatus === 'changeover'
                        ? 'bg-amber-500'
                        : 'bg-slate-400'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  sim.tankerValveOpen = !sim.tankerValveOpen;
                  forceRender();
                }}
                className={`mb-2.5 w-full cursor-pointer rounded px-2.5 py-1.5 text-xs font-semibold text-white transition-colors ${
                  sim.tankerValveOpen ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-slate-600 hover:bg-slate-700'
                }`}
              >
                {sim.tankerValveOpen ? 'Close tanker valve' : 'Open tanker valve'}
              </button>
              <dl className="space-y-1 text-xs">
                <KV label="Status" value={statusLabel} valueClass={statusBadgeColor} />
                <KV label="Tanker" value={`${sim.currentTanker} of ${sim.setup.numTankers}`} />
                <KV
                  label="This tanker, m³"
                  value={`${sim.tankerDischargedM3.toFixed(1)} / ${sim.tankerTotalM3.toFixed(1)}`}
                />
                <KV label="Actual rate, m³/h" value={sim.actualUnloadRateM3h.toFixed(0)} />
                <KV label="Downcomer capacity, m³/h" value={`${sim.downcomerCapM3h.toFixed(0)} (oil)`} />
              </dl>
            </div>

            {/* 2. P-102 Water Draw-Off */}
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#17395c]">P-102 water draw-off</h3>
                <span className={`h-2.5 w-2.5 rounded-full ${sim.p102Active ? 'bg-emerald-600' : 'bg-slate-300'}`} />
              </div>

              <div className="space-y-2 text-xs">
                <div className="grid grid-cols-[68px_1fr] items-center gap-2">
                  <span className="text-slate-600">Mode</span>
                  <select
                    value={sim.p102Mode}
                    onChange={(e) => {
                      sim.p102Mode = e.target.value as P102Mode;
                      recomputeDerived(sim);
                      forceRender();
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                  >
                    <option value="auto_lit107">AUTO on LIT-107</option>
                    <option value="manual">Manual</option>
                    <option value="off">Off</option>
                  </select>
                </div>

                {sim.p102Mode === 'manual' ? (
                  <button
                    type="button"
                    onClick={() => {
                      sim.p102ManualOn = !sim.p102ManualOn;
                      forceRender();
                    }}
                    className={`w-full cursor-pointer rounded px-2.5 py-1.5 text-xs font-semibold text-white transition-colors ${
                      sim.p102ManualOn ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-[#1f62a8] hover:bg-[#174e87]'
                    }`}
                  >
                    {sim.p102ManualOn ? 'Stop P-102' : 'Start P-102'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className={`w-full rounded border px-2.5 py-1.5 text-xs font-medium ${
                      sim.p102Active
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-500'
                    }`}
                  >
                    {sim.p102Mode === 'off' ? 'OFF' : sim.p102Active ? 'Running (AUTO)' : 'Waiting (AUTO)'}
                  </button>
                )}

                <NumRow
                  label="Flow, m³/h"
                  value={setupDraft.p102FlowSet}
                  min={5}
                  max={120}
                  step={1}
                  onChange={(v) => updateLiveSetup('p102FlowSet', Math.max(5, v))}
                />

                <div className="grid grid-cols-[68px_1fr] items-center gap-2">
                  <span className="text-slate-600">Draw-off</span>
                  <select
                    value={sim.p102Cock}
                    onChange={(e) => {
                      sim.p102Cock = e.target.value as WpCock;
                      forceRender();
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                  >
                    <option value="a">WP-102a (-2.90)</option>
                    <option value="b">WP-102b (-2.60)</option>
                    <option value="c">WP-102c (-2.30)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 3. P-101 Sludge / Bottom */}
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#17395c]">P-101 sludge / bottom</h3>
                <span className={`h-2.5 w-2.5 rounded-full ${sim.p101On ? 'bg-emerald-600' : 'bg-slate-300'}`} />
              </div>

              <div className="space-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    sim.p101On = !sim.p101On;
                    forceRender();
                  }}
                  className={`w-full cursor-pointer rounded border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    sim.p101On
                      ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {sim.p101On ? 'Stop' : 'Start'}
                </button>

                <NumRow
                  label="Flow, m³/h"
                  value={setupDraft.p101FlowSet}
                  min={5}
                  max={100}
                  step={1}
                  onChange={(v) => updateLiveSetup('p101FlowSet', Math.max(5, v))}
                />

                <div className="grid grid-cols-[54px_1fr] items-center gap-2">
                  <span className="text-slate-600">To</span>
                  <select
                    value={sim.p101Target}
                    onChange={(e) => {
                      sim.p101Target = e.target.value as P101Target;
                      forceRender();
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                  >
                    <option value="skip">Sludge skip</option>
                    <option value="recycle">Recycle</option>
                  </select>
                </div>

                <KV
                  label="Sludge in C1, m³ / time"
                  value={`${sim.c1SludgeM3.toFixed(1)} / ${sludgeHr} h ${String(sludgeMin).padStart(2, '0')} min`}
                />
              </div>
            </div>

            {/* 4. P-103 Oil Transfer -> PS-02 */}
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#17395c]">P-103 → PS-02</h3>
                <span className={`h-2.5 w-2.5 rounded-full ${sim.p103Active ? 'bg-emerald-600' : 'bg-slate-300'}`} />
              </div>

              <div className="space-y-2 text-xs">
                <div className="grid grid-cols-[54px_1fr] items-center gap-2">
                  <span className="text-slate-600">Mode</span>
                  <select
                    value={sim.p103Mode}
                    onChange={(e) => {
                      sim.p103Mode = e.target.value as P103Mode;
                      recomputeDerived(sim);
                      forceRender();
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                  >
                    <option value="auto_lsll103">AUTO on LSLL-103</option>
                    <option value="manual">Manual</option>
                    <option value="off">Off</option>
                  </select>
                </div>

                {sim.p103Mode === 'manual' ? (
                  <button
                    type="button"
                    onClick={() => {
                      sim.p103ManualOn = !sim.p103ManualOn;
                      forceRender();
                    }}
                    className={`w-full cursor-pointer rounded px-2.5 py-1.5 text-xs font-semibold text-white transition-colors ${
                      sim.p103ManualOn ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-[#1f62a8] hover:bg-[#174e87]'
                    }`}
                  >
                    {sim.p103ManualOn ? 'Stop P-103' : 'Start P-103'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className={`w-full rounded border px-2.5 py-1.5 text-xs font-medium ${
                      sim.p103Active
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-500'
                    }`}
                  >
                    {sim.p103Mode === 'off' ? 'OFF' : sim.p103Active ? 'Running (AUTO)' : 'Waiting (LSLL-103)'}
                  </button>
                )}

                <NumRow
                  label="Flow, m³/h"
                  value={setupDraft.p103FlowSet}
                  min={5}
                  max={120}
                  step={1}
                  onChange={(v) => updateLiveSetup('p103FlowSet', Math.max(5, v))}
                />

                <KV label="C2 above LSLL, m³" value={sim.c2AboveLsllM3.toFixed(1)} />
              </div>
            </div>
          </div>
        </main>

        {/* RIGHT COLUMN: LIVE RESULTS */}
        <aside className="flex flex-col rounded-lg border border-slate-200 bg-white p-3 lg:overflow-y-auto">
          <div className="mb-2 border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-[#17395c]">
            LIVE RESULTS
          </div>

          {/* Hero C2 Oil Water Metric */}
          <div className="border-b border-slate-200 pb-3">
            <div className="text-xs font-bold text-slate-800">Water in the oil of C2 (vol %)</div>
            <div className="mono mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {sim.c2WaterTotalOilPct.toFixed(1)} %
            </div>
            <div className="mt-1 text-[11px] leading-snug text-slate-500">
              emulsified {sim.c2WaterEmulPct.toFixed(1)} % + suspended free water {sim.c2WaterSuspPct.toFixed(1)} % | settled at C2
              bottom {sim.c2SettledWaterM3.toFixed(2)} m³
            </div>
          </div>

          {/* Compartment C1 */}
          <div className="border-b border-slate-200 py-2.5">
            <h3 className="mb-1.5 text-xs font-bold text-slate-900">Compartment C1</h3>
            <dl className="space-y-1 text-xs">
              <KV label="Liquid level EL, m" value={sim.c1LevelEl.toFixed(2)} />
              <KV label="Interface EL, m" value={sim.c1InterfaceEl.toFixed(2)} />
              <KV label="Sludge top EL, m" value={sim.c1SludgeTopEl.toFixed(2)} />
              <KV label="Sludge, m³" value={sim.c1SludgeM3.toFixed(1)} />
              <KV label="Settled water, m³" value={sim.c1WaterM3.toFixed(1)} />
              <KV label="Oil layer, m³ (thickness m)" value={`${sim.c1OilM3.toFixed(1)} (${sim.c1OilThickness.toFixed(2)})`} />
              <KV label="Water in C1 oil layer, vol %" value={sim.c1WaterInOilPct.toFixed(1)} />
              <KV label="Suspended free water, m³" value={sim.c1SuspWaterM3.toFixed(2)} />
            </dl>
          </div>

          {/* Compartment C2 */}
          <div className="border-b border-slate-200 py-2.5">
            <h3 className="mb-1.5 text-xs font-bold text-slate-900">Compartment C2</h3>
            <dl className="space-y-1 text-xs">
              <KV label="Liquid level EL, m" value={sim.c2LevelEl.toFixed(2)} />
              <KV label="Oil layer, m³" value={sim.c2OilM3.toFixed(1)} />
              <KV label="Settled water at bottom, m³" value={sim.c2SettledWaterM3.toFixed(2)} />
              <KV label="Total water incl. bottom, vol %" value={sim.c2TotalWaterInclBottomPct.toFixed(1)} />
              <KV label="Above LSLL-103, m³" value={sim.c2AboveLsllM3.toFixed(1)} />
            </dl>
          </div>

          {/* Separation in C1 (now) */}
          <div className="pt-2.5">
            <h3 className="mb-1.5 text-xs font-bold text-slate-900">Separation in C1 (now)</h3>
            <dl className="space-y-1 text-xs">
              <KV label="Oil viscosity, cP" value={sim.oilViscCp.toFixed(0)} />
              <KV label="Δρ water - oil, kg/m³" value={sim.deltaRho.toFixed(0)} />
              <KV label="Flow over weir, m³/h" value={sim.weirFlowM3h.toFixed(1)} />
              <KV label="Surface loading Q/A(C1), m/h" value={sim.surfaceLoadingMh.toFixed(2)} />
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}

function NumRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="grid grid-cols-[1fr_76px] items-center gap-2">
      <span className="leading-snug text-slate-600">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = parseFloat(e.target.value);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className="mono w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 tabular-nums focus:border-[#1f62a8] focus:outline-none"
      />
    </label>
  );
}

function KV({ label, value, valueClass = 'text-slate-900' }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-slate-600">{label}</dt>
      <dd className={`mono font-bold tabular-nums ${valueClass}`}>{value}</dd>
    </div>
  );
}
