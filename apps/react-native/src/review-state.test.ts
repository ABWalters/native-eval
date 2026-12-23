import { describe, expect, it } from 'vitest';
import { findPull } from './data';
import {
  appendNote,
  initialReview,
  toggleCollapsed,
  toggleViewed,
  type ReviewState,
} from './review-state';

const pr12 = findPull(12)!;
const pr7 = findPull(7)!;

describe('per-PR review state', () => {
  it('seeds #12 with its one note under row 6 and #7 with none', () => {
    expect(initialReview(pr12).notes.map((s) => s.after)).toEqual([6]);
    expect(initialReview(pr7).notes).toEqual([]);
  });

  it('Viewed collapses the card, and unchecking it expands again', () => {
    const viewed = toggleViewed(initialReview(pr12), 'src/retry.ts');
    expect(viewed.viewed['src/retry.ts']).toBe(true);
    expect(viewed.collapsed['src/retry.ts']).toBe(true);
    const back = toggleViewed(viewed, 'src/retry.ts');
    expect(back.collapsed['src/retry.ts']).toBe(false);
  });

  it('the chevron toggles collapse without touching Viewed', () => {
    const next = toggleCollapsed(initialReview(pr12), 'src/retry.ts');
    expect(next.collapsed['src/retry.ts']).toBe(true);
    expect(next.viewed).toEqual({});
  });

  it('a note added to one PR never appears in another', () => {
    const state: ReviewState = appendNote(initialReview(pr7), {
      note: {
        id: 'x',
        path: 'package.json',
        side: 'additions',
        start: 5,
        end: 5,
        kind: 'ask',
        quoted: '    "parser": "^3.0.0"',
        body: 'Why the major bump?',
      },
      after: 2,
    });
    expect(state.notes).toHaveLength(1);
    expect(initialReview(pr12).notes).toHaveLength(1);
    expect(initialReview(pr7).notes).toHaveLength(0);
  });
});
