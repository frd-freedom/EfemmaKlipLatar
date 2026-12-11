import React, { useRef, useState } from 'react';
import {
  Download,
  Copy,
  Check,
  RefreshCw,
  Upload,
  SlidersHorizontal,
  Palette,
  Frame,
  Cpu,
  Wand2,
} from 'lucide-react';
import type {
  ActiveImageJob,
  AspectPreset,
  EditorSettings,
  ExportFormat,
  ExportScale,
  ModelQuality,
} from '../types';
import { SOLID_COLOR_PRESETS } from '../types';
import { getTargetDimensions } from '../lib/imageComposer';

interface StudioControlsProps {
  job: ActiveImageJob;
  settings: EditorSettings;
  onChangeSettings: (next: EditorSettings) => void;
  model: ModelQuality;
  onChangeModel: (model: ModelQuality) => void;
  onReprocess: (model: ModelQuality) => void;
  isProcessing: boolean;
  onDownload: (format: ExportFormat, scale: ExportScale) => Promise<void>;
  onCopyClipboard: () => Promise<boolean>;
  onUploadNew: () => void;
  onOpenMagicWand: () => void;
}

const MODEL_OPTIONS: Array<{ id: ModelQuality; title: string; subtitle: string }> = [
  { id: 'isnet_fp16', title: 'HD Presisi', subtitle: 'Tajam seimbang' },
  { id: 'isnet', title: 'Ultra Studio', subtitle: 'Detail maksimal' },
  { id: 'isnet_quint8', title: 'Cepat', subtitle: 'Ringan instan' },
];

const ASPECT_OPTIONS: Array<{ id: AspectPreset; label: string }> = [
  { id: 'original', label: 'Asli' },
  { id: '1x1', label: '1x1' },
  { id: '4x5', label: '4x5' },
  { id: '3x4', label: '3x4' },
  { id: '16x9', label: '16x9' },
];

export const StudioControls: React.FC<StudioControlsProps> = ({
  job,
  settings,
  onChangeSettings,
  model,
  onChangeModel,
  onReprocess,
  isProcessing,
  onDownload,
  onCopyClipboard,
  onUploadNew,
  onOpenMagicWand,
}) => {
  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png');
  const [exportScale, setExportScale] = useState<ExportScale>(1);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  const hasResult = Boolean(job.editedCutoutUrl ?? job.cutoutUrl);
  const outputDims = getTargetDimensions(
    job.width,
    job.height,
    settings.aspectPreset,
    exportScale
  );

  const handleBgImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onChangeSettings({
      ...settings,
      bgMode: 'image',
      bgImageUrl: url,
    });
    e.target.value = '';
  };

  const handleDownloadClick = async () => {
    if (!hasResult || isExporting) return;
    setIsExporting(true);
    try {
      await onDownload(exportFormat, exportScale);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyClick = async () => {
    if (!hasResult) return;
    const ok = await onCopyClipboard();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <aside className="flex flex-col gap-5 rounded-3xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-4 sm:p-5 w-full min-w-0">
      {/* Primary HD Export Block */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111113] dark:text-[#F4F4F5]">
            Unduh Resolusi HD
          </h2>
          <span className="font-mono-num text-xs text-[#71717A] dark:text-[#A1A1AA] shrink-0">
            {outputDims.width} x {outputDims.height} px
          </span>
        </div>

        {/* Format & Scale Selectors */}
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] dark:bg-[#1E1E22]">
            {(
              [
                { id: 'image/png', label: 'PNG' },
                { id: 'image/webp', label: 'WEBP' },
                { id: 'image/jpeg', label: 'JPG' },
              ] as const
            ).map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setExportFormat(fmt.id)}
                className={`flex-1 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  exportFormat === fmt.id
                    ? 'bg-white dark:bg-[#27272A] text-[#111113] dark:text-white shadow-xs'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] dark:bg-[#1E1E22]">
            {(
              [
                { val: 1, label: 'Asli 1x' },
                { val: 2, label: 'Ultra 2x' },
              ] as const
            ).map((sc) => (
              <button
                key={sc.val}
                type="button"
                onClick={() => setExportScale(sc.val)}
                className={`flex-1 h-8 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  exportScale === sc.val
                    ? 'bg-white dark:bg-[#27272A] text-[#111113] dark:text-white shadow-xs'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main CTA Button */}
        <button
          type="button"
          disabled={!hasResult || isProcessing || isExporting}
          onClick={handleDownloadClick}
          className="h-12 w-full rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          <Download className="w-4 h-4" />
          <span>{isExporting ? 'Menyiapkan File HD' : 'Unduh Hasil HD Gratis'}</span>
        </button>

        {/* Secondary Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!hasResult || isProcessing}
            onClick={handleCopyClick}
            className="h-10 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] text-[#111113] dark:text-[#F4F4F5] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin PNG</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onUploadNew}
            className="h-10 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] text-[#111113] dark:text-[#F4F4F5] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Ganti Foto</span>
          </button>
        </div>
      </div>

      <hr className="border-[#E4E4E7] dark:border-[#27272A]" />

      {/* Edge & Gap Refinement */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111113] dark:text-[#F4F4F5]">
            <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
            <span>Penyempurnaan Tepi</span>
          </div>
          <button
            type="button"
            disabled={!hasResult || isProcessing}
            onClick={onOpenMagicWand}
            className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Hapus Celah 1 Ketuk</span>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span>Bersihkan Celah Latar</span>
            <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5]">
              {settings.gapCleanup}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.gapCleanup}
            onChange={(e) =>
              onChangeSettings({ ...settings, gapCleanup: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span>Haluskan Pinggiran</span>
            <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5]">
              {settings.edgeSmooth}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={settings.edgeSmooth}
            onChange={(e) =>
              onChangeSettings({ ...settings, edgeSmooth: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span>Ketajaman Masker</span>
            <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5]">
              {settings.alphaContrast > 0 ? `+${settings.alphaContrast}` : settings.alphaContrast}
            </span>
          </div>
          <input
            type="range"
            min={-40}
            max={40}
            step={2}
            value={settings.alphaContrast}
            onChange={(e) =>
              onChangeSettings({ ...settings, alphaContrast: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>

        <label className="flex items-center justify-between pt-1 cursor-pointer">
          <span className="text-xs font-medium text-[#3F3F46] dark:text-[#D4D4D8]">
            Bayangan Subjek Halus
          </span>
          <input
            type="checkbox"
            checked={settings.shadowEnabled}
            onChange={(e) =>
              onChangeSettings({ ...settings, shadowEnabled: e.target.checked })
            }
            className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer"
          />
        </label>
      </div>

      <hr className="border-[#E4E4E7] dark:border-[#27272A]" />

      {/* Background Replacement */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#111113] dark:text-[#F4F4F5]">
          <Palette className="w-4 h-4 text-[#2563EB]" />
          <span>Latar Belakang</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F4F4F5] dark:bg-[#1E1E22]">
          <button
            type="button"
            onClick={() => onChangeSettings({ ...settings, bgMode: 'transparent' })}
            className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              settings.bgMode === 'transparent'
                ? 'bg-white dark:bg-[#27272A] text-[#111113] dark:text-white'
                : 'text-[#71717A] dark:text-[#A1A1AA]'
            }`}
          >
            Transparan
          </button>
          <button
            type="button"
            onClick={() => onChangeSettings({ ...settings, bgMode: 'solid' })}
            className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              settings.bgMode === 'solid'
                ? 'bg-white dark:bg-[#27272A] text-[#111113] dark:text-white'
                : 'text-[#71717A] dark:text-[#A1A1AA]'
            }`}
          >
            Warna Solid
          </button>
          <button
            type="button"
            onClick={() => bgFileInputRef.current?.click()}
            className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              settings.bgMode === 'image'
                ? 'bg-white dark:bg-[#27272A] text-[#111113] dark:text-white'
                : 'text-[#71717A] dark:text-[#A1A1AA]'
            }`}
          >
            Foto Latar
          </button>
          <input
            ref={bgFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleBgImageFile}
            className="hidden"
          />
        </div>

        {/* Flat Solid Swatches */}
        <div className="flex flex-wrap items-center gap-2">
          {SOLID_COLOR_PRESETS.map((swatch) => {
            const active =
              settings.bgMode === 'solid' &&
              settings.solidColor.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                title={swatch.name}
                aria-label={swatch.name}
                onClick={() =>
                  onChangeSettings({
                    ...settings,
                    bgMode: 'solid',
                    solidColor: swatch.hex,
                  })
                }
                className={`w-7 h-7 rounded-full border transition-transform cursor-pointer ${
                  active
                    ? 'scale-110 ring-2 ring-[#2563EB] ring-offset-2 ring-offset-white dark:ring-offset-[#141417] border-[#2563EB]'
                    : 'border-[#D4D4D8] dark:border-[#3F3F46] hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.hex }}
              />
            );
          })}

          <label
            title="Pilih warna kustom"
            className="w-7 h-7 rounded-full border border-dashed border-[#71717A] flex items-center justify-center cursor-pointer overflow-hidden text-xs font-semibold text-[#52525B] dark:text-[#D4D4D8]"
          >
            <span>+</span>
            <input
              type="color"
              value={settings.solidColor}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  bgMode: 'solid',
                  solidColor: e.target.value,
                })
              }
              className="sr-only"
            />
          </label>
        </div>
      </div>

      <hr className="border-[#E4E4E7] dark:border-[#27272A]" />

      {/* Framing & Aspect Ratio */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#111113] dark:text-[#F4F4F5]">
          <Frame className="w-4 h-4 text-[#2563EB]" />
          <span>Bingkai dan Margin</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeSettings({ ...settings, aspectPreset: opt.id })}
              className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                settings.aspectPreset === opt.id
                  ? 'bg-[#111113] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                  : 'bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span>Ruang Margin</span>
            <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5]">
              {settings.paddingPct}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={25}
            value={settings.paddingPct}
            onChange={(e) =>
              onChangeSettings({ ...settings, paddingPct: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>
      </div>

      <hr className="border-[#E4E4E7] dark:border-[#27272A]" />

      {/* AI Model Engine Switcher */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111113] dark:text-[#F4F4F5]">
            <Cpu className="w-4 h-4 text-[#2563EB]" />
            <span>Model AI Lokal</span>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onReprocess(model)}
            className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Proses Ulang</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {MODEL_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isProcessing}
              onClick={() => {
                onChangeModel(opt.id);
                onReprocess(opt.id);
              }}
              className={`p-2 rounded-xl text-left border transition-colors cursor-pointer disabled:opacity-45 min-w-0 ${
                model === opt.id
                  ? 'bg-[#EFF6FF] dark:bg-[#172554] border-[#2563EB] text-[#1D4ED8] dark:text-[#93C5FD]'
                  : 'bg-[#F9F9FB] dark:bg-[#1A1A1E] border-[#E4E4E7] dark:border-[#27272A] text-[#3F3F46] dark:text-[#D4D4D8] hover:border-[#A1A1AA]'
              }`}
            >
              <div className="text-xs font-semibold truncate">{opt.title}</div>
              <div className="text-[11px] opacity-75 truncate mt-0.5">{opt.subtitle}</div>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
