import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBar } from '../components/TopBar';
import { TitleBlock } from '../components/TitleBlock';
import { FileCard, Placeholder } from '../components/FileCard';
import { DiffRows } from '../components/DiffRows';
import { BottomPill } from '../components/BottomPill';
import { useReview, type Update } from '../useReview';
import { rangeOf, selectionLabel, spanOf } from '../selection';
import type { PullRequest } from '../data';
import type { ReviewState } from '../review-state';
import { c, font } from '../theme';

type Props = {
  pr: PullRequest;
  review: ReviewState;
  update: Update;
  onBack: () => void;
};

// The reading screen for one PR: Changes tab with file cards, diff rows and the bottom pill.
export function DiffScreen({ pr, review, update, onBack }: Props) {
  const r = useReview(pr, review, update);
  const insets = useSafeAreaInsets();
  const changes = r.tab === 'changes';
  const rows = (path: string) => r.rowsByPath[path];
  const range = r.sel ? rangeOf(r.sel) : null;
  const span = r.sel ? spanOf(r.rowsByPath[r.sel.path], r.sel) : null;
  const eyebrow = span
    ? `// NOTE ON ${span.start === span.end ? 'LINE' : 'LINES'} ${span.start === span.end
        ? span.start : `${span.start}–${span.end}`}`
    : '';

  return (
    <View style={s.root}>
      <TopBar
        tab={r.tab}
        counts={{ changes: pr.files.length, artifacts: pr.artifacts, notes: r.notesCount }}
        onTab={r.setTab}
        onBack={onBack}
      />
      <ScrollView
        style={s.scroll}
        contentContainerStyle={[s.content, { paddingBottom: 110 + insets.bottom }]}
        // iOS: keeps the composer above the keyboard, and its buttons tappable while it is up.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
      >
        {changes ? (
          <>
            <TitleBlock pr={pr} viewed={r.viewedCount} total={pr.files.length} />
            {pr.files.map((f, i) => (
              <FileCard
                key={f.path}
                index={i}
                file={f}
                collapsed={!!r.collapsed[f.path]}
                viewed={!!r.viewed[f.path]}
                noteCount={r.notesFor(f.path)}
                onToggleCollapse={() => r.toggleCollapsed(f.path)}
                onToggleViewed={() => r.toggleViewed(f.path)}
              >
                {rows(f.path) ? (
                  <DiffRows
                    path={f.path}
                    rows={rows(f.path)}
                    selected={r.sel && r.sel.path === f.path ? range : null}
                    notesAfter={(row) =>
                      r.displayNotes
                        .filter((st) => st.note.path === f.path && st.after === row)
                        .map((st) => ({ note: st.note, index: r.indexOf(st.note.id) }))
                    }
                    composer={
                      r.composing && r.sel && r.sel.path === f.path && span
                        ? { after: span.after, eyebrow, text: r.draft, kind: r.kind }
                        : null
                    }
                    onTapLine={(row) => r.tapLineIn(f.path, row)}
                    onComposerText={r.setDraft}
                    onComposerKind={r.setKind}
                    onComposerCancel={r.clearSelection}
                    onComposerAdd={r.addNote}
                  />
                ) : (
                  <Placeholder lines={f.additions + f.deletions} />
                )}
              </FileCard>
            ))}
          </>
        ) : (
          <View style={s.placeholder}>
            <Text style={s.placeholderText}>{r.tab[0].toUpperCase() + r.tab.slice(1)}</Text>
          </View>
        )}
        {/* Off-screen copy of the text Copy built; read by tests and assistive tools. */}
        <Text testID="copied-text" style={s.hidden}>{r.copiedText}</Text>
      </ScrollView>
      {changes ? (
        <BottomPill
          viewed={r.viewedCount}
          total={pr.files.length}
          notes={r.notesCount}
          selection={r.sel ? selectionLabel(r.rowsByPath[r.sel.path], r.sel) : null}
          kind={r.kind}
          copied={r.copied}
          onClear={r.clearSelection}
          onKind={r.setKind}
          onNote={r.openComposer}
          onCopy={r.copy}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  scroll: { flex: 1 },
  content: { paddingTop: 0 },
  placeholder: { padding: 40, alignItems: 'center' },
  placeholderText: { fontFamily: font.uiBold, fontSize: 24, color: c.fg },
  hidden: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0 },
});
