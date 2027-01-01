import type { AgendaEvent } from '@/features/agenda/repository';

const hours = ({ start_time, end_time }: AgendaEvent) => (end_time ? `${start_time} – ${end_time}` : start_time);

/** « En même temps que Dentiste (14:00 – 15:00) et 1 autre ». */
export function describeOverlaps(events: AgendaEvent[]): string {
  const [first] = events;
  if (!first) return '';
  const others = events.length - 1;
  return `En même temps que « ${first.title} » (${hours(first)})${others > 0 ? ` et ${others} autre${others > 1 ? 's' : ''}` : ''}.`;
}
