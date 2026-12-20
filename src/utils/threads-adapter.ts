import type { GradeSnapshot } from '@/types/grades';
import type { KardexSummary } from '@/types/kardex';
import type { MenuItem } from '@/types/menu';
import type { NexusSnapshot } from '@/types/nexus';
import type { ScheduleSlot, Weekday } from '@/types/schedule';
import type { StudentInfo, StudentStatus } from '@/types/student';
import type { LegacyAnnouncements } from '@/content/legacy-announcements';

export type ProcedureCategoryId = 'academico' | 'inscripcion' | 'becas' | 'pagos' | 'perfil';

export interface ProcedureCategoryMeta {
  id: ProcedureCategoryId;
  label: string;
  description: string;
}

export const PROCEDURE_CATEGORIES: ReadonlyArray<ProcedureCategoryMeta> = [
  {
    id: 'academico',
    label: 'Académico',
    description: 'Horario, calificaciones, kardex y créditos'
  },
  {
    id: 'inscripcion',
    label: 'Inscripción',
    description: 'Fechas, documentos, carrera y servicio social'
  },
  { id: 'becas', label: 'Becas', description: 'Solicitud, seguimiento y resultados de beca' },
  { id: 'pagos', label: 'Pagos', description: 'Recibos académicos, boletas y facturación' },
  { id: 'perfil', label: 'Perfil', description: 'Situación, datos personales, IMSS y cuenta' }
];

export interface GroupedProcedures {
  category: ProcedureCategoryMeta;
  items: MenuItem[];
}

export interface NoticeAttachment {
  kind: 'PDF' | 'Enlace SIASE';
  title: string;
  meta: string;
}

export interface ThreadsNotice {
  id: string;
  department: string;
  departmentAbbr: string;
  departmentTone: 'blue' | 'gold';
  date: string;
  title?: string;
  body: string;
  important: boolean;
  deadline: string;
  image?: string;
  imageAlt?: string;
  href: string;
  target: string;
  attachment?: NoticeAttachment;
  sourceElement?: HTMLElement;
}

export interface SemesterSeriesPoint {
  label: string;
  shortLabel: string;
  average: number;
  subjects: number;
  passed: number;
}

export interface WeekdayLoadPoint {
  weekday: Weekday;
  label: string;
  shortLabel: string;
  sessions: number;
}

export interface GradeChartPoint {
  id: string;
  label: string;
  shortLabel: string;
  score: number;
  status: 'passed' | 'failed' | 'pending' | 'unknown';
}

export interface DashboardMetricsSummary {
  averageDisplay: string;
  averageNumeric?: number;
  averageSourceLabel: string;
  creditsDisplay: string;
  creditsProgress?: number;
  approvedSubjects?: number;
  totalSubjects?: number;
  activeSubjectsCount: number;
  weeklySessionsCount: number;
  todayClassesCount: number;
  statusLabel: string;
  semesterLabel?: string;
  semesterSeries: SemesterSeriesPoint[];
  weekdayLoadSeries: WeekdayLoadPoint[];
  gradeChartSeries: GradeChartPoint[];
}

export interface DashboardSnapshotData {
  studentInfo?: StudentInfo;
  studentStatus?: StudentStatus;
  menuItems: MenuItem[];
  schedule: ScheduleSlot[];
  grades?: GradeSnapshot;
  kardex?: KardexSummary;
  nexus?: NexusSnapshot;
  profilePhotoDataUrl?: string;
  notices: ThreadsNotice[];
  savedNoticeIds: string[];
}

const WEEKDAY_ORDER: ReadonlyArray<{ key: Weekday; label: string; shortLabel: string }> = [
  { key: 'monday', label: 'Lunes', shortLabel: 'Lun' },
  { key: 'tuesday', label: 'Martes', shortLabel: 'Mar' },
  { key: 'wednesday', label: 'Miércoles', shortLabel: 'Mié' },
  { key: 'thursday', label: 'Jueves', shortLabel: 'Jue' },
  { key: 'friday', label: 'Viernes', shortLabel: 'Vie' },
  { key: 'saturday', label: 'Sábado', shortLabel: 'Sáb' }
];

function cleanText(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Solo la página destino (sin query ni hash): los enlaces de SIASE cargan la
 * sesión en la query (`HTMLCve_Carrera=…`), y palabras como «carrera» harían
 * que casi todo cayera en «Inscripción».
 */
function hrefPagePath(href: string): string {
  return href.split(/[?#]/)[0];
}

export function inferProcedureCategory(label = '', href = ''): ProcedureCategoryId {
  const text = `${label} ${hrefPagePath(href)}`.toLowerCase();
  if (/beca|bcreq|bccosobe|bcercarga/.test(text)) return 'becas';
  if (/recibo|pago|boleta|tesorer|factur|cuota|adeudo|ecavpag|ecbolrec|egenbol|exens/.test(text)) {
    return 'pagos';
  }
  if (
    /inscrip|pre-inscrip|preins|carrera|documento|deya|pr[aá]ctica|servicio social|voluntariado|eselcarrera|eccargadocto|ecohoins/.test(
      text
    )
  ) {
    return 'inscripcion';
  }
  if (
    /situaci|dato|personal|foto|imss|contrase|clave|salir|perfil|ecsitest|edatal|iafoto|ecotofo|pass01|cveseg|cerrar/.test(
      text
    )
  ) {
    return 'perfil';
  }
  return 'academico';
}

export function groupProcedures(items: MenuItem[], query = ''): GroupedProcedures[] {
  const normalizedQuery = cleanText(query).toLocaleLowerCase('es-MX');
  const buckets = new Map<ProcedureCategoryId, MenuItem[]>();
  PROCEDURE_CATEGORIES.forEach((cat) => buckets.set(cat.id, []));

  items.forEach((item) => {
    const categoryId = inferProcedureCategory(item.label, item.href);
    if (normalizedQuery) {
      const categoryLabel =
        PROCEDURE_CATEGORIES.find((cat) => cat.id === categoryId)?.label.toLocaleLowerCase(
          'es-MX'
        ) ?? '';
      const haystack =
        `${item.label} ${hrefPagePath(item.href)} ${categoryLabel}`.toLocaleLowerCase('es-MX');
      if (!haystack.includes(normalizedQuery)) return;
    }
    buckets.get(categoryId)?.push(item);
  });

  return PROCEDURE_CATEGORIES.map((category) => ({
    category,
    items: buckets.get(category.id) ?? []
  })).filter((group) => group.items.length > 0);
}

export function inferNoticeDepartment(text = '', href = ''): string {
  const src = `${text} ${href}`.toLowerCase();
  if (/tesorer|recibo|cuota|pago|factur|transferen/.test(src)) return 'Tesorería';
  if (/dgppe|beca|apoyo/.test(src)) return 'DGPPE';
  if (/afi|formaci[oó]n integral|evento|cultura|deporte/.test(src)) return 'AFI';
  if (/english|exci|idioma/.test(src)) return 'English UANL';
  return 'Departamento Escolar';
}

export function getDepartmentMeta(department = ''): { abbr: string; tone: 'blue' | 'gold' } {
  const normalized = department.toLowerCase();
  if (normalized.includes('tesorer')) return { abbr: 'TE', tone: 'gold' };
  if (normalized.includes('dgppe') || normalized.includes('beca'))
    return { abbr: 'DG', tone: 'blue' };
  if (normalized.includes('afi')) return { abbr: 'AF', tone: 'gold' };
  if (normalized.includes('english') || normalized.includes('exci'))
    return { abbr: 'EN', tone: 'blue' };
  return { abbr: 'DE', tone: 'blue' };
}

function extractDeadline(text: string): string {
  const match = text.match(/(\d{1,2}\s+de\s+[a-záéíóú]+(?:\s+\d{4})?|\d{2}\/\d{2}\/\d{4})/i);
  return match ? match[1] : '';
}

function stableNoticeId(prefix: string, seed: string, index: number): string {
  const slug = cleanText(seed)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return `${prefix}-${index + 1}-${slug || 'aviso'}`;
}

export function buildThreadsNotices(
  legacy?: LegacyAnnouncements,
  frameDocument?: Document
): ThreadsNotice[] {
  const notices: ThreadsNotice[] = [];
  const seenSignatures = new Set<string>();

  const pushNotice = (notice: ThreadsNotice): void => {
    const signature = `${notice.department}|${notice.title ?? ''}|${notice.body.slice(0, 80)}|${notice.href}`;
    if (seenSignatures.has(signature)) return;
    seenSignatures.add(signature);
    notices.push(notice);
  };

  if (frameDocument) {
    const importantDialog = frameDocument.querySelector<HTMLElement>(
      '#idMensajeEncDti, .ui-dialog'
    );
    const dialogText = cleanText(importantDialog?.textContent);
    if (importantDialog && dialogText) {
      const department = inferNoticeDepartment(dialogText, '');
      const meta = getDepartmentMeta(department);
      pushNotice({
        id: 'siase-dialog-important',
        department,
        departmentAbbr: meta.abbr,
        departmentTone: meta.tone,
        date: 'Hoy',
        body: dialogText,
        important: true,
        deadline: extractDeadline(dialogText),
        href: '#',
        target: 'center',
        sourceElement: importantDialog
      });
    }
  }

  legacy?.notices.forEach((item, index) => {
    const body = cleanText(item.body || item.title);
    if (!body) return;
    const department =
      cleanText(item.department) || inferNoticeDepartment(`${item.title} ${body}`, item.href ?? '');
    const meta = getDepartmentMeta(department);
    const combined = `${item.title} ${body}`;
    const href = item.href || '#';
    pushNotice({
      id: stableNoticeId('notice', item.title || body, index),
      department,
      departmentAbbr: meta.abbr,
      departmentTone: meta.tone,
      date: 'Aviso SIASE',
      title: cleanText(item.title) || undefined,
      body,
      important: /importante|urgente|l[ií]mite|cierre|obligatorio|inscripci[oó]n/i.test(combined),
      deadline: extractDeadline(combined),
      image: item.imageSrc || undefined,
      imageAlt: item.imageAlt || item.title || department,
      href,
      target: item.source.getAttribute('target') || 'center',
      attachment:
        href && href !== '#'
          ? {
              kind: /\.pdf(\?|$)/i.test(href) ? 'PDF' : 'Enlace SIASE',
              title: cleanText(item.title) || 'Consultar aviso completo',
              meta: department
            }
          : undefined,
      sourceElement: item.source
    });
  });

  legacy?.banners.forEach((banner, index) => {
    const body = cleanText(banner.text || banner.imageAlt || banner.label);
    const href = banner.href || '#';
    if (!body && !banner.imageSrc) return;
    const department = inferNoticeDepartment(`${banner.label} ${body}`, href);
    const meta = getDepartmentMeta(department);
    pushNotice({
      id: stableNoticeId('banner', banner.label || body, index),
      department,
      departmentAbbr: meta.abbr,
      departmentTone: meta.tone,
      date: 'Destacado',
      title: cleanText(banner.label) || undefined,
      body: body || 'Comunicado institucional publicado en SIASE.',
      important: /importante|urgente|l[ií]mite|cierre|beca|inscripci[oó]n/i.test(
        `${banner.label} ${body}`
      ),
      deadline: extractDeadline(`${banner.label} ${body}`),
      image: banner.imageSrc || undefined,
      imageAlt: banner.imageAlt || banner.label || department,
      href,
      target: banner.source.getAttribute('target') || 'center',
      attachment:
        href && href !== '#'
          ? {
              kind: /\.pdf(\?|$)/i.test(href) ? 'PDF' : 'Enlace SIASE',
              title: cleanText(banner.imageAlt || banner.label) || 'Abrir comunicado',
              meta: department
            }
          : undefined,
      sourceElement: banner.source
    });
  });

  legacy?.quickBlocks.forEach((block, index) => {
    const href = block.href || '#';
    const department = inferNoticeDepartment(block.label, href);
    const meta = getDepartmentMeta(department);
    pushNotice({
      id: stableNoticeId('quick', block.label, index),
      department,
      departmentAbbr: meta.abbr,
      departmentTone: meta.tone,
      date: 'Acceso oficial',
      title: block.label,
      body: `Acceso directo publicado en SIASE para ${block.label}.`,
      important: false,
      deadline: '',
      image: block.imageSrc || undefined,
      imageAlt: block.imageAlt || block.label,
      href,
      target: block.source.getAttribute('target') || 'center',
      attachment:
        href && href !== '#'
          ? {
              kind: /\.pdf(\?|$)/i.test(href) ? 'PDF' : 'Enlace SIASE',
              title: block.label,
              meta: department
            }
          : undefined,
      sourceElement: block.source
    });
  });

  return notices;
}

export function delegateNativeAction(
  entry: { sourceElement?: HTMLElement; href?: string; target?: string },
  ownerDocument: Document = document
): boolean {
  const source = entry.sourceElement;
  if (source && typeof source.click === 'function') {
    source.click();
    return true;
  }
  const href = entry.href;
  const target = entry.target || 'center';
  if (!href || href === '#') return false;
  if (target === '_blank' || target === '_new') {
    ownerDocument.defaultView?.open(href, '_blank', 'noopener,noreferrer');
    return true;
  }
  try {
    const rootDoc = ownerDocument.defaultView?.top?.document;
    const frame = rootDoc?.querySelector<HTMLFrameElement>(`frame[name="${target}"]`);
    if (frame) {
      if (target === 'center' && rootDoc && !rootDoc.documentElement.dataset.siaseHomeUrl) {
        const currentSrc = frame.getAttribute('src') ?? ownerDocument.URL ?? '';
        if (currentSrc && /maincenter\.htm/i.test(currentSrc)) {
          try {
            rootDoc.documentElement.dataset.siaseHomeUrl = new URL(
              currentSrc,
              ownerDocument.URL || 'https://deimos.dgi.uanl.mx/'
            ).href;
          } catch {
            // Ignore malformed URLs.
          }
        }
      }
      frame.setAttribute('src', href);
      return true;
    }
  } catch {
    // Fallback to opening directly in current view if cross-frame access is unavailable.
  }
  ownerDocument.defaultView?.location.assign(href);
  return true;
}

export function formatStudentDisplayName(value: string | undefined): string {
  const normalized = cleanText(value);
  if (!normalized) return 'Estudiante UANL';
  return normalized
    .toLocaleLowerCase('es-MX')
    .split(' ')
    .map((part) => `${part.charAt(0).toLocaleUpperCase('es-MX')}${part.slice(1)}`)
    .join(' ');
}

export function formatAcademicLabel(value: string | undefined): string {
  const normalized = cleanText(value);
  if (!normalized) return '';
  const corrected = normalized
    .toLocaleLowerCase('es-MX')
    .replace(/\btecnologia\b/g, 'tecnología')
    .replace(/\bacademico\b/g, 'académico')
    .replace(/\bingenieria\b/g, 'ingeniería');
  const minorWords = new Set(['a', 'al', 'de', 'del', 'en', 'la', 'las', 'los', 'y']);
  return corrected
    .split(' ')
    .map((word, index) => {
      if (/^[ivxlcdm]+\d*$/i.test(word)) return word.toLocaleUpperCase('es-MX');
      if (index > 0 && minorWords.has(word)) return word;
      return `${word.charAt(0).toLocaleUpperCase('es-MX')}${word.slice(1)}`;
    })
    .join(' ');
}

export function studentInitialsFromName(name: string | undefined): string {
  const parts = cleanText(name).split(' ').filter(Boolean);
  if (!parts.length) return 'AL';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('es-MX');
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toLocaleUpperCase('es-MX');
}

export function getTodayWeekday(now = new Date()): Weekday | undefined {
  const map: Array<Weekday | undefined> = [
    undefined,
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday'
  ];
  return map[now.getDay()];
}

export function computeDashboardMetrics(
  data: Pick<DashboardSnapshotData, 'kardex' | 'grades' | 'schedule' | 'studentStatus'>,
  now = new Date()
): DashboardMetricsSummary {
  const kardex = data.kardex;
  const grades = data.grades?.grades ?? [];
  const schedule = data.schedule ?? [];

  const scoredGrades = grades.filter(
    (item): item is typeof item & { score: number } =>
      typeof item.score === 'number' && Number.isFinite(item.score)
  );
  const recentGradesAvg = scoredGrades.length
    ? scoredGrades.reduce((sum, item) => sum + item.score, 0) / scoredGrades.length
    : undefined;

  const averageNumeric =
    kardex?.average !== undefined && Number.isFinite(kardex.average)
      ? kardex.average
      : recentGradesAvg;
  const averageDisplay = averageNumeric !== undefined ? averageNumeric.toFixed(2) : '—';
  const averageSourceLabel =
    kardex?.average !== undefined
      ? 'Acumulado en Kardex'
      : recentGradesAvg !== undefined
        ? 'Promedio del periodo reciente'
        : 'Pendiente de sincronizar';

  const approvedCredits =
    kardex?.approvedCredits ??
    (kardex?.totalCreditsCompleted ? kardex.totalCreditsCompleted : undefined);
  const totalCredits =
    kardex?.totalCredits ??
    (kardex?.totalCreditsRequired ? kardex.totalCreditsRequired : undefined);
  const creditsDisplay =
    approvedCredits !== undefined && totalCredits !== undefined && totalCredits > 0
      ? `${approvedCredits} / ${totalCredits}`
      : 'Sin sincronizar';

  const creditsProgress =
    kardex?.progressPercent !== undefined && Number.isFinite(kardex.progressPercent)
      ? Math.max(0, Math.min(100, Math.round(kardex.progressPercent)))
      : approvedCredits !== undefined && totalCredits !== undefined && totalCredits > 0
        ? Math.max(0, Math.min(100, Math.round((approvedCredits / totalCredits) * 100)))
        : undefined;

  // Build semester series from real Kardex entries
  const bySemester = new Map<string, { scores: number[]; total: number; passed: number }>();
  (kardex?.entries ?? []).forEach((entry) => {
    const sem = cleanText(entry.semesterInPlan);
    if (!sem) return;
    const bucket = bySemester.get(sem) ?? { scores: [], total: 0, passed: 0 };
    bucket.total += 1;
    if (entry.passed) bucket.passed += 1;
    if (typeof entry.score === 'number' && Number.isFinite(entry.score)) {
      bucket.scores.push(entry.score);
    }
    bySemester.set(sem, bucket);
  });

  const semesterSeries: SemesterSeriesPoint[] = Array.from(bySemester.entries())
    .sort((left, right) => {
      const a = Number.parseInt(left[0], 10);
      const b = Number.parseInt(right[0], 10);
      if (Number.isFinite(a) && Number.isFinite(b)) return a - b;
      return left[0].localeCompare(right[0]);
    })
    .map(([sem, stats]) => ({
      label: `Semestre ${sem}`,
      shortLabel: `S${sem}`,
      average: stats.scores.length
        ? Math.round(
            (stats.scores.reduce((acc, value) => acc + value, 0) / stats.scores.length) * 10
          ) / 10
        : 0,
      subjects: stats.total,
      passed: stats.passed
    }));

  const maxSemesterNumber = semesterSeries.length
    ? semesterSeries[semesterSeries.length - 1]?.shortLabel.replace(/^S/, '')
    : undefined;

  // Build weekday schedule load series
  const weekdayCounts = new Map<Weekday, number>();
  schedule.forEach((slot) => {
    weekdayCounts.set(slot.weekday, (weekdayCounts.get(slot.weekday) ?? 0) + 1);
  });
  const weekdayLoadSeries: WeekdayLoadPoint[] = WEEKDAY_ORDER.map(({ key, label, shortLabel }) => ({
    weekday: key,
    label,
    shortLabel,
    sessions: weekdayCounts.get(key) ?? 0
  }));

  const gradeChartSeries: GradeChartPoint[] = scoredGrades.slice(0, 10).map((item) => {
    const words = cleanText(item.subject).split(' ');
    const shortLabel =
      words.length > 1
        ? `${words[0].slice(0, 4)}. ${words[1].slice(0, 3)}`
        : item.subject.slice(0, 8);
    return {
      id: item.id,
      label: item.subject,
      shortLabel,
      score: item.score,
      status: item.status
    };
  });

  const today = getTodayWeekday(now);
  const todayClassesCount = today ? schedule.filter((slot) => slot.weekday === today).length : 0;
  const uniqueSubjects = new Set(schedule.map((slot) => cleanText(slot.subject)).filter(Boolean));

  return {
    averageDisplay,
    averageNumeric,
    averageSourceLabel,
    creditsDisplay,
    creditsProgress,
    approvedSubjects: kardex?.approvedSubjects,
    totalSubjects: kardex?.totalSubjects,
    activeSubjectsCount: uniqueSubjects.size,
    weeklySessionsCount: schedule.length,
    todayClassesCount,
    statusLabel: cleanText(data.studentStatus?.label) || 'Por consultar',
    semesterLabel: maxSemesterNumber ? `${maxSemesterNumber}° sem.` : undefined,
    semesterSeries,
    weekdayLoadSeries,
    gradeChartSeries
  };
}

export function findMenuLink(items: MenuItem[], matcher: RegExp): MenuItem | undefined {
  return items.find((item) => matcher.test(`${item.label} ${item.href}`));
}
