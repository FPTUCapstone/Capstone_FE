'use client';

import { useState } from 'react';
import type { TimeSeriesPoint } from '@/features/admin/shared/mock/analyticsData';

interface VerticalBarChartProps {
  data: TimeSeriesPoint[];
  color?: string;
  height?: number;
  valueFormatter?: (val: number) => string;
}

export function VerticalBarChart({
  data,
  color = '#174B4A',
  height = 240,
  valueFormatter = (val) => String(val),
}: VerticalBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-[#5B6E69]">
        No volume data available.
      </div>
    );
  }

  const rawMax = Math.max(...data.map((d) => d.primaryValue), 1);
  const niceStep = (() => {
    const rough = rawMax / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const norm = rough / mag;
    if (norm <= 1) return mag;
    if (norm <= 2) return 2 * mag;
    if (norm <= 5) return 5 * mag;
    return 10 * mag;
  })();
  const gridCount = Math.max(2, Math.ceil(rawMax / niceStep));
  const maxVal = niceStep * gridCount;
  const chartHeight = height - 40;
  const paddingX = 50;
  const totalWidth = 600;
  const plotWidth = totalWidth - paddingX * 2;
  const slotWidth = plotWidth / data.length;
  const barWidth = Math.min(slotWidth * 0.5, 36);

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full overflow-visible font-sans select-none"
        role="img"
        aria-label="Vertical bar chart"
      >
        {/* Horizontal grid lines */}
        {Array.from({ length: gridCount + 1 }, (_, i) => {
          const value = niceStep * i;
          const y = chartHeight * (1 - value / maxVal) + 10;
          return (
            <g key={i}>
              <line
                x1={paddingX}
                y1={y}
                x2={totalWidth - paddingX}
                y2={y}
                stroke="#DCE2DD"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={paddingX - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[#5B6E69] text-[10px] font-mono"
              >
                {valueFormatter(value)}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {data.map((point, idx) => {
          const slotCenterX = paddingX + idx * slotWidth + slotWidth / 2;
          const barX = slotCenterX - barWidth / 2;
          const barHeight = (point.primaryValue / maxVal) * chartHeight;
          const barY = chartHeight - barHeight + 10;
          const isHovered = hoveredIdx === idx;

          return (
            <g
              key={point.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {isHovered && (
                <rect
                  x={paddingX + idx * slotWidth}
                  y={10}
                  width={slotWidth}
                  height={chartHeight}
                  fill="#5B6E69"
                  fillOpacity={0.08}
                  rx={4}
                />
              )}

              <rect
                x={barX}
                y={barY}
                width={barWidth}
                height={barHeight}
                fill={isHovered ? '#103B39' : color}
                rx={4}
                className="transition-all duration-200"
              />

              {/* Value label on top of bar if space permits */}
              <text
                x={slotCenterX}
                y={barY - 6}
                textAnchor="middle"
                className={`text-[10px] font-bold font-mono transition-opacity ${
                  isHovered ? 'fill-[#1C2928] opacity-100' : 'fill-[#5B6E69] opacity-0 sm:opacity-80'
                }`}
              >
                {valueFormatter(point.primaryValue)}
              </text>

              {/* X Axis Label */}
              <text
                x={slotCenterX}
                y={chartHeight + 28}
                textAnchor="middle"
                className={`text-[11px] font-medium transition-colors ${
                  isHovered ? 'fill-[#1C2928] font-bold' : 'fill-[#5B6E69]'
                }`}
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Hover Tooltip Overlay */}
      {hoveredIdx !== null && data[hoveredIdx] && (
        <div
          className="pointer-events-none absolute -top-2 rounded-xl border border-[#103B39] bg-[#1C2928] px-3 py-2 text-xs text-white shadow-lg z-20"
          style={{
            left: `${((hoveredIdx + 0.5) / data.length) * 100}%`,
            transform: 'translateX(-50%) translateY(-100%)',
          }}
        >
          <p className="font-bold text-[#E8F0EA] border-b border-[#103B39] pb-1 mb-1">
            {data[hoveredIdx].label}
          </p>
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="text-[#5B6E69]">Volume:</span>
            <span className="font-bold text-white">
              {valueFormatter(data[hoveredIdx].primaryValue)}
            </span>
          </div>
        </div>
      )}

      {/* Screen reader table */}
      <table className="sr-only">
        <caption>Volume Trend</caption>
        <thead>
          <tr>
            <th>Period</th>
            <th>Volume</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{d.primaryValue}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
