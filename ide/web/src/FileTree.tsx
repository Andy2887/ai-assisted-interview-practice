import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronRight, File, FilePlus, Lock, Undo2 } from 'lucide-react';
import type { FileEntry } from './types';

interface Folder { dirs: Map<string, Folder>; files: (FileEntry & { name: string })[] }

function build(files: FileEntry[]): Folder {
  const root: Folder = { dirs: new Map(), files: [] };
  // Empty package markers are noise; they stay reachable to Python and the assistant.
  for (const file of files.filter((f) => !f.path.endsWith('__init__.py') || f.changed)) {
    const parts = file.path.split('/');
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (!node.dirs.has(part)) node.dirs.set(part, { dirs: new Map(), files: [] });
      node = node.dirs.get(part)!;
    }
    node.files.push({ ...file, name: parts[parts.length - 1] });
  }
  return root;
}

interface LevelProps {
  node: Folder;
  prefix: string;
  depth: number;
  closed: Set<string>;
  toggle: (path: string) => void;
  selected: string;
  onOpen: (path: string) => void;
}

function Level({ node, prefix, depth, ...rest }: LevelProps) {
  const { closed, toggle, selected, onOpen } = rest;
  const indent = { paddingLeft: 8 + depth * 12 };
  return (
    <ul role={depth ? 'group' : 'tree'} aria-label={depth ? undefined : 'Project files'}>
      {[...node.dirs].map(([name, child]) => {
        const path = `${prefix}${name}/`;
        const open = !closed.has(path);
        return (
          <li key={path} role="none">
            <button className="tree-row" style={indent} role="treeitem" aria-level={depth + 1} aria-expanded={open}
              onClick={() => toggle(path)}>
              <ChevronRight size={14} className="chevron" />
              <span>{name}</span>
            </button>
            {open && <Level node={child} prefix={path} depth={depth + 1} {...rest} />}
          </li>
        );
      })}
      {node.files.map((file) => (
        <li key={file.path} role="none">
          <button
            className="tree-row" style={indent} title={file.path} role="treeitem" aria-level={depth + 1}
            aria-selected={selected === file.path}
            aria-current={selected === file.path || undefined}
            onClick={() => onOpen(file.path)}
          >
            <File size={14} />
            <span>{file.name}</span>
            {file.changed && <span className="dot" role="img" aria-label="edited" />}
            {file.locked && <Lock size={12} className="lock" role="img" aria-label="read-only" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  files: FileEntry[];
  selected: string;
  onOpen: (path: string) => void;
  /** Resolves to why it failed, or an empty string. */
  onCreate: (path: string) => Promise<string>;
  onRevert: (path: string) => void;
}

function FileTree({ files, selected, onOpen, onCreate, onRevert }: Props) {
  // Folders a candidate rarely needs start folded.
  const [closed, setClosed] = useState(() => new Set<string>([
    'frontend/', 'backend/config/',
    ...files.flatMap((f) => f.path.match(/^backend\/[^/]+\/(management|migrations)\//)?.[0] ?? []),
  ]));
  const [newPath, setNewPath] = useState<string | null>(null);
  const [createError, setCreateError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);
  const changed = files.find((f) => f.path === selected && f.changed && !f.locked);
  const closeNew = () => {
    setNewPath(null);
    setCreateError('');
    window.setTimeout(() => newButton.current?.focus(), 30);
  };
  useEffect(() => setConfirming(false), [selected]);
  const toggle = (path: string) =>
    setClosed((old) => {
      const next = new Set(old);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  // One tab stop for the whole tree; arrows move within it.
  const body = useRef<HTMLDivElement>(null);
  const rows = () => [...(body.current?.querySelectorAll<HTMLButtonElement>('.tree-row') ?? [])];
  useEffect(() => {
    const all = rows();
    const current = all.find((r) => r === document.activeElement) ?? all.find((r) => r.ariaCurrent) ?? all[0];
    all.forEach((r) => { r.tabIndex = r === current ? 0 : -1; });
  });

  function keys(event: KeyboardEvent) {
    const all = rows();
    const index = all.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const row = all[index];
    const expanded = row.getAttribute('aria-expanded');
    let next = index;
    if (event.key === 'ArrowDown') next = Math.min(index + 1, all.length - 1);
    else if (event.key === 'ArrowUp') next = Math.max(index - 1, 0);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = all.length - 1;
    else if (event.key === 'ArrowRight' && expanded === 'false') row.click();
    else if (event.key === 'ArrowRight' && expanded === 'true') next = Math.min(index + 1, all.length - 1);
    else if (event.key === 'ArrowLeft' && expanded === 'true') row.click();
    else if (event.key === 'ArrowLeft') {
      const level = Number(row.getAttribute('aria-level'));
      while (next > 0 && Number(all[next].getAttribute('aria-level')) >= level) next -= 1;
    } else return;
    event.preventDefault();
    all.forEach((r, i) => { r.tabIndex = i === next ? 0 : -1; });
    all[next].focus();
  }

  const folder = selected.startsWith('backend/') ? selected.replace(/[^/]*$/, '') : 'backend/';

  return (
    <nav className="tree" aria-label="Files">
      <div className="pane-head">
        <h2>Files</h2>
        <button ref={newButton} className="icon-btn" title="New file" aria-label="New file" onClick={() => setNewPath(folder)}>
          <FilePlus size={15} />
        </button>
      </div>
      <div className="tree-body" ref={body} onKeyDown={keys}>
        {newPath !== null && (
          <form className="new-file-form" onSubmit={async (e) => {
            e.preventDefault();
            const reason = await onCreate(newPath.trim());
            if (reason) setCreateError(reason);
            else closeNew();
          }}>
            <input autoFocus aria-label="New file path" value={newPath} onChange={(e) => setNewPath(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && closeNew()} />
            <small>Enter creates a .py file. Esc cancels.</small>
            {createError && <p className="error-text small" role="alert">{createError}</p>}
          </form>
        )}
        <Level node={build(files)} prefix="" depth={0} closed={closed} toggle={toggle}
          selected={selected} onOpen={onOpen} />
      </div>
      {changed && (
        <div className="revert" onKeyDown={(e) => e.key === 'Escape' && setConfirming(false)}>
          {confirming ? (
            <>
              <span>{changed.created ? 'Delete this new file?' : 'Undo every edit to this file?'}</span>
              <button className="link" onClick={() => { setConfirming(false); onRevert(selected); }}>
                {changed.created ? 'Delete' : 'Revert'}
              </button>
              <button className="link" autoFocus onClick={() => setConfirming(false)}>Keep</button>
            </>
          ) : (
            <button className="link" onClick={() => setConfirming(true)}>
              <Undo2 size={12} /> {changed.created ? 'Delete new file' : 'Revert file'}
            </button>
          )}
        </div>
      )}
    </nav>
  );
}

export default memo(FileTree);
