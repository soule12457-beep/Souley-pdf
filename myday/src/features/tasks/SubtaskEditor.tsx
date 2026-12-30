import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { CheckButton } from '@/components/CheckButton';
import { PlainInput } from '@/components/Form';
import { Icon } from '@/components/Icon';
import { RowGroup } from '@/components/ListRow';
import { ProgressBar } from '@/components/Progress';
import { colors, gutter, spacing } from '@/theme';

import { withDraft, type SubtaskInput } from './repository';

interface SubtaskEditorProps {
  value: SubtaskInput[];
  onChange: (subtasks: SubtaskInput[]) => void;
  /** Cocher ne passe pas par `onChange` : une sous-tâche déjà enregistrée l'est aussitôt. */
  onToggle: (index: number) => void;
  /** Texte en cours de saisie, gardé par le formulaire pour ne pas le perdre à l'enregistrement. */
  draft: string;
  onDraftChange: (text: string) => void;
}

/** Sous-tâches d'une tâche : ajouter, renommer, cocher, retirer, avec l'avancement. */
export function SubtaskEditor({ value, onChange, onToggle, draft, onDraftChange }: SubtaskEditorProps) {
  const [adding, setAdding] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const done = value.filter((subtask) => subtask.done).length;

  const add = () => {
    if (draft.trim() === '') return;
    onChange(withDraft(value, draft));
    onDraftChange('');
  };

  return (
    <View>
      <View style={styles.header} accessible accessibilityLabel={`Sous-tâches : ${done} sur ${value.length} terminées`}>
        <AppText variant="section" style={styles.flex}>
          Sous-tâches
        </AppText>
        {value.length > 0 && (
          <AppText variant="label" muted tabular>
            {done}/{value.length}
          </AppText>
        )}
      </View>
      {value.length > 0 && (
        <View style={styles.progress}>
          <ProgressBar progress={done / value.length} height={6} />
        </View>
      )}
      <RowGroup>
        {value.map((subtask, index) => (
          <View key={index} style={styles.row}>
            <CheckButton
              size={19}
              checked={subtask.done}
              label={`Sous-tâche ${subtask.title}`}
              onToggle={() => onToggle(index)}
            />
            <PlainInput
              label={`Titre de la sous-tâche ${index + 1}`}
              value={subtask.title}
              maxLength={200}
              onChangeText={(title) => onChange(value.map((item, i) => (i === index ? { ...item, title } : item)))}
              style={subtask.done && styles.done}
            />
            <IconButton
              icon="x"
              size={17}
              label={`Supprimer la sous-tâche ${subtask.title}`}
              onPress={() => onChange(value.filter((_, i) => i !== index))}
            />
          </View>
        ))}
        {adding && (
          <View style={styles.row}>
            <View style={styles.bullet}>
              <Icon name="circle" size={19} color={colors.borderStrong} />
            </View>
            <PlainInput
              ref={input}
              autoFocus
              label="Nouvelle sous-tâche"
              placeholder="Nouvelle sous-tâche"
              value={draft}
              maxLength={200}
              // Valider au clavier ajoute la sous-tâche et garde le champ prêt pour la suivante.
              submitBehavior="submit"
              blurOnSubmit={false}
              returnKeyType="next"
              onChangeText={onDraftChange}
              onSubmitEditing={add}
              onBlur={() => {
                add();
                setAdding(false);
              }}
            />
          </View>
        )}
        <Button
          variant="ghost"
          icon="plus"
          label="Ajouter une sous-tâche"
          onPress={() => {
            // Le champ est déjà ouvert : le bouton ajoute ce qui est écrit et enchaîne.
            add();
            setAdding(true);
            input.current?.focus();
          }}
        />
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingHorizontal: gutter },
  progress: { paddingHorizontal: gutter, paddingBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  bullet: { width: 48, alignItems: 'center' },
  done: { color: colors.textFaint, textDecorationLine: 'line-through' },
});
