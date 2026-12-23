// Review state of one PR: Viewed ticks, collapsed cards and notes. Pure functions.
// It outlives the diff screen, so it is kept per PR by App.
import type { Note, PullRequest } from './data';
import { parsePatch, type DiffRow } from './diff';

export type Stored = { note: Note; after: number }; // after = display row the note sits under

export type ReviewState = {
  viewed: Record<string, boolean>;
  collapsed: Record<string, boolean>;
  notes: Stored[];
};

let lastId = 0;
export function newNoteId(): string {
  lastId += 1;
  return `u${lastId}`;
}

// Parsed diff rows of each file that has a patch.
export function rowsOf(pr: PullRequest): Record<string, DiffRow[]> {
  const out: Record<string, DiffRow[]> = {};
  for (const f of pr.files) if (f.patch) out[f.path] = parsePatch(f.patch);
  return out;
}

// Seeded notes sit under the row that holds their last line.
export function initialReview(pr: PullRequest): ReviewState {
  const rows = rowsOf(pr);
  return {
    viewed: {},
    collapsed: {},
    notes: pr.notes.map((note) => {
      const list = rows[note.path] ?? [];
      const after = list.findIndex((r) => r.side === note.side && r.number === note.end);
      return { note, after: Math.max(after, 0) };
    }),
  };
}

export function toggleViewed(state: ReviewState, path: string): ReviewState {
  const next = !state.viewed[path];
  return {
    ...state,
    viewed: { ...state.viewed, [path]: next },
    collapsed: { ...state.collapsed, [path]: next },
  };
}

export function toggleCollapsed(state: ReviewState, path: string): ReviewState {
  return { ...state, collapsed: { ...state.collapsed, [path]: !state.collapsed[path] } };
}

export function appendNote(state: ReviewState, stored: Stored): ReviewState {
  return { ...state, notes: [...state.notes, stored] };
}
