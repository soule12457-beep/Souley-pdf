import { useRouter } from 'expo-router';

import { confirmDelete, showToast } from '@/components/Overlays';
import { OptionSheet, type Option } from '@/components/Sheet';
import { useMutation } from '@/hooks/useData';
import { addDays, formatDayMedium, type DayKey } from '@/utils/dates';

import { deleteEvent, moveEvent, skipOccurrence, undoMove, type AgendaEvent, type EventInput, type Undo } from './repository';

type Action = 'later' | 'copy' | 'delete';

interface EventMenuProps {
  event: AgendaEvent;
  today: DayKey;
  visible: boolean;
  onClose: () => void;
}

/** Actions courantes d'un événement, par un appui long dans une liste. Une série n'est touchée que pour ce jour. */
export function EventMenu({ event, today, visible, onClose }: EventMenuProps) {
  const router = useRouter();
  const mutate = useMutation();
  const options: (Option<Action> | false)[] = [
    event.start_time !== null && { value: 'later', label: 'Reporter au lendemain', icon: 'calendar-clock' },
    { value: 'copy', label: 'Dupliquer', icon: 'copy' },
    { value: 'delete', label: event.repeat ? 'Retirer ce jour de la série' : 'Supprimer', icon: 'trash-2', danger: true },
  ];

  const postpone = async () => {
    const day = addDays(event.day, 1);
    let undo: Undo | null = null;
    const saved = await mutate(async (db) => {
      undo = await moveEvent(db, event, { day, start_time: event.start_time! }, 'one', Date.now());
    });
    if (!saved || !undo) return;
    const before: Undo = undo;
    showToast({
      text: `Reporté : ${formatDayMedium(day, today).toLowerCase()}`,
      action: { label: 'Annuler', onPress: () => void mutate((db) => undoMove(db, before, Date.now())) },
    });
  };
  const select = (action: Action) => {
    if (action === 'later') void postpone();
    else if (action === 'copy') {
      const { id: _, ...copy } = event;
      const draft: EventInput = { ...copy, repeat: null, repeat_until: null };
      router.push({ pathname: '/event-form', params: { draft: JSON.stringify(draft) } });
    } else {
      confirmDelete(
        event.repeat ? 'Retirer ce jour ?' : 'Supprimer cet événement ?',
        event.repeat ? `« ${event.title} » reste prévu les autres jours.` : `« ${event.title} » sera définitivement supprimé.`,
        () => void mutate((db) => (event.repeat ? skipOccurrence(db, event.id, event.day) : deleteEvent(db, event.id))),
      );
    }
  };
  return (
    <OptionSheet
      visible={visible}
      onClose={onClose}
      title={event.title}
      options={options.filter((option) => option !== false)}
      onSelect={select}
    />
  );
}
