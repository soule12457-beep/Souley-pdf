import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/Chip';
import { Sheet } from '@/components/Sheet';
import type { Project } from '@/features/projects/repository';
import { colors, gutter, spacing } from '@/theme';

import { isFiltering, NO_CRITERIA, type TaskCriteria } from './filters';

const PRIORITIES = [
  { value: 0, label: 'Toutes' },
  { value: 1, label: 'Moyenne et haute', color: colors.warning },
  { value: 2, label: 'Haute', color: colors.danger },
] as const;

const SORTS = [
  { value: 'date', label: 'Par date' },
  { value: 'priority', label: 'Par priorité' },
] as const;

interface FilterSheetProps {
  visible: boolean;
  onClose: () => void;
  value: TaskCriteria;
  projects: Project[];
  onChange: (value: TaskCriteria) => void;
}

/** Tri, puis filtre par priorité et par projet. Le résultat change tout de suite derrière le panneau. */
export function FilterSheet({ visible, onClose, value, projects, onChange }: FilterSheetProps) {
  const projectOptions = [
    { value: null, label: 'Tous' },
    ...projects.map((project) => ({ value: project.id, label: project.name, color: project.color })),
    { value: 0, label: 'Sans projet' },
  ];
  return (
    <Sheet visible={visible} onClose={onClose} title="Trier et filtrer">
      <View style={styles.content}>
        <AppText variant="label" muted>
          Ordre
        </AppText>
        <ChipGroup align="left" options={SORTS} value={value.sort} onChange={(sort) => onChange({ ...value, sort })} />
        <AppText variant="label" muted style={styles.next}>
          Priorité
        </AppText>
        <ChipGroup
          align="left"
          options={PRIORITIES}
          value={value.minPriority}
          onChange={(minPriority) => onChange({ ...value, minPriority })}
        />
        {projects.length > 0 && (
          <>
            <AppText variant="label" muted style={styles.next}>
              Projet
            </AppText>
            <ChipGroup
              align="left"
              options={projectOptions}
              value={value.project}
              onChange={(project) => onChange({ ...value, project })}
            />
          </>
        )}
        <View style={styles.actions}>
          <Button
            variant="secondary"
            label="Effacer"
            disabled={!isFiltering(value)}
            onPress={() => onChange({ ...NO_CRITERIA, sort: value.sort })}
            style={styles.action}
          />
          <Button label="Afficher" onPress={onClose} style={styles.action} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingHorizontal: gutter },
  next: { marginTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  action: { flex: 1 },
});
