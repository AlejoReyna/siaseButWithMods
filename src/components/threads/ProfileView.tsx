import { useMemo, useRef, useState } from 'react';
import { Camera, ExternalLink, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/primitives';
import {
  delegateNativeAction,
  findMenuLink,
  formatAcademicLabel,
  formatStudentDisplayName,
  studentInitialsFromName,
  type DashboardMetricsSummary,
  type DashboardSnapshotData
} from '@/utils/threads-adapter';
import { NoticeFeed } from './NoticeFeed';
import { SectionCards } from '@/components/dashboard/SectionCards';

export interface ProfileViewProps {
  data: DashboardSnapshotData;
  metrics: DashboardMetricsSummary;
  planCode: string;
  ownerDocument: Document;
  mcpEnabled?: boolean;
  onToggleMcp?: (next: boolean) => void;
  onToggleSaveNotice: (noticeId: string) => void;
  onNotify: (message: string) => void;
  onOpenSchedule: () => void;
  onOpenNotices: () => void;
  onOpenProcedures: () => void;
  onSelectPhotoFile: (file: File) => Promise<void>;
  onRemovePhoto: () => Promise<void>;
}

type ProfileTab = 'dashboard' | 'saved' | 'details';

export function ProfileView({
  data,
  metrics,
  planCode,
  ownerDocument,
  mcpEnabled = false,
  onToggleMcp,
  onToggleSaveNotice,
  onNotify,
  onOpenSchedule,
  onOpenNotices,
  onOpenProcedures,
  onSelectPhotoFile,
  onRemovePhoto
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('dashboard');
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const displayName = formatStudentDisplayName(data.studentInfo?.name);
  const program = formatAcademicLabel(data.studentInfo?.program);
  const faculty = formatAcademicLabel(data.studentInfo?.faculty || data.studentInfo?.institution);
  const matricula = data.studentInfo?.matricula?.trim();
  const initials = studentInitialsFromName(data.studentInfo?.name);

  const savedNotices = useMemo(() => {
    const savedSet = new Set(data.savedNoticeIds);
    return data.notices.filter((notice) => savedSet.has(notice.id));
  }, [data.notices, data.savedNoticeIds]);

  // Only show real academic stats that SIASE has actually exposed (never invent values)
  const academicStats = useMemo(() => {
    const parts: Array<{ label: string; value: string }> = [];
    if (metrics.semesterLabel) {
      parts.push({ label: 'Semestre', value: metrics.semesterLabel });
    }
    if (metrics.averageNumeric !== undefined) {
      parts.push({ label: 'Promedio', value: metrics.averageNumeric.toFixed(2) });
    }
    if (
      data.kardex?.approvedCredits !== undefined &&
      data.kardex?.totalCredits !== undefined &&
      data.kardex.totalCredits > 0
    ) {
      parts.push({
        label: 'Créditos',
        value: `${data.kardex.approvedCredits}/${data.kardex.totalCredits}`
      });
    }
    return parts;
  }, [
    data.kardex?.approvedCredits,
    data.kardex?.totalCredits,
    metrics.averageNumeric,
    metrics.semesterLabel
  ]);

  const kardexLink = findMenuLink(data.menuItems, /kardex|econkdx01/i);
  const statusLink = findMenuLink(data.menuItems, /situaci|ecsitest01/i);

  return (
    <section data-slot="profile-view" className="st-profile" aria-label="Perfil del alumno">
      <div className="st-profile-head">
        <div className="st-profile-identity">
          <div className="st-profile-copy">
            <h1 className="st-profile-name">{displayName}</h1>
            <p className="st-profile-handle">
              {matricula ? `Matrícula ${matricula}` : 'Matrícula por sincronizar'}
            </p>
          </div>

          <div className="st-profile-avatar-wrap">
            <button
              type="button"
              className={`st-profile-avatar ${data.profilePhotoDataUrl ? 'has-photo' : ''}`}
              aria-label="Cambiar foto de perfil local"
              disabled={photoBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {data.profilePhotoDataUrl ? (
                <img src={data.profilePhotoDataUrl} alt={displayName} />
              ) : (
                <span>{initials}</span>
              )}
              <span className="st-profile-avatar-badge" aria-hidden="true">
                <Camera size={13} strokeWidth={2} />
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (!file.type.startsWith('image/')) {
                  onNotify('Selecciona un archivo de imagen válido.');
                  return;
                }
                setPhotoBusy(true);
                void onSelectPhotoFile(file)
                  .then(() => onNotify('Foto guardada localmente en este dispositivo.'))
                  .catch(() => onNotify('No se pudo guardar la imagen.'))
                  .finally(() => setPhotoBusy(false));
              }}
            />
          </div>
        </div>

        {program ? <p className="st-profile-bio">{program}</p> : null}

        <div className="st-profile-chips">
          {planCode ? <span className="st-chip">Plan {planCode}</span> : null}
          {faculty ? <span className="st-chip">{faculty}</span> : null}
          {data.studentStatus?.label ? (
            <Badge variant="blue" className="st-chip-badge">
              {data.studentStatus.label}
            </Badge>
          ) : null}
          {data.profilePhotoDataUrl ? (
            <button
              type="button"
              className="st-chip st-chip--button"
              onClick={() => {
                void onRemovePhoto().then(() => onNotify('Foto eliminada.'));
              }}
            >
              <Trash2 size={13} strokeWidth={1.85} aria-hidden="true" />
              <span>Quitar foto</span>
            </button>
          ) : null}
        </div>

        {academicStats.length > 0 ? (
          <div className="st-profile-stats" aria-label="Cifras académicas">
            {academicStats.map((stat, index) => (
              <span key={stat.label} className="st-profile-stat">
                {index > 0 ? (
                  <span className="st-stat-dot" aria-hidden="true">
                    ·
                  </span>
                ) : null}
                <strong>{stat.value}</strong> {stat.label}
              </span>
            ))}
          </div>
        ) : null}

        <div className="st-profile-actions">
          <Button
            variant="primary"
            onClick={() => {
              if (kardexLink) {
                delegateNativeAction(kardexLink, ownerDocument);
              } else {
                onOpenProcedures();
              }
            }}
          >
            {kardexLink ? 'Abrir Kardex' : 'Ver trámites'}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (statusLink) {
                delegateNativeAction(statusLink, ownerDocument);
              } else {
                onOpenSchedule();
              }
            }}
          >
            {statusLink ? 'Situación UANL' : 'Ver horario'}
          </Button>
        </div>
      </div>

      <div className="st-tabs" role="tablist" aria-label="Secciones del perfil">
        {(
          [
            { id: 'dashboard', label: 'Dashboard' },
            { id: 'saved', label: `Guardados (${savedNotices.length})` },
            { id: 'details', label: 'Detalles' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className="st-tab"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' ? (
        <div className="st-profile-panel">
          <SectionCards
            metrics={metrics}
            noticesCount={data.notices.length}
            importantNoticesCount={data.notices.filter((item) => item.important).length}
            onOpenSchedule={onOpenSchedule}
            onOpenNotices={onOpenNotices}
          />
        </div>
      ) : null}

      {activeTab === 'saved' ? (
        <NoticeFeed
          notices={savedNotices}
          savedNoticeIds={data.savedNoticeIds}
          ownerDocument={ownerDocument}
          showFilters={false}
          emptyTitle="Sin avisos guardados"
          emptyDescription="Toca Guardar en cualquier aviso oficial para tenerlo a la mano aquí."
          onToggleSave={onToggleSaveNotice}
          onNotify={onNotify}
          onOpenProcedures={onOpenNotices}
        />
      ) : null}

      {activeTab === 'details' ? (
        <div className="st-profile-panel">
          <Card>
            <CardHeader>
              <CardTitle>Datos escolares en sesión</CardTitle>
            </CardHeader>
            <CardContent className="st-detail-list">
              <div className="st-detail-row">
                <span>Nombre</span>
                <strong>{displayName}</strong>
              </div>
              <div className="st-detail-row">
                <span>Matrícula</span>
                <strong className="st-tabular">{matricula || 'Por sincronizar'}</strong>
              </div>
              <div className="st-detail-row">
                <span>Carrera</span>
                <strong>{program || 'Por sincronizar'}</strong>
              </div>
              {faculty ? (
                <div className="st-detail-row">
                  <span>Dependencia / Facultad</span>
                  <strong>{faculty}</strong>
                </div>
              ) : null}
              {planCode ? (
                <div className="st-detail-row">
                  <span>Plan de estudios</span>
                  <strong className="st-tabular">{planCode}</strong>
                </div>
              ) : null}
              <div className="st-detail-row">
                <span>Situación</span>
                <strong>{metrics.statusLabel}</strong>
              </div>
              {statusLink ? (
                <div className="st-detail-action">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => delegateNativeAction(statusLink, ownerDocument)}
                  >
                    <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
                    Consultar credencial y situación oficial
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="st-settings-card" data-slot="mcp-settings-card">
            <CardHeader>
              <CardTitle>Ajustes</CardTitle>
            </CardHeader>
            <CardContent className="st-detail-list">
              <div className="st-settings-row">
                <div className="st-settings-copy">
                  <strong>Permitir que mi IA lea mis datos (MCP)</strong>
                  <p className="st-settings-desc">
                    Permite que clientes MCP locales (como Claude Desktop, Gemini CLI, Codex o
                    Cursor) lean solo los datos ya sincronizados en este navegador. Tus datos nunca
                    salen de tu computadora.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mcpEnabled}
                  aria-label="Permitir que mi IA lea mis datos (MCP)"
                  className={`st-switch ${mcpEnabled ? 'is-checked' : ''}`}
                  onClick={() => {
                    const next = !mcpEnabled;
                    onToggleMcp?.(next);
                    onNotify(
                      next ? 'Puente MCP activado en este navegador.' : 'Puente MCP desactivado.'
                    );
                  }}
                >
                  <span className="st-switch-thumb" aria-hidden="true" />
                </button>
              </div>
              <a
                className="st-settings-link"
                href="https://github.com/AlejoReyna/siase-mcp#readme"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
                <span>Cómo conectar tu IA con siase-mcp</span>
              </a>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </section>
  );
}
