import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  TrendingUp
} from 'lucide-react';
import {
  Badge,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Progress
} from '@/components/ui/primitives';
import type { DashboardMetricsSummary } from '@/utils/threads-adapter';

export interface SectionCardsProps {
  metrics: DashboardMetricsSummary;
  noticesCount: number;
  importantNoticesCount: number;
  onOpenSchedule: () => void;
  onOpenNotices: () => void;
}

export function SectionCards({
  metrics,
  noticesCount,
  importantNoticesCount,
  onOpenSchedule,
  onOpenNotices
}: SectionCardsProps) {
  const averageBadge =
    metrics.averageNumeric === undefined
      ? { label: 'Pendiente', variant: 'outline' as const }
      : metrics.averageNumeric >= 90
        ? { label: 'Destacado', variant: 'success' as const }
        : metrics.averageNumeric >= 70
          ? { label: 'Aprobatorio', variant: 'blue' as const }
          : { label: 'Revisar', variant: 'destructive' as const };

  return (
    <div data-slot="section-cards" className="st-kpi-grid">
      <Card className="st-kpi-card">
        <CardHeader className="st-kpi-header">
          <div className="st-kpi-top">
            <CardDescription>Promedio general</CardDescription>
            <Badge variant={averageBadge.variant}>
              <TrendingUp size={12} strokeWidth={2} aria-hidden="true" />
              {averageBadge.label}
            </Badge>
          </div>
          <CardTitle className="st-kpi-value">{metrics.averageDisplay}</CardTitle>
        </CardHeader>
        <CardFooter className="st-kpi-footer">
          <strong className="st-kpi-foot-strong">
            <Award size={14} strokeWidth={1.85} aria-hidden="true" />
            {metrics.averageSourceLabel}
          </strong>
          <span className="st-kpi-foot-muted">
            {metrics.semesterLabel
              ? `Último semestre registrado: ${metrics.semesterLabel}`
              : 'Abre Kardex o Calificaciones para actualizar'}
          </span>
        </CardFooter>
      </Card>

      <Card className="st-kpi-card">
        <CardHeader className="st-kpi-header">
          <div className="st-kpi-top">
            <CardDescription>Créditos del plan</CardDescription>
            <Badge variant={metrics.creditsProgress !== undefined ? 'blue' : 'outline'}>
              {metrics.creditsProgress !== undefined ? `${metrics.creditsProgress}%` : 'Sin datos'}
            </Badge>
          </div>
          <CardTitle className="st-kpi-value">{metrics.creditsDisplay}</CardTitle>
        </CardHeader>
        <CardFooter className="st-kpi-footer">
          {metrics.creditsProgress !== undefined ? (
            <Progress value={metrics.creditsProgress} label="Avance de créditos del plan" />
          ) : null}
          <strong className="st-kpi-foot-strong">
            <GraduationCap size={14} strokeWidth={1.85} aria-hidden="true" />
            {metrics.approvedSubjects !== undefined && metrics.totalSubjects !== undefined
              ? `${metrics.approvedSubjects} de ${metrics.totalSubjects} materias aprobadas`
              : 'Avance total de tu plan académico'}
          </strong>
          <span className="st-kpi-foot-muted">
            {metrics.creditsProgress !== undefined
              ? 'Calculado directamente desde tu Kardex'
              : 'Sincroniza desde SIASE para ver progreso'}
          </span>
        </CardFooter>
      </Card>

      <Card className="st-kpi-card st-kpi-card--interactive" onClick={onOpenSchedule}>
        <CardHeader className="st-kpi-header">
          <div className="st-kpi-top">
            <CardDescription>Carga semanal</CardDescription>
            <Badge variant={metrics.todayClassesCount > 0 ? 'gold' : 'outline'}>
              {metrics.todayClassesCount > 0
                ? `${metrics.todayClassesCount} hoy`
                : 'Sin clases hoy'}
            </Badge>
          </div>
          <CardTitle className="st-kpi-value">
            {metrics.activeSubjectsCount > 0
              ? `${metrics.activeSubjectsCount} materias`
              : 'Sin sincronizar'}
          </CardTitle>
        </CardHeader>
        <CardFooter className="st-kpi-footer">
          <strong className="st-kpi-foot-strong">
            <CalendarDays size={14} strokeWidth={1.85} aria-hidden="true" />
            {metrics.weeklySessionsCount > 0
              ? `${metrics.weeklySessionsCount} sesiones por semana`
              : 'Horario aún no sincronizado'}
          </strong>
          <span className="st-kpi-foot-muted">
            <BookOpen size={12} strokeWidth={1.85} aria-hidden="true" /> Toca para ver tu horario
            completo
          </span>
        </CardFooter>
      </Card>

      <Card className="st-kpi-card st-kpi-card--interactive" onClick={onOpenNotices}>
        <CardHeader className="st-kpi-header">
          <div className="st-kpi-top">
            <CardDescription>Situación y avisos</CardDescription>
            <Badge variant={importantNoticesCount > 0 ? 'gold' : 'outline'}>
              <Bell size={12} strokeWidth={2} aria-hidden="true" />
              {noticesCount} {noticesCount === 1 ? 'aviso' : 'avisos'}
            </Badge>
          </div>
          <CardTitle className="st-kpi-value st-kpi-value--text">{metrics.statusLabel}</CardTitle>
        </CardHeader>
        <CardFooter className="st-kpi-footer">
          <strong className="st-kpi-foot-strong">
            <CheckCircle2 size={14} strokeWidth={1.85} aria-hidden="true" />
            {importantNoticesCount > 0
              ? `${importantNoticesCount} ${importantNoticesCount === 1 ? 'comunicado prioritario' : 'comunicados prioritarios'}`
              : 'Estado académico en SIASE'}
          </strong>
          <span className="st-kpi-foot-muted">Consulta avisos oficiales de dependencias UANL</span>
        </CardFooter>
      </Card>
    </div>
  );
}
