import type { NexusActivityItem, NexusCourseSummary, NexusElementKind } from '@/types/nexus';

interface RawNexusCourse {
  CursoId?: unknown;
  Nombre?: unknown;
  Alias?: unknown;
  Disponible?: unknown;
  Estado?: unknown;
  FechaInicio?: unknown;
  FechaFin?: unknown;
  Modalidad?: { Nombre?: unknown; Abreviatura?: unknown } | null;
}

interface RawNexusPortfolioItem {
  ElementoId?: unknown;
  TipoElementoId?: unknown;
  Nombre?: unknown;
  Valor?: unknown;
  FechaInicio?: unknown;
  FechaFin?: unknown;
  FechaLimite?: unknown;
  EnEquipo?: unknown;
  Estado?: unknown;
  Calificacion?: { Valor?: unknown } | null;
  CalificacionExamen?: {
    CalificacionObtenida?: unknown;
    ValorCalificacionObtenida?: unknown;
  } | null;
  Entregas?: Array<{ Extemporanea?: unknown }> | null;
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function asIsoDate(value: unknown): string | undefined {
  const str = cleanText(value);
  if (!str) return undefined;
  return Number.isNaN(Date.parse(str)) ? undefined : str;
}

function mapElementKind(typeId: unknown): NexusElementKind {
  if (typeId === 1) return 'evidencia';
  if (typeId === 2) return 'pia';
  if (typeId === 4) return 'examen';
  return 'actividad';
}

export function parseNexusCourses(raw: unknown): NexusCourseSummary[] {
  if (!raw || typeof raw !== 'object') return [];
  const folders = (raw as { Carpetas?: unknown }).Carpetas;
  if (!Array.isArray(folders)) return [];

  const seen = new Set<number>();
  const courses: NexusCourseSummary[] = [];

  for (const folder of folders) {
    const list = (folder as { Cursos?: unknown } | null)?.Cursos;
    if (!Array.isArray(list)) continue;
    for (const item of list as RawNexusCourse[]) {
      if (!item || typeof item !== 'object') continue;
      if (item.Disponible === false || item.Estado === false) continue;
      const id = typeof item.CursoId === 'number' ? item.CursoId : Number(item.CursoId);
      const name = cleanText(item.Nombre);
      if (!Number.isFinite(id) || id <= 0 || !name || seen.has(id)) continue;
      seen.add(id);

      const alias = cleanText(item.Alias) || undefined;
      const modality =
        cleanText(item.Modalidad?.Nombre) || cleanText(item.Modalidad?.Abreviatura) || undefined;
      courses.push({
        id,
        name,
        alias,
        modality,
        startDate: asIsoDate(item.FechaInicio),
        endDate: asIsoDate(item.FechaFin)
      });
    }
  }

  return courses;
}

export function parseNexusPortfolio(
  raw: unknown,
  course: Pick<NexusCourseSummary, 'id' | 'name'>
): NexusActivityItem[] {
  if (!raw || typeof raw !== 'object') return [];
  const elements = (raw as { ElementosEvaluables?: unknown }).ElementosEvaluables;
  if (!Array.isArray(elements)) return [];

  const activities: NexusActivityItem[] = [];

  for (const item of elements as RawNexusPortfolioItem[]) {
    if (!item || typeof item !== 'object' || item.Estado === false) continue;
    const id = typeof item.ElementoId === 'number' ? item.ElementoId : Number(item.ElementoId);
    const title = cleanText(item.Nombre);
    if (!Number.isFinite(id) || !title) continue;

    const entregas = Array.isArray(item.Entregas) ? item.Entregas : [];
    const examGrade =
      item.CalificacionExamen?.CalificacionObtenida === true &&
      typeof item.CalificacionExamen.ValorCalificacionObtenida === 'number' &&
      Number.isFinite(item.CalificacionExamen.ValorCalificacionObtenida)
        ? item.CalificacionExamen.ValorCalificacionObtenida
        : null;
    const directGrade =
      typeof item.Calificacion?.Valor === 'number' && Number.isFinite(item.Calificacion.Valor)
        ? item.Calificacion.Valor
        : null;
    const score = directGrade ?? examGrade;

    const submitted =
      entregas.length > 0 ||
      item.CalificacionExamen?.CalificacionObtenida === true ||
      score !== null;
    const late = entregas.some((delivery) => delivery?.Extemporanea === true);

    const startDate = asIsoDate(item.FechaInicio);
    const endDate = asIsoDate(item.FechaFin);
    const dueDate = asIsoDate(item.FechaLimite) ?? endDate;
    const weight =
      typeof item.Valor === 'number' && Number.isFinite(item.Valor) ? item.Valor : undefined;

    activities.push({
      id,
      courseId: course.id,
      courseName: course.name,
      title,
      kind: mapElementKind(item.TipoElementoId),
      weight,
      startDate,
      endDate,
      dueDate,
      submitted,
      late: late || undefined,
      inTeam: item.EnEquipo === true || undefined,
      score
    });
  }

  return activities;
}

export interface NexusActivityFilterOptions {
  courseId?: number;
  status?: 'pending' | 'submitted' | 'all';
  upcomingDays?: number;
}

export function filterNexusActivities(
  activities: NexusActivityItem[],
  options: NexusActivityFilterOptions = {},
  now = new Date()
): NexusActivityItem[] {
  const status = options.status ?? 'pending';
  const nowMs = now.getTime();
  const maxDueMs =
    typeof options.upcomingDays === 'number' && Number.isFinite(options.upcomingDays)
      ? nowMs + options.upcomingDays * 86_400_000
      : undefined;

  return activities
    .filter((item) => {
      if (options.courseId !== undefined && item.courseId !== options.courseId) return false;
      if (status === 'pending' && item.submitted) return false;
      if (status === 'submitted' && !item.submitted) return false;
      if (maxDueMs !== undefined) {
        const ref = item.dueDate ?? item.endDate;
        if (!ref) return false;
        const dueMs = Date.parse(ref);
        if (Number.isNaN(dueMs) || dueMs < nowMs || dueMs > maxDueMs) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aDate = a.dueDate ?? a.endDate;
      const bDate = b.dueDate ?? b.endDate;
      const aMs = aDate ? Date.parse(aDate) : Number.MAX_SAFE_INTEGER;
      const bMs = bDate ? Date.parse(bDate) : Number.MAX_SAFE_INTEGER;
      if (aMs !== bMs) return aMs - bMs;
      return (
        a.courseName.localeCompare(b.courseName, 'es-MX') || a.title.localeCompare(b.title, 'es-MX')
      );
    });
}
