'use client';

import { useMemo } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { useThemeTokens } from '@/hooks/useThemeTokens';
import { cn } from '@/lib/cn';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
);

export function Chart({
  type = 'bar',
  labels = [],
  series = [],
  height = 240,
  valuePrefix = '',
  className = '',
}) {
  const { palette } = useThemeTokens();

  const seriesPalette = useMemo(
    () => [
      palette.chartPrimary,
      palette.chartSecondary,
      palette.chartTertiary,
      palette.chartQuaternary,
    ],
    [palette]
  );

  const chartData = useMemo(() => {
    if (type === 'doughnut') {
      const firstSeries = series[0] || { label: 'Total', data: [] };
      return {
        labels,
        datasets: [
          {
            label: firstSeries.label,
            data: firstSeries.data || [],
            backgroundColor: labels.map((_, idx) => seriesPalette[idx % seriesPalette.length]),
            borderColor: palette.surface,
            borderWidth: 2,
          },
        ],
      };
    }

    return {
      labels,
      datasets: series.map((item, idx) => {
        const tone = seriesPalette[idx % seriesPalette.length];
        return {
          label: item.label,
          data: item.data || [],
          backgroundColor: tone,
          borderColor: tone,
          borderWidth: type === 'line' ? 2 : 0,
          borderRadius: type === 'bar' ? 3 : 0,
          tension: 0.2,
          pointRadius: type === 'line' ? 2.5 : 0,
        };
      }),
    };
  }, [type, labels, series, seriesPalette, palette.surface]);

  const options = useMemo(() => {
    const baseOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: series.length > 1 || type === 'doughnut',
          position: 'bottom',
          labels: {
            color: palette.textSecondary,
            boxWidth: 8,
            boxHeight: 8,
            padding: 12,
            font: { size: 11, weight: '500' },
          },
        },
        tooltip: {
          backgroundColor: palette.elevated,
          titleColor: palette.textPrimary,
          bodyColor: palette.textSecondary,
          borderColor: palette.borderStrong,
          borderWidth: 1,
          padding: 8,
          callbacks: {
            label(ctx) {
              const rawVal = Number(ctx.raw ?? 0);
              const formatted = new Intl.NumberFormat('id-ID').format(rawVal);
              return `${ctx.dataset.label || ctx.label}: ${valuePrefix}${formatted}`;
            },
          },
        },
      },
    };

    if (type === 'doughnut') {
      return {
        ...baseOptions,
        cutout: '68%',
      };
    }

    return {
      ...baseOptions,
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: palette.textMuted,
            font: { size: 11 },
          },
          border: { color: palette.borderSubtle },
        },
        y: {
          beginAtZero: true,
          grid: { color: palette.chartGrid },
          ticks: {
            color: palette.textMuted,
            font: { size: 11 },
            callback(value) {
              const num = Number(value);
              if (Math.abs(num) >= 1_000_000) {
                return `${valuePrefix}${(num / 1_000_000).toFixed(1)} Jt`;
              }
              if (Math.abs(num) >= 1_000) {
                return `${valuePrefix}${(num / 1_000).toFixed(0)} Rb`;
              }
              return `${valuePrefix}${num}`;
            },
          },
          border: { display: false },
        },
      },
    };
  }, [type, series.length, palette, valuePrefix]);

  const isAllZeroDoughnut =
    type === 'doughnut' &&
    (!series[0]?.data?.length || series[0].data.every((v) => Number(v || 0) <= 0));

  if (!labels.length || isAllZeroDoughnut) {
    return (
      <div
        style={{ height }}
        className={cn(
          'flex items-center justify-center rounded-md border border-dashed border-border-strong bg-surface-muted text-xs text-text-muted',
          className
        )}
      >
        Belum ada data grafik.
      </div>
    );
  }

  return (
    <div style={{ height }} className={cn('w-full', className)}>
      {type === 'line' && <Line data={chartData} options={options} />}
      {type === 'doughnut' && <Doughnut data={chartData} options={options} />}
      {type === 'bar' && <Bar data={chartData} options={options} />}
    </div>
  );
}
