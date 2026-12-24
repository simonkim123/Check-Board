import React, { useState } from 'react';
import { formatShortDate } from '../lib/sheetsApi';

export interface DailyChartPoint {
  date: string;
  count: number;
}

interface DailyTrendChartProps {
  data: DailyChartPoint[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  title: string;
  subtitle?: string;
}

export const DailyTrendChart: React.FC<DailyTrendChartProps> = ({
  data,
  selectedDate,
  onSelectDate,
  title,
  subtitle,
}) => {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const maxVal = Math.max(4, ...data.map((d) => d.count));
  const yCeiling = maxVal <= 5 ? 5 : Math.ceil(maxVal / 5) * 5;
  const ticks = [0, Math.round(yCeiling / 2), yCeiling];

  const chartHeight = 205;
  const paddingTop = 24;
  const paddingBottom = 34;
  const paddingLeft = 32;
  const paddingRight = 14;
  const plotHeight = chartHeight - paddingTop - paddingBottom;
  const totalWidth = Math.max(460, data.length * 60);
  const plotWidth = totalWidth - paddingLeft - paddingRight;
  const slotWidth = data.length > 0 ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(34, Math.max(16, slotWidth * 0.46));

  const hoveredPoint = data.find((d) => d.date === hoveredDate) ?? null;

  return (
    <div className="rounded-3xl border border-[#E2E8F5] bg-white p-5 shadow-[0_8px_30px_-18px_rgba(37,99,235,0.12)] sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
              {subtitle}
            </p>
          )}
        </div>
        <div className="min-h-[20px] text-right font-mono text-xs text-[#52607A] tabular-nums">
          {hoveredPoint ? (
            <span className="font-semibold text-[#2563EB]">
              {hoveredPoint.date} · {hoveredPoint.count}명
            </span>
          ) : (
            <span className="text-[#94A3B8]">날짜 막대를 탭해 선택</span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto no-scrollbar">
        <svg
          viewBox={`0 0 ${totalWidth} ${chartHeight}`}
          className="h-[210px] w-full min-w-[420px]"
          role="img"
          aria-label={title}
        >
          {ticks.map((tick) => {
            const y = paddingTop + plotHeight - (tick / yCeiling) * plotHeight;
            return (
              <g key={tick}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={totalWidth - paddingRight}
                  y2={y}
                  stroke="#E8EEF8"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={paddingLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#94A3B8] font-mono text-[11px] tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {data.map((point, index) => {
            const centerX = paddingLeft + index * slotWidth + slotWidth / 2;
            const barH = (point.count / yCeiling) * plotHeight;
            const x = centerX - barWidth / 2;
            const y = paddingTop + plotHeight - barH;
            const isSelected = point.date === selectedDate;
            const isHovered = point.date === hoveredDate;

            return (
              <g
                key={point.date}
                onClick={() => onSelectDate(point.date)}
                onMouseEnter={() => setHoveredDate(point.date)}
                onMouseLeave={() => setHoveredDate(null)}
                className="cursor-pointer"
              >
                <rect
                  x={paddingLeft + index * slotWidth}
                  y={paddingTop}
                  width={slotWidth}
                  height={plotHeight + paddingBottom}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={point.count > 0 ? y : paddingTop + plotHeight - 2}
                  width={barWidth}
                  height={point.count > 0 ? Math.max(3, barH) : 2}
                  rx={8}
                  className="transition-colors duration-150"
                  fill={
                    isSelected
                      ? '#2563EB'
                      : isHovered
                        ? '#60A5FA'
                        : point.count > 0
                          ? '#CBD5E1'
                          : '#E8EEF8'
                  }
                />
                <text
                  x={centerX}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  className={`font-mono text-[11px] tabular-nums ${
                    isSelected
                      ? 'fill-[#2563EB] font-bold'
                      : isHovered
                        ? 'fill-[#1D4ED8] font-semibold'
                        : 'fill-[#64748B]'
                  }`}
                >
                  {point.count}
                </text>
                <text
                  x={centerX}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  className={`text-[11px] tabular-nums ${
                    isSelected
                      ? 'fill-[#0F172A] font-bold'
                      : 'fill-[#64748B]'
                  }`}
                >
                  {formatShortDate(point.date)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
