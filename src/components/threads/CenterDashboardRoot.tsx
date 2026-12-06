import { useCallback, useEffect, useState } from 'react';
import { syncThemeHint } from '@/utils/cloak';
import { getStorageValue, setStorageValue } from '@/utils/storage';
import { scheduleDebug, scheduleDebugError } from '@/utils/debug';
import type { HeaderNavLink } from '@/utils/parser/header-account-links';
import type { DashboardSnapshotData, ThreadsNotice } from '@/utils/threads-adapter';
import { SiaseThreadsApp, type ThemePreference } from './SiaseThreadsApp';

export interface TopFrameLinks {
  moduleLinks: HeaderNavLink[];
  serviceLinks: HeaderNavLink[];
  accountLinks: HeaderNavLink[];
  logoutLink: HeaderNavLink | null;
}

export interface CenterDashboardRootProps {
  ownerDocument: Document;
  hostElement: HTMLElement;
  initialNotices: ThreadsNotice[];
  readTopFrameLinks: () => TopFrameLinks;
  formatPlanCode: (value: string | undefined) => string;
  onSyncFrames: () => Promise<void>;
  onRefreshRemote: () => Promise<void>;
  onToggleEnhancements: () => void;
}

const RELEVANT_STORAGE_KEYS = [
  'studentInfo',
  'studentStatus',
  'menuItems',
  'scheduleSlots',
  'gradeSnapshot',
  'kardexSnapshot',
  'nexusSnapshot',
  'siaseSessionParams',
  'profilePhotoDataUrl',
  'savedNoticeIds',
  'threadsThemePreference',
  'mcpEnabled'
] as const;

async function readCachedDashboardState(
  initialNotices: ThreadsNotice[]
): Promise<{ snapshot: DashboardSnapshotData; theme: ThemePreference; mcpEnabled: boolean }> {
  const [
    studentInfo,
    studentStatus,
    menuItems,
    schedule,
    grades,
    kardex,
    nexus,
    profilePhotoDataUrl,
    savedNoticeIds,
    threadsThemePreference,
    mcpEnabled
  ] = await Promise.all([
    getStorageValue('studentInfo'),
    getStorageValue('studentStatus'),
    getStorageValue('menuItems'),
    getStorageValue('scheduleSlots'),
    getStorageValue('gradeSnapshot'),
    getStorageValue('kardexSnapshot'),
    getStorageValue('nexusSnapshot'),
    getStorageValue('profilePhotoDataUrl'),
    getStorageValue('savedNoticeIds'),
    getStorageValue('threadsThemePreference'),
    getStorageValue('mcpEnabled')
  ]);

  return {
    snapshot: {
      studentInfo,
      studentStatus,
      menuItems: menuItems ?? [],
      schedule: schedule ?? [],
      grades,
      kardex,
      nexus,
      profilePhotoDataUrl,
      notices: initialNotices,
      savedNoticeIds: savedNoticeIds ?? []
    },
    theme: threadsThemePreference ?? 'auto',
    mcpEnabled: mcpEnabled === true
  };
}

async function resizeProfilePhoto(file: File, ownerDocument: Document): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDimension = 640;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = ownerDocument.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar la imagen.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.86);
}

export function CenterDashboardRoot({
  ownerDocument,
  hostElement,
  initialNotices,
  readTopFrameLinks,
  formatPlanCode,
  onSyncFrames,
  onRefreshRemote,
  onToggleEnhancements
}: CenterDashboardRootProps) {
  const [snapshot, setSnapshot] = useState<DashboardSnapshotData>({
    menuItems: [],
    schedule: [],
    notices: initialNotices,
    savedNoticeIds: []
  });
  const [topLinks, setTopLinks] = useState<TopFrameLinks>(() => readTopFrameLinks());
  const [themePreference, setThemePreference] = useState<ThemePreference>('auto');
  const [mcpEnabled, setMcpEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const applyThemeAttribute = useCallback(
    (preference: ThemePreference) => {
      syncThemeHint(preference, ownerDocument);
      if (preference === 'auto') {
        hostElement.removeAttribute('data-theme');
        ownerDocument.documentElement.removeAttribute('data-theme');
      } else {
        hostElement.setAttribute('data-theme', preference);
        ownerDocument.documentElement.setAttribute('data-theme', preference);
      }
    },
    [hostElement, ownerDocument]
  );

  const hydrateFromStorage = useCallback(async () => {
    try {
      const {
        snapshot: nextSnapshot,
        theme,
        mcpEnabled: nextMcpEnabled
      } = await readCachedDashboardState(initialNotices);
      setSnapshot(nextSnapshot);
      setTopLinks(readTopFrameLinks());
      setThemePreference(theme);
      setMcpEnabled(nextMcpEnabled);
      applyThemeAttribute(theme);
    } catch (error) {
      scheduleDebugError('dashboard:hydrate:error', error);
    } finally {
      setIsLoading(false);
    }
  }, [applyThemeAttribute, initialNotices, readTopFrameLinks]);

  const runSync = useCallback(async () => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      await onSyncFrames();
      await onRefreshRemote();
      await hydrateFromStorage();
    } catch (error) {
      scheduleDebugError('dashboard:sync:error', error);
      setSyncError(
        'No se pudieron actualizar algunos datos desde SIASE. Revisa si tu sesión sigue activa e intenta de nuevo.'
      );
    } finally {
      setIsSyncing(false);
    }
  }, [hydrateFromStorage, onRefreshRemote, onSyncFrames]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const summaryNotices = initialNotices.map((notice) => ({
      title: notice.title || notice.body.slice(0, 140),
      date: notice.deadline || notice.date,
      important: notice.important
    }));
    void setStorageValue('cachedNotices', summaryNotices).catch((error) =>
      scheduleDebugError('dashboard:cache-notices:error', error)
    );
  }, [initialNotices]);

  useEffect(() => {
    let active = true;
    void hydrateFromStorage().then(() => {
      if (active) void runSync();
    });
    return () => {
      active = false;
    };
  }, [hydrateFromStorage, runSync]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (
      changes,
      areaName
    ) => {
      if (areaName !== 'local') return;
      if (RELEVANT_STORAGE_KEYS.some((key) => key in changes)) {
        scheduleDebug('dashboard:storage-change', { keys: Object.keys(changes).join(',') });
        void hydrateFromStorage();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [hydrateFromStorage]);

  const handleToggleSaveNotice = useCallback((noticeId: string) => {
    setSnapshot((current) => {
      const exists = current.savedNoticeIds.includes(noticeId);
      const nextIds = exists
        ? current.savedNoticeIds.filter((id) => id !== noticeId)
        : [...current.savedNoticeIds, noticeId];
      void setStorageValue('savedNoticeIds', nextIds).catch((error) =>
        scheduleDebugError('dashboard:save-notice:error', error)
      );
      return { ...current, savedNoticeIds: nextIds };
    });
  }, []);

  const handleCycleTheme = useCallback(() => {
    setThemePreference((current) => {
      const next: ThemePreference =
        current === 'auto' ? 'dark' : current === 'dark' ? 'light' : 'auto';
      applyThemeAttribute(next);
      void setStorageValue('threadsThemePreference', next).catch((error) =>
        scheduleDebugError('dashboard:theme:error', error)
      );
      return next;
    });
  }, [applyThemeAttribute]);

  const handleSelectPhotoFile = useCallback(
    async (file: File) => {
      const dataUrl = await resizeProfilePhoto(file, ownerDocument);
      await setStorageValue('profilePhotoDataUrl', dataUrl);
      setSnapshot((current) => ({ ...current, profilePhotoDataUrl: dataUrl }));
    },
    [ownerDocument]
  );

  const handleRemovePhoto = useCallback(async () => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.remove('profilePhotoDataUrl');
    }
    setSnapshot((current) => ({ ...current, profilePhotoDataUrl: undefined }));
  }, []);

  const handleToggleMcp = useCallback((next: boolean) => {
    setMcpEnabled(next);
    void setStorageValue('mcpEnabled', next).catch((error) =>
      scheduleDebugError('dashboard:mcp-toggle:error', error)
    );
  }, []);

  return (
    <SiaseThreadsApp
      data={snapshot}
      planCode={formatPlanCode(snapshot.kardex?.planName || snapshot.studentInfo?.plan)}
      ownerDocument={ownerDocument}
      themePreference={themePreference}
      mcpEnabled={mcpEnabled}
      isLoading={isLoading}
      isSyncing={isSyncing}
      syncError={syncError}
      moduleLinks={topLinks.moduleLinks}
      serviceLinks={topLinks.serviceLinks}
      accountLinks={topLinks.accountLinks}
      logoutLink={topLinks.logoutLink}
      onSync={() => void runSync()}
      onToggleSaveNotice={handleToggleSaveNotice}
      onCycleTheme={handleCycleTheme}
      onToggleEnhancements={onToggleEnhancements}
      onToggleMcp={handleToggleMcp}
      onSelectPhotoFile={handleSelectPhotoFile}
      onRemovePhoto={handleRemovePhoto}
    />
  );
}
