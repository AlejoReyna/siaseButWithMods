import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProceduresView } from '@/components/threads/ProceduresView';
import { SiaseNavDrawer } from '@/components/threads/SiaseNavDrawer';
import {
  isBaseModule,
  useModuleMenu,
  type ModuleMenuState
} from '@/components/threads/useModuleMenu';
import { mountReenableButton } from '@/content/top-frame';
import type { MenuItem } from '@/types/menu';
import type { HeaderNavLink } from '@/utils/parser/header-account-links';
import { siaseModuleCode } from '@/utils/siase-url';

const SESSION = '?HTMLUsuario=0000000&HTMLCve_Carrera=999&HTMLTipCve=01';
const ESCOLAR: HeaderNavLink = {
  label: 'Escolar',
  href: `/cgi-bin/wspd_cgi.sh/mainleftdin01.htm${SESSION}&HTMLCve_Modulo=001`,
  target: 'left'
};
const TESORERIA: HeaderNavLink = {
  label: 'Tesoreria',
  href: `/cgi-bin/wspd_cgi.sh/mainleftdin01.htm${SESSION}&HTMLCve_Modulo=002`,
  target: 'left'
};
const EXCI: HeaderNavLink = {
  label: 'EXCI',
  href: `/cgi-bin/wspd_cgi.sh/ceregexci02.htm${SESSION}`,
  target: 'center'
};

const BASE_MENU: MenuItem[] = [
  {
    id: '1',
    label: 'Kardex',
    href: `/cgi-bin/wspd_cgi.sh/econkdx01.htm${SESSION}`,
    target: 'center',
    category: 'academic',
    pinned: false
  }
];

const TESORERIA_MENU_HTML = `
  <ul class="menu collapsible">
    <li><a href="/cgi-bin/wspd_cgi.sh/gensolfac01.htm" target="center">Solicitud de Facturas</a></li>
    <li><a href="/cgi-bin/wspd_cgi.sh/tcSolCredReq01.htm" target="center">Solicitud de Crédito</a></li>
  </ul>`;

async function render(element: ReturnType<typeof createElement>) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(() => root.render(element));
  return { host, root };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SIASE module menus', () => {
  it('reads the module code from header and left-menu URLs', () => {
    expect(siaseModuleCode(TESORERIA.href)).toBe('002');
    expect(siaseModuleCode(`/cgi-bin/wspd_cgi.sh/mainleftdin01.htm${SESSION}`)).toBeNull();
    expect(isBaseModule(ESCOLAR)).toBe(true);
    expect(isBaseModule(TESORERIA)).toBe(false);
  });

  it('loads a module menu in the hidden left frame and parses it on load', async () => {
    const menuDocument = document.implementation.createHTMLDocument('menu');
    menuDocument.body.innerHTML = TESORERIA_MENU_HTML;
    const leftFrame = Object.assign(new EventTarget(), {
      setAttribute: vi.fn(),
      contentDocument: menuDocument
    });
    const ownerDocument = {
      defaultView: {
        top: { document: { querySelector: () => leftFrame } },
        setTimeout: window.setTimeout.bind(window),
        clearTimeout: window.clearTimeout.bind(window)
      }
    } as unknown as Document;

    let latest: ReturnType<typeof useModuleMenu> | undefined;
    function Probe() {
      latest = useModuleMenu(ownerDocument);
      return null;
    }
    const { root } = await render(createElement(Probe));

    try {
      await act(() => latest!.selectModule(TESORERIA));
      expect(leftFrame.setAttribute).toHaveBeenCalledWith('src', TESORERIA.href);
      expect(latest!.moduleMenu?.status).toBe('loading');

      await act(() => leftFrame.dispatchEvent(new Event('load')));
      expect(latest!.moduleMenu?.status).toBe('ready');
      expect(latest!.moduleMenu?.items.map((item) => item.label)).toEqual([
        'Solicitud de Facturas',
        'Solicitud de Crédito'
      ]);

      // Escolar vuelve al menú inicial sin recargar el frame.
      await act(() => latest!.selectModule(ESCOLAR));
      expect(latest!.moduleMenu).toBeNull();
      expect(leftFrame.setAttribute).toHaveBeenCalledTimes(1);
    } finally {
      await act(() => root.unmount());
    }
  });

  it('shows a module switcher in Trámites and lists the selected module menu', async () => {
    const onSelectModule = vi.fn();
    const moduleMenu: ModuleMenuState = {
      module: TESORERIA,
      status: 'ready',
      items: [
        {
          id: 't1',
          label: 'Solicitud de Facturas',
          href: '/cgi-bin/wspd_cgi.sh/gensolfac01.htm',
          target: 'center',
          category: 'other',
          pinned: false
        }
      ]
    };
    const { host, root } = await render(
      createElement(ProceduresView, {
        items: BASE_MENU,
        ownerDocument: document,
        modules: [ESCOLAR, TESORERIA],
        moduleMenu,
        onSelectModule
      })
    );

    try {
      const chips = Array.from(host.querySelectorAll<HTMLButtonElement>('.st-module-chip'));
      expect(chips.map((chip) => chip.textContent)).toEqual(['Escolar', 'Tesoreria']);
      expect(chips[1].getAttribute('aria-pressed')).toBe('true');
      expect(host.textContent).toContain('Solicitud de Facturas');
      expect(host.textContent).not.toContain('Kardex');

      await act(() => chips[0].click());
      expect(onSelectModule).toHaveBeenCalledWith(ESCOLAR);

      await act(() =>
        root.render(
          createElement(ProceduresView, {
            items: BASE_MENU,
            ownerDocument: document,
            modules: [ESCOLAR, TESORERIA],
            moduleMenu: { ...moduleMenu, status: 'loading', items: [] },
            onSelectModule
          })
        )
      );
      expect(host.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
        'Cargando el menú de Tesoreria'
      );
    } finally {
      await act(() => root.unmount());
    }
  });

  it('opens module menus from the drawer chips and keeps EXCI as a native link', async () => {
    const onSelectModule = vi.fn();
    const onClose = vi.fn();
    const { host, root } = await render(
      createElement(SiaseNavDrawer, {
        open: true,
        activeTab: 'inicio',
        data: { menuItems: BASE_MENU, schedule: [], notices: [], savedNoticeIds: [] },
        moduleLinks: [ESCOLAR, TESORERIA],
        serviceLinks: [EXCI],
        accountLinks: [],
        logoutLink: null,
        themePreference: 'auto',
        ownerDocument: document,
        onClose,
        onSelectTab: vi.fn(),
        onSelectModule,
        onCycleTheme: vi.fn()
      })
    );

    try {
      const tesoreria = Array.from(
        host.querySelectorAll<HTMLButtonElement>('button.st-drawer-chip')
      ).find((chip) => chip.textContent === 'Tesoreria');
      await act(() => tesoreria!.click());
      expect(onSelectModule).toHaveBeenCalledWith(TESORERIA);
      expect(onClose).toHaveBeenCalled();

      const exci = host.querySelector<HTMLAnchorElement>('a.st-drawer-chip');
      expect(exci?.textContent).toBe('EXCI');
      expect(exci?.getAttribute('target')).toBe('center');
    } finally {
      await act(() => root.unmount());
    }
  });
});

describe('re-enable button in the original SIASE view', () => {
  it('adds a single button that turns the enhancements back on', async () => {
    const set = vi.fn(async () => undefined);
    vi.stubGlobal('chrome', { storage: { local: { get: vi.fn(async () => ({})), set } } });
    const frameDocument = document.implementation.createHTMLDocument('top');

    const button = mountReenableButton(frameDocument);
    expect(mountReenableButton(frameDocument)).toBe(button);
    expect(frameDocument.querySelectorAll('.siase-plus-reenable')).toHaveLength(1);
    expect(button.textContent).toBe('Activar Oh My SIASE');

    button.click();
    expect(button.disabled).toBe(true);
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith({ siaseEnhancementsEnabled: true }));
  });
});
