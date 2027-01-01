import { useRef, useState } from 'react';

import { showToast } from '@/components/Overlays';
import { askForReminders } from '@/components/ReminderField';
import { moveEvent, undoMove, type Undo } from '@/features/agenda/repository';
import { getPreferences } from '@/features/settings/preferences';
import { placeTasks, type Placement } from '@/features/tasks/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { hapticSuccess, hapticTick } from '@/services/haptics';
import { formatDayMedium, plural } from '@/utils/dates';

import type { Suggestion } from './engine';
import { forgetRefusal, placementOf, refuse } from './repository';

/** Accepter ou refuser une proposition. Rien n'est écrit sans ce geste, et tout s'annule. */
export function useSuggestions() {
  const mutate = useMutation();
  const today = useToday();
  const defaultReminder = useQuery(getPreferences)?.defaultReminder ?? null;
  const [busy, setBusy] = useState(false);
  // Deux appuis rapides ne doivent pas appliquer deux fois une proposition déjà dépassée.
  const running = useRef(false);

  const once = async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    await work();
    running.current = false;
    setBusy(false);
  };

  const acceptTasks = (suggestions: Suggestion[], text: string) =>
    once(async () => {
      const placements = suggestions.flatMap((item) => placementOf(item, defaultReminder) ?? []);
      let previous: Placement[] = [];
      const saved = await mutate(async (db) => {
        previous = await placeTasks(db, placements);
      });
      if (!saved) return;
      if (suggestions.length > 1) hapticSuccess();
      else hapticTick();
      if (placements.some((item) => item.due_time && item.reminder_minutes !== null)) void askForReminders();
      showToast({ text, action: { label: 'Annuler', onPress: () => void mutate((db) => placeTasks(db, previous)) } });
    });

  const accept = (suggestion: Suggestion) => {
    switch (suggestion.kind) {
      case 'place':
        return acceptTasks([suggestion], `Prévue à ${suggestion.time}`);
      case 'move':
        return acceptTasks([suggestion], `Prévue : ${formatDayMedium(suggestion.day, today).toLowerCase()}`);
      case 'remind':
        return acceptTasks([suggestion], 'Rappel ajouté');
      case 'conflict': {
        const { event, to } = suggestion;
        if (!to) return Promise.resolve();
        return once(async () => {
          let undo: Undo | null = null;
          const saved = await mutate(async (db) => {
            undo = await moveEvent(db, event, to, 'one', Date.now());
          });
          if (!saved || !undo) return;
          const before: Undo = undo;
          hapticTick();
          showToast({
            text: `« ${event.title} » à ${to.start_time}`,
            action: { label: 'Annuler', onPress: () => void mutate((db) => undoMove(db, before, Date.now())) },
          });
        });
      }
    }
  };

  const acceptAll = (suggestions: Suggestion[]) =>
    acceptTasks(suggestions, `${plural(suggestions.length, 'tâche')} ${suggestions.length > 1 ? 'organisées' : 'organisée'}`);

  const decline = (suggestion: Suggestion) =>
    once(async () => {
      if (!(await mutate((db) => refuse(db, suggestion, today)))) return;
      showToast({
        text: 'Proposition refusée',
        action: { label: 'Annuler', onPress: () => void mutate((db) => forgetRefusal(db, suggestion.key)) },
      });
    });

  return { busy, accept, acceptAll, decline };
}
