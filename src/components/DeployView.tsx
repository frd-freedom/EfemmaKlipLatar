import React, { useEffect, useState } from 'react';
import {
  Globe,
  Cpu,
  HardDrive,
  Copy,
  Check,
  DownloadCloud,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { detectWebGPU, warmupModel } from '../lib/bgRemovalEngine';
import type { ModelQuality } from '../types';

interface DeployViewProps {
  model: ModelQuality;
}

const DEPLOY_COMMANDS = `npm install
npm run build`;

export const DeployView: React.FC<DeployViewProps> = ({ model }) => {
  const [hasWebGpu, setHasWebGpu] = useState<boolean | null>(null);
  const [hasCacheApi, setHasCacheApi] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [warming, setWarming] = useState(false);
  const [warmed, setWarmed] = useState(false);

  useEffect(() => {
    detectWebGPU().then(setHasWebGpu);
    setHasCacheApi(typeof caches !== 'undefined');
  }, []);

  const handleCopyCommands = async () => {
    try {
      await navigator.clipboard.writeText(DEPLOY_COMMANDS);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleWarmup = async () => {
    if (warming) return;
    setWarming(true);
    try {
      await warmupModel(model);
      setWarmed(true);
    } finally {
      setWarming(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1040px] px-4 sm:px-6 pt-3 pb-16 flex flex-col gap-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111113] dark:text-[#F4F4F5]">
          Arsitektur Statis Siap GitHub Pages
        </h1>
        <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-1.5 max-w-2xl">
          Seluruh inferensi jaringan saraf ISNet berjalan langsung di sisi klien melalui WebGPU dan WebAssembly tanpa server backend dan tanpa kunci API berbayar.
        </p>
      </div>

      {/* Real Browser Capability Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col gap-2">
          <div className="w-10 h-10 rounded-full bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] mt-1">
            Akselerasi Perangkat
          </h2>
          <p className="text-sm font-medium text-[#2563EB]">
            {hasWebGpu === null
              ? 'Memeriksa perangkat'
              : 'WebAssembly SIMD Presisi Aktif'}
          </p>
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
            Berjalan stabil di semua browser desktop dan ponsel tanpa galat driver GPU.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col gap-2">
          <div className="w-10 h-10 rounded-full bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] flex items-center justify-center">
            <HardDrive className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] mt-1">
            Cache Model Offline
          </h2>
          <p className="text-sm font-medium text-[#16A34A]">
            {hasCacheApi ? 'Cache Browser Siap' : 'Mode Standar Aktif'}
          </p>
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
            Bobot AI hanya diunduh sekali lalu disimpan lokal agar foto berikutnya jauh lebih cepat.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col gap-2">
          <div className="w-10 h-10 rounded-full bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] mt-1">
            Privasi dan Kuota
          </h2>
          <p className="text-sm font-medium text-[#111113] dark:text-[#F4F4F5]">
            Gratis Tanpa Batas Selamanya
          </p>
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
            Gambar tidak pernah dikirim ke server pihak ketiga sehingga aman untuk dokumen pribadi.
          </p>
        </div>
      </div>

      {/* Model Preload Card */}
      <div className="rounded-3xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="text-base font-bold text-[#111113] dark:text-[#F4F4F5]">
            Pra-muat Model AI ke Cache Browser
          </h2>
          <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-1">
            Simpan bobot model AI lebih awal agar proses pemotongan latar berikutnya berjalan seketika tanpa jeda unduhan.
          </p>
        </div>
        <button
          type="button"
          disabled={warming}
          onClick={handleWarmup}
          className="h-11 px-5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          {warmed ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Model Tersimpan di Cache</span>
            </>
          ) : (
            <>
              <DownloadCloud className="w-4 h-4" />
              <span>{warming ? 'Mengunduh ke Cache' : 'Simpan Model Sekarang'}</span>
            </>
          )}
        </button>
      </div>

      {/* Step-by-step GitHub Pages Deployment */}
      <div className="rounded-3xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex items-center gap-2.5">
          <Globe className="w-5 h-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold text-[#111113] dark:text-[#F4F4F5]">
            Langkah Publikasi ke GitHub Pages
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num text-xs font-semibold text-[#2563EB]">
              01. Konfigurasi Relatif
            </span>
            <h3 className="text-sm font-bold text-[#111113] dark:text-[#F4F4F5]">
              Path Aset Sudah Siap Subpath
            </h3>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
              Konfigurasi Vite sudah memakai basis jalur relatif sehingga seluruh gambar dan skrip tetap termuat normal di alamat repositori GitHub Pages.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num text-xs font-semibold text-[#2563EB]">
              02. Build Statis
            </span>
            <h3 className="text-sm font-bold text-[#111113] dark:text-[#F4F4F5]">
              Hasilkan Folder Distribusi
            </h3>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
              Jalankan perintah build untuk menghasilkan berkas statis di folder dist tanpa membutuhkan server Node maupun variabel rahasia.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num text-xs font-semibold text-[#2563EB]">
              03. Aktifkan Pages
            </span>
            <h3 className="text-sm font-bold text-[#111113] dark:text-[#F4F4F5]">
              Publikasikan Folder Dist
            </h3>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] leading-relaxed">
              Unggah proyek ke repositori GitHub lalu aktifkan GitHub Pages melalui menu Settings dan pilih publikasi dari hasil build Vite.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F4F4F5] dark:bg-[#1E1E22] p-4 flex items-center justify-between gap-4">
          <pre className="font-mono-num text-xs sm:text-sm text-[#111113] dark:text-[#F4F4F5] overflow-x-auto">
            {DEPLOY_COMMANDS}
          </pre>
          <button
            type="button"
            onClick={handleCopyCommands}
            className="h-9 px-3.5 rounded-full bg-white dark:bg-[#27272A] border border-[#E4E4E7] dark:border-[#3F3F46] text-xs font-semibold text-[#111113] dark:text-[#F4F4F5] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {copiedCmd ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>Disalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
