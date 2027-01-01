import { useRouter } from 'expo-router';

import { showToast } from '@/components/Overlays';
import { OptionSheet, type Option } from '@/components/Sheet';
import { beginTimer, getFocusMinutes, getStoredTimer } from '@/features/focus/repository';
import { startTimer } from '@/features/focus/timer';
import { useMutation } from '@/hooks/useData';
import { colors } from '@/theme';
import { addDays, formatDayMedium, startOfWeek, type DayKey } from '@/utils/dates';

import { placeTasks, setTaskPriority, type Placement, type Task } from './repository';

type Action = 'today' | 'tomorrow' | 'monday' | 'important' | 'focus' | 'delete';

interface TaskMenuProps {
  task: Task;
  today: DayKey;
  visible: boolean;
  onClose: () => void;
  onDelete: () => void;
}

/** Actions courantes d'une tâche, par un appui long : sans ouvrir sa fiche. */
export function TaskMenu({ task, today, visible, onClose, onDelete }: TaskMenuProps) {
  const router = useRouter();
  const mutate = useMutation();
  const days = { today, tomorrow: addDays(today, 1), monday: addDays(startOfWeek(today), 7) };
  const isImportant = task.priority === 2;
  const options: (Option<Action> | false)[] = [
    task.due_date !== days.today && { value: 'today', label: "Aujourd'hui", icon: 'sun' },
    task.due_date !== days.tomorrow && { value: 'tomorrow', label: 'Demain', icon: 'calendar-clock' },
    // Le dimanche, lundi est déjà « demain ».
    days.monday !== days.tomorrow &&
      task.due_date !== days.monday && { value: 'monday', label: 'Lundi prochain', icon: 'calendar' },
    {
      value: 'important',
      label: isImportant ? 'Retirer des importantes' : 'Marquer comme importante',
      icon: 'flag',
      color: isImportant ? colors.textMuted : colors.danger,
    },
    { value: 'focus', label: 'Démarrer un Focus', icon: 'timer' },
    { value: 'delete', label: 'Supprimer', icon: 'trash-2', danger: true },
  ];

  const move = async (day: DayKey) => {
    let previous: Placement[] = [];
    const { id, due_time, reminder_minutes } = task;
    const saved = await mutate(async (db) => {
      previous = await placeTasks(db, [{ id, due_date: day, due_time, reminder_minutes }]);
    });
    if (!saved) return;
    showToast({
      text: `Prévue : ${formatDayMedium(day, today).toLowerCase()}`,
      action: { label: 'Annuler', onPress: () => void mutate((db) => placeTasks(db, previous)) },
    });
  };
  const focus = async () => {
    let started = false;
    const saved = await mutate(async (db) => {
      if (await getStoredTimer(db)) return;
      const minutes = await getFocusMinutes(db);
      await beginTimer(db, startTimer('focus', minutes === 0 ? null : minutes * 60_000, task.id, Date.now()));
      started = true;
    });
    if (!saved) return;
    if (!started) showToast({ text: 'Un minuteur est déjà en cours' });
    router.navigate('/focus');
  };
  const select = (action: Action) => {
    if (action === 'delete') onDelete();
    else if (action === 'focus') void focus();
    else if (action === 'important') void mutate((db) => setTaskPriority(db, task.id, isImportant ? 0 : 2));
    else void move(days[action]);
  };
  return (
    <OptionSheet
      visible={visible}
      onClose={onClose}
      title={task.title}
      options={options.filter((option) => option !== false)}
      onSelect={select}
    />
  );
}
