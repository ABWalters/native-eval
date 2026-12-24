import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft,
  GitCompare,
  Layers,
  LayoutList,
  MessageSquare,
  Settings,
} from './Icons';
import { c, font } from '../theme';
import { shadow } from '../shadow';

export type Tab = 'overview' | 'changes' | 'artifacts' | 'notes';

type Props = {
  tab: Tab;
  counts: { changes: number; artifacts: number; notes: number };
  onTab: (t: Tab) => void;
  onBack: () => void;
};

const TABS = [
  { id: 'overview', Icon: LayoutList, word: 'Overview' },
  { id: 'changes', Icon: GitCompare, word: 'Changes' },
  { id: 'artifacts', Icon: Layers, word: 'Artifacts' },
  { id: 'notes', Icon: MessageSquare, word: 'Notes' },
] as const;

// Top row: back, tab pill, settings. Active tab shows icon, word and count.
export function TopBar({ tab, counts, onTab, onBack }: Props) {
  const countFor = (id: Tab) =>
    id === 'changes' ? counts.changes : id === 'artifacts' ? counts.artifacts : counts.notes;
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.row, { paddingTop: insets.top, height: 52 + insets.top }]}>
      <Pressable testID="back" accessibilityRole="button" onPress={onBack} style={s.iconBtn}>
        <ArrowLeft size={20} color={c.fg} strokeWidth={2} />
      </Pressable>
      <View style={s.pill}>
        {TABS.map(({ id, Icon, word }) => {
          const active = tab === id;
          const showCount = id !== 'overview';
          return (
            <Pressable
              key={id}
              testID={`tab-${id}`}
              accessibilityRole="tab"
              aria-selected={active}
              onPress={() => onTab(id)}
              style={[s.tab, active && s.tabActive, active && shadow(1, 2, 0.08)]}
            >
              <Icon size={14} color={active ? c.fg : c.muted} strokeWidth={2} />
              {active ? <Text style={s.word}>{word}</Text> : null}
              {showCount ? (
                <Text style={[s.count, active && s.countActive]}>{countFor(id)}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable testID="settings" accessibilityRole="button" style={s.iconBtn}>
        <Settings size={20} color={c.fg} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 6,
    backgroundColor: c.bg,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flex: 1,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 3,
    borderRadius: 8,
    backgroundColor: c.track,
  },
  tab: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  tabActive: { backgroundColor: c.bg },
  word: { fontFamily: font.uiMedium, fontSize: 13, color: c.fg },
  count: { fontFamily: font.mono, fontSize: 11, color: c.muted },
  countActive: { color: c.fg2 },
});
