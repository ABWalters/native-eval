import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleQuestionMark,
  Copy,
  MessageSquare,
  Pencil,
  Plus,
  SlidersHorizontal,
  X,
} from './Icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c, font } from '../theme';
import { shadow } from '../shadow';
import type { NoteKind } from '../useReview';

export type PillProps = {
  viewed: number;
  total: number;
  notes: number;
  selection: string | null; // label such as "7" or "7–8"
  kind: NoteKind;
  copied: boolean;
  onClear: () => void;
  onKind: (k: NoteKind) => void;
  onNote: () => void;
  onCopy: () => void;
};

// Floating bottom capsule. Three states: reading without notes, reading with notes, selected.
export function BottomPill(p: PillProps) {
  const insets = useSafeAreaInsets();
  return (
    <View testID="pill" style={[s.pill, shadow(8, 28, 0.12), { bottom: 16 + insets.bottom }]}>
      {p.selection !== null ? (
        <SelectedBody {...p} selection={p.selection} />
      ) : (
        <ReadingBody {...p} />
      )}
    </View>
  );
}

function ReadingBody(p: PillProps) {
  return (
    <>
      <Text testID="pill-files" style={s.files}>{`Files ${p.viewed}/${p.total}`}</Text>
      <View style={s.icon}>
        <SlidersHorizontal size={17} color={c.fg2} />
      </View>
      <View style={s.icon}>
        <ArrowUp size={17} color={c.fg2} />
      </View>
      <View style={s.icon}>
        <ArrowDown size={17} color={c.fg2} />
      </View>
      <View style={s.count}>
        <MessageSquare size={15} color={c.fg2} />
        <Text testID="pill-notes-count" style={s.countText}>{p.notes}</Text>
      </View>
      {p.notes > 0 ? (
        <Pressable
          testID="pill-copy"
          accessibilityRole="button"
          onPress={p.onCopy}
          style={[s.btn, s.btnBlack]}
        >
          {p.copied ? (
            <Check size={15} color={c.btnText} />
          ) : (
            <Copy size={15} color={c.btnText} />
          )}
          <Text style={s.btnBlackText}>{p.copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      ) : (
        <Pressable testID="pill-note" accessibilityRole="button" style={[s.btn, s.btnGrey]}>
          <Plus size={15} color={c.faint} />
          <Text style={s.btnGreyText}>Note</Text>
        </Pressable>
      )}
    </>
  );
}

function SelectedBody(p: PillProps & { selection: string }) {
  return (
    <>
      <Pressable
        testID="pill-clear"
        accessibilityRole="button"
        onPress={p.onClear}
        style={s.clear}
      >
        <X size={16} color={c.fg2} />
      </Pressable>
      <Text testID="selection-label" style={s.label}>{p.selection}</Text>
      <View style={s.toggle}>
        <Pressable
          testID="pill-kind-change"
          accessibilityRole="button"
          accessibilityState={{ selected: p.kind === 'change' }}
          onPress={() => p.onKind('change')}
          style={[s.seg, p.kind === 'change' && s.segOn]}
        >
          <Pencil size={13} color={p.kind === 'change' ? c.fg : c.muted} />
          <Text style={[s.segText, p.kind === 'change' && { color: c.fg }]}>Change</Text>
        </Pressable>
        <Pressable
          testID="pill-kind-ask"
          accessibilityRole="button"
          accessibilityState={{ selected: p.kind === 'ask' }}
          onPress={() => p.onKind('ask')}
          style={[s.seg, p.kind === 'ask' && s.segOn]}
        >
          <CircleQuestionMark size={13} color={p.kind === 'ask' ? c.fg : c.muted} />
          <Text style={[s.segText, p.kind === 'ask' && { color: c.fg }]}>Ask</Text>
        </Pressable>
      </View>
      <Pressable
        testID="pill-note"
        accessibilityRole="button"
        onPress={p.onNote}
        style={[s.btn, s.btnBlack, s.noteBtn]}
      >
        <Plus size={15} color={c.btnText} />
        <Text style={s.btnBlackText}>Note</Text>
      </Pressable>
    </>
  );
}

const s = StyleSheet.create({
  pill: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: 52,
    borderRadius: 26,
    backgroundColor: c.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  files: { fontFamily: font.mono, fontSize: 12, color: c.fg2, marginLeft: 6, marginRight: 2 },
  icon: { width: 30, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 },
  countText: { fontFamily: font.mono, fontSize: 12, color: c.fg2 },
  btn: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 22,
  },
  btnBlack: { backgroundColor: c.btn },
  btnBlackText: { fontFamily: font.uiMedium, fontSize: 13, color: c.btnText },
  btnGrey: { backgroundColor: c.track },
  btnGreyText: { fontFamily: font.uiMedium, fontSize: 13, color: c.faint },
  clear: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: font.mono, fontSize: 13, color: c.fg, marginRight: 4 },
  toggle: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    borderRadius: 20,
    backgroundColor: c.track,
  },
  seg: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 17,
  },
  segOn: { backgroundColor: c.bg, ...shadow(1, 2, 0.08) },
  segText: { fontFamily: font.uiMedium, fontSize: 13, color: c.muted },
  noteBtn: { marginLeft: 'auto' },
});
