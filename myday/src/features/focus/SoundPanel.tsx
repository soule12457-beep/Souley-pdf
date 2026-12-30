import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Slider } from '@/components/Slider';
import { useMutation, useQuery } from '@/hooks/useData';
import { playAmbience, setAmbienceVolume, updateSoundscape, useSoundscape } from '@/services/soundscape';
import { colors, radius, spacing } from '@/theme';

import { AMBIENCES, ambienceOf, DEFAULT_SOUND, getSoundSettings, saveSoundSettings, type SoundSettings } from './sound';
import type { FocusTimer } from './timer';

/** Réglages et état du son, avec la commande lecture / arrêt. `timer` vaut null hors session. */
function useSound(timer: FocusTimer | null) {
  const mutate = useMutation();
  const settings = useQuery(getSoundSettings) ?? DEFAULT_SOUND;
  const { playing, failed } = useSoundscape();
  const save = (changes: Partial<SoundSettings>) => mutate((db) => saveSoundSettings(db, changes));
  const listen = () => updateSoundscape(timer ? { stoppedFor: null } : { preview: true });
  const toggle = () => {
    if (playing) {
      updateSoundscape(timer ? { stoppedFor: timer.startedAt } : { preview: false });
      return;
    }
    listen();
    // Relance aussi une ambiance mise en pause depuis la notification Android.
    if (settings.ambience) void playAmbience(settings.ambience);
  };
  return { settings, playing, failed, save, listen, toggle };
}

/** Choix de l'ambiance, volume, lecture et arrêt, signaux, ou silence complet. */
export function SoundPanel({ timer }: { timer: FocusTimer | null }) {
  const { settings, playing, failed, save, listen, toggle } = useSound(timer);
  const { enabled, ambience, volume, chimes } = settings;
  const [dragged, setDragged] = useState<number | null>(null);
  const shownVolume = dragged ?? volume;
  // Pendant une pause ou un repos, le son attend la reprise.
  const waiting = timer !== null && (timer.phase === 'break' || timer.runningSince === null);
  const current = ambienceOf(ambience);

  return (
    <View style={styles.panel}>
      <SwitchRow
        icon={enabled ? 'volume-2' : 'volume-x'}
        label="Sons"
        detail={enabled ? undefined : 'Tout est coupé, y compris les signaux.'}
        value={enabled}
        onChange={(next) => void save({ enabled: next })}
      />
      {enabled && (
        <>
          <View style={styles.grid}>
            {[{ id: null, label: 'Aucune', icon: 'volume-x' as IconName }, ...AMBIENCES].map((item) => {
              const selected = item.id === ambience;
              return (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  accessibilityLabel={item.id ? item.label : 'Aucune ambiance'}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void save({ ambience: item.id }).then((saved) => {
                      if (saved && item.id && !waiting) listen();
                    });
                  }}
                  style={({ pressed }) => [styles.tile, selected && styles.tileSelected, pressed && styles.pressed]}
                >
                  <Icon name={item.icon} size={22} color={selected ? colors.accent : colors.textMuted} />
                  <AppText variant="caption" numberOfLines={1} style={selected ? styles.accent : styles.tileText}>
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {current && (
            <View style={styles.volume}>
              <IconButton
                icon={playing ? 'square' : 'play'}
                size={19}
                color={colors.accent}
                label={playing ? `Arrêter : ${current.label}` : `Écouter : ${current.label}`}
                disabled={waiting}
                onPress={toggle}
              />
              <Slider
                label="Volume"
                value={shownVolume}
                max={100}
                step={5}
                format={(value) => `${value} %`}
                onChange={(value) => {
                  setDragged(value);
                  setAmbienceVolume(value);
                }}
                onCommit={(value) => void save({ volume: value })}
              />
              <AppText variant="label" muted tabular style={styles.percent}>
                {shownVolume} %
              </AppText>
            </View>
          )}
          {current && waiting && (
            <AppText variant="caption" muted style={styles.hint}>
              L’ambiance reprendra avec la concentration.
            </AppText>
          )}
          {failed && (
            <AppText variant="caption" style={styles.failed}>
              Le son n’a pas pu être lu. Le minuteur continue normalement.
            </AppText>
          )}
          <SwitchRow
            icon="bell"
            label="Signaux de début et de fin"
            value={chimes}
            onChange={(next) => void save({ chimes: next })}
          />
        </>
      )}
    </View>
  );
}

interface NowPlayingProps {
  timer: FocusTimer;
  /** Les barres du son se figent. */
  calm: boolean;
  onOpen: () => void;
}

/** Ambiance en cours pendant une session : son nom, et lecture ou arrêt en un geste. */
export function NowPlaying({ timer, calm, onOpen }: NowPlayingProps) {
  const { settings, playing, toggle } = useSound(timer);
  const current = settings.enabled ? ambienceOf(settings.ambience) : null;
  const waiting = timer.runningSince === null;
  return (
    <View style={styles.pill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ambiance sonore : ${current?.label ?? (settings.enabled ? 'aucune' : 'sons coupés')}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.pillMain, pressed && styles.pressed]}
      >
        {playing ? <Bars calm={calm} /> : <Icon name={current?.icon ?? 'volume-x'} size={18} color={colors.textMuted} />}
        <AppText variant="label" muted={!playing} numberOfLines={1} style={styles.pillText}>
          {current?.label ?? (settings.enabled ? 'Ambiance sonore' : 'Sons coupés')}
        </AppText>
        {!current && <Icon name="chevron-right" size={16} color={colors.textFaint} />}
      </Pressable>
      {current && (
        <IconButton
          icon={playing ? 'square' : 'play'}
          size={17}
          color={colors.accent}
          label={playing ? "Arrêter l'ambiance" : "Lancer l'ambiance"}
          disabled={waiting}
          onPress={toggle}
        />
      )}
    </View>
  );
}

/** Trois barres qui bougent tant que le son s'entend. */
function Bars({ calm }: { calm: boolean }) {
  return (
    <View style={styles.bars}>
      <Bar duration={520} rest={0.55} calm={calm} />
      <Bar duration={390} rest={1} calm={calm} />
      <Bar duration={640} rest={0.75} calm={calm} />
    </View>
  );
}

function Bar({ duration, rest, calm }: { duration: number; rest: number; calm: boolean }) {
  const still = useReducedMotion();
  const level = useSharedValue(0.35);
  useEffect(() => {
    level.set(
      still || calm
        ? withTiming(rest, { duration: 400 })
        : withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [duration, rest, calm, level, still]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scaleY: level.get() }] }));
  return <Animated.View style={[styles.bar, animated]} />;
}

interface SwitchRowProps {
  icon: IconName;
  label: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

function SwitchRow({ icon, label, detail, value, onChange }: SwitchRowProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [styles.switchRow, pressed && styles.pressed]}
    >
      <Icon name={icon} size={19} color={value ? colors.text : colors.textFaint} />
      <View style={styles.flex}>
        <AppText variant="label">{label}</AppText>
        {detail && (
          <AppText variant="caption" muted>
            {detail}
          </AppText>
        )}
      </View>
      {/* Toute la ligne est le bouton : l'interrupteur ne fait que montrer l'état. */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden>
        <Switch
          value={value}
          trackColor={{ true: colors.accentFill, false: colors.pressed }}
          thumbColor={value ? colors.onAccent : colors.textMuted}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg },
  tile: {
    // Trois colonnes égales, quelle que soit la largeur.
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 74,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.cardRaised,
  },
  tileSelected: { borderColor: 'rgba(168, 152, 250, 0.45)', backgroundColor: colors.accentSoft },
  tileText: { color: colors.textMuted },
  accent: { color: colors.accent },
  pressed: { opacity: 0.7 },
  volume: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.sm, paddingRight: spacing.lg },
  percent: { width: 48, textAlign: 'right' },
  hint: { paddingHorizontal: spacing.lg },
  failed: { paddingHorizontal: spacing.lg, color: colors.warning },
  switchRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  pill: {
    minHeight: 48,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  pillMain: {
    minHeight: 46,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
  },
  pillText: { flexShrink: 1 },
  bars: { width: 18, height: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  bar: { width: 3, height: 15, borderRadius: 2, backgroundColor: colors.accent },
});
