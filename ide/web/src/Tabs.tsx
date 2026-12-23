import { useEffect, useRef, type KeyboardEvent } from 'react';
import { Lock, X } from 'lucide-react';
import type { FileEntry } from './types';

interface Props {
  open: string[];
  active: string;
  files: FileEntry[];
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
}

/** Two files often share a name (urls.py), so duplicates carry their folder. */
function label(path: string, open: string[]) {
  const parts = path.split('/');
  const name = parts[parts.length - 1];
  const shared = open.filter((p) => p === name || p.endsWith(`/${name}`)).length > 1;
  return { name, folder: shared ? parts[parts.length - 2] : '' };
}

export default function Tabs({ open, active, files, onSelect, onClose }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [active, open.length]);

  function keys(event: KeyboardEvent) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      return onClose(active);
    }
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = open[(open.indexOf(active) + step + open.length) % open.length];
    onSelect(next);
    requestAnimationFrame(() => strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  }

  return (
    <div className="tabs" role="tablist" aria-label="Open files" ref={strip} onKeyDown={keys}>
      {open.map((path) => {
        const file = files.find((f) => f.path === path);
        const { name, folder } = label(path, open);
        return (
          <div key={path} role="presentation" className="tab" data-active={path === active || undefined}
            onAuxClick={(e) => e.button === 1 && onClose(path)}>
            <button className="tab-name" role="tab" aria-selected={path === active} aria-controls="editor-panel"
              aria-keyshortcuts="Delete Alt+W" tabIndex={path === active ? 0 : -1} title={path} onClick={() => onSelect(path)}>
              {file?.locked && <Lock size={11} role="img" aria-label="read-only" />}
              <span>{name}</span>
              {folder && <small>{folder}</small>}
              {file?.changed && <span className="sr-only">edited</span>}
            </button>
            {/* Pointer only: keyboards close with Delete on the tab. */}
            <button className="tab-close" data-dirty={file?.changed || undefined} aria-hidden="true" tabIndex={-1}
              title="Close (⌥W)" onClick={() => onClose(path)}>
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
