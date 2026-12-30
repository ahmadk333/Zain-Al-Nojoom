import { AppBranding, FontPresetId, FontScaleId } from '../types';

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

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function applyAppearance(
  branding: Pick<AppBranding, 'accentColor' | 'fontFamily' | 'fontSize'>,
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
  const effectiveBand = isDark
    ? preset
      ? mixHex(preset.bandHex, '#000000', 0.35)
      : mixHex(chosenHex, '#060c10', 0.82)
    : preset
      ? preset.bandHex
      : mixHex(chosenHex, '#09151c', 0.65);

  root.style.setProperty('--accent', effectiveAccent);
  root.style.setProperty('--accent-hover', effectiveHover);
  root.style.setProperty('--accent-soft', effectiveSoft);
  root.style.setProperty('--accent-ink', effectiveInk);
  root.style.setProperty('--band', effectiveBand);

  const fontPreset = FONT_PRESETS.find((f) => f.id === branding.fontFamily) || FONT_PRESETS[0];
  root.style.setProperty('--font-body', fontPreset.body);
  root.style.setProperty('--font-display', fontPreset.display);

  const scale = FONT_SCALES.find((s) => s.id === branding.fontSize) || FONT_SCALES[1];
  root.style.fontSize = scale.px;
}
