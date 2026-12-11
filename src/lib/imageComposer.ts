import type { AspectPreset, EditorSettings, ExportFormat, ExportScale } from '../types';
import { applyGapCleanup } from './gapCleanup';

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar di canvas'));
    img.src = url;
  });
}

export async function readImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImageFromUrl(url);
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function getTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  aspectPreset: AspectPreset,
  scale: ExportScale = 1
): { width: number; height: number } {
  const baseMax = Math.max(srcWidth, srcHeight);
  let width = srcWidth;
  let height = srcHeight;

  if (aspectPreset === '1x1') {
    width = baseMax;
    height = baseMax;
  } else if (aspectPreset === '4x5') {
    width = Math.round(baseMax * 0.8);
    height = baseMax;
  } else if (aspectPreset === '3x4') {
    width = Math.round(baseMax * 0.75);
    height = baseMax;
  } else if (aspectPreset === '16x9') {
    width = baseMax;
    height = Math.round((baseMax * 9) / 16);
  }

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function applyAlphaRefinement(
  sourceImg: HTMLImageElement,
  originalImg: HTMLImageElement | null,
  edgeSmooth: number,
  alphaContrast: number,
  gapCleanup: number
): HTMLCanvasElement {
  const w = sourceImg.naturalWidth;
  const h = sourceImg.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  if (edgeSmooth > 0) {
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = w;
    maskCanvas.height = h;
    const mctx = maskCanvas.getContext('2d');
    if (mctx) {
      mctx.filter = `blur(${edgeSmooth * 0.6}px)`;
      mctx.drawImage(sourceImg, 0, 0, w, h);
      mctx.filter = 'none';
      ctx.drawImage(maskCanvas, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.drawImage(sourceImg, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.drawImage(sourceImg, 0, 0, w, h);
    }
  } else {
    ctx.drawImage(sourceImg, 0, 0, w, h);
  }

  const needsPixelPass = alphaContrast !== 0 || (gapCleanup > 0 && originalImg !== null);

  if (needsPixelPass) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    if (gapCleanup > 0 && originalImg) {
      const origCanvas = document.createElement('canvas');
      origCanvas.width = w;
      origCanvas.height = h;
      const octx = origCanvas.getContext('2d', { willReadFrequently: true });
      if (octx) {
        octx.drawImage(originalImg, 0, 0, w, h);
        const origData = octx.getImageData(0, 0, w, h).data;
        applyGapCleanup(data, origData, w, h, gapCleanup);
      }
    }

    if (alphaContrast !== 0) {
      const factor =
        alphaContrast > 0
          ? 1 + alphaContrast * 0.04
          : 1 / (1 + Math.abs(alphaContrast) * 0.02);
      const thresholdShift = alphaContrast * 0.6;
      for (let i = 3; i < data.length; i += 4) {
        const a = data[i];
        if (a === 0 || a === 255) continue;
        const adjusted = (a - 128 + thresholdShift) * factor + 128;
        data[i] = adjusted < 0 ? 0 : adjusted > 255 ? 255 : Math.round(adjusted);
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

export async function renderComposedCanvas(
  cutoutUrl: string,
  settings: EditorSettings,
  scale: ExportScale = 1,
  forceSolidForJpeg = false,
  originalUrl?: string | null
): Promise<HTMLCanvasElement> {
  const cutoutImg = await loadImageFromUrl(cutoutUrl);
  let originalImg: HTMLImageElement | null = null;
  if (settings.gapCleanup > 0 && originalUrl) {
    try {
      originalImg = await loadImageFromUrl(originalUrl);
    } catch {
      originalImg = null;
    }
  }

  const needsRefinement =
    settings.edgeSmooth > 0 ||
    settings.alphaContrast !== 0 ||
    (settings.gapCleanup > 0 && originalImg !== null);

  const refinedCutout = needsRefinement
    ? applyAlphaRefinement(
        cutoutImg,
        originalImg,
        settings.edgeSmooth,
        settings.alphaContrast,
        settings.gapCleanup
      )
    : cutoutImg;

  const { width, height } = getTargetDimensions(
    cutoutImg.naturalWidth,
    cutoutImg.naturalHeight,
    settings.aspectPreset,
    scale
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Background layer (solid flat color or custom photo, zero gradients)
  if (settings.bgMode === 'solid') {
    ctx.fillStyle = settings.solidColor;
    ctx.fillRect(0, 0, width, height);
  } else if (settings.bgMode === 'image' && settings.bgImageUrl) {
    try {
      const bgImg = await loadImageFromUrl(settings.bgImageUrl);
      const bgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
      const canvasRatio = width / height;
      let drawW = width;
      let drawH = height;
      let offsetX = 0;
      let offsetY = 0;
      if (bgRatio > canvasRatio) {
        drawW = height * bgRatio;
        offsetX = -(drawW - width) / 2;
      } else {
        drawH = width / bgRatio;
        offsetY = -(drawH - height) / 2;
      }
      ctx.drawImage(bgImg, offsetX, offsetY, drawW, drawH);
    } catch {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
  } else if (forceSolidForJpeg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Fit foreground subject with optional margin padding
  const padX = (width * settings.paddingPct) / 100;
  const padY = (height * settings.paddingPct) / 100;
  const availW = Math.max(1, width - padX * 2);
  const availH = Math.max(1, height - padY * 2);

  const fgRatio = cutoutImg.naturalWidth / cutoutImg.naturalHeight;
  let fgW = availW;
  let fgH = fgW / fgRatio;
  if (fgH > availH) {
    fgH = availH;
    fgW = fgH * fgRatio;
  }

  const fgX = (width - fgW) / 2;
  const fgY = (height - fgH) / 2;

  ctx.save();
  if (settings.shadowEnabled) {
    ctx.shadowColor = 'rgba(17, 17, 19, 0.28)';
    ctx.shadowBlur = settings.shadowBlur * scale;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(settings.shadowBlur * 0.35 * scale);
  }
  ctx.drawImage(refinedCutout, fgX, fgY, fgW, fgH);
  ctx.restore();

  return canvas;
}

export async function exportComposedBlob(
  cutoutUrl: string,
  settings: EditorSettings,
  format: ExportFormat,
  scale: ExportScale = 1,
  originalUrl?: string | null
): Promise<Blob> {
  const forceSolid = format === 'image/jpeg' && settings.bgMode === 'transparent';
  const canvas = await renderComposedCanvas(
    cutoutUrl,
    settings,
    scale,
    forceSolid,
    originalUrl
  );
  const quality = format === 'image/png' ? 1 : 0.96;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal mengekspor gambar HD'));
        }
      },
      format,
      quality
    );
  });
}

export function triggerBlobDownload(blob: Blob, baseName: string, format: ExportFormat): void {
  const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
  const cleanName = baseName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanName || 'kliplatar'}_hd.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
