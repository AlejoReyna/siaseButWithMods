import type {
  KardexOpportunity,
  KardexRecord,
  KardexSubjectDetail,
  KardexSummary
} from '@/types/kardex';
import { cellsFromRow, textContent } from './dom';

const COL = {
  semesterInPlan: 0,
  modality: 1,
  subjectKey: 2,
  subject: 3,
  opportunities: [4, 5, 6, 7, 8, 9],
  labs: 10
} as const;

const CREDIT_TOTAL_PATTERN = /TOTAL[.\s]+:\s*(\d+)\s*de\s*(\d+)/i;
const SUBJECT_TOTAL_PATTERN = /materias?(?:\s+aprobadas?)?[.\s:]+(\d+)\s+de\s+(\d+)/i;
const AVERAGE_PATTERN = /promedio(?:\s+general)?[.\s:]*(\d{1,3})(?:[.,](\d{1,2}))?(?!\d)/i;

function extractPlanName(document: Document): string | undefined {
  for (const row of Array.from(document.querySelectorAll<HTMLTableRowElement>('tr'))) {
    const cells = cellsFromRow(row).filter(Boolean);
    const labelIndex = cells.findIndex((value) =>
      /^(?:plan|plan\s+de\s+estudios|modelo\s+acad[eé]mico)\s*:?\s*$/i.test(value)
    );
    if (labelIndex === -1) continue;

    const value = cells
      .slice(labelIndex + 1)
      .find(
        (candidate) =>
          candidate.length <= 120 && !/\b(?:matr[ií]cula|promedio|total|materia)\b/i.test(candidate)
      );
    if (value) return value;
  }

  const headerText = Array.from(
    document.querySelectorAll<HTMLElement>(
      '#noof, [data-plan], [data-plan-name], table td, table th, font, b, strong, div'
    )
  )
    .slice(0, 80)
    .map(textContent)
    .filter((value) => value.length >= 4 && value.length <= 120);

  for (const value of headerText) {
    const labeled = value.match(/\bplan(?:\s+de\s+estudios)?\b\s*:?\s*(.+)$/i)?.[1];
    const candidate = labeled?.trim();
    if (
      candidate &&
      candidate.length <= 120 &&
      !/\b(?:matr[ií]cula|promedio|total|materia)\b/i.test(candidate)
    ) {
      return candidate;
    }
  }

  for (const candidate of headerText) {
    if (
      /(?:modelo|plan)\b/i.test(candidate) &&
      !/\b(?:matr[ií]cula|promedio|total|materia)\b/i.test(candidate) &&
      !/^(?:de\s+estudios|acad[eé]mico)?$/i.test(candidate)
    ) {
      return candidate;
    }
  }
  return undefined;
}

function parseScore(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'NP' || trimmed === 'NC' || trimmed === 'SD') return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

export function isKardexHeaderRow(row: HTMLTableRowElement): boolean {
  return (
    /^(?:sem\.?|semestre)$/i.test(textContent(row.cells[COL.semesterInPlan])) &&
    /^materia$/i.test(textContent(row.cells[COL.subject]))
  );
}

export function findKardexTable(root: ParentNode): HTMLTableElement | undefined {
  return Array.from(root.querySelectorAll('table')).find((table) =>
    Array.from(table.rows).some(isKardexHeaderRow)
  );
}

function parseOpportunity(raw: string, number: number): KardexOpportunity {
  if (!raw || /^[-–—]+$/.test(raw)) return { number, kind: 'empty' };
  const score = parseScore(raw);
  return score === undefined
    ? { number, kind: 'code', value: raw }
    : { number, kind: 'score', value: score };
}

function parseKardexSubjects(table: HTMLTableElement): KardexSubjectDetail[] {
  const subjects: KardexSubjectDetail[] = [];

  Array.from(table.rows).forEach((row, index) => {
    const cells = cellsFromRow(row);
    const semesterInPlan = cells[COL.semesterInPlan] ?? '';
    const subject = cells[COL.subject] ?? '';
    if (!/^\d+$/.test(semesterInPlan) || !subject) return;

    const subjectKey = cells[COL.subjectKey] ?? '';
    const opportunities = COL.opportunities.map((column, index) =>
      parseOpportunity(cells[column] ?? '', index + 1)
    );
    const passingOpportunity = opportunities.find(
      (opportunity) => opportunity.kind === 'score' && opportunity.value >= 70
    );
    const score = passingOpportunity?.kind === 'score' ? passingOpportunity.value : undefined;
    const lab = cells[COL.labs] ?? '';
    const isLabSubject = lab === 'L';

    subjects.push({
      entry: {
        id: `${index}-${subjectKey}-${subject.substring(0, 15)}`,
        subjectKey,
        subject,
        semesterInPlan,
        score,
        labScore: isLabSubject ? undefined : parseScore(lab),
        isLabSubject,
        passed: score !== undefined,
        rawText: cells.join(' | ')
      },
      modality: cells[COL.modality] || undefined,
      opportunities
    });
  });

  return subjects;
}

function extractCreditsFromBody(bodyText: string): { completed: number; required: number } | null {
  const match = bodyText.match(CREDIT_TOTAL_PATTERN);
  if (!match) return null;
  const completed = parseInt(match[1], 10);
  const required = parseInt(match[2], 10);
  if (!Number.isFinite(completed) || !Number.isFinite(required) || required === 0) return null;
  return { completed, required };
}

function extractAverageFromBody(bodyText: string): number | undefined {
  const match = bodyText.match(AVERAGE_PATTERN);
  if (!match) return undefined;

  const decimal = match[2] ? `.${match[2]}` : '';
  const value = Number(`${match[1]}${decimal}`);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
}

export function parseKardexRecord(
  document: Document,
  table = findKardexTable(document.getElementById('kdx') ?? document)
): KardexRecord {
  const bodyText = document.body?.innerText ?? document.body?.textContent ?? '';
  const credits = extractCreditsFromBody(bodyText);
  const subjectTotals = bodyText.match(SUBJECT_TOTAL_PATTERN);
  const officialAverage = extractAverageFromBody(bodyText);
  const subjects = table ? parseKardexSubjects(table) : [];
  const entries = subjects.map(({ entry }) => entry);
  const passed = entries.filter(({ passed }) => passed);
  const rawAverage = passed.length
    ? passed.reduce((sum, { score }) => sum + (score ?? 0), 0) / passed.length
    : undefined;
  const calculatedAverage =
    rawAverage !== undefined && rawAverage >= 0 && rawAverage <= 100
      ? Math.round(rawAverage * 100) / 100
      : undefined;

  const approvedSubjects = subjectTotals ? Number(subjectTotals[1]) : undefined;
  const totalSubjects = subjectTotals ? Number(subjectTotals[2]) || undefined : undefined;
  const rawProgress = credits
    ? (credits.completed / credits.required) * 100
    : approvedSubjects !== undefined && totalSubjects !== undefined
      ? (approvedSubjects / totalSubjects) * 100
      : undefined;

  return {
    subjects,
    officialAverage,
    summary: {
      entries,
      planName: extractPlanName(document),
      approvedCredits: credits?.completed,
      totalCredits: credits?.required,
      approvedSubjects,
      totalSubjects,
      totalCreditsCompleted: credits?.completed ?? 0,
      totalCreditsRequired: credits?.required ?? 0,
      progressPercent:
        rawProgress === undefined ? undefined : Math.max(0, Math.min(100, Math.round(rawProgress))),
      average: officialAverage ?? calculatedAverage,
      capturedAt: new Date().toISOString()
    }
  };
}

export function parseKardexSummary(document: Document): KardexSummary {
  return parseKardexRecord(document).summary;
}
