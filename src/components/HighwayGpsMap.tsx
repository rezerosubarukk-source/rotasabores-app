import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Gauge,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { OrderStage, RouteCorridor } from '../types/marketplace';

interface HighwayGpsMapProps {
  corridor: RouteCorridor;
  progress: number; // 0 to 100
  stage: OrderStage;
  isRunning: boolean;
  speedMultiplier: 1 | 3;
  onToggleRunning: () => void;
  onToggleSpeed: () => void;
  onScrubProgress?: (nextProgress: number) => void;
  theme?: 'light' | 'dark';
}

const VIEWBOX_W = 640;
const VIEWBOX_H = 290;

// Compute point and tangent angle along a smooth cubic Bezier highway path
function getBezierPointAndAngle(percent: number) {
  const t = Math.max(0, Math.min(1, percent / 100));
  const p0 = { x: 86, y: 224 };
  const p1 = { x: 245, y: 220 };
  const p2 = { x: 355, y: 84 };
  const p3 = { x: 554, y: 82 };

  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  const x =
    uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x;
  const y =
    uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y;

  const dx =
    3 * uu * (p1.x - p0.x) +
    6 * u * t * (p2.x - p1.x) +
    3 * tt * (p3.x - p2.x);
  const dy =
    3 * uu * (p1.y - p0.y) +
    6 * u * t * (p2.y - p1.y) +
    3 * tt * (p3.y - p2.y);

  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

  return { x, y, angleDeg };
}

const HighwayGpsMapInner: React.FC<HighwayGpsMapProps> = ({
  corridor,
  progress,
  stage,
  isRunning,
  speedMultiplier,
  onToggleRunning,
  onToggleSpeed,
  onScrubProgress,
  theme = 'light',
}) => {
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string | null>(
    null
  );
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: VIEWBOX_W,
    h: VIEWBOX_H,
  });

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ w: rect.width, h: rect.height });
      }
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const carPose = useMemo(() => getBezierPointAndAngle(progress), [progress]);
  const carPxX = (carPose.x / VIEWBOX_W) * canvasSize.w;
  const carPxY = (carPose.y / VIEWBOX_H) * canvasSize.h;

  const remainingKm = Math.max(
    0,
    Math.round(corridor.distanceKm * (1 - progress / 100))
  );
  const remainingMinutes = Math.max(
    0,
    Math.round(corridor.durationMinutes * (1 - progress / 100))
  );
  const remainingHoursStr =
    remainingMinutes >= 60
      ? `${Math.floor(remainingMinutes / 60)}h ${String(
          remainingMinutes % 60
        ).padStart(2, '0')}min`
      : `${remainingMinutes} min`;

  const currentSpeedKmh =
    stage === 'pending_driver' || stage === 'accepted'
      ? 0
      : stage === 'picked_up'
      ? 38
      : stage === 'delivered' || progress >= 100
      ? 0
      : stage === 'arriving'
      ? 44
      : isRunning
      ? 92
      : 0;

  const activeCheckpoint = useMemo(() => {
    if (selectedCheckpointId) {
      return (
        corridor.checkpoints.find((c) => c.id === selectedCheckpointId) ||
        corridor.checkpoints[0]
      );
    }
    const passed = [...corridor.checkpoints]
      .reverse()
      .find((cp) => progress >= cp.progressPercent);
    return passed || corridor.checkpoints[0];
  }, [corridor.checkpoints, progress, selectedCheckpointId]);

  const isDark = theme === 'dark';

  const pathLength = 518;
  const dashOffset = pathLength * (1 - Math.max(0, Math.min(100, progress)) / 100);
  const badgeText = `${corridor.highwayName.split('/')[0].trim()} · ${corridor.originState} → ${corridor.destinationState}`;
  const badgeWidth = Math.max(158, badgeText.length * 6.8 + 24);

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        isDark
          ? 'bg-[#0D131F] border-slate-800 text-slate-100'
          : 'bg-white border-zinc-200 text-zinc-900'
      }`}
    >
      {/* Map Top Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b ${
          isDark
            ? 'border-slate-800 bg-[#111827]'
            : 'border-zinc-200 bg-zinc-50/80'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            <Navigation className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400 truncate">
              Rodovia {corridor.highwayName} · {corridor.distanceKm} km
            </p>
            <p className="text-sm font-semibold truncate">
              {corridor.originCity} - {corridor.originState} →{' '}
              {corridor.destinationCity} - {corridor.destinationState}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleRunning}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
                : 'bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-300'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar GPS</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Simular GPS</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSpeed}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap shrink-0 ${
              speedMultiplier === 3
                ? isDark
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-rose-600 text-white'
                : isDark
                ? 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                : 'bg-white text-zinc-700 border border-zinc-300 hover:bg-zinc-100'
            }`}
          >
            {speedMultiplier}x
          </button>

          {onScrubProgress && progress >= 99 && (
            <button
              type="button"
              onClick={() => onScrubProgress(10)}
              title="Reiniciar simulação na rodovia"
              className={`p-1.5 rounded-lg border transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Lightweight SVG Highway Canvas + GPU-composited translate3d Car Marker */}
      <div className="relative w-full">
        <div
          ref={canvasWrapRef}
          className="relative w-full aspect-[640/290] overflow-hidden"
        >
          <svg
            viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
            className="w-full h-full block select-none"
            role="img"
            aria-label={`Mapa interativo da rota rodoviária entre ${corridor.originCity} e ${corridor.destinationCity}`}
          >
            {/* Flat Background & Terrain Layers (zero heavy gradients/filters) */}
            <rect
              width="640"
              height="290"
              fill={isDark ? '#0B111E' : '#F4F4F6'}
            />
            <path
              d="M 0 155 Q 160 120 310 175 T 640 150 L 640 290 L 0 290 Z"
              fill={isDark ? '#11192B' : '#ECECEF'}
            />
            <path
              d="M 290 0 Q 380 95 520 50 L 640 30 L 640 0 Z"
              fill={isDark ? '#131D31' : '#E9EBEF'}
            />

            {/* Secondary Connecting Roads */}
            <path
              d="M 86 224 L 40 265 M 272 172 L 245 255 M 415 118 L 440 42 M 554 82 L 605 46"
              stroke={isDark ? '#243047' : '#D4D4D8'}
              strokeWidth="2.5"
              strokeDasharray="4 4"
              fill="none"
            />

            {/* Highway Shield Badge */}
            <g transform="translate(20, 20)">
              <rect
                width={badgeWidth}
                height="28"
                rx="6"
                fill={isDark ? '#162033' : '#FFFFFF'}
                stroke={isDark ? '#334155' : '#D4D4D8'}
              />
              <text
                x="12"
                y="18"
                fontSize="11"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
                fill={isDark ? '#94A3B8' : '#52525B'}
              >
                {badgeText}
              </text>
            </g>

            {/* Full Highway Asphalt Base */}
            <path
              d="M 86 224 C 245 220, 355 84, 554 82"
              fill="none"
              stroke={isDark ? '#1E293B' : '#D4D4D8'}
              strokeWidth="16"
              strokeLinecap="round"
            />

            {/* Center Lane Dashed Line */}
            <path
              d="M 86 224 C 245 220, 355 84, 554 82"
              fill="none"
              stroke={isDark ? '#475569' : '#FAFAFA'}
              strokeWidth="1.75"
              strokeDasharray="7 7"
              strokeLinecap="round"
            />

            {/* Completed Highway Segment (flat solid color, zero linearGradient) */}
            <path
              d="M 86 224 C 245 220, 355 84, 554 82"
              fill="none"
              stroke={isDark ? '#10B981' : '#EA1D2C'}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={pathLength}
              strokeDashoffset={dashOffset}
            />

            {/* Interactive Route Checkpoints */}
            {corridor.checkpoints.map((cp, idx) => {
              const pt = getBezierPointAndAngle(cp.progressPercent);
              const isPassed = progress >= cp.progressPercent;
              const isSelected = activeCheckpoint?.id === cp.id;
              const isOrigin = idx === 0;
              const isDest = idx === corridor.checkpoints.length - 1;
              const labelYOffset = idx % 2 === 0 ? 32 : -22;

              const boxWidth = Math.max(
                128,
                Math.min(210, cp.label.length * 6.5 + 24)
              );
              const clampedCenterX = Math.max(
                boxWidth / 2 + 10,
                Math.min(640 - boxWidth / 2 - 10, pt.x)
              );
              const xOffset = clampedCenterX - pt.x;

              return (
                <g
                  key={cp.id}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  onClick={() => setSelectedCheckpointId(cp.id)}
                  className="cursor-pointer"
                >
                  <circle r="18" fill="transparent" />
                  <circle
                    r={isOrigin || isDest ? 8 : isSelected ? 7 : 5.5}
                    fill={
                      isPassed
                        ? isDark
                          ? '#10B981'
                          : '#EA1D2C'
                        : isDark
                        ? '#0F172A'
                        : '#FFFFFF'
                    }
                    stroke={
                      isPassed
                        ? '#FFFFFF'
                        : isDark
                        ? '#64748B'
                        : '#71717A'
                    }
                    strokeWidth="2.5"
                  />

                  <g transform={`translate(${xOffset}, ${labelYOffset})`}>
                    <rect
                      x={-boxWidth / 2}
                      y="-12"
                      width={boxWidth}
                      height="22"
                      rx="5"
                      fill={
                        isSelected
                          ? isDark
                            ? '#1E293B'
                            : '#18181B'
                          : isDark
                          ? '#0F172A'
                          : '#FFFFFF'
                      }
                      stroke={
                        isSelected
                          ? isDark
                            ? '#10B981'
                            : '#EA1D2C'
                          : isDark
                          ? '#334155'
                          : '#E4E4E7'
                      }
                    />
                    <text
                      textAnchor="middle"
                      y="3"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="DM Sans, sans-serif"
                      fill={
                        isSelected
                          ? '#FFFFFF'
                          : isDark
                          ? '#E2E8F0'
                          : '#18181B'
                      }
                    >
                      {cp.label}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* GPU-Accelerated Car Marker (translate3d on compositor thread) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0"
            style={{
              transform: `translate3d(${carPxX.toFixed(1)}px, ${carPxY.toFixed(
                1
              )}px, 0) translate(-50%, -50%) rotate(${carPose.angleDeg.toFixed(
                1
              )}deg)`,
              willChange: 'transform',
              transition: 'transform 200ms linear',
            }}
          >
            <svg width="36" height="22" viewBox="-18 -11 36 22">
              <rect
                x="-16"
                y="-9"
                width="32"
                height="18"
                rx="6"
                fill={isDark ? '#10B981' : '#EA1D2C'}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <rect
                x="2"
                y="-6"
                width="8"
                height="12"
                rx="2.5"
                fill={isDark ? '#064E3B' : '#881337'}
              />
              <rect
                x="-12"
                y="-5.5"
                width="5"
                height="11"
                rx="2"
                fill={isDark ? '#064E3B' : '#881337'}
              />
              <circle cx="15" cy="-5.5" r="1.7" fill="#FEF08A" />
              <circle cx="15" cy="5.5" r="1.7" fill="#FEF08A" />
            </svg>
          </div>
        </div>

        {/* Bottom Interactive Scrubber Bar */}
        {onScrubProgress && (
          <div
            className={`px-4 py-2 border-t flex items-center gap-3 text-xs ${
              isDark
                ? 'border-slate-800 bg-[#0F1623] text-slate-400'
                : 'border-zinc-200 bg-zinc-50 text-zinc-600'
            }`}
          >
            <span className="whitespace-nowrap font-medium">
              Simulador de trajeto
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(progress)}
              onChange={(e) => onScrubProgress(Number(e.target.value))}
              aria-label="Progresso simulado na rodovia"
              className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer ${
                isDark
                  ? 'bg-slate-700 accent-emerald-400'
                  : 'bg-zinc-200 accent-rose-600'
              }`}
            />
            <span className="font-mono-tabular font-semibold w-10 text-right shrink-0">
              {Math.round(progress)}%
            </span>
          </div>
        )}
      </div>

      {/* Telemetry Readout Bar */}
      <div
        className={`grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x border-t ${
          isDark
            ? 'border-slate-800 divide-slate-800 bg-[#111827]'
            : 'border-zinc-200 divide-zinc-200 bg-white'
        }`}
      >
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400 flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            <span>Trecho atual</span>
          </p>
          <p className="text-xs font-semibold mt-0.5 truncate">
            {activeCheckpoint?.label}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400 flex items-center gap-1">
            <Gauge className="w-3 h-3" />
            <span>Velocidade GPS</span>
          </p>
          <p className="text-xs font-semibold font-mono-tabular mt-0.5">
            {currentSpeedKmh} km/h
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400 flex items-center gap-1">
            <Compass className="w-3 h-3" />
            <span>Distância restante</span>
          </p>
          <p className="text-xs font-semibold font-mono-tabular mt-0.5">
            {remainingKm} km
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
            Chegada estimada
          </p>
          <p className="text-xs font-semibold font-mono-tabular mt-0.5">
            {progress >= 100 ? 'No destino' : remainingHoursStr}
          </p>
        </div>
      </div>
    </div>
  );
};

export const HighwayGpsMap = React.memo(HighwayGpsMapInner);
