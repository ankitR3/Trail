import type { DiffLine } from '@repo/diff';
import type { CommentSide, LineComment, ReviewDraft } from '@/src/types/api';

// A first comment and the replies under it
export type CommentThread = {
  root: LineComment;
  replies: LineComment[];
};

function placeKey(path: string, side: CommentSide, line: number): string {
  return `${path}\n${side}:${line}`;
}

// Where a new comment on this diff line goes on GitHub: removed lines live in the old code, the rest in the new
export function commentTarget(line: DiffLine): { side: CommentSide; line: number } | null {
  if (line.kind === 'remove') return line.oldNumber === null ? null : { side: 'LEFT', line: line.oldNumber };
  return line.newNumber === null ? null : { side: 'RIGHT', line: line.newNumber };
}

// Every place a thread on this diff line could be pinned (an unchanged line exists on both sides)
function placeKeys(path: string, line: DiffLine): string[] {
  const keys: string[] = [];
  if (line.kind !== 'add' && line.oldNumber !== null) keys.push(placeKey(path, 'LEFT', line.oldNumber));
  if (line.kind !== 'remove' && line.newNumber !== null) keys.push(placeKey(path, 'RIGHT', line.newNumber));
  return keys;
}

// Groups comments into threads and indexes them by file + line.
// Outdated threads (their line is gone from the current diff) aren't placed.
export function buildThreadIndex(comments: LineComment[]) {
  const roots = new Map<number, CommentThread>();
  for (const comment of comments) {
    if (comment.inReplyTo === null) roots.set(comment.id, { root: comment, replies: [] });
  }
  for (const comment of comments) {
    if (comment.inReplyTo === null) continue;
    const thread = roots.get(comment.inReplyTo);
    // A reply whose first comment is missing is shown as a thread of its own
    if (thread) thread.replies.push(comment);
    else roots.set(comment.id, { root: comment, replies: [] });
  }

  const byPlace = new Map<string, CommentThread[]>();
  for (const thread of roots.values()) {
    const { path, side, line } = thread.root;
    if (side === null || line === null) continue;
    const key = placeKey(path, side, line);
    byPlace.set(key, [...(byPlace.get(key) ?? []), thread]);
  }

  return function threadsAt(path: string, line: DiffLine): CommentThread[] {
    return placeKeys(path, line).flatMap((key) => byPlace.get(key) ?? []);
  };
}

// Indexes draft comments by file + line, the same way threads are placed
export function buildDraftIndex(drafts: ReviewDraft[]) {
  const byPlace = new Map<string, ReviewDraft[]>();
  for (const draft of drafts) {
    const key = placeKey(draft.path, draft.side, draft.line);
    byPlace.set(key, [...(byPlace.get(key) ?? []), draft]);
  }

  return function draftsAt(path: string, line: DiffLine): ReviewDraft[] {
    return placeKeys(path, line).flatMap((key) => byPlace.get(key) ?? []);
  };
}
