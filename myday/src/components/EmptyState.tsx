import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';

import { AppText } from './AppText';
import { Button, type IconName } from './Button';
import { Card } from './Card';

interface EmptyStateProps {
  icon: IconName;
  message: string;
  action?: { label: string; onPress: () => void };
}

export function EmptyState({ icon, message, action }: EmptyStateProps) {
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Ionicons name={icon} size={22} color={colors.textMuted} />
        <AppText muted style={styles.message}>
          {message}
        </AppText>
      </View>
      {action && <Button variant="secondary" label={action.label} onPress={action.onPress} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  message: { flex: 1 },
});
