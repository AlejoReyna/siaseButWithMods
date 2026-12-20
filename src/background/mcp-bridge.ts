import type { GradeSnapshot } from '@/types/grades';
import type { KardexEntry, KardexSummary } from '@/types/kardex';
import type { NexusSnapshot } from '@/types/nexus';
import type { ScheduleSlot, Weekday } from '@/types/schedule';
import type { CachedNotice } from '@/types/storage';
import { filterNexusActivities } from '@/utils/parser/nexus';
import { getStorageValue } from '@/utils/storage';

export const MCP_NATIVE_HOST = 'com.siase.mcp';
const RECONNECT_DELAY_MS = 10_000;

export interface McpBridgeRequest {
  id: string;
  tool: string;
  args?: Record<string, unknown>;
}

export interface McpBridgeResponse {
  id: string;
  ok: boolean;
  data?: unknown;
  error?: string;
}

export interface McpStorageSnapshot {
  scheduleSlots?: ScheduleSlot[];
  cachedNotices?: CachedNotice[];
  kardexSnapshot?: KardexSummary;
  gradeSnapshot?: GradeSnapshot;
  nexusSnapshot?: NexusSnapshot;
}

type ShortDay = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab';

const SHORT_TO_WEEKDAY: Record<ShortDay, Weekday> = {
  lun: 'monday',
  mar: 'tuesday',
  mie: 'wednesday',
  jue: 'thursday',
  vie: 'friday',
  sab: 'saturday'
};

const WEEKDAY_TO_SHORT: Record<Weekday, ShortDay> = {
  monday: 'lun',
  tuesday: 'mar',
  wednesday: 'mie',
  thursday: 'jue',
  friday: 'vie',
  saturday: 'sab'
};

const WEEKDAY_ORDER: Record<Weekday, number> = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6
};

const INTL_WEEKDAY_MAP: Record<string, Weekday | undefined> = {
  Mon: 'monday',
  Tue: 'tuesday',
  Wed: 'wednesday',
  Thu: 'thursday',
  Fri: 'friday',
  Sat: 'saturday',
  Sun: undefined
};

function parseMinutes(hhmm: string): number {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getMonterreyClock(now: Date): { weekday?: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Monterrey',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const weekdayPart = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return { weekday: INTL_WEEKDAY_MAP[weekdayPart], minutes: hour * 60 + minute };
}

function hasFailedAttempt(entry: KardexEntry): boolean {
  if (entry.passed) return false;
  const cells = entry.rawText.split('|').map((c) => c.trim());
  const opportunities = cells.slice(4, 10);
  return opportunities.some((cell) => cell.length > 0 && !/^[-–—]+$/.test(cell));
}

function extractOpportunityLabel(entry: KardexEntry): string | null {
  const cells = entry.rawText.split('|').map((c) => c.trim());
  const opportunities = cells.slice(4, 10);
  let lastAttempt: number | null = null;
  opportunities.forEach((cell, idx) => {
    if (cell.length > 0 && !/^[-–—]+$/.test(cell)) {
      lastAttempt = idx + 1;
    }
  });
  return lastAttempt === null ? null : `${lastAttempt}a`;
}

export function executeMcpTool(
  tool: string,
  args: Record<string, unknown>,
  snapshot: McpStorageSnapshot,
  now = new Date()
): { ok: true; data: unknown } | { ok: false; error: string } {
  if (tool === 'get_next_class') {
    const slots = snapshot.scheduleSlots;
    if (!slots || slots.length === 0) {
      return { ok: false, error: 'Abre tu Horario en SIASE una vez para sincronizar' };
    }
    const clock = getMonterreyClock(now);
    if (!clock.weekday) return { ok: true, data: null };

    const upcoming = slots
      .filter(
        (slot) => slot.weekday === clock.weekday && parseMinutes(slot.startTime) > clock.minutes
      )
      .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime));

    const next = upcoming[0];
    if (!next) return { ok: true, data: null };

    return {
      ok: true,
      data: {
        subject: next.subject,
        startTime: next.startTime,
        endTime: next.endTime ?? null,
        classroom: next.classroom ?? null,
        group: next.group ?? null,
        minutesUntil: parseMinutes(next.startTime) - clock.minutes
      }
    };
  }

  if (tool === 'get_schedule') {
    const slots = snapshot.scheduleSlots;
    if (!slots || slots.length === 0) {
      return { ok: false, error: 'Abre tu Horario en SIASE una vez para sincronizar' };
    }
    const dayArg = typeof args.day === 'string' ? (args.day as ShortDay) : undefined;
    const weekdayFilter = dayArg ? SHORT_TO_WEEKDAY[dayArg] : undefined;
    if (dayArg && !weekdayFilter) {
      return { ok: false, error: 'Día inválido. Usa "lun", "mar", "mie", "jue", "vie" o "sab".' };
    }

    const filtered = slots
      .filter((slot) => !weekdayFilter || slot.weekday === weekdayFilter)
      .sort(
        (a, b) =>
          WEEKDAY_ORDER[a.weekday] - WEEKDAY_ORDER[b.weekday] ||
          parseMinutes(a.startTime) - parseMinutes(b.startTime)
      )
      .map((slot) => ({
        day: WEEKDAY_TO_SHORT[slot.weekday],
        subject: slot.subject,
        startTime: slot.startTime,
        endTime: slot.endTime ?? null,
        classroom: slot.classroom ?? null,
        group: slot.group ?? null
      }));

    return { ok: true, data: { day: dayArg ?? 'all', classes: filtered } };
  }

  if (tool === 'get_notices') {
    const notices = snapshot.cachedNotices;
    if (notices === undefined) {
      return { ok: false, error: 'Abre el Inicio de SIASE una vez para sincronizar tus avisos' };
    }
    const rawLimit = typeof args.limit === 'number' ? Math.trunc(args.limit) : 5;
    const limit = Math.max(1, Math.min(20, rawLimit));
    return {
      ok: true,
      data: notices.slice(0, limit).map((item) => ({
        title: item.title,
        date: item.date,
        important: item.important
      }))
    };
  }

  if (tool === 'get_kardex_summary') {
    const kardex = snapshot.kardexSnapshot;
    if (!kardex) {
      return { ok: false, error: 'Abre tu Kardex en SIASE una vez para sincronizar' };
    }
    const entries = kardex.entries ?? [];
    const approvedFromEntries = entries.filter((e) => e.passed).length;
    const failedCount = entries.filter((e) => hasFailedAttempt(e)).length;
    const approvedCount = kardex.approvedSubjects ?? approvedFromEntries;
    const totalSubjects = Math.max(
      kardex.totalSubjects ?? entries.length,
      approvedCount + failedCount
    );
    const pendingCount = Math.max(0, totalSubjects - approvedCount - failedCount);

    const semesters = entries
      .map((e) => Number.parseInt(e.semesterInPlan, 10))
      .filter((n) => Number.isFinite(n) && n > 0);
    const currentSemester = semesters.length > 0 ? Math.max(...semesters) : null;

    return {
      ok: true,
      data: {
        approvedCredits: kardex.approvedCredits ?? kardex.totalCreditsCompleted,
        totalCredits: kardex.totalCredits ?? kardex.totalCreditsRequired,
        average: kardex.average ?? null,
        currentSemester,
        approvedCount,
        failedCount,
        pendingCount
      }
    };
  }

  if (tool === 'get_grades') {
    const semester = typeof args.semester === 'number' ? Math.trunc(args.semester) : undefined;
    if (semester !== undefined) {
      const entries = snapshot.kardexSnapshot?.entries;
      if (!entries || entries.length === 0) {
        return {
          ok: false,
          error: 'Abre tu Kardex en SIASE una vez para consultar calificaciones por semestre'
        };
      }
      const grades = entries
        .filter((e) => Number.parseInt(e.semesterInPlan, 10) === semester)
        .map((e) => ({
          subject: e.subject,
          score: e.score ?? null,
          opportunity: extractOpportunityLabel(e),
          status: e.passed ? 'passed' : hasFailedAttempt(e) ? 'failed' : 'pending'
        }));
      return { ok: true, data: { semester, grades } };
    }

    const gradeSnapshot = snapshot.gradeSnapshot;
    if (!gradeSnapshot || gradeSnapshot.grades.length === 0) {
      return { ok: false, error: 'Abre tus Calificaciones en SIASE una vez para sincronizar' };
    }
    return {
      ok: true,
      data: {
        semester: null,
        grades: gradeSnapshot.grades.map((g) => ({
          subject: g.subject,
          score: g.score ?? null,
          opportunity: g.opportunity ?? null,
          status: g.status
        }))
      }
    };
  }

  if (tool === 'what_if_average') {
    const grades = Array.isArray(args.grades)
      ? (args.grades as Array<{ subject?: unknown; grade?: unknown }>).filter(
          (g) => typeof g.grade === 'number' && Number.isFinite(g.grade)
        )
      : [];
    if (grades.length === 0) {
      return { ok: false, error: 'Debes indicar al menos una calificación para proyectar' };
    }
    const sum = grades.reduce((acc, item) => acc + (item.grade as number), 0);
    const gradesAverage = Math.round((sum / grades.length) * 100) / 100;
    return { ok: true, data: { projectedAverage: gradesAverage, addedCount: grades.length } };
  }

  if (tool === 'get_nexus_courses') {
    const nexus = snapshot.nexusSnapshot;
    if (!nexus) {
      return {
        ok: false,
        error: 'Abre Nexus desde SIASE una vez para sincronizar tus cursos y actividades'
      };
    }
    return {
      ok: true,
      data: {
        courses: nexus.courses,
        capturedAt: nexus.capturedAt
      }
    };
  }

  if (tool === 'get_nexus_activities') {
    const nexus = snapshot.nexusSnapshot;
    if (!nexus) {
      return {
        ok: false,
        error: 'Abre Nexus desde SIASE una vez para sincronizar tus cursos y actividades'
      };
    }
    const courseId = typeof args.courseId === 'number' ? Math.trunc(args.courseId) : undefined;
    const status =
      args.status === 'pending' || args.status === 'submitted' || args.status === 'all'
        ? args.status
        : 'pending';
    const upcomingDays =
      typeof args.upcomingDays === 'number'
        ? Math.max(1, Math.min(90, Math.trunc(args.upcomingDays)))
        : undefined;
    const items = filterNexusActivities(
      nexus.activities,
      { courseId, status, upcomingDays },
      now
    ).map((item) => ({
      id: item.id,
      courseId: item.courseId,
      courseName: item.courseName,
      title: item.title,
      kind: item.kind,
      weight: item.weight ?? null,
      dueDate: item.dueDate ?? item.endDate ?? null,
      stageName: item.stageName ?? null,
      hasInstructions: Boolean(item.instructions),
      submitted: item.submitted,
      late: item.late ?? false,
      inTeam: item.inTeam ?? false
    }));
    return {
      ok: true,
      data: {
        status,
        activities: items,
        capturedAt: nexus.capturedAt
      }
    };
  }

  if (tool === 'get_nexus_activity_detail') {
    const nexus = snapshot.nexusSnapshot;
    if (!nexus) {
      return {
        ok: false,
        error: 'Abre Nexus desde SIASE una vez para sincronizar tus cursos y actividades'
      };
    }
    const activityId =
      typeof args.activityId === 'number' ? Math.trunc(args.activityId) : undefined;
    const courseId = typeof args.courseId === 'number' ? Math.trunc(args.courseId) : undefined;
    if (activityId === undefined) {
      return { ok: false, error: 'Indica activityId para consultar las instrucciones' };
    }
    const found = nexus.activities.find(
      (item) => item.id === activityId && (courseId === undefined || item.courseId === courseId)
    );
    if (!found) {
      return { ok: false, error: 'No se encontró esa actividad en el caché local de Nexus' };
    }
    return {
      ok: true,
      data: {
        id: found.id,
        courseId: found.courseId,
        courseName: found.courseName,
        title: found.title,
        kind: found.kind,
        stageName: found.stageName ?? null,
        weight: found.weight ?? null,
        startDate: found.startDate ?? null,
        dueDate: found.dueDate ?? found.endDate ?? null,
        submitted: found.submitted,
        late: found.late ?? false,
        inTeam: found.inTeam ?? false,
        instructions: found.instructions ?? null,
        capturedAt: nexus.capturedAt
      }
    };
  }

  if (tool === 'get_nexus_grades') {
    const nexus = snapshot.nexusSnapshot;
    if (!nexus) {
      return {
        ok: false,
        error: 'Abre Nexus desde SIASE una vez para sincronizar tus cursos y actividades'
      };
    }
    const courseId = typeof args.courseId === 'number' ? Math.trunc(args.courseId) : undefined;
    const grades = nexus.activities
      .filter((item) => courseId === undefined || item.courseId === courseId)
      .map((item) => ({
        id: item.id,
        courseId: item.courseId,
        courseName: item.courseName,
        title: item.title,
        kind: item.kind,
        weight: item.weight ?? null,
        submitted: item.submitted,
        score: item.score ?? null
      }));
    return {
      ok: true,
      data: {
        courseId: courseId ?? null,
        grades,
        capturedAt: nexus.capturedAt
      }
    };
  }

  return { ok: false, error: `Herramienta no soportada: ${tool}` };
}

async function readCachedSnapshot(): Promise<McpStorageSnapshot> {
  const [scheduleSlots, cachedNotices, kardexSnapshot, gradeSnapshot, nexusSnapshot] =
    await Promise.all([
      getStorageValue('scheduleSlots'),
      getStorageValue('cachedNotices'),
      getStorageValue('kardexSnapshot'),
      getStorageValue('gradeSnapshot'),
      getStorageValue('nexusSnapshot')
    ]);
  return { scheduleSlots, cachedNotices, kardexSnapshot, gradeSnapshot, nexusSnapshot };
}

export interface McpBridgeController {
  disconnect: () => void;
  isConnected: () => boolean;
}

export function initializeMcpBridge(): McpBridgeController {
  let port: chrome.runtime.Port | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let enabled = false;

  const clearReconnect = (): void => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const disconnect = (): void => {
    clearReconnect();
    if (port) {
      try {
        port.disconnect();
      } catch {
        // El puerto pudo haberse cerrado antes.
      }
      port = null;
    }
  };

  const connect = (): void => {
    if (!enabled || port || typeof chrome === 'undefined' || !chrome.runtime?.connectNative) return;
    clearReconnect();

    try {
      const nextPort = chrome.runtime.connectNative(MCP_NATIVE_HOST);
      port = nextPort;

      nextPort.onMessage.addListener((rawMessage: unknown) => {
        if (!rawMessage || typeof rawMessage !== 'object') return;
        const req = rawMessage as McpBridgeRequest;
        if (typeof req.id !== 'string' || typeof req.tool !== 'string') return;

        void readCachedSnapshot()
          .then((snapshot) => {
            const result = executeMcpTool(req.tool, req.args ?? {}, snapshot);
            const response: McpBridgeResponse = result.ok
              ? { id: req.id, ok: true, data: result.data }
              : { id: req.id, ok: false, error: result.error };
            nextPort.postMessage(response);
          })
          .catch((error: unknown) => {
            nextPort.postMessage({
              id: req.id,
              ok: false,
              error:
                error instanceof Error ? error.message : 'No se pudieron leer los datos en caché'
            } satisfies McpBridgeResponse);
          });
      });

      nextPort.onDisconnect.addListener(() => {
        if (port === nextPort) port = null;
        // Leer lastError evita warnings no manejados si el host nativo aún no está instalado.
        void chrome.runtime.lastError;
        if (enabled && reconnectTimer === null) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, RECONNECT_DELAY_MS);
        }
      });
    } catch {
      port = null;
    }
  };

  const syncFromStorage = async (): Promise<void> => {
    enabled = (await getStorageValue('mcpEnabled')) === true;
    if (enabled) connect();
    else disconnect();
  };

  void syncFromStorage();

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !('mcpEnabled' in changes)) return;
      enabled = changes.mcpEnabled.newValue === true;
      if (enabled) connect();
      else disconnect();
    });
  }

  return {
    disconnect,
    isConnected: () => port !== null
  };
}
