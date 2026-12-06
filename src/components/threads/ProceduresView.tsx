import { useMemo, useState } from 'react';
import {
  Award,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  GraduationCap,
  Landmark,
  Search,
  UserRound,
  X
} from 'lucide-react';
import type { MenuItem } from '@/types/menu';
import type { HeaderNavLink } from '@/utils/parser/header-account-links';
import { EmptyBlock, FeedSkeleton } from '@/components/ui/primitives';
import {
  delegateNativeAction,
  groupProcedures,
  type ProcedureCategoryId
} from '@/utils/threads-adapter';
import { isBaseModule, type ModuleMenuState } from './useModuleMenu';

export interface ProceduresViewProps {
  items: MenuItem[];
  ownerDocument: Document;
  /** Módulos del header que cargan su propio menú (Escolar, Tesorería, DGPPE…). */
  modules?: HeaderNavLink[];
  /** Menú del módulo elegido; `null` = menú inicial (Escolar). */
  moduleMenu?: ModuleMenuState | null;
  onSelectModule?: (module: HeaderNavLink | null) => void;
}

interface ProcedureGroupView {
  key: string;
  label: string;
  description: string;
  icon: JSX.Element;
  items: MenuItem[];
}

function CategoryIcon({ category }: { category: ProcedureCategoryId }) {
  switch (category) {
    case 'academico':
      return <GraduationCap size={19} strokeWidth={1.85} aria-hidden="true" />;
    case 'inscripcion':
      return <ClipboardCheck size={19} strokeWidth={1.85} aria-hidden="true" />;
    case 'becas':
      return <Award size={19} strokeWidth={1.85} aria-hidden="true" />;
    case 'pagos':
      return <CreditCard size={19} strokeWidth={1.85} aria-hidden="true" />;
    case 'perfil':
      return <UserRound size={19} strokeWidth={1.85} aria-hidden="true" />;
  }
}

export function ProceduresView({
  items,
  ownerDocument,
  modules = [],
  moduleMenu = null,
  onSelectModule
}: ProceduresViewProps) {
  const [query, setQuery] = useState('');
  const activeModule = moduleMenu?.module ?? null;

  const groups = useMemo<ProcedureGroupView[]>(() => {
    if (!moduleMenu) {
      return groupProcedures(items, query).map(({ category, items: groupItems }) => ({
        key: category.id,
        label: category.label,
        description: category.description,
        icon: <CategoryIcon category={category.id} />,
        items: groupItems
      }));
    }
    // Los menús de otros módulos son cortos y no encajan en las 5 categorías de
    // Escolar: se muestran como un solo grupo con el nombre del módulo.
    const normalized = query.trim().toLocaleLowerCase('es-MX');
    const moduleItems = normalized
      ? moduleMenu.items.filter((item) =>
          item.label.toLocaleLowerCase('es-MX').includes(normalized)
        )
      : moduleMenu.items;
    return moduleItems.length
      ? [
          {
            key: `module-${moduleMenu.module.label}`,
            label: moduleMenu.module.label,
            description: `Servicios de ${moduleMenu.module.label}`,
            icon: <Landmark size={19} strokeWidth={1.85} aria-hidden="true" />,
            items: moduleItems
          }
        ]
      : [];
  }, [items, moduleMenu, query]);

  const moduleLabel = activeModule?.label ?? 'SIASE';

  return (
    <section
      data-slot="procedures-view"
      className="st-procedures"
      aria-label="Menú de trámites SIASE"
    >
      <div className="st-search-bar">
        {modules.length > 1 && onSelectModule ? (
          <nav className="st-module-switch" aria-label="Módulos de SIASE">
            {modules.map((module) => {
              const isActive = activeModule
                ? activeModule.href === module.href
                : isBaseModule(module);
              return (
                <button
                  key={`${module.label}-${module.href}`}
                  type="button"
                  className={`st-module-chip ${isActive ? 'is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    setQuery('');
                    onSelectModule(module);
                  }}
                >
                  {module.label}
                </button>
              );
            })}
          </nav>
        ) : null}
        <div className="st-search-field">
          <Search size={18} strokeWidth={1.85} aria-hidden="true" />
          <input
            id="st-proc-search"
            type="search"
            className="st-search-input"
            placeholder={
              activeModule
                ? `Buscar en ${activeModule.label}`
                : 'Buscar trámites (kardex, recibos, becas, horario…)'
            }
            aria-label={`Buscar trámites en ${moduleLabel}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="st-search-clear"
              aria-label="Limpiar búsqueda"
              onClick={() => setQuery('')}
            >
              <X size={16} strokeWidth={1.85} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {moduleMenu?.status === 'loading' ? (
        <div role="status" aria-label={`Cargando el menú de ${moduleMenu.module.label}`}>
          <FeedSkeleton count={3} />
        </div>
      ) : moduleMenu?.status === 'error' ? (
        <EmptyBlock
          title={`No se pudo abrir ${moduleMenu.module.label}`}
          description="SIASE no respondió a tiempo. Revisa tu sesión e inténtalo de nuevo."
          actionLabel="Reintentar"
          onAction={() => onSelectModule?.(moduleMenu.module)}
        />
      ) : null}

      {moduleMenu && moduleMenu.status !== 'ready' ? null : groups.length === 0 ? (
        <EmptyBlock
          title={
            query
              ? 'Sin trámites coincidentes'
              : activeModule
                ? `${activeModule.label} no tiene servicios`
                : 'Menú lateral en espera'
          }
          description={
            query
              ? `No encontramos ningún trámite que coincida con "${query}".`
              : activeModule
                ? `SIASE no muestra servicios de ${activeModule.label} para tu cuenta.`
                : 'Cuando SIASE termine de cargar el menú de tu carrera, los trámites agrupados aparecerán aquí.'
          }
          actionLabel={query ? 'Ver todos los trámites' : undefined}
          onAction={query ? () => setQuery('') : undefined}
        />
      ) : (
        <div className="st-proc-groups">
          {groups.map((group) => (
            <section key={group.key} className="st-proc-group" aria-label={group.label}>
              <header className="st-proc-group-header">
                <h2>{group.label}</h2>
                <span>{group.items.length}</span>
              </header>

              <ul className="st-proc-list">
                {group.items.map((item) => {
                  const opensExternal = item.target === '_new' || item.target === '_blank';
                  const opensTop = item.target === '_top';
                  const subtitle = opensExternal
                    ? 'Se abre en nueva pestaña'
                    : opensTop
                      ? 'Se abre a pantalla completa'
                      : group.description;

                  return (
                    <li key={item.id} className="st-proc-item">
                      <a
                        className="st-proc-row"
                        href={item.href}
                        target={item.target}
                        rel={opensExternal ? 'noopener noreferrer' : undefined}
                        onClick={(event) => {
                          if (!opensExternal && !opensTop && item.target === 'center') {
                            event.preventDefault();
                            delegateNativeAction(item, ownerDocument);
                          }
                        }}
                      >
                        <span className="st-proc-icon" aria-hidden="true">
                          {group.icon}
                        </span>
                        <span className="st-proc-copy">
                          <strong>{item.label}</strong>
                          <span>{subtitle}</span>
                        </span>
                        <span className="st-proc-chevron" aria-hidden="true">
                          {opensExternal ? (
                            <ExternalLink size={17} strokeWidth={1.85} />
                          ) : (
                            <ChevronRight size={18} strokeWidth={1.85} />
                          )}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
