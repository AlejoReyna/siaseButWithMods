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

interface RawNexusContentBlock {
  Posicion?: unknown;
  Titulo?: unknown;
  Descripcion?: unknown;
  Contenido?: unknown;
  Texto?: unknown;
  Estado?: unknown;
}

interface RawNexusStructureEvidence {
  EvidenciaId?: unknown;
  Descripcion?: unknown;
  Justificacion?: unknown;
  Contenidos?: RawNexusContentBlock[] | null;
  Temas?: Array<{ Nombre?: unknown; Descripcion?: unknown }> | null;
  Estado?: unknown;
}

interface RawNexusStructureExam {
  Justificacion?: unknown;
  Estado?: unknown;
  Examen?: { ExamenId?: unknown; Nombre?: unknown } | null;
}

interface RawNexusStructureStage {
  Nombre?: unknown;
  ElementoCompetencia?: unknown;
  Estado?: unknown;
  Evidencias?: RawNexusStructureEvidence[] | null;
  EtapaExamenes?: RawNexusStructureExam[] | null;
}

interface RawNexusStructurePia {
  ProductoIntegradorId?: unknown;
  Descripcion?: unknown;
  Contenidos?: RawNexusContentBlock[] | null;
  Estado?: unknown;
}

export interface NexusInstructionDetail {
  elementId: number;
  stageName?: string;
  instructions: string;
}

const MAX_INSTRUCTIONS_LENGTH = 6000;

const HTML_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&aacute;': 'á',
  '&eacute;': 'é',
  '&iacute;': 'í',
  '&oacute;': 'ó',
  '&uacute;': 'ú',
  '&ntilde;': 'ñ',
  '&Aacute;': 'Á',
  '&Eacute;': 'É',
  '&Iacute;': 'Í',
  '&Oacute;': 'Ó',
  '&Uacute;': 'Ú',
  '&Ntilde;': 'Ñ',
  '&uuml;': 'ü',
  '&iexcl;': '¡',
  '&iquest;': '¿',
  '&mdash;': '—',
  '&ndash;': '–',
  '&bull;': '•'
};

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

// Convierte HTML de instrucciones de Nexus a texto legible sin tocar el DOM.
export function nexusHtmlToText(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  let text = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n- ')
    .replace(/<\/\s*(?:p|div|h[1-6]|tr|ul|ol|section|blockquote)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  text = text.replace(/&#(\d+);/g, (_m, code) => {
    const n = Number.parseInt(code, 10);
    return Number.isFinite(n) && n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
  text = text.replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
    const n = Number.parseInt(hex, 16);
    return Number.isFinite(n) && n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
  text = text.replace(/&[a-zA-Z#0-9]+;/g, (entity) => HTML_ENTITIES[entity] ?? entity);

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  return lines.join('\n').slice(0, MAX_INSTRUCTIONS_LENGTH).trim();
}

function collectContentBlocks(blocks: RawNexusContentBlock[] | null | undefined): string[] {
  if (!Array.isArray(blocks)) return [];
  const sorted = [...blocks]
    .filter((b) => b && typeof b === 'object' && b.Estado !== false)
    .sort((a, b) => Number(a.Posicion ?? 0) - Number(b.Posicion ?? 0));

  const sections: string[] = [];
  for (const block of sorted) {
    const title = cleanText(block.Titulo);
    const body = nexusHtmlToText(block.Descripcion ?? block.Contenido ?? block.Texto);
    if (title && body && body.toLowerCase() !== title.toLowerCase()) {
      sections.push(`${title}\n${body}`);
    } else if (body) {
      sections.push(body);
    } else if (title) {
      sections.push(title);
    }
  }
  return sections;
}

// Extrae las instrucciones por ElementoId desde /WebApi/Estructura/ConsultarEstructura.
export function parseNexusStructure(raw: unknown): Map<number, NexusInstructionDetail> {
  const details = new Map<number, NexusInstructionDetail>();
  if (!raw || typeof raw !== 'object') return details;
  const estructura = (
    raw as {
      Estructura?: {
        Etapas?: RawNexusStructureStage[] | null;
        ProductoIntegrador?: RawNexusStructurePia | null;
      };
    }
  ).Estructura;
  if (!estructura || typeof estructura !== 'object') return details;

  if (Array.isArray(estructura.Etapas)) {
    for (const stage of estructura.Etapas) {
      if (!stage || stage.Estado === false) continue;
      const stageName = cleanText(stage.Nombre) || undefined;

      if (Array.isArray(stage.Evidencias)) {
        for (const ev of stage.Evidencias) {
          if (!ev || ev.Estado === false) continue;
          const id = Number(ev.EvidenciaId);
          if (!Number.isFinite(id) || id <= 0) continue;
          const parts: string[] = [];
          const contentBlocks = collectContentBlocks(ev.Contenidos);
          if (contentBlocks.length > 0) parts.push(...contentBlocks);
          const desc = nexusHtmlToText(ev.Descripcion);
          if (desc && !parts.some((p) => p.includes(desc))) parts.unshift(desc);
          const justif = nexusHtmlToText(ev.Justificacion);
          if (justif) parts.push(`Notas: ${justif}`);
          if (Array.isArray(ev.Temas)) {
            const topics = ev.Temas.map((t) => cleanText(t?.Nombre ?? t?.Descripcion)).filter(
              Boolean
            );
            if (topics.length > 0) parts.push(`Temas: ${topics.join(', ')}`);
          }
          const instructions = parts.join('\n\n').slice(0, MAX_INSTRUCTIONS_LENGTH).trim();
          details.set(id, { elementId: id, stageName, instructions });
        }
      }

      if (Array.isArray(stage.EtapaExamenes)) {
        for (const ex of stage.EtapaExamenes) {
          if (!ex || ex.Estado === false) continue;
          const id = Number(ex.Examen?.ExamenId);
          if (!Number.isFinite(id) || id <= 0) continue;
          const parts = [cleanText(ex.Examen?.Nombre), nexusHtmlToText(ex.Justificacion)].filter(
            Boolean
          );
          details.set(id, {
            elementId: id,
            stageName,
            instructions: parts.join('\n\n').slice(0, MAX_INSTRUCTIONS_LENGTH).trim()
          });
        }
      }
    }
  }

  const pia = estructura.ProductoIntegrador;
  if (pia && pia.Estado !== false) {
    const id = Number(pia.ProductoIntegradorId);
    if (Number.isFinite(id) && id > 0) {
      const parts = collectContentBlocks(pia.Contenidos);
      const desc = nexusHtmlToText(pia.Descripcion);
      if (desc && !parts.some((p) => p.includes(desc))) parts.unshift(desc);
      details.set(id, {
        elementId: id,
        stageName: 'Producto Integrador de Aprendizaje',
        instructions: parts.join('\n\n').slice(0, MAX_INSTRUCTIONS_LENGTH).trim()
      });
    }
  }

  return details;
}

export function mergeNexusInstructions(
  activities: NexusActivityItem[],
  details: Map<number, NexusInstructionDetail>
): NexusActivityItem[] {
  return activities.map((item) => {
    const match = details.get(item.id);
    if (!match) return item;
    return {
      ...item,
      stageName: match.stageName ?? item.stageName,
      instructions: match.instructions || item.instructions
    };
  });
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
