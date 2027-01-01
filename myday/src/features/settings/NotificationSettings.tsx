import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { Icon } from '@/components/Icon';
import { ListRow, PropertyRow, RowGroup, SwitchRow } from '@/components/ListRow';
import { askForReminders, REMINDER_OPTIONS, reminderLabel } from '@/components/ReminderField';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import { getChipStatus, openChipSettings, type ChipStatus } from '@/services/liveTimer';
import {
  getNotificationStatus, requestNotificationPermission, type NotificationStatus,
} from '@/services/notifications';
import { colors } from '@/theme';

import type { Preferences } from './preferences';

const STATUS_TEXT: Record<NotificationStatus, string> = {
  granted: 'Autorisées',
  denied: 'Bloquées. Touche ici pour ouvrir les réglages Android.',
  undetermined: 'Touche ici pour recevoir tes rappels et la fin des sessions Focus.',
  unsupported: "Disponibles seulement dans l'application Android.",
};

const CHIP_TEXT: Record<ChipStatus, string> = {
  allowed: 'Autorisé dans la barre d’état et sur l’écran verrouillé.',
  blocked: 'Bloqué. Touche ici pour l’autoriser dans les réglages Android.',
};

/** Heures proposées la première fois. */
const MORNING = '07:30';
const EVENING = '20:00';

export interface SettingsSectionProps {
  preferences: Preferences;
  onChange: (changes: Partial<Preferences>) => void;
}

/** Autorisations Android, types de rappels voulus et résumés du matin et du soir. */
export function NotificationSettings({ preferences, onChange }: SettingsSectionProps) {
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [chip, setChip] = useState(getChipStatus);
  const [panel, setPanel] = useState<'reminder' | 'morning' | 'evening' | null>(null);
  const sheet = (name: typeof panel) => ({ visible: panel === name, onClose: () => setPanel(null) });
  const refresh = useCallback(() => {
    void getNotificationStatus().then((next) => {
      setStatus(next);
      setChip(getChipStatus());
    });
  }, []);

  useEffect(() => {
    refresh();
    // L'autorisation a pu changer dans les réglages Android.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const openNotifications = () => {
    if (status === 'undetermined') void requestNotificationPermission().then(setStatus);
    else if (status !== 'unsupported') void Linking.openSettings();
  };
  /** Un choix qui suppose des notifications demande l'autorisation au même moment. */
  const enable = (changes: Partial<Preferences>) => {
    onChange(changes);
    void askForReminders().then(refresh);
  };

  return (
    <>
      <RowGroup>
        <ListRow
          icon={status === 'denied' ? 'bell-off' : 'bell'}
          label="Notifications"
          detail={status ? STATUS_TEXT[status] : undefined}
          onPress={openNotifications}
          right={status === 'granted' ? <Icon name="check" color={colors.success} /> : undefined}
        />
        {chip && (
          <ListRow
            icon="timer"
            label="Minuteur en direct"
            detail={CHIP_TEXT[chip]}
            onPress={openChipSettings}
            right={chip === 'allowed' ? <Icon name="check" color={colors.success} /> : undefined}
          />
        )}
      </RowGroup>
      <RowGroup>
        <SwitchRow
          icon="list-checks"
          label="Rappels des tâches"
          value={preferences.notifyTasks}
          onChange={(notifyTasks) => onChange({ notifyTasks })}
        />
        <SwitchRow
          icon="calendar"
          label="Rappels des événements"
          value={preferences.notifyEvents}
          onChange={(notifyEvents) => onChange({ notifyEvents })}
        />
        <SwitchRow
          icon="repeat"
          label="Rappels des habitudes"
          value={preferences.notifyHabits}
          onChange={(notifyHabits) => onChange({ notifyHabits })}
        />
        <PropertyRow
          icon="calendar-clock"
          label="Rappel proposé"
          value={reminderLabel(preferences.defaultReminder)}
          onPress={() => setPanel('reminder')}
        />
      </RowGroup>
      <RowGroup>
        <PropertyRow
          icon="sun"
          label="Programme du matin"
          value={preferences.morning}
          placeholder="Non"
          onPress={() => setPanel('morning')}
          onClear={() => onChange({ morning: null })}
        />
        <PropertyRow
          icon="moon"
          label="Bilan du soir"
          value={preferences.evening}
          placeholder="Non"
          onPress={() => setPanel('evening')}
          onClear={() => onChange({ evening: null })}
        />
      </RowGroup>

      <OptionSheet
        {...sheet('reminder')}
        title="Rappel proposé"
        options={REMINDER_OPTIONS}
        value={preferences.defaultReminder}
        onSelect={(defaultReminder) => (defaultReminder === null ? onChange : enable)({ defaultReminder })}
      />
      <TimeSheet
        {...sheet('morning')}
        title="Programme du matin"
        value={preferences.morning ?? MORNING}
        onChange={(morning) => enable({ morning })}
      />
      <TimeSheet
        {...sheet('evening')}
        title="Bilan du soir"
        value={preferences.evening ?? EVENING}
        onChange={(evening) => enable({ evening })}
      />
    </>
  );
}
