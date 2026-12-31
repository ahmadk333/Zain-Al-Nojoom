import { DriverPortalConfig, DriverSubmission, DriverUploadCategory } from '../types';

export const DRIVER_UPLOAD_CATEGORIES: Array<{
  id: DriverUploadCategory;
  short: string;
  hint: string;
}> = [
  { id: 'Loaded Container', short: 'Container Photo', hint: 'Loaded container & seal photo' },
  { id: 'Diesel Receipt', short: 'Diesel Receipt', hint: 'Fuel pump receipt & amount' },
  { id: 'Dashboard / Odometer', short: 'Dashboard KM', hint: 'Speedometer / odometer reading' },
  { id: 'POD / Delivery Note', short: 'POD / Doc', hint: 'Signed delivery note or invoice' },
  { id: 'Location Check-in', short: 'Location Pin', hint: 'Live GPS check-in & note' },
  { id: 'Damage / Issue', short: 'Damage / Issue', hint: 'Tyre, truck, or cargo issue' },
  { id: 'Other Document', short: 'Other File', hint: 'Any other trip document' },
];

const LOCAL_PORTAL_PREFIX = 'zain_driver_portal_v1_';
const LOCAL_SUBS_PREFIX = 'zain_driver_subs_v1_';
const DRIVER_PROFILE_KEY = 'zain_driver_mobile_profile_v1';

export function generatePortalCode(prefix = 'ZN'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export function normalizePortalCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function normalizeDriverLoginId(raw: string): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean.includes('@')) {
    return clean.slice(0, 60);
  }
  return clean.replace(/[^a-z0-9._-]/g, '').slice(0, 40);
}

export function buildDriverAuthEmail(loginId: string, portalCode: string): string {
  const id = normalizeDriverLoginId(loginId);
  if (!id) return '';
  if (id.includes('@')) return id;
  const codeSlug = normalizePortalCode(portalCode)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!codeSlug) return '';
  return `${id}.${codeSlug}@drivers.zainalnojoom.app`;
}

export const DEFAULT_PUBLIC_DRIVER_APP_URL =
  ((import.meta.env.VITE_PUBLIC_APP_URL as string | undefined) || '').trim() ||
  'https://ahmadk333.github.io/Zain-Al-Nojoom';

export function isPublicShareableUrl(rawUrl?: string, allowCustomPreview = false): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local')
    ) {
      return false;
    }
    if (!allowCustomPreview && (host.startsWith('ais-dev-') || host.startsWith('ais-pre-'))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeBaseWebUrl(rawUrl?: string): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '';
  try {
    const withProto = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    const u = new URL(withProto);
    const pathname = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '');
    return `${u.origin}${pathname}`;
  } catch {
    return '';
  }
}

export function resolveDriverBaseUrl(customUrl?: string): string {
  const normalizedCustom = normalizeBaseWebUrl(customUrl);
  if (isPublicShareableUrl(normalizedCustom)) {
    return normalizedCustom;
  }
  if (typeof window !== 'undefined') {
    const current = normalizeBaseWebUrl(`${window.location.origin}${window.location.pathname}`);
    if (isPublicShareableUrl(current)) {
      return current;
    }
  }
  return DEFAULT_PUBLIC_DRIVER_APP_URL;
}

export function buildDriverAppUrl(portalCode?: string, customBaseUrl?: string): string {
  const base = resolveDriverBaseUrl(customBaseUrl);
  try {
    const url = new URL(`${base.replace(/\/+$/, '')}/`);
    url.searchParams.set('mode', 'driver');
    if (portalCode) {
      url.searchParams.set('code', normalizePortalCode(portalCode));
    }
    return url.toString();
  } catch {
    const codeParam = portalCode ? `&code=${encodeURIComponent(normalizePortalCode(portalCode))}` : '';
    return `${DEFAULT_PUBLIC_DRIVER_APP_URL}/?mode=driver${codeParam}`;
  }
}

export function buildDriverWhatsAppMessage(
  companyName: string,
  driverUrl: string,
  portalCode?: string,
  driverLoginId?: string
): string {
  const name = (companyName || 'Zain Al Nojoom').trim();
  const lines = [
    `*${name} — Driver Mobile App*`,
    `Tap the link below to upload loaded container photos, diesel receipts, dashboard KM, GPS location, and delivery documents:`,
    '',
    driverUrl,
    '',
  ];
  if (portalCode) {
    lines.push(`Company Code: *${normalizePortalCode(portalCode)}*`);
  }
  if (driverLoginId) {
    lines.push(`Driver ID: *${driverLoginId.trim()}*`);
  }
  return lines.join('\n');
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /WhatsApp|FBAN|FBAV|Instagram|Line\/|wv\)|Twitter|Snapchat|Telegram/i.test(ua);
}

const DRIVER_DEVICE_MODE_KEY = 'zain_driver_device_mode_v1';

export function setDriverDeviceMode(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(DRIVER_DEVICE_MODE_KEY, '1');
    else localStorage.removeItem(DRIVER_DEVICE_MODE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isDriverDeviceMode(): boolean {
  try {
    return localStorage.getItem(DRIVER_DEVICE_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function parseDriverModeFromLocation(): { active: boolean; code: string } {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('mode') === 'driver') {
      const code = normalizePortalCode(searchParams.get('code') || '');
      return { active: true, code };
    }
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    if (rawHash.startsWith('driver')) {
      const qIdx = rawHash.indexOf('?');
      const hashParams = new URLSearchParams(qIdx >= 0 ? rawHash.slice(qIdx + 1) : '');
      return {
        active: true,
        code: normalizePortalCode(hashParams.get('code') || ''),
      };
    }
    if (rawHash.includes('mode=driver')) {
      const hashParams = new URLSearchParams(rawHash.replace(/^\?/, ''));
      return {
        active: true,
        code: normalizePortalCode(hashParams.get('code') || ''),
      };
    }
    // If launched as an installed standalone mobile app on a driver's phone, open straight into Driver App
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone && isDriverDeviceMode()) {
      const saved = loadSavedDriverProfile();
      return { active: true, code: saved.portalCode || '' };
    }
  } catch {
    // ignore malformed URL
  }
  return { active: false, code: '' };
}

export function loadLocalPortal(uid: string): DriverPortalConfig | null {
  try {
    const raw = localStorage.getItem(LOCAL_PORTAL_PREFIX + uid);
    return raw ? (JSON.parse(raw) as DriverPortalConfig) : null;
  } catch {
    return null;
  }
}

export function saveLocalPortal(uid: string, cfg: DriverPortalConfig | null): void {
  try {
    if (!cfg) localStorage.removeItem(LOCAL_PORTAL_PREFIX + uid);
    else localStorage.setItem(LOCAL_PORTAL_PREFIX + uid, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalDriverSubmissions(uid: string): DriverSubmission[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUBS_PREFIX + uid);
    return raw ? (JSON.parse(raw) as DriverSubmission[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalDriverSubmissions(uid: string, items: DriverSubmission[]): void {
  try {
    localStorage.setItem(LOCAL_SUBS_PREFIX + uid, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore quota errors if large photos exist
  }
}

export interface SavedDriverMobileProfile {
  driverName: string;
  truckPlate: string;
  portalCode: string;
}

export function loadSavedDriverProfile(): SavedDriverMobileProfile {
  try {
    const raw = localStorage.getItem(DRIVER_PROFILE_KEY);
    if (!raw) return { driverName: '', truckPlate: '', portalCode: '' };
    const parsed = JSON.parse(raw) as Partial<SavedDriverMobileProfile>;
    return {
      driverName: String(parsed.driverName || ''),
      truckPlate: String(parsed.truckPlate || ''),
      portalCode: normalizePortalCode(String(parsed.portalCode || '')),
    };
  } catch {
    return { driverName: '', truckPlate: '', portalCode: '' };
  }
}

export function saveSavedDriverProfile(profile: SavedDriverMobileProfile): void {
  try {
    localStorage.setItem(
      DRIVER_PROFILE_KEY,
      JSON.stringify({
        driverName: profile.driverName.trim(),
        truckPlate: profile.truckPlate.trim().toUpperCase(),
        portalCode: normalizePortalCode(profile.portalCode),
      })
    );
  } catch {
    // ignore
  }
}

export function compressImageToDataUrl(
  file: File,
  maxDim = 1024,
  quality = 0.72
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not process this image format.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable on this device.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 680_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.52);
        }
        if (dataUrl.length > 720_000) {
          const small = document.createElement('canvas');
          small.width = Math.max(1, Math.round(canvas.width * 0.7));
          small.height = Math.max(1, Math.round(canvas.height * 0.7));
          const sctx = small.getContext('2d');
          if (sctx) {
            sctx.drawImage(canvas, 0, 0, small.width, small.height);
            dataUrl = small.toDataURL('image/jpeg', 0.55);
          }
        }
        const sizeBytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
        resolve({ dataUrl, mimeType: 'image/jpeg', sizeBytes });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function readDriverAttachment(
  file: File
): Promise<{ name: string; mimeType: string; dataUrl: string; sizeBytes: number }> {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) {
    const compressed = await compressImageToDataUrl(file);
    return {
      name: file.name || 'photo.jpg',
      mimeType: compressed.mimeType,
      dataUrl: compressed.dataUrl,
      sizeBytes: compressed.sizeBytes,
    };
  }
  if (file.size > 520 * 1024) {
    throw new Error('Document must be under 500 KB (or take a clear photo of it instead).');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.length > 740_000) {
        reject(new Error('Document is too large to send directly. Please take a photo instead.'));
        return;
      }
      resolve({
        name: file.name || 'document',
        mimeType: mime || 'application/octet-stream',
        dataUrl,
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function fmtFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename || 'driver-upload';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const now = new Date();
  const y = match ? Number(match[1]) : now.getFullYear();
  const m = match ? Number(match[2]) - 1 : now.getMonth();
  const d = new Date(y, m + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function buildMonthChoices(existingMonths: string[]): string[] {
  const set = new Set<string>(existingMonths.filter((m) => /^\d{4}-\d{2}$/.test(m)));
  const now = new Date();
  const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  set.add(curKey);
  // Include previous month and next 3 upcoming months so Dec, Jan, Feb, etc. are always easy to pick
  for (let d = -2; d <= 3; d++) {
    set.add(shiftMonthKey(curKey, d));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
