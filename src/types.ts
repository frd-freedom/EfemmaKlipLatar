export type ModelQuality = 'isnet_fp16' | 'isnet' | 'isnet_quint8';

export type BackgroundMode = 'transparent' | 'solid' | 'image';

export type AspectPreset = 'original' | '1x1' | '4x5' | '3x4' | '16x9';

export type ExportFormat = 'image/png' | 'image/webp' | 'image/jpeg';

export type ExportScale = 1 | 2;

export type NavSection = 'studio' | 'batch' | 'galeri' | 'deploy';

export type StudioViewMode = 'compare' | 'result' | 'original' | 'brush';

export type BrushTool = 'wand' | 'erase' | 'restore';

export interface EditorSettings {
  bgMode: BackgroundMode;
  solidColor: string;
  bgImageUrl: string | null;
  aspectPreset: AspectPreset;
  paddingPct: number;
  shadowEnabled: boolean;
  shadowBlur: number;
  edgeSmooth: number;
  alphaContrast: number;
  gapCleanup: number;
}

export interface ActiveImageJob {
  id: string;
  name: string;
  originalBlob: Blob;
  originalUrl: string;
  cutoutBlob: Blob | null;
  cutoutUrl: string | null;
  editedCutoutBlob: Blob | null;
  editedCutoutUrl: string | null;
  width: number;
  height: number;
  model: ModelQuality;
  durationMs: number | null;
}

export interface HistoryRecord {
  id: string;
  name: string;
  createdAt: number;
  width: number;
  height: number;
  model: ModelQuality;
  durationMs: number;
  originalBlob: Blob;
  cutoutBlob: Blob;
}

export interface BatchItem {
  id: string;
  file: File;
  name: string;
  originalUrl: string;
  cutoutBlob: Blob | null;
  cutoutUrl: string | null;
  width: number;
  height: number;
  status: 'pending' | 'processing' | 'done' | 'error';
  progress: number;
  stage: string;
  error: string | null;
  durationMs: number | null;
}

export interface SamplePhoto {
  id: string;
  label: string;
  category: string;
  src: string;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  bgMode: 'transparent',
  solidColor: '#FFFFFF',
  bgImageUrl: null,
  aspectPreset: 'original',
  paddingPct: 0,
  shadowEnabled: false,
  shadowBlur: 24,
  edgeSmooth: 0,
  alphaContrast: 0,
  gapCleanup: 25,
};

export const SOLID_COLOR_PRESETS: Array<{ name: string; hex: string }> = [
  { name: 'Putih Studio', hex: '#FFFFFF' },
  { name: 'Pas Foto Merah', hex: '#DB1514' },
  { name: 'Pas Foto Biru', hex: '#0B5ED7' },
  { name: 'Hitam Pekat', hex: '#111113' },
  { name: 'Abu Muda', hex: '#E4E4E7' },
  { name: 'Krem Lembut', hex: '#F3EFE6' },
  { name: 'Hijau Sage', hex: '#D9E4DD' },
  { name: 'Kuning Cerah', hex: '#FACC15' },
  { name: 'Biru Langit', hex: '#DBEAFE' },
  { name: 'Terakota', hex: '#EA580C' },
];
