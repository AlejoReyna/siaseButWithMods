import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarDays, Home, Menu, Search, UserRound } from 'lucide-react';
import type { HeaderNavLink } from '@/utils/parser/header-account-links';
import { computeDashboardMetrics, type DashboardSnapshotData } from '@/utils/threads-adapter';
import { ErrorBlock, FeedSkeleton, Separator } from '@/components/ui/primitives';
import { DashboardBlocks } from '@/components/dashboard/DashboardBlocks';
import { NoticeFeed } from './NoticeFeed';
import { ProceduresView } from './ProceduresView';
import { ProfileView } from './ProfileView';
import { ScheduleView } from './ScheduleView';
import { SiaseNavDrawer } from './SiaseNavDrawer';
import { isMenuModule, useModuleMenu } from './useModuleMenu';

export type ThreadsTabId = 'inicio' | 'tramites' | 'horario' | 'avisos' | 'perfil';
export type ThemePreference = 'auto' | 'light' | 'dark';

export interface SiaseThreadsAppProps {
  data: DashboardSnapshotData;
  planCode: string;
  ownerDocument: Document;
  themePreference: ThemePreference;
  mcpEnabled?: boolean;
  isLoading: boolean;
  isSyncing: boolean;
  syncError: string | null;
  moduleLinks?: HeaderNavLink[];
  serviceLinks?: HeaderNavLink[];
  accountLinks?: HeaderNavLink[];
  logoutLink?: HeaderNavLink | null;
  onSync: () => void;
  onToggleSaveNotice: (noticeId: string) => void;
  onCycleTheme: () => void;
  onToggleEnhancements?: () => void;
  onToggleMcp?: (next: boolean) => void;
  onSelectPhotoFile: (file: File) => Promise<void>;
  onRemovePhoto: () => Promise<void>;
}

const SECTION_TITLES: Record<ThreadsTabId, string> = {
  inicio: 'Inicio',
  tramites: 'Trámites',
  horario: 'Horario',
  avisos: 'Avisos',
  perfil: 'Perfil'
};

export function SiaseThreadsApp({
  data,
  planCode,
  ownerDocument,
  themePreference,
  mcpEnabled = false,
  isLoading,
  isSyncing,
  syncError,
  moduleLinks = [],
  serviceLinks = [],
  accountLinks = [],
  logoutLink = null,
  onSync,
  onToggleSaveNotice,
  onCycleTheme,
  onToggleEnhancements,
  onToggleMcp,
  onSelectPhotoFile,
  onRemovePhoto
}: SiaseThreadsAppProps) {
  const [activeTab, setActiveTab] = useState<ThreadsTabId>('inicio');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const metrics = useMemo(() => computeDashboardMetrics(data), [data]);
  const menuModules = useMemo(() => moduleLinks.filter(isMenuModule), [moduleLinks]);
  const { moduleMenu, selectModule } = useModuleMenu(ownerDocument);

  useEffect(() => {
    const view = ownerDocument.defaultView;
    if (!view) return;
    const handleScroll = (): void => {
      setScrolled(view.scrollY > 8);
    };
    handleScroll();
    view.addEventListener('scroll', handleScroll, { passive: true });
    return () => view.removeEventListener('scroll', handleScroll);
  }, [ownerDocument]);

  useEffect(() => {
    if (!toastMessage) return;
    const view = ownerDocument.defaultView ?? window;
    const timer = view.setTimeout(() => setToastMessage(null), 2600);
    return () => view.clearTimeout(timer);
  }, [ownerDocument, toastMessage]);

  const navigateTab = (next: ThreadsTabId): void => {
    if (next === activeTab) return;
    setActiveTab(next);
    ownerDocument.defaultView?.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openModule = (module: HeaderNavLink): void => {
    selectModule(module);
    navigateTab('tramites');
  };

  const isWideTab = activeTab === 'inicio' || activeTab === 'horario';

  return (
    <div className="st-app" data-theme={themePreference === 'auto' ? undefined : themePreference}>
      <header className={`st-header ${scrolled ? 'is-scrolled' : ''}`} role="banner">
        <div className="st-header-inner">
          <div className="st-header-left">
            <button
              type="button"
              className="st-icon-btn st-burger-btn"
              aria-label="Abrir menú de SIASE"
              aria-expanded={drawerOpen}
              aria-haspopup="dialog"
              onClick={() => setDrawerOpen((current) => !current)}
            >
              <Menu size={22} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>

          <div className="st-header-center">
            <span className="st-header-title">{SECTION_TITLES[activeTab]}</span>
          </div>

          <div className="st-header-right" aria-hidden="true" />
        </div>
      </header>

      <SiaseNavDrawer
        open={drawerOpen}
        activeTab={activeTab}
        data={data}
        moduleLinks={moduleLinks}
        serviceLinks={serviceLinks}
        accountLinks={accountLinks}
        logoutLink={logoutLink}
        themePreference={themePreference}
        ownerDocument={ownerDocument}
        onClose={() => setDrawerOpen(false)}
        activeModuleHref={moduleMenu?.module.href ?? null}
        onSelectTab={navigateTab}
        onSelectModule={openModule}
        onCycleTheme={onCycleTheme}
        onToggleEnhancements={onToggleEnhancements}
      />

      <main className={`st-main ${isWideTab ? 'st-main--wide' : 'st-main--column'}`}>
        {syncError ? (
          <div className="st-error-wrap">
            <ErrorBlock description={syncError} onRetry={onSync} />
          </div>
        ) : null}

        {isLoading ? (
          <FeedSkeleton count={3} />
        ) : (
          <>
            {activeTab === 'inicio' ? (
              <div className="st-home-stack">
                <DashboardBlocks
                  data={data}
                  metrics={metrics}
                  ownerDocument={ownerDocument}
                  isSyncing={isSyncing}
                  onSync={onSync}
                  onOpenSchedule={() => navigateTab('horario')}
                  onOpenNotices={() => navigateTab('avisos')}
                  onOpenProcedures={() => navigateTab('tramites')}
                  onNotify={setToastMessage}
                />

                <Separator className="st-home-divider" />

                <section className="st-home-feed" aria-label="Avisos recientes de SIASE">
                  <div className="st-home-feed-header">
                    <div>
                      <h2 className="st-dashboard-heading">Avisos recientes</h2>
                      <p className="st-dashboard-subheading">
                        Publicaciones oficiales del portal sin ruido ni distracciones
                      </p>
                    </div>
                    {data.notices.length > 0 ? (
                      <button
                        type="button"
                        className="st-link-btn"
                        onClick={() => navigateTab('avisos')}
                      >
                        Ver todos ({data.notices.length})
                      </button>
                    ) : null}
                  </div>

                  <div className="st-column-framed">
                    <NoticeFeed
                      notices={data.notices.slice(0, 5)}
                      savedNoticeIds={data.savedNoticeIds}
                      ownerDocument={ownerDocument}
                      showFilters={false}
                      onToggleSave={onToggleSaveNotice}
                      onNotify={setToastMessage}
                      onOpenProcedures={() => navigateTab('tramites')}
                    />
                  </div>
                </section>
              </div>
            ) : null}

            {activeTab === 'tramites' ? (
              <ProceduresView
                items={data.menuItems}
                ownerDocument={ownerDocument}
                modules={menuModules}
                moduleMenu={moduleMenu}
                onSelectModule={selectModule}
              />
            ) : null}

            {activeTab === 'horario' ? (
              <ScheduleView
                schedule={data.schedule}
                menuItems={data.menuItems}
                ownerDocument={ownerDocument}
                isSyncing={isSyncing}
                onSync={onSync}
              />
            ) : null}

            {activeTab === 'avisos' ? (
              <NoticeFeed
                notices={data.notices}
                savedNoticeIds={data.savedNoticeIds}
                ownerDocument={ownerDocument}
                showFilters={true}
                onToggleSave={onToggleSaveNotice}
                onNotify={setToastMessage}
                onOpenProcedures={() => navigateTab('tramites')}
              />
            ) : null}

            {activeTab === 'perfil' ? (
              <ProfileView
                data={data}
                metrics={metrics}
                planCode={planCode}
                ownerDocument={ownerDocument}
                mcpEnabled={mcpEnabled}
                onToggleMcp={onToggleMcp}
                onToggleSaveNotice={onToggleSaveNotice}
                onNotify={setToastMessage}
                onOpenSchedule={() => navigateTab('horario')}
                onOpenNotices={() => navigateTab('avisos')}
                onOpenProcedures={() => navigateTab('tramites')}
                onSelectPhotoFile={onSelectPhotoFile}
                onRemovePhoto={onRemovePhoto}
              />
            ) : null}
          </>
        )}
      </main>

      <nav className="st-bottom-nav" aria-label="Barra de navegación móvil">
        <div className="st-bottom-nav-inner">
          <button
            type="button"
            className={`st-nav-item ${activeTab === 'inicio' ? 'is-active' : ''}`}
            aria-label="Inicio"
            aria-current={activeTab === 'inicio' ? 'page' : undefined}
            onClick={() => navigateTab('inicio')}
          >
            <Home size={24} strokeWidth={activeTab === 'inicio' ? 2.2 : 1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`st-nav-item ${activeTab === 'tramites' ? 'is-active' : ''}`}
            aria-label="Trámites"
            aria-current={activeTab === 'tramites' ? 'page' : undefined}
            onClick={() => navigateTab('tramites')}
          >
            <Search
              size={24}
              strokeWidth={activeTab === 'tramites' ? 2.2 : 1.85}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            className={`st-nav-item st-nav-item--center ${activeTab === 'horario' ? 'is-active' : ''}`}
            aria-label="Horario"
            aria-current={activeTab === 'horario' ? 'page' : undefined}
            onClick={() => navigateTab('horario')}
          >
            <span className="st-nav-pill">
              <CalendarDays
                size={24}
                strokeWidth={activeTab === 'horario' ? 2.2 : 1.85}
                aria-hidden="true"
              />
            </span>
          </button>

          <button
            type="button"
            className={`st-nav-item ${activeTab === 'avisos' ? 'is-active' : ''}`}
            aria-label="Avisos"
            aria-current={activeTab === 'avisos' ? 'page' : undefined}
            onClick={() => navigateTab('avisos')}
          >
            <span className="st-nav-icon-wrap">
              <Bell
                size={24}
                strokeWidth={activeTab === 'avisos' ? 2.2 : 1.85}
                aria-hidden="true"
              />
              {data.notices.length > 0 ? <span className="st-nav-dot" aria-hidden="true" /> : null}
            </span>
          </button>

          <button
            type="button"
            className={`st-nav-item ${activeTab === 'perfil' ? 'is-active' : ''}`}
            aria-label="Perfil"
            aria-current={activeTab === 'perfil' ? 'page' : undefined}
            onClick={() => navigateTab('perfil')}
          >
            <UserRound
              size={24}
              strokeWidth={activeTab === 'perfil' ? 2.2 : 1.85}
              aria-hidden="true"
            />
          </button>
        </div>
      </nav>

      {toastMessage ? (
        <div className="st-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      ) : null}
    </div>
  );
}
