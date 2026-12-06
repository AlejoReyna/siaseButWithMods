import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'react-dom';
import { enhanceKardexPage, navigateBackToHome } from '@/content/pages/kardex-page';
import {
  cloakDocumentIfEnabled,
  READY_ATTR,
  syncEnhancementsHint,
  syncThemeHint
} from '@/utils/cloak';
import { formatSubjectTitle } from '@/utils/format-subject-title';
import { parseKardexRecord } from '@/utils/parser/kardex';
import fixture from './fixtures/kardex-mobile.html?raw';
import expired from './fixtures/session-expired.html?raw';

function mountFixture(html = fixture) {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...parsed.body.childNodes);
  document.body.className = '';
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute(READY_ATTR);
  delete document.documentElement.dataset.siaseHomeUrl;
}

function mobileView() {
  const host = document.querySelector<HTMLElement>('#siase-kardex-root')!;
  return { host, shadow: host.shadowRoot! };
}

describe('Mobile Kardex', () => {
  const set = vi.fn().mockResolvedValue(undefined);
  const addListener = vi.fn();
  const sendMessage = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('chrome', {
      storage: {
        local: { get: vi.fn().mockResolvedValue({ threadsThemePreference: 'dark' }), set },
        onChanged: { addListener }
      },
      runtime: { sendMessage }
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('opens attention groups in descending order and keeps approved groups collapsed', async () => {
    mountFixture();
    await enhanceKardexPage(document);
    const { shadow } = mobileView();
    const headings = Array.from(shadow.querySelectorAll('h2'), (heading) => heading.textContent);

    expect(headings).toEqual([
      'Semestre 10 · 1 reprobada · 2 pendientes',
      'Semestre 9 · 1 aprobada',
      'Semestre 6 · 1 aprobada',
      'Semestre 2 · 2 aprobadas',
      'Semestre 1 · 1 aprobada'
    ]);
    expect(shadow.querySelector('section')?.querySelectorAll('.siase-kardex-subject')).toHaveLength(
      18
    );
    const closed = shadow.querySelector<HTMLDetailsElement>('details.siase-kardex-semester')!;
    expect(closed.open).toBe(false);
    closed.querySelector('summary')?.click();
    expect(closed.open).toBe(true);
    expect(shadow.querySelector('.siase-kardex-metrics')?.textContent).toBe(
      '165/220 créditos · prom. 81.67'
    );
  });

  it('displays the passing attempt, zero, pending codes and repeated subjects', async () => {
    mountFixture();
    await enhanceKardexPage(document);
    const { shadow } = mobileView();
    const rows = Array.from(shadow.querySelectorAll<HTMLLIElement>('.siase-kardex-subject'));
    const [first, failed, blank, , code, repeated] = rows;

    expect(first.querySelector('.siase-kardex-subject-name')?.textContent).toBe(
      'Diseño de sistemas distribuidos para infraestructuras experimentales'
    );
    expect(first.querySelector('.siase-kardex-subject-score')?.textContent).toBe('84');
    expect(first.querySelector('.siase-kardex-subject-status')?.textContent).toBe(
      'Aprobada · 2.ª oportunidad'
    );
    expect(failed.querySelector('.siase-kardex-subject-score')?.textContent).toBe('0');
    expect(failed.querySelector('.siase-kardex-subject-status')?.textContent).toContain(
      'Reprobada'
    );
    expect(blank.querySelector('.siase-kardex-subject-status')?.textContent).toContain(
      'Sin calificación'
    );
    expect(code.querySelector('.siase-kardex-subject-score')?.textContent).toBe('NC');
    expect(code.querySelector('.siase-kardex-subject-status')?.textContent).toContain('Pendiente');
    expect(repeated.querySelector('.siase-kardex-subject-score')?.textContent).toBe('87');

    const details = first.querySelector('details')!;
    details.querySelector('summary')?.click();
    expect(details.open).toBe(true);
    expect(
      Array.from(details.querySelectorAll('.siase-kardex-opportunity'), (item) => item.textContent)
    ).toEqual(['1ª58', '2ª84', '3ª95', '4ª—', '5ª—', '6ª—']);
    expect(details.querySelector('.siase-kardex-subject-meta')?.textContent).toBe(
      'Clave F301 · Modalidad 2 · Lab. 92'
    );
  });

  it('uses the native form and print control and keeps new detail out of storage', async () => {
    mountFixture();
    const form = document.forms.namedItem('mi_forma')!;
    const table = form.querySelector('#kdx > table')!;
    const nativePrint = form.querySelector<HTMLInputElement>('#btnImp input')!;
    const clicked = vi.fn();
    nativePrint.addEventListener('click', clicked);

    await enhanceKardexPage(document);
    await enhanceKardexPage(document);
    const { host, shadow } = mobileView();

    expect(document.querySelectorAll('#siase-kardex-root')).toHaveLength(1);
    expect(host.closest('form')).toBeNull();
    expect(document.forms.namedItem('mi_forma')).toBe(form);
    expect(form.method).toBe('post');
    expect(form.target).toBe('center');
    expect(form.getAttribute('action')).toBe('/cgi-bin/wspd_cgi.sh/control.p');
    expect(form.querySelector('input[name="HTMLTrund"]')).not.toBeNull();
    expect(form.querySelector('.siase-v2-kardex-table')).toBe(table);
    shadow.querySelector<HTMLButtonElement>('.siase-kardex-print')?.click();
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(nativePrint.getAttribute('onclick')).toBe('imprimir()');

    expect(set.mock.calls[0][0].kardexSnapshot.entries[2]).toMatchObject({
      score: 84,
      passed: true
    });
    expect(set.mock.calls[0][0].kardexSnapshot.entries[2]).not.toHaveProperty('opportunities');
    expect(host.dataset.theme).toBe('dark');
    const listener = addListener.mock.calls[0][0];
    listener({ threadsThemePreference: { newValue: 'light' } }, 'local');
    expect(host.dataset.theme).toBe('light');
    listener({ threadsThemePreference: { newValue: 'auto' } }, 'local');
    expect(host.hasAttribute('data-theme')).toBe(false);
  });

  it.each([expired, '<div id="kdx"><table><tr><td>Otra tabla</td></tr></table></div>'])(
    'leaves an unrecognized document on the native path',
    async (html) => {
      mountFixture(html);
      const original = document.body.innerHTML;
      await enhanceKardexPage(document);
      expect(document.body.innerHTML).toBe(original);
      expect(document.body.className).toBe('');
      expect(set).not.toHaveBeenCalled();
    }
  );

  it('shows a readable empty view when the header exists without subjects', async () => {
    mountFixture();
    const table = document.querySelector<HTMLTableElement>('#kdx > table')!;
    Array.from(table.rows)
      .slice(1)
      .forEach((row) => row.remove());
    await enhanceKardexPage(document);
    expect(mobileView().shadow.querySelector('.siase-kardex-empty')?.textContent).toBe(
      'No hay materias registradas.'
    );
  });

  it('keeps the detailed data in the record and emits no console output', () => {
    const log = vi.spyOn(console, 'log');
    const error = vi.spyOn(console, 'error');
    try {
      const record = parseKardexRecord(new DOMParser().parseFromString(fixture, 'text/html'));
      expect(record.subjects[2]).toMatchObject({
        modality: '2',
        opportunities: [
          { number: 1, kind: 'score', value: 58 },
          { number: 2, kind: 'score', value: 84 },
          { number: 3, kind: 'score', value: 95 },
          { number: 4, kind: 'empty' },
          { number: 5, kind: 'empty' },
          { number: 6, kind: 'empty' }
        ]
      });
      expect(record.summary.entries[2].score).toBe(84);
      expect(record.officialAverage).toBe(81.67);
      expect(log).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });

  it('tracks the active semester via IntersectionObserver, avoids visual duplication, and jumps via the sheet', async () => {
    let observerCallback: IntersectionObserverCallback | undefined;
    const observed: Element[] = [];
    const disconnect = vi.fn();

    class MockIntersectionObserver {
      constructor(callback: IntersectionObserverCallback) {
        observerCallback = callback;
      }
      observe(element: Element) {
        observed.push(element);
      }
      unobserve() {}
      disconnect() {
        disconnect();
      }
      takeRecords() {
        return [];
      }
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [];
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    mountFixture();
    await enhanceKardexPage(document);
    const { shadow } = mobileView();

    const activeLine = shadow.querySelector<HTMLElement>('.siase-kardex-active-line')!;
    expect(activeLine.textContent).toBe('Semestre 10 · 1 reprobada · 2 pendientes');
    expect(activeLine.dataset.activeSemester).toBe('10');

    // Lead open section heading stays in DOM for semantics but is visually hidden to avoid duplication
    const firstHeading = shadow.querySelector('section[data-semester="10"] > h2')!;
    expect(firstHeading.classList.contains('siase-kardex-sr-only')).toBe(true);
    expect(observed.map((el) => (el as HTMLElement).dataset.semester)).toEqual([
      '10',
      '9',
      '6',
      '2',
      '1'
    ]);

    const sem10 = shadow.querySelector<HTMLElement>('[data-semester="10"]')!;
    const sem6 = shadow.querySelector<HTMLDetailsElement>('[data-semester="6"]')!;
    const rect = new DOMRect();
    flushSync(() => {
      observerCallback?.(
        [
          {
            target: sem10,
            isIntersecting: false,
            boundingClientRect: rect,
            intersectionRatio: 0,
            intersectionRect: rect,
            rootBounds: null,
            time: 1
          },
          {
            target: sem6,
            isIntersecting: true,
            boundingClientRect: rect,
            intersectionRatio: 0.5,
            intersectionRect: rect,
            rootBounds: null,
            time: 1
          }
        ],
        {} as IntersectionObserver
      );
    });

    expect(activeLine.textContent).toBe('Semestre 6 · 1 aprobada');
    expect(activeLine.dataset.activeSemester).toBe('6');

    // Open quick semester jumper sheet and jump to a collapsed semester (Semestre 2)
    const trigger = shadow.querySelector<HTMLButtonElement>('.siase-kardex-semester-trigger')!;
    const sem2 = shadow.querySelector<HTMLDetailsElement>('[data-semester="2"]')!;
    const scrollIntoView = vi.fn();
    sem2.scrollIntoView = scrollIntoView;
    expect(sem2.open).toBe(false);

    flushSync(() => trigger.click());
    const sheet = shadow.querySelector('[role="dialog"][aria-label="Ir a semestre"]');
    expect(sheet).not.toBeNull();

    const jumpToSem2 = Array.from(
      shadow.querySelectorAll<HTMLButtonElement>('.siase-kardex-sheet-item')
    ).find((button) => button.textContent?.includes('Semestre 2'))!;
    flushSync(() => jumpToSem2.click());

    expect(shadow.querySelector('[role="dialog"]')).toBeNull();
    expect(sem2.open).toBe(true);
    expect(activeLine.textContent).toBe('Semestre 2 · 2 aprobadas');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('renders an accessible back button that navigates the center frame back to Inicio', async () => {
    mountFixture();
    await enhanceKardexPage(document);
    const { shadow } = mobileView();

    const backButton = shadow.querySelector<HTMLButtonElement>('.siase-kardex-back');
    expect(backButton).not.toBeNull();
    expect(backButton?.getAttribute('aria-label')).toBe('Volver al inicio');

    // Simulate frameset root with saved maincenter URL and frame[name="center"]
    const centerFrame = document.createElement('frame');
    centerFrame.setAttribute('name', 'center');
    const mockRootDoc = {
      documentElement: {
        dataset: {
          siaseHomeUrl: 'https://deimos.dgi.uanl.mx/cgi-bin/wspd_cgi.sh/maincenter.htm?s=ficticio'
        }
      },
      querySelector: vi.fn((selector: string) =>
        selector === 'frame[name="center"]' ? centerFrame : null
      )
    };
    const mockFrameDoc = {
      URL: 'https://deimos.dgi.uanl.mx/cgi-bin/wspd_cgi.sh/econkdx01.htm',
      referrer: '',
      defaultView: {
        top: { document: mockRootDoc, location: { reload: vi.fn() } },
        history: { length: 1, back: vi.fn() },
        location: { assign: vi.fn() }
      }
    } as unknown as Document;

    expect(navigateBackToHome(mockFrameDoc)).toBe(true);
    expect(centerFrame.getAttribute('src')).toBe(
      'https://deimos.dgi.uanl.mx/cgi-bin/wspd_cgi.sh/maincenter.htm?s=ficticio'
    );

    // Fallback inside frameset when siaseHomeUrl was not captured yet
    const reload = vi.fn();
    const fallbackFrameDoc = {
      URL: 'https://deimos.dgi.uanl.mx/cgi-bin/wspd_cgi.sh/econkdx01.htm',
      referrer: '',
      defaultView: {
        top: {
          document: { documentElement: { dataset: {} }, querySelector: () => null },
          location: { reload }
        },
        history: { length: 1, back: vi.fn() },
        location: { assign: vi.fn() }
      }
    } as unknown as Document;

    expect(navigateBackToHome(fallbackFrameDoc)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('hides stray native body nodes and loose "." text only in mobile CSS without deleting them from the DOM', async () => {
    const withStrayNodes = fixture.replace(
      '<body>',
      '<body>.<br id="stray-br" /><p id="stray-dot">.</p>'
    );
    mountFixture(withStrayNodes);

    await enhanceKardexPage(document);
    const { host } = mobileView();

    // Shadow host is prepended as first child of body so nothing precedes it visually
    expect(document.body.firstElementChild).toBe(host);
    expect(document.body.classList.contains('siase-v2-kardex-mobile-ready')).toBe(true);

    // Loose "." text node is wrapped in-place (not removed) and marked for mobile-only hiding
    const wrappedText = document.querySelector<HTMLElement>(
      '[data-siase-kardex-native-text="true"]'
    );
    expect(wrappedText).not.toBeNull();
    expect(wrappedText?.textContent).toBe('.');
    expect(wrappedText?.classList.contains('siase-v2-kardex-native')).toBe(true);

    // Sibling native elements remain in the DOM for native print and are marked for mobile hiding
    const strayBr = document.getElementById('stray-br');
    const strayDot = document.getElementById('stray-dot');
    const form = document.forms.namedItem('mi_forma');
    expect(strayBr?.classList.contains('siase-v2-kardex-native')).toBe(true);
    expect(strayDot?.classList.contains('siase-v2-kardex-native')).toBe(true);
    expect(form?.classList.contains('siase-v2-kardex-native')).toBe(true);
    expect(document.getElementById('noof')).not.toBeNull();
  });

  it('formats ALL-CAPS subject names to Spanish title case preserving accents and acronyms without mutating parsed data', async () => {
    expect(formatSubjectTitle('SERVICIO SOCIAL')).toBe('Servicio Social');
    expect(formatSubjectTitle('OPTATIVA ACFP')).toBe('Optativa ACFP');
    expect(formatSubjectTitle('ING III')).toBe('ING III');
    expect(formatSubjectTitle('PROGRAMACIÓN ORIENTADA A OBJETOS')).toBe(
      'Programación Orientada a Objetos'
    );
    expect(formatSubjectTitle('ÁLGEBRA LINEAL Y GEOMETRÍA ANALÍTICA')).toBe(
      'Álgebra Lineal y Geometría Analítica'
    );
    expect(formatSubjectTitle('PROTOCOLOS TCP/IP Y BASES DE DATOS SQL')).toBe(
      'Protocolos TCP/IP y Bases de Datos SQL'
    );
    expect(formatSubjectTitle('TÓPICOS SELECTOS DE IA (UI/UX)')).toBe(
      'Tópicos Selectos de IA (UI/UX)'
    );
    expect(formatSubjectTitle('TEMAS SEL. DE SISTEMAS INTELIGENTES')).toBe(
      'Temas Sel. de Sistemas Inteligentes'
    );
    expect(formatSubjectTitle('Diseño de sistemas distribuidos')).toBe(
      'Diseño de sistemas distribuidos'
    );

    const upperFixture = fixture
      .replace('Seminario de proyectos', 'SERVICIO SOCIAL')
      .replace('Análisis estadístico', 'OPTATIVA ACFP')
      .replace('Teoría de la computación', 'ING III');
    mountFixture(upperFixture);
    await enhanceKardexPage(document);
    const { shadow } = mobileView();

    const names = Array.from(
      shadow.querySelectorAll('.siase-kardex-subject-name'),
      (node) => node.textContent
    );
    expect(names).toContain('Servicio Social');
    expect(names).toContain('Optativa ACFP');
    expect(names).toContain('ING III');

    // Stored parsed snapshot keeps raw SIASE strings unmodified
    const storedSubjects = set.mock.calls[0][0].kardexSnapshot.entries.map(
      (entry: { subject: string }) => entry.subject
    );
    expect(storedSubjects).toContain('SERVICIO SOCIAL');
    expect(storedSubjects).toContain('OPTATIVA ACFP');
    expect(storedSubjects).toContain('ING III');
  });

  it('cloaks before enhancement and reveals the document immediately once mounted or when disabled', async () => {
    syncEnhancementsHint(true, document);
    syncThemeHint('dark', document);
    mountFixture();

    expect(cloakDocumentIfEnabled(document)).toBe(true);
    expect(document.documentElement.hasAttribute(READY_ATTR)).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('dark');

    await enhanceKardexPage(document);
    expect(document.documentElement.getAttribute(READY_ATTR)).toBe('true');

    // When enhancements are disabled, anti-FOUC reveals immediately instead of cloaking
    document.documentElement.removeAttribute(READY_ATTR);
    syncEnhancementsHint(false, document);
    expect(cloakDocumentIfEnabled(document)).toBe(false);
    expect(document.documentElement.getAttribute(READY_ATTR)).toBe('true');

    // Reset hints for subsequent tests
    syncEnhancementsHint(true, document);
    syncThemeHint('auto', document);
  });
});
