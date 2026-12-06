import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { executeMcpTool } from '@/background/mcp-bridge';
import { fetchNexusSnapshot, isNexusSessionFresh } from '@/background/nexus-sync';
import {
  buildAiThreadUrl,
  buildNexusActivityPrompt,
  NexusActivitiesCard
} from '@/components/dashboard/NexusActivitiesCard';
import {
  filterNexusActivities,
  mergeNexusInstructions,
  nexusHtmlToText,
  parseNexusCourses,
  parseNexusPortfolio,
  parseNexusStructure
} from '@/utils/parser/nexus';

const FICTIONAL_COURSES_RESPONSE = {
  Carpetas: [
    {
      Cursos: [
        {
          CursoId: 101,
          Nombre: 'Programación Web',
          Alias: 'PROG-WEB',
          Disponible: true,
          Estado: true,
          FechaInicio: '2026-08-10T00:00:00',
          FechaFin: '2026-12-18T23:59:00',
          Modalidad: { Nombre: 'En línea', Abreviatura: 'EL' }
        },
        {
          CursoId: 102,
          Nombre: 'Curso Archivado',
          Disponible: false,
          Estado: true
        }
      ]
    }
  ]
};

const FICTIONAL_PORTFOLIO_RESPONSE = {
  ElementosEvaluables: [
    {
      ElementoId: 1,
      TipoElementoId: 1,
      Nombre: 'Evidencia 1: API REST',
      Valor: 20,
      FechaInicio: '2026-11-01T00:00:00',
      FechaFin: '2026-12-10T23:59:00',
      FechaLimite: '2026-12-10T23:59:00',
      EnEquipo: false,
      Estado: true,
      Calificacion: null,
      CalificacionExamen: null,
      Entregas: []
    },
    {
      ElementoId: 2,
      TipoElementoId: 2,
      Nombre: 'Producto Integrador de Aprendizaje',
      Valor: 35,
      FechaInicio: '2026-11-15T00:00:00',
      FechaFin: '2026-12-15T23:59:00',
      FechaLimite: '2026-12-15T23:59:00',
      EnEquipo: true,
      Estado: true,
      Calificacion: { Valor: 95 },
      CalificacionExamen: null,
      Entregas: [{ EntregaId: 77, Extemporanea: false }]
    },
    {
      ElementoId: 3,
      TipoElementoId: 4,
      Nombre: 'Examen Parcial 2',
      Valor: 25,
      FechaInicio: '2026-12-01T00:00:00',
      FechaFin: '2026-12-08T20:00:00',
      FechaLimite: null,
      EnEquipo: false,
      Estado: true,
      Calificacion: null,
      CalificacionExamen: { CalificacionObtenida: true, ValorCalificacionObtenida: 88 },
      Entregas: []
    }
  ]
};

const FICTIONAL_STRUCTURE_RESPONSE = {
  Estructura: {
    Etapas: [
      {
        Nombre: 'Etapa 1: Fundamentos',
        Estado: true,
        Evidencias: [
          {
            EvidenciaId: 1,
            Descripcion:
              '<p>Construye una <b>API REST</b> documentada.</p><ul><li>Rutas CRUD</li><li>Pruebas unitarias</li></ul>',
            Contenidos: [
              {
                Posicion: 1,
                Titulo: 'Criterios de entrega',
                Descripcion: '<p>Subir repositorio en PDF y enlace.</p>',
                Estado: true
              }
            ],
            Estado: true
          }
        ],
        EtapaExamenes: []
      }
    ],
    ProductoIntegrador: {
      ProductoIntegradorId: 2,
      Descripcion: 'Proyecto final integrador',
      Contenidos: [
        {
          Posicion: 1,
          Titulo: 'Requisitos del PIA',
          Descripcion: '<p>Desplegar servicio completo con README.</p>',
          Estado: true
        }
      ],
      Estado: true
    }
  }
};

describe('parser y sincronización de Nexus (solo lectura)', () => {
  it('parsea cursos activos, portafolio e instrucciones de estructura', () => {
    const courses = parseNexusCourses(FICTIONAL_COURSES_RESPONSE);
    expect(courses).toEqual([
      {
        id: 101,
        name: 'Programación Web',
        alias: 'PROG-WEB',
        modality: 'En línea',
        startDate: '2026-08-10T00:00:00',
        endDate: '2026-12-18T23:59:00'
      }
    ]);

    const portfolio = parseNexusPortfolio(FICTIONAL_PORTFOLIO_RESPONSE, courses[0]);
    const activities = mergeNexusInstructions(
      portfolio,
      parseNexusStructure(FICTIONAL_STRUCTURE_RESPONSE)
    );
    expect(activities).toHaveLength(3);
    expect(activities[0]).toMatchObject({
      id: 1,
      kind: 'evidencia',
      stageName: 'Etapa 1: Fundamentos',
      submitted: false,
      score: null
    });
    expect(activities[0].instructions).toContain('Rutas CRUD');
    expect(activities[1]).toMatchObject({
      id: 2,
      kind: 'pia',
      submitted: true,
      inTeam: true,
      score: 95
    });
    expect(activities[1].instructions).toContain('Requisitos del PIA');
    expect(activities[2]).toMatchObject({
      id: 3,
      kind: 'examen',
      submitted: true,
      score: 88
    });
    expect(nexusHtmlToText('<p>Hola &amp; adi&oacute;s</p>')).toBe('Hola & adiós');

    const pending = filterNexusActivities(
      activities,
      { status: 'pending', upcomingDays: 7 },
      new Date('2026-12-06T12:00:00')
    );
    expect(pending.map((a) => a.id)).toEqual([1]);
  });

  it('valida frescura de sesión y consulta Cursos, Portafolio y Estructura', async () => {
    const now = Date.parse('2026-12-06T12:00:00.000Z');
    expect(
      isNexusSessionFresh(
        {
          Sesion: {
            Token: 'tok-ficticio',
            FechaInicio: '2026-12-06T11:50:00.000Z',
            TiempoRestante: 3600
          }
        },
        now
      )
    ).toBe(true);

    expect(
      isNexusSessionFresh(
        {
          Sesion: {
            Token: 'tok-expirado',
            FechaInicio: '2026-12-06T10:00:00.000Z',
            TiempoRestante: 1200
          }
        },
        now
      )
    ).toBe(false);

    const calledUrls: string[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.endsWith('/Curso/ConsultarCarpetaCursos')) {
        return new Response(JSON.stringify(FICTIONAL_COURSES_RESPONSE), { status: 200 });
      }
      if (url.endsWith('/Portafolio/ConsultarPortafolio')) {
        return new Response(JSON.stringify(FICTIONAL_PORTFOLIO_RESPONSE), { status: 200 });
      }
      if (url.endsWith('/Estructura/ConsultarEstructura')) {
        return new Response(JSON.stringify(FICTIONAL_STRUCTURE_RESPONSE), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });

    const snapshot = await fetchNexusSnapshot(
      { Sesion: { Token: 'tok-ficticio', AreaAcademicaId: 83, RolId: 5 } },
      mockFetch as unknown as typeof fetch
    );

    expect(calledUrls).toEqual([
      'https://api.nexus.uanl.mx/WebApi/Curso/ConsultarCarpetaCursos',
      'https://api.nexus.uanl.mx/WebApi/Portafolio/ConsultarPortafolio',
      'https://api.nexus.uanl.mx/WebApi/Estructura/ConsultarEstructura'
    ]);
    expect(snapshot?.courses).toHaveLength(1);
    expect(snapshot?.activities).toHaveLength(3);
    expect(snapshot?.activities[0].instructions).toContain('Criterios de entrega');
  });
});

describe('herramientas MCP de Nexus en mcp-bridge', () => {
  it('devuelve cursos, actividades (sin calificación), instrucciones y calificaciones desde caché', () => {
    const courses = parseNexusCourses(FICTIONAL_COURSES_RESPONSE);
    const activities = mergeNexusInstructions(
      parseNexusPortfolio(FICTIONAL_PORTFOLIO_RESPONSE, courses[0]),
      parseNexusStructure(FICTIONAL_STRUCTURE_RESPONSE)
    );
    const snapshot = {
      nexusSnapshot: { courses, activities, capturedAt: '2026-12-06T18:00:00.000Z' }
    };

    expect(executeMcpTool('get_nexus_courses', {}, snapshot).ok).toBe(true);

    const resActivities = executeMcpTool(
      'get_nexus_activities',
      { status: 'pending' },
      snapshot,
      new Date('2026-12-06T12:00:00')
    );
    expect(resActivities.ok).toBe(true);
    if (resActivities.ok) {
      const list = (resActivities.data as { activities: Array<Record<string, unknown>> })
        .activities;
      expect(list).toHaveLength(1);
      expect(list[0].title).toBe('Evidencia 1: API REST');
      expect(list[0].hasInstructions).toBe(true);
      expect('score' in list[0]).toBe(false);
    }

    const resDetail = executeMcpTool(
      'get_nexus_activity_detail',
      { courseId: 101, activityId: 1 },
      snapshot
    );
    expect(resDetail.ok).toBe(true);
    if (resDetail.ok) {
      const detail = resDetail.data as { stageName: string; instructions: string };
      expect(detail.stageName).toBe('Etapa 1: Fundamentos');
      expect(detail.instructions).toContain('Rutas CRUD');
    }

    const resGrades = executeMcpTool('get_nexus_grades', { courseId: 101 }, snapshot);
    expect(resGrades.ok).toBe(true);
    if (resGrades.ok) {
      const list = (resGrades.data as { grades: Array<{ id: number; score: number | null }> })
        .grades;
      expect(list.find((g) => g.id === 2)?.score).toBe(95);
      expect(list.find((g) => g.id === 3)?.score).toBe(88);
    }

    expect(executeMcpTool('get_nexus_courses', {}, {})).toEqual({
      ok: false,
      error: 'Abre Nexus desde SIASE una vez para sincronizar tus cursos y actividades'
    });
  });
});

describe('NexusActivitiesCard en el dashboard de Inicio', () => {
  it('muestra actividades, despliega instrucciones y abre hilos en la app de IA preferida', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const host = document.createElement('div');
    const root = createRoot(host);
    const courses = parseNexusCourses(FICTIONAL_COURSES_RESPONSE);
    const activities = mergeNexusInstructions(
      parseNexusPortfolio(FICTIONAL_PORTFOLIO_RESPONSE, courses[0]),
      parseNexusStructure(FICTIONAL_STRUCTURE_RESPONSE)
    );

    expect(buildAiThreadUrl('claude', 'hola').url).toBe('https://claude.ai/new?q=hola');
    expect(buildAiThreadUrl('chatgpt', 'hola').url).toBe('https://chatgpt.com/?q=hola');
    expect(buildAiThreadUrl('perplexity', 'hola').url).toBe(
      'https://www.perplexity.ai/search/new?q=hola'
    );
    expect(buildAiThreadUrl('gemini', 'hola').url).toBe('https://gemini.google.com/app');
    expect(buildNexusActivityPrompt(activities[0])).toContain('Rutas CRUD');

    try {
      await act(() =>
        root.render(
          createElement(NexusActivitiesCard, {
            nexus: { courses, activities, capturedAt: '2026-12-06T18:00:00.000Z' },
            ownerDocument: document,
            now: new Date('2026-12-06T12:00:00')
          })
        )
      );

      expect(host.querySelector('[data-slot="nexus-activities-card"]')).toBeTruthy();
      expect(host.textContent).toContain('1 pendiente');
      expect(host.textContent).toContain('Evidencia 1: API REST');
      expect(host.textContent).not.toContain('Producto Integrador de Aprendizaje');

      // Cambiar app preferida a Claude y abrir detalle de la evidencia
      const claudeChip = Array.from(
        host.querySelectorAll<HTMLButtonElement>('.st-filter-chip')
      ).find((btn) => btn.textContent === 'Claude');
      expect(claudeChip).toBeTruthy();
      await act(() => claudeChip!.click());

      const toggleRow = host.querySelector<HTMLButtonElement>('.st-nexus-item-toggle')!;
      await act(() => toggleRow.click());
      expect(host.querySelector('[data-slot="nexus-activity-detail"]')?.textContent).toContain(
        'Criterios de entrega'
      );

      const launchBtn = Array.from(
        host.querySelectorAll<HTMLButtonElement>('.st-nexus-detail-actions button')
      ).find((btn) => btn.textContent?.includes('Abrir en Claude'));
      expect(launchBtn).toBeTruthy();
      await act(() => launchBtn!.click());
      expect(openSpy).toHaveBeenCalledWith(
        expect.stringContaining('https://claude.ai/new?q='),
        '_blank',
        'noopener,noreferrer'
      );

      const allBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.st-filter-chip')).find(
        (btn) => btn.textContent?.includes('Todas')
      );
      expect(allBtn).toBeTruthy();
      await act(() => allBtn!.click());
      expect(host.textContent).toContain('Producto Integrador de Aprendizaje');
    } finally {
      openSpy.mockRestore();
      await act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });
});
