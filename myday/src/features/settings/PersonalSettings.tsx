import { useState } from 'react';

import { PropertyRow, RowGroup, SwitchRow } from '@/components/ListRow';
import { OptionSheet } from '@/components/Sheet';
import { formatDuration } from '@/utils/dates';

import type { SettingsSectionProps } from './NotificationSettings';
import { START_TABS } from './preferences';

const EVENT_MINUTES = [15, 30, 45, 60, 90, 120].map((value) => ({ value, label: formatDuration(value * 60) }));

/** Ouverture, sections de l'accueil, durée des événements et vibrations. */
export function PersonalSettings({ preferences, onChange }: SettingsSectionProps) {
  const [panel, setPanel] = useState<'tab' | 'event' | null>(null);
  const sheet = (name: typeof panel) => ({ visible: panel === name, onClose: () => setPanel(null) });
  return (
    <>
      <RowGroup>
        <PropertyRow
          icon="house"
          label="Ouvrir MyDay sur"
          value={START_TABS.find((tab) => tab.value === preferences.startTab)!.label}
          onPress={() => setPanel('tab')}
        />
        <PropertyRow
          icon="clock"
          label="Durée d'un événement"
          value={formatDuration(preferences.eventMinutes * 60)}
          onPress={() => setPanel('event')}
        />
        <SwitchRow
          icon="smartphone"
          label="Vibrations"
          detail="En cochant, et à la fin d'une session Focus."
          value={preferences.haptics}
          onChange={(haptics) => onChange({ haptics })}
        />
      </RowGroup>
      <RowGroup>
        <SwitchRow
          icon="repeat"
          label="Habitudes sur l'accueil"
          value={preferences.homeHabits}
          onChange={(homeHabits) => onChange({ homeHabits })}
        />
        <SwitchRow
          icon="chart-no-axes-column"
          label="Semaine sur l'accueil"
          value={preferences.homeWeek}
          onChange={(homeWeek) => onChange({ homeWeek })}
        />
        <SwitchRow
          icon="folder"
          label="Projets sur l'accueil"
          value={preferences.homeProjects}
          onChange={(homeProjects) => onChange({ homeProjects })}
        />
      </RowGroup>

      <OptionSheet
        {...sheet('tab')}
        title="Ouvrir MyDay sur"
        options={START_TABS}
        value={preferences.startTab}
        onSelect={(startTab) => onChange({ startTab })}
      />
      <OptionSheet
        {...sheet('event')}
        title="Durée d'un événement"
        options={EVENT_MINUTES}
        value={preferences.eventMinutes}
        onSelect={(eventMinutes) => onChange({ eventMinutes })}
      />
    </>
  );
}
