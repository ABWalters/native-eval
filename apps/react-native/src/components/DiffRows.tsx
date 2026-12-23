import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Code } from './Code';
import { NoteRow } from './NoteRow';
import { Composer } from './Composer';
import { c, font } from '../theme';
import type { DiffRow } from '../diff';
import type { Note } from '../data';
import type { NoteKind } from '../useReview';

export type Attached = { note: Note; index: number };

type Props = {
  path: string;
  rows: DiffRow[];
  selected: [number, number] | null; // inclusive display-row range
  notesAfter: (row: number) => Attached[];
  composer: null | { after: number; eyebrow: string; text: string; kind: NoteKind };
  onTapLine: (row: number) => void;
  onComposerText: (t: string) => void;
  onComposerKind: (k: NoteKind) => void;
  onComposerCancel: () => void;
  onComposerAdd: () => void;
};

// The unified diff: one row per line, with notes and the composer inserted after their row.
export function DiffRows(p: Props) {
  return (
    <View>
      {p.rows.map((row, i) => {
        const inSel = p.selected !== null && i >= p.selected[0] && i <= p.selected[1];
        return (
          <Fragment key={`${p.path}-${i}`}>
            <DiffLine row={row} index={i} path={p.path} selected={inSel} onTap={p.onTapLine} />
            {p.notesAfter(i).map((a) => (
              <NoteRow key={a.note.id} note={a.note} index={a.index} />
            ))}
            {p.composer && p.composer.after === i ? (
              <Composer
                eyebrow={p.composer.eyebrow}
                text={p.composer.text}
                kind={p.composer.kind}
                onText={p.onComposerText}
                onKind={p.onComposerKind}
                onCancel={p.onComposerCancel}
                onAdd={p.onComposerAdd}
              />
            ) : null}
          </Fragment>
        );
      })}
    </View>
  );
}

function DiffLine({
  row,
  index,
  path,
  selected,
  onTap,
}: {
  row: DiffRow;
  index: number;
  path: string;
  selected: boolean;
  onTap: (row: number) => void;
}) {
  const palette = PALETTE[row.kind];
  const edge = selected ? c.accent : palette.edge;
  const numColor = selected ? c.accent : palette.num;
  const bg = selected ? c.selBg : palette.bg;
  const codeColor = row.kind === 'del' ? c.muted : undefined;
  return (
    <View style={[s.row, { backgroundColor: bg }]}>
      <View style={[s.edge, { backgroundColor: edge }]} />
      <Pressable
        testID={`ln-${row.side}-${row.number}`}
        accessibilityRole="button"
        accessibilityLabel={`${path} line ${row.number}`}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        onPress={() => onTap(index)}
        style={s.num}
      >
        <Text style={[s.numText, { color: numColor }]}>{row.number}</Text>
      </Pressable>
      <View style={s.code}>
        <Code text={row.code || ' '} color={codeColor} />
      </View>
    </View>
  );
}

const PALETTE = {
  context: { bg: c.bg, edge: 'transparent', num: c.faint },
  add: { bg: c.addBg, edge: c.addFg, num: c.addFg },
  del: { bg: c.delBg, edge: c.delFg, num: c.delFg },
} as const;

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 20 },
  edge: { width: 3, alignSelf: 'stretch' },
  num: { width: 34, alignItems: 'flex-end', paddingRight: 8, paddingTop: 2 },
  numText: { fontFamily: font.mono, fontSize: 12.5, lineHeight: 19.4 },
  code: { flex: 1, paddingRight: 12, paddingVertical: 0 },
});
