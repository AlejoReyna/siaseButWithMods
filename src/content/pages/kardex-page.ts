import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { KardexMobileView } from '@/components/kardex/KardexMobileView';
import { createShadowRootHost } from '@/shadow-dom/create-shadow-root';
import { adoptShadowStyles } from '@/shadow-dom/styles';
import type { KardexRecord, KardexSummary } from '@/types/kardex';
import { findKardexTable, isKardexHeaderRow, parseKardexRecord } from '@/utils/parser/kardex';
import { parseStudentInfo } from '@/utils/parser/student';
import { revealDocument, syncThemeHint } from '@/utils/cloak';
import { getStorageValue, setStorageValue } from '@/utils/storage';
import { delegateNativeAction } from '@/utils/threads-adapter';
import tokensCss from '../styles/threads-tokens.css?inline';
import mobileCss from '../styles/kardex-mobile.css?inline';

const OPPORTUNITY_START_INDEX = 4;
const OPPORTUNITY_END_INDEX = 9;
const MOBILE_HOST_ID = 'siase-kardex-root';
const PRINT_CONTROL = '#btnImp input[type="button"][value="Imprimir"]';
const MAIN_CENTER_PATH = '/cgi-bin/wspd_cgi.sh/maincenter.htm';

function ensureTableShell(table: HTMLTableElement): HTMLElement {
  const parent = table.parentElement;
  if (parent?.classList.contains('siase-v2-kardex-table-shell')) return parent;

  const shell = table.ownerDocument.createElement('div');
  shell.className = 'siase-v2-kardex-table-shell';
  table.before(shell);
  shell.append(table);
  return shell;
}

function ensureKardexLayout(record: HTMLElement): void {
  if (record.querySelector('[data-siase-v2-kardex-layout]')) return;

  const summary = record.querySelector<HTMLElement>('[data-siase-v2-kardex-summary]');
  const tableShell = record.querySelector<HTMLElement>('.siase-v2-kardex-table-shell');
  if (!summary || !tableShell) return;

  const layout = record.ownerDocument.createElement('div');
  layout.className = 'siase-v2-kardex-layout';
  layout.dataset.siaseV2KardexLayout = 'true';

  const main = record.ownerDocument.createElement('div');
  main.className = 'siase-v2-kardex-main';

  const anchor =
    summary.compareDocumentPosition(tableShell) & Node.DOCUMENT_POSITION_FOLLOWING
      ? summary
      : tableShell;
  record.insertBefore(layout, anchor);

  main.append(tableShell);
  summary.classList.add('siase-v2-kardex-sidebar');
  layout.append(main, summary);
}

function appendStudentFields(
  frameDocument: Document,
  host: HTMLElement,
  summary: KardexSummary
): void {
  const student = parseStudentInfo(frameDocument);
  const list = frameDocument.createElement('dl');
  list.className = 'siase-v2-kardex-student__fields';

  const fields: Array<[string, string]> = [
    ['Alumno', student.name || 'No disponible'],
    ['Carrera', student.program || 'No disponible'],
    ['Plan de estudio', student.plan || summary.planName || 'No disponible']
  ];

  fields.forEach(([label, value]) => {
    const row = frameDocument.createElement('div');
    const term = frameDocument.createElement('dt');
    term.textContent = label;
    const detail = frameDocument.createElement('dd');
    detail.textContent = value;
    row.append(term, detail);
    list.append(row);
  });

  host.append(list);
}

function decorateScores(table: HTMLTableElement): void {
  Array.from(table.rows).forEach((row) => {
    if (isKardexHeaderRow(row)) {
      row.classList.add('siase-v2-kardex-table__header');
      return;
    }
    const cells = Array.from(row.cells);
    if (!/^\d+$/.test(cells[0]?.textContent?.trim() ?? '')) return;
    row.classList.add('siase-v2-kardex-table__subject');

    cells.slice(OPPORTUNITY_START_INDEX, OPPORTUNITY_END_INDEX + 1).forEach((cell) => {
      const value = cell.textContent?.trim() ?? '';
      const score = Number(value);
      cell.classList.remove(
        'siase-v2-score--passed',
        'siase-v2-score--failed',
        'siase-v2-score--pending'
      );
      if (value && Number.isFinite(score)) {
        cell.classList.add(score >= 70 ? 'siase-v2-score--passed' : 'siase-v2-score--failed');
      } else if (/^(np|nc|sd)$/i.test(value)) {
        cell.classList.add('siase-v2-score--pending');
      }
    });
  });
}

function addSummary(
  frameDocument: Document,
  tableShell: HTMLElement,
  summary: KardexSummary
): void {
  const existing = frameDocument.querySelector<HTMLElement>('[data-siase-v2-kardex-summary]');
  if (existing) return;

  const passedSubjects = summary.entries.filter((entry) => entry.passed).length;
  const progress =
    summary.progressPercent === undefined
      ? undefined
      : Math.min(100, Math.max(0, summary.progressPercent));
  const hasCreditTotals =
    summary.approvedCredits !== undefined && summary.totalCredits !== undefined;
  const section = frameDocument.createElement('section');
  section.className = 'siase-v2-kardex-summary';
  section.dataset.siaseV2KardexSummary = 'true';
  section.setAttribute('aria-label', 'Resumen de Kardex');

  const studentCard = frameDocument.createElement('article');
  studentCard.className = 'siase-v2-kardex-student';
  const studentEyebrow = frameDocument.createElement('p');
  studentEyebrow.className = 'siase-v2-eyebrow';
  studentEyebrow.textContent = 'Información del alumno';
  const studentTitle = frameDocument.createElement('h2');
  studentTitle.textContent = 'Datos académicos';
  studentCard.append(studentEyebrow, studentTitle);
  appendStudentFields(frameDocument, studentCard, summary);
  frameDocument.getElementById('noof')?.classList.add('siase-v2-kardex-native-header--relocated');

  const header = frameDocument.createElement('header');
  const copy = frameDocument.createElement('div');
  const eyebrow = frameDocument.createElement('p');
  eyebrow.className = 'siase-v2-eyebrow';
  eyebrow.textContent = 'Historial académico';
  const title = frameDocument.createElement('h1');
  title.textContent = 'Kardex';
  const description = frameDocument.createElement('p');
  description.textContent = 'Consulta tus materias, oportunidades y avance del plan de estudios.';
  copy.append(eyebrow, title, description);

  const progressBlock = frameDocument.createElement('div');
  progressBlock.className = 'siase-v2-kardex-summary__progress';
  const progressLabel = frameDocument.createElement('span');
  progressLabel.textContent = hasCreditTotals
    ? `${summary.approvedCredits} de ${summary.totalCredits} créditos`
    : 'Progreso por sincronizar';
  const track = frameDocument.createElement('div');
  track.className = 'siase-v2-kardex-progress';
  if (hasCreditTotals) {
    track.setAttribute('role', 'progressbar');
    track.setAttribute(
      'aria-label',
      `Avance de créditos: ${summary.approvedCredits} de ${summary.totalCredits}`
    );
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(summary.totalCredits));
    track.setAttribute('aria-valuenow', String(summary.approvedCredits));
  }
  const fill = frameDocument.createElement('span');
  fill.style.width = progress === undefined ? '0%' : `${progress}%`;
  track.append(fill);
  progressBlock.append(progressLabel, track);
  header.append(copy, progressBlock);

  const metrics = frameDocument.createElement('dl');
  metrics.className = 'siase-v2-kardex-metrics';
  const values = [
    [
      'Créditos aprobados',
      hasCreditTotals ? `${summary.approvedCredits} / ${summary.totalCredits}` : 'No disponible'
    ],
    ['Materias aprobadas', String(passedSubjects)],
    ['Promedio', summary.average === undefined ? 'No disponible' : summary.average.toFixed(2)]
  ];
  values.forEach(([label, value]) => {
    const metric = frameDocument.createElement('div');
    const term = frameDocument.createElement('dt');
    term.textContent = label;
    const detail = frameDocument.createElement('dd');
    detail.textContent = value;
    metric.append(term, detail);
    metrics.append(metric);
  });

  const statsCard = frameDocument.createElement('div');
  statsCard.className = 'siase-v2-kardex-stats';
  statsCard.append(header, metrics);
  section.append(studentCard, statsCard);
  tableShell.before(section);
}

export function enhanceKardexPresentation(
  frameDocument: Document,
  summary?: KardexSummary,
  record = frameDocument.getElementById('kdx'),
  table = record ? findKardexTable(record) : undefined
): boolean {
  const body = frameDocument.body;
  if (!body || !record || !table) return false;

  body.classList.add('siase-v2-kardex-page');
  frameDocument
    .querySelector<HTMLFormElement>('form[name="mi_forma"]')
    ?.classList.add('siase-v2-kardex-form');
  record.classList.add('siase-v2-kardex-record');
  frameDocument.getElementById('noof')?.classList.add('siase-v2-kardex-native-header');
  frameDocument.getElementById('btnImp')?.classList.add('siase-v2-kardex-print-action');
  frameDocument
    .querySelector<HTMLInputElement>(PRINT_CONTROL)
    ?.classList.add('siase-v2-kardex-print');

  table.classList.add('siase-v2-kardex-table');
  table.setAttribute('aria-label', 'Materias y oportunidades del Kardex');
  const shell = ensureTableShell(table);
  decorateScores(table);
  if (summary) addSummary(frameDocument, shell, summary);
  ensureKardexLayout(record);
  return true;
}

function ensureViewportMeta(frameDocument: Document): void {
  const head = frameDocument.head;
  if (!head) return;
  let meta = head.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) {
    meta = frameDocument.createElement('meta');
    meta.name = 'viewport';
    head.append(meta);
  }
  const content = meta.getAttribute('content') ?? '';
  if (!content.includes('viewport-fit=cover')) {
    meta.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
  }
}

function registerMobileFont(frameDocument: Document): void {
  const FontFace = frameDocument.defaultView?.FontFace;
  if (!FontFace || !frameDocument.fonts || typeof chrome === 'undefined' || !chrome.runtime?.getURL)
    return;

  const url = chrome.runtime.getURL('fonts/plus-jakarta-sans-latin.woff2');
  frameDocument.fonts.add(
    new FontFace('Plus Jakarta Sans', `url("${url}") format("woff2")`, {
      weight: '200 800',
      display: 'swap'
    })
  );
}

async function applyMobileTheme(frameDocument: Document, host: HTMLElement): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

  const apply = (theme: unknown) => {
    syncThemeHint(theme, frameDocument);
    if (theme === 'light' || theme === 'dark') {
      host.dataset.theme = theme;
      frameDocument.documentElement.dataset.theme = theme;
    } else {
      delete host.dataset.theme;
      delete frameDocument.documentElement.dataset.theme;
    }
  };

  apply(await getStorageValue('threadsThemePreference').catch(() => undefined));
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.threadsThemePreference) {
      apply(changes.threadsThemePreference.newValue);
    }
  });
}

function isSameOriginMainCenter(urlValue: string, baseUrl: string): boolean {
  try {
    const candidate = new URL(urlValue, baseUrl);
    const current = new URL(baseUrl);
    return (
      candidate.origin === current.origin &&
      candidate.pathname.toLocaleLowerCase().includes('maincenter.htm')
    );
  } catch {
    return false;
  }
}

function resolveHomeUrl(frameDocument: Document): string | null {
  const baseUrl = frameDocument.URL || 'https://deimos.dgi.uanl.mx/';
  try {
    const rootDocument = frameDocument.defaultView?.top?.document;
    const saved = rootDocument?.documentElement.dataset.siaseHomeUrl;
    if (saved && isSameOriginMainCenter(saved, baseUrl)) {
      return saved;
    }
    const centerFrame = rootDocument?.querySelector<HTMLFrameElement>('frame[name="center"]');
    const centerSrc = centerFrame?.getAttribute('src') ?? '';
    if (centerSrc && isSameOriginMainCenter(centerSrc, baseUrl)) {
      return new URL(centerSrc, baseUrl).href;
    }
  } catch {
    // Ignore cross-origin top frame access errors.
  }

  if (frameDocument.referrer && isSameOriginMainCenter(frameDocument.referrer, baseUrl)) {
    return frameDocument.referrer;
  }

  return null;
}

export function navigateBackToHome(frameDocument: Document): boolean {
  const homeUrl = resolveHomeUrl(frameDocument);
  if (homeUrl) {
    return delegateNativeAction({ href: homeUrl, target: 'center' }, frameDocument);
  }

  const frameWindow = frameDocument.defaultView;
  try {
    if (frameWindow?.top && frameWindow.top !== frameWindow) {
      frameWindow.top.location.reload();
      return true;
    }
  } catch {
    // Fallback when top frame cannot be reloaded directly.
  }

  if (frameWindow && frameWindow.history.length > 1) {
    frameWindow.history.back();
    return true;
  }

  try {
    const fallbackUrl = new URL(
      MAIN_CENTER_PATH,
      frameDocument.URL || 'https://deimos.dgi.uanl.mx/'
    ).href;
    return delegateNativeAction({ href: fallbackUrl, target: 'center' }, frameDocument);
  } catch {
    return false;
  }
}

function markNativeBodyNodes(frameDocument: Document, host: HTMLElement): void {
  const nodes = Array.from(frameDocument.body.childNodes);
  nodes.forEach((node) => {
    if (node === host) return;

    if (node.nodeType === Node.ELEMENT_NODE) {
      const element = node as Element;
      if (['SCRIPT', 'STYLE', 'LINK'].includes(element.tagName)) return;
      element.classList.add('siase-v2-kardex-native');
      return;
    }

    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const wrapper = frameDocument.createElement('span');
      wrapper.className = 'siase-v2-kardex-native siase-v2-kardex-native-text';
      wrapper.dataset.siaseKardexNativeText = 'true';
      node.parentNode?.insertBefore(wrapper, node);
      wrapper.appendChild(node);
    }
  });
}

export async function mountMobileKardex(
  frameDocument: Document,
  nativeRecord: HTMLElement,
  record: KardexRecord
): Promise<void> {
  if (frameDocument.getElementById(MOBILE_HOST_ID)) return;

  ensureViewportMeta(frameDocument);
  const shadow = createShadowRootHost({ id: MOBILE_HOST_ID, document: frameDocument });
  const host = shadow.host as HTMLElement;
  frameDocument.body.prepend(host);
  const mount = frameDocument.createElement('div');
  const print = nativeRecord.querySelector<HTMLInputElement>(PRINT_CONTROL);

  adoptShadowStyles(shadow, `${tokensCss}\n${mobileCss}`);
  shadow.append(mount);
  registerMobileFont(frameDocument);
  await applyMobileTheme(frameDocument, host);

  const root = createRoot(mount);
  flushSync(() =>
    root.render(
      createElement(KardexMobileView, {
        record,
        onPrint: print ? () => print.click() : undefined,
        onBack: () => navigateBackToHome(frameDocument)
      })
    )
  );

  (nativeRecord.closest('form') ?? nativeRecord).classList.add('siase-v2-kardex-native');
  markNativeBodyNodes(frameDocument, host);
  frameDocument.body.classList.add('siase-v2-kardex-mobile-ready');
}

export async function enhanceKardexPage(frameDocument: Document): Promise<void> {
  try {
    const nativeRecord = frameDocument.getElementById('kdx');
    const table = nativeRecord && findKardexTable(nativeRecord);
    if (!nativeRecord || !table) return;

    const record = parseKardexRecord(frameDocument, table);
    const { summary } = record;
    frameDocument.body.classList.add('siase-plus-kardex-page', 'siase-v2-center');
    enhanceKardexPresentation(frameDocument, summary, nativeRecord, table);
    await mountMobileKardex(frameDocument, nativeRecord, record);
    revealDocument(frameDocument);
    await setStorageValue('kardexSnapshot', summary);
    // Fire-and-forget — igual que grades-page.ts con REFRESH_GRADES
    void chrome.runtime.sendMessage({ type: 'REFRESH_KARDEX', summary });
  } finally {
    revealDocument(frameDocument);
  }
}
