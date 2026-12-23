import type { FileEntry } from './types';

export interface Location { path: string; line: number }

/** "library/views.py:12" or "backend/library/views.py" to a file the candidate has, if it is one. */
export function locate(text: string, files: FileEntry[]): Location | null {
  const match = text.trim().match(/^([\w./-]+\.(?:py|jsx?|md|txt|json|html|css))(?::(\d+))?(?:[-–]\d+)?$/);
  if (!match) return null;
  const [, name, line] = match;
  const found = files.find((f) => f.path === name) ?? files.find((f) => f.path.endsWith(`/${name}`));
  return found ? { path: found.path, line: Number(line ?? 1) } : null;
}
