import { describe, expect, it } from 'vitest';
import {
  buildThreadsNotices,
  computeDashboardMetrics,
  groupProcedures,
  inferNoticeDepartment,
  inferProcedureCategory
} from '@/utils/threads-adapter';
import type { MenuItem } from '@/types/menu';
import type { KardexSummary } from '@/types/kardex';
import type { ScheduleSlot } from '@/types/schedule';

const SAMPLE_MENU: MenuItem[] = [
  {
    id: '1',
    label: 'Horario',
    href: '/cgi-bin/wspd_cgi.sh/echalm01.htm',
    target: 'center',
    category: 'schedule',
    pinned: false
  },
  {
    id: '2',
    label: 'Kardex',
    href: '/cgi-bin/wspd_cgi.sh/econkdx01.htm',
    target: 'center',
    category: 'academic',
    pinned: false
  },
  {
    id: '3',
    label: 'Fecha de Inscripción',
    href: '/cgi-bin/wspd_cgi.sh/ecohoinsint01.htm',
    target: 'center',
    category: 'services',
    pinned: false
  },
  {
    id: '4',
    label: 'Solicitud de Beca',
    href: '/cgi-bin/wspd_cgi.sh/bcreq01V2.htm',
    target: '_new',
    category: 'services',
    pinned: false
  },
  {
    id: '5',
    label: 'Recibo Interno',
    href: '/cgi-bin/wspd_cgi.sh/ecavpag01.htm',
    target: 'center',
    category: 'payments',
    pinned: false
  },
  {
    id: '6',
    label: 'Situación Estudiante UANL',
    href: '/cgi-bin/wspd_cgi.sh/ecSitEst01.htm',
    target: 'center',
    category: 'profile',
    pinned: false
  }
];

describe('threads-adapter procedures grouping', () => {
  it('maps SIASE menu items into the 5 fixed Threads categories', () => {
    expect(inferProcedureCategory('Horario', '/echalm01.htm')).toBe('academico');
    expect(inferProcedureCategory('Carga Documentos Pendientes', '/ecCargaDocto01.htm')).toBe(
      'inscripcion'
    );
    expect(inferProcedureCategory('Resultado de Beca', '/bccosobe01.htm')).toBe('becas');
    expect(inferProcedureCategory('Recibo de Servicios Académicos', '/ecBolRec-v02.htm')).toBe(
      'pagos'
    );
    expect(inferProcedureCategory('Datos Personales', '/edatal01.htm')).toBe('perfil');

    const grouped = groupProcedures(SAMPLE_MENU);
    expect(grouped.map((group) => group.category.id)).toEqual([
      'academico',
      'inscripcion',
      'becas',
      'pagos',
      'perfil'
    ]);
  });

  it('ignores the SIASE session query string when categorizing', () => {
    const session =
      '?HTMLUsuario=0000000&HTMLtrim=1&HTMLCve_Carrera=999&HTMLCve_Plan_Estudio=1&HTMLTipCve=01';
    expect(inferProcedureCategory('Kardex', `/cgi-bin/wspd_cgi.sh/econkdx01.htm${session}`)).toBe(
      'academico'
    );
    expect(
      inferProcedureCategory('Datos Personales', `/cgi-bin/wspd_cgi.sh/edatal01.htm${session}`)
    ).toBe('perfil');
    expect(
      groupProcedures(
        [{ ...SAMPLE_MENU[0], href: `/cgi-bin/wspd_cgi.sh/echalm01.htm${session}` }],
        'carrera'
      )
    ).toHaveLength(0);
  });

  it('filters grouped procedures by query', () => {
    const filtered = groupProcedures(SAMPLE_MENU, 'beca');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].category.id).toBe('becas');
    expect(filtered[0].items[0].target).toBe('_new');
  });
});

describe('threads-adapter notices & metrics', () => {
  it('infers UANL departments and extracts deadlines from notices', () => {
    expect(inferNoticeDepartment('Pago de cuota interna de Tesorería', '')).toBe('Tesorería');
    expect(inferNoticeDepartment('Convocatoria de Becas DGPPE', '')).toBe('DGPPE');
    expect(inferNoticeDepartment('Registro EXCI English UANL', '')).toBe('English UANL');

    const anchor = document.createElement('a');
    anchor.href = 'https://deimos.dgi.uanl.mx/aviso.pdf';
    const notices = buildThreadsNotices({
      root: null,
      banners: [],
      quickBlocks: [],
      previousSource: null,
      nextSource: null,
      hasCarousel: false,
      notices: [
        {
          source: anchor,
          href: anchor.href,
          onclick: null,
          formAction: null,
          imageSrc: null,
          imageAlt: null,
          department: 'Tesorería',
          title: 'Pago de cuota escolar',
          body: 'Aviso importante: fecha límite el 15 de agosto 2026 para cubrir recibo.'
        }
      ]
    });

    expect(notices).toHaveLength(1);
    expect(notices[0].department).toBe('Tesorería');
    expect(notices[0].departmentTone).toBe('gold');
    expect(notices[0].important).toBe(true);
    expect(notices[0].deadline).toBe('15 de agosto 2026');
    expect(notices[0].attachment?.kind).toBe('PDF');
  });

  it('computes real KPIs and chart series without inventing missing values', () => {
    const empty = computeDashboardMetrics({ schedule: [] });
    expect(empty.averageDisplay).toBe('—');
    expect(empty.creditsDisplay).toBe('Sin sincronizar');
    expect(empty.semesterLabel).toBeUndefined();
    expect(empty.semesterSeries).toEqual([]);

    const kardex: KardexSummary = {
      entries: [
        {
          id: 'k1',
          subjectKey: '101',
          subject: 'ÁLGEBRA',
          semesterInPlan: '1',
          score: 90,
          isLabSubject: false,
          passed: true,
          rawText: ''
        },
        {
          id: 'k2',
          subjectKey: '201',
          subject: 'ESTRUCTURAS DE DATOS',
          semesterInPlan: '2',
          score: 96,
          isLabSubject: false,
          passed: true,
          rawText: ''
        }
      ],
      approvedCredits: 93,
      totalCredits: 220,
      approvedSubjects: 2,
      totalSubjects: 2,
      progressPercent: 42,
      totalCreditsCompleted: 93,
      totalCreditsRequired: 220,
      average: 93,
      capturedAt: '2026-08-01T12:00:00.000Z'
    };

    const schedule: ScheduleSlot[] = [
      {
        id: 's1',
        subject: 'COMPILADORES',
        weekday: 'monday',
        slotCode: 'M1',
        startTime: '07:00',
        endTime: '07:50',
        classroom: '3104'
      },
      {
        id: 's2',
        subject: 'COMPILADORES',
        weekday: 'wednesday',
        slotCode: 'M1',
        startTime: '07:00',
        endTime: '07:50',
        classroom: '3104'
      }
    ];

    const metrics = computeDashboardMetrics({
      kardex,
      schedule,
      studentStatus: { label: 'Inscrito', rawText: 'Inscrito', updatedAt: '2026-08-01T00:00:00Z' }
    });

    expect(metrics.averageDisplay).toBe('93.00');
    expect(metrics.creditsDisplay).toBe('93 / 220');
    expect(metrics.creditsProgress).toBe(42);
    expect(metrics.semesterLabel).toBe('2° sem.');
    expect(metrics.semesterSeries).toHaveLength(2);
    expect(metrics.semesterSeries[1].average).toBe(96);
    expect(metrics.activeSubjectsCount).toBe(1);
    expect(metrics.weeklySessionsCount).toBe(2);
    expect(metrics.statusLabel).toBe('Inscrito');
  });
});
