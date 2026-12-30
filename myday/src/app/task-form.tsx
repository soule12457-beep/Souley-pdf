import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { FormScreen, NotesField, TitleField } from '@/components/Form';
import { NotFound } from '@/components/NotFound';
import { confirmDelete } from '@/components/Overlays';
import { beginTimer, getStoredTimer } from '@/features/focus/repository';
import { startTimer } from '@/features/focus/timer';
import { listProjects, type Project } from '@/features/projects/repository';
import {
  deleteTask, getTask, listSubtasks, saveTaskWithSubtasks, type SubtaskInput, type TaskInput,
} from '@/features/tasks/repository';
import { SubtaskEditor } from '@/features/tasks/SubtaskEditor';
import { TaskFields } from '@/features/tasks/TaskFields';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';

const FOCUS_MINUTES = 25;

export default function TaskFormScreen() {
  const params = useLocalSearchParams<{ id?: string; day?: string; projectId?: string; draft?: string }>();
  const id = params.id ? Number(params.id) : null;
  const task = useQuery(getTask, id ?? -1);
  const subtasks = useQuery(listSubtasks, id ?? -1);
  const projects = useQuery(listProjects);

  if (task === undefined || !subtasks || !projects) return null;
  if (id !== null && task === null) return <NotFound />;
  const empty: TaskInput = {
    title: '',
    notes: '',
    priority: 0,
    due_date: params.day ?? null,
    due_time: null,
    reminder_minutes: null,
    project_id: params.projectId ? Number(params.projectId) : null,
    repeat: null,
  };
  // Brouillon commencé dans l'ajout express.
  const draft = params.draft ? (JSON.parse(params.draft) as TaskInput) : null;
  const available = projects.filter((project) => project.completed_at === null || project.id === task?.project_id);
  return (
    <TaskForm
      key={id ?? 'new'}
      id={id}
      isOpen={task?.completed_at === null}
      initial={task ?? draft ?? empty}
      initialSubtasks={subtasks}
      projects={available}
    />
  );
}

interface TaskFormProps {
  id: number | null;
  isOpen: boolean;
  initial: TaskInput;
  initialSubtasks: SubtaskInput[];
  projects: Project[];
}

function TaskForm({ id, isOpen, initial, initialSubtasks, projects }: TaskFormProps) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [subtasks, setSubtasks] = useState(initialSubtasks);
  // Un brouillon venu de l'ajout rapide n'est pas encore enregistré : le quitter demande confirmation.
  const [dirty, setDirty] = useState(id === null && initial.title.trim() !== '');
  const { busy, submit } = useFormActions(dirty);
  const timer = useQuery(getStoredTimer);
  const update = (changes: Partial<TaskInput>) => {
    setDirty(true);
    setForm((current) => ({ ...current, ...changes }));
  };
  const save = (close?: () => void) =>
    submit((db) => saveTaskWithSubtasks(db, id, form, subtasks, Date.now()), close);

  return (
    <FormScreen
      canSave={!busy && form.title.trim() !== ''}
      onSave={() => void save()}
      onDelete={
        id === null
          ? undefined
          : () =>
              confirmDelete('Supprimer cette tâche ?', 'Cette action est définitive.', () => {
                void submit((db) => deleteTask(db, id));
              })
      }>
      <Stack.Screen options={{ title: id === null ? 'Nouvelle tâche' : 'Tâche' }} />
      <TitleField
        label="Titre"
        placeholder="Que dois-tu faire ?"
        autoFocus={id === null && form.title === ''}
        maxLength={200}
        multiline
        submitBehavior="blurAndSubmit"
        value={form.title}
        onChangeText={(title) => update({ title })}
      />
      <NotesField
        label="Notes"
        placeholder="Ajouter des notes"
        value={form.notes}
        onChangeText={(notes) => update({ notes })}
      />
      <TaskFields form={form} projects={projects} onChange={update} />
      <SubtaskEditor
        value={subtasks}
        onChange={(next) => {
          setDirty(true);
          setSubtasks(next);
        }}
      />
      {id !== null && isOpen && timer === null && (
        <Button
          variant="ghost"
          icon="timer"
          label={`Se concentrer ${FOCUS_MINUTES} min sur cette tâche`}
          disabled={busy || form.title.trim() === ''}
          onPress={() =>
            void submit(
              async (db) => {
                await saveTaskWithSubtasks(db, id, form, subtasks, Date.now());
                await beginTimer(db, startTimer('focus', FOCUS_MINUTES * 60_000, id, Date.now()));
              },
              () => router.dismissTo('/focus'),
            )
          }
        />
      )}
    </FormScreen>
  );
}
