import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enhanceKardexPage } from '@/content/pages/kardex-page';
import { parseKardexRecord } from '@/utils/parser/kardex';
import fixture from './fixtures/kardex-mobile.html?raw';
import expired from './fixtures/session-expired.html?raw';

function mountFixture(html = fixture) {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...parsed.body.children);
  document.body.className = '';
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
    shadow.querySelector('button')?.click();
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
});
