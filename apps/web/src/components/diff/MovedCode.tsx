'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { detectMoves, indexMoves, moveKey, type DiffFile, type DiffLine, type MoveMark } from '@repo/diff';

const MovedCodeContext = createContext<Map<string, MoveMark> | null>(null);

// Works out which code moved across the WHOLE pull request, once, so every FileDiff below
// (even inside a review step that shows only some hunks) can mark moved lines
export function MovedCodeProvider({ files, children }: { files: DiffFile[]; children: ReactNode }) {
  const index = useMemo(() => indexMoves(detectMoves(files)), [files]);
  return <MovedCodeContext.Provider value={index}>{children}</MovedCodeContext.Provider>;
}

// The move a line belongs to, if any
export function useMoveMark(): (path: string, line: DiffLine) => MoveMark | null {
  const index = useContext(MovedCodeContext);

  return useMemo(
    () => (path: string, line: DiffLine) => {
      if (!index) return null;
      if (line.kind === 'remove' && line.oldNumber !== null) return index.get(moveKey(path, 'old', line.oldNumber)) ?? null;
      if (line.kind === 'add' && line.newNumber !== null) return index.get(moveKey(path, 'new', line.newNumber)) ?? null;
      return null;
    },
    [index]
  );
}
