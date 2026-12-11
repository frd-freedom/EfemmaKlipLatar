import { removeBackground, preload, type Config } from '@imgly/background-removal';
import type { ModelQuality } from '../types';

type WorkerRequest =
  | {
      type: 'remove';
      id: string;
      blob: Blob;
      model: ModelQuality;
    }
  | {
      type: 'preload';
      id: string;
      model: ModelQuality;
    };

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'preload') {
    try {
      await preload({
        model: msg.model,
        device: 'cpu',
        rescale: true,
        output: { format: 'image/png', quality: 1 },
      });
      self.postMessage({ type: 'preload-done', id: msg.id });
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: msg.id,
        message: err instanceof Error ? err.message : 'Gagal memuat model AI',
      });
    }
    return;
  }

  if (msg.type === 'remove') {
    try {
      const config: Config = {
        model: msg.model,
        device: 'cpu',
        rescale: true,
        proxyToWorker: false,
        output: {
          format: 'image/png',
          quality: 1,
        },
        progress: (key: string, current: number, total: number) => {
          self.postMessage({
            type: 'progress',
            id: msg.id,
            key,
            current,
            total,
          });
        },
      };

      const resultBlob = await removeBackground(msg.blob, config);
      self.postMessage({
        type: 'result',
        id: msg.id,
        blob: resultBlob,
      });
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: msg.id,
        message: err instanceof Error ? err.message : 'Gagal menghapus latar gambar',
      });
    }
  }
};
