import { useEffect, useState } from 'react';
import { Flame, Power, ShieldAlert, Sun, VolumeX, X } from 'lucide-react';
import type { ControlSnapshot, PlantController } from '../scene/types';

interface ElectricalFireDrawerProps {
  open: boolean;
  onClose: () => void;
  controller: PlantController | null;
}

export default function ElectricalFireDrawer({ open, onClose, controller }: ElectricalFireDrawerProps) {
  const [snap, setSnap] = useState<ControlSnapshot | null>(null);

  useEffect(() => {
    if (!open || !controller) return;
    setSnap(controller.getSnapshot());
    const timer = window.setInterval(() => {
      setSnap(controller.getSnapshot());
    }, 350);
    return () => window.clearInterval(timer);
  }, [open, controller]);

  if (!open || !snap || !controller) return null;

  const refresh = () => setSnap(controller.getSnapshot());

  return (
    <div
      className="hud-surface fixed left-4 top-16 z-30 max-h-[75vh] w-[min(340px,calc(100vw-32px))] overflow-y-auto rounded-xl p-3.5 text-[13px]"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Power className="h-4 w-4 text-[#c2501a]" />
          <span>لوحة التحكم: الكهرباء والإطفاء</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900"
          aria-label="إغلاق"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Electrical Power Section */}
      <section className="mt-3">
        <h4 className="mb-1.5 text-xs font-semibold text-slate-600">التغذية الكهربائية (MCC)</h4>
        <div className="flex items-center justify-between border-b border-slate-200/70 py-1.5">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${snap.mainOn ? 'bg-emerald-600' : 'bg-red-600'}`} />
            <span className="font-medium text-slate-900">القاطع الرئيسي MAIN</span>
          </div>
          <button
            type="button"
            onClick={() => {
              controller.setMainPower(!snap.mainOn);
              refresh();
            }}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-white transition-colors ${
              snap.mainOn ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-red-700 hover:bg-red-800'
            }`}
          >
            {snap.mainOn ? 'مشغّل · فصل' : 'مفصول · تشغيل'}
          </button>
        </div>

        <div className="divide-y divide-slate-200/60">
          {snap.cabs.map((c) => {
            const active = c.on && snap.mainOn;
            return (
              <div key={c.idx} className="flex items-center justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${active ? 'bg-emerald-600' : 'bg-red-600'}`} />
                    <span className="mono text-xs font-semibold text-slate-900">{c.tag}</span>
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{c.load}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    controller.setMccPower(c.idx, !c.on);
                    refresh();
                  }}
                  className={`shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-white transition-colors ${
                    c.on ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {c.on ? 'فصل' : 'تشغيل'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Fire Fighting System */}
      <section className="mt-4">
        <div className="mb-1.5 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Flame className="h-3.5 w-3.5 text-red-600" />
            <span>نظام مكافحة الحريق</span>
          </h4>
          <span className={`mono text-xs font-semibold ${snap.fire.alarm ? 'text-red-700' : 'text-emerald-700'}`}>
            {snap.fire.state}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-slate-100/90 px-2.5 py-2 text-xs">
          <span className="tabular-nums text-slate-700">
            طلمبات الإطفاء · {snap.fire.press.toFixed(1)} bar · الخزان {Math.round(snap.fire.level * 100)}%
          </span>
          <button
            type="button"
            onClick={() => {
              controller.setFirePumps(!snap.fire.pumps);
              refresh();
            }}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              snap.fire.pumps ? 'bg-emerald-700 text-white' : 'border border-slate-300 bg-white text-slate-800 hover:border-slate-400'
            }`}
          >
            {snap.fire.pumps ? 'إيقاف' : 'تشغيل'}
          </button>
        </div>

        <p className="mt-2 text-[11px] text-slate-500">محاكاة حريق (كاشف ← إنذار ← فصل كهرباء المنطقة ← طلمبات ← رش):</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {snap.fire.zones.map((z) => (
            <button
              key={z.index}
              type="button"
              onClick={() => {
                controller.igniteZone(z.index);
                refresh();
              }}
              className={`cursor-pointer rounded-md border px-2 py-1 text-xs transition-colors ${
                z.on
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-[#c2501a]'
              }`}
            >
              {z.ar}
            </button>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              controller.triggerAlarmTest();
              refresh();
            }}
            className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 hover:border-slate-400"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
            اختبار الإنذار
          </button>
          <button
            type="button"
            onClick={() => {
              controller.triggerSprayTest();
              refresh();
            }}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 hover:border-slate-400"
          >
            اختبار الرش 8 ث
          </button>
          <button
            type="button"
            onClick={() => {
              controller.silenceSiren();
              refresh();
            }}
            className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 hover:border-slate-400"
          >
            <VolumeX className="h-3.5 w-3.5" />
            كتم الصفارة
          </button>
          <button
            type="button"
            onClick={() => {
              controller.resetFire();
              refresh();
            }}
            className="cursor-pointer rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Reset
          </button>
        </div>
      </section>

      {/* Tank Isolation Valves */}
      <section className="mt-4">
        <div className="mb-1.5 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-600">عزل صمامات التانكات (XV)</h4>
          <button
            type="button"
            onClick={() => {
              controller.openAllIsoValves();
              refresh();
            }}
            className="cursor-pointer text-[11px] font-medium text-[#c2501a] hover:underline"
          >
            فتح كل الصمامات
          </button>
        </div>
        <div className="max-h-40 divide-y divide-slate-200/70 overflow-y-auto pr-1">
          {snap.iso.map((q) => (
            <div key={q.index} className="flex items-center justify-between py-1">
              <span className="mono text-xs font-medium text-slate-800">{q.name}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    controller.toggleTankIso(q.index, 'S');
                    refresh();
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium text-white ${
                    q.isoS ? 'bg-red-700' : 'bg-emerald-700'
                  }`}
                >
                  سحب {q.isoS ? 'مغلق' : 'مفتوح'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    controller.toggleTankIso(q.index, 'T');
                    refresh();
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium text-white ${
                    q.isoT ? 'bg-red-700' : 'bg-emerald-700'
                  }`}
                >
                  تخزين {q.isoT ? 'مغلق' : 'مفتوح'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Solar PV Array */}
      <section className="mt-4 border-t border-slate-200 pt-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-slate-700">
            <Sun className="h-4 w-4 text-amber-500" />
            <span className="tabular-nums">
              {snap.pv.n} لوح · {snap.pv.kwp.toFixed(0)} kWp · {snap.pv.kw.toFixed(1)} kW
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              controller.setPvEnabled(!snap.pv.on);
              refresh();
            }}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-white ${
              snap.pv.on ? 'bg-emerald-700' : 'bg-red-700'
            }`}
          >
            {snap.pv.on ? 'مشغّل' : 'مفصول'}
          </button>
        </div>
      </section>
    </div>
  );
}
