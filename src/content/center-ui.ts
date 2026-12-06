import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { StudentInfo } from '@/types/student';
import { revealDocument } from '@/utils/cloak';
import { getStorageValue, setStorageValue } from '@/utils/storage';
import { parseStudentInfo } from '@/utils/parser/student';
import {
  parseHeaderAccountLinks,
  parseHeaderLogoutLink,
  parseHeaderModuleLinks,
  parseHeaderServiceLinks
} from '@/utils/parser/header-account-links';
import { textContent } from '@/utils/parser/dom';
import { setEnhancementsEnabled } from '@/utils/enhancements';
import { scheduleDebug, scheduleDebugError } from '@/utils/debug';
import { buildThreadsNotices } from '@/utils/threads-adapter';
import { createShadowRootHost } from '@/shadow-dom/create-shadow-root';
import { adoptShadowStyles } from '@/shadow-dom/styles';
import { CenterDashboardRoot, type TopFrameLinks } from '@/components/threads/CenterDashboardRoot';
import { refreshDashboardData } from './dashboard-data';
import { extractLegacyAnnouncements } from './legacy-announcements';
import threadsTokensCss from './styles/threads-tokens.css?inline';
import threadsAppCss from './styles/threads-app.css?inline';

type ProfileSyncResult = {
  changed: boolean;
  studentInfo?: StudentInfo;
  unavailable?: 'top' | 'profile';
};

type CenterFrameWindow = Window & {
  __SIASE_V2_PROFILE_SYNC_CLEANUP__?: () => void;
};

let profileSyncInFlight: Promise<ProfileSyncResult> | undefined;

export function formatPlanCode(value: string | undefined): string {
  const normalized = value?.replace(/\s+/g, ' ').trim() ?? '';
  if (!normalized) return '';

  const withoutPrefix = normalized.replace(
    /^(?:(?:de\s+)?estudios?|plan(?:\s+de\s+estudios)?|modelo(?:\s+acad[eé]mico)?)\s*:?\s*/i,
    ''
  );
  const labeled = normalized.match(
    /\b(?:plan(?:\s+de\s+estudios)?|modelo(?:\s+acad[eé]mico)?)\b\s*:?\s*([a-z0-9-]*\d[a-z0-9-]*)/i
  )?.[1];
  const standalone = withoutPrefix.match(/\b[a-z0-9-]*\d[a-z0-9-]*\b/i)?.[0];
  return (labeled ?? standalone ?? '').toLocaleUpperCase('es-MX');
}

function ensureViewportMeta(frameDocument: Document): void {
  const head = frameDocument.head;
  if (!head) return;
  let meta = head.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) {
    meta = frameDocument.createElement('meta');
    meta.name = 'viewport';
    head.append(meta);
  }
  const content = meta.getAttribute('content') ?? '';
  if (!content.includes('viewport-fit=cover')) {
    meta.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
  }
}

function getRootFrames(frameDocument: Document): {
  topFrame?: HTMLFrameElement;
  leftFrame?: HTMLFrameElement;
  topDocument?: Document;
  leftDocument?: Document;
} {
  try {
    const rootDocument = frameDocument.defaultView?.top?.document;
    const topFrame =
      rootDocument?.querySelector<HTMLFrameElement>('frame[name="top"]') ?? undefined;
    const leftFrame =
      rootDocument?.querySelector<HTMLFrameElement>('frame[name="left"]') ?? undefined;
    return {
      topFrame,
      leftFrame,
      topDocument: topFrame?.contentDocument ?? undefined,
      leftDocument: leftFrame?.contentDocument ?? undefined
    };
  } catch {
    return {};
  }
}

function hasUsableTopDocument(topDocument: Document | undefined): topDocument is Document {
  if (!topDocument?.body) return false;
  const value = (topDocument.body as HTMLElement).innerText ?? textContent(topDocument.body);
  return value.replace(/\s+/g, ' ').trim().length > 0;
}

function sameStudentInfo(left: StudentInfo | undefined, right: StudentInfo): boolean {
  return (
    left?.name === right.name &&
    left?.matricula === right.matricula &&
    left?.program === right.program &&
    left?.faculty === right.faculty &&
    left?.plan === right.plan &&
    left?.institution === right.institution &&
    left?.rawProfileText === right.rawProfileText
  );
}

async function syncStudentInfoFromFrames(frameDocument: Document): Promise<ProfileSyncResult> {
  if (profileSyncInFlight) return profileSyncInFlight;

  profileSyncInFlight = (async () => {
    const { topDocument, leftDocument } = getRootFrames(frameDocument);
    if (!hasUsableTopDocument(topDocument)) {
      return { changed: false, unavailable: 'top' };
    }

    const parsed = parseStudentInfo(topDocument, leftDocument);
    if (!parsed.name && !parsed.matricula && !parsed.program && !parsed.institution) {
      return { changed: false, unavailable: 'profile' };
    }

    const existing = await getStorageValue('studentInfo');
    const next: StudentInfo = {
      name: parsed.name || existing?.name || '',
      matricula: parsed.matricula || existing?.matricula || '',
      program: parsed.program || existing?.program,
      faculty: parsed.faculty || existing?.faculty,
      plan: parsed.plan || existing?.plan,
      institution: parsed.institution || existing?.institution,
      rawProfileText: parsed.rawProfileText || existing?.rawProfileText
    };

    if (sameStudentInfo(existing, next)) {
      return { changed: false, studentInfo: next };
    }

    await setStorageValue('studentInfo', next);
    return { changed: true, studentInfo: next };
  })();

  try {
    return await profileSyncInFlight;
  } finally {
    profileSyncInFlight = undefined;
  }
}

function installAutomaticProfileSync(frameDocument: Document): () => void {
  const { topFrame, leftFrame } = getRootFrames(frameDocument);
  const timerWindow = frameDocument.defaultView;
  let disposed = false;
  let retryTimer: number | undefined;
  let retries = 0;
  const maxRetries = 5;

  const clearRetry = (): void => {
    if (retryTimer !== undefined && timerWindow) {
      timerWindow.clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  };

  const attempt = (): void => {
    if (disposed) return;
    void syncStudentInfoFromFrames(frameDocument)
      .then((result) => {
        if (disposed || result.unavailable !== 'top' || !timerWindow) {
          clearRetry();
          return;
        }
        if (retries >= maxRetries) {
          clearRetry();
          return;
        }
        retries += 1;
        clearRetry();
        retryTimer = timerWindow.setTimeout(attempt, 250 * retries);
      })
      .catch((error) => scheduleDebugError('dashboard:profile-sync:auto-error', error));
  };

  topFrame?.addEventListener('load', attempt);
  leftFrame?.addEventListener('load', attempt);
  attempt();

  return () => {
    disposed = true;
    clearRetry();
    topFrame?.removeEventListener('load', attempt);
    leftFrame?.removeEventListener('load', attempt);
  };
}

function preserveNativeContent(frameDocument: Document): void {
  if (frameDocument.getElementById('siase-threads-native-host')) return;

  const nativeHost = frameDocument.createElement('div');
  nativeHost.id = 'siase-threads-native-host';
  nativeHost.hidden = true;
  nativeHost.setAttribute('aria-hidden', 'true');

  const nodes = Array.from(frameDocument.body.childNodes);
  nodes.forEach((node) => {
    if (node instanceof HTMLElement) {
      if (node.id === 'siase-threads-root' || node.id === 'siase-threads-native-host') return;
      if (['SCRIPT', 'STYLE', 'LINK'].includes(node.tagName)) return;
      // Only leave an actively visible jQuery UI dialog in body; park dormant #bloqueo overlays.
      if (node.matches('.ui-dialog') && node.style.display !== 'none' && !node.hidden) {
        return;
      }
    }
    if (node.nodeType === node.TEXT_NODE && !node.textContent?.trim()) return;
    nativeHost.append(node);
  });

  frameDocument.body.append(nativeHost);
}

export function initializeCenterGameUi(
  frameDocument: Document,
  url = new URL(location.href)
): void {
  const isMainCenter = url.pathname.toLocaleLowerCase().includes('maincenter.htm');
  frameDocument.body.classList.add('siase-v2-center');
  frameDocument.body.classList.toggle('siase-v2-main-center', isMainCenter);
  frameDocument.getElementById('siase-plus-shell')?.remove();

  if (!isMainCenter) {
    revealDocument(frameDocument);
    return;
  }
  try {
    const rootDocument = frameDocument.defaultView?.top?.document;
    if (rootDocument) {
      rootDocument.documentElement.dataset.siaseHomeUrl = url.href;
    }
  } catch {
    // Ignore cross-origin top frame access errors.
  }
  if (frameDocument.getElementById('siase-threads-root')) {
    revealDocument(frameDocument);
    return;
  }

  ensureViewportMeta(frameDocument);
  scheduleDebug('dashboard:threads:mount', { pathname: url.pathname });

  // Extract legacy SIASE banners, notices and quick blocks BEFORE parking native nodes.
  const legacyAnnouncements = extractLegacyAnnouncements(frameDocument);
  const initialNotices = buildThreadsNotices(legacyAnnouncements, frameDocument);

  preserveNativeContent(frameDocument);

  const shadowRoot = createShadowRootHost({
    id: 'siase-threads-root',
    document: frameDocument,
    parent: frameDocument.body
  });
  const hostElement = frameDocument.getElementById('siase-threads-root')!;
  frameDocument.body.prepend(hostElement);

  adoptShadowStyles(shadowRoot, `${threadsTokensCss}\n${threadsAppCss}`);

  const mount = frameDocument.createElement('div');
  mount.id = 'siase-threads-app-mount';
  shadowRoot.append(mount);

  const frameWindow = frameDocument.defaultView as CenterFrameWindow | null;
  frameWindow?.__SIASE_V2_PROFILE_SYNC_CLEANUP__?.();
  if (frameWindow) {
    frameWindow.__SIASE_V2_PROFILE_SYNC_CLEANUP__ = installAutomaticProfileSync(frameDocument);
  }

  const readTopFrameLinks = (): TopFrameLinks => {
    const { topDocument } = getRootFrames(frameDocument);
    if (!topDocument) {
      return { moduleLinks: [], serviceLinks: [], accountLinks: [], logoutLink: null };
    }
    return {
      moduleLinks: parseHeaderModuleLinks(topDocument),
      serviceLinks: parseHeaderServiceLinks(topDocument),
      accountLinks: parseHeaderAccountLinks(topDocument),
      logoutLink: parseHeaderLogoutLink(topDocument)
    };
  };

  const root = createRoot(mount);
  flushSync(() =>
    root.render(
      createElement(CenterDashboardRoot, {
        ownerDocument: frameDocument,
        hostElement,
        initialNotices,
        readTopFrameLinks,
        formatPlanCode,
        onSyncFrames: async () => {
          await syncStudentInfoFromFrames(frameDocument);
        },
        onRefreshRemote: async () => {
          await refreshDashboardData();
        },
        onToggleEnhancements: () => {
          void setEnhancementsEnabled(false).then(() =>
            frameDocument.defaultView?.top?.location.reload()
          );
        }
      })
    )
  );
  revealDocument(frameDocument);
}
