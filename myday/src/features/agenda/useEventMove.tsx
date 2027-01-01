import { useState } from 'react';

import { showToast } from '@/components/Overlays';
import { OptionSheet } from '@/components/Sheet';
import { useMutation } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { formatDayMedium } from '@/utils/dates';

import type { OnMove } from './EventDrag';
import { canMoveSeries, moveEvent, undoMove, type AgendaEvent, type Move, type Scope, type Undo } from './repository';
import { SCOPES } from './scopes';

interface Pending {
  event: AgendaEvent;
  to: Move;
  finish: (moved: boolean | Promise<boolean>) => void;
}

/** Enregistre un événement glissé dans l'agenda. Pour une série, demande d'abord ce qu'il faut déplacer. */
export function useEventMove() {
  const mutate = useMutation();
  const today = useToday();
  const [pending, setPending] = useState<Pending | null>(null);

  const apply = async (event: AgendaEvent, to: Move, scope: Scope): Promise<boolean> => {
    let undo: Undo | null = null;
    const saved = await mutate(async (db) => {
      undo = await moveEvent(db, event, to, scope, Date.now());
    });
    if (!saved || !undo) return false;
    const before: Undo = undo;
    showToast({
      text: `${scope === 'all' && event.repeat ? 'Série déplacée' : 'Déplacé'} : ${formatDayMedium(to.day, today).toLowerCase()} à ${to.start_time}`,
      action: { label: 'Annuler', onPress: () => void mutate((db) => undoMove(db, before, Date.now())) },
    });
    return true;
  };
  const onMove: OnMove = (event, to) =>
    event.repeat && canMoveSeries(event, to)
      ? new Promise((finish) => setPending({ event, to, finish }))
      : apply(event, to, 'one');

  const sheet = (
    <OptionSheet
      visible={pending !== null}
      onClose={() => {
        setPending(null);
        // Fermer vaut renoncer, sauf si un choix suit aussitôt : la première réponse compte.
        queueMicrotask(() => pending?.finish(false));
      }}
      title="Déplacer"
      options={SCOPES}
      onSelect={(scope) => pending?.finish(apply(pending.event, pending.to, scope))}
    />
  );
  return { onMove, sheet };
}
