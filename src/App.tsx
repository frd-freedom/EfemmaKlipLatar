import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { BubbleNav } from './components/BubbleNav';
import { StudioDropzone } from './components/StudioDropzone';
import { StudioCanvas } from './components/StudioCanvas';
import { StudioControls } from './components/StudioControls';
import { BatchView } from './components/BatchView';
import { GalleryView } from './components/GalleryView';
import { DeployView } from './components/DeployView';
import {
  DEFAULT_EDITOR_SETTINGS,
  type ActiveImageJob,
  type BatchItem,
  type EditorSettings,
  type ExportFormat,
  type ExportScale,
  type HistoryRecord,
  type ModelQuality,
  type NavSection,
  type SamplePhoto,
  type StudioViewMode,
} from './types';
import {
  startBackgroundRemoval,
  type RemovalHandle,
} from './lib/bgRemovalEngine';
import {
  exportComposedBlob,
  readImageDimensions,
  triggerBlobDownload,
} from './lib/imageComposer';
import {
  clearHistoryRecords,
  deleteHistoryRecord,
  listHistoryRecords,
  saveHistoryRecord,
} from './lib/historyStore';

function makeId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [navSection, setNavSection] = useState<NavSection>('studio');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('kliplatar_theme') === 'dark';
  });

  const [model, setModel] = useState<ModelQuality>('isnet_fp16');
  const [activeJob, setActiveJob] = useState<ActiveImageJob | null>(null);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(DEFAULT_EDITOR_SETTINGS);
  const [viewMode, setViewMode] = useState<StudioViewMode>('compare');

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const activeHandleRef = useRef<RemovalHandle | null>(null);

  // Batch queue state
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const stopBatchRef = useRef(false);
  const batchHandleRef = useRef<RemovalHandle | null>(null);

  // History state
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);

  const hiddenUploadRef = useRef<HTMLInputElement>(null);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('kliplatar_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('kliplatar_theme', 'light');
    }
  }, [darkMode]);

  // Load IndexedDB local history on mount
  useEffect(() => {
    listHistoryRecords().then(setHistoryRecords).catch(() => {});
  }, []);

  const refreshHistory = useCallback(async () => {
    const list = await listHistoryRecords();
    setHistoryRecords(list);
  }, []);

  const cancelStudioProcessing = useCallback(() => {
    if (activeHandleRef.current) {
      activeHandleRef.current.cancel();
      activeHandleRef.current = null;
    }
    setIsProcessing(false);
  }, []);

  // Process a single image blob in Studio
  const startSingleStudioJob = useCallback(
    async (blob: Blob, fileName: string, chosenModel: ModelQuality) => {
      if (activeHandleRef.current) {
        activeHandleRef.current.cancel();
        activeHandleRef.current = null;
      }

      setErrorBanner(null);
      setNavSection('studio');
      setEditorSettings(DEFAULT_EDITOR_SETTINGS);

      const dims = await readImageDimensions(blob).catch(() => ({ width: 0, height: 0 }));
      const originalUrl = URL.createObjectURL(blob);
      const jobId = makeId();

      const initialJob: ActiveImageJob = {
        id: jobId,
        name: fileName,
        originalBlob: blob,
        originalUrl,
        cutoutBlob: null,
        cutoutUrl: null,
        editedCutoutBlob: null,
        editedCutoutUrl: null,
        width: dims.width,
        height: dims.height,
        model: chosenModel,
        durationMs: null,
      };

      setActiveJob((prev) => {
        if (prev?.originalUrl) URL.revokeObjectURL(prev.originalUrl);
        if (prev?.cutoutUrl) URL.revokeObjectURL(prev.cutoutUrl);
        if (prev?.editedCutoutUrl) URL.revokeObjectURL(prev.editedCutoutUrl);
        return initialJob;
      });

      setIsProcessing(true);
      setProgressPercent(5);
      setElapsedSec(0);
      setProgressStage('Menyiapkan gambar resolusi penuh');

      const handle = startBackgroundRemoval(blob, chosenModel, (info) => {
        setProgressPercent(info.percent);
        setProgressStage(info.stage);
        setElapsedSec(info.elapsedSec);
      });
      activeHandleRef.current = handle;

      try {
        const result = await handle.promise;
        activeHandleRef.current = null;

        const cutoutDims = await readImageDimensions(result.blob).catch(() => dims);
        const cutoutUrl = URL.createObjectURL(result.blob);

        setActiveJob((curr) => {
          if (!curr || curr.id !== jobId) return curr;
          return {
            ...curr,
            cutoutBlob: result.blob,
            cutoutUrl,
            width: cutoutDims.width || curr.width,
            height: cutoutDims.height || curr.height,
            durationMs: result.durationMs,
          };
        });
        setViewMode('compare');

        const record: HistoryRecord = {
          id: jobId,
          name: fileName,
          createdAt: Date.now(),
          width: cutoutDims.width || dims.width,
          height: cutoutDims.height || dims.height,
          model: chosenModel,
          durationMs: result.durationMs,
          originalBlob: blob,
          cutoutBlob: result.blob,
        };
        await saveHistoryRecord(record);
        await refreshHistory();
      } catch (err) {
        activeHandleRef.current = null;
        if (err instanceof Error && err.message === 'CANCELLED') {
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat memproses gambar. Coba lagi dengan mode lain.';
        setErrorBanner(msg.replace(/[:—]/g, ' '));
      } finally {
        setIsProcessing(false);
      }
    },
    [refreshHistory]
  );

  // Reprocess current studio photo with another AI model
  const handleReprocessStudio = useCallback(
    async (nextModel: ModelQuality) => {
      if (!activeJob) return;
      if (activeHandleRef.current) {
        activeHandleRef.current.cancel();
        activeHandleRef.current = null;
      }

      setModel(nextModel);
      setErrorBanner(null);
      setIsProcessing(true);
      setProgressPercent(5);
      setElapsedSec(0);
      setProgressStage('Memproses ulang dengan model pilihan');

      const handle = startBackgroundRemoval(activeJob.originalBlob, nextModel, (info) => {
        setProgressPercent(info.percent);
        setProgressStage(info.stage);
        setElapsedSec(info.elapsedSec);
      });
      activeHandleRef.current = handle;

      try {
        const result = await handle.promise;
        activeHandleRef.current = null;

        const nextCutoutUrl = URL.createObjectURL(result.blob);
        setActiveJob((prev) => {
          if (!prev) return prev;
          if (prev.cutoutUrl) URL.revokeObjectURL(prev.cutoutUrl);
          if (prev.editedCutoutUrl) URL.revokeObjectURL(prev.editedCutoutUrl);
          return {
            ...prev,
            cutoutBlob: result.blob,
            cutoutUrl: nextCutoutUrl,
            editedCutoutBlob: null,
            editedCutoutUrl: null,
            model: nextModel,
            durationMs: result.durationMs,
          };
        });
        setViewMode('compare');

        await saveHistoryRecord({
          id: makeId(),
          name: activeJob.name,
          createdAt: Date.now(),
          width: activeJob.width,
          height: activeJob.height,
          model: nextModel,
          durationMs: result.durationMs,
          originalBlob: activeJob.originalBlob,
          cutoutBlob: result.blob,
        });
        await refreshHistory();
      } catch (err) {
        activeHandleRef.current = null;
        if (err instanceof Error && err.message === 'CANCELLED') {
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal memproses ulang gambar.';
        setErrorBanner(msg.replace(/[:—]/g, ' '));
      } finally {
        setIsProcessing(false);
      }
    },
    [activeJob, refreshHistory]
  );

  // Add files to batch queue
  const handleAddBatchFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const newItems: BatchItem[] = await Promise.all(
      files.map(async (file) => {
        const dims = await readImageDimensions(file).catch(() => ({ width: 0, height: 0 }));
        return {
          id: makeId(),
          file,
          name: file.name,
          originalUrl: URL.createObjectURL(file),
          cutoutBlob: null,
          cutoutUrl: null,
          width: dims.width,
          height: dims.height,
          status: 'pending' as const,
          progress: 0,
          stage: 'Menunggu',
          error: null,
          durationMs: null,
        };
      })
    );

    setBatchItems((prev) => [...prev, ...newItems]);
  }, []);

  // Unified file picker handler (1 file -> Studio, >1 files -> Batch)
  const handleSelectFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) return;
      if (files.length === 1 && navSection !== 'batch') {
        startSingleStudioJob(files[0], files[0].name, model);
      } else {
        handleAddBatchFiles(files);
        setNavSection('batch');
      }
    },
    [navSection, model, startSingleStudioJob, handleAddBatchFiles]
  );

  // Global clipboard paste support (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            startSingleStudioJob(file, `tempelan_${Date.now()}.png`, model);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [model, startSingleStudioJob]);

  // 1-click sample photo handler
  const handleSelectSample = useCallback(
    async (sample: SamplePhoto) => {
      setErrorBanner(null);
      try {
        const res = await fetch(sample.src);
        const blob = await res.blob();
        await startSingleStudioJob(blob, `${sample.id}.jpg`, model);
      } catch {
        setErrorBanner('Gagal memuat foto contoh. Silakan unggah foto dari perangkat Anda.');
      }
    },
    [model, startSingleStudioJob]
  );

  // Start processing batch queue sequentially using non-blocking Web Worker
  const handleStartBatch = useCallback(async () => {
    if (isBatchRunning) return;
    stopBatchRef.current = false;
    setIsBatchRunning(true);

    const snapshot = [...batchItems];
    for (const item of snapshot) {
      if (stopBatchRef.current) break;
      if (item.status === 'done') continue;

      setBatchItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? { ...it, status: 'processing', progress: 5, stage: 'Memulai' }
            : it
        )
      );

      const handle = startBackgroundRemoval(item.file, model, (info) => {
        setBatchItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, progress: info.percent, stage: info.stage }
              : it
          )
        );
      });
      batchHandleRef.current = handle;

      try {
        const result = await handle.promise;
        batchHandleRef.current = null;

        const cutoutUrl = URL.createObjectURL(result.blob);
        setBatchItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: 'done',
                  progress: 100,
                  stage: 'Selesai',
                  cutoutBlob: result.blob,
                  cutoutUrl,
                  durationMs: result.durationMs,
                }
              : it
          )
        );

        await saveHistoryRecord({
          id: item.id,
          name: item.name,
          createdAt: Date.now(),
          width: item.width,
          height: item.height,
          model,
          durationMs: result.durationMs,
          originalBlob: item.file,
          cutoutBlob: result.blob,
        });
      } catch (err) {
        batchHandleRef.current = null;
        if (err instanceof Error && err.message === 'CANCELLED') {
          setBatchItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? { ...it, status: 'pending', progress: 0, stage: 'Menunggu' }
                : it
            )
          );
          break;
        }
        setBatchItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Gagal',
                }
              : it
          )
        );
      }
    }

    await refreshHistory();
    setIsBatchRunning(false);
  }, [batchItems, isBatchRunning, model, refreshHistory]);

  const handleStopBatch = () => {
    stopBatchRef.current = true;
    if (batchHandleRef.current) {
      batchHandleRef.current.cancel();
      batchHandleRef.current = null;
    }
  };

  const handleRemoveBatchItem = (id: string) => {
    setBatchItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.cutoutUrl) URL.revokeObjectURL(target.cutoutUrl);
      }
      return prev.filter((it) => it.id !== id);
    });
  };

  const handleClearBatch = () => {
    batchItems.forEach((it) => {
      URL.revokeObjectURL(it.originalUrl);
      if (it.cutoutUrl) URL.revokeObjectURL(it.cutoutUrl);
    });
    setBatchItems([]);
  };

  // Open a completed batch item or gallery record inside Studio Editor
  const openExistingCutoutInStudio = useCallback(
    (payload: {
      id: string;
      name: string;
      originalBlob: Blob;
      cutoutBlob: Blob;
      width: number;
      height: number;
      model: ModelQuality;
      durationMs: number | null;
    }) => {
      const originalUrl = URL.createObjectURL(payload.originalBlob);
      const cutoutUrl = URL.createObjectURL(payload.cutoutBlob);
      setActiveJob((prev) => {
        if (prev?.originalUrl) URL.revokeObjectURL(prev.originalUrl);
        if (prev?.cutoutUrl) URL.revokeObjectURL(prev.cutoutUrl);
        if (prev?.editedCutoutUrl) URL.revokeObjectURL(prev.editedCutoutUrl);
        return {
          id: payload.id,
          name: payload.name,
          originalBlob: payload.originalBlob,
          originalUrl,
          cutoutBlob: payload.cutoutBlob,
          cutoutUrl,
          editedCutoutBlob: null,
          editedCutoutUrl: null,
          width: payload.width,
          height: payload.height,
          model: payload.model,
          durationMs: payload.durationMs,
        };
      });
      setEditorSettings(DEFAULT_EDITOR_SETTINGS);
      setViewMode('compare');
      setNavSection('studio');
    },
    []
  );

  const handleCommitBrushEdit = useCallback((blob: Blob) => {
    const url = URL.createObjectURL(blob);
    setActiveJob((prev) => {
      if (!prev) return prev;
      if (prev.editedCutoutUrl) URL.revokeObjectURL(prev.editedCutoutUrl);
      return {
        ...prev,
        editedCutoutBlob: blob,
        editedCutoutUrl: url,
      };
    });
  }, []);

  const handleResetBrushEdit = useCallback(() => {
    setActiveJob((prev) => {
      if (!prev) return prev;
      if (prev.editedCutoutUrl) URL.revokeObjectURL(prev.editedCutoutUrl);
      return {
        ...prev,
        editedCutoutBlob: null,
        editedCutoutUrl: null,
      };
    });
  }, []);

  const handleDownloadStudio = useCallback(
    async (format: ExportFormat, scale: ExportScale) => {
      if (!activeJob) return;
      const srcUrl = activeJob.editedCutoutUrl ?? activeJob.cutoutUrl;
      if (!srcUrl) return;
      const blob = await exportComposedBlob(
        srcUrl,
        editorSettings,
        format,
        scale,
        activeJob.originalUrl
      );
      triggerBlobDownload(blob, activeJob.name, format);
    },
    [activeJob, editorSettings]
  );

  const handleCopyStudioClipboard = useCallback(async (): Promise<boolean> => {
    if (!activeJob) return false;
    const srcUrl = activeJob.editedCutoutUrl ?? activeJob.cutoutUrl;
    if (!srcUrl) return false;
    try {
      const blob = await exportComposedBlob(
        srcUrl,
        editorSettings,
        'image/png',
        1,
        activeJob.originalUrl
      );
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch {
      return false;
    }
  }, [activeJob, editorSettings]);

  const handleSettingsChange = useCallback(
    (next: EditorSettings) => {
      setEditorSettings(next);
      if (next.aspectPreset !== 'original' && viewMode === 'compare') {
        setViewMode('result');
      }
    },
    [viewMode]
  );

  const handleDeleteHistory = async (id: string) => {
    await deleteHistoryRecord(id);
    await refreshHistory();
  };

  const handleClearHistory = async () => {
    await clearHistoryRecords();
    await refreshHistory();
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-[#F6F6F4] dark:bg-[#0B0B0D] text-[#111113] dark:text-[#F4F4F5] transition-colors duration-150">
      {/* Hidden Global File Picker */}
      <input
        ref={hiddenUploadRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleSelectFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Priority Bubble Navigation */}
      <BubbleNav
        active={navSection}
        onSelect={setNavSection}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        batchCount={batchItems.length}
        historyCount={historyRecords.length}
        onQuickUpload={() => hiddenUploadRef.current?.click()}
      />

      {/* Error Toast / Banner */}
      {errorBanner && (
        <div className="mx-auto max-w-[1200px] w-full px-4 sm:px-6 mb-3">
          <div className="rounded-2xl bg-[#FEF2F2] dark:bg-[#450A0A] border border-[#FECACA] dark:border-[#7F1D1D] px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Tutup pesan kesalahan"
              className="p-1 rounded-full hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full min-w-0">
        {navSection === 'studio' &&
          (!activeJob ? (
            <StudioDropzone
              model={model}
              onChangeModel={setModel}
              onSelectFiles={handleSelectFiles}
              onSelectSample={handleSelectSample}
              onOpenFileDialog={() => hiddenUploadRef.current?.click()}
            />
          ) : (
            <section className="mx-auto max-w-[1320px] px-3 sm:px-6 pt-2 pb-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                <div className="lg:col-span-8 min-w-0">
                  <StudioCanvas
                    job={activeJob}
                    settings={editorSettings}
                    viewMode={viewMode}
                    onChangeViewMode={setViewMode}
                    isProcessing={isProcessing}
                    progressPercent={progressPercent}
                    progressStage={progressStage}
                    elapsedSec={elapsedSec}
                    onCancelProcessing={cancelStudioProcessing}
                    onCommitBrushEdit={handleCommitBrushEdit}
                    onResetBrushEdit={handleResetBrushEdit}
                  />
                </div>
                <div className="lg:col-span-4 lg:sticky lg:top-20 min-w-0">
                  <StudioControls
                    job={activeJob}
                    settings={editorSettings}
                    onChangeSettings={handleSettingsChange}
                    model={model}
                    onChangeModel={setModel}
                    onReprocess={handleReprocessStudio}
                    isProcessing={isProcessing}
                    onDownload={handleDownloadStudio}
                    onCopyClipboard={handleCopyStudioClipboard}
                    onUploadNew={() => hiddenUploadRef.current?.click()}
                    onOpenMagicWand={() => setViewMode('brush')}
                  />
                </div>
              </div>
            </section>
          ))}

        {navSection === 'batch' && (
          <BatchView
            items={batchItems}
            model={model}
            onChangeModel={setModel}
            isRunning={isBatchRunning}
            onAddFiles={handleAddBatchFiles}
            onStartBatch={handleStartBatch}
            onStopBatch={handleStopBatch}
            onRemoveItem={handleRemoveBatchItem}
            onClearAll={handleClearBatch}
            onOpenInStudio={(item) => {
              if (!item.cutoutBlob) return;
              openExistingCutoutInStudio({
                id: item.id,
                name: item.name,
                originalBlob: item.file,
                cutoutBlob: item.cutoutBlob,
                width: item.width,
                height: item.height,
                model,
                durationMs: item.durationMs,
              });
            }}
          />
        )}

        {navSection === 'galeri' && (
          <GalleryView
            records={historyRecords}
            onOpenRecord={(rec) => openExistingCutoutInStudio(rec)}
            onDeleteRecord={handleDeleteHistory}
            onClearAll={handleClearHistory}
            onGoStudio={() => setNavSection('studio')}
          />
        )}

        {navSection === 'deploy' && <DeployView model={model} />}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-[#E4E4E7] dark:border-[#27272A] py-5 px-4 sm:px-6">
        <div className="mx-auto max-w-[1280px] flex flex-wrap items-center justify-between gap-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">
          <span>KlipLatar · Studio hapus latar belakang foto HD lokal</span>
          <span>Gratis tanpa batas · Siap publikasi statis di GitHub Pages</span>
        </div>
      </footer>
    </div>
  );
}
