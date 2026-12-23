import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronRight, Check } from './Icons';
import { c, font } from '../theme';
import type { PullRequest } from '../data';

type Props = { pr: PullRequest; viewed: number; total: number };

// PR heading: eyebrow, title, branch, progress and three outline buttons.
export function TitleBlock({ pr, viewed, total }: Props) {
  return (
    <View style={s.block}>
      <Text style={s.eyebrow}>
        {`// #${pr.number} · ${pr.author} · ${pr.age}`}
      </Text>
      <Text style={s.title}>{pr.title}</Text>
      <Text style={s.meta}>{`${pr.headRef} → ${pr.baseRef}`}</Text>
      <Text style={[s.meta, s.progress]}>
        {`${viewed} of ${total} viewed · head ${pr.headSha.slice(0, 7)}`}
      </Text>
      <View style={s.buttons}>
        <Outline label="Collapse all" icon={<ChevronDown size={14} color={c.fg2} />} />
        <Outline label="Expand all" icon={<ChevronRight size={14} color={c.fg2} />} />
        <Outline label="Collapse viewed" icon={<Check size={14} color={c.fg2} />} />
      </View>
    </View>
  );
}

function Outline({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <Pressable style={s.outline} accessibilityRole="button">
      {icon}
      <Text style={s.outlineText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  block: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 0 },
  eyebrow: { fontFamily: font.mono, fontSize: 11, color: c.faint, lineHeight: 15 },
  title: {
    fontFamily: font.uiBold,
    fontSize: 31,
    lineHeight: 33,
    letterSpacing: -0.9,
    color: c.fg,
    marginTop: 6,
  },
  meta: { fontFamily: font.mono, fontSize: 11, color: c.faint, lineHeight: 15, marginTop: 6 },
  progress: { color: c.muted, marginTop: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  outline: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 6,
  },
  outlineText: { fontFamily: font.uiMedium, fontSize: 13, color: c.fg2 },
});
