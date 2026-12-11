import { removeBackground, preload, type Config } from '@imgly/background-removal';
import type { ModelQuality } from '../types';

export interface RemovalProgress {
  percent: number;
  stage: string;
  elapsedSec: number;
}

export interface RemovalResult {
  blob: Blob;
  durationMs: number;
  usedDevice: 'cpu';
}

export interface RemovalHandle {
  promise: Promise<RemovalResult>;
  cancel: () => void;
}

export async function detectWebGPU(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    gpu?: {
      requestAdapter: () => Promise<{ features?: Set<string> } | null>;
    };
  };
  if (!nav.gpu) return false;
  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) return false;
    return Boolean(adapter.features && adapter.features.has('shader-f16'));
  } catch {
    return false;
  }
}

function mapDownloadStage(key: string): string {
  const lower = key.toLowerCase();
  if (lower.includes('wasm')) {
    return 'Menyiapkan mesin WebAssembly lokal';
  }
  return 'Mengunduh bobot model AI ke cache browser';
}

function mapInferenceSubStage(percent: number): string {
  if (percent < 78) return 'Menganalisis struktur subjek utama';
  if (percent < 87) return 'Memisahkan detail rambut dan celah latar';
  if (percent < 94) return 'Menyempurnakan masker transparansi HD';
  return 'Merender gambar resolusi penuh';
}

function canUseWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap !== 'undefined'
  );
}

async function ensureBlob(source: Blob | string): Promise<Blob> {
  if (source instanceof Blob) return source;
  const res = await fetch(source);
  return res.blob();
}

export function startBackgroundRemoval(
  source: Blob | string,
  model: ModelQuality,
  onProgress?: (info: RemovalProgress) => void
): RemovalHandle {
  const startedAt = performance.now();
  let cancelled = false;
  let activeWorker: Worker | null = null;
  let smoothTimer: number | null = null;

  const clearSmoothTimer = () => {
    if (smoothTimer !== null) {
      window.clearInterval(smoothTimer);
      smoothTimer = null;
    }
  };

  const getElapsed = () => Math.max(0, Math.floor((performance.now() - startedAt) / 1000));

  let rejectOuter: ((reason?: unknown) => void) | null = null;

  const cancel = () => {
    cancelled = true;
    clearSmoothTimer();
    if (activeWorker) {
      activeWorker.terminate();
      activeWorker = null;
    }
    if (rejectOuter) {
      rejectOuter(new Error('CANCELLED'));
      rejectOuter = null;
    }
  };

  const promise = new Promise<RemovalResult>((resolve, reject) => {
    rejectOuter = reject;

    (async () => {
      try {
        const inputBlob = await ensureBlob(source);
        if (cancelled) return;

        let currentPercent = 5;
        let inInference = false;
        let inferenceStartedAt = 0;

        // Expected inference duration in ms for smooth asymptotic progress (70% -> 97%)
        const expectedMs =
          model === 'isnet' ? 18000 : model === 'isnet_fp16' ? 9500 : 4500;

        const emit = (pct: number, stage: string) => {
          if (cancelled) return;
          currentPercent = Math.max(currentPercent, pct);
          onProgress?.({
            percent: Math.min(99, Math.round(currentPercent)),
            stage,
            elapsedSec: getElapsed(),
          });
        };

        const beginSmoothInferenceTicker = () => {
          if (inInference) return;
          inInference = true;
          inferenceStartedAt = performance.now();
          emit(70, mapInferenceSubStage(70));

          clearSmoothTimer();
          smoothTimer = window.setInterval(() => {
            if (cancelled) {
              clearSmoothTimer();
              return;
            }
            const elapsedInf = performance.now() - inferenceStartedAt;
            // Smooth asymptotic curve from 70% up to 97% so UI always shows live movement
            const asymptotic = 70 + 27 * (1 - Math.exp(-elapsedInf / expectedMs));
            const nextPct = Math.min(97, Math.max(currentPercent + 0.35, asymptotic));
            currentPercent = nextPct;
            onProgress?.({
              percent: Math.round(nextPct),
              stage: mapInferenceSubStage(nextPct),
              elapsedSec: getElapsed(),
            });
          }, 220);
        };

        const handleRawProgress = (key: string, current: number, total: number) => {
          if (cancelled) return;
          const lower = key.toLowerCase();
          if (lower.includes('compute') || lower.includes('inference')) {
            if (total > 0 && current >= total) {
              clearSmoothTimer();
              emit(98, 'Merender transparansi resolusi penuh');
            } else {
              beginSmoothInferenceTicker();
            }
            return;
          }
          if (lower.includes('encode') || lower.includes('output')) {
            clearSmoothTimer();
            emit(98, 'Merender transparansi resolusi penuh');
            return;
          }
          const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
          const pct = Math.max(6, Math.round(ratio * 68));
          emit(pct, mapDownloadStage(key));
        };

        emit(6, 'Menginisialisasi mesin WebAssembly lokal');

        const runOnMainThread = async (): Promise<Blob> => {
          const config: Config = {
            model,
            device: 'cpu',
            rescale: true,
            proxyToWorker: false,
            output: { format: 'image/png', quality: 1 },
            progress: handleRawProgress,
          };
          return removeBackground(inputBlob, config);
        };

        let resultBlob: Blob;

        if (canUseWorker()) {
          try {
            resultBlob = await new Promise<Blob>((resWorker, rejWorker) => {
              const worker = new Worker(
                new URL('../workers/bgRemoval.worker.ts', import.meta.url),
                { type: 'module' }
              );
              activeWorker = worker;
              const reqId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

              worker.onmessage = (e: MessageEvent) => {
                const data = e.data;
                if (!data || data.id !== reqId) return;
                if (data.type === 'progress') {
                  handleRawProgress(data.key, data.current, data.total);
                } else if (data.type === 'result') {
                  worker.terminate();
                  activeWorker = null;
                  resWorker(data.blob as Blob);
                } else if (data.type === 'error') {
                  worker.terminate();
                  activeWorker = null;
                  rejWorker(new Error(data.message || 'Gagal di worker'));
                }
              };

              worker.onerror = (err) => {
                worker.terminate();
                activeWorker = null;
                rejWorker(new Error(err.message || 'Worker tidak tersedia'));
              };

              worker.postMessage({
                type: 'remove',
                id: reqId,
                blob: inputBlob,
                model,
              });
            });
          } catch (workerErr) {
            if (cancelled) return;
            // Fallback seamlessly to main thread if worker fails to load
            clearSmoothTimer();
            inInference = false;
            resultBlob = await runOnMainThread();
            void workerErr;
          }
        } else {
          resultBlob = await runOnMainThread();
        }

        clearSmoothTimer();
        if (cancelled) return;

        onProgress?.({
          percent: 100,
          stage: 'Selesai',
          elapsedSec: getElapsed(),
        });

        resolve({
          blob: resultBlob,
          durationMs: Math.round(performance.now() - startedAt),
          usedDevice: 'cpu',
        });
      } catch (err) {
        clearSmoothTimer();
        if (!cancelled) {
          reject(err);
        }
      }
    })();
  });

  return { promise, cancel };
}

export async function runBackgroundRemoval(
  source: Blob | string,
  model: ModelQuality,
  _preferGpu: boolean,
  onProgress?: (info: RemovalProgress) => void
): Promise<RemovalResult> {
  return startBackgroundRemoval(source, model, onProgress).promise;
}

export async function warmupModel(model: ModelQuality): Promise<void> {
  if (canUseWorker()) {
    try {
      await new Promise<void>((resolve, reject) => {
        const worker = new Worker(
          new URL('../workers/bgRemoval.worker.ts', import.meta.url),
          { type: 'module' }
        );
        const reqId = `preload_${Date.now()}`;
        worker.onmessage = (e: MessageEvent) => {
          if (e.data?.id !== reqId) return;
          worker.terminate();
          if (e.data.type === 'preload-done') resolve();
          else reject(new Error(e.data.message || 'Gagal memuat model'));
        };
        worker.onerror = (err) => {
          worker.terminate();
          reject(err);
        };
        worker.postMessage({ type: 'preload', id: reqId, model });
      });
      return;
    } catch {
      // Fallback to main thread preload
    }
  }
  await preload({
    model,
    device: 'cpu',
    rescale: true,
    output: { format: 'image/png', quality: 1 },
  });
}
