import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Wand2,
  Eraser,
  Paintbrush,
  Undo2,
  Redo2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  MoveHorizontal,
  Eye,
  SplitSquareHorizontal,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type {
  ActiveImageJob,
  BrushTool,
  EditorSettings,
  StudioViewMode,
} from '../types';
import { loadImageFromUrl, renderComposedCanvas } from '../lib/imageComposer';
import { magicWandEraseGap } from '../lib/gapCleanup';

interface StudioCanvasProps {
  job: ActiveImageJob;
  settings: EditorSettings;
  viewMode: StudioViewMode;
  onChangeViewMode: (mode: StudioViewMode) => void;
  isProcessing: boolean;
  progressPercent: number;
  progressStage: string;
  elapsedSec: number;
  onCancelProcessing: () => void;
  onCommitBrushEdit: (blob: Blob) => void;
  onResetBrushEdit: () => void;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  job,
  settings,
  viewMode,
  onChangeViewMode,
  isProcessing,
  progressPercent,
  progressStage,
  elapsedSec,
  onCancelProcessing,
  onCommitBrushEdit,
  onResetBrushEdit,
}) => {
  const [splitPct, setSplitPct] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [composedPreviewUrl, setComposedPreviewUrl] = useState<string | null>(null);

  // Brush & Magic Wand state
  const [brushTool, setBrushTool] = useState<BrushTool>('wand');
  const [brushSize, setBrushSize] = useState(34);
  const [brushSoftness, setBrushSoftness] = useState(25);
  const [wandTolerance, setWandTolerance] = useState(32);
  const [historyLen, setHistoryLen] = useState(0);
  const [redoLen, setRedoLen] = useState(0);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const brushCanvasRef = useRef<HTMLCanvasElement>(null);
  const originalImgRef = useRef<HTMLImageElement | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const activeCutoutUrl = job.editedCutoutUrl ?? job.cutoutUrl;

  // Render composed preview whenever cutout or settings change
  useEffect(() => {
    if (!activeCutoutUrl) {
      setComposedPreviewUrl(null);
      return;
    }

    let cancelled = false;

    renderComposedCanvas(activeCutoutUrl, settings, 1, false, job.originalUrl)
      .then((canvas) => {
        if (cancelled) return;
        canvas.toBlob((blob) => {
          if (cancelled || !blob) return;
          const objectUrl = URL.createObjectURL(blob);
          setComposedPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return objectUrl;
          });
        }, 'image/png');
      })
      .catch(() => {
        if (!cancelled) setComposedPreviewUrl(activeCutoutUrl);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCutoutUrl, settings, job.originalUrl]);

  // Initialize brush canvas when entering brush mode
  useEffect(() => {
    if (viewMode !== 'brush' || !activeCutoutUrl) return;
    let cancelled = false;

    Promise.all([loadImageFromUrl(job.originalUrl), loadImageFromUrl(activeCutoutUrl)])
      .then(([origImg, cutImg]) => {
        if (cancelled) return;
        originalImgRef.current = origImg;
        const canvas = brushCanvasRef.current;
        if (!canvas) return;
        canvas.width = cutImg.naturalWidth;
        canvas.height = cutImg.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(cutImg, 0, 0);
        const initialSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        undoStackRef.current = [initialSnap];
        redoStackRef.current = [];
        setHistoryLen(0);
        setRedoLen(0);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [viewMode, job.id, job.originalUrl, job.cutoutUrl]);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(2, Math.min(98, pct)));
  }, []);

  useEffect(() => {
    if (!isDraggingSplit) return;
    const handleMove = (e: PointerEvent) => updateSplitFromClientX(e.clientX);
    const handleUp = () => setIsDraggingSplit(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isDraggingSplit, updateSplitFromClientX]);

  // Brush coordinate helper
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = brushCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      scaleFactor: scaleX,
    };
  };

  const paintDab = (ctx: CanvasRenderingContext2D, x: number, y: number, radiusPx: number) => {
    const blurPx = (radiusPx * brushSoftness) / 150;
    if (brushTool === 'erase') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (blurPx > 0.5) {
        ctx.filter = `blur(${blurPx}px)`;
      }
      ctx.beginPath();
      ctx.arc(x, y, radiusPx, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();
      ctx.restore();
    } else if (brushTool === 'restore' && originalImgRef.current) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(x, y, radiusPx, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(originalImgRef.current, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
  };

  const commitCanvasSnapshot = () => {
    const canvas = brushCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 21) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setHistoryLen(undoStackRef.current.length - 1);
    setRedoLen(0);

    canvas.toBlob((blob) => {
      if (blob) onCommitBrushEdit(blob);
    }, 'image/png');
  };

  const handleBrushPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = brushCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pt = getCanvasPoint(e);
    if (!ctx || !pt) return;

    if (brushTool === 'wand') {
      const changed = magicWandEraseGap(ctx, pt.x, pt.y, wandTolerance);
      if (changed) {
        commitCanvasSnapshot();
      }
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPointRef.current = { x: pt.x, y: pt.y };
    const radiusPx = (brushSize / 2) * pt.scaleFactor;
    paintDab(ctx, pt.x, pt.y, radiusPx);
  };

  const handleBrushPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursorPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });

    if (!isDrawingRef.current || brushTool === 'wand') return;
    const canvas = brushCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pt = getCanvasPoint(e);
    if (!ctx || !pt) return;

    const radiusPx = (brushSize / 2) * pt.scaleFactor;
    const prev = lastPointRef.current ?? { x: pt.x, y: pt.y };
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const step = Math.max(2, radiusPx * 0.25);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let i = 1; i <= steps; i++) {
      const ix = prev.x + ((pt.x - prev.x) * i) / steps;
      const iy = prev.y + ((pt.y - prev.y) * i) / steps;
      paintDab(ctx, ix, iy, radiusPx);
    }

    lastPointRef.current = { x: pt.x, y: pt.y };
  };

  const handleBrushPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    commitCanvasSnapshot();
  };

  const handleUndo = () => {
    const canvas = brushCanvasRef.current;
    if (!canvas || undoStackRef.current.length <= 1) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const current = undoStackRef.current.pop();
    if (current) redoStackRef.current.push(current);
    const previous = undoStackRef.current[undoStackRef.current.length - 1];
    if (previous) {
      ctx.putImageData(previous, 0, 0);
      setHistoryLen(undoStackRef.current.length - 1);
      setRedoLen(redoStackRef.current.length);
      canvas.toBlob((blob) => {
        if (blob) onCommitBrushEdit(blob);
      }, 'image/png');
    }
  };

  const handleRedo = () => {
    const canvas = brushCanvasRef.current;
    if (!canvas || redoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const next = redoStackRef.current.pop();
    if (next) {
      undoStackRef.current.push(next);
      ctx.putImageData(next, 0, 0);
      setHistoryLen(undoStackRef.current.length - 1);
      setRedoLen(redoStackRef.current.length);
      canvas.toBlob((blob) => {
        if (blob) onCommitBrushEdit(blob);
      }, 'image/png');
    }
  };

  const handleResetBrush = () => {
    onResetBrushEdit();
    if (job.cutoutUrl && brushCanvasRef.current) {
      loadImageFromUrl(job.cutoutUrl).then((img) => {
        const canvas = brushCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        undoStackRef.current = [snap];
        redoStackRef.current = [];
        setHistoryLen(0);
        setRedoLen(0);
      });
    }
  };

  const hasResult = Boolean(activeCutoutUrl);
  const canCompare = hasResult && settings.aspectPreset === 'original';

  return (
    <div className="flex flex-col gap-3 w-full min-w-0">
      {/* Top Stage Toolbar (100% responsive on mobile & desktop, zero horizontal overflow) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 w-full">
        {/* View Mode Segmented Switch */}
        <div className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 rounded-2xl sm:rounded-full bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] w-full sm:w-auto">
          <button
            type="button"
            disabled={!canCompare}
            onClick={() => onChangeViewMode('compare')}
            className={`h-9 px-2 sm:px-3.5 rounded-xl sm:rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              viewMode === 'compare'
                ? 'bg-[#111113] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5 shrink-0 hidden xs:block sm:block" />
            <span className="truncate">Banding</span>
          </button>

          <button
            type="button"
            disabled={!hasResult}
            onClick={() => onChangeViewMode('result')}
            className={`h-9 px-2 sm:px-3.5 rounded-xl sm:rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              viewMode === 'result'
                ? 'bg-[#111113] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0 hidden xs:block sm:block" />
            <span className="truncate">Hasil HD</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode('original')}
            className={`h-9 px-2 sm:px-3.5 rounded-xl sm:rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              viewMode === 'original'
                ? 'bg-[#111113] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0 hidden xs:block sm:block" />
            <span className="truncate">Asli</span>
          </button>

          <button
            type="button"
            disabled={!hasResult}
            onClick={() => onChangeViewMode('brush')}
            className={`h-9 px-2 sm:px-3.5 rounded-xl sm:rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              viewMode === 'brush'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111113] dark:hover:text-white'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5 shrink-0 hidden xs:block sm:block" />
            <span className="truncate">Kuas</span>
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] sm:hidden font-mono-num">
            {job.width} x {job.height} px
          </span>
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
              aria-label="Perkecil tampilan"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num text-xs text-[#3F3F46] dark:text-[#D4D4D8] px-1 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              aria-label="Perbesar tampilan"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Pas layar"
              title="Reset zoom"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Brush & Magic Wand Sub-Toolbar */}
      {viewMode === 'brush' && hasResult && (
        <div className="flex flex-col gap-3 px-3.5 sm:px-4 py-3 rounded-2xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A]">
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setBrushTool('wand')}
              className={`h-9 px-2.5 sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                brushTool === 'wand'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#D4D4D8]'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Hapus Celah</span>
            </button>

            <button
              type="button"
              onClick={() => setBrushTool('erase')}
              className={`h-9 px-2.5 sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                brushTool === 'erase'
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#D4D4D8]'
              }`}
            >
              <Eraser className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Hapus Kuas</span>
            </button>

            <button
              type="button"
              onClick={() => setBrushTool('restore')}
              className={`h-9 px-2.5 sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                brushTool === 'restore'
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#D4D4D8]'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Pulihkan</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {brushTool === 'wand' ? (
              <label className="flex items-center gap-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA] flex-1 min-w-[180px]">
                <span className="shrink-0">Toleransi Warna</span>
                <input
                  type="range"
                  min={8}
                  max={75}
                  value={wandTolerance}
                  onChange={(e) => setWandTolerance(Number(e.target.value))}
                  className="studio-slider flex-1 max-w-[160px]"
                />
                <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5] w-7 text-right">
                  {wandTolerance}
                </span>
              </label>
            ) : (
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <label className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  <span>Ukuran</span>
                  <input
                    type="range"
                    min={8}
                    max={120}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="studio-slider w-20 sm:w-24"
                  />
                  <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5] w-7 text-right">
                    {brushSize}
                  </span>
                </label>

                <label className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  <span>Halus</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={brushSoftness}
                    onChange={(e) => setBrushSoftness(Number(e.target.value))}
                    className="studio-slider w-16 sm:w-20"
                  />
                  <span className="font-mono-num text-[#111113] dark:text-[#F4F4F5] w-8 text-right">
                    {brushSoftness}%
                  </span>
                </label>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={historyLen === 0}
                onClick={handleUndo}
                title="Urungkan"
                aria-label="Urungkan"
                className="h-9 w-9 rounded-full flex items-center justify-center bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#111113] dark:text-[#F4F4F5] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={redoLen === 0}
                onClick={handleRedo}
                title="Ulangi"
                aria-label="Ulangi"
                className="h-9 w-9 rounded-full flex items-center justify-center bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#111113] dark:text-[#F4F4F5] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetBrush}
                title="Reset kuas ke hasil AI"
                className="h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#D4D4D8] hover:text-[#111113] dark:hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Viewport Canvas Frame */}
      <div className="relative w-full min-h-[360px] sm:min-h-[460px] lg:min-h-[560px] rounded-3xl overflow-hidden border border-[#E4E4E7] dark:border-[#27272A] checkerboard-light flex items-center justify-center p-3 sm:p-6">
        <div
          className="relative flex items-center justify-center transition-transform duration-150 max-w-full"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* Compare Mode */}
          {viewMode === 'compare' && canCompare && composedPreviewUrl ? (
            <div
              ref={stageRef}
              onPointerDown={(e) => {
                setIsDraggingSplit(true);
                updateSplitFromClientX(e.clientX);
              }}
              className="relative select-none touch-none cursor-ew-resize overflow-hidden rounded-2xl max-h-[420px] sm:max-h-[480px] lg:max-h-[520px] shadow-[0_12px_36px_rgba(17,17,19,0.12)]"
            >
              {/* Right Layer (Cutout Result) */}
              <img
                src={composedPreviewUrl}
                alt={`Hasil hapus latar ${job.name}`}
                referrerPolicy="no-referrer"
                draggable={false}
                className="block max-h-[420px] sm:max-h-[480px] lg:max-h-[520px] max-w-full w-auto h-auto object-contain checkerboard-light"
              />

              {/* Left Layer (Original Clipped) */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <img
                  src={job.originalUrl}
                  alt={`Foto asli ${job.name}`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="block w-full h-full object-contain"
                />
              </div>

              {/* Split Line & Handle */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none"
                style={{ left: `${splitPct}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-[#111113] text-white border-2 border-white flex items-center justify-center shadow-md">
                  <MoveHorizontal className="w-4 h-4" />
                </div>
              </div>

              {/* Corner Labels */}
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-[#111113]/85 text-white text-[11px] font-medium pointer-events-none">
                Asli
              </div>
              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-medium pointer-events-none">
                Hasil HD
              </div>
            </div>
          ) : viewMode === 'brush' && hasResult ? (
            /* Precision Brush & Magic Wand Canvas */
            <div className="relative inline-block rounded-2xl overflow-hidden shadow-[0_12px_36px_rgba(17,17,19,0.12)] checkerboard-light max-w-full">
              <canvas
                ref={brushCanvasRef}
                onPointerDown={handleBrushPointerDown}
                onPointerMove={handleBrushPointerMove}
                onPointerUp={handleBrushPointerUp}
                onPointerLeave={() => {
                  setCursorPos((p) => ({ ...p, visible: false }));
                  handleBrushPointerUp();
                }}
                className={`block max-h-[420px] sm:max-h-[480px] lg:max-h-[520px] max-w-full w-auto h-auto touch-none ${
                  brushTool === 'wand' ? 'cursor-crosshair' : 'cursor-none'
                }`}
              />
              {cursorPos.visible && brushTool !== 'wand' && (
                <div
                  className={`pointer-events-none absolute rounded-full border-2 ${
                    brushTool === 'erase' ? 'border-[#DC2626]' : 'border-[#16A34A]'
                  }`}
                  style={{
                    width: `${brushSize}px`,
                    height: `${brushSize}px`,
                    left: `${cursorPos.x - brushSize / 2}px`,
                    top: `${cursorPos.y - brushSize / 2}px`,
                  }}
                />
              )}
            </div>
          ) : viewMode === 'original' || !composedPreviewUrl ? (
            /* Original Image */
            <img
              src={job.originalUrl}
              alt={`Foto asli ${job.name}`}
              referrerPolicy="no-referrer"
              className="block max-h-[420px] sm:max-h-[480px] lg:max-h-[520px] max-w-full w-auto h-auto rounded-2xl object-contain shadow-[0_12px_36px_rgba(17,17,19,0.12)]"
            />
          ) : (
            /* Composed HD Result */
            <img
              src={composedPreviewUrl}
              alt={`Hasil potong latar ${job.name}`}
              referrerPolicy="no-referrer"
              className="block max-h-[420px] sm:max-h-[480px] lg:max-h-[520px] max-w-full w-auto h-auto rounded-2xl object-contain shadow-[0_12px_36px_rgba(17,17,19,0.12)] checkerboard-light"
            />
          )}
        </div>

        {/* Non-Blocking Live Progress Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-20 bg-white/92 dark:bg-[#0B0B0D]/92 flex flex-col items-center justify-center p-4 sm:p-6 text-center">
            <div className="w-full max-w-xs sm:max-w-sm rounded-3xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-5 sm:p-6">
              <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center">
                <svg
                  className="w-6 h-6 animate-spin"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    stroke="currentColor"
                    strokeOpacity="0.25"
                    strokeWidth="3"
                  />
                  <path
                    d="M21 12a9 9 0 0 0-9-9"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <p className="text-sm sm:text-base font-semibold text-[#111113] dark:text-[#F4F4F5] mb-1">
                {progressStage}
              </p>
              <div className="flex items-baseline justify-center gap-2 mb-4">
                <span className="font-mono-num text-2xl sm:text-3xl font-bold text-[#2563EB]">
                  {progressPercent}%
                </span>
                {elapsedSec > 0 && (
                  <span className="font-mono-num text-xs text-[#71717A] dark:text-[#A1A1AA]">
                    {elapsedSec} dtk
                  </span>
                )}
              </div>
              <div className="w-full h-2 rounded-full bg-[#E4E4E7] dark:bg-[#27272A] overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] rounded-full transition-all duration-200"
                  style={{ width: `${Math.max(5, progressPercent)}%` }}
                />
              </div>
              <p className="mt-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                Berjalan di latar belakang perangkat agar layar tetap lancar
              </p>
              <button
                type="button"
                onClick={onCancelProcessing}
                className="mt-4 h-9 px-4 rounded-full bg-[#F4F4F5] dark:bg-[#1E1E22] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batalkan</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quiet Unboxed Image Metadata Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#71717A] dark:text-[#A1A1AA]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-medium text-[#111113] dark:text-[#F4F4F5] truncate max-w-[180px] sm:max-w-[240px]">
            {job.name}
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="font-mono-num hidden sm:inline">
            {job.width} x {job.height} px
          </span>
          {job.durationMs !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {(job.durationMs / 1000).toFixed(1)} dtk
              </span>
            </>
          )}
        </div>
        {viewMode === 'compare' && canCompare && (
          <span>Geser garis tengah untuk membandingkan</span>
        )}
        {viewMode === 'brush' && brushTool === 'wand' && (
          <span>Ketuk sekali pada celah latar yang tersisa untuk menghapus otomatis</span>
        )}
        {viewMode === 'brush' && brushTool !== 'wand' && (
          <span>Sapukan langsung pada gambar untuk menyempurnakan tepi</span>
        )}
      </div>
    </div>
  );
};
