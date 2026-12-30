import {
  AppBranding,
  BgPresetId,
  CardStyleId,
  CornerStyleId,
  FontPresetId,
  FontScaleId,
  HeaderStyleId,
  SidebarNavStyleId,
  SidebarStyleId,
  SidebarWidthId,
  TableDensityId,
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
  { id: 'striped', label: 'Vertical lines' },
  { id: 'horizontal', label: 'Horizontal lines' },
  { id: 'diagonal', label: 'Diagonal stripes' },
  { id: 'grid', label: 'Grid' },
  { id: 'dots', label: 'Dots' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'solid', label: 'Solid (none)' },
];

export const SIDEBAR_NAV_STYLES: Array<{ id: SidebarNavStyleId; label: string }> = [
  { id: 'pill', label: 'Soft Highlight' },
  { id: 'bar', label: 'Left Accent Bar' },
  { id: 'solid', label: 'Solid Fill' },
];

export const HEADER_STYLES: Array<{ id: HeaderStyleId; label: string }> = [
  { id: 'surface', label: 'White / Surface' },
  { id: 'sidebar', label: 'Match Sidebar' },
  { id: 'accent', label: 'Match Accent' },
];

export const CARD_STYLES: Array<{ id: CardStyleId; label: string }> = [
  { id: 'bordered', label: 'Crisp Border' },
  { id: 'elevated', label: 'Soft Shadow' },
  { id: 'bold', label: 'Bold Border' },
  { id: 'flat', label: 'Flat Minimal' },
];

export const TABLE_DENSITIES: Array<{ id: TableDensityId; label: string; py: string; px: string }> = [
  { id: 'compact', label: 'Compact', py: '0.35rem', px: '0.6rem' },
  { id: 'normal', label: 'Normal', py: '0.6rem', px: '0.85rem' },
  { id: 'spacious', label: 'Spacious', py: '0.9rem', px: '1.1rem' },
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

export interface FullThemePreset {
  id: string;
  label: string;
  previewSide: string;
  previewAccent: string;
  previewBg: string;
  values: Partial<AppBranding>;
}

export const FULL_THEME_PRESETS: FullThemePreset[] = [
  {
    id: 'classic-navy',
    label: 'Classic Navy',
    previewSide: '#143042',
    previewAccent: '#1f5f94',
    previewBg: '#edf1f1',
    values: {
      accentColor: '#1f5f94',
      sidebarColor: '#143042',
      sidebarStyle: 'striped',
      sidebarLineOpacity: 5,
      sidebarLineSize: 12,
      sidebarLineColor: '',
      sidebarNavStyle: 'pill',
      headerStyle: 'surface',
      cardStyle: 'bordered',
      bgPreset: 'default',
      cornerStyle: 'normal',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'modern-white',
    label: 'Modern White',
    previewSide: '#f7f9fa',
    previewAccent: '#374da6',
    previewBg: '#f7f8fa',
    values: {
      accentColor: '#374da6',
      sidebarColor: '#f7f9fa',
      sidebarStyle: 'solid',
      sidebarLineOpacity: 4,
      sidebarLineSize: 12,
      sidebarLineColor: '',
      sidebarNavStyle: 'pill',
      headerStyle: 'surface',
      cardStyle: 'elevated',
      bgPreset: 'white',
      cornerStyle: 'rounded',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'emerald-ops',
    label: 'Emerald Fleet',
    previewSide: '#0f2d24',
    previewAccent: '#167a52',
    previewBg: '#edf1f1',
    values: {
      accentColor: '#167a52',
      sidebarColor: '#0f2d24',
      sidebarStyle: 'diagonal',
      sidebarLineOpacity: 6,
      sidebarLineSize: 14,
      sidebarLineColor: '',
      sidebarNavStyle: 'bar',
      headerStyle: 'surface',
      cardStyle: 'bordered',
      bgPreset: 'default',
      cornerStyle: 'normal',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'midnight-pro',
    label: 'Midnight Pro',
    previewSide: '#0f172a',
    previewAccent: '#1f5f94',
    previewBg: '#e8eff6',
    values: {
      accentColor: '#1f5f94',
      sidebarColor: '#0f172a',
      sidebarStyle: 'gradient',
      sidebarLineOpacity: 6,
      sidebarLineSize: 16,
      sidebarLineColor: '',
      sidebarNavStyle: 'solid',
      headerStyle: 'sidebar',
      cardStyle: 'elevated',
      bgPreset: 'cool',
      cornerStyle: 'rounded',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'desert-gold',
    label: 'Desert Gold',
    previewSide: '#2c2119',
    previewAccent: '#9e5d00',
    previewBg: '#f3f0e8',
    values: {
      accentColor: '#9e5d00',
      sidebarColor: '#2c2119',
      sidebarStyle: 'horizontal',
      sidebarLineOpacity: 7,
      sidebarLineSize: 16,
      sidebarLineColor: '',
      sidebarNavStyle: 'bar',
      headerStyle: 'surface',
      cardStyle: 'bordered',
      bgPreset: 'warm',
      cornerStyle: 'sharp',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'royal-indigo',
    label: 'Royal Indigo',
    previewSide: '#1b2350',
    previewAccent: '#374da6',
    previewBg: '#e8eff6',
    values: {
      accentColor: '#374da6',
      sidebarColor: '#1b2350',
      sidebarStyle: 'dots',
      sidebarLineOpacity: 10,
      sidebarLineSize: 16,
      sidebarLineColor: '',
      sidebarNavStyle: 'pill',
      headerStyle: 'accent',
      cardStyle: 'elevated',
      bgPreset: 'cool',
      cornerStyle: 'rounded',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'crimson-steel',
    label: 'Crimson Steel',
    previewSide: '#38161a',
    previewAccent: '#a62b2b',
    previewBg: '#eff0f2',
    values: {
      accentColor: '#a62b2b',
      sidebarColor: '#38161a',
      sidebarStyle: 'grid',
      sidebarLineOpacity: 7,
      sidebarLineSize: 18,
      sidebarLineColor: '',
      sidebarNavStyle: 'bar',
      headerStyle: 'surface',
      cardStyle: 'bold',
      bgPreset: 'gray',
      cornerStyle: 'sharp',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
  {
    id: 'slate-minimal',
    label: 'Clean Minimal',
    previewSide: '#1e2329',
    previewAccent: '#3d4f5c',
    previewBg: '#f7f8fa',
    values: {
      accentColor: '#3d4f5c',
      sidebarColor: '#1e2329',
      sidebarStyle: 'solid',
      sidebarLineOpacity: 0,
      sidebarLineSize: 12,
      sidebarLineColor: '',
      sidebarNavStyle: 'pill',
      headerStyle: 'surface',
      cardStyle: 'flat',
      bgPreset: 'white',
      cornerStyle: 'normal',
      customBgColor: '',
      customSurfaceColor: '',
      customLineColor: '',
      customInkColor: '',
    },
  },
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

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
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

function buildSidebarPatternCss(
  style: SidebarStyleId,
  ridgeRgba: string,
  spacingPx: number,
  effectiveBand: string,
  isLightBand: boolean
): { bgImage: string; bgSize: string } {
  const s = Math.max(6, Math.min(32, Math.round(spacingPx || 12)));
  const thin = Math.max(1, Math.round(s / 4));
  switch (style) {
    case 'solid':
      return { bgImage: 'none', bgSize: 'auto' };
    case 'horizontal':
      return {
        bgImage: `repeating-linear-gradient(0deg, ${ridgeRgba} 0 ${thin}px, transparent ${thin}px ${s}px)`,
        bgSize: 'auto',
      };
    case 'diagonal':
      return {
        bgImage: `repeating-linear-gradient(135deg, ${ridgeRgba} 0 ${thin}px, transparent ${thin}px ${s}px)`,
        bgSize: 'auto',
      };
    case 'grid':
      return {
        bgImage: `linear-gradient(to right, ${ridgeRgba} 1px, transparent 1px), linear-gradient(to bottom, ${ridgeRgba} 1px, transparent 1px)`,
        bgSize: `${s}px ${s}px`,
      };
    case 'dots':
      return {
        bgImage: `radial-gradient(${ridgeRgba} ${Math.max(1.2, s / 10).toFixed(1)}px, transparent ${Math.max(1.2, s / 10).toFixed(1)}px)`,
        bgSize: `${s}px ${s}px`,
      };
    case 'gradient': {
      const top = isLightBand
        ? mixHex(effectiveBand, '#ffffff', 0.5)
        : mixHex(effectiveBand, '#ffffff', 0.12);
      const bottom = isLightBand
        ? mixHex(effectiveBand, '#000000', 0.08)
        : mixHex(effectiveBand, '#000000', 0.28);
      return {
        bgImage: `linear-gradient(180deg, ${top} 0%, ${effectiveBand} 48%, ${bottom} 100%)`,
        bgSize: 'auto',
      };
    }
    case 'striped':
    default:
      return {
        bgImage: `repeating-linear-gradient(90deg, ${ridgeRgba} 0 ${Math.max(2, Math.round(s / 3))}px, transparent ${Math.max(2, Math.round(s / 3))}px ${s}px)`,
        bgSize: 'auto',
      };
  }
}

export function applyAppearance(
  branding: Pick<
    AppBranding,
    | 'accentColor'
    | 'sidebarColor'
    | 'sidebarStyle'
    | 'sidebarLineOpacity'
    | 'sidebarLineSize'
    | 'sidebarLineColor'
    | 'sidebarNavStyle'
    | 'sidebarWidth'
    | 'headerStyle'
    | 'cardStyle'
    | 'tableDensity'
    | 'bgPreset'
    | 'customBgColor'
    | 'customSurfaceColor'
    | 'customLineColor'
    | 'customInkColor'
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
  const sidebarStyle: SidebarStyleId = branding.sidebarStyle || 'striped';
  const lineOpacity =
    typeof branding.sidebarLineOpacity === 'number' && Number.isFinite(branding.sidebarLineOpacity)
      ? Math.max(0, Math.min(30, branding.sidebarLineOpacity))
      : isDark
        ? 4
        : 5;
  const lineSize =
    typeof branding.sidebarLineSize === 'number' && Number.isFinite(branding.sidebarLineSize)
      ? Math.max(6, Math.min(32, branding.sidebarLineSize))
      : 12;
  const lineBaseHex = isValidHex(branding.sidebarLineColor)
    ? branding.sidebarLineColor.trim().toLowerCase()
    : isLightBand
      ? '#142428'
      : '#ffffff';
  const ridgeRgba = hexToRgba(lineBaseHex, lineOpacity / 100);
  const { bgImage, bgSize } = buildSidebarPatternCss(
    sidebarStyle,
    ridgeRgba,
    lineSize,
    effectiveBand,
    isLightBand
  );

  root.style.setProperty('--accent', effectiveAccent);
  root.style.setProperty('--accent-hover', effectiveHover);
  root.style.setProperty('--accent-soft', effectiveSoft);
  root.style.setProperty('--accent-ink', effectiveInk);

  // Sidebar tokens with automatic high-contrast text & icon colors
  root.style.setProperty('--band', effectiveBand);
  root.style.setProperty('--band-pattern', bgImage);
  root.style.setProperty('--band-pattern-size', bgSize);
  root.style.setProperty('--ridge', sidebarStyle === 'solid' ? 'transparent' : ridgeRgba);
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

  // Sidebar width
  const widthPreset = SIDEBAR_WIDTHS.find((w) => w.id === branding.sidebarWidth) || SIDEBAR_WIDTHS[1];
  root.style.setProperty('--band-width', widthPreset.px);

  // Page background, card surface, borders & text colors
  const bgPreset = BG_PRESETS.find((b) => b.id === branding.bgPreset) || BG_PRESETS[0];
  const baseBg = isValidHex(branding.customBgColor)
    ? branding.customBgColor.trim().toLowerCase()
    : isDark
      ? bgPreset.darkBg
      : bgPreset.lightBg;
  const baseSurface = isValidHex(branding.customSurfaceColor)
    ? branding.customSurfaceColor.trim().toLowerCase()
    : isDark
      ? bgPreset.darkSurface
      : '#ffffff';
  const baseLine = isValidHex(branding.customLineColor)
    ? branding.customLineColor.trim().toLowerCase()
    : isDark
      ? bgPreset.darkLine
      : bgPreset.lightLine;
  const baseInk = isValidHex(branding.customInkColor)
    ? branding.customInkColor.trim().toLowerCase()
    : isDark
      ? '#e6eff0'
      : '#142428';
  const baseInk2 = isValidHex(branding.customInkColor)
    ? mixHex(baseInk, baseSurface, 0.36)
    : isDark
      ? '#9bb3b8'
      : '#466065';
  const baseSurface2 = isValidHex(branding.customBgColor)
    ? mixHex(baseBg, baseInk, 0.06)
    : isDark
      ? bgPreset.darkSurface2
      : bgPreset.lightSurface2;

  root.style.setProperty('--bg', baseBg);
  root.style.setProperty('--surface', baseSurface);
  root.style.setProperty('--surface-2', baseSurface2);
  root.style.setProperty('--line', baseLine);
  root.style.setProperty('--ink', baseInk);
  root.style.setProperty('--ink-2', baseInk2);

  // Header bar style
  const headerStyle: HeaderStyleId = branding.headerStyle || 'surface';
  if (headerStyle === 'sidebar') {
    root.style.setProperty('--header-bg', effectiveBand);
    root.style.setProperty('--header-ink', isLightBand ? '#142428' : '#eef6fb');
    root.style.setProperty('--header-border', isLightBand ? baseLine : 'rgba(255, 255, 255, 0.14)');
    root.style.setProperty('--header-chip-bg', isLightBand ? baseBg : 'rgba(255, 255, 255, 0.1)');
    root.style.setProperty('--header-chip-ink', isLightBand ? baseInk2 : '#e6eff0');
  } else if (headerStyle === 'accent') {
    const isLightAcc = relativeLuminance(effectiveAccent) > 0.46;
    root.style.setProperty('--header-bg', effectiveAccent);
    root.style.setProperty('--header-ink', effectiveInk);
    root.style.setProperty('--header-border', isLightAcc ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)');
    root.style.setProperty('--header-chip-bg', isLightAcc ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.14)');
    root.style.setProperty('--header-chip-ink', effectiveInk);
  } else {
    root.style.setProperty('--header-bg', baseSurface);
    root.style.setProperty('--header-ink', baseInk);
    root.style.setProperty('--header-border', baseLine);
    root.style.setProperty('--header-chip-bg', baseBg);
    root.style.setProperty('--header-chip-ink', baseInk2);
  }

  // Card style (border thickness & elevation shadow across app)
  const cardStyle: CardStyleId = branding.cardStyle || 'bordered';
  if (cardStyle === 'elevated') {
    root.style.setProperty('--card-border-w', '1px');
    root.style.setProperty('--card-shadow', isDark ? '0 4px 16px rgba(0,0,0,0.35)' : '0 2px 10px rgba(20,36,40,0.07), 0 1px 2px rgba(20,36,40,0.04)');
  } else if (cardStyle === 'bold') {
    root.style.setProperty('--card-border-w', '2px');
    root.style.setProperty('--card-shadow', 'none');
  } else if (cardStyle === 'flat') {
    root.style.setProperty('--card-border-w', '0px');
    root.style.setProperty('--card-shadow', 'none');
  } else {
    root.style.setProperty('--card-border-w', '1px');
    root.style.setProperty('--card-shadow', 'none');
  }

  // Table density
  const density = TABLE_DENSITIES.find((d) => d.id === branding.tableDensity) || TABLE_DENSITIES[1];
  root.style.setProperty('--tbl-py', density.py);
  root.style.setProperty('--tbl-px', density.px);
  root.dataset.cardStyle = cardStyle;
  root.dataset.tableDensity = density.id;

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
