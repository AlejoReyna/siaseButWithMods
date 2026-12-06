import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, X } from 'lucide-react';
import type { KardexOpportunity, KardexRecord, KardexSubjectDetail } from '@/types/kardex';
import { formatSubjectTitle } from '@/utils/format-subject-title';

type SubjectStatus = 'passed' | 'failed' | 'pending';

interface SubjectRowData {
  subject: KardexSubjectDetail;
  status: SubjectStatus;
  opportunity?: KardexOpportunity;
}

interface SemesterGroup {
  semester: number;
  rows: SubjectRowData[];
  passed: number;
  failed: number;
  pending: number;
  needsAttention: boolean;
  countSegments: string[];
  countsText: string;
}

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

function countLabel(count: number, label: string): string {
  return `${count} ${label}${count === 1 ? '' : 's'}`;
}

function groupSubjects(subjects: KardexSubjectDetail[]): SemesterGroup[] {
  const bySemester = new Map<number, KardexSubjectDetail[]>();
  for (const subject of subjects) {
    const semester = Number(subject.entry.semesterInPlan);
    const group = bySemester.get(semester);
    if (group) group.push(subject);
    else bySemester.set(semester, [subject]);
  }

  return Array.from(bySemester, ([semester, items]) => {
    const rows = items.map((subject) => ({ subject, ...getSubjectResult(subject) }));
    const passed = rows.filter(({ status }) => status === 'passed').length;
    const failed = rows.filter(({ status }) => status === 'failed').length;
    const pending = rows.length - passed - failed;
    const needsAttention = failed > 0 || pending > 0;
    const countSegments = needsAttention
      ? [
          failed > 0 ? countLabel(failed, 'reprobada') : undefined,
          pending > 0 ? countLabel(pending, 'pendiente') : undefined
        ].filter((segment): segment is string => Boolean(segment))
      : [countLabel(passed, 'aprobada')];

    return {
      semester,
      rows,
      passed,
      failed,
      pending,
      needsAttention,
      countSegments,
      countsText: countSegments.join(' · ')
    };
  }).sort((a, b) => b.semester - a.semester);
}

function opportunityValue(opportunity?: KardexOpportunity) {
  return opportunity && opportunity.kind !== 'empty' ? opportunity.value : '—';
}

function SemesterTitleInline({
  semester,
  countSegments,
  titleClassName,
  countsClassName
}: {
  semester: number;
  countSegments: string[];
  titleClassName?: string;
  countsClassName?: string;
}) {
  return (
    <>
      <span className={titleClassName}>
        Semestre <span className="siase-kardex-nowrap">{semester} ·</span>
      </span>{' '}
      <span className={countsClassName}>
        {countSegments.map((segment, index) => {
          const isLast = index === countSegments.length - 1;
          const parts = segment.split(' ');
          const lead = parts.slice(0, -1).join(' ');
          const tail = parts[parts.length - 1] ?? segment;
          return (
            <span key={segment}>
              {index > 0 ? ' ' : ''}
              {lead ? `${lead} ` : ''}
              <span className="siase-kardex-nowrap">
                {tail}
                {isLast ? '' : ' ·'}
              </span>
            </span>
          );
        })}
      </span>
    </>
  );
}

function SubjectRow({ subject, status, opportunity }: SubjectRowData) {
  const { entry, modality, opportunities } = subject;
  const displayName = formatSubjectTitle(entry.subject);
  const metadata = [
    entry.subjectKey && `Clave ${entry.subjectKey}`,
    modality && `Modalidad ${modality}`,
    entry.labScore !== undefined ? `Lab. ${entry.labScore}` : entry.isLabSubject && 'Laboratorio'
  ].filter(Boolean);

  return (
    <li className="siase-kardex-subject">
      <details>
        <summary className="siase-kardex-subject-summary">
          <span className="siase-kardex-subject-name">{displayName}</span>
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
  onBack?: () => void;
}

export function KardexMobileView({ record, onPrint, onBack }: KardexMobileViewProps) {
  const { summary, subjects, officialAverage } = record;
  const viewRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sectionRefs = useRef(new Map<number, HTMLElement>());

  const semesters = useMemo(() => groupSubjects(subjects), [subjects]);
  const firstSemester = semesters[0];
  const [activeSemester, setActiveSemester] = useState<number | null>(() =>
    firstSemester?.needsAttention ? firstSemester.semester : null
  );
  const [headerHeight, setHeaderHeight] = useState(64);
  const [pickerOpen, setPickerOpen] = useState(false);

  const metrics = [
    summary.approvedCredits !== undefined && summary.totalCredits !== undefined
      ? `${summary.approvedCredits}/${summary.totalCredits} créditos`
      : undefined,
    summary.average !== undefined
      ? `prom.${officialAverage === undefined ? ' calculado' : ''} ${summary.average.toFixed(2)}`
      : undefined
  ].filter(Boolean);

  const activeGroup = useMemo(
    () => semesters.find((item) => item.semester === activeSemester) ?? null,
    [activeSemester, semesters]
  );

  useLayoutEffect(() => {
    const view = viewRef.current;
    const header = headerRef.current;
    if (!view || !header) return;

    const updateOffset = () => {
      const height = Math.ceil(header.getBoundingClientRect().height || header.offsetHeight);
      if (height > 0) {
        view.style.setProperty('--siase-kardex-header-height', `${height}px`);
        view.ownerDocument.documentElement.style.scrollPaddingTop = `${height}px`;
        setHeaderHeight((prev) => (prev === height ? prev : height));
      }
    };
    updateOffset();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(updateOffset);
    observer.observe(header);
    return () => {
      observer.disconnect();
      view.ownerDocument.documentElement.style.scrollPaddingTop = '';
    };
  }, []);

  useEffect(() => {
    if (semesters.length === 0) return;

    const intersecting = new Set<number>();
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                const target = entry.target as HTMLElement;
                const semester = Number(target.dataset.semester);
                if (!Number.isFinite(semester)) continue;

                const rect = entry.boundingClientRect;
                const isCollapsedBelowHeader =
                  target.tagName === 'DETAILS' &&
                  !(target as HTMLDetailsElement).open &&
                  rect.height > 0 &&
                  rect.top >= headerHeight - 4;

                if (entry.isIntersecting && !isCollapsedBelowHeader) {
                  intersecting.add(semester);
                } else {
                  intersecting.delete(semester);
                }
              }

              const next = semesters.find((item) => intersecting.has(item.semester));
              if (next) {
                setActiveSemester(next.semester);
              }
            },
            {
              rootMargin: `-${headerHeight}px 0px -60% 0px`,
              threshold: [0, 0.1]
            }
          )
        : null;

    if (observer) {
      semesters.forEach(({ semester }) => {
        const node = sectionRefs.current.get(semester);
        if (node) observer.observe(node);
      });
    }

    const win = viewRef.current?.ownerDocument.defaultView;
    let frameId: number | undefined;
    const syncFromScroll = () => {
      frameId = undefined;
      const headerBottom = headerRef.current?.getBoundingClientRect().bottom || headerHeight;
      const measured = semesters
        .map((item) => {
          const el = sectionRefs.current.get(item.semester);
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          return rect.height > 0 ? { item, el, rect } : null;
        })
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

      if (measured.length === 0) return;

      let candidate: number | null = measured[0].item.needsAttention
        ? measured[0].item.semester
        : null;
      for (const { item, el, rect } of measured) {
        const isCollapsedBelowHeader =
          el.tagName === 'DETAILS' &&
          !(el as HTMLDetailsElement).open &&
          rect.top >= headerBottom - 4;
        if (!isCollapsedBelowHeader && rect.top <= headerBottom + 2) {
          candidate = item.semester;
        }
      }
      if (candidate !== null) {
        setActiveSemester((prev) => (prev === candidate ? prev : candidate));
      }
    };

    const onScroll = () => {
      if (frameId !== undefined || !win) return;
      frameId = win.requestAnimationFrame(syncFromScroll);
    };

    win?.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer?.disconnect();
      win?.removeEventListener('scroll', onScroll);
      if (frameId !== undefined) win?.cancelAnimationFrame(frameId);
    };
  }, [headerHeight, semesters]);

  useEffect(() => {
    if (!pickerOpen) return;
    const win = viewRef.current?.ownerDocument.defaultView ?? window;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPickerOpen(false);
        triggerRef.current?.focus();
      }
    };
    win.addEventListener('keydown', handleKeyDown);
    return () => win.removeEventListener('keydown', handleKeyDown);
  }, [pickerOpen]);

  const setSectionRef = (semester: number) => (node: HTMLElement | null) => {
    if (node) sectionRefs.current.set(semester, node);
    else sectionRefs.current.delete(semester);
  };

  const handleJumpToSemester = (group: SemesterGroup, index: number) => {
    setPickerOpen(false);
    setActiveSemester(group.semester);

    const node = sectionRefs.current.get(group.semester);
    if (!node) return;

    if (node.tagName === 'DETAILS') {
      (node as HTMLDetailsElement).open = true;
    }

    const scrollTarget =
      group.needsAttention && index > 0
        ? (node.querySelector<HTMLElement>('.siase-kardex-subjects') ?? node)
        : node;
    const win = viewRef.current?.ownerDocument.defaultView ?? window;
    const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scrollTarget.scrollIntoView?.({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start'
    });
  };

  const activeLabel = activeGroup
    ? `Semestre ${activeGroup.semester} · ${activeGroup.countsText}`
    : 'Kardex';

  return (
    <main ref={viewRef} className="siase-kardex" aria-label="Kardex">
      <header ref={headerRef} className="siase-kardex-header">
        {onBack && (
          <button
            type="button"
            className="siase-kardex-back"
            aria-label="Volver al inicio"
            onClick={onBack}
          >
            <ArrowLeft size={22} strokeWidth={1.85} aria-hidden="true" />
          </button>
        )}

        <div className="siase-kardex-header-body">
          {semesters.length > 0 ? (
            <button
              ref={triggerRef}
              type="button"
              className="siase-kardex-semester-trigger"
              aria-haspopup="dialog"
              aria-expanded={pickerOpen}
              aria-label={`${activeLabel}. Cambiar semestre`}
              onClick={() => setPickerOpen((open) => !open)}
            >
              <span className="siase-kardex-trigger-copy">
                <span className="siase-kardex-active-row">
                  <span
                    className="siase-kardex-active-line"
                    data-active-semester={activeGroup?.semester ?? ''}
                  >
                    {activeGroup ? (
                      <SemesterTitleInline
                        semester={activeGroup.semester}
                        countSegments={activeGroup.countSegments}
                        titleClassName="siase-kardex-active-title"
                        countsClassName="siase-kardex-active-counts"
                      />
                    ) : (
                      <strong className="siase-kardex-active-title">Kardex</strong>
                    )}
                  </span>
                  <ChevronDown
                    size={16}
                    strokeWidth={2}
                    className={`siase-kardex-trigger-chevron${pickerOpen ? ' is-open' : ''}`}
                    aria-hidden="true"
                  />
                </span>
                {metrics.length > 0 && (
                  <span className="siase-kardex-metrics">{metrics.join(' · ')}</span>
                )}
              </span>
            </button>
          ) : (
            <div className="siase-kardex-header-static">
              <h1 className="siase-kardex-header-title">Kardex</h1>
              {metrics.length > 0 && <p className="siase-kardex-metrics">{metrics.join(' · ')}</p>}
            </div>
          )}
        </div>
      </header>

      <div className="siase-kardex-list">
        {semesters.map((group, index) => {
          const { semester, rows, needsAttention, countSegments } = group;
          const isLeadOpenSection = index === 0 && needsAttention;
          const subjectList = (
            <ul className="siase-kardex-subjects">
              {rows.map((row) => (
                <SubjectRow key={row.subject.entry.id} {...row} />
              ))}
            </ul>
          );

          return needsAttention ? (
            <section
              key={semester}
              ref={setSectionRef(semester)}
              className="siase-kardex-section"
              data-semester={semester}
              data-active={activeSemester === semester ? 'true' : undefined}
            >
              <h2
                className={
                  isLeadOpenSection
                    ? 'siase-kardex-semester-heading siase-kardex-sr-only'
                    : 'siase-kardex-semester-heading'
                }
              >
                <SemesterTitleInline
                  semester={semester}
                  countSegments={countSegments}
                  titleClassName="siase-kardex-nowrap"
                  countsClassName="siase-kardex-semester-counts"
                />
              </h2>
              {subjectList}
            </section>
          ) : (
            <details
              key={semester}
              ref={setSectionRef(semester)}
              className="siase-kardex-semester"
              data-semester={semester}
              data-active={activeSemester === semester ? 'true' : undefined}
            >
              <summary className="siase-kardex-semester-heading">
                <h2>
                  <span className="siase-kardex-semester-title">
                    <SemesterTitleInline
                      semester={semester}
                      countSegments={countSegments}
                      titleClassName="siase-kardex-nowrap"
                      countsClassName="siase-kardex-semester-counts"
                    />
                  </span>
                  <span className="siase-kardex-chevron" aria-hidden="true" />
                </h2>
              </summary>
              {subjectList}
            </details>
          );
        })}

        {semesters.length === 0 && (
          <p className="siase-kardex-empty">No hay materias registradas.</p>
        )}
        {onPrint && (
          <button type="button" className="siase-kardex-print" onClick={onPrint}>
            Imprimir
          </button>
        )}
      </div>

      {pickerOpen && semesters.length > 0 && (
        <div
          className="siase-kardex-sheet-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setPickerOpen(false);
              triggerRef.current?.focus();
            }
          }}
        >
          <div
            className="siase-kardex-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Ir a semestre"
          >
            <div className="siase-kardex-sheet-header">
              <span className="siase-kardex-sheet-title">Ir a semestre</span>
              <button
                type="button"
                className="siase-kardex-sheet-close"
                aria-label="Cerrar selector de semestre"
                onClick={() => {
                  setPickerOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <X size={20} strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>
            <ul className="siase-kardex-sheet-list">
              {semesters.map((group, index) => {
                const isSelected = activeSemester === group.semester;
                return (
                  <li key={group.semester}>
                    <button
                      type="button"
                      className={`siase-kardex-sheet-item${isSelected ? ' is-active' : ''}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => handleJumpToSemester(group, index)}
                    >
                      <span className="siase-kardex-sheet-item-text">
                        <SemesterTitleInline
                          semester={group.semester}
                          countSegments={group.countSegments}
                          titleClassName="siase-kardex-nowrap"
                          countsClassName="siase-kardex-semester-counts"
                        />
                      </span>
                      {isSelected && (
                        <Check
                          size={18}
                          strokeWidth={2}
                          className="siase-kardex-sheet-check"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </main>
  );
}
