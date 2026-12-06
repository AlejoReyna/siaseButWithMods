import { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, ExternalLink, Search, Table2 } from 'lucide-react';
import type { GradeSnapshot } from '@/types/grades';
import type { KardexSummary } from '@/types/kardex';
import type { MenuItem } from '@/types/menu';
import type { ScheduleSlot, Weekday } from '@/types/schedule';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyBlock,
  Input,
  Table
} from '@/components/ui/primitives';
import { delegateNativeAction, findMenuLink } from '@/utils/threads-adapter';

export type DataTableTab = 'grades' | 'kardex' | 'schedule';
type StatusFilter = 'all' | 'passed' | 'attention';
type SortColumn = 'subject' | 'meta' | 'score';

interface TableRowModel {
  id: string;
  subject: string;
  secondary: string;
  meta: string;
  statusLabel: string;
  statusTone: 'success' | 'destructive' | 'gold' | 'outline';
  statusBucket: 'passed' | 'attention';
  valueDisplay: string;
  sortScore: number;
}

const WEEKDAY_NAMES: Record<Weekday, string> = {
  monday: 'Lunes',
  tuesday: 'Martes',
  wednesday: 'Miércoles',
  thursday: 'Jueves',
  friday: 'Viernes',
  saturday: 'Sábado'
};

export interface AcademicDataTableProps {
  grades?: GradeSnapshot;
  kardex?: KardexSummary;
  schedule: ScheduleSlot[];
  menuItems: MenuItem[];
  ownerDocument: Document;
}

export function AcademicDataTable({
  grades,
  kardex,
  schedule,
  menuItems,
  ownerDocument
}: AcademicDataTableProps) {
  const initialTab: DataTableTab = grades?.grades.length
    ? 'grades'
    : kardex?.entries.length
      ? 'kardex'
      : schedule.length
        ? 'schedule'
        : 'grades';

  const [tab, setTab] = useState<DataTableTab>(initialTab);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortColumn>('subject');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const rows = useMemo<TableRowModel[]>(() => {
    if (tab === 'kardex') {
      return (kardex?.entries ?? []).map((entry) => ({
        id: entry.id,
        subject: entry.subject,
        secondary: `Clave ${entry.subjectKey}${entry.isLabSubject ? ' · Laboratorio' : ''}`,
        meta: `Semestre ${entry.semesterInPlan}`,
        statusLabel: entry.passed ? 'Aprobada' : 'Pendiente',
        statusTone: entry.passed ? 'success' : 'gold',
        statusBucket: entry.passed ? 'passed' : 'attention',
        valueDisplay: entry.score !== undefined ? String(entry.score) : '—',
        sortScore: entry.score ?? -1
      }));
    }

    if (tab === 'schedule') {
      return schedule.map((slot) => ({
        id: slot.id,
        subject: slot.subject,
        secondary:
          [slot.classroom ? `Salón ${slot.classroom}` : '', slot.group ? `Gpo ${slot.group}` : '']
            .filter(Boolean)
            .join(' · ') || 'Horario activo',
        meta: `${WEEKDAY_NAMES[slot.weekday]} · ${slot.startTime}`,
        statusLabel: slot.slotCode,
        statusTone: 'outline',
        statusBucket: 'passed',
        valueDisplay: slot.endTime ? `${slot.startTime}–${slot.endTime}` : slot.startTime,
        sortScore: Number.parseInt(slot.startTime.replace(':', ''), 10) || 0
      }));
    }

    return (grades?.grades ?? []).map((grade) => ({
      id: grade.id,
      subject: grade.subject,
      secondary:
        [grade.teacher, grade.group ? `Gpo ${grade.group}` : ''].filter(Boolean).join(' · ') ||
        'Periodo actual',
      meta: grade.opportunity || 'Ordinario',
      statusLabel:
        grade.status === 'passed'
          ? 'Aprobada'
          : grade.status === 'failed'
            ? 'No aprobada'
            : 'Pendiente',
      statusTone:
        grade.status === 'passed' ? 'success' : grade.status === 'failed' ? 'destructive' : 'gold',
      statusBucket: grade.status === 'passed' ? 'passed' : 'attention',
      valueDisplay: grade.score !== undefined ? String(grade.score) : '—',
      sortScore: grade.score ?? -1
    }));
  }, [grades, kardex, schedule, tab]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('es-MX');
    const filtered = rows.filter((row) => {
      if (tab !== 'schedule' && statusFilter !== 'all' && row.statusBucket !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${row.subject} ${row.secondary} ${row.meta} ${row.statusLabel}`
        .toLocaleLowerCase('es-MX')
        .includes(q);
    });

    return [...filtered].sort((left, right) => {
      const factor = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'score') return (left.sortScore - right.sortScore) * factor;
      if (sortBy === 'meta') return left.meta.localeCompare(right.meta, 'es-MX') * factor;
      return left.subject.localeCompare(right.subject, 'es-MX') * factor;
    });
  }, [query, rows, sortBy, sortDir, statusFilter, tab]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pageRows = filteredRows.slice(startIndex, startIndex + pageSize);

  const toggleSort = (column: SortColumn): void => {
    if (sortBy === column) {
      setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir(column === 'score' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const nativeLink =
    tab === 'kardex'
      ? findMenuLink(menuItems, /kardex|econkdx01/i)
      : tab === 'schedule'
        ? findMenuLink(menuItems, /horario|echalm01/i)
        : findMenuLink(menuItems, /calificaci|econcfs01/i);

  return (
    <Card data-slot="data-table" className="st-table-card">
      <CardHeader className="st-table-header">
        <div className="st-table-heading">
          <CardTitle>Registro académico</CardTitle>
          <CardDescription>
            Filtra, ordena y consulta tus materias sincronizadas desde SIASE
          </CardDescription>
        </div>

        <div className="st-table-tabs" role="tablist" aria-label="Tabla académica">
          {(
            [
              { id: 'grades', label: 'Calificaciones', count: grades?.grades.length ?? 0 },
              { id: 'kardex', label: 'Kardex', count: kardex?.entries.length ?? 0 },
              { id: 'schedule', label: 'Horario', count: schedule.length }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`st-segmented-btn ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => {
                setTab(item.id);
                setStatusFilter('all');
                setPage(1);
              }}
            >
              <span>{item.label}</span>
              <span className="st-tab-count">{item.count}</span>
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="st-table-content">
        <div className="st-table-toolbar">
          <label className="st-table-search">
            <Search size={16} strokeWidth={1.85} aria-hidden="true" />
            <Input
              type="search"
              value={query}
              placeholder="Filtrar por materia, semestre o docente…"
              aria-label="Filtrar tabla académica"
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <div className="st-table-filters">
            {tab !== 'schedule' ? (
              <>
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'passed', label: 'Aprobadas' },
                    { id: 'attention', label: 'Pendientes' }
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`st-filter-chip ${statusFilter === option.id ? 'is-active' : ''}`}
                    aria-pressed={statusFilter === option.id}
                    onClick={() => {
                      setStatusFilter(option.id);
                      setPage(1);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </>
            ) : null}

            {nativeLink ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => delegateNativeAction(nativeLink, ownerDocument)}
              >
                <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
                Abrir en SIASE
              </Button>
            ) : null}
          </div>
        </div>

        {pageRows.length === 0 ? (
          <EmptyBlock
            icon={<Table2 size={22} strokeWidth={1.85} />}
            title={query ? 'Sin coincidencias en la tabla' : 'Aún no hay registros sincronizados'}
            description={
              query
                ? `No encontramos resultados para "${query}".`
                : 'Abre esta sección en SIASE una vez para sincronizar tu tabla académica localmente.'
            }
            actionLabel={
              query ? 'Limpiar filtro' : nativeLink ? `Ir a ${nativeLink.label}` : undefined
            }
            onAction={
              query
                ? () => setQuery('')
                : nativeLink
                  ? () => {
                      delegateNativeAction(nativeLink, ownerDocument);
                    }
                  : undefined
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="st-sort-btn"
                      onClick={() => toggleSort('subject')}
                    >
                      Materia
                      <ArrowUpDown size={13} strokeWidth={1.85} aria-hidden="true" />
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="st-sort-btn"
                      onClick={() => toggleSort('meta')}
                    >
                      {tab === 'kardex'
                        ? 'Semestre'
                        : tab === 'schedule'
                          ? 'Día y hora'
                          : 'Oportunidad'}
                      <ArrowUpDown size={13} strokeWidth={1.85} aria-hidden="true" />
                    </button>
                  </th>
                  <th>Estado</th>
                  <th className="st-table-num">
                    <button
                      type="button"
                      className="st-sort-btn st-sort-btn--right"
                      onClick={() => toggleSort('score')}
                    >
                      {tab === 'schedule' ? 'Bloque' : 'Calificación'}
                      <ArrowUpDown size={13} strokeWidth={1.85} aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="st-cell-subject">
                        <strong>{row.subject}</strong>
                        <span>{row.secondary}</span>
                      </div>
                    </td>
                    <td className="st-cell-meta">{row.meta}</td>
                    <td>
                      <Badge variant={row.statusTone}>{row.statusLabel}</Badge>
                    </td>
                    <td className="st-table-num st-cell-score">{row.valueDisplay}</td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <div className="st-table-pagination">
              <span className="st-pagination-info">
                Mostrando {startIndex + 1}–{Math.min(startIndex + pageSize, filteredRows.length)} de{' '}
                {filteredRows.length}
              </span>
              <div className="st-pagination-controls">
                <label className="st-page-size">
                  <span>Filas</span>
                  <select
                    aria-label="Filas por página"
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                    }}
                  >
                    <option value={6}>6</option>
                    <option value={12}>12</option>
                    <option value={24}>24</option>
                  </select>
                </label>
                <span className="st-pagination-page">
                  Página {safePage} de {totalPages}
                </span>
                <div className="st-pagination-btns">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Página anterior"
                    disabled={safePage <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    <ChevronLeft size={16} strokeWidth={1.85} />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Página siguiente"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  >
                    <ChevronRight size={16} strokeWidth={1.85} />
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
