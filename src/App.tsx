import { useCallback, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Eye, Flame, Hand, Layers, Moon, RotateCw, Sun, Sunrise, X } from 'lucide-react';
import ElectricalFireDrawer from './components/ElectricalFireDrawer';
import T101SimulatorModal from './components/T101SimulatorModal';
import { CUTAWAY_UNITS, findCutawayForTag, getCutawayUnit } from './scene/cutawayData';
import { CAMERA_VIEWS, HOTSPOTS_360, PFD_LEGEND } from './scene/plantData';
import PlantStage from './scene/PlantStage';
import { createInitialT101State, DEFAULT_T101_SETUP } from './sim/t101Sim';
import type { CutawayUnitId, EquipmentInfo, LightingMode, PlantController, ProductLoadingPoint, QualityMode } from './scene/types';

export default function App() {
  const controllerRef = useRef<PlantController | null>(null);
  const [ready, setReady] = useState(false);

  const [selected, setSelected] = useState<EquipmentInfo | null>(null);
  const [activeView, setActiveView] = useState('overview');
  const [lighting, setLighting] = useState<LightingMode>('day');
  const [quality, setQuality] = useState<QualityMode>('ultra');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [ctlOpen, setCtlOpen] = useState(false);
  const [tour360Open, setTour360Open] = useState(false);
  const [cutawayMenuOpen, setCutawayMenuOpen] = useState(false);
  const [pitEmpty, setPitEmpty] = useState(false);
  const [cutawayState, setCutawayState] = useState<{ unit: CutawayUnitId | null; partIndex: number }>({
    unit: null,
    partIndex: 0,
  });
  const [t101SimOpen, setT101SimOpen] = useState(false);
  const t101StateRef = useRef(createInitialT101State(DEFAULT_T101_SETUP));

  // Toggles state
  const [autoRot, setAutoRot] = useState(true);
  const [flowOn, setFlowOn] = useState(true);
  const [xRay, setXRay] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [showZones, setShowZones] = useState(true);
  const [showFence, setShowFence] = useState(true);
  const [showGreen, setShowGreen] = useState(true);
  const [cabsOpen, setCabsOpen] = useState(false);
  const [procOverlay, setProcOverlay] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [prodMode, setProdMode] = useState<ProductLoadingPoint>('front');

  const [view360, setView360] = useState<{ active: boolean; set: 'pit' | 'mcc'; hotspotIndex: number }>({
    active: false,
    set: 'pit',
    hotspotIndex: 0,
  });

  const handleReady = useCallback((ctrl: PlantController) => {
    controllerRef.current = ctrl;
    setReady(true);
  }, []);

  const handleSelectView = (viewId: string) => {
    setActiveView(viewId);
    setAutoRot(false);
    controllerRef.current?.selectView(viewId);
  };

  const handleLighting = (mode: LightingMode) => {
    setLighting(mode);
    controllerRef.current?.setLightingMode(mode);
  };

  const handleProductMode = (mode: ProductLoadingPoint) => {
    setProdMode(mode);
    setAutoRot(false);
    controllerRef.current?.setProductLoadingPoint(mode);
    controllerRef.current?.focusProductOperation();
  };

  const handleWatchUnload = () => {
    setAutoRot(false);
    setActiveView('ps01');
    controllerRef.current?.focusUnloadingOperation();
  };

  const handleWatchLoad = () => {
    setAutoRot(false);
    setActiveView(prodMode === 'front' ? 'ld_front' : 'ld_tanks');
    controllerRef.current?.focusProductOperation();
  };

  const statusColor = (s: EquipmentInfo['status']) => {
    if (s === 'HOLD') return 'text-red-700 border-red-300 bg-red-50/70';
    if (s === 'CLOSED') return 'text-emerald-700 border-emerald-300 bg-emerald-50/70';
    if (s === 'FIN') return 'text-amber-800 border-amber-300 bg-amber-50/70';
    return 'text-slate-600 border-slate-300 bg-slate-50';
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden select-none" dir="rtl">
      {/* Full-Bleed 3D WebGL Stage */}
      <PlantStage
        onReady={handleReady}
        onSelectEquipment={setSelected}
        on360Change={setView360}
        onViewChange={setActiveView}
        onAutoRotateChange={setAutoRot}
        onPitEmptyChange={setPitEmpty}
        onCutawayChange={setCutawayState}
        onQualityChange={setQuality}
      />

      {/* Minimal Top Bar */}
      <header className="hud-surface fixed inset-x-4 top-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="mono text-sm font-semibold tracking-wider text-slate-900 whitespace-nowrap shrink-0">
            SEVERO WM OIL
          </span>
          <span className="hidden text-xs text-slate-500 sm:inline truncate">
            مصنع تحويل الزيت البحري المستعمل إلى وقود أفران الأسمنت · 200 طن/يوم · Rev P4 / PFD P8
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Quick-Watch Active Tanker Emptying & Filling */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleWatchUnload}
              className="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 whitespace-nowrap transition-colors hover:bg-amber-600 hover:text-white"
            >
              شاهد التفريغ (T-101)
            </button>
            <button
              type="button"
              onClick={handleWatchLoad}
              className="cursor-pointer rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 whitespace-nowrap transition-colors hover:bg-emerald-700 hover:text-white"
            >
              شاهد التعبئة (المنتج)
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setTour360Open(false);
                  setCutawayMenuOpen((v) => !v);
                }}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  cutawayState.unit || cutawayMenuOpen
                    ? 'border-sky-700 bg-sky-700 text-white'
                    : 'border-sky-400 bg-sky-50 text-sky-950 hover:bg-sky-700 hover:text-white'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                {cutawayState.unit ? `تشريح: ${getCutawayUnit(cutawayState.unit).shortTitle}` : 'تشريح الوحدات والأجزاء'}
                <ChevronDown className="h-3 w-3" />
              </button>

              {cutawayMenuOpen && (
                <div className="hud-surface absolute right-0 top-10 z-30 w-72 rounded-xl border border-slate-200 p-1.5 shadow-lg">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-500">
                    <span>اختر الوحدة لتشريحها وعرض أجزائها:</span>
                    {cutawayState.unit && (
                      <button
                        type="button"
                        onClick={() => {
                          setCutawayMenuOpen(false);
                          controllerRef.current?.exitCutaway();
                        }}
                        className="cursor-pointer text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        إغلاق
                      </button>
                    )}
                  </div>
                  <div className="flex max-h-80 flex-col gap-0.5 overflow-y-auto thin-scroll">
                    {CUTAWAY_UNITS.map((unit) => {
                      const active = cutawayState.unit === unit.id;
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() => {
                            setCutawayMenuOpen(false);
                            setDockCollapsed(false);
                            controllerRef.current?.focusCutawayUnit(unit.id, 0);
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right text-xs transition-colors ${
                            active
                              ? 'bg-sky-700 font-semibold text-white'
                              : 'font-medium text-slate-800 hover:bg-sky-50 hover:text-sky-950'
                          }`}
                        >
                          <span className="truncate">{unit.shortTitle}</span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                              active ? 'bg-sky-800 text-sky-100' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {unit.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setT101SimOpen(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#1f62a8] bg-[#132943] px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#1f62a8]"
            >
              <Activity className="h-3.5 w-3.5 text-amber-400" />
              محاكي حفرة T-101 (فصل وضخ)
            </button>
          </div>

          {/* Clear 360 Rotation vs Normal Stationary Mode + Interior 360 Selector */}
          <div className="relative flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100/90 p-0.5">
            <button
              type="button"
              onClick={() => controllerRef.current?.setAutoRotate(true)}
              className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                autoRot ? 'bg-[#c2501a] text-white shadow-xs' : 'text-slate-700 hover:bg-white'
              }`}
              title="تشغيل الدوران التلقائي 360 درجة"
            >
              <RotateCw className="h-3.5 w-3.5" />
              دوران 360°
            </button>
            <button
              type="button"
              onClick={() => controllerRef.current?.setAutoRotate(false)}
              className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                !autoRot ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-700 hover:bg-white'
              }`}
              title="إيقاف الدوران والتحكم العادي بالماوس"
            >
              <Hand className="h-3.5 w-3.5" />
              توقف (عادي)
            </button>

            {view360.active ? (
              <button
                type="button"
                onClick={() => {
                  setTour360Open(false);
                  controllerRef.current?.exit360(true);
                }}
                className="flex cursor-pointer items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-red-700"
              >
                <X className="h-3.5 w-3.5" />
                خروج من 360°
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTour360Open((v) => !v)}
                className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                  tour360Open ? 'bg-sky-700 text-white' : 'bg-white text-slate-800 hover:bg-sky-50'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-sky-600" />
                أماكن 360°
                <ChevronDown className="h-3 w-3" />
              </button>
            )}

            {tour360Open && !view360.active && (
              <div className="hud-surface absolute left-0 top-10 z-30 w-52 rounded-xl border border-slate-200 p-1.5 shadow-lg">
                <div className="px-2 py-1 text-[11px] font-bold text-slate-500">اختر نقطة عرض 360° بالداخل:</div>
                <div className="flex flex-col gap-0.5">
                  {[
                    { idx: 11, label: 'شكل الحفرة من جوه والميل 1:20' },
                    { idx: 10, label: 'الحفرة كلها T-101 (من فوق)' },
                    { idx: 8, label: 'حوض استقبال 1' },
                    { idx: 9, label: 'حوض استقبال 2' },
                    { idx: 0, label: 'غرفة الطرمبات (تحت الأرض)' },
                    { idx: 4, label: 'غرفة التحكم واللوحات MCC' },
                    { idx: 5, label: 'مكتب التشغيل (غرفة التحكم)' },
                  ].map((spot) => (
                    <button
                      key={spot.idx}
                      type="button"
                      onClick={() => {
                        setTour360Open(false);
                        controllerRef.current?.enter360(spot.idx);
                      }}
                      className="cursor-pointer rounded-lg px-2.5 py-1.5 text-right text-xs font-medium text-slate-800 hover:bg-[#c2501a] hover:text-white"
                    >
                      {spot.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Product Tanker Loading Pipe Switcher (2 Options) */}
          <div
            className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 p-0.5"
            role="group"
            aria-label="ماسورة تحميل المنتج"
          >
            <span className="px-2 text-[11px] font-semibold text-emerald-900 whitespace-nowrap">تحميل المنتج:</span>
            <button
              type="button"
              onClick={() => handleProductMode('front')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                prodMode === 'front' ? 'bg-emerald-700 text-white shadow-xs' : 'text-emerald-900 hover:bg-white/80'
              }`}
            >
              ماسورة أول المصنع
            </button>
            <button
              type="button"
              onClick={() => handleProductMode('tanks')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                prodMode === 'tanks' ? 'bg-emerald-700 text-white shadow-xs' : 'text-emerald-900 hover:bg-white/80'
              }`}
            >
              ماسورة جنب التانكات
            </button>
          </div>

          {/* Lighting Time-of-Day Switcher */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5" role="group" aria-label="الإضاءة">
            <button
              type="button"
              onClick={() => handleLighting('day')}
              className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                lighting === 'day' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              نهار
            </button>
            <button
              type="button"
              onClick={() => handleLighting('sunset')}
              className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                lighting === 'sunset' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sunrise className="h-3.5 w-3.5 text-orange-500" />
              غروب
            </button>
            <button
              type="button"
              onClick={() => handleLighting('night')}
              className={`flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                lighting === 'night' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="h-3.5 w-3.5 text-sky-400" />
              ليل
            </button>
          </div>

          {/* Graphics Quality Level Switcher */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5" role="group" aria-label="جودة الرسم">
            <span className="px-1.5 text-[11px] font-semibold text-slate-600 whitespace-nowrap">الجودة:</span>
            {(
              [
                { id: 'standard', label: 'عادي' },
                { id: 'high', label: 'عالي' },
                { id: 'ultra', label: 'فائق' },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setQuality(q.id);
                  controllerRef.current?.setQualityMode(q.id);
                }}
                className={`cursor-pointer rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  quality === q.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLegendOpen((v) => !v)}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              legendOpen
                ? 'border-[#c2501a] bg-[#c2501a] text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:border-[#c2501a]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            مفتاح الخطوط
          </button>

          <button
            type="button"
            onClick={() => setCtlOpen((v) => !v)}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              ctlOpen
                ? 'border-[#c2501a] bg-[#c2501a] text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:border-[#c2501a]'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            الكهرباء والإطفاء
          </button>
        </div>
      </header>

      {/* PFD Legend Popover (Toggleable so center viewport stays open) */}
      {legendOpen && (
        <aside className="hud-surface fixed right-4 top-16 z-20 w-56 rounded-xl p-3 text-xs">
          <div className="mb-2 flex items-center justify-between font-semibold text-slate-800">
            <span>مفتاح الخطوط (من الـPFD)</span>
            <button
              type="button"
              onClick={() => setLegendOpen(false)}
              className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-200/60"
              aria-label="إغلاق المفتاح"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="space-y-1.5">
            {PFD_LEGEND.map((item) => (
              <li key={item.label} className="flex items-center gap-2 text-slate-700">
                <span className="h-1.5 w-6 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {/* Selected Equipment Inspector */}
      {selected && (
        <aside
          className="hud-surface fixed right-4 top-16 z-20 max-h-[calc(100vh-220px)] w-[min(340px,calc(100vw-32px))] overflow-y-auto rounded-xl p-3.5"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="mono text-xs font-semibold tracking-wider text-[#c2501a]">{selected.tag}</div>
              <h2 className="mt-0.5 text-sm font-semibold leading-snug text-slate-900">{selected.name}</h2>
              <span className={`mono mt-1.5 inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${statusColor(selected.status)}`}>
                {selected.status}
              </span>
            </div>
            <button
              type="button"
              onClick={() => controllerRef.current?.clearSelection()}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
            {selected.rows.map(([k, v], i) => (
              <div key={i} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd className="tabular-nums text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>

          {selected.note && <p className="mt-2.5 text-[11px] text-slate-500">{selected.note}</p>}

          {selected.canEnter && (
            <button
              type="button"
              onClick={() => controllerRef.current?.enterSelectedInside()}
              className="mt-3 w-full cursor-pointer rounded-lg bg-[#c2501a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#a74213]"
            >
              {selected.enterLabel || 'دخول من الداخل'}
            </button>
          )}
          {(() => {
            const matchedCutaway = findCutawayForTag(selected.tag);
            if (!matchedCutaway) return null;
            return (
              <button
                type="button"
                onClick={() => {
                  setDockCollapsed(false);
                  controllerRef.current?.focusCutawayUnit(matchedCutaway.id, 0);
                }}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <Eye className="h-3.5 w-3.5" />
                تشريح وعرض كل الأجزاء الداخلية ({matchedCutaway.parts.length})
              </button>
            );
          })()}
          {(selected.tag === 'BASIN-101A' ||
            selected.tag === 'BASIN-101B' ||
            selected.tag === 'HOP-101' ||
            selected.tag.startsWith('T-101')) && (
            <button
              type="button"
              onClick={() => setT101SimOpen(true)}
              className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#132943] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1f62a8]"
            >
              <Activity className="h-3.5 w-3.5 text-amber-400" />
              فتح محاكي الفصل والضخ (T-101)
            </button>
          )}
        </aside>
      )}

      {/* Electrical & Fire Control Drawer */}
      <ElectricalFireDrawer open={ctlOpen} onClose={() => setCtlOpen(false)} controller={controllerRef.current} />

      {/* Interactive T-101 Separation & Pumping Simulator */}
      <T101SimulatorModal open={t101SimOpen} onClose={() => setT101SimOpen(false)} stateRef={t101StateRef} />

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="fixed bottom-3 left-1/2 z-20 flex w-[min(1040px,95vw)] -translate-x-1/2 flex-col items-center gap-1.5">
        {/* Collapse / Expand Toggle Pill Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="hud-surface flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:text-slate-950"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              إظهار أدوات التحكم
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              إخفاء الأدوات
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="flex w-full flex-col items-center gap-1.5">
            {/* Dynamic Cutaway Parts Navigation Bar (All 8 Compartmentalized Units) */}
            {cutawayState.unit && (() => {
              const activeDef = getCutawayUnit(cutawayState.unit);
              const activePart = activeDef.parts[cutawayState.partIndex] || activeDef.parts[0];
              return (
                <div className="hud-surface flex max-w-full flex-col gap-1 rounded-xl border border-sky-300 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-sky-900">
                      تشريح: {activeDef.title} — {activePart?.hint}
                    </span>
                    <span className="text-slate-500">حرّك الماوس للدوران بحرية حول كل جزء</span>
                  </div>
                  <div className="thin-scroll flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5">
                    {activeDef.parts.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => controllerRef.current?.focusCutawayUnit(activeDef.id, idx)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                          cutawayState.partIndex === idx
                            ? 'border-sky-700 bg-sky-700 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                    {activeDef.supportsLiquids && (
                      <button
                        type="button"
                        onClick={() => controllerRef.current?.setPitEmptyView(!pitEmpty)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                          pitEmpty
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:border-amber-600'
                        }`}
                      >
                        {pitEmpty ? 'إظهار السوائل' : 'إخفاء السوائل'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => controllerRef.current?.exitCutaway()}
                      className="cursor-pointer rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white hover:bg-slate-800"
                    >
                      إغلاق التشريح
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* 360 Interior Navigation Bar (shown only when inside Pit / Control Room) */}
            {view360.active && (
              <div className="hud-surface thin-scroll flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl px-2.5 py-1.5">
                <span className="whitespace-nowrap px-1.5 text-[11px] text-slate-500">
                  اسحب للنظر 360° · العجلة للتقريب
                </span>
                {HOTSPOTS_360.map((h, idx) =>
                  h.set === view360.set ? (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => controllerRef.current?.enter360(idx)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs whitespace-nowrap transition-colors ${
                        view360.hotspotIndex === idx
                          ? 'border-[#c2501a] bg-[#c2501a] text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:border-[#c2501a]'
                      }`}
                    >
                      {h.label}
                    </button>
                  ) : null
                )}
                {view360.set === 'pit' && (
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.setPitEmptyView(!pitEmpty)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      pitEmpty
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:border-amber-600'
                    }`}
                  >
                    {pitEmpty ? 'إظهار السوائل داخل الحفرة' : 'تفريغ السائل (كشف الميل والقاع)'}
                  </button>
                )}
                {view360.set === 'mcc' && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !cabsOpen;
                      setCabsOpen(next);
                      controllerRef.current?.setCabinetsOpen(next);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs whitespace-nowrap text-slate-800 hover:border-[#c2501a]"
                  >
                    {cabsOpen ? 'غلق اللوحات' : 'فتح كل اللوحات'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => controllerRef.current?.exit360(true)}
                  className="cursor-pointer rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white hover:bg-slate-800"
                >
                  خروج من 360°
                </button>
              </div>
            )}

            {/* Toggles Row */}
            <div className="hud-surface thin-scroll flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl px-2.5 py-1.5 text-xs">
              <ToggleChip
                label="دوران 360°"
                checked={autoRot}
                onChange={(v) => {
                  setAutoRot(v);
                  controllerRef.current?.setAutoRotate(v);
                }}
              />
              <ToggleChip
                label="حركة السوائل"
                checked={flowOn}
                onChange={(v) => {
                  setFlowOn(v);
                  controllerRef.current?.setFlowEnabled(v);
                }}
              />
              <ToggleChip
                label="كشف الداخل"
                checked={xRay}
                onChange={(v) => {
                  setXRay(v);
                  controllerRef.current?.setXRay(v);
                }}
              />
              <ToggleChip
                label="الأسماء"
                checked={showLabels}
                onChange={(v) => {
                  setShowLabels(v);
                  controllerRef.current?.setShowAllLabels(v);
                }}
              />
              <ToggleChip
                label="مناطق PFD"
                checked={showZones}
                onChange={(v) => {
                  setShowZones(v);
                  controllerRef.current?.setShowZones(v);
                }}
              />
              <ToggleChip
                label="السور"
                checked={showFence}
                onChange={(v) => {
                  setShowFence(v);
                  controllerRef.current?.setShowFence(v);
                }}
              />
              <ToggleChip
                label="التشجير"
                checked={showGreen}
                onChange={(v) => {
                  setShowGreen(v);
                  controllerRef.current?.setShowGreen(v);
                }}
              />
              <ToggleChip
                label="فتح اللوحات"
                checked={cabsOpen}
                onChange={(v) => {
                  setCabsOpen(v);
                  controllerRef.current?.setCabinetsOpen(v);
                }}
              />
              <ToggleChip
                label="التسخين · الفصل · الصرف"
                checked={procOverlay}
                onChange={(v) => {
                  setProcOverlay(v);
                  controllerRef.current?.setProcessOverlay(v);
                }}
              />
              <label className="flex shrink-0 items-center gap-2 px-1.5 text-slate-700">
                <span>السرعة</span>
                <input
                  type="range"
                  min="0.2"
                  max="3"
                  step="0.1"
                  value={speed}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setSpeed(val);
                    controllerRef.current?.setSpeed(val);
                  }}
                  className="w-20 accent-[#c2501a]"
                />
              </label>
            </div>

            {/* Camera Views Row */}
            <div className="hud-surface thin-scroll flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl px-2.5 py-1.5">
              {CAMERA_VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectView(v.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    activeView === v.id
                      ? 'border-[#c2501a] bg-[#c2501a] text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-[#c2501a]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Initial Loading Overlay */}
      {!ready && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#d9e4ee] text-sm font-medium text-slate-700">
          جاري بناء المجسم الصناعي ثلاثي الأبعاد…
        </div>
      )}
    </div>
  );
}

function ToggleChip({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 whitespace-nowrap transition-colors ${
        checked ? 'border-[#c2501a] bg-[#c2501a]/10 text-slate-900' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-[#c2501a]"
      />
      <span>{label}</span>
    </label>
  );
}
