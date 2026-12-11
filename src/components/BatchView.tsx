import React, { useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Upload,
  Play,
  Square,
  Download,
  Archive,
  Trash2,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { BatchItem, ModelQuality } from '../types';
import { DEFAULT_EDITOR_SETTINGS, SOLID_COLOR_PRESETS } from '../types';
import { exportComposedBlob, triggerBlobDownload } from '../lib/imageComposer';

interface BatchViewProps {
  items: BatchItem[];
  model: ModelQuality;
  onChangeModel: (model: ModelQuality) => void;
  isRunning: boolean;
  onAddFiles: (files: FileList | File[]) => void;
  onStartBatch: () => void;
  onStopBatch: () => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onOpenInStudio: (item: BatchItem) => void;
}

export const BatchView: React.FC<BatchViewProps> = ({
  items,
  model,
  onChangeModel,
  isRunning,
  onAddFiles,
  onStartBatch,
  onStopBatch,
  onRemoveItem,
  onClearAll,
  onOpenInStudio,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [batchBg, setBatchBg] = useState<'transparent' | string>('transparent');
  const [isZipping, setIsZipping] = useState(false);

  const doneItems = items.filter((it) => it.status === 'done' && it.cutoutUrl);
  const pendingCount = items.filter((it) => it.status === 'pending' || it.status === 'error').length;

  const getBatchSettings = () => ({
    ...DEFAULT_EDITOR_SETTINGS,
    bgMode: batchBg === 'transparent' ? ('transparent' as const) : ('solid' as const),
    solidColor: batchBg === 'transparent' ? '#FFFFFF' : batchBg,
  });

  const handleDownloadSingle = async (item: BatchItem) => {
    if (!item.cutoutUrl) return;
    const blob = await exportComposedBlob(item.cutoutUrl, getBatchSettings(), 'image/png', 1);
    triggerBlobDownload(blob, item.name, 'image/png');
  };

  const handleDownloadAllZip = async () => {
    if (doneItems.length === 0 || isZipping) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const settings = getBatchSettings();
      for (let i = 0; i < doneItems.length; i++) {
        const item = doneItems[i];
        if (!item.cutoutUrl) continue;
        const blob = await exportComposedBlob(item.cutoutUrl, settings, 'image/png', 1);
        const cleanName = item.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
        zip.file(`${String(i + 1).padStart(2, '0')}_${cleanName}_hd.png`, blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kliplatar_batch_${doneItems.length}_foto.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-3 pb-16 flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111113] dark:text-[#F4F4F5]">
            Proses Batch Tanpa Batas
          </h1>
          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-1">
            Hapus latar puluhan foto katalog atau pas foto sekaligus lalu unduh dalam satu arsip ZIP resolusi penuh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
                e.target.value = '';
              }
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-4 rounded-full bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] text-sm font-medium text-[#111113] dark:text-[#F4F4F5] hover:border-[#2563EB] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Tambah Foto</span>
          </button>

          {!isRunning ? (
            <button
              type="button"
              disabled={pendingCount === 0}
              onClick={onStartBatch}
              className="h-10 px-5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="w-4 h-4" />
              <span>Mulai Proses ({pendingCount})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopBatch}
              className="h-10 px-5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Square className="w-4 h-4" />
              <span>Hentikan Antrean</span>
            </button>
          )}

          {doneItems.length > 0 && (
            <button
              type="button"
              disabled={isZipping}
              onClick={handleDownloadAllZip}
              className="h-10 px-5 rounded-full bg-[#111113] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Archive className="w-4 h-4" />
              <span>
                {isZipping ? 'Mengemas ZIP' : `Unduh ZIP (${doneItems.length})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Batch Options Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 rounded-2xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]">
            Model AI
          </span>
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22]">
            {(
              [
                { id: 'isnet_fp16', label: 'HD Presisi' },
                { id: 'isnet', label: 'Ultra' },
                { id: 'isnet_quint8', label: 'Cepat' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isRunning}
                onClick={() => onChangeModel(opt.id)}
                className={`h-8 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  model === opt.id
                    ? 'bg-white dark:bg-[#27272A] text-[#111113] dark:text-white'
                    : 'text-[#71717A] dark:text-[#A1A1AA]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]">
            Latar Ekspor
          </span>
          <button
            type="button"
            onClick={() => setBatchBg('transparent')}
            className={`h-7 px-3 rounded-full text-xs font-medium border cursor-pointer ${
              batchBg === 'transparent'
                ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] dark:text-[#93C5FD]'
                : 'border-[#E4E4E7] dark:border-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
            }`}
          >
            Transparan
          </button>
          {SOLID_COLOR_PRESETS.slice(0, 5).map((sw) => (
            <button
              key={sw.hex}
              type="button"
              title={sw.name}
              aria-label={sw.name}
              onClick={() => setBatchBg(sw.hex)}
              className={`w-6 h-6 rounded-full border cursor-pointer ${
                batchBg === sw.hex
                  ? 'ring-2 ring-[#2563EB] ring-offset-2 ring-offset-white dark:ring-offset-[#141417] border-[#2563EB]'
                  : 'border-[#D4D4D8] dark:border-[#3F3F46]'
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          ))}

          {items.length > 0 && !isRunning && (
            <button
              type="button"
              onClick={onClearAll}
              className="ml-2 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
            >
              Bersihkan Semua
            </button>
          )}
        </div>
      </div>

      {/* Empty State or Queue Grid */}
      {items.length === 0 ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className="rounded-3xl border-2 border-dashed border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#141417] p-12 text-center flex flex-col items-center justify-center min-h-[320px] cursor-pointer hover:border-[#2563EB]"
        >
          <div className="w-14 h-14 rounded-full bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] flex items-center justify-center mb-4">
            <Upload className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#111113] dark:text-[#F4F4F5] mb-1.5">
            Belum ada foto dalam antrean Batch
          </h2>
          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] max-w-md mb-5">
            Pilih banyak foto produk atau potret sekaligus. Semua diproses otomatis di browser tanpa batas jumlah file.
          </p>
          <span className="h-10 px-5 rounded-full bg-[#2563EB] text-white text-sm font-semibold inline-flex items-center gap-2">
            <Upload className="w-4 h-4" />
            <span>Pilih Banyak Foto</span>
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl overflow-hidden bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] flex flex-col"
            >
              <div
                className="relative aspect-[4/3] w-full flex items-center justify-center overflow-hidden checkerboard-light"
                style={
                  item.status === 'done' && batchBg !== 'transparent'
                    ? { backgroundImage: 'none', backgroundColor: batchBg }
                    : undefined
                }
              >
                <img
                  src={item.cutoutUrl ?? item.originalUrl}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain p-2"
                />

                {item.status === 'processing' && (
                  <div className="absolute inset-0 bg-white/88 dark:bg-[#0B0B0D]/88 flex flex-col items-center justify-center p-4 text-center">
                    <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin mb-2" />
                    <span className="font-mono-num text-sm font-bold text-[#111113] dark:text-white">
                      {item.progress}%
                    </span>
                    <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                      {item.stage}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] truncate">
                      {item.name}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                      <span className="font-mono-num">
                        {item.width} x {item.height} px
                      </span>
                      {item.status === 'done' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#16A34A] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Selesai</span>
                          </span>
                        </>
                      )}
                      {item.status === 'error' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Gagal</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label={`Hapus ${item.name}`}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={item.status !== 'done'}
                    onClick={() => handleDownloadSingle(item)}
                    className="flex-1 h-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh HD</span>
                  </button>
                  <button
                    type="button"
                    disabled={item.status !== 'done'}
                    onClick={() => onOpenInStudio(item)}
                    className="h-9 px-3.5 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] text-[#111113] dark:text-[#F4F4F5] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
