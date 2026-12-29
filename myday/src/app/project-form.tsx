import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { DateField } from '@/components/DateTimeFields';
import { ColorField, Field, FormScreen, TextField } from '@/components/Form';
import { NotFound } from '@/components/NotFound';
import { deleteProject, getProject, saveProject, type ProjectInput } from '@/features/projects/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { defaultItemColor } from '@/theme';
import { confirmDelete } from '@/utils/confirm';

export default function ProjectFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : null;
  const project = useQuery(getProject, id ?? -1);

  if (project === undefined) return null;
  if (id !== null && project === null) return <NotFound />;
  const initial: ProjectInput = project ?? { name: '', description: '', color: defaultItemColor, due_date: null };
  return <ProjectForm id={id} initial={initial} />;
}

function ProjectForm({ id, initial }: { id: number | null; initial: ProjectInput }) {
  const router = useRouter();
  const { busy, submit } = useFormActions();
  const [form, setForm] = useState(initial);
  const update = (changes: Partial<ProjectInput>) => setForm((current) => ({ ...current, ...changes }));

  return (
    <FormScreen
      canSave={!busy && form.name.trim() !== ''}
      onSave={() => submit((db) => saveProject(db, id, form, Date.now()))}
      onDelete={
        id === null
          ? undefined
          : () =>
              confirmDelete('Supprimer ce projet ?', 'Ses tâches seront conservées, sans projet.', () => {
                // La page du projet n'existe plus : on revient à la liste.
                void submit(
                  (db) => deleteProject(db, id),
                  () => router.dismissTo('/projects'),
                );
              })
      }>
      <TextField
        label="Nom"
        placeholder="Nom du projet"
        autoFocus={id === null}
        maxLength={100}
        value={form.name}
        onChangeText={(name) => update({ name })}
      />
      <TextField
        label="Description"
        multiline
        value={form.description}
        onChangeText={(description) => update({ description })}
      />
      <Field label="Échéance (facultatif)">
        <DateField
          label="Échéance"
          value={form.due_date}
          onChange={(due_date) => update({ due_date })}
          onClear={() => update({ due_date: null })}
        />
      </Field>
      <ColorField value={form.color} onChange={(color) => update({ color })} />
    </FormScreen>
  );
}
