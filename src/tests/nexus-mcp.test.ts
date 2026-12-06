import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { executeMcpTool } from '@/background/mcp-bridge';
import { fetchNexusSnapshot, isNexusSessionFresh } from '@/background/nexus-sync';
import { NexusActivitiesCard } from '@/components/dashboard/NexusActivitiesCard';
import {
  filterNexusActivities,
  parseNexusCourses,
  parseNexusPortfolio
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

describe('parser y sincronización de Nexus (solo lectura)', () => {
  it('parsea cursos activos y portafolio de evidencias, PIA y exámenes', () => {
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

    const activities = parseNexusPortfolio(FICTIONAL_PORTFOLIO_RESPONSE, courses[0]);
    expect(activities).toHaveLength(3);
    expect(activities[0]).toMatchObject({
      id: 1,
      kind: 'evidencia',
      submitted: false,
      score: null
    });
    expect(activities[1]).toMatchObject({
      id: 2,
      kind: 'pia',
      submitted: true,
      inTeam: true,
      score: 95
    });
    expect(activities[2]).toMatchObject({
      id: 3,
      kind: 'examen',
      submitted: true,
      score: 88
    });

    const pending = filterNexusActivities(
      activities,
      { status: 'pending', upcomingDays: 7 },
      new Date('2026-12-06T12:00:00')
    );
    expect(pending.map((a) => a.id)).toEqual([1]);
  });

  it('valida frescura de sesión y consulta únicamente Cursos y Portafolio', async () => {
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
      return new Response('{}', { status: 404 });
    });

    const snapshot = await fetchNexusSnapshot(
      { Sesion: { Token: 'tok-ficticio', AreaAcademicaId: 83, RolId: 5 } },
      mockFetch as unknown as typeof fetch
    );

    expect(calledUrls).toEqual([
      'https://api.nexus.uanl.mx/WebApi/Curso/ConsultarCarpetaCursos',
      'https://api.nexus.uanl.mx/WebApi/Portafolio/ConsultarPortafolio'
    ]);
    expect(snapshot?.courses).toHaveLength(1);
    expect(snapshot?.activities).toHaveLength(3);
  });
});

describe('herramientas MCP de Nexus en mcp-bridge', () => {
  it('devuelve cursos, actividades (sin calificación) y calificaciones desde caché', () => {
    const courses = parseNexusCourses(FICTIONAL_COURSES_RESPONSE);
    const activities = parseNexusPortfolio(FICTIONAL_PORTFOLIO_RESPONSE, courses[0]);
    const snapshot = {
      nexusSnapshot: { courses, activities, capturedAt: '2026-12-06T18:00:00.000Z' }
    };

    const resCourses = executeMcpTool('get_nexus_courses', {}, snapshot);
    expect(resCourses.ok).toBe(true);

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
      expect('score' in list[0]).toBe(false);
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
  it('muestra actividades pendientes y permite cambiar a Todas', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const courses = parseNexusCourses(FICTIONAL_COURSES_RESPONSE);
    const activities = parseNexusPortfolio(FICTIONAL_PORTFOLIO_RESPONSE, courses[0]);

    try {
      await act(() =>
        root.render(
          createElement(NexusActivitiesCard, {
            nexus: { courses, activities, capturedAt: '2026-12-06T18:00:00.000Z' },
            now: new Date('2026-12-06T12:00:00')
          })
        )
      );

      expect(host.querySelector('[data-slot="nexus-activities-card"]')).toBeTruthy();
      expect(host.textContent).toContain('1 pendiente');
      expect(host.textContent).toContain('Evidencia 1: API REST');
      expect(host.textContent).not.toContain('Producto Integrador de Aprendizaje');

      const allBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.st-filter-chip')).find(
        (btn) => btn.textContent?.includes('Todas')
      );
      expect(allBtn).toBeTruthy();
      await act(() => allBtn!.click());
      expect(host.textContent).toContain('Producto Integrador de Aprendizaje');
    } finally {
      await act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });
});
