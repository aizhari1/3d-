import type { CameraViewPreset, Hotspot360 } from './types';

export const CAMERA_VIEWS: CameraViewPreset[] = [
  { id: 'overview', label: 'نظرة عامة', pos: [-68, 52, 74], target: [2, 2, 0] },
  { id: 'top', label: 'علوي', pos: [0, 138, 12], target: [0, 0, 0] },
  { id: 'front', label: 'أمامي', pos: [0, 28, 92], target: [0, 4, 0] },
  { id: 'ps01', label: 'PS-01 الاستقبال', pos: [-64, 18, 22], target: [-48, 2, 8] },
  { id: 'fire', label: 'محطة الحريق والبيّارة 430 م³', pos: [-35, 13, -1], target: [-35.5, -0.5, -11.5] },
  { id: 'site', label: 'الموقع والمحيط', pos: [0, 290, 95], target: [0, 0, 0] },
  { id: 'pumproom_top', label: 'غرفة الطرمبات من فوق', pos: [-44, 10, 24], target: [-48, -1.5, 13] },
  { id: 'basin1', label: 'حوض استقبال 1 (360°)', pos: [-50.6, -0.9, 10.3], target: [-50.6, -1.2, 8.3], hotspotIndex: 8 },
  { id: 'basin2', label: 'حوض استقبال 2 (360°)', pos: [-45.6, -0.9, 10.3], target: [-45.6, -1.2, 8.3], hotspotIndex: 9 },
  { id: 'pumproom_in', label: 'غرفة الطرمبات (جوه)', pos: [-51.5, -1.5, 15.7], target: [-48.1, -2, 14.3], hotspotIndex: 0 },
  { id: 'pit_in', label: 'داخل الحفرة والميل T-101', pos: [-44.7, -0.85, 10.1], target: [-50.5, -3.2, 7.4], hotspotIndex: 11 },
  { id: 'mcc_in', label: 'غرفة التحكم MCC', pos: [-50.5, 1.65, -16.2], target: [-50.5, 1.9, -18.75], hotspotIndex: 5 },
  { id: 'ps02', label: 'PS-02 الترسيب', pos: [-42, 24, 34], target: [-30, 5, 12] },
  { id: 'ps03', label: 'PS-03 الفاصل', pos: [-14, 26, 36], target: [-6, 7, 10] },
  { id: 'ps07', label: 'PS-07 السخانات H-701', pos: [-24, 18, -2], target: [-9, 4, -18] },
  { id: 'tk800', label: 'TK-801/802 الديزل والمازوت', pos: [37.5, 16, -24], target: [37.5, 3, -9.1] },
  { id: 'tk901', label: 'بيارة المياه TK-901 و SK-901', pos: [-60, 15, 31], target: [-50.5, -0.5, 20.6] },
  { id: 'ps06', label: 'PS-06 التخزين والفرن', pos: [62, 26, 34], target: [40, 4, 8] },
  { id: 'ld_front', label: 'تحميل أول الجزيرة PL', pos: [17.5, 8.5, -26], target: [17.5, 2.2, -15.5] },
  { id: 'ld_tanks', label: 'تحميل جنب التانكات PL', pos: [26.5, 8.5, -26], target: [26.5, 2.2, -15.5] },
];

export const HOTSPOTS_360: Hotspot360[] = [
  { id: 'pumps', label: 'غرفة الطرمبات', pos: [-51.5, -1.5, 15.7], yawDeg: 90, pitchDeg: -3, set: 'pit' },
  { id: 'door', label: 'من ناحية الباب', pos: [-44.5, -1.5, 15.7], yawDeg: -90, pitchDeg: -3, set: 'pit' },
  { id: 'grate', label: 'فوق الغرفة (الشبك)', pos: [-48.3, 1.7, 17.1], yawDeg: 0, pitchDeg: -50, set: 'pit' },
  { id: 'basin', label: 'داخل حوض الاستقبال', pos: [-49.3, -0.9, 9.7], yawDeg: 70, pitchDeg: -18, set: 'pit' },
  { id: 'mcc_panels', label: 'اللوحات الكهربائية', pos: [-44.5, 1.65, -18.2], yawDeg: 0, pitchDeg: 0, set: 'mcc' },
  { id: 'mcc_desk', label: 'غرفة التحكم', pos: [-50.5, 1.65, -16.2], yawDeg: 0, pitchDeg: 2, set: 'mcc' },
  { id: 'mcc_win', label: 'من ناحية الشباك', pos: [-52.6, 1.65, -19.5], yawDeg: 90, pitchDeg: 0, set: 'mcc' },
  { id: 'mcc_side', label: 'عند الخزائن', pos: [-42.2, 1.65, -19.2], yawDeg: -90, pitchDeg: 0, set: 'mcc' },
  { id: 'b1', label: 'حوض 1', pos: [-50.6, -0.9, 10.3], yawDeg: 0, pitchDeg: -25, set: 'pit' },
  { id: 'b2', label: 'حوض 2', pos: [-45.6, -0.9, 10.3], yawDeg: 0, pitchDeg: -25, set: 'pit' },
  { id: 'pit_all', label: 'الحفرة كلها', pos: [-48.1, 2.2, 3.8], yawDeg: 180, pitchDeg: -34, set: 'pit' },
  { id: 'pit_slope', label: 'شكل الحفرة والميل 1:20', pos: [-44.7, -0.85, 10.1], yawDeg: -66, pitchDeg: -22, set: 'pit' },
];

export const PFD_LEGEND: { color: string; label: string }[] = [
  { color: '#7a4a1f', label: 'زيت خام / رطب / راجع' },
  { color: '#1f8a45', label: 'زيت جاف / منتج مخلوط' },
  { color: '#c93030', label: 'بخار / غاز' },
  { color: '#2a5fd0', label: 'مياه تبريد CT-801' },
  { color: '#3a8fd0', label: 'مياه / سائل صرف' },
  { color: '#e08a1a', label: 'زيت ساخن PS-07 (200/130°C)' },
  { color: '#a08a20', label: 'ديزل / مازوت' },
];
