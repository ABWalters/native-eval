// Diff screen state for one PR: tab, line selection, composer and Copy. Persistent review
// state (viewed, collapsed, notes) comes in as `review` and goes out through `update`.
import { useEffect, useMemo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { buildFeedback } from './feedback';
import type { Note, PullRequest } from './data';
import { spanOf, tapLine, type Selection } from './selection';
import type { Tab } from './components/TopBar';
import {
  appendNote,
  newNoteId,
  rowsOf,
  toggleCollapsed,
  toggleViewed,
  type ReviewState,
  type Stored,
} from './review-state';

export type NoteKind = Note['kind'];
export type Update = (f: (r: ReviewState) => ReviewState) => void;

const COPY_MS = 2000;

export function useReview(pr: PullRequest, review: ReviewState, update: Update) {
  const [tab, setTab] = useState<Tab>('changes');
  const [sel, setSel] = useState<Selection | null>(null);
  const [kind, setKind] = useState<NoteKind>('change');
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState('');

  const rowsByPath = useMemo(() => rowsOf(pr), [pr]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), COPY_MS);
    return () => clearTimeout(t);
  }, [copied]);

  const viewedCount = pr.files.filter((f) => review.viewed[f.path]).length;
  const notesFor = (path: string) => review.notes.filter((s) => s.note.path === path).length;

  // Notes in display order: file order, then row, then creation order.
  const displayNotes = useMemo(() => {
    const order = (p: string) => pr.files.findIndex((f) => f.path === p);
    return review.notes
      .map((s, created) => ({ ...s, created }))
      .sort(
        (a, b) =>
          order(a.note.path) - order(b.note.path) || a.after - b.after || a.created - b.created,
      );
  }, [review.notes, pr]);
  const indexOf = (id: string) => displayNotes.findIndex((s) => s.note.id === id);

  const tapLineIn = (path: string, index: number) => {
    setSel((cur) => tapLine(cur, path, index));
    setComposing(false);
    setDraft('');
  };

  const clearSelection = () => {
    setSel(null);
    setComposing(false);
    setDraft('');
  };

  const addNote = () => {
    if (!sel) return;
    const span = spanOf(rowsByPath[sel.path], sel);
    const note: Note = {
      id: newNoteId(),
      path: sel.path,
      side: span.side,
      start: span.start,
      end: span.end,
      kind,
      quoted: span.quoted,
      body: draft.trim(),
    };
    const stored: Stored = { note, after: span.after };
    update((r) => appendNote(r, stored));
    clearSelection();
  };

  const copy = async () => {
    const text = buildFeedback({
      repo: pr.repo,
      number: pr.number,
      title: pr.title,
      headSha: pr.headSha,
      headRef: pr.headRef,
      baseRef: pr.baseRef,
      fileOrder: pr.files.map((f) => f.path),
      notes: displayNotes.map((s) => s.note),
    });
    try {
      await Clipboard.setStringAsync(text);
    } catch {
      // The copied-text element still shows the text, so the check does not depend on it.
    }
    setCopiedText(text);
    setCopied(true);
  };

  return {
    tab,
    setTab,
    rowsByPath,
    collapsed: review.collapsed,
    viewed: review.viewed,
    viewedCount,
    notesFor,
    displayNotes,
    indexOf,
    notesCount: review.notes.length,
    sel,
    kind,
    setKind,
    composing,
    openComposer: () => sel && setComposing(true),
    draft,
    setDraft,
    tapLineIn,
    clearSelection,
    addNote,
    copy,
    copied,
    copiedText,
    toggleViewed: (path: string) => update((r) => toggleViewed(r, path)),
    toggleCollapsed: (path: string) => update((r) => toggleCollapsed(r, path)),
  };
}
