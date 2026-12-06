import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, ExternalLink } from 'lucide-react';
import type { NexusActivityItem, NexusElementKind, NexusSnapshot } from '@/types/nexus';
import { filterNexusActivities } from '@/utils/parser/nexus';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/primitives';

export interface NexusActivitiesCardProps {
  nexus?: NexusSnapshot;
  now?: Date;
}

type NexusFilterTab = 'pending' | 'all';

const KIND_LABELS: Record<NexusElementKind, string> = {
  evidencia: 'Evidencia',
  pia: 'PIA',
  examen: 'Examen',
  actividad: 'Actividad'
};

function formatDueDate(iso: string | undefined): string {
  if (!iso) return 'Sin fecha límite';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Sin fecha límite';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
}

function getUrgencyBadge(
  item: NexusActivityItem,
  nowMs: number
): { label: string; variant: 'success' | 'gold' | 'destructive' | 'blue' | 'outline' } {
  if (item.submitted) {
    return {
      label: item.late ? 'Entregada tarde' : 'Entregada',
      variant: item.late ? 'gold' : 'success'
    };
  }
  const ref = item.dueDate ?? item.endDate;
  if (!ref) return { label: 'Pendiente', variant: 'outline' };
  const diffMs = Date.parse(ref) - nowMs;
  if (Number.isNaN(diffMs)) return { label: 'Pendiente', variant: 'outline' };
  if (diffMs < 0) return { label: 'Vencida', variant: 'destructive' };
  const hours = diffMs / 3_600_000;
  if (hours <= 48) return { label: 'Vence pronto', variant: 'gold' };
  if (hours <= 24 * 7) return { label: 'Esta semana', variant: 'blue' };
  return { label: 'Próxima', variant: 'outline' };
}

export function NexusActivitiesCard({ nexus, now }: NexusActivitiesCardProps) {
  const [filter, setFilter] = useState<NexusFilterTab>('pending');
  const nowDate = useMemo(() => now ?? new Date(), [now]);
  const nowMs = nowDate.getTime();

  const pendingActivities = useMemo(
    () => (nexus ? filterNexusActivities(nexus.activities, { status: 'pending' }, nowDate) : []),
    [nexus, nowDate]
  );

  const visibleActivities = useMemo(() => {
    if (!nexus) return [];
    const list =
      filter === 'pending'
        ? pendingActivities
        : filterNexusActivities(nexus.activities, { status: 'all' }, nowDate);
    return list.slice(0, 8);
  }, [filter, nexus, nowDate, pendingActivities]);

  return (
    <Card data-slot="nexus-activities-card" className="st-nexus-card">
      <CardHeader className="st-nexus-header">
        <div className="st-nexus-title-row">
          <div className="st-nexus-title-copy">
            <CardTitle>Actividades en Nexus</CardTitle>
            <CardDescription>
              {nexus
                ? `${nexus.courses.length} ${nexus.courses.length === 1 ? 'curso activo' : 'cursos activos'} sincronizados`
                : 'Sincronización local al abrir Nexus desde SIASE'}
            </CardDescription>
          </div>
          {nexus ? (
            <Badge variant={pendingActivities.length > 0 ? 'gold' : 'success'}>
              {pendingActivities.length > 0
                ? `${pendingActivities.length} ${pendingActivities.length === 1 ? 'pendiente' : 'pendientes'}`
                : 'Al día'}
            </Badge>
          ) : null}
        </div>

        {nexus && nexus.activities.length > 0 ? (
          <div className="st-nexus-filters" role="group" aria-label="Filtrar actividades de Nexus">
            <button
              type="button"
              className={`st-filter-chip ${filter === 'pending' ? 'is-active' : ''}`}
              aria-pressed={filter === 'pending'}
              onClick={() => setFilter('pending')}
            >
              Pendientes ({pendingActivities.length})
            </button>
            <button
              type="button"
              className={`st-filter-chip ${filter === 'all' ? 'is-active' : ''}`}
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              Todas ({nexus.activities.length})
            </button>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="st-nexus-body">
        {!nexus ? (
          <p className="st-nexus-empty">
            Abre Nexus una vez desde el selector de carrera para ver aquí tus cursos y entregas
            pendientes sin salir de SIASE.
          </p>
        ) : visibleActivities.length === 0 ? (
          <div className="st-nexus-empty-row">
            <CheckCircle2 size={18} strokeWidth={1.85} aria-hidden="true" />
            <span>Sin actividades pendientes en tus cursos de Nexus.</span>
          </div>
        ) : (
          <ul className="st-nexus-list">
            {visibleActivities.map((item) => {
              const urgency = getUrgencyBadge(item, nowMs);
              return (
                <li key={`${item.courseId}-${item.id}`} className="st-nexus-item">
                  <div className="st-nexus-item-main">
                    <span className="st-nexus-item-title">{item.title}</span>
                    <span className="st-nexus-item-meta">
                      {item.courseName}
                      {item.weight !== undefined ? ` · ${item.weight}%` : ''}
                    </span>
                  </div>
                  <div className="st-nexus-item-side">
                    <div className="st-nexus-badges">
                      <Badge variant="outline">{KIND_LABELS[item.kind]}</Badge>
                      <Badge variant={urgency.variant}>{urgency.label}</Badge>
                    </div>
                    <span className="st-nexus-due st-tabular">
                      <CalendarClock size={12} strokeWidth={1.85} aria-hidden="true" />
                      {formatDueDate(item.dueDate ?? item.endDate)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <a
          className="st-settings-link"
          href="https://plataformanexus.uanl.mx/"
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
          <span>Abrir Nexus</span>
        </a>
      </CardContent>
    </Card>
  );
}
