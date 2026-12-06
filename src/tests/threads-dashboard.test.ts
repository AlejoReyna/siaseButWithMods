import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { SiaseThreadsApp } from '@/components/threads/SiaseThreadsApp';
import { initializeCenterGameUi } from '@/content/center-ui';
import type { DashboardSnapshotData } from '@/utils/threads-adapter';

function makeSampleData(sourceAnchor?: HTMLAnchorElement): DashboardSnapshotData {
  return {
    studentInfo: {
      name: 'MARÍA FERNANDA LÓPEZ GARZA',
      matricula: '1987654',
      program: 'INGENIERÍA EN TECNOLOGÍA DE SOFTWARE',
      institution: 'FACULTAD DE INGENIERÍA MECÁNICA Y ELÉCTRICA'
    },
    studentStatus: {
      label: 'Inscrito',
      rawText: 'Inscrito',
      updatedAt: '2026-08-15T10:00:00.000Z'
    },
    menuItems: [
      {
        id: 'm1',
        label: 'Horario',
        href: '/cgi-bin/wspd_cgi.sh/echalm01.htm',
        target: 'center',
        category: 'schedule',
        pinned: false
      },
      {
        id: 'm2',
        label: 'Kardex',
        href: '/cgi-bin/wspd_cgi.sh/econkdx01.htm',
        target: 'center',
        category: 'academic',
        pinned: false
      },
      {
        id: 'm3',
        label: 'Fecha de Inscripción',
        href: '/cgi-bin/wspd_cgi.sh/ecohoinsint01.htm',
        target: 'center',
        category: 'services',
        pinned: false
      },
      {
        id: 'm4',
        label: 'Solicitud de Beca',
        href: '/cgi-bin/wspd_cgi.sh/bcreq01V2.htm',
        target: '_new',
        category: 'services',
        pinned: false
      },
      {
        id: 'm5',
        label: 'Recibo Interno',
        href: '/cgi-bin/wspd_cgi.sh/ecavpag01.htm',
        target: 'center',
        category: 'payments',
        pinned: false
      },
      {
        id: 'm6',
        label: 'Situación Estudiante UANL',
        href: '/cgi-bin/wspd_cgi.sh/ecSitEst01.htm',
        target: 'center',
        category: 'profile',
        pinned: false
      }
    ],
    schedule: [
      {
        id: 'sch-1',
        subject: 'INGENIERÍA DE SOFTWARE',
        classroom: '3201',
        group: '004',
        weekday: 'monday',
        slotCode: 'M2',
        startTime: '07:50',
        endTime: '08:40'
      },
      {
        id: 'sch-2',
        subject: 'SISTEMAS DISTRIBUIDOS',
        classroom: '4102',
        group: '001',
        weekday: 'tuesday',
        slotCode: 'V1',
        startTime: '12:00',
        endTime: '12:50'
      }
    ],
    grades: {
      capturedAt: '2026-08-10T10:00:00.000Z',
      grades: [
        {
          id: 'g1',
          subject: 'BASES DE DATOS',
          opportunity: '1a',
          score: 95,
          status: 'passed',
          rawText: 'BASES DE DATOS 95'
        },
        {
          id: 'g2',
          subject: 'REDES DE COMPUTADORAS',
          opportunity: '1a',
          score: 65,
          status: 'failed',
          rawText: 'REDES 65'
        }
      ]
    },
    kardex: {
      entries: [
        {
          id: 'k1',
          subjectKey: '101',
          subject: 'CÁLCULO DIFERENCIAL',
          semesterInPlan: '1',
          score: 88,
          isLabSubject: false,
          passed: true,
          rawText: ''
        },
        {
          id: 'k2',
          subjectKey: '202',
          subject: 'ESTRUCTURAS DE DATOS',
          semesterInPlan: '2',
          score: 94,
          isLabSubject: false,
          passed: true,
          rawText: ''
        }
      ],
      planName: '401',
      approvedCredits: 110,
      totalCredits: 220,
      approvedSubjects: 24,
      totalSubjects: 48,
      progressPercent: 50,
      totalCreditsCompleted: 110,
      totalCreditsRequired: 220,
      average: 91.5,
      capturedAt: '2026-08-10T10:00:00.000Z'
    },
    notices: [
      {
        id: 'n1',
        department: 'Departamento Escolar',
        departmentAbbr: 'DE',
        departmentTone: 'blue',
        date: 'Hoy',
        title: 'Calendario de inscripciones',
        body: 'Consulta tu fecha de inscripción definitiva antes del 18 de agosto 2026 en el portal SIASE.',
        important: true,
        deadline: '18 de agosto 2026',
        href: 'https://deimos.dgi.uanl.mx/aviso.htm',
        target: 'center',
        sourceElement: sourceAnchor
      }
    ],
    savedNoticeIds: []
  };
}

describe('SiaseThreadsApp + shadcn/ui dashboard blocks', () => {
  it('renders dashboard-blocks (KPI cards, interactive chart, data table) and Threads notice feed with real actions only', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const nativeAnchor = document.createElement('a');
    nativeAnchor.href = 'https://deimos.dgi.uanl.mx/aviso.htm';
    const clickSpy = vi.fn();
    nativeAnchor.click = clickSpy;
    const onToggleSaveNotice = vi.fn();

    try {
      await act(() =>
        root.render(
          createElement(SiaseThreadsApp, {
            data: makeSampleData(nativeAnchor),
            planCode: '401',
            ownerDocument: document,
            themePreference: 'dark',
            isLoading: false,
            isSyncing: false,
            syncError: null,
            onSync: vi.fn(),
            onToggleSaveNotice,
            onCycleTheme: vi.fn(),
            onSelectPhotoFile: vi.fn(async () => undefined),
            onRemovePhoto: vi.fn(async () => undefined)
          })
        )
      );

      // Verify shadcn/ui dashboard-blocks slot & sub-blocks
      expect(host.querySelector('[data-slot="dashboard-blocks"]')).toBeTruthy();
      expect(host.querySelector('[data-slot="section-cards"]')).toBeTruthy();
      expect(host.querySelector('[data-slot="chart-area-interactive"]')).toBeTruthy();
      expect(host.querySelector('[data-slot="data-table"]')).toBeTruthy();

      // Verify real KPI values (never invented)
      expect(host.textContent).toContain('91.50');
      expect(host.textContent).toContain('110 / 220');
      expect(host.textContent).toContain('Inscrito');

      // Switch chart mode to Semana
      const weekTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
        (btn) => btn.textContent?.includes('Semana')
      );
      expect(weekTab).toBeTruthy();
      await act(() => weekTab!.click());
      expect(host.textContent).toContain('Distribución semanal de clases');

      // Filter DataTable to Aprobadas only
      const passedChip = Array.from(
        host.querySelectorAll<HTMLButtonElement>('.st-filter-chip')
      ).find((btn) => btn.textContent === 'Aprobadas');
      expect(passedChip).toBeTruthy();
      await act(() => passedChip!.click());
      expect(host.querySelector('[data-slot="table"]')?.textContent).toContain('BASES DE DATOS');
      expect(host.querySelector('[data-slot="table"]')?.textContent).not.toContain(
        'REDES DE COMPUTADORAS'
      );

      // Verify Threads NoticeFeed has ONLY real actions (Abrir, Guardar, Compartir) — no likes/reposts
      const noticeActions = Array.from(host.querySelectorAll('.st-post-actions button')).map((b) =>
        b.textContent?.trim()
      );
      expect(noticeActions).toEqual(['Abrir', 'Guardar', 'Compartir']);

      const openBtn = host.querySelector<HTMLButtonElement>('.st-post-actions button')!;
      await act(() => openBtn.click());
      expect(clickSpy).toHaveBeenCalledTimes(1);

      const saveBtn = host.querySelectorAll<HTMLButtonElement>('.st-post-actions button')[1];
      await act(() => saveBtn.click());
      expect(onToggleSaveNotice).toHaveBeenCalledWith('n1');

      // Navigate via Bottom 5-tab bar (central Horario pill + Trámites + Perfil)
      const bottomNavButtons = host.querySelectorAll<HTMLButtonElement>(
        '.st-bottom-nav .st-nav-item'
      );
      expect(bottomNavButtons).toHaveLength(5);
      expect(bottomNavButtons[2].querySelector('.st-nav-pill')).toBeTruthy();

      // Open Trámites tab and verify 5 groups + preserved _new target for Becas
      await act(() => bottomNavButtons[1].click());
      expect(host.querySelector('[data-slot="procedures-view"]')).toBeTruthy();
      const groupHeadings = Array.from(host.querySelectorAll('.st-proc-group-header h2')).map((h) =>
        h.textContent?.trim()
      );
      expect(groupHeadings).toEqual(['Académico', 'Inscripción', 'Becas', 'Pagos', 'Perfil']);
      const becaAnchor = host.querySelector<HTMLAnchorElement>('a[href*="bcreq01V2.htm"]');
      expect(becaAnchor?.getAttribute('target')).toBe('_new');

      // Open Perfil tab and verify Threads profile identity
      await act(() => bottomNavButtons[4].click());
      expect(host.querySelector('[data-slot="profile-view"]')).toBeTruthy();
      expect(host.querySelector('.st-profile-name')?.textContent).toBe(
        'María Fernanda López Garza'
      );
      expect(host.querySelector('.st-profile-handle')?.textContent).toContain('1987654');
    } finally {
      await act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });

  it('renders only the burger icon in the top header corner and opens the SIASE slide-over drawer', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const onCycleTheme = vi.fn();

    try {
      await act(() =>
        root.render(
          createElement(SiaseThreadsApp, {
            data: makeSampleData(),
            planCode: '401',
            ownerDocument: document,
            themePreference: 'dark',
            isLoading: false,
            isSyncing: false,
            syncError: null,
            moduleLinks: [
              { label: 'Escolar', href: '/escolar.htm', target: 'left' },
              { label: 'Tesorería', href: '/tesoreria.htm', target: 'left' }
            ],
            serviceLinks: [{ label: 'Buzón UANL', href: '/buzon.htm', target: '_new' }],
            accountLinks: [{ label: 'Contraseña', href: '/pass01.htm', target: 'center' }],
            logoutLink: { label: 'Salir', href: '/cerrar.htm', target: '_top' },
            onSync: vi.fn(),
            onToggleSaveNotice: vi.fn(),
            onCycleTheme,
            onToggleEnhancements: vi.fn(),
            onSelectPhotoFile: vi.fn(async () => undefined),
            onRemovePhoto: vi.fn(async () => undefined)
          })
        )
      );

      const headerButtons = host.querySelectorAll('header[role="banner"] button');
      expect(headerButtons).toHaveLength(1);
      const burger = host.querySelector<HTMLButtonElement>('.st-burger-btn')!;
      expect(burger).toBeTruthy();
      expect(host.querySelector('.st-header-right')?.children.length).toBe(0);
      expect(host.querySelector('[data-slot="nav-drawer"]')).toBeNull();

      // Open drawer
      await act(() => burger.click());
      const drawer = host.querySelector('[data-slot="nav-drawer"]');
      expect(drawer).toBeTruthy();
      expect(drawer?.querySelector('.st-drawer-brand-box')).toBeNull();
      expect(drawer?.textContent).toContain('Escolar');
      expect(drawer?.textContent).toContain('Tesorería');
      expect(drawer?.textContent).toContain('Buzón UANL');
      // El catálogo de servicios vive en «Trámites» y el resumen en «Inicio»: no se duplican.
      expect(drawer?.textContent).not.toContain('Servicios SIASE');
      expect(drawer?.querySelector('.st-drawer-group-toggle')).toBeNull();
      expect(drawer?.textContent).not.toContain('1987654');
      expect(drawer?.textContent).toContain('Contraseña');
      expect(drawer?.querySelector('[aria-label="Cerrar sesión"]')).toBeTruthy();
      expect(drawer?.querySelector('[aria-label="Ver SIASE original"]')).toBeTruthy();
      expect(
        drawer?.querySelector<HTMLAnchorElement>('a[href="/buzon.htm"]')?.getAttribute('target')
      ).toBe('_new');

      // Cycle theme button inside drawer
      const themeBtn = drawer!.querySelector<HTMLButtonElement>('button[aria-label^="Tema:"]');
      expect(themeBtn).toBeTruthy();
      await act(() => themeBtn!.click());
      expect(onCycleTheme).toHaveBeenCalledTimes(1);

      // Clicking backdrop closes drawer
      const backdrop = host.querySelector<HTMLElement>('[data-slot="nav-drawer-backdrop"]')!;
      await act(() => backdrop.click());
      expect(host.querySelector('[data-slot="nav-drawer"]')).toBeNull();
    } finally {
      await act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });

  it('mounts isolated Shadow DOM host #siase-threads-root and preserves native SIASE content', () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => undefined),
          remove: vi.fn(async () => undefined)
        },
        onChanged: {
          addListener: vi.fn(),
          removeListener: vi.fn()
        }
      }
    });

    const doc = document.implementation.createHTMLDocument('SIASE');
    doc.body.innerHTML = `<div id="bloqueo"></div><div id="container"><a id="legacy-link" href="/aviso.htm">Aviso oficial</a></div>`;

    try {
      initializeCenterGameUi(
        doc,
        new URL('https://deimos.dgi.uanl.mx/cgi-bin/wspd_cgi.sh/maincenter.htm')
      );
      const shadowHost = doc.getElementById('siase-threads-root');
      expect(shadowHost).toBeTruthy();
      expect(shadowHost?.shadowRoot).toBeTruthy();
      expect(doc.head.querySelector('meta[name="viewport"]')?.getAttribute('content')).toContain(
        'viewport-fit=cover'
      );
      // Native link and dormant #bloqueo overlay parked safely inside hidden native host
      const nativeHost = doc.getElementById('siase-threads-native-host');
      expect(nativeHost?.hidden).toBe(true);
      expect(nativeHost?.querySelector('#legacy-link')).toBeTruthy();
      expect(nativeHost?.querySelector('#bloqueo')).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
