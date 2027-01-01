import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { CardRow, type RowPlace } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
import { colors, durations, radius, spacing } from '@/theme';

interface SuggestionRowProps {
  icon: IconName;
  iconColor?: string;
  /** Heure proposée, à gauche, pour le planning. */
  time?: string;
  title: string;
  detail: string;
  /** Ce que fait le bouton d'acceptation, pour les lecteurs d'écran. */
  acceptLabel?: string;
  onOpen: () => void;
  /** Absent s'il n'y a pas de solution à proposer. */
  onAccept?: () => void;
  onDecline: () => void;
  disabled: boolean;
  place: RowPlace;
}

/** Une proposition : toucher le texte ouvre l'élément, la coche accepte, la croix refuse. */
export function SuggestionRow({
  icon, iconColor = colors.accent, time, title, detail, acceptLabel, onOpen, onAccept, onDecline, disabled, place,
}: SuggestionRowProps) {
  return (
    <Animated.View exiting={FadeOut.duration(durations.fast)} layout={LinearTransition.duration(durations.normal)}>
      <CardRow place={place}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[time, title, detail].filter(Boolean).join(', ')}
            onPress={onOpen}
            style={({ pressed }) => [styles.main, pressed && styles.pressed]}
          >
            {time ? (
              <AppText variant="label" tabular maxFontSizeMultiplier={1.2} style={styles.time}>
                {time}
              </AppText>
            ) : (
              <Icon name={icon} size={19} color={iconColor} />
            )}
            <View style={styles.text}>
              <AppText numberOfLines={2}>{title}</AppText>
              <AppText variant="caption" muted tabular>
                {detail}
              </AppText>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Refuser : ${title}`}
            disabled={disabled}
            hitSlop={{ top: 4, bottom: 4, left: 2 }}
            onPress={onDecline}
            style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
          >
            <Icon name="x" size={18} color={colors.textMuted} />
          </Pressable>
          {onAccept && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${acceptLabel ?? 'Accepter'} : ${title}`}
              disabled={disabled}
              hitSlop={{ top: 4, bottom: 4, right: 4 }}
              onPress={onAccept}
              style={({ pressed }) => [styles.choice, styles.accept, pressed && styles.pressed]}
            >
              <Icon name="check" size={18} color={colors.accent} />
            </Pressable>
          )}
        </View>
      </CardRow>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingRight: spacing.md },
  main: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingVertical: 10,
  },
  time: { width: 42, color: colors.accent },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
  choice: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  accept: { backgroundColor: colors.accentSoft },
});
