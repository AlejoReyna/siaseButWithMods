import { useCallback, useEffect, useRef, useState } from 'react';
import type { MenuItem } from '@/types/menu';
import type { HeaderNavLink } from '@/utils/parser/header-account-links';
import { parseMenuItems } from '@/utils/parser/menu';
import { delegateNativeAction } from '@/utils/threads-adapter';

export type ModuleMenuStatus = 'loading' | 'ready' | 'error';

export interface ModuleMenuState {
  module: HeaderNavLink;
  status: ModuleMenuStatus;
  items: MenuItem[];
}

const MODULE_LOAD_TIMEOUT_MS = 15_000;

/** Escolar es el menú inicial (un superconjunto que además trae Becas). */
export function isBaseModule(link: HeaderNavLink): boolean {
  return /^escolar/i.test(link.label.trim());
}

/** Módulos del header que SIASE abre en el frame `left` (Escolar, Tesorería, DGPPE, AFI…). */
export function isMenuModule(link: HeaderNavLink): boolean {
  return link.target === 'left';
}

function findLeftFrame(ownerDocument: Document): HTMLFrameElement | null {
  try {
    return (
      ownerDocument.defaultView?.top?.document.querySelector<HTMLFrameElement>(
        'frame[name="left"]'
      ) ?? null
    );
  } catch {
    return null;
  }
}

/**
 * Carga el menú de un módulo de SIASE con su enlace nativo (frame `left`, que con
 * la extensión activa está oculto) y lo lee de ese frame en cuanto termina de cargar.
 * `null` significa el menú inicial (Escolar), que viene de `data.menuItems`.
 */
export function useModuleMenu(ownerDocument: Document): {
  moduleMenu: ModuleMenuState | null;
  selectModule: (module: HeaderNavLink | null) => void;
} {
  const [moduleMenu, setModuleMenu] = useState<ModuleMenuState | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  const selectModule = useCallback(
    (module: HeaderNavLink | null) => {
      cleanupRef.current?.();
      if (!module || isBaseModule(module)) {
        setModuleMenu(null);
        return;
      }

      const frame = findLeftFrame(ownerDocument);
      if (!frame) {
        setModuleMenu({ module, status: 'error', items: [] });
        return;
      }

      const view = ownerDocument.defaultView ?? window;
      setModuleMenu({ module, status: 'loading', items: [] });

      const handleLoad = (): void => {
        let items: MenuItem[] = [];
        try {
          items = frame.contentDocument ? parseMenuItems(frame.contentDocument) : [];
        } catch {
          items = [];
        }
        cleanup();
        setModuleMenu({ module, status: 'ready', items });
      };
      const timer = view.setTimeout(() => {
        cleanup();
        setModuleMenu({ module, status: 'error', items: [] });
      }, MODULE_LOAD_TIMEOUT_MS);
      const cleanup = (): void => {
        frame.removeEventListener('load', handleLoad);
        view.clearTimeout(timer);
        if (cleanupRef.current === cleanup) cleanupRef.current = null;
      };

      cleanupRef.current = cleanup;
      frame.addEventListener('load', handleLoad);
      delegateNativeAction({ href: module.href, target: module.target || 'left' }, ownerDocument);
    },
    [ownerDocument]
  );

  return { moduleMenu, selectModule };
}
