import React, { useEffect, useState } from 'react';
import { Download, Sliders, Trash2, Images } from 'lucide-react';
import type { HistoryRecord } from '../types';
import { formatBytes, triggerBlobDownload } from '../lib/imageComposer';

interface GalleryViewProps {
  records: HistoryRecord[];
  onOpenRecord: (record: HistoryRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onGoStudio: () => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  records,
  onOpenRecord,
  onDeleteRecord,
  onClearAll,
  onGoStudio,
}) => {
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const rec of records) {
      map[rec.id] = URL.createObjectURL(rec.cutoutBlob);
    }
    setPreviewUrls(map);
    return () => {
      Object.values(map).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [records]);

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <section className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-3 pb-16 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111113] dark:text-[#F4F4F5]">
            Galeri Hasil Lokal
          </h1>
          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-1">
            Disimpan otomatis di penyimpanan lokal browser Anda untuk dibuka kembali atau diunduh kapan saja.
          </p>
        </div>

        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="h-10 px-4 rounded-full bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-[#DC2626] hover:border-[#DC2626] cursor-pointer"
          >
            Hapus Semua Riwayat
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-12 text-center flex flex-col items-center justify-center min-h-[320px]">
          <div className="w-14 h-14 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#71717A] flex items-center justify-center mb-4">
            <Images className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#111113] dark:text-[#F4F4F5] mb-1.5">
            Galeri lokal masih kosong
          </h2>
          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] max-w-md mb-5">
            Setiap foto yang selesai diproses di Studio akan tersimpan otomatis di sini dalam resolusi HD penuh.
          </p>
          <button
            type="button"
            onClick={onGoStudio}
            className="h-10 px-5 rounded-full bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
          >
            Mulai di Studio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {records.map((rec) => (
            <article
              key={rec.id}
              className="rounded-2xl overflow-hidden bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] flex flex-col"
            >
              <div className="aspect-[4/3] w-full checkerboard-light flex items-center justify-center p-3 overflow-hidden">
                {previewUrls[rec.id] && (
                  <img
                    src={previewUrls[rec.id]}
                    alt={rec.name}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                )}
              </div>

              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] truncate">
                      {rec.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                      <span className="font-mono-num">
                        {rec.width} x {rec.height} px
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatBytes(rec.cutoutBlob.size)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(rec.createdAt)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label={`Hapus ${rec.name}`}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(rec.cutoutBlob, rec.name, 'image/png')
                    }
                    className="flex-1 h-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh PNG HD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRecord(rec)}
                    className="h-9 px-3.5 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] text-[#111113] dark:text-[#F4F4F5] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Buka Editor</span>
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
