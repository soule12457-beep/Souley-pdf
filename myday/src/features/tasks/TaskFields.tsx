import { useState } from 'react';

import { DateSheet } from '@/components/DateSheet';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { ReminderField } from '@/components/ReminderField';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import type { Project } from '@/features/projects/repository';
import { getPreferences } from '@/features/settings/preferences';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors } from '@/theme';
import { formatDayMedium, formatDuration } from '@/utils/dates';
import { REPEAT_LABELS, type SimpleRepeat } from '@/utils/recurrence';

import type { Priority, TaskInput } from './repository';

export const PRIORITY_OPTIONS = [
  { value: 0, label: 'Normale', icon: 'flag', color: colors.textMuted },
  { value: 1, label: 'Moyenne', icon: 'flag', color: colors.warning },
  { value: 2, label: 'Haute', icon: 'flag', color: colors.danger },
] as const;

export const REPEAT_OPTIONS = [
  { value: null, label: 'Ne pas répéter' },
  ...(Object.keys(REPEAT_LABELS) as SimpleRepeat[]).map((value) => ({ value, label: REPEAT_LABELS[value] })),
];

export const projectOptions = (projects: Project[]) => [
  { value: null, label: 'Aucun projet' },
  ...projects.map((project) => ({ value: project.id, label: project.name, color: project.color })),
];

export const DURATION_OPTIONS = [
  { value: null, label: 'Non précisée' },
  ...[5, 10, 15, 30, 45, 60, 90, 120, 180, 240].map((value) => ({ value, label: formatDuration(value * 60) })),
];

type Panel = 'duration' | 'date' | 'time' | 'repeat' | 'priority' | 'project';

interface TaskFieldsProps {
  form: TaskInput;
  projects: Project[];
  onChange: (changes: Partial<TaskInput>) => void;
}

/** Date, heure, rappel, répétition, durée, priorité et projet d'une tâche. */
export function TaskFields({ form, projects, onChange }: TaskFieldsProps) {
  const today = useToday();
  const defaultReminder = useQuery(getPreferences)?.defaultReminder ?? null;
  const [panel, setPanel] = useState<Panel | null>(null);
  const sheet = (name: Panel) => ({ visible: panel === name, onClose: () => setPanel(null) });
  const project = projects.find((item) => item.id === form.project_id);
  const priority = PRIORITY_OPTIONS[form.priority];
  // Une heure ou une répétition a besoin d'un jour : on prend aujourd'hui par défaut.
  const withDay = (changes: Partial<TaskInput>) => onChange({ due_date: form.due_date ?? today, ...changes });

  return (
    <>
      <RowGroup>
        <PropertyRow
          icon="calendar"
          label="Date"
          value={form.due_date && formatDayMedium(form.due_date, today)}
          placeholder="Aucune"
          onPress={() => setPanel('date')}
          onClear={() => onChange({ due_date: null, due_time: null, reminder_minutes: null, repeat: null })}
        />
        <PropertyRow
          icon="clock"
          label="Heure"
          value={form.due_time}
          placeholder="Aucune"
          onPress={() => setPanel('time')}
          onClear={() => onChange({ due_time: null, reminder_minutes: null })}
        />
        {form.due_date && form.due_time && (
          <ReminderField
            value={form.reminder_minutes}
            day={form.due_date}
            time={form.due_time}
            onChange={(reminder_minutes) => onChange({ reminder_minutes })}
          />
        )}
        <PropertyRow
          icon="repeat"
          label="Répéter"
          value={form.repeat && REPEAT_LABELS[form.repeat]}
          placeholder="Non"
          onPress={() => setPanel('repeat')}
        />
      </RowGroup>
      <RowGroup>
        <PropertyRow
          icon="flag"
          label="Priorité"
          value={priority.label}
          valueColor={form.priority === 0 ? colors.textMuted : priority.color}
          onPress={() => setPanel('priority')}
        />
        <PropertyRow
          icon="hourglass"
          label="Durée"
          value={form.duration ? formatDuration(form.duration * 60) : null}
          placeholder="Non précisée"
          onPress={() => setPanel('duration')}
        />
        {projects.length > 0 && (
          <PropertyRow
            icon="folder"
            label="Projet"
            value={project?.name ?? null}
            valueColor={project?.color}
            onPress={() => setPanel('project')}
          />
        )}
      </RowGroup>

      <DateSheet {...sheet('date')} value={form.due_date} onChange={(due_date) => onChange({ due_date })} />
      <TimeSheet {...sheet('time')} value={form.due_time} onChange={(due_time) =>
          // Première heure donnée : le rappel habituel est proposé, sans remplacer un choix déjà fait.
          withDay(form.due_time === null ? { due_time, reminder_minutes: defaultReminder } : { due_time })
        } />
      <OptionSheet
        {...sheet('repeat')}
        title="Répéter"
        options={REPEAT_OPTIONS}
        value={form.repeat}
        onSelect={(repeat) => (repeat ? withDay({ repeat }) : onChange({ repeat }))}
      />
      <OptionSheet
        {...sheet('priority')}
        title="Priorité"
        options={PRIORITY_OPTIONS}
        value={form.priority}
        onSelect={(value: Priority) => onChange({ priority: value })}
      />
      <OptionSheet
        {...sheet('duration')}
        title="Durée estimée"
        options={DURATION_OPTIONS}
        value={form.duration ?? null}
        onSelect={(duration) => onChange({ duration })}
      />
      <OptionSheet
        {...sheet('project')}
        title="Projet"
        options={projectOptions(projects)}
        value={form.project_id}
        onSelect={(project_id) => onChange({ project_id })}
      />
    </>
  );
}
