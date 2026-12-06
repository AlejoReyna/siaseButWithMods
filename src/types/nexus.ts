export type NexusElementKind = 'evidencia' | 'pia' | 'examen' | 'actividad';

export interface NexusCourseSummary {
  id: number;
  name: string;
  alias?: string;
  modality?: string;
  startDate?: string;
  endDate?: string;
}

export interface NexusActivityItem {
  id: number;
  courseId: number;
  courseName: string;
  title: string;
  kind: NexusElementKind;
  stageName?: string;
  instructions?: string;
  weight?: number;
  startDate?: string;
  endDate?: string;
  dueDate?: string;
  submitted: boolean;
  late?: boolean;
  inTeam?: boolean;
  score?: number | null;
}

export interface NexusSnapshot {
  courses: NexusCourseSummary[];
  activities: NexusActivityItem[];
  capturedAt: string;
}
