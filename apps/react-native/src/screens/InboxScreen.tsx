// The PR inbox: a header with the count, then one tappable row per open PR.
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PullRequest } from '../data';
import { c, font } from '../theme';

type Props = { pulls: PullRequest[]; onOpen: (number: number) => void };

export function InboxScreen({ pulls, onOpen }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View testID="inbox" style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: 48 + insets.bottom }]}
      >
        <View style={s.header}>
          <Text style={s.eyebrow}>// Open pull requests</Text>
          <Text style={s.heading}>{`${pulls.length} to read.`}</Text>
        </View>
        {pulls.length === 0 ? (
          <Text testID="inbox-empty" style={s.empty}>No open pull requests.</Text>
        ) : (
          <View style={s.list}>
            {pulls.map((pr, i) => (
              <Row key={`${pr.repo}#${pr.number}`} pr={pr} first={i === 0} onPress={onOpen} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Row({
  pr,
  first,
  onPress,
}: {
  pr: PullRequest;
  first: boolean;
  onPress: (number: number) => void;
}) {
  return (
    <Pressable
      testID={`pr-row-${pr.number}`}
      accessibilityRole="button"
      onPress={() => onPress(pr.number)}
      style={[s.row, !first && s.rowDivider]}
    >
      <Text style={s.repo}>{`${pr.repo} · #${pr.number}`}</Text>
      <Text style={s.title}>{pr.title}</Text>
      <View style={s.chips}>
        <Chip text={pr.author} />
        <Chip text={pr.age} />
      </View>
    </Pressable>
  );
}

function Chip({ text }: { text: string }) {
  return (
    <View style={s.chip}>
      <Text style={s.chipText}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 12, paddingTop: 24, paddingBottom: 48 },
  header: { gap: 12, marginBottom: 20 },
  eyebrow: {
    fontFamily: font.mono,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.88,
    textTransform: 'uppercase',
    color: c.muted,
  },
  heading: {
    fontFamily: font.uiBold,
    fontSize: 40,
    lineHeight: 41,
    letterSpacing: -1.4,
    color: c.fg,
  },
  empty: { fontFamily: font.ui, fontSize: 15, color: c.muted },
  list: { borderWidth: 1, borderColor: c.line, borderRadius: 8, overflow: 'hidden' },
  row: { paddingHorizontal: 16, paddingVertical: 12, gap: 8, minHeight: 56 },
  rowDivider: { borderTopWidth: 1, borderTopColor: c.line2 },
  repo: { fontFamily: font.mono, fontSize: 11, lineHeight: 14, color: c.muted },
  title: {
    fontFamily: font.uiSemi,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.19,
    color: c.fg,
  },
  chips: { flexDirection: 'row', gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: c.chipLine,
    borderRadius: 4,
    backgroundColor: c.chipBg,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  chipText: { fontFamily: font.mono, fontSize: 10.5, lineHeight: 14, color: c.chipFg },
});
