import { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, FileText, MoreHorizontal, Share2, X } from 'lucide-react';
import { Badge, EmptyBlock } from '@/components/ui/primitives';
import { delegateNativeAction, type ThreadsNotice } from '@/utils/threads-adapter';

export interface NoticeFeedProps {
  notices: ThreadsNotice[];
  savedNoticeIds: string[];
  ownerDocument: Document;
  showFilters?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onToggleSave: (noticeId: string) => void;
  onNotify: (message: string) => void;
  onOpenProcedures?: () => void;
}

export function NoticeFeed({
  notices,
  savedNoticeIds,
  ownerDocument,
  showFilters = true,
  emptyTitle = 'No hay avisos nuevos',
  emptyDescription = 'Cuando tu facultad o el Departamento Escolar publiquen avisos en SIASE aparecerán aquí.',
  onToggleSave,
  onNotify,
  onOpenProcedures
}: NoticeFeedProps) {
  const [selectedDepartment, setSelectedDepartment] = useState<string>('Todos');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [sheetNotice, setSheetNotice] = useState<ThreadsNotice | null>(null);

  const savedSet = useMemo(() => new Set(savedNoticeIds), [savedNoticeIds]);

  const departments = useMemo(() => {
    const unique = Array.from(new Set(notices.map((notice) => notice.department)));
    return ['Todos', ...unique];
  }, [notices]);

  const filteredNotices = useMemo(() => {
    if (selectedDepartment === 'Todos') return notices;
    return notices.filter((notice) => notice.department === selectedDepartment);
  }, [notices, selectedDepartment]);

  const handleOpen = (notice: ThreadsNotice): void => {
    const opened = delegateNativeAction(notice, ownerDocument);
    if (!opened) {
      onNotify('Este aviso es informativo y no tiene enlace adicional.');
    }
  };

  const handleShare = async (notice: ThreadsNotice): Promise<void> => {
    const shareText = `${notice.department}: ${notice.title ? `${notice.title} — ` : ''}${notice.body}`;
    const url = notice.href && notice.href !== '#' ? notice.href : ownerDocument.location?.href;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: notice.department, text: shareText, url });
        onNotify('Aviso compartido.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          url && url !== '#' ? `${shareText}\n${url}` : shareText
        );
        onNotify('Enlace del aviso copiado.');
        return;
      }
    } catch {
      // Fall through to gentle toast if user cancels share or clipboard is restricted.
    }
    onNotify('Aviso listo para compartir desde SIASE.');
  };

  return (
    <div data-slot="notice-feed" className="st-feed">
      {showFilters && departments.length > 2 ? (
        <div className="st-filter-row" role="tablist" aria-label="Filtrar avisos por dependencia">
          {departments.map((department) => (
            <button
              key={department}
              type="button"
              role="tab"
              aria-selected={selectedDepartment === department}
              className={`st-filter-pill ${selectedDepartment === department ? 'is-active' : ''}`}
              onClick={() => setSelectedDepartment(department)}
            >
              {department}
            </button>
          ))}
        </div>
      ) : null}

      {filteredNotices.length === 0 ? (
        <EmptyBlock
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={onOpenProcedures ? 'Explorar trámites' : undefined}
          onAction={onOpenProcedures}
        />
      ) : (
        filteredNotices.map((notice) => {
          const isSaved = savedSet.has(notice.id);
          const isExpanded = Boolean(expandedIds[notice.id]);
          const isLong = notice.body.length > 155;

          return (
            <article key={notice.id} className="st-post" data-notice-id={notice.id}>
              <div className="st-post-grid">
                <div className={`st-avatar st-avatar--${notice.departmentTone}`} aria-hidden="true">
                  {notice.departmentAbbr}
                </div>

                <div className="st-post-content">
                  <header className="st-post-header">
                    <div className="st-post-meta">
                      <span className="st-post-author">{notice.department}</span>
                      <span className="st-post-date">{notice.date}</span>
                    </div>
                    <button
                      type="button"
                      className="st-more-btn"
                      aria-label={`Más opciones para aviso de ${notice.department}`}
                      onClick={() => setSheetNotice(notice)}
                    >
                      <MoreHorizontal size={18} strokeWidth={1.85} aria-hidden="true" />
                    </button>
                  </header>

                  {notice.important || notice.deadline ? (
                    <div className="st-post-badges">
                      {notice.important ? <Badge variant="blue">Importante</Badge> : null}
                      {notice.deadline ? (
                        <Badge variant="gold">Fecha límite · {notice.deadline}</Badge>
                      ) : null}
                    </div>
                  ) : null}

                  {notice.title && notice.title !== notice.body ? (
                    <h3 className="st-post-title">{notice.title}</h3>
                  ) : null}

                  <p className={`st-post-body ${!isExpanded && isLong ? 'is-clamped' : ''}`}>
                    {notice.body}
                  </p>

                  {isLong ? (
                    <button
                      type="button"
                      className="st-see-more"
                      onClick={() =>
                        setExpandedIds((current) => ({
                          ...current,
                          [notice.id]: !current[notice.id]
                        }))
                      }
                    >
                      {isExpanded ? 'Ver menos' : 'Ver más'}
                    </button>
                  ) : null}

                  {notice.image ? (
                    <button
                      type="button"
                      className="st-media-card"
                      onClick={() => handleOpen(notice)}
                    >
                      <img
                        src={notice.image}
                        alt={notice.imageAlt || notice.department}
                        loading="lazy"
                      />
                    </button>
                  ) : null}

                  {notice.attachment ? (
                    <button
                      type="button"
                      className="st-attachment-card"
                      onClick={() => handleOpen(notice)}
                    >
                      <span className="st-attachment-icon" aria-hidden="true">
                        <FileText size={18} strokeWidth={1.85} />
                      </span>
                      <span className="st-attachment-copy">
                        <strong>{notice.attachment.title}</strong>
                        <span>
                          {notice.attachment.kind} · {notice.attachment.meta}
                        </span>
                      </span>
                      <ExternalLink size={16} strokeWidth={1.85} aria-hidden="true" />
                    </button>
                  ) : null}

                  <footer className="st-post-actions" aria-label="Acciones del aviso">
                    <button
                      type="button"
                      className="st-action-btn"
                      onClick={() => handleOpen(notice)}
                    >
                      <ExternalLink size={17} strokeWidth={1.85} aria-hidden="true" />
                      <span>Abrir</span>
                    </button>

                    <button
                      type="button"
                      className={`st-action-btn ${isSaved ? 'is-saved' : ''}`}
                      aria-pressed={isSaved}
                      onClick={() => onToggleSave(notice.id)}
                    >
                      <Bookmark
                        size={17}
                        strokeWidth={1.85}
                        fill={isSaved ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                      <span>{isSaved ? 'Guardado' : 'Guardar'}</span>
                    </button>

                    <button
                      type="button"
                      className="st-action-btn"
                      onClick={() => void handleShare(notice)}
                    >
                      <Share2 size={17} strokeWidth={1.85} aria-hidden="true" />
                      <span>Compartir</span>
                    </button>
                  </footer>
                </div>
              </div>
            </article>
          );
        })
      )}

      {sheetNotice ? (
        <div
          className="st-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Opciones del aviso"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSheetNotice(null);
          }}
        >
          <div className="st-sheet">
            <div className="st-sheet-handle" aria-hidden="true" />
            <button
              type="button"
              className="st-sheet-action"
              onClick={() => {
                handleOpen(sheetNotice);
                setSheetNotice(null);
              }}
            >
              <ExternalLink size={18} strokeWidth={1.85} aria-hidden="true" />
              <span>Abrir aviso en SIASE</span>
            </button>
            <button
              type="button"
              className="st-sheet-action"
              onClick={() => {
                onToggleSave(sheetNotice.id);
                setSheetNotice(null);
              }}
            >
              <Bookmark
                size={18}
                strokeWidth={1.85}
                fill={savedSet.has(sheetNotice.id) ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span>{savedSet.has(sheetNotice.id) ? 'Quitar de guardados' : 'Guardar aviso'}</span>
            </button>
            <button
              type="button"
              className="st-sheet-action"
              onClick={() => {
                void handleShare(sheetNotice);
                setSheetNotice(null);
              }}
            >
              <Share2 size={18} strokeWidth={1.85} aria-hidden="true" />
              <span>Copiar enlace del aviso</span>
            </button>
            <button type="button" className="st-sheet-action" onClick={() => setSheetNotice(null)}>
              <X size={18} strokeWidth={1.85} aria-hidden="true" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
