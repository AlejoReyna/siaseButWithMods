import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  executeMcpTool,
  initializeMcpBridge,
  MCP_NATIVE_HOST,
  type McpStorageSnapshot
} from '@/background/mcp-bridge';
import { ProfileView } from '@/components/threads/ProfileView';
import { computeDashboardMetrics, type DashboardSnapshotData } from '@/utils/threads-adapter';

const SAMPLE_SNAPSHOT: McpStorageSnapshot = {
  scheduleSlots: [
    {
      id: 's1',
      subject: 'ESTRUCTURAS DE DATOS',
      classroom: '3104',
      group: '002',
      weekday: 'monday',
      slotCode: 'M2',
      startTime: '08:00',
      endTime: '09:00'
    },
    {
      id: 's2',
      subject: 'REDES DE COMPUTADORAS',
      classroom: '4201',
      group: '001',
      weekday: 'monday',
      slotCode: 'M4',
      startTime: '10:30',
      endTime: '11:30'
    },
    {
      id: 's3',
      subject: 'SISTEMAS OPERATIVOS',
      classroom: '2108',
      group: '003',
      weekday: 'wednesday',
      slotCode: 'V1',
      startTime: '12:00',
      endTime: '13:00'
    }
  ],
  cachedNotices: [
    { title: 'Calendario de inscripciones', date: '18 de agosto 2026', important: true },
    { title: 'Convocatoria de becas', date: 'Aviso SIASE', important: false }
  ],
  kardexSnapshot: {
    entries: [
      {
        id: 'k1',
        subjectKey: '101',
        subject: 'CÁLCULO DIFERENCIAL',
        semesterInPlan: '1',
        score: 90,
        isLabSubject: false,
        passed: true,
        rawText: '1 | O | 101 | CÁLCULO DIFERENCIAL | 90 | | | | | |'
      },
      {
        id: 'k2',
        subjectKey: '201',
        subject: 'FÍSICA II',
        semesterInPlan: '2',
        score: undefined,
        isLabSubject: false,
        passed: false,
        rawText: '2 | O | 201 | FÍSICA II | 58 | | | | | |'
      },
      {
        id: 'k3',
        subjectKey: '301',
        subject: 'COMPILADORES',
        semesterInPlan: '3',
        score: undefined,
        isLabSubject: false,
        passed: false,
        rawText: '3 | O | 301 | COMPILADORES | | | | | | |'
      }
    ],
    approvedCredits: 96,
    totalCredits: 220,
    approvedSubjects: 1,
    totalSubjects: 3,
    totalCreditsCompleted: 96,
    totalCreditsRequired: 220,
    average: 90,
    capturedAt: '2026-08-15T10:00:00.000Z'
  },
  gradeSnapshot: {
    capturedAt: '2026-08-15T10:00:00.000Z',
    grades: [
      {
        id: 'g1',
        subject: 'BASES DE DATOS',
        opportunity: '1a',
        score: 94,
        status: 'passed',
        rawText: 'BASES DE DATOS 94'
      }
    ]
  }
};

describe('executeMcpTool (datos en caché, solo lectura)', () => {
  it('resuelve get_next_class con minutos restantes y regresa null cuando ya no hay clases hoy', () => {
    // Lunes 09:45 America/Monterrey (UTC-6 en diciembre -> 15:45Z)
    const mondayMorning = new Date('2026-12-07T15:45:00.000Z');
    const next = executeMcpTool('get_next_class', {}, SAMPLE_SNAPSHOT, mondayMorning);
    expect(next).toEqual({
      ok: true,
      data: {
        subject: 'REDES DE COMPUTADORAS',
        startTime: '10:30',
        endTime: '11:30',
        classroom: '4201',
        group: '001',
        minutesUntil: 45
      }
    });

    // Lunes 18:00 Monterrey (24:00Z -> martes 00:00Z)
    const mondayEvening = new Date('2026-12-08T00:00:00.000Z');
    const noneLeft = executeMcpTool('get_next_class', {}, SAMPLE_SNAPSHOT, mondayEvening);
    expect(noneLeft).toEqual({ ok: true, data: null });
  });

  it('resuelve get_schedule filtrado por día y para toda la semana', () => {
    const wed = executeMcpTool('get_schedule', { day: 'mie' }, SAMPLE_SNAPSHOT);
    expect(wed).toEqual({
      ok: true,
      data: {
        day: 'mie',
        classes: [
          {
            day: 'mie',
            subject: 'SISTEMAS OPERATIVOS',
            startTime: '12:00',
            endTime: '13:00',
            classroom: '2108',
            group: '003'
          }
        ]
      }
    });

    const all = executeMcpTool('get_schedule', {}, SAMPLE_SNAPSHOT);
    expect(all.ok).toBe(true);
    if (all.ok) {
      expect((all.data as { classes: unknown[] }).classes).toHaveLength(3);
    }
  });

  it('resuelve get_notices, get_kardex_summary y get_grades', () => {
    const notices = executeMcpTool('get_notices', { limit: 1 }, SAMPLE_SNAPSHOT);
    expect(notices).toEqual({
      ok: true,
      data: [{ title: 'Calendario de inscripciones', date: '18 de agosto 2026', important: true }]
    });

    const kardex = executeMcpTool('get_kardex_summary', {}, SAMPLE_SNAPSHOT);
    expect(kardex).toEqual({
      ok: true,
      data: {
        approvedCredits: 96,
        totalCredits: 220,
        average: 90,
        currentSemester: 3,
        approvedCount: 1,
        failedCount: 1,
        pendingCount: 1
      }
    });

    const gradesCurrent = executeMcpTool('get_grades', {}, SAMPLE_SNAPSHOT);
    expect(gradesCurrent).toEqual({
      ok: true,
      data: {
        semester: null,
        grades: [{ subject: 'BASES DE DATOS', score: 94, opportunity: '1a', status: 'passed' }]
      }
    });

    const gradesSem2 = executeMcpTool('get_grades', { semester: 2 }, SAMPLE_SNAPSHOT);
    expect(gradesSem2).toEqual({
      ok: true,
      data: {
        semester: 2,
        grades: [{ subject: 'FÍSICA II', score: null, opportunity: '1a', status: 'failed' }]
      }
    });
  });

  it('devuelve errores claros si los datos aún no están en caché', () => {
    expect(executeMcpTool('get_next_class', {}, {})).toEqual({
      ok: false,
      error: 'Abre tu Horario en SIASE una vez para sincronizar'
    });
    expect(executeMcpTool('get_notices', {}, {})).toEqual({
      ok: false,
      error: 'Abre el Inicio de SIASE una vez para sincronizar tus avisos'
    });
    expect(executeMcpTool('get_kardex_summary', {}, {})).toEqual({
      ok: false,
      error: 'Abre tu Kardex en SIASE una vez para sincronizar'
    });
    expect(executeMcpTool('get_grades', {}, {})).toEqual({
      ok: false,
      error: 'Abre tus Calificaciones en SIASE una vez para sincronizar'
    });
  });
});

describe('initializeMcpBridge (ciclo de vida connectNative)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('no conecta cuando mcpEnabled es false y conecta/desconecta al cambiar el ajuste', async () => {
    const store: Record<string, unknown> = {
      mcpEnabled: false,
      cachedNotices: SAMPLE_SNAPSHOT.cachedNotices
    };
    const storageListeners: Array<
      (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
    > = [];
    const messageListeners: Array<(msg: unknown) => void> = [];
    const postMessage = vi.fn();
    const disconnect = vi.fn();
    const connectNative = vi.fn(() => ({
      postMessage,
      disconnect,
      onMessage: { addListener: (fn: (msg: unknown) => void) => messageListeners.push(fn) },
      onDisconnect: { addListener: vi.fn() }
    }));

    vi.stubGlobal('chrome', {
      runtime: { connectNative, lastError: undefined },
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] }))
        },
        onChanged: {
          addListener: (
            fn: (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
          ) => storageListeners.push(fn)
        }
      }
    });

    const controller = initializeMcpBridge();
    await Promise.resolve();
    expect(connectNative).not.toHaveBeenCalled();
    expect(controller.isConnected()).toBe(false);

    // Activar mcpEnabled en storage -> debe conectar al host nativo
    store.mcpEnabled = true;
    storageListeners.forEach((fn) => fn({ mcpEnabled: { newValue: true } }, 'local'));
    expect(connectNative).toHaveBeenCalledWith(MCP_NATIVE_HOST);
    expect(controller.isConnected()).toBe(true);

    // Simular solicitud de herramienta desde el host nativo
    messageListeners.forEach((fn) => fn({ id: 'req-42', tool: 'get_notices', args: { limit: 1 } }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(postMessage).toHaveBeenCalledWith({
      id: 'req-42',
      ok: true,
      data: [{ title: 'Calendario de inscripciones', date: '18 de agosto 2026', important: true }]
    });

    // Desactivar mcpEnabled -> debe desconectar el puerto
    store.mcpEnabled = false;
    storageListeners.forEach((fn) => fn({ mcpEnabled: { newValue: false } }, 'local'));
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(controller.isConnected()).toBe(false);
  });
});

describe('toggle MCP en Ajustes (ProfileView)', () => {
  it('muestra el interruptor MCP con explicación y enlace a siase-mcp', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const onToggleMcp = vi.fn();
    const data: DashboardSnapshotData = {
      menuItems: [],
      schedule: [],
      notices: [],
      savedNoticeIds: []
    };

    try {
      await act(() =>
        root.render(
          createElement(ProfileView, {
            data,
            metrics: computeDashboardMetrics(data),
            planCode: '401',
            ownerDocument: document,
            mcpEnabled: false,
            onToggleMcp,
            onToggleSaveNotice: vi.fn(),
            onNotify: vi.fn(),
            onOpenSchedule: vi.fn(),
            onOpenNotices: vi.fn(),
            onOpenProcedures: vi.fn(),
            onSelectPhotoFile: vi.fn(async () => undefined),
            onRemovePhoto: vi.fn(async () => undefined)
          })
        )
      );

      // Abrir pestaña Detalles donde viven los ajustes
      const detailsTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
        (b) => b.textContent?.includes('Detalles')
      );
      expect(detailsTab).toBeTruthy();
      await act(() => detailsTab!.click());

      const card = host.querySelector('[data-slot="mcp-settings-card"]');
      expect(card).toBeTruthy();
      expect(card?.textContent).toContain('Permitir que mi IA lea mis datos (MCP)');
      const link = card?.querySelector<HTMLAnchorElement>('a[href*="AlejoReyna/siase-mcp"]');
      expect(link?.getAttribute('href')).toBe('https://github.com/AlejoReyna/siase-mcp#readme');

      const toggle = card?.querySelector<HTMLButtonElement>('button[role="switch"]');
      expect(toggle?.getAttribute('aria-checked')).toBe('false');
      await act(() => toggle!.click());
      expect(onToggleMcp).toHaveBeenCalledWith(true);
    } finally {
      await act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });
});
