const DISABLED_KEY = 'ohmysiase:disabled';
const THEME_KEY = 'ohmysiase:theme';
export const READY_ATTR = 'data-siase-ready';

function readStorage(win: Window | null, key: string): string | null {
  try {
    return win?.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(win: Window | null, key: string, value: string | null): void {
  try {
    if (!win?.localStorage) return;
    if (value === null) win.localStorage.removeItem(key);
    else win.localStorage.setItem(key, value);
  } catch {
    // Ignore storage access restrictions.
  }
}

export function syncEnhancementsHint(enabled: boolean, doc: Document = document): void {
  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
  writeStorage(win, DISABLED_KEY, enabled ? null : '1');
  try {
    const rootDoc = win?.top?.document;
    if (!rootDoc) return;
    if (enabled) delete rootDoc.documentElement.dataset.siaseDisabled;
    else rootDoc.documentElement.dataset.siaseDisabled = 'true';
  } catch {
    // Ignore cross-origin top frame errors.
  }
}

export function syncThemeHint(theme: unknown, doc: Document = document): void {
  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
  const normalized = theme === 'light' || theme === 'dark' ? theme : 'auto';
  writeStorage(win, THEME_KEY, normalized);
  try {
    const rootDoc = win?.top?.document;
    if (!rootDoc) return;
    if (normalized === 'auto') delete rootDoc.documentElement.dataset.siaseTheme;
    else rootDoc.documentElement.dataset.siaseTheme = normalized;
  } catch {
    // Ignore cross-origin top frame errors.
  }
}

export function isEnhancementsDisabledHint(doc: Document = document): boolean {
  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
  try {
    if (win?.top?.document?.documentElement.dataset.siaseDisabled === 'true') {
      return true;
    }
  } catch {
    // Ignore cross-origin top frame errors.
  }
  return readStorage(win, DISABLED_KEY) === '1';
}

export function cloakDocumentIfEnabled(doc: Document = document): boolean {
  if (isEnhancementsDisabledHint(doc)) {
    revealDocument(doc);
    return false;
  }

  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
  let theme = readStorage(win, THEME_KEY);
  if (theme !== 'light' && theme !== 'dark') {
    try {
      const topTheme = win?.top?.document?.documentElement.dataset.siaseTheme;
      if (topTheme === 'light' || topTheme === 'dark') theme = topTheme;
    } catch {
      // Ignore cross-origin top frame errors.
    }
  }
  if (theme === 'light' || theme === 'dark') {
    doc.documentElement.dataset.theme = theme;
  }

  doc.documentElement.removeAttribute(READY_ATTR);
  return true;
}

export function revealDocument(doc: Document = document): void {
  doc.documentElement.setAttribute(READY_ATTR, 'true');
}
