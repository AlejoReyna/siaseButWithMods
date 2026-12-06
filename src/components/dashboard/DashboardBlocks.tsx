import { ArrowUpRight, RefreshCw } from 'lucide-react';
import type { DashboardMetricsSummary, DashboardSnapshotData } from '@/utils/threads-adapter';
import { delegateNativeAction, findMenuLink } from '@/utils/threads-adapter';
import { Button } from '@/components/ui/primitives';
import { SectionCards } from './SectionCards';
import { ChartAreaInteractive } from './ChartAreaInteractive';
import { AcademicDataTable } from './AcademicDataTable';
import { NexusActivitiesCard } from './NexusActivitiesCard';

export interface DashboardBlocksProps {
  data: DashboardSnapshotData;
  metrics: DashboardMetricsSummary;
  ownerDocument: Document;
  isSyncing: boolean;
  onSync: () => void;
  onOpenSchedule: () => void;
  onOpenNotices: () => void;
  onOpenProcedures: () => void;
  onNotify?: (message: string) => void;
}

export function DashboardBlocks({
  data,
  metrics,
  ownerDocument,
  isSyncing,
  onSync,
  onOpenSchedule,
  onOpenNotices,
  onOpenProcedures,
  onNotify
}: DashboardBlocksProps) {
  const importantNoticesCount = data.notices.filter((item) => item.important).length;
  const quickLinks = [
    { label: 'Horario', item: findMenuLink(data.menuItems, /horario|echalm01/i) },
    { label: 'Calificaciones', item: findMenuLink(data.menuItems, /calificaci|econcfs01/i) },
    { label: 'Kardex', item: findMenuLink(data.menuItems, /kardex|econkdx01/i) },
    { label: 'Créditos', item: findMenuLink(data.menuItems, /cr[eé]dito|escreditomaterias/i) }
  ].filter((entry): entry is { label: string; item: NonNullable<typeof entry.item> } =>
    Boolean(entry.item)
  );

  return (
    <section
      data-slot="dashboard-blocks"
      className="st-dashboard-blocks"
      aria-label="Dashboard académico"
    >
      <div className="st-dashboard-toolbar">
        <div className="st-dashboard-toolbar-copy">
          <h2 className="st-dashboard-heading">Resumen académico</h2>
          <p className="st-dashboard-subheading">
            Métricas, evolución por semestre y registro de materias en tiempo real
          </p>
        </div>

        <div className="st-dashboard-toolbar-actions">
          {quickLinks.map(({ label, item }) => (
            <button
              key={item.id}
              type="button"
              className="st-quick-pill"
              onClick={() => delegateNativeAction(item, ownerDocument)}
            >
              <span>{label}</span>
              <ArrowUpRight size={13} strokeWidth={1.85} aria-hidden="true" />
            </button>
          ))}
          {quickLinks.length === 0 ? (
            <button type="button" className="st-quick-pill" onClick={onOpenProcedures}>
              <span>Ver trámites</span>
              <ArrowUpRight size={13} strokeWidth={1.85} aria-hidden="true" />
            </button>
          ) : null}
          <Button variant="outline" size="sm" onClick={onSync} disabled={isSyncing}>
            <RefreshCw size={14} strokeWidth={1.85} className={isSyncing ? 'st-spin' : undefined} />
            {isSyncing ? 'Sincronizando…' : 'Sincronizar'}
          </Button>
        </div>
      </div>

      <SectionCards
        metrics={metrics}
        noticesCount={data.notices.length}
        importantNoticesCount={importantNoticesCount}
        onOpenSchedule={onOpenSchedule}
        onOpenNotices={onOpenNotices}
      />

      <NexusActivitiesCard nexus={data.nexus} ownerDocument={ownerDocument} onNotify={onNotify} />

      <ChartAreaInteractive metrics={metrics} onSync={onSync} isSyncing={isSyncing} />

      <AcademicDataTable
        grades={data.grades}
        kardex={data.kardex}
        schedule={data.schedule}
        menuItems={data.menuItems}
        ownerDocument={ownerDocument}
      />
    </section>
  );
}
