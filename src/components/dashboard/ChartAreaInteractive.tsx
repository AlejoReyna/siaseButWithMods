import { useId, useMemo, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyBlock
} from '@/components/ui/primitives';
import { getTodayWeekday, type DashboardMetricsSummary } from '@/utils/threads-adapter';

export type ChartMode = 'semesters' | 'schedule' | 'grades';

export interface ChartAreaInteractiveProps {
  metrics: DashboardMetricsSummary;
  onSync?: () => void;
  isSyncing?: boolean;
}

interface ChartDatum {
  key: string;
  label: string;
  shortLabel: string;
  value: number;
  meta: string;
  highlight?: boolean;
}

const CHART_WIDTH = 680;
const CHART_HEIGHT = 220;
const PAD_LEFT = 36;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const current = points[i];
    const next = points[i + 1];
    const midX = (current.x + next.x) / 2;
    d += ` C ${midX} ${current.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }
  return d;
}

export function ChartAreaInteractive({
  metrics,
  onSync,
  isSyncing = false
}: ChartAreaInteractiveProps) {
  const gradientId = useId().replace(/:/g, '');
  const defaultMode: ChartMode =
    metrics.semesterSeries.length > 0
      ? 'semesters'
      : metrics.weeklySessionsCount > 0
        ? 'schedule'
        : metrics.gradeChartSeries.length > 0
          ? 'grades'
          : 'semesters';

  const [mode, setMode] = useState<ChartMode>(defaultMode);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const today = getTodayWeekday();

  const { title, subtitle, maxValue, unit, data, kind, referenceLine } = useMemo(() => {
    if (mode === 'schedule') {
      const points: ChartDatum[] = metrics.weekdayLoadSeries.map((item) => ({
        key: item.weekday,
        label: item.label,
        shortLabel: item.shortLabel,
        value: item.sessions,
        meta: `${item.sessions} ${item.sessions === 1 ? 'sesión' : 'sesiones'}`,
        highlight: item.weekday === today
      }));
      const maxSessions = Math.max(4, ...points.map((point) => point.value));
      return {
        title: 'Distribución semanal de clases',
        subtitle: 'Número de sesiones por día registradas en tu horario activo',
        maxValue: maxSessions,
        unit: 'ses.',
        data: metrics.weeklySessionsCount > 0 ? points : [],
        kind: 'bar' as const,
        referenceLine: undefined
      };
    }

    if (mode === 'grades') {
      const points: ChartDatum[] = metrics.gradeChartSeries.map((item) => ({
        key: item.id,
        label: item.label,
        shortLabel: item.shortLabel,
        value: item.score,
        meta: `${item.score} pts · ${item.status === 'passed' ? 'Aprobada' : item.status === 'failed' ? 'No aprobada' : 'Registrada'}`,
        highlight: item.score >= 90
      }));
      return {
        title: 'Calificaciones del periodo',
        subtitle: 'Comparativa por materia con línea base aprobatoria (70)',
        maxValue: 100,
        unit: 'pts',
        data: points,
        kind: 'area' as const,
        referenceLine: 70
      };
    }

    const points: ChartDatum[] = metrics.semesterSeries
      .filter((item) => item.average > 0)
      .map((item) => ({
        key: item.shortLabel,
        label: item.label,
        shortLabel: item.shortLabel,
        value: item.average,
        meta: `Promedio ${item.average.toFixed(1)} · ${item.passed}/${item.subjects} aprobadas`
      }));
    return {
      title: 'Evolución académica por semestre',
      subtitle: 'Promedio simple calculado con tus materias aprobadas en Kardex',
      maxValue: 100,
      unit: 'pts',
      data: points,
      kind: 'area' as const,
      referenceLine: 70
    };
  }, [metrics, mode, today]);

  const plotWidth = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const baselineY = PAD_TOP + plotHeight;

  const coordinates = data.map((item, index) => {
    const ratio = data.length === 1 ? 0.5 : index / (data.length - 1);
    const x =
      kind === 'bar'
        ? PAD_LEFT + ((index + 0.5) / Math.max(1, data.length)) * plotWidth
        : PAD_LEFT + ratio * plotWidth;
    const clamped = Math.max(0, Math.min(maxValue, item.value));
    const y = baselineY - (clamped / maxValue) * plotHeight;
    return { x, y, item };
  });

  const linePath = kind === 'area' ? buildSmoothPath(coordinates) : '';
  const areaPath =
    kind === 'area' && coordinates.length > 0
      ? `${linePath} L ${coordinates[coordinates.length - 1].x} ${baselineY} L ${coordinates[0].x} ${baselineY} Z`
      : '';

  const ticks = kind === 'bar' ? [0, Math.ceil(maxValue / 2), maxValue] : [0, 50, 70, 100];
  const selected =
    activeIndex !== null ? coordinates[activeIndex] : coordinates[coordinates.length - 1];

  return (
    <Card data-slot="chart-area-interactive" className="st-chart-card">
      <CardHeader className="st-chart-header">
        <div className="st-chart-heading">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </div>
        <div className="st-segmented" role="tablist" aria-label="Vista de la gráfica">
          {(
            [
              { id: 'semesters', label: 'Semestres' },
              { id: 'schedule', label: 'Semana' },
              { id: 'grades', label: 'Calificaciones' }
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={mode === option.id}
              className={`st-segmented-btn ${mode === option.id ? 'is-active' : ''}`}
              onClick={() => {
                setMode(option.id);
                setActiveIndex(null);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="st-chart-content">
        {data.length === 0 ? (
          <EmptyBlock
            icon={<BarChart3 size={22} strokeWidth={1.85} />}
            title="Sin datos suficientes para graficar"
            description="Consulta tu Kardex, Horario o Calificaciones en SIASE para visualizar esta gráfica con tus datos reales."
            actionLabel={onSync ? (isSyncing ? 'Sincronizando…' : 'Sincronizar datos') : undefined}
            onAction={onSync}
          />
        ) : (
          <>
            {selected ? (
              <div className="st-chart-readout" aria-live="polite">
                <span className="st-chart-readout-label">{selected.item.label}</span>
                <strong className="st-chart-readout-value">
                  {selected.item.value} {unit}
                </strong>
                <span className="st-chart-readout-meta">{selected.item.meta}</span>
              </div>
            ) : null}

            <div className="st-chart-svg-wrap">
              <svg
                className="st-chart-svg"
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                role="img"
                aria-label={title}
              >
                <defs>
                  <linearGradient id={`area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.32" />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {ticks.map((tick) => {
                  const y = baselineY - (tick / maxValue) * plotHeight;
                  return (
                    <g key={tick}>
                      <line
                        x1={PAD_LEFT}
                        x2={CHART_WIDTH - PAD_RIGHT}
                        y1={y}
                        y2={y}
                        className="st-chart-gridline"
                      />
                      <text x={PAD_LEFT - 8} y={y + 4} textAnchor="end" className="st-chart-axis">
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {referenceLine !== undefined ? (
                  <line
                    x1={PAD_LEFT}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y1={baselineY - (referenceLine / maxValue) * plotHeight}
                    y2={baselineY - (referenceLine / maxValue) * plotHeight}
                    className="st-chart-refline"
                  />
                ) : null}

                {kind === 'area' ? (
                  <>
                    <path d={areaPath} fill={`url(#area-${gradientId})`} />
                    <path d={linePath} className="st-chart-line" fill="none" />
                    {coordinates.map((point, index) => {
                      const isActive = selected?.item.key === point.item.key;
                      return (
                        <g key={point.item.key}>
                          {isActive ? (
                            <line
                              x1={point.x}
                              x2={point.x}
                              y1={PAD_TOP}
                              y2={baselineY}
                              className="st-chart-cursor"
                            />
                          ) : null}
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r={isActive ? 5.5 : 3.5}
                            className={`st-chart-dot ${isActive ? 'is-active' : ''}`}
                          />
                          <rect
                            x={Math.max(PAD_LEFT, point.x - 22)}
                            y={PAD_TOP}
                            width={44}
                            height={plotHeight}
                            fill="transparent"
                            className="st-chart-hit"
                            tabIndex={0}
                            role="button"
                            aria-label={`${point.item.label}: ${point.item.meta}`}
                            onMouseEnter={() => setActiveIndex(index)}
                            onFocus={() => setActiveIndex(index)}
                            onClick={() => setActiveIndex(index)}
                          />
                        </g>
                      );
                    })}
                  </>
                ) : (
                  coordinates.map((point, index) => {
                    const barWidth = Math.min(44, Math.max(18, plotWidth / data.length - 20));
                    const barHeight = Math.max(3, baselineY - point.y);
                    const isActive = selected?.item.key === point.item.key;
                    return (
                      <g key={point.item.key}>
                        <rect
                          x={point.x - barWidth / 2}
                          y={point.y}
                          width={barWidth}
                          height={barHeight}
                          rx={6}
                          className={`st-chart-bar ${point.item.highlight ? 'is-highlight' : ''} ${isActive ? 'is-active' : ''}`}
                          tabIndex={0}
                          role="button"
                          aria-label={`${point.item.label}: ${point.item.meta}`}
                          onMouseEnter={() => setActiveIndex(index)}
                          onFocus={() => setActiveIndex(index)}
                          onClick={() => setActiveIndex(index)}
                        />
                      </g>
                    );
                  })
                )}

                {coordinates.map((point) => (
                  <text
                    key={`lbl-${point.item.key}`}
                    x={point.x}
                    y={CHART_HEIGHT - 10}
                    textAnchor="middle"
                    className="st-chart-axis"
                  >
                    {point.item.shortLabel}
                  </text>
                ))}
              </svg>
            </div>
          </>
        )}
        {onSync && data.length > 0 ? (
          <div className="st-chart-footer">
            <span className="st-chart-footnote">
              Datos locales leídos directamente de tu sesión SIASE
            </span>
            <Button variant="ghost" size="sm" onClick={onSync} disabled={isSyncing}>
              <RefreshCw
                size={14}
                strokeWidth={1.85}
                className={isSyncing ? 'st-spin' : undefined}
              />
              {isSyncing ? 'Actualizando…' : 'Actualizar'}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
