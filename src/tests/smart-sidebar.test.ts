import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { SmartSidebar } from '@/components/SmartSidebar';
import { parseMenuItems } from '@/utils/parser/menu';
import menuHtml from './fixtures/sidebar-menu.html?raw';

it('opens the selected group with one click from the compact sidebar', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const onToggleCollapsed = vi.fn();
  try {
    await act(() =>
      root.render(
        createElement(SmartSidebar, {
          items: parseMenuItems(new DOMParser().parseFromString(menuHtml, 'text/html')),
          moduleLinks: [{ label: 'Escolar', target: 'left', href: '/menu.htm' }],
          serviceLinks: [],
          accountLinks: [],
          logoutLink: null,
          enhancementsActive: true,
          query: '',
          pinnedIds: [],
          initialCollapsed: true,
          onToggleCollapsed,
          onQueryChange: vi.fn(),
          onTogglePinned: vi.fn(),
          onToggleEnhancements: vi.fn()
        })
      )
    );
    const module = host.querySelector('a[aria-label="Escolar"]');
    expect(module?.querySelector('svg')).toBeTruthy();
    expect(module?.getAttribute('target')).toBe('left');
    const group = host.querySelector<HTMLButtonElement>('button[aria-label="Académico"]')!;
    await act(() => group.click());
    expect(onToggleCollapsed).toHaveBeenCalledWith(false);
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('a[href$="/kardex.htm"]')?.getAttribute('target')).toBe('center');
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
