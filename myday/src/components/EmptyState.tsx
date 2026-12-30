import { StyleSheet, View } from 'react-native';

import { colors, gutter, radius, spacing } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

interface EmptyStateProps {
  icon: IconName;
  title: string;
  message?: string;
  action?: { label: string; icon?: IconName; onPress: () => void };
}

export function EmptyState({ icon, title, message, action }: EmptyStateProps) {
  return (
    <View style={styles.root}>
      <View style={styles.icon}>
        <Icon name={icon} size={24} color={colors.accent} />
      </View>
      <AppText variant="heading" style={styles.centered}>
        {title}
      </AppText>
      {message && (
        <AppText variant="label" muted style={[styles.centered, styles.message]}>
          {message}
        </AppText>
      )}
      {action && (
        <Button
          variant="secondary"
          icon={action.icon ?? 'plus'}
          label={action.label}
          onPress={action.onPress}
          style={styles.action}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: gutter, paddingVertical: 40 },
  icon: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
  },
  centered: { textAlign: 'center' },
  message: { maxWidth: 290 },
  action: { marginTop: spacing.lg },
});
