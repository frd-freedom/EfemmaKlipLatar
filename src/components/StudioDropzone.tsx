import React, { useState } from 'react';
import { Upload, ClipboardPaste, ShieldCheck, Infinity as InfinityIcon, Sparkles } from 'lucide-react';
import { SAMPLE_PHOTOS } from '../lib/samples';
import type { ModelQuality, SamplePhoto } from '../types';

interface StudioDropzoneProps {
  model: ModelQuality;
  onChangeModel: (model: ModelQuality) => void;
  onSelectFiles: (files: FileList | File[]) => void;
  onSelectSample: (sample: SamplePhoto) => void;
  onOpenFileDialog: () => void;
}

export const StudioDropzone: React.FC<StudioDropzoneProps> = ({
  model,
  onChangeModel,
  onSelectFiles,
  onSelectSample,
  onOpenFileDialog,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onSelectFiles(e.dataTransfer.files);
    }
  };

  return (
    <section className="mx-auto max-w-[1160px] px-4 sm:px-6 pt-4 pb-16">
      {/* 2-Column Split Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Column Headline & Value */}
        <div className="lg:col-span-5 flex flex-col justify-center gap-6">
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight text-[#111113] dark:text-[#F4F4F5] leading-[1.08]"
            style={{ textWrap: 'balance' }}
          >
            Hapus latar foto resolusi HD tanpa batas
          </h1>

          <p className="text-[15px] sm:text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed max-w-[46ch]">
            Pemisahan subjek presisi tinggi langsung di perangkat Anda. Unduh hasil transparan penuh tanpa tanda air, tanpa batas harian, dan privasi terjaga sepenuhnya.
          </p>

          {/* Model Quality Selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
              Pilih kualitas pemrosesan lokal
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] w-fit">
              {(
                [
                  { id: 'isnet_fp16', label: 'HD Presisi' },
                  { id: 'isnet', label: 'Ultra Studio' },
                  { id: 'isnet_quint8', label: 'Mode Cepat' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeModel(item.id)}
                  className={`h-9 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    model === item.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Unboxed Clean Capability Row */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5">
              <InfinityIcon className="w-4 h-4 text-[#2563EB]" />
              <span>Tanpa kuota harian</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              <span>Proses 100% di browser</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <span>Ekspor PNG dan WEBP HD</span>
            </span>
          </div>
        </div>

        {/* Right Column Interactive Dropzone */}
        <div className="lg:col-span-7 flex">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={onOpenFileDialog}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenFileDialog();
              }
            }}
            className={`w-full min-h-[340px] lg:min-h-[380px] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center text-center p-8 sm:p-10 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
              isDragging
                ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/40 scale-[0.995]'
                : 'border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#141417] hover:border-[#2563EB] dark:hover:border-[#2563EB]'
            }`}
          >
            <div className="w-16 h-16 rounded-full bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mb-5">
              <Upload className="w-7 h-7" strokeWidth={2} />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-[#111113] dark:text-[#F4F4F5] mb-2">
              Seret foto ke sini atau klik untuk memilih
            </h2>

            <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] max-w-md mb-6">
              Mendukung PNG, JPG, WEBP, dan AVIF resolusi tinggi. Pilih beberapa foto sekaligus untuk otomatis masuk ke antrean Batch.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="h-11 px-6 rounded-full bg-[#2563EB] text-white text-sm font-semibold inline-flex items-center gap-2">
                <Upload className="w-4 h-4" />
                <span>Pilih Foto dari Perangkat</span>
              </span>
              <span className="h-11 px-4 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#D4D4D8] text-xs font-medium inline-flex items-center gap-1.5">
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Atau tempel Ctrl+V</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 1-Click High-Res Sample Strip */}
      <div className="mt-12 pt-8 border-t border-[#E4E4E7] dark:border-[#27272A]">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <h2 className="text-lg font-bold text-[#111113] dark:text-[#F4F4F5]">
            Coba langsung dengan foto contoh
          </h2>
          <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            Klik salah satu foto untuk menguji ketajaman tepi HD secara instan
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {SAMPLE_PHOTOS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSelectSample(sample)}
              className="group text-left rounded-2xl overflow-hidden bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB] dark:hover:border-[#2563EB] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#F4F4F5] dark:bg-[#1E1E22]">
                <img
                  src={sample.src}
                  alt={sample.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>
              <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] truncate">
                  {sample.label}
                </span>
                <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                  {sample.category}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
