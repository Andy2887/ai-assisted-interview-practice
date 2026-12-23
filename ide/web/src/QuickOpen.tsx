import { useEffect, useRef, useState } from 'react';
import type { FileEntry } from './types';

interface Props { open: boolean; recent: string[]; files: FileEntry[]; onPick: (path: string) => void; onClose: () => void }

/** ⌘P: type part of a file name, press Return. */
export default function QuickOpen({ open, recent, files, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  // Letters in order, so "jobsviews" finds jobs/views.py. Exact runs and backend files rank first.
  const wanted = query.toLowerCase().replace(/[\s/]/g, '');
  const inOrder = (path: string) => {
    let at = 0;
    for (const letter of path) if (letter === wanted[at]) at += 1;
    return at === wanted.length;
  };
  const rank = (path: string) =>
    (path.toLowerCase().includes(query.toLowerCase()) ? 0 : 8)
    + (recent.includes(path) ? 0 : path.startsWith('backend/') && !path.includes('/tests/') ? 2 : 4);
  const matches = files
    .filter((f) => !f.path.endsWith('__init__.py') && inOrder(f.path.toLowerCase()))
    .sort((a, b) => rank(a.path) - rank(b.path))
    .slice(0, 12);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [open]);

  function pick(path?: string) {
    onClose();
    if (path) onPick(path);
  }

  return (
    <dialog ref={dialog} className="dialog quick" aria-label="Open file" onClose={onClose}>
      <input
        aria-label="File name" placeholder="Open file by name" value={query}
        role="combobox" aria-expanded aria-controls="quick-list" aria-activedescendant={matches[index] && `quick-${index}`}
        onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, matches.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); pick(matches[index]?.path); }
        }}
      />
      <ul id="quick-list" role="listbox" aria-label="Matching files">
        {matches.map((file, i) => (
          <li key={file.path} id={`quick-${i}`} role="option" aria-selected={i === index}
            onMouseEnter={() => setIndex(i)} onClick={() => pick(file.path)}>
            {file.path}
          </li>
        ))}
      </ul>
      <p className="muted small" role="status">
        {matches.length === 12 ? 'Type to narrow the list.' : matches.length ? '' : 'No file matches.'}
      </p>
    </dialog>
  );
}
