import type { NexusActivityItem, NexusSnapshot } from '@/types/nexus';
import {
  mergeNexusInstructions,
  parseNexusCourses,
  parseNexusPortfolio,
  parseNexusStructure
} from '@/utils/parser/nexus';
import { setStorageValue } from '@/utils/storage';

const NEXUS_API_BASE = 'https://api.nexus.uanl.mx/WebApi';
const NEXUS_TIMEOUT_MS = 10_000;
const SESSION_MARGIN_MS = 2 * 60 * 1000;

export interface RawNexusSessionPayload {
  Sesion?: {
    Token?: string;
    AreaAcademicaId?: number | string;
    RolId?: number | string;
    FechaInicio?: string;
    TiempoRestante?: number;
  };
}

let inflightSync: Promise<NexusSnapshot | null> | null = null;

export function isNexusSessionFresh(
  session: RawNexusSessionPayload | undefined,
  nowMs = Date.now()
): boolean {
  const ses = session?.Sesion;
  if (!ses?.Token) return false;
  if (ses.FechaInicio && typeof ses.TiempoRestante === 'number') {
    const startMs = Date.parse(ses.FechaInicio);
    if (!Number.isNaN(startMs)) {
      const expiryMs = startMs + ses.TiempoRestante * 1000;
      if (nowMs > expiryMs - SESSION_MARGIN_MS) return false;
    }
  }
  return true;
}

async function postNexusApi(
  endpoint: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NEXUS_TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${NEXUS_API_BASE}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!response.ok) return null;
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchNexusSnapshot(
  session: RawNexusSessionPayload,
  fetchImpl: typeof fetch = fetch
): Promise<NexusSnapshot | null> {
  if (!isNexusSessionFresh(session)) return null;
  const ses = session.Sesion!;
  const headers: Record<string, string> = {
    Token: String(ses.Token),
    AreaAcademicaId: String(ses.AreaAcademicaId ?? '83'),
    RolId: String(ses.RolId ?? '5'),
    SistemaId: '1',
    'Content-Type': 'application/json',
    Accept: 'application/json, text/plain, */*'
  };

  const coursesRaw = await postNexusApi(
    '/Curso/ConsultarCarpetaCursos',
    headers,
    { CarpetaId: 0, Pagina: 1, Paginacion: 50 },
    fetchImpl
  );
  if (!coursesRaw) return null;

  const courses = parseNexusCourses(coursesRaw);
  const activities: NexusActivityItem[] = [];

  await Promise.all(
    courses.map(async (course) => {
      try {
        const [portfolioRaw, structureRaw] = await Promise.all([
          postNexusApi(
            '/Portafolio/ConsultarPortafolio',
            headers,
            { CursoId: course.id },
            fetchImpl
          ),
          postNexusApi(
            '/Estructura/ConsultarEstructura',
            headers,
            { CursoId: course.id },
            fetchImpl
          ).catch(() => null)
        ]);
        if (portfolioRaw) {
          const parsed = parseNexusPortfolio(portfolioRaw, course);
          const merged = structureRaw
            ? mergeNexusInstructions(parsed, parseNexusStructure(structureRaw))
            : parsed;
          activities.push(...merged);
        }
      } catch {
        // Si un curso falla, conservamos el resto sin romper la sincronización.
      }
    })
  );

  return {
    courses,
    activities,
    capturedAt: new Date().toISOString()
  };
}

// Sincroniza cursos y portafolio de solo lectura usando la sesión ya capturada de Nexus.
export function syncNexusSnapshotFromSession(
  session: RawNexusSessionPayload,
  fetchImpl: typeof fetch = fetch
): Promise<NexusSnapshot | null> {
  if (inflightSync) return inflightSync;
  inflightSync = fetchNexusSnapshot(session, fetchImpl)
    .then(async (snapshot) => {
      if (snapshot) {
        await setStorageValue('nexusSnapshot', snapshot);
      }
      return snapshot;
    })
    .catch(() => null)
    .finally(() => {
      inflightSync = null;
    });
  return inflightSync;
}
