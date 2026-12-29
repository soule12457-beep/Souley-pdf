import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { DateSheet } from '@/components/DateSheet';
import { ColorField, FormScreen, NotesField, TitleField } from '@/components/Form';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { NotFound } from '@/components/NotFound';
import { confirmDelete } from '@/components/Overlays';
import { deleteProject, getProject, saveProject, type ProjectInput } from '@/features/projects/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { useToday } from '@/hooks/useToday';
import { defaultItemColor } from '@/theme';
import { formatDayMedium } from '@/utils/dates';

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
  const today = useToday();
  const [form, setForm] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [choosingDate, setChoosingDate] = useState(false);
  const { busy, submit } = useFormActions(dirty);
  const update = (changes: Partial<ProjectInput>) => {
    setDirty(true);
    setForm((current) => ({ ...current, ...changes }));
  };

  return (
    <FormScreen
      canSave={!busy && form.name.trim() !== ''}
      onSave={() => void submit((db) => saveProject(db, id, form, Date.now()))}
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
      <Stack.Screen options={{ title: id === null ? 'Nouveau projet' : 'Modifier le projet' }} />
      <TitleField
        label="Nom"
        placeholder="Nom du projet"
        autoFocus={id === null}
        maxLength={100}
        value={form.name}
        onChangeText={(name) => update({ name })}
      />
      <NotesField
        label="Description"
        placeholder="À quoi sert ce projet ?"
        value={form.description}
        onChangeText={(description) => update({ description })}
      />
      <RowGroup>
        <PropertyRow
          icon="calendar"
          label="Échéance"
          value={form.due_date && formatDayMedium(form.due_date, today)}
          placeholder="Aucune"
          onPress={() => setChoosingDate(true)}
          onClear={() => update({ due_date: null })}
        />
      </RowGroup>
      <ColorField value={form.color} onChange={(color) => update({ color })} />
      <DateSheet
        visible={choosingDate}
        onClose={() => setChoosingDate(false)}
        title="Échéance"
        value={form.due_date}
        onChange={(due_date) => update({ due_date })}
      />
    </FormScreen>
  );
}
