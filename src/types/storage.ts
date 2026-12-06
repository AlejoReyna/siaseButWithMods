import type { GradeSnapshot } from './grades';
import type { KardexSummary } from './kardex';
import type { MenuItem } from './menu';
import type { NexusSnapshot } from './nexus';
import type { ScheduleSlot } from './schedule';
import type { StudentInfo, StudentStatus } from './student';
import type { SiaseDebugLog } from './debug';
import type { DashboardSectionId } from './dashboard';

export type PreferredAiApp = 'chatgpt' | 'claude' | 'perplexity' | 'gemini';

export interface CachedNotice {
  title: string;
  date: string;
  important: boolean;
}

export interface StorageSchema {
  studentInfo: StudentInfo;
  studentStatus: StudentStatus;
  gradeSnapshot: GradeSnapshot;
  scheduleSlots: ScheduleSlot[];
  menuItems: MenuItem[];
  pinnedMenuIds: string[];
  kardexSnapshot: KardexSummary;
  /** Lightweight snapshot of active Nexus courses and portfolio activities (read-only). */
  nexusSnapshot: NexusSnapshot;
  /** Lightweight snapshot of SIASE notices for offline/MCP reads (no DOM nodes or PII). */
  cachedNotices: CachedNotice[];
  /** Query params de sesión de WebSpeed capturados del frame top/left de default.htm */
  siaseSessionParams: Record<string, string>;
  /** ISO timestamp for the last successful SIASE keep-alive ping. */
  siaseKeepAliveAt: string;
  /** Short persistent trace used to debug multi-frame SIASE synchronization. */
  siaseDebugLogs: SiaseDebugLog[];
  /** Locally selected profile picture, resized before being stored as a data URL. */
  profilePhotoDataUrl: string;
  /** User-defined order for the main dashboard sections. */
  dashboardSectionOrder: DashboardSectionId[];
  /** Bookmarked notice IDs saved locally by the student. */
  savedNoticeIds: string[];
  /** Optional theme override for the Threads + shadcn/ui shell ('auto' follows prefers-color-scheme). */
  threadsThemePreference: 'auto' | 'light' | 'dark';
  /** Enables the enhanced SIASE presentation; false restores the native portal on reload. */
  siaseEnhancementsEnabled: boolean;
  /** Allows local MCP clients to read cached SIASE data via native messaging (default false). */
  mcpEnabled: boolean;
  /** Preferred AI web app used to open activity study threads from Nexus cards. */
  preferredAiApp: PreferredAiApp;
}

export type StorageKey = keyof StorageSchema;
