import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CircleQuestionMark, Pencil } from './Icons';
import { c, font } from '../theme';
import { shadow } from '../shadow';
import type { NoteKind } from '../useReview';

type Props = {
  eyebrow: string;
  text: string;
  kind: NoteKind;
  onText: (t: string) => void;
  onKind: (k: NoteKind) => void;
  onCancel: () => void;
  onAdd: () => void;
};

// Inline note composer shown under the selected lines.
export function Composer(p: Props) {
  const canAdd = p.text.trim().length > 0;
  return (
    <View testID="composer" style={s.box}>
      <Text style={s.eyebrow}>{p.eyebrow}</Text>
      <TextInput
        testID="composer-input"
        multiline
        value={p.text}
        onChangeText={p.onText}
        style={s.input}
        textAlignVertical="top"
      />
      <View style={s.toggle}>
        <KindButton
          id="composer-kind-change"
          active={p.kind === 'change'}
          onPress={() => p.onKind('change')}
          label="Change"
          icon={<Pencil size={14} color={p.kind === 'change' ? c.fg : c.muted} />}
        />
        <KindButton
          id="composer-kind-ask"
          active={p.kind === 'ask'}
          onPress={() => p.onKind('ask')}
          label="Ask"
          icon={
            <CircleQuestionMark size={14} color={p.kind === 'ask' ? c.fg : c.muted} />
          }
        />
      </View>
      <View style={s.actions}>
        <Pressable
          testID="composer-cancel"
          accessibilityRole="button"
          onPress={p.onCancel}
          style={s.cancel}
        >
          <Text style={s.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          testID="composer-add"
          accessibilityRole="button"
          accessibilityState={{ disabled: !canAdd }}
          disabled={!canAdd}
          onPress={p.onAdd}
          style={[s.add, canAdd && s.addOn]}
        >
          <Text style={s.addText}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

function KindButton(p: {
  id: string;
  active: boolean;
  onPress: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <Pressable
      testID={p.id}
      accessibilityRole="button"
      accessibilityState={{ selected: p.active }}
      onPress={p.onPress}
      style={[s.kind, p.active && s.kindOn, p.active && shadow(1, 2, 0.08)]}
    >
      {p.icon}
      <Text style={[s.kindText, p.active && { color: c.fg }]}>{p.label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  box: {
    marginLeft: 37,
    backgroundColor: c.surface,
    padding: 12,
    gap: 10,
  },
  eyebrow: { fontFamily: font.mono, fontSize: 11, color: c.faint },
  input: {
    minHeight: 84,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 6,
    padding: 10,
    backgroundColor: c.bg,
    fontFamily: font.ui,
    fontSize: 15,
    lineHeight: 21,
    color: c.fg,
    outlineStyle: 'none',
  } as object,
  toggle: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    borderRadius: 8,
    backgroundColor: c.track,
  },
  kind: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  kindOn: { backgroundColor: c.bg },
  kindText: { fontFamily: font.uiMedium, fontSize: 13, color: c.muted },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancel: { height: 40, paddingHorizontal: 14, justifyContent: 'center' },
  cancelText: { fontFamily: font.uiMedium, fontSize: 13, color: c.fg2 },
  add: {
    height: 40,
    minWidth: 72,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: '#c4c4c4',
  },
  addOn: { backgroundColor: c.btn },
  addText: { fontFamily: font.uiMedium, fontSize: 13, color: c.btnText },
});
