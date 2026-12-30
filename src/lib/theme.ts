import {
  AppBranding,
  BgPresetId,
  CornerStyleId,
  FontPresetId,
  FontScaleId,
  SidebarStyleId,
  SidebarWidthId,
} from '../types';

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
  darkHex: string;
  bandHex: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'steel', label: 'Steel Blue', hex: '#1f5f94', darkHex: '#6cb2ea', bandHex: '#143042' },
  { id: 'emerald', label: 'Emerald', hex: '#167a52', darkHex: '#59cf9a', bandHex: '#0f2d24' },
  { id: 'teal', label: 'Deep Teal', hex: '#0e6d78', darkHex: '#5bc7d2', bandHex: '#0d2c32' },
  { id: 'indigo', label: 'Royal Indigo', hex: '#374da6', darkHex: '#8ba1f5', bandHex: '#171f3f' },
  { id: 'crimson', label: 'Crimson', hex: '#a62b2b', darkHex: '#f08282', bandHex: '#331517' },
  { id: 'amber', label: 'Amber Gold', hex: '#9e5d00', darkHex: '#eab455', bandHex: '#2e210e' },
  { id: 'slate', label: 'Slate', hex: '#3d4f5c', darkHex: '#9bb4c4', bandHex: '#1a2329' },
  { id: 'plum', label: 'Plum', hex: '#6f327d', darkHex: '#cc89db', bandHex: '#27142c' },
];

export interface SidebarPreset {
  id: string;
  label: string;
  hex: string; // '' means match accent color automatically
}

export const SIDEBAR_PRESETS: SidebarPreset[] = [
  { id: 'auto', label: 'Match Accent', hex: '' },
  { id: 'navy', label: 'Navy Blue', hex: '#143042' },
  { id: 'midnight', label: 'Midnight', hex: '#0f172a' },
  { id: 'charcoal', label: 'Charcoal', hex: '#1e2329' },
  { id: 'forest', label: 'Deep Green', hex: '#0f2d24' },
  { id: 'teal', label: 'Deep Teal', hex: '#0d2c32' },
  { id: 'indigo', label: 'Royal Indigo', hex: '#1b2350' },
  { id: 'burgundy', label: 'Burgundy', hex: '#38161a' },
  { id: 'bronze', label: 'Warm Brown', hex: '#2c2119' },
  { id: 'light', label: 'Light White', hex: '#f7f9fa' },
];

export const SIDEBAR_STYLES: Array<{ id: SidebarStyleId; label: string }> = [
  { id: 'striped', label: 'Striped' },
  { id: 'solid', label: 'Solid' },
];

export const SIDEBAR_WIDTHS: Array<{ id: SidebarWidthId; label: string; px: string }> = [
  { id: 'compact', label: 'Compact', px: '228px' },
  { id: 'normal', label: 'Normal', px: '256px' },
  { id: 'wide', label: 'Wide', px: '284px' },
];

export interface BgPreset {
  id: BgPresetId;
  label: string;
  lightBg: string;
  lightSurface2: string;
  lightLine: string;
  darkBg: string;
  darkSurface: string;
  darkSurface2: string;
  darkLine: string;
}

export const BG_PRESETS: BgPreset[] = [
  {
    id: 'default',
    label: 'Soft Slate',
    lightBg: '#edf1f1',
    lightSurface2: '#e4eaea',
    lightLine: '#cbd5d6',
    darkBg: '#0e1a1e',
    darkSurface: '#15252a',
    darkSurface2: '#1d3036',
    darkLine: '#2c4249',
  },
  {
    id: 'white',
    label: 'Pure White',
    lightBg: '#f7f8fa',
    lightSurface2: '#eef0f4',
    lightLine: '#d6dbe3',
    darkBg: '#101216',
    darkSurface: '#181b21',
    darkSurface2: '#22262f',
    darkLine: '#303642',
  },
  {
    id: 'cool',
    label: 'Cool Blue',
    lightBg: '#e8eff6',
    lightSurface2: '#dce6f0',
    lightLine: '#c3d2e1',
    darkBg: '#0c1622',
    darkSurface: '#122030',
    darkSurface2: '#192b40',
    darkLine: '#273f5b',
  },
  {
    id: 'warm',
    label: 'Warm Sand',
    lightBg: '#f3f0e8',
    lightSurface2: '#e9e4d8',
    lightLine: '#d5cdbd',
    darkBg: '#191612',
    darkSurface: '#231f1a',
    darkSurface2: '#2e2922',
    darkLine: '#423a30',
  },
  {
    id: 'gray',
    label: 'Crisp Gray',
    lightBg: '#eff0f2',
    lightSurface2: '#e4e6ea',
    lightLine: '#cfd3da',
    darkBg: '#121315',
    darkSurface: '#1b1d20',
    darkSurface2: '#24272b',
    darkLine: '#353940',
  },
];

export const CORNER_STYLES: Array<{
  id: CornerStyleId;
  label: string;
  sm: string;
  md: string;
  lg: string;
}> = [
  { id: 'sharp', label: 'Sharp', sm: '2px', md: '4px', lg: '5px' },
  { id: 'normal', label: 'Standard', sm: '4px', md: '6px', lg: '8px' },
  { id: 'rounded', label: 'Rounded', sm: '8px', md: '11px', lg: '14px' },
];

export interface FontPreset {
  id: FontPresetId;
  label: string;
  description: string;
  sample: string;
  body: string;
  display: string;
}

export const FONT_PRESETS: FontPreset[] = [
  {
    id: 'default',
    label: 'Barlow + IBM Plex',
    description: 'Default dispatch register',
    sample: 'Zain Al Nojoom · 5257 GTA',
    body: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif',
  },
  {
    id: 'inter',
    label: 'Inter',
    description: 'Clean modern business UI',
    sample: 'Zain Al Nojoom · 5257 GTA',
    body: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  {
    id: 'poppins',
    label: 'Poppins',
    description: 'Rounded friendly headings',
    sample: 'Zain Al Nojoom · 5257 GTA',
    body: '"Poppins", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Poppins", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  {
    id: 'roboto',
    label: 'Roboto',
    description: 'Classic crisp dashboard',
    sample: 'Zain Al Nojoom · 5257 GTA',
    body: '"Roboto", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Roboto", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans',
    description: 'Executive geometric style',
    sample: 'Zain Al Nojoom · 5257 GTA',
    body: '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  {
    id: 'cairo',
    label: 'Cairo (English & Arabic)',
    description: 'Best for Arabic plates & names',
    sample: 'زين النجوم · Zain Al Nojoom',
    body: '"Cairo", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Cairo", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
];

export const FONT_SCALES: Array<{ id: FontScaleId; label: string; px: string }> = [
  { id: 'compact', label: 'Compact', px: '13.5px' },
  { id: 'normal', label: 'Normal', px: '14.5px' },
  { id: 'large', label: 'Large', px: '15.5px' },
];

function isValidHex(value?: string): value is string {
  return Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value.trim()));
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(a: string, b: string, weightB: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * weightB, ag + (bg - ag) * weightB, ab + (bb - ab) * weightB);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolveSidebarHex(
  branding: Pick<AppBranding, 'accentColor' | 'sidebarColor'>,
  isDark: boolean
): string {
  const chosenAccent = isValidHex(branding.accentColor)
    ? branding.accentColor.trim().toLowerCase()
    : '#1f5f94';
  const accentPreset = ACCENT_PRESETS.find((p) => p.hex.toLowerCase() === chosenAccent);

  if (isValidHex(branding.sidebarColor)) {
    const raw = branding.sidebarColor.trim().toLowerCase();
    // In dark mode, keep an explicitly chosen light sidebar toned cleanly unless user truly picked light
    if (isDark && relativeLuminance(raw) > 0.55) {
      return '#111821';
    }
    return isDark ? mixHex(raw, '#000000', 0.22) : raw;
  }

  return isDark
    ? accentPreset
      ? mixHex(accentPreset.bandHex, '#000000', 0.35)
      : mixHex(chosenAccent, '#060c10', 0.82)
    : accentPreset
      ? accentPreset.bandHex
      : mixHex(chosenAccent, '#09151c', 0.65);
}

export function applyAppearance(
  branding: Pick<
    AppBranding,
    | 'accentColor'
    | 'sidebarColor'
    | 'sidebarStyle'
    | 'sidebarWidth'
    | 'bgPreset'
    | 'cornerStyle'
    | 'fontFamily'
    | 'fontSize'
  >,
  isDark: boolean
) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  const chosenHex = isValidHex(branding.accentColor)
    ? branding.accentColor.trim().toLowerCase()
    : '#1f5f94';
  const preset = ACCENT_PRESETS.find((p) => p.hex.toLowerCase() === chosenHex);

  const effectiveAccent = isDark ? (preset ? preset.darkHex : mixHex(chosenHex, '#ffffff', 0.42)) : chosenHex;
  const effectiveHover = isDark
    ? mixHex(effectiveAccent, '#ffffff', 0.16)
    : mixHex(chosenHex, '#000000', 0.18);
  const effectiveSoft = isDark
    ? mixHex(chosenHex, '#0e1a1e', 0.72)
    : mixHex(chosenHex, '#ffffff', 0.86);
  const effectiveInk = relativeLuminance(effectiveAccent) > 0.46 ? '#0a1922' : '#ffffff';

  const effectiveBand = resolveSidebarHex(branding, isDark);
  const isLightBand = relativeLuminance(effectiveBand) > 0.5;
  const isSolid = branding.sidebarStyle === 'solid';

  root.style.setProperty('--accent', effectiveAccent);
  root.style.setProperty('--accent-hover', effectiveHover);
  root.style.setProperty('--accent-soft', effectiveSoft);
  root.style.setProperty('--accent-ink', effectiveInk);

  // Sidebar tokens with automatic high-contrast text & icon colors
  root.style.setProperty('--band', effectiveBand);
  root.style.setProperty('--band-ink', isLightBand ? '#142428' : '#eef6fb');
  root.style.setProperty(
    '--band-muted',
    isLightBand ? '#4a6066' : mixHex(effectiveBand, '#ffffff', 0.68)
  );
  root.style.setProperty(
    '--band-icon',
    isLightBand ? '#566d74' : mixHex(effectiveBand, '#ffffff', 0.62)
  );
  root.style.setProperty(
    '--band-icon-active',
    isLightBand ? chosenHex : mixHex(chosenHex, '#ffffff', 0.48)
  );
  root.style.setProperty(
    '--band-border',
    isLightBand ? 'rgba(20, 36, 40, 0.12)' : 'rgba(255, 255, 255, 0.14)'
  );
  root.style.setProperty(
    '--band-hover',
    isLightBand ? 'rgba(20, 36, 40, 0.06)' : 'rgba(255, 255, 255, 0.09)'
  );
  root.style.setProperty(
    '--band-active',
    isLightBand ? mixHex(chosenHex, '#ffffff', 0.86) : 'rgba(255, 255, 255, 0.15)'
  );
  root.style.setProperty('--band-active-ink', isLightBand ? chosenHex : '#ffffff');
  root.style.setProperty('--band-btn-bg', isLightBand ? chosenHex : '#eef6fb');
  root.style.setProperty(
    '--band-btn-ink',
    isLightBand ? (relativeLuminance(chosenHex) > 0.46 ? '#0a1922' : '#ffffff') : effectiveBand
  );
  root.style.setProperty(
    '--band-avatar-bg',
    isLightBand ? mixHex(chosenHex, '#ffffff', 0.84) : 'rgba(255, 255, 255, 0.18)'
  );
  root.style.setProperty('--band-avatar-ink', isLightBand ? chosenHex : '#ffffff');
  root.style.setProperty(
    '--ridge',
    isSolid
      ? 'transparent'
      : isLightBand
        ? 'rgba(20, 36, 40, 0.032)'
        : isDark
          ? 'rgba(255, 255, 255, 0.035)'
          : 'rgba(255, 255, 255, 0.045)'
  );

  // Sidebar width
  const widthPreset = SIDEBAR_WIDTHS.find((w) => w.id === branding.sidebarWidth) || SIDEBAR_WIDTHS[1];
  root.style.setProperty('--band-width', widthPreset.px);

  // Page background preset
  const bgPreset = BG_PRESETS.find((b) => b.id === branding.bgPreset) || BG_PRESETS[0];
  root.style.setProperty('--bg', isDark ? bgPreset.darkBg : bgPreset.lightBg);
  root.style.setProperty('--surface', isDark ? bgPreset.darkSurface : '#ffffff');
  root.style.setProperty('--surface-2', isDark ? bgPreset.darkSurface2 : bgPreset.lightSurface2);
  root.style.setProperty('--line', isDark ? bgPreset.darkLine : bgPreset.lightLine);

  // Corner roundness
  const cornerPreset = CORNER_STYLES.find((c) => c.id === branding.cornerStyle) || CORNER_STYLES[1];
  root.style.setProperty('--ui-radius-sm', cornerPreset.sm);
  root.style.setProperty('--ui-radius-md', cornerPreset.md);
  root.style.setProperty('--ui-radius-lg', cornerPreset.lg);

  const fontPreset = FONT_PRESETS.find((f) => f.id === branding.fontFamily) || FONT_PRESETS[0];
  root.style.setProperty('--font-body', fontPreset.body);
  root.style.setProperty('--font-display', fontPreset.display);

  const scale = FONT_SCALES.find((s) => s.id === branding.fontSize) || FONT_SCALES[1];
  root.style.fontSize = scale.px;
}
