import { useState } from 'react';

import { PropertyRow, RowGroup, SwitchRow } from '@/components/ListRow';
import { showToast } from '@/components/Overlays';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import { formatDuration } from '@/utils/dates';

import type { SettingsSectionProps } from './NotificationSettings';
import { START_TABS } from './preferences';

const EVENT_MINUTES = [15, 30, 45, 60, 90, 120].map((value) => ({ value, label: formatDuration(value * 60) }));

const TASK_MINUTES = [10, 15, 30, 45, 60].map((value) => ({ value, label: formatDuration(value * 60) }));
const HAPTIC_LEVELS = [
  { value: 'off', label: 'Aucune' },
  { value: 'light', label: 'Essentielles', detail: 'Cocher, déplacer' },
  { value: 'full', label: 'Toutes', detail: 'Et chaque choix' },
] as const;

/** Ouverture, sections de l'accueil, durée des événements et vibrations. */
export function PersonalSettings({ preferences, onChange }: SettingsSectionProps) {
  const [panel, setPanel] = useState<'tab' | 'event' | 'haptics' | 'start' | 'end' | 'task' | null>(null);
  const sheet = (name: typeof panel) => ({ visible: panel === name, onClose: () => setPanel(null) });
  const changeDay = (dayStart: string, dayEnd: string) => {
    if (dayStart < dayEnd) onChange({ dayStart, dayEnd });
    else showToast({ tone: 'error', text: 'La journée doit finir après son début.' });
  };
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
        <PropertyRow
          icon="smartphone"
          label="Vibrations"
          value={HAPTIC_LEVELS.find((item) => item.value === preferences.haptics)!.label}
          onPress={() => setPanel('haptics')}
        />
      </RowGroup>
      <RowGroup>
        <PropertyRow
          icon="sunrise"
          label="Début de journée"
          value={preferences.dayStart}
          onPress={() => setPanel('start')}
        />
        <PropertyRow
          icon="moon"
          label="Fin de journée"
          value={preferences.dayEnd}
          onPress={() => setPanel('end')}
        />
        <PropertyRow
          icon="hourglass"
          label="Tâche sans durée"
          value={formatDuration(preferences.taskMinutes * 60)}
          onPress={() => setPanel('task')}
        />
        <SwitchRow
          icon="calendar-check"
          label="Propositions sur l'accueil"
          detail="Conflits, retards et tâches à placer. Rien ne change sans ton accord."
          value={preferences.homeOrganize}
          onChange={(homeOrganize) => onChange({ homeOrganize })}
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
        {...sheet('haptics')}
        title="Vibrations"
        options={HAPTIC_LEVELS}
        value={preferences.haptics}
        onSelect={(haptics) => onChange({ haptics })}
      />
      <TimeSheet
        {...sheet('start')}
        title="Début de journée"
        value={preferences.dayStart}
        onChange={(dayStart) => changeDay(dayStart, preferences.dayEnd)}
      />
      <TimeSheet
        {...sheet('end')}
        title="Fin de journée"
        value={preferences.dayEnd}
        onChange={(dayEnd) => changeDay(preferences.dayStart, dayEnd)}
      />
      <OptionSheet
        {...sheet('task')}
        title="Tâche sans durée"
        options={TASK_MINUTES}
        value={preferences.taskMinutes}
        onSelect={(taskMinutes) => onChange({ taskMinutes })}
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
