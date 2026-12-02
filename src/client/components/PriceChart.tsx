import { useEffect, useMemo, useRef, useState } from 'react';
import { ChartLineUp } from '@phosphor-icons/react';
import { computeParitySpreadBps } from '@shared/math';
import type { ChartTimeframe, OhlcvPoint } from '@shared/types';
import { fmtPrice, fmtSpreadPct, isSpreadHealthy } from '../lib/format';

interface PriceChartProps {
  ohlcv: OhlcvPoint[];
  referencePriceUsd: number;
  showReferenceLine: boolean;
  maxSpreadBps?: number;
  direction?: 'buy' | 'sell';
  timeframe: ChartTimeframe;
  onChangeTimeframe: (tf: ChartTimeframe) => void;
  loading?: boolean;
  height?: number;
}

const TIMEFRAMES: ChartTimeframe[] = ['15m', '1H', '4H', '1D'];

function CandleIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <line x1="4.5" y1="2" x2="4.5" y2="14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="2.7" y="4.5" width="3.6" height="6" rx="0.8" fill="currentColor" />
      <line x1="11.5" y1="2.5" x2="11.5" y2="13.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="9.7" y="5.5" width="3.6" height="5" rx="0.8" fill="currentColor" />
    </svg>
  );
}

export function PriceChart({
  ohlcv,
  referencePriceUsd,
  showReferenceLine,
  maxSpreadBps = 50,
  direction = 'buy',
  timeframe,
  onChangeTimeframe,
  loading = false,
  height = 245,
}: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [chartType, setChartType] = useState<'candles' | 'line'>('candles');

  useEffect(() => {
    setHoverIdx(null);
  }, [timeframe, ohlcv.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const next = Math.round(el.clientWidth);
      if (next > 120) setWidth(next);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series = useMemo(() => {
    return ohlcv.filter(
      (pt) =>
        Number.isFinite(pt.close) &&
        pt.close > 0 &&
        Number.isFinite(pt.high) &&
        Number.isFinite(pt.low) &&
        Number.isFinite(pt.open),
    );
  }, [ohlcv]);

  const padLeft = 4;
  const rightAxisW = 58;
  const padTop = 10;
  const padBottom = 8;
  const plotW = Math.max(80, width - padLeft - rightAxisW);
  const volumeBandH = Math.round(height * 0.18);
  const pricePlotBottom = height - padBottom - volumeBandH - 6;
  const pricePlotH = Math.max(40, pricePlotBottom - padTop);

  const bounds = useMemo(() => {
    if (series.length === 0) return { min: 0, max: 1, maxVol: 1 };
    let min = Infinity;
    let max = -Infinity;
    let maxVol = 0;
    for (const pt of series) {
      const lo = Math.min(pt.low, pt.open, pt.close);
      const hi = Math.max(pt.high, pt.open, pt.close);
      if (lo > 0 && lo < min) min = lo;
      if (hi > max) max = hi;
      if (pt.volumeUsd > maxVol) maxVol = pt.volumeUsd;
      if (showReferenceLine && pt.refPriceUsd && pt.refPriceUsd > 0) {
        if (pt.refPriceUsd < min) min = pt.refPriceUsd;
        if (pt.refPriceUsd > max) max = pt.refPriceUsd;
      }
    }
    if (showReferenceLine && referencePriceUsd > 0) {
      min = Math.min(min, referencePriceUsd);
      max = Math.max(max, referencePriceUsd);
    }
    const span = Math.max(max - min, max * 0.008);
    return {
      min: min - span * 0.12,
      max: max + span * 0.12,
      maxVol: Math.max(1, maxVol),
    };
  }, [series, referencePriceUsd, showReferenceLine]);

  if (series.length < 2) {
    return (
      <div ref={containerRef} className="w-full px-4 sm:px-5 py-3 space-y-2 bg-[#090B0E]">
        <div className="flex items-center justify-end gap-2">
          <div className="flex items-center gap-0.5 bg-[#0E131B] p-0.5 rounded-lg border border-white/[0.06]">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                aria-label={`Timeframe ${tf}`}
                aria-pressed={timeframe === tf}
                onClick={() => onChangeTimeframe(tf)}
                className={`h-6 px-2 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
                  timeframe === tf
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
        <div
          style={{ height }}
          className="w-full flex items-center justify-center text-[12px] text-[#636E80]"
        >
          Loading price chart
        </div>
      </div>
    );
  }

  const stepW = plotW / Math.max(1, series.length);
  const candleW = Math.max(2.5, Math.min(10, stepW * 0.62));

  const getX = (idx: number) =>
    chartType === 'candles'
      ? padLeft + (idx + 0.5) * stepW
      : padLeft + (idx / Math.max(1, series.length - 1)) * plotW;

  const getY = (price: number) => {
    const ratio = (price - bounds.min) / Math.max(1e-9, bounds.max - bounds.min);
    return pricePlotBottom - ratio * pricePlotH;
  };

  const linePath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.close).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${getX(series.length - 1).toFixed(1)} ${pricePlotBottom} L ${getX(0).toFixed(1)} ${pricePlotBottom} Z`;

  const refPath = showReferenceLine
    ? series
        .map((pt, i) => {
          const ref = pt.refPriceUsd ?? referencePriceUsd;
          return `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(ref).toFixed(1)}`;
        })
        .join(' ')
    : null;

  const activeIdx = hoverIdx !== null && hoverIdx < series.length ? hoverIdx : series.length - 1;
  const activePt = series[activeIdx];
  const activeRef = activePt.refPriceUsd ?? referencePriceUsd;
  const activeSpread =
    showReferenceLine && activeRef > 0
      ? computeParitySpreadBps(activePt.close, activeRef).spreadBps
      : null;

  const spreadOk =
    activeSpread !== null ? isSpreadHealthy(activeSpread, maxSpreadBps, direction) : true;

  const activeDate = new Date(activePt.ts * 1000).toLocaleString(
    'en-US',
    timeframe === '1D'
      ? { month: 'short', day: 'numeric', year: 'numeric' }
      : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
  );

  const gridLevels = [bounds.max, (bounds.max + bounds.min) / 2, bounds.min];

  const handlePointerIdx = (clientX: number, rect: DOMRect) => {
    const localX = clientX - rect.left - padLeft;
    const rel = Math.max(0, Math.min(1, localX / Math.max(1, plotW)));
    const idx = Math.min(series.length - 1, Math.max(0, Math.round(rel * (series.length - 1))));
    setHoverIdx(idx);
  };

  return (
    <div ref={containerRef} className="w-full px-4 sm:px-5 py-3 space-y-2 overflow-hidden bg-[#090B0E]">
      {/* Compact Readout + Timeframes + Candles/Line Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          {chartType === 'candles' ? (
            <div className="flex flex-wrap items-center gap-2 font-mono-num">
              <span className="text-[#636E80]">
                O <span className="text-[#D0D7E2]">{fmtPrice(activePt.open)}</span>
              </span>
              <span className="text-[#636E80]">
                H <span className="text-[#22C55E]">{fmtPrice(activePt.high)}</span>
              </span>
              <span className="text-[#636E80]">
                L <span className="text-[#EF4444]">{fmtPrice(activePt.low)}</span>
              </span>
              <span className="text-[#636E80]">
                C <span className="text-[#F4F6FA] font-semibold">{fmtPrice(activePt.close)}</span>
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
              <span className="text-[#98A2B3]">Price</span>
              <span className="font-mono-num font-semibold text-[#F4F6FA]">
                {fmtPrice(activePt.close)}
              </span>
            </div>
          )}

          {showReferenceLine && activeRef > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#636E80]" />
              <span className="text-[#98A2B3]">Market</span>
              <span className="font-mono-num font-semibold text-[#D0D7E2]">
                {fmtPrice(activeRef)}
              </span>
            </div>
          )}

          {activeSpread !== null && Math.abs(activeSpread) >= 1 && (
            <span
              className={`px-2 py-0.5 rounded-full font-mono-num font-medium ${
                spreadOk ? 'status-pill-pass' : 'status-pill-danger'
              }`}
            >
              {fmtSpreadPct(activeSpread)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="font-mono-num text-[#636E80] hidden sm:inline">{activeDate}</span>

          <div
            role="group"
            aria-label="Chart timeframe"
            className="flex items-center gap-0.5 bg-[#0E131B] p-0.5 rounded-lg border border-white/[0.06]"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                aria-label={`Timeframe ${tf}`}
                aria-pressed={timeframe === tf}
                onClick={() => onChangeTimeframe(tf)}
                className={`h-6 px-2 rounded-md text-[10px] font-mono-num font-medium cursor-pointer transition-colors ${
                  timeframe === tf
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Chart mode"
            className="flex items-center gap-0.5 bg-[#0E131B] p-0.5 rounded-lg border border-white/[0.06]"
          >
            <button
              type="button"
              aria-label="Candlestick chart"
              aria-pressed={chartType === 'candles'}
              onClick={() => setChartType('candles')}
              className={`h-6 px-2 rounded-md text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                chartType === 'candles'
                  ? 'bg-[#3B82F6] text-white'
                  : 'text-[#98A2B3] hover:text-[#F4F6FA]'
              }`}
            >
              <CandleIcon size={11} />
              <span>Candles</span>
            </button>
            <button
              type="button"
              aria-label="Line chart"
              aria-pressed={chartType === 'line'}
              onClick={() => setChartType('line')}
              className={`h-6 px-2 rounded-md text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                chartType === 'line'
                  ? 'bg-[#3B82F6] text-white'
                  : 'text-[#98A2B3] hover:text-[#F4F6FA]'
              }`}
            >
              <ChartLineUp size={11} weight="bold" />
              <span>Line</span>
            </button>
          </div>
        </div>
      </div>

      {/* Edge-to-Edge SVG Chart + Volume + Right Price Axis */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`w-full block select-none transition-opacity duration-150 ${
          loading ? 'opacity-60' : 'opacity-100'
        }`}
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => handlePointerIdx(e.clientX, e.currentTarget.getBoundingClientRect())}
        onTouchMove={(e) => {
          if (e.touches[0]) {
            handlePointerIdx(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
          }
        }}
      >
        <defs>
          <linearGradient id="vyperBlueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {gridLevels.map((lvl, idx) => {
          const y = getY(lvl);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.04)"
                strokeWidth="1"
              />
              <text
                x={padLeft + plotW + 6}
                y={y + 3}
                fill="#636E80"
                fontSize="9.5"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {fmtPrice(lvl)}
              </text>
            </g>
          );
        })}

        {series.map((pt, i) => {
          const cx = getX(i);
          const barH = Math.max(1.5, (pt.volumeUsd / bounds.maxVol) * volumeBandH);
          const isUp = pt.close >= pt.open;
          return (
            <rect
              key={`v_${pt.ts}_${i}`}
              x={cx - candleW / 2}
              y={height - padBottom - barH}
              width={candleW}
              height={barH}
              rx="1"
              fill={isUp ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}
            />
          );
        })}

        {refPath && (
          <path
            d={refPath}
            fill="none"
            stroke="#98A2B3"
            strokeOpacity="0.48"
            strokeWidth="1.35"
            strokeDasharray="4 4"
          />
        )}

        {chartType === 'candles' ? (
          <g>
            {series.map((pt, i) => {
              const cx = getX(i);
              const isUp = pt.close >= pt.open;
              const color = isUp ? '#22C55E' : '#EF4444';
              const yHigh = getY(pt.high);
              const yLow = getY(pt.low);
              const yOpen = getY(pt.open);
              const yClose = getY(pt.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));
              return (
                <g key={`c_${pt.ts}_${i}`} opacity={i === activeIdx ? 1 : 0.92}>
                  <line
                    x1={cx}
                    x2={cx}
                    y1={yHigh}
                    y2={yLow}
                    stroke={color}
                    strokeWidth="1.2"
                  />
                  <rect
                    x={cx - candleW / 2}
                    y={bodyTop}
                    width={candleW}
                    height={bodyH}
                    rx="1"
                    fill={color}
                  />
                </g>
              );
            })}
          </g>
        ) : (
          <g>
            <path d={areaPath} fill="url(#vyperBlueFill)" />
            <path
              d={linePath}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx={getX(activeIdx)}
              cy={getY(activePt.close)}
              r="4.2"
              fill="#3B82F6"
              stroke="#090B0E"
              strokeWidth="2"
            />
          </g>
        )}

        <line
          x1={getX(activeIdx)}
          x2={getX(activeIdx)}
          y1={padTop}
          y2={height - padBottom}
          stroke="rgba(59,130,246,0.35)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
      </svg>
    </div>
  );
}
