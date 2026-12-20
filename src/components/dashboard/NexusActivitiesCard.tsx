import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Sparkles
} from 'lucide-react';
import type { NexusActivityItem, NexusElementKind, NexusSnapshot } from '@/types/nexus';
import type { PreferredAiApp } from '@/types/storage';
import { filterNexusActivities } from '@/utils/parser/nexus';
import { getStorageValue, setStorageValue } from '@/utils/storage';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/primitives';

export interface NexusActivitiesCardProps {
  nexus?: NexusSnapshot;
  ownerDocument?: Document;
  onNotify?: (message: string) => void;
  now?: Date;
}

type NexusFilterTab = 'pending' | 'all';

const KIND_LABELS: Record<NexusElementKind, string> = {
  evidencia: 'Evidencia',
  pia: 'PIA',
  examen: 'Examen',
  actividad: 'Actividad'
};

export const AI_APPS: ReadonlyArray<{ id: PreferredAiApp; label: string; supportsQuery: boolean }> =
  [
    { id: 'chatgpt', label: 'ChatGPT', supportsQuery: true },
    { id: 'claude', label: 'Claude', supportsQuery: true },
    { id: 'perplexity', label: 'Perplexity', supportsQuery: true },
    { id: 'gemini', label: 'Gemini', supportsQuery: false }
  ];

const MAX_URL_PROMPT_CHARS = 3200;

export function buildNexusActivityPrompt(item: NexusActivityItem): string {
  const lines: string[] = [
    'Ayúdame a entender, planear y estructurar esta actividad de Nexus paso a paso:',
    '',
    `- Materia: ${item.courseName}`,
    `- Actividad: ${item.title} (${KIND_LABELS[item.kind]})`
  ];
  if (item.stageName) lines.push(`- Etapa: ${item.stageName}`);
  if (item.weight !== undefined) lines.push(`- Ponderación: ${item.weight}%`);
  if (item.dueDate ?? item.endDate) lines.push(`- Fecha límite: ${item.dueDate ?? item.endDate}`);
  if (item.inTeam) lines.push('- Modalidad: En equipo');
  lines.push('');
  if (item.instructions) {
    lines.push('Instrucciones oficiales de Nexus:');
    lines.push(item.instructions);
  } else {
    lines.push(
      'No se incluyeron instrucciones detalladas en el caché; indícame qué información necesitas.'
    );
  }
  lines.push('');
  lines.push(
    'Por favor explícame qué pide cada punto, propón una estructura clara de entrega y una lista de verificación antes de subirla.'
  );
  return lines.join('\n');
}

export function buildAiThreadUrl(
  app: PreferredAiApp,
  prompt: string
): {
  url: string;
  truncated: boolean;
} {
  if (app === 'gemini') {
    return { url: 'https://gemini.google.com/app', truncated: false };
  }
  const truncated = prompt.length > MAX_URL_PROMPT_CHARS;
  const queryPrompt = truncated
    ? `${prompt.slice(0, MAX_URL_PROMPT_CHARS)}\n\n[El resto fue copiado al portapapeles]`
    : prompt;
  const encoded = encodeURIComponent(queryPrompt);
  if (app === 'claude') return { url: `https://claude.ai/new?q=${encoded}`, truncated };
  if (app === 'perplexity') {
    return { url: `https://www.perplexity.ai/search/new?q=${encoded}`, truncated };
  }
  return { url: `https://chatgpt.com/?q=${encoded}`, truncated };
}

function formatDueDate(iso: string | undefined): string {
  if (!iso) return 'Sin fecha límite';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Sin fecha límite';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
}

function getUrgencyBadge(
  item: NexusActivityItem,
  nowMs: number
): { label: string; variant: 'success' | 'gold' | 'destructive' | 'blue' | 'outline' } {
  if (item.submitted) {
    return {
      label: item.late ? 'Entregada tarde' : 'Entregada',
      variant: item.late ? 'gold' : 'success'
    };
  }
  const ref = item.dueDate ?? item.endDate;
  if (!ref) return { label: 'Pendiente', variant: 'outline' };
  const diffMs = Date.parse(ref) - nowMs;
  if (Number.isNaN(diffMs)) return { label: 'Pendiente', variant: 'outline' };
  if (diffMs < 0) return { label: 'Vencida', variant: 'destructive' };
  const hours = diffMs / 3_600_000;
  if (hours <= 48) return { label: 'Vence pronto', variant: 'gold' };
  if (hours <= 24 * 7) return { label: 'Esta semana', variant: 'blue' };
  return { label: 'Próxima', variant: 'outline' };
}

async function copyText(text: string, ownerDocument?: Document): Promise<boolean> {
  const nav = ownerDocument?.defaultView?.navigator ?? navigator;
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function NexusActivitiesCard({
  nexus,
  ownerDocument,
  onNotify,
  now
}: NexusActivitiesCardProps) {
  const [filter, setFilter] = useState<NexusFilterTab>('pending');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [preferredApp, setPreferredApp] = useState<PreferredAiApp>('chatgpt');
  const nowDate = useMemo(() => now ?? new Date(), [now]);
  const nowMs = nowDate.getTime();

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    void getStorageValue('preferredAiApp')
      .then((saved) => {
        if (saved) setPreferredApp(saved);
      })
      .catch(() => undefined);
  }, []);

  const handleSelectAiApp = (app: PreferredAiApp): void => {
    setPreferredApp(app);
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      void setStorageValue('preferredAiApp', app).catch(() => undefined);
    }
  };

  const handleLaunchAiThread = (item: NexusActivityItem): void => {
    const prompt = buildNexusActivityPrompt(item);
    const { url, truncated } = buildAiThreadUrl(preferredApp, prompt);
    const appMeta = AI_APPS.find((entry) => entry.id === preferredApp) ?? AI_APPS[0];

    if (!appMeta.supportsQuery || truncated) {
      void copyText(prompt, ownerDocument).then((copied) => {
        if (!appMeta.supportsQuery) {
          onNotify?.(
            copied
              ? `Prompt copiado; pégalo en ${appMeta.label}.`
              : `Abriendo ${appMeta.label}. Usa «Copiar prompt» para pegarlo.`
          );
        } else if (copied) {
          onNotify?.(`Instrucciones extensas copiadas al portapapeles para ${appMeta.label}.`);
        }
      });
    } else {
      onNotify?.(`Abriendo hilo en ${appMeta.label}…`);
    }

    const view = ownerDocument?.defaultView ?? window;
    view.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyPrompt = (item: NexusActivityItem): void => {
    const prompt = buildNexusActivityPrompt(item);
    void copyText(prompt, ownerDocument).then((copied) => {
      onNotify?.(
        copied
          ? 'Prompt con instrucciones copiado al portapapeles.'
          : 'No se pudo copiar al portapapeles.'
      );
    });
  };

  const pendingActivities = useMemo(
    () => (nexus ? filterNexusActivities(nexus.activities, { status: 'pending' }, nowDate) : []),
    [nexus, nowDate]
  );

  const visibleActivities = useMemo(() => {
    if (!nexus) return [];
    const list =
      filter === 'pending'
        ? pendingActivities
        : filterNexusActivities(nexus.activities, { status: 'all' }, nowDate);
    return list.slice(0, 8);
  }, [filter, nexus, nowDate, pendingActivities]);

  const currentAppLabel = AI_APPS.find((a) => a.id === preferredApp)?.label ?? 'ChatGPT';

  return (
    <Card data-slot="nexus-activities-card" className="st-nexus-card">
      <CardHeader className="st-nexus-header">
        <div className="st-nexus-title-row">
          <div className="st-nexus-title-copy">
            <CardTitle>Actividades en Nexus</CardTitle>
            <CardDescription>
              {nexus
                ? `${nexus.courses.length} ${nexus.courses.length === 1 ? 'curso activo' : 'cursos activos'} sincronizados`
                : 'Sincronización local al abrir Nexus desde SIASE'}
            </CardDescription>
          </div>
          {nexus ? (
            <Badge variant={pendingActivities.length > 0 ? 'gold' : 'success'}>
              {pendingActivities.length > 0
                ? `${pendingActivities.length} ${pendingActivities.length === 1 ? 'pendiente' : 'pendientes'}`
                : 'Al día'}
            </Badge>
          ) : null}
        </div>

        {nexus && nexus.activities.length > 0 ? (
          <div className="st-nexus-toolbar">
            <div
              className="st-nexus-filters"
              role="group"
              aria-label="Filtrar actividades de Nexus"
            >
              <button
                type="button"
                className={`st-filter-chip ${filter === 'pending' ? 'is-active' : ''}`}
                aria-pressed={filter === 'pending'}
                onClick={() => setFilter('pending')}
              >
                Pendientes ({pendingActivities.length})
              </button>
              <button
                type="button"
                className={`st-filter-chip ${filter === 'all' ? 'is-active' : ''}`}
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                Todas ({nexus.activities.length})
              </button>
            </div>

            <div className="st-nexus-ai-picker" role="group" aria-label="App preferida de IA">
              <span className="st-nexus-ai-label">IA:</span>
              {AI_APPS.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  className={`st-filter-chip ${preferredApp === app.id ? 'is-active' : ''}`}
                  aria-pressed={preferredApp === app.id}
                  onClick={() => handleSelectAiApp(app.id)}
                >
                  {app.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="st-nexus-body">
        {!nexus ? (
          <p className="st-nexus-empty">
            Abre Nexus una vez desde el selector de carrera para ver aquí tus cursos, instrucciones
            y entregas pendientes sin salir de SIASE.
          </p>
        ) : visibleActivities.length === 0 ? (
          <div className="st-nexus-empty-row">
            <CheckCircle2 size={18} strokeWidth={1.85} aria-hidden="true" />
            <span>Sin actividades pendientes en tus cursos de Nexus.</span>
          </div>
        ) : (
          <ul className="st-nexus-list">
            {visibleActivities.map((item) => {
              const key = `${item.courseId}-${item.id}`;
              const isExpanded = expandedKey === key;
              const urgency = getUrgencyBadge(item, nowMs);
              return (
                <li key={key} className="st-nexus-item">
                  <div className="st-nexus-item-row">
                    <button
                      type="button"
                      className="st-nexus-item-toggle"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedKey(isExpanded ? null : key)}
                    >
                      <div className="st-nexus-item-main">
                        <span className="st-nexus-item-title">{item.title}</span>
                        <span className="st-nexus-item-meta">
                          {item.courseName}
                          {item.stageName ? ` · ${item.stageName}` : ''}
                          {item.weight !== undefined ? ` · ${item.weight}%` : ''}
                        </span>
                      </div>
                      <div className="st-nexus-item-side">
                        <div className="st-nexus-badges">
                          <Badge variant="outline">{KIND_LABELS[item.kind]}</Badge>
                          <Badge variant={urgency.variant}>{urgency.label}</Badge>
                        </div>
                        <span className="st-nexus-due st-tabular">
                          <CalendarClock size={12} strokeWidth={1.85} aria-hidden="true" />
                          {formatDueDate(item.dueDate ?? item.endDate)}
                          {isExpanded ? (
                            <ChevronUp size={14} strokeWidth={1.85} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={14} strokeWidth={1.85} aria-hidden="true" />
                          )}
                        </span>
                      </div>
                    </button>
                  </div>

                  {isExpanded ? (
                    <div className="st-nexus-detail" data-slot="nexus-activity-detail">
                      <p className="st-nexus-instructions">
                        {item.instructions ||
                          'Nexus no incluye instrucciones escritas para esta actividad.'}
                      </p>
                      <div className="st-nexus-detail-actions">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleLaunchAiThread(item)}
                        >
                          <Sparkles size={14} strokeWidth={1.85} aria-hidden="true" />
                          <span>Abrir en {currentAppLabel}</span>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleCopyPrompt(item)}>
                          <Copy size={14} strokeWidth={1.85} aria-hidden="true" />
                          <span>Copiar prompt</span>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <a
          className="st-settings-link"
          href="https://plataformanexus.uanl.mx/"
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
          <span>Abrir Nexus</span>
        </a>
      </CardContent>
    </Card>
  );
}
