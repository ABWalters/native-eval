import { StyleSheet, Text, View } from 'react-native';
import { CircleQuestionMark, Pencil } from './Icons';
import { c, font } from '../theme';
import type { Note } from '../data';

// A saved note shown under its last line: kind icon + word, span, body, Edit.
export function NoteRow({ note, index }: { note: Note; index: number }) {
  const isAsk = note.kind === 'ask';
  const span = note.start === note.end ? `L${note.start}` : `L${note.start}-L${note.end}`;
  return (
    <View testID={`note-${index}`} style={s.box}>
      <View style={s.head}>
        {isAsk ? (
          <CircleQuestionMark size={13} color={c.fg2} />
        ) : (
          <Pencil size={13} color={c.fg2} />
        )}
        <Text style={s.kind}>{isAsk ? 'Ask' : 'Change'}</Text>
        <Text style={s.span}>{span}</Text>
      </View>
      <Text style={s.body}>{note.body}</Text>
      <Text style={s.edit}>Edit</Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    marginLeft: 37,
    padding: 12,
    gap: 8,
    backgroundColor: c.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kind: { fontFamily: font.uiMedium, fontSize: 12, color: c.fg2 },
  span: { fontFamily: font.mono, fontSize: 11, color: c.faint },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 21, color: c.fg },
  edit: { fontFamily: font.uiMedium, fontSize: 13, color: c.fg2 },
});
