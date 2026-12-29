import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/Button';
import { CheckButton } from '@/components/CheckButton';
import { PlainInput } from '@/components/Form';
import { Icon } from '@/components/Icon';
import { RowGroup } from '@/components/ListRow';
import { colors, spacing } from '@/theme';

import type { SubtaskInput } from './repository';

interface SubtaskEditorProps {
  value: SubtaskInput[];
  onChange: (subtasks: SubtaskInput[]) => void;
}

/** Étapes d'une tâche. Valider le clavier ajoute l'étape et garde le champ prêt pour la suivante. */
export function SubtaskEditor({ value, onChange }: SubtaskEditorProps) {
  const [draft, setDraft] = useState('');
  const update = (index: number, changes: Partial<SubtaskInput>) =>
    onChange(value.map((subtask, i) => (i === index ? { ...subtask, ...changes } : subtask)));
  const add = () => {
    if (draft.trim() !== '') onChange([...value, { title: draft.trim(), done: false }]);
    setDraft('');
  };

  return (
    <RowGroup>
      {value.map((subtask, index) => (
        <View key={index} style={styles.row}>
          <CheckButton
            size={19}
            checked={subtask.done}
            label={`Étape ${subtask.title}`}
            onToggle={() => update(index, { done: !subtask.done })}
          />
          <PlainInput
            label={`Étape ${index + 1}`}
            value={subtask.title}
            maxLength={200}
            onChangeText={(title) => update(index, { title })}
            style={subtask.done && styles.done}
          />
          <IconButton
            icon="x"
            size={17}
            label={`Retirer l'étape ${subtask.title}`}
            onPress={() => onChange(value.filter((_, i) => i !== index))}
          />
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.plus}>
          <Icon name="plus" size={19} color={colors.textFaint} />
        </View>
        <PlainInput
          label="Ajouter une étape"
          placeholder="Ajouter une étape"
          value={draft}
          maxLength={200}
          submitBehavior="submit"
          returnKeyType="done"
          onChangeText={setDraft}
          onSubmitEditing={add}
          onBlur={add}
        />
      </View>
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  plus: { width: 48, alignItems: 'center' },
  done: { color: colors.textFaint, textDecorationLine: 'line-through' },
});
