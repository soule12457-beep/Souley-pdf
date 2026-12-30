import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { colors, gutter, spacing } from '@/theme';
import { fromMinutes, toMinutes, toTimeKey } from '@/utils/dates';

import { AppText } from './AppText';
import { Button, IconButton } from './Button';
import { Sheet } from './Sheet';

interface TimeSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  value: string | null;
  onChange: (time: string) => void;
}

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const MINUTES = Array.from({ length: 12 }, (_, index) => index * 5);

/** Choix d'une heure en deux gestes : l'heure, puis les minutes ; − et + ajustent à la minute près. */
export function TimeSheet({ visible, onClose, title = 'Heure', ...picker }: TimeSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <TimePicker onClose={onClose} {...picker} />
    </Sheet>
  );
}

function TimePicker({ value, onChange, onClose }: Omit<TimeSheetProps, 'visible' | 'title'>) {
  // Sans heure déjà choisie, on propose la prochaine heure pleine.
  const [minutes, setMinutes] = useState(() => (value ? toMinutes(value) : ((new Date().getHours() + 1) % 24) * 60));
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const shift = (delta: number) => setMinutes((minutes + delta + 1440) % 1440);
  return (
    <ScrollView bounces={false} contentContainerStyle={styles.content}>
      <View style={styles.display}>
        <IconButton icon="minus" label="Une minute de moins" onPress={() => shift(-1)} />
        <AppText variant="title" tabular accessibilityLiveRegion="polite" style={styles.time}>
          {fromMinutes(minutes)}
        </AppText>
        <IconButton icon="plus" label="Une minute de plus" onPress={() => shift(1)} />
      </View>
      <AppText variant="caption" muted>
        Heure
      </AppText>
      <Grid values={HOURS} selected={hour} unit="h" onSelect={(next) => setMinutes(next * 60 + minute)} />
      <AppText variant="caption" muted>
        Minutes
      </AppText>
      <Grid values={MINUTES} selected={minute} unit="min" onSelect={(next) => setMinutes(hour * 60 + next)} />
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label="Maintenant"
          onPress={() => setMinutes(toMinutes(toTimeKey(new Date())))}
          style={styles.flex}
        />
        <Button
          label="Valider"
          onPress={() => {
            onClose();
            onChange(fromMinutes(minutes));
          }}
          style={styles.flex}
        />
      </View>
    </ScrollView>
  );
}

interface GridProps {
  values: number[];
  selected: number;
  unit: string;
  onSelect: (value: number) => void;
}

function Grid({ values, selected, unit, onSelect }: GridProps) {
  return (
    <View style={styles.grid}>
      {values.map((value) => (
        <Pressable
          key={value}
          accessibilityRole="button"
          accessibilityLabel={`${value} ${unit}`}
          accessibilityState={{ selected: value === selected }}
          onPress={() => onSelect(value)}
          style={styles.cell}
        >
          <View style={[styles.value, value === selected && styles.selected]}>
            <AppText variant="label" tabular style={{ color: value === selected ? colors.onAccent : colors.text }}>
              {String(value).padStart(2, '0')}
            </AppText>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xs, paddingHorizontal: gutter },
  display: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  time: { minWidth: 104, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, marginBottom: spacing.sm },
  cell: { width: `${100 / 6}%`, padding: 3 },
  value: {
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.cardRaised,
  },
  selected: { backgroundColor: colors.accentFill },
  actions: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.xs },
  flex: { flex: 1 },
});
