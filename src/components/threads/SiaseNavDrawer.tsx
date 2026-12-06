import { useEffect } from 'react';
import {
  Bell,
  CalendarDays,
  ExternalLink,
  Home,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Search,
  Sun,
  UserRound
} from 'lucide-react';
import type { HeaderNavLink } from '@/utils/parser/header-account-links';
import { delegateNativeAction, type DashboardSnapshotData } from '@/utils/threads-adapter';
import type { ThemePreference, ThreadsTabId } from './SiaseThreadsApp';
import { isBaseModule, isMenuModule } from './useModuleMenu';

export interface SiaseNavDrawerProps {
  open: boolean;
  activeTab: ThreadsTabId;
  data: DashboardSnapshotData;
  moduleLinks: HeaderNavLink[];
  serviceLinks: HeaderNavLink[];
  accountLinks: HeaderNavLink[];
  logoutLink: HeaderNavLink | null;
  themePreference: ThemePreference;
  ownerDocument: Document;
  /** Módulo cuyo menú se muestra en Trámites; `null` = menú inicial (Escolar). */
  activeModuleHref?: string | null;
  onClose: () => void;
  onSelectTab: (tab: ThreadsTabId) => void;
  /** Abre el menú de un módulo (Tesorería, AFI…) en la vista Trámites. */
  onSelectModule?: (module: HeaderNavLink) => void;
  onCycleTheme: () => void;
  onToggleEnhancements?: () => void;
}

function opensNewWindow(link: HeaderNavLink): boolean {
  return link.target === '_new' || link.target === '_blank';
}

/**
 * Menú lateral compacto: todo cabe en 100dvh sin scroll. El catálogo completo
 * de servicios del menú izquierdo de SIASE vive en la vista «Trámites» (con
 * búsqueda), y matrícula, promedio y «Sincronizar» viven en «Inicio», así que
 * no se repiten aquí.
 */
export function SiaseNavDrawer({
  open,
  activeTab,
  data,
  moduleLinks,
  serviceLinks,
  accountLinks,
  logoutLink,
  themePreference,
  ownerDocument,
  activeModuleHref = null,
  onClose,
  onSelectTab,
  onSelectModule,
  onCycleTheme,
  onToggleEnhancements
}: SiaseNavDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const view = ownerDocument.defaultView ?? window;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    view.addEventListener('keydown', handleKeyDown);
    return () => view.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open, ownerDocument]);

  if (!open) return null;

  const portalLinks = [...moduleLinks, ...serviceLinks];
  const themeLabel =
    themePreference === 'dark' ? 'Oscuro' : themePreference === 'light' ? 'Claro' : 'Automático';
  const ThemeIcon = themePreference === 'dark' ? Moon : themePreference === 'light' ? Sun : Monitor;

  const handleNavClick = (tab: ThreadsTabId): void => {
    onSelectTab(tab);
    onClose();
  };

  const handleLogout = (): void => {
    if (logoutLink) {
      delegateNativeAction(logoutLink, ownerDocument);
    }
    onClose();
  };

  return (
    <div
      data-slot="nav-drawer-backdrop"
      className="st-drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        data-slot="nav-drawer"
        className="st-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Menú de SIASE"
      >
        <div className="st-drawer-scroll">
          <nav className="st-drawer-primary" aria-label="Vistas principales">
            {(
              [
                { id: 'inicio', label: 'Inicio', icon: Home },
                { id: 'tramites', label: 'Trámites', icon: Search },
                { id: 'horario', label: 'Horario', icon: CalendarDays },
                { id: 'avisos', label: 'Avisos', icon: Bell, badge: data.notices.length },
                { id: 'perfil', label: 'Perfil', icon: UserRound }
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`st-drawer-nav-item ${isActive ? 'is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                >
                  <Icon size={19} strokeWidth={1.85} aria-hidden="true" />
                  <span className="st-drawer-nav-label">{item.label}</span>
                  {'badge' in item && item.badge > 0 ? (
                    <span className="st-drawer-nav-badge">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {portalLinks.length > 0 ? (
            <section className="st-drawer-section" aria-label="Módulos de SIASE">
              <h3 className="st-drawer-section-title">Módulos SIASE</h3>
              <ul className="st-drawer-chip-list">
                {portalLinks.map((link) => {
                  const external = opensNewWindow(link);
                  if (onSelectModule && isMenuModule(link)) {
                    const isActive = activeModuleHref
                      ? activeModuleHref === link.href
                      : activeTab === 'tramites' && isBaseModule(link);
                    return (
                      <li key={`${link.label}-${link.href}`}>
                        <button
                          type="button"
                          className={`st-drawer-chip ${isActive ? 'is-active' : ''}`}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => {
                            onSelectModule(link);
                            onClose();
                          }}
                        >
                          {link.label}
                        </button>
                      </li>
                    );
                  }
                  return (
                    <li key={`${link.label}-${link.href}`}>
                      <a
                        className="st-drawer-chip"
                        href={link.href}
                        target={link.target}
                        rel={external ? 'noopener noreferrer' : undefined}
                        onClick={() => onClose()}
                      >
                        <span>{link.label}</span>
                        {external ? (
                          <ExternalLink
                            size={12}
                            strokeWidth={1.85}
                            aria-label="Abre otra ventana"
                          />
                        ) : null}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>

        <footer className="st-drawer-footer">
          {accountLinks.length > 0 ? (
            <nav className="st-drawer-footer-links" aria-label="Cuenta SIASE">
              {accountLinks.map((link) => (
                <a
                  key={`${link.label}-${link.href}`}
                  href={link.href}
                  target={link.target}
                  onClick={() => onClose()}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          ) : null}

          <div className="st-drawer-actions">
            <button
              type="button"
              className="st-drawer-action"
              onClick={onCycleTheme}
              aria-label={`Tema: ${themeLabel}. Cambiar tema`}
              title={`Tema: ${themeLabel}`}
            >
              <ThemeIcon size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>{themeLabel}</span>
            </button>
            {onToggleEnhancements ? (
              <button
                type="button"
                className="st-drawer-action"
                onClick={onToggleEnhancements}
                aria-label="Ver SIASE original"
                title="Ver SIASE original"
              >
                <Palette size={16} strokeWidth={1.85} aria-hidden="true" />
                <span>Original</span>
              </button>
            ) : null}
            {logoutLink ? (
              <button
                type="button"
                className="st-drawer-action st-drawer-logout"
                onClick={handleLogout}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut size={16} strokeWidth={1.85} aria-hidden="true" />
                <span>Salir</span>
              </button>
            ) : null}
          </div>
        </footer>
      </aside>
    </div>
  );
}
