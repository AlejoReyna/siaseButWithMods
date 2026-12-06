import { useMemo, useState } from 'react';
import { CalendarDays, Clock, ExternalLink, MapPin, RefreshCw, User } from 'lucide-react';
import type { MenuItem } from '@/types/menu';
import type { ScheduleSlot, Weekday } from '@/types/schedule';
import { Badge, Button, Card, CardContent, EmptyBlock } from '@/components/ui/primitives';
import { delegateNativeAction, findMenuLink, getTodayWeekday } from '@/utils/threads-adapter';

export interface ScheduleViewProps {
  schedule: ScheduleSlot[];
  menuItems: MenuItem[];
  ownerDocument: Document;
  isSyncing: boolean;
  onSync: () => void;
}

const DAYS: ReadonlyArray<{ key: Weekday; label: string; short: string }> = [
  { key: 'monday', label: 'Lunes', short: 'Lun' },
  { key: 'tuesday', label: 'Martes', short: 'Mar' },
  { key: 'wednesday', label: 'Miércoles', short: 'Mié' },
  { key: 'thursday', label: 'Jueves', short: 'Jue' },
  { key: 'friday', label: 'Viernes', short: 'Vie' },
  { key: 'saturday', label: 'Sábado', short: 'Sáb' }
];

export function ScheduleView({
  schedule,
  menuItems,
  ownerDocument,
  isSyncing,
  onSync
}: ScheduleViewProps) {
  const today = getTodayWeekday() ?? 'monday';
  const [selectedDay, setSelectedDay] = useState<Weekday>(today);

  const scheduleLink = findMenuLink(menuItems, /horario|echalm01/i);

  const dayCounts = useMemo(() => {
    const counts = new Map<Weekday, number>();
    schedule.forEach((slot) => counts.set(slot.weekday, (counts.get(slot.weekday) ?? 0) + 1));
    return counts;
  }, [schedule]);

  const daySlots = useMemo(
    () =>
      schedule
        .filter((slot) => slot.weekday === selectedDay)
        .sort((left, right) => left.startTime.localeCompare(right.startTime)),
    [schedule, selectedDay]
  );

  return (
    <section data-slot="schedule-view" className="st-schedule" aria-label="Horario de clases">
      <div className="st-schedule-top">
        <div>
          <h2 className="st-schedule-title">Tu horario semanal</h2>
          <p className="st-schedule-subtitle">
            {schedule.length > 0
              ? `${schedule.length} sesiones registradas en el periodo actual`
              : 'Sincroniza tu horario desde SIASE para consultarlo aquí'}
          </p>
        </div>

        <div className="st-schedule-actions">
          <Button variant="outline" size="sm" onClick={onSync} disabled={isSyncing}>
            <RefreshCw size={14} strokeWidth={1.85} className={isSyncing ? 'st-spin' : undefined} />
            {isSyncing ? 'Actualizando…' : 'Sincronizar'}
          </Button>
          {scheduleLink ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => delegateNativeAction(scheduleLink, ownerDocument)}
            >
              <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
              Horario oficial
            </Button>
          ) : null}
        </div>
      </div>

      <div className="st-day-pills" role="tablist" aria-label="Día de la semana">
        {DAYS.map((day) => {
          const count = dayCounts.get(day.key) ?? 0;
          const isToday = day.key === today;
          return (
            <button
              key={day.key}
              type="button"
              role="tab"
              aria-selected={selectedDay === day.key}
              className={`st-day-pill ${selectedDay === day.key ? 'is-active' : ''}`}
              onClick={() => setSelectedDay(day.key)}
            >
              <span className="st-day-pill-name">{day.short}</span>
              <span className="st-day-pill-count">{count}</span>
              {isToday ? <span className="st-day-pill-dot" aria-label="Hoy" /> : null}
            </button>
          );
        })}
      </div>

      {schedule.length === 0 ? (
        <EmptyBlock
          icon={<CalendarDays size={24} strokeWidth={1.85} />}
          title="Horario sin sincronizar"
          description="Abre tu horario oficial de SIASE o sincroniza para cargar tus materias, salones y bloques."
          actionLabel={scheduleLink ? 'Abrir Horario en SIASE' : 'Intentar sincronizar'}
          onAction={() => {
            if (scheduleLink) delegateNativeAction(scheduleLink, ownerDocument);
            else onSync();
          }}
        />
      ) : daySlots.length === 0 ? (
        <EmptyBlock
          icon={<CalendarDays size={22} strokeWidth={1.85} />}
          title={`Sin clases el ${DAYS.find((day) => day.key === selectedDay)?.label ?? 'día seleccionado'}`}
          description="Selecciona otro día de la semana para consultar tus sesiones."
        />
      ) : (
        <div className="st-schedule-list">
          {daySlots.map((slot) => (
            <Card key={slot.id} className="st-schedule-card">
              <CardContent className="st-schedule-card-inner">
                <div className="st-schedule-time">
                  <strong>{slot.startTime}</strong>
                  {slot.endTime ? <span>{slot.endTime}</span> : null}
                  <Badge variant="blue">{slot.slotCode}</Badge>
                </div>

                <div className="st-schedule-body">
                  <h3>{slot.subject}</h3>
                  <div className="st-schedule-meta">
                    {slot.classroom ? (
                      <span>
                        <MapPin size={13} strokeWidth={1.85} aria-hidden="true" />
                        Salón {slot.classroom}
                      </span>
                    ) : null}
                    {slot.group ? (
                      <span>
                        <Clock size={13} strokeWidth={1.85} aria-hidden="true" />
                        Grupo {slot.group}
                      </span>
                    ) : null}
                    {slot.teacher ? (
                      <span>
                        <User size={13} strokeWidth={1.85} aria-hidden="true" />
                        {slot.teacher}
                      </span>
                    ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
