import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { Slider } from '@/components/Slider';
import { fonts, spacing } from '@/theme';
import { formatDuration } from '@/utils/dates';

export const MAX_MINUTES = 180;

interface DurationSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Durée de départ, en minutes. */
  initial: number;
  onSelect: (minutes: number) => void;
}

/** Durée au choix, à la minute près. */
export function DurationSheet({ visible, onClose, initial, onSelect }: DurationSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Durée personnalisée">
      <Chooser
        initial={initial}
        onSelect={(minutes) => {
          onClose();
          onSelect(minutes);
        }}
      />
    </Sheet>
  );
}

/** Monté à chaque ouverture : il repart donc toujours de la durée actuelle. */
function Chooser({ initial, onSelect }: Pick<DurationSheetProps, 'initial' | 'onSelect'>) {
  const [minutes, setMinutes] = useState(initial);
  return (
    <View style={styles.root}>
      <View style={styles.value}>
        <IconButton icon="minus" label="Une minute de moins" disabled={minutes <= 1} onPress={() => setMinutes(minutes - 1)} />
        <AppText tabular maxFontSizeMultiplier={1} accessibilityLiveRegion="polite" style={styles.figure}>
          {formatDuration(minutes * 60)}
        </AppText>
        <IconButton
          icon="plus"
          label="Une minute de plus"
          disabled={minutes >= MAX_MINUTES}
          onPress={() => setMinutes(minutes + 1)}
        />
      </View>
      <View style={styles.slider}>
        <Slider
          label="Durée"
          value={minutes}
          min={1}
          max={MAX_MINUTES}
          format={(value) => formatDuration(value * 60)}
          onChange={setMinutes}
        />
      </View>
      <Button label="Valider" onPress={() => onSelect(minutes)} style={styles.confirm} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, paddingHorizontal: spacing.lg },
  value: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  figure: { minWidth: 150, textAlign: 'center', fontFamily: fonts.titleMedium, fontSize: 36, lineHeight: 46, letterSpacing: -1 },
  slider: { flexDirection: 'row' },
  confirm: { minHeight: 52 },
});
