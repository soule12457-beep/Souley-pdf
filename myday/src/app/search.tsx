import { useRouter, type Href } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Icon, type IconName } from '@/components/Icon';
import { ListRow } from '@/components/ListRow';
import { search, type SearchResult } from '@/features/search/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, fonts, radius, spacing } from '@/theme';
import { formatDayMedium } from '@/utils/dates';

const KINDS: Record<SearchResult['kind'], { icon: IconName; label: string; href: (id: number) => Href }> = {
  task: { icon: 'circle', label: 'Tâche', href: (id) => ({ pathname: '/task-form', params: { id } }) },
  event: { icon: 'calendar', label: 'Événement', href: (id) => ({ pathname: '/event-form', params: { id } }) },
  project: { icon: 'folder', label: 'Projet', href: (id) => ({ pathname: '/project/[id]', params: { id } }) },
  habit: { icon: 'repeat', label: 'Habitude', href: (id) => ({ pathname: '/habit/[id]', params: { id } }) },
};

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const [text, setText] = useState('');
  const query = useDeferredValue(text);
  const results = useQuery(search, query) ?? [];

  return (
    <View style={styles.root}>
      <View style={styles.field}>
        <Icon name="search" size={19} />
        <TextInput
          autoFocus
          accessibilityLabel="Rechercher"
          placeholder="Tâche, événement, projet…"
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.accentFill}
          cursorColor={colors.accent}
          returnKeyType="search"
          value={text}
          onChangeText={setText}
          style={styles.input}
        />
        {text !== '' && <IconButton icon="x" size={18} label="Effacer la recherche" onPress={() => setText('')} />}
      </View>
      <FlatList
        data={results}
        keyExtractor={(item) => `${item.kind}-${item.id}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        ListEmptyComponent={
          query.trim() === '' ? undefined : (
            <EmptyState icon="search" title="Aucun résultat" message={`Rien ne correspond à « ${query.trim()} ».`} />
          )
        }
        renderItem={({ item }) => {
          const kind = KINDS[item.kind];
          return (
            <ListRow
              icon={item.kind === 'task' && item.done ? 'circle-check' : kind.icon}
              iconColor={item.color ?? undefined}
              label={item.title}
              detail={[kind.label, item.done ? 'terminé' : null, item.detail && formatDayMedium(item.detail, today)]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => router.push(kind.href(item.id))}
            />
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  field: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    margin: spacing.lg,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    paddingLeft: 14,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  input: { flex: 1, minHeight: 50, fontFamily: fonts.regular, fontSize: 16, color: colors.text },
});
