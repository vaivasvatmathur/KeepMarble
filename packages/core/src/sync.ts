/**
 * Sync merge for one note.
 *
 * A note's state is the set of edits nobody has built on yet ("heads"). The later
 * head wins and any other head is a conflict, kept in note_versions. Because the
 * state depends only on which edits were seen, order and repetition do not matter.
 */
export interface Edit<T> {
  /** Unique per edit, made on the client. */
  readonly editId: string;
  /** The edit this one was made on top of; null for a new note. */
  readonly baseEditId: string | null;
  /** Milliseconds since the epoch. Always later than the base: see nextEditTime. */
  readonly editedAt: number;
  readonly content: T;
}

export interface NoteState<T> {
  /** Sorted, winner first. */
  readonly heads: readonly Edit<T>[];
  /** IDs of edits that a later edit was built on. */
  readonly superseded: ReadonlySet<string>;
  /** Permanent deletion. Nothing brings the note back. */
  readonly purged: boolean;
}

export const emptyState = <T>(): NoteState<T> => ({
  heads: [],
  superseded: new Set(),
  purged: false,
});

function laterFirst(a: Edit<unknown>, b: Edit<unknown>): number {
  if (a.editedAt !== b.editedAt) return b.editedAt - a.editedAt;
  if (a.editId === b.editId) return 0;
  return a.editId < b.editId ? 1 : -1;
}

export function mergeStates<T>(a: NoteState<T>, b: NoteState<T>): NoteState<T> {
  if (a.purged || b.purged) return { ...emptyState<T>(), purged: true };
  const superseded = new Set([...a.superseded, ...b.superseded]);
  const byId = new Map<string, Edit<T>>();
  for (const edit of [...a.heads, ...b.heads]) {
    if (!superseded.has(edit.editId)) byId.set(edit.editId, edit);
  }
  return { heads: [...byId.values()].sort(laterFirst), superseded, purged: false };
}

export function applyEdit<T>(state: NoteState<T>, edit: Edit<T>): NoteState<T> {
  return mergeStates(state, {
    heads: [edit],
    superseded: new Set(edit.baseEditId === null ? [] : [edit.baseEditId]),
    purged: false,
  });
}

export const purge = <T>(state: NoteState<T>): NoteState<T> =>
  mergeStates(state, { ...emptyState<T>(), purged: true });

export const winner = <T>(state: NoteState<T>): Edit<T> | undefined => state.heads[0];
export const conflicts = <T>(state: NoteState<T>): readonly Edit<T>[] => state.heads.slice(1);

/** An edit is always later than what it was based on, even if the device clock went back. */
export const nextEditTime = (now: number, base: number | null): number =>
  base === null ? now : Math.max(now, base + 1);
