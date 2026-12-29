import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ChipGroup } from '@/components/Chip';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { Field, FormScreen, TextField } from '@/components/Form';
import { NotFound } from '@/components/NotFound';
import { ReminderField } from '@/components/ReminderField';
import { listProjects, type Project } from '@/features/projects/repository';
import { deleteTask, getTask, saveTask, type Priority, type TaskInput } from '@/features/tasks/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { confirmDelete } from '@/utils/confirm';

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 0, label: 'Normale' },
  { value: 1, label: 'Moyenne' },
  { value: 2, label: 'Haute' },
];

export default function TaskFormScreen() {
  const params = useLocalSearchParams<{ id?: string; day?: string; projectId?: string }>();
  const id = params.id ? Number(params.id) : null;
  const task = useQuery(getTask, id ?? -1);
  const projects = useQuery(listProjects);

  if (task === undefined || !projects) return null;
  if (id !== null && task === null) return <NotFound />;
  const initial: TaskInput = task ?? {
    title: '',
    notes: '',
    priority: 0,
    due_date: params.day ?? null,
    due_time: null,
    reminder_minutes: null,
    project_id: params.projectId ? Number(params.projectId) : null,
  };
  return <TaskForm id={id} initial={initial} projects={projects} />;
}

function TaskForm({ id, initial, projects }: { id: number | null; initial: TaskInput; projects: Project[] }) {
  const { busy, submit } = useFormActions();
  const [form, setForm] = useState(initial);
  const update = (changes: Partial<TaskInput>) => setForm((current) => ({ ...current, ...changes }));
  const available = projects.filter((project) => project.completed_at === null || project.id === initial.project_id);

  return (
    <FormScreen
      canSave={!busy && form.title.trim() !== ''}
      onSave={() => submit((db) => saveTask(db, id, form, Date.now()))}
      onDelete={
        id === null
          ? undefined
          : () =>
              confirmDelete('Supprimer cette tâche ?', 'Cette action est définitive.', () => {
                void submit((db) => deleteTask(db, id));
              })
      }>
      <TextField
        label="Titre"
        placeholder="Que dois-tu faire ?"
        autoFocus={id === null}
        maxLength={200}
        value={form.title}
        onChangeText={(title) => update({ title })}
      />
      <Field label="Date">
        <DateField
          label="Date"
          value={form.due_date}
          onChange={(due_date) => update({ due_date })}
          onClear={() => update({ due_date: null, due_time: null, reminder_minutes: null })}
        />
      </Field>
      {form.due_date && (
        <Field label="Heure" hint={form.due_time ? undefined : 'Choisis une heure pour pouvoir ajouter un rappel.'}>
          <TimeField
            label="Heure"
            value={form.due_time}
            onChange={(due_time) => update({ due_time })}
            onClear={() => update({ due_time: null, reminder_minutes: null })}
          />
        </Field>
      )}
      {form.due_date && form.due_time && (
        <ReminderField value={form.reminder_minutes} onChange={(reminder_minutes) => update({ reminder_minutes })} />
      )}
      <Field label="Priorité">
        <ChipGroup options={PRIORITIES} value={form.priority} onChange={(priority) => update({ priority })} />
      </Field>
      {available.length > 0 && (
        <Field label="Projet">
          <ChipGroup
            options={[
              { value: null, label: 'Aucun' },
              ...available.map((project) => ({ value: project.id, label: project.name, color: project.color })),
            ]}
            value={form.project_id}
            onChange={(project_id) => update({ project_id })}
          />
        </Field>
      )}
      <TextField label="Notes" multiline value={form.notes} onChangeText={(notes) => update({ notes })} />
    </FormScreen>
  );
}
