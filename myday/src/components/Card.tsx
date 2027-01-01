import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';

/** Surface posée sur le fond, avec un fin contour. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Place d'une ligne dans son groupe : la première et la dernière portent les arrondis. */
export interface RowPlace {
  first: boolean;
  last: boolean;
}

export const placeOf = (index: number, count: number): RowPlace => ({ first: index === 0, last: index === count - 1 });

export const SINGLE_ROW: RowPlace = { first: true, last: true };

/**
 * Une ligne d'une carte découpée ligne par ligne : la liste reste virtualisée et chaque ligne peut
 * glisser, tout en formant visuellement une seule carte.
 */
export function CardRow({ place, children }: { place: RowPlace; children: ReactNode }) {
  return (
    <View style={[styles.row, place.first && styles.first, place.last && styles.last]}>
      {!place.first && <View style={styles.divider} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  row: {
    marginHorizontal: spacing.lg,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 3 },
  last: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    paddingBottom: 3,
  },
  divider: { height: 1, marginLeft: 48, marginRight: spacing.lg, backgroundColor: colors.outline },
});
