import { useLayoutEffect, useRef } from 'react';
import type { KardexOpportunity, KardexRecord, KardexSubjectDetail } from '@/types/kardex';

type SubjectStatus = 'passed' | 'failed' | 'pending';

const statusLabels: Record<SubjectStatus, string> = {
  passed: 'Aprobada',
  failed: 'Reprobada',
  pending: 'Pendiente'
};

function getSubjectResult(subject: KardexSubjectDetail) {
  const { entry, opportunities } = subject;
  const opportunity = entry.passed
    ? opportunities.find((item) => item.kind === 'score' && item.value === entry.score)
    : opportunities
        .slice()
        .reverse()
        .find((item) => item.kind !== 'empty');
  const status: SubjectStatus = entry.passed
    ? 'passed'
    : opportunity?.kind === 'score'
      ? 'failed'
      : 'pending';

  return { status, opportunity };
}

function groupSubjects(subjects: KardexSubjectDetail[]) {
  const bySemester = new Map<number, KardexSubjectDetail[]>();
  for (const subject of subjects) {
    const semester = Number(subject.entry.semesterInPlan);
    const group = bySemester.get(semester);
    if (group) group.push(subject);
    else bySemester.set(semester, [subject]);
  }

  return Array.from(bySemester, ([semester, subjects]) => {
    const rows = subjects.map((subject) => ({ subject, ...getSubjectResult(subject) }));
    const passed = rows.filter(({ status }) => status === 'passed').length;
    const failed = rows.filter(({ status }) => status === 'failed').length;
    const pending = rows.length - passed - failed;
    return { semester, rows, passed, failed, pending };
  }).sort((a, b) => b.semester - a.semester);
}

function countLabel(count: number, label: string): string {
  return `${count} ${label}${count === 1 ? '' : 's'}`;
}

function opportunityValue(opportunity?: KardexOpportunity) {
  return opportunity && opportunity.kind !== 'empty' ? opportunity.value : '—';
}

function SubjectRow({
  subject,
  status,
  opportunity
}: {
  subject: KardexSubjectDetail;
  status: SubjectStatus;
  opportunity?: KardexOpportunity;
}) {
  const { entry, modality, opportunities } = subject;
  const metadata = [
    entry.subjectKey && `Clave ${entry.subjectKey}`,
    modality && `Modalidad ${modality}`,
    entry.labScore !== undefined ? `Lab. ${entry.labScore}` : entry.isLabSubject && 'Laboratorio'
  ].filter(Boolean);

  return (
    <li className="siase-kardex-subject">
      <details>
        <summary className="siase-kardex-subject-summary">
          <span className="siase-kardex-subject-name">{entry.subject}</span>
          <span className="siase-kardex-subject-score" data-status={status}>
            {opportunityValue(opportunity)}
          </span>
          <span className="siase-kardex-subject-status">
            <span data-status={status}>{statusLabels[status]}</span>
            {' · '}
            {opportunity ? `${opportunity.number}.ª oportunidad` : 'Sin calificación'}
          </span>
          <span className="siase-kardex-chevron" aria-hidden="true" />
        </summary>
        <div className="siase-kardex-subject-detail">
          <ul className="siase-kardex-opportunities" aria-label="Oportunidades">
            {opportunities.map((attempt) => (
              <li
                key={attempt.number}
                className="siase-kardex-opportunity"
                aria-label={`${attempt.number}.ª oportunidad, ${attempt.kind === 'empty' ? 'sin resultado' : attempt.value}`}
              >
                <span aria-hidden="true" className="siase-kardex-opportunity-number">
                  {attempt.number}ª
                </span>
                <span aria-hidden="true">{opportunityValue(attempt)}</span>
              </li>
            ))}
          </ul>
          {metadata.length > 0 && (
            <p className="siase-kardex-subject-meta">{metadata.join(' · ')}</p>
          )}
        </div>
      </details>
    </li>
  );
}

export interface KardexMobileViewProps {
  record: KardexRecord;
  onPrint?: () => void;
}

export function KardexMobileView({ record, onPrint }: KardexMobileViewProps) {
  const { summary, subjects, officialAverage } = record;
  const viewRef = useRef<HTMLElement>(null);
  const metricsRef = useRef<HTMLParagraphElement>(null);
  const semesters = groupSubjects(subjects);
  const metrics = [
    summary.approvedCredits !== undefined && summary.totalCredits !== undefined
      ? `${summary.approvedCredits}/${summary.totalCredits} créditos`
      : undefined,
    summary.average !== undefined
      ? `prom.${officialAverage === undefined ? ' calculado' : ''} ${summary.average.toFixed(2)}`
      : undefined
  ].filter(Boolean);

  useLayoutEffect(() => {
    const view = viewRef.current;
    const metrics = metricsRef.current;
    if (!view || !metrics) return;

    const updateOffset = () => {
      const height = metrics.offsetHeight;
      if (height > 0) view.style.setProperty('--siase-kardex-metrics-height', `${height}px`);
    };
    updateOffset();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(updateOffset);
    observer.observe(metrics);
    return () => observer.disconnect();
  }, []);

  return (
    <main ref={viewRef} className="siase-kardex" aria-label="Kardex">
      {metrics.length > 0 && (
        <p ref={metricsRef} className="siase-kardex-metrics">
          {metrics.join(' · ')}
        </p>
      )}

      {semesters.map(({ semester, rows, passed, failed, pending }) => {
        const needsAttention = failed > 0 || pending > 0;
        const counts = needsAttention
          ? [
              failed > 0 ? countLabel(failed, 'reprobada') : undefined,
              pending > 0 ? countLabel(pending, 'pendiente') : undefined
            ]
              .filter(Boolean)
              .join(' · ')
          : countLabel(passed, 'aprobada');
        const heading = (
          <>
            <span>Semestre {semester}</span>
            <span className="siase-kardex-semester-counts"> · {counts}</span>
          </>
        );
        const subjectList = (
          <ul className="siase-kardex-subjects">
            {rows.map((row) => (
              <SubjectRow key={row.subject.entry.id} {...row} />
            ))}
          </ul>
        );

        return needsAttention ? (
          <section key={semester}>
            <h2 className="siase-kardex-semester-heading">{heading}</h2>
            {subjectList}
          </section>
        ) : (
          <details key={semester} className="siase-kardex-semester">
            <summary className="siase-kardex-semester-heading">
              <h2>
                <span>{heading}</span>
                <span className="siase-kardex-chevron" aria-hidden="true" />
              </h2>
            </summary>
            {subjectList}
          </details>
        );
      })}

      {semesters.length === 0 && <p className="siase-kardex-empty">No hay materias registradas.</p>}
      {onPrint && (
        <button type="button" className="siase-kardex-print" onClick={onPrint}>
          Imprimir
        </button>
      )}
    </main>
  );
}
