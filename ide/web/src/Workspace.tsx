import { memo, useCallback, useEffect, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Group, Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import {
  ArrowLeft, BookOpen, Files, MessageSquare, NotebookPen, Search as Magnifier, CircleHelp, Play, RotateCcw, Settings as Gear, Square,
} from 'lucide-react';
import type { Theme } from './App';
import { api, messageOf } from './api';
import monaco, { languageFor } from './monaco';
import Chat from './Chat';
import FileTree from './FileTree';
import QuickOpen from './QuickOpen';
import Search from './Search';
import { CONNECTIONS, readiness } from './connections';
import type { Location } from './links';
import Notes from './Notes';
import { loadPrefs, savePrefs, type Prefs } from './prefs';
import Results from './Results';
import Review from './Review';
import Submit from './Submit';
import SettingsPanel from './Settings';
import Start from './Start';
import StatusBar from './StatusBar';
import Tabs from './Tabs';
import ThemeToggle from './ThemeToggle';
import Timer from './Timer';
import { COMPACT, useCompact } from './useCompact';
import { usePane } from './usePane';
import type { Edit, FileEntry, Mode, Problem, RunResult, Settings, SettingsChange } from './types';

const SAVE_DELAY = 500;
const DRAWER_HEAD = 36;
// Each pane scrolls its own content. A scrolling wrapper would be a tab stop even when folded away.
const PANE = { overflow: 'hidden' };
// The narrowest each column is useful at, and the two icon rails beside them.
const MIN = { statement: 200, explorer: 170, centre: 390, side: 280 };
const RAILS = 130;
// A reopened pane comes back readable, not at its bare minimum.
const PREFERRED = { statement: 340, explorer: 220, side: 340 };
const MAC = navigator.platform.startsWith('Mac');

// In a narrow window one of these fills the screen.
const VIEWS = [
  ['problem', 'Problem'], ['files', 'Files'], ['search', 'Search'], ['code', 'Code'], ['tests', 'Tests'],
  ['chat', 'AI'], ['notes', 'Notes'], ['settings', 'Settings'],
] as const;
type View = (typeof VIEWS)[number][0];

const firstFile = (files: FileEntry[]) =>
  (files.find((f) => /^backend\/(?!config\/)[^/]+\/models\.py$/.test(f.path)) ?? files[0]).path;

interface Opened { tabs: string[]; active: string }

function loadTabs(id: string, files: FileEntry[]): Opened {
  const exists = (path: string) => files.some((f) => f.path === path);
  try {
    const saved = JSON.parse(localStorage.getItem(`tabs:${id}`) ?? '') as Opened;
    const tabs = saved.tabs.filter(exists);
    if (tabs.length) return { tabs, active: tabs.includes(saved.active) ? saved.active : tabs[0] };
  } catch {
    /* nothing saved yet */
  }
  const first = firstFile(files);
  return { tabs: [first], active: first };
}

const Statement = memo(function Statement({ text }: { text: string }) {
  return (
    <article className="statement prose" tabIndex={0} aria-label="Problem statement">
      {/* The title and type are already in the top bar. */}
      <Markdown remarkPlugins={[remarkGfm]}>{text.replace(/^# .*\n+(\*\*Type:.*\n+)?/, '')}</Markdown>
    </article>
  );
});

interface Props { id: string; theme: Theme; setTheme: (theme: Theme) => void }

export default function Workspace({ id, theme, setTheme }: Props) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [error, setError] = useState('');
  const [{ tabs, active }, setOpened] = useState<Opened>({ tabs: [], active: '' });
  const [contents, setContents] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState('Saved');
  const [result, setResult] = useState<RunResult | null>(null);
  const [stale, setStale] = useState(false);
  const [runError, setRunError] = useState('');
  const [running, setRunning] = useState(false);
  const [sideTab, setSideTab] = useState<'chat' | 'notes' | 'settings'>('chat');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [instance, setInstance] = useState<Parameters<OnMount>[0] | null>(null);
  const [jump, setJump] = useState<(Location & { n: number }) | null>(null);
  const [chatFocus, setChatFocus] = useState(0);
  const [notesFocus, setNotesFocus] = useState(0);
  const [quick, setQuick] = useState(false);
  const [review, setReview] = useState<Edit | null>(null);
  const [leftTab, setLeftTab] = useState<'files' | 'search'>('files');
  const [searchFocus, setSearchFocus] = useState(0);
  const [only, setOnly] = useState<string[]>([]);
  const [stopped, setStopped] = useState(false);
  const [starting, setStarting] = useState(false);
  const [prefs, applyPrefs] = useState(loadPrefs);
  const setPrefs = useCallback((next: Prefs) => { applyPrefs(next); savePrefs(next); }, []);
  const runButton = useRef<HTMLButtonElement>(null);
  const compact = useCompact();
  const [view, setView] = useState<View>('code');
  // Bumped on reset, so the editor and chat drop everything they cached.
  const [generation, setGeneration] = useState(0);
  const [animating, setAnimating] = useState(false);
  const animationTimer = useRef(0);
  const pending = useRef(new Map<string, string>());
  const saveTimer = useRef(0);
  const resetDialog = useRef<HTMLDialogElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const requested = useRef(new Set<string>());

  // Panels ease open and shut when toggled, but follow the pointer exactly when dragged.
  const animate = useCallback(() => {
    setAnimating(true);
    window.clearTimeout(animationTimer.current);
    animationTimer.current = window.setTimeout(() => setAnimating(false), 260);
  }, []);
  const statement = usePane(0, animate, 0, 'statement', '.rail [data-pane="statement"]');
  const explorer = usePane(0, animate, 0, 'explorer', '.rail [data-pane="explorer"]');
  const side = usePane(0, animate, 0, 'side', '.rail [data-pane="side"]');
  const drawer = usePane(DRAWER_HEAD, animate, 40, 'results', '.drawer-toggle');
  // Folding done to make room is not a preference, so only the candidate's own resizing is remembered.
  const columns = useDefaultLayout({ id: 'ide-columns', storage: localStorage, onlySaveAfterUserInteractions: true });
  const work = useDefaultLayout({ id: 'ide-work', storage: localStorage, onlySaveAfterUserInteractions: true });
  const rows = useDefaultLayout({ id: 'ide-rows', storage: localStorage });

  // Opening a pane that does not fit folds another, rather than doing nothing.
  const panes = useRef({ explorer, statement, side });
  panes.current = { explorer, statement, side };
  // Panes folded to make room come back when the window has space for them again.
  const folded = useRef(new Set<'explorer' | 'statement' | 'side'>());
  const makeRoom = useCallback((opening: 'explorer' | 'statement' | 'side' | null) => {
    const all = panes.current;
    const open = (name: keyof typeof all) => name === opening || !(all[name].ref.current?.isCollapsed() ?? true);
    let need = MIN.centre + RAILS + (['explorer', 'statement', 'side'] as const)
      .reduce((sum, name) => sum + (open(name) ? MIN[name] : 0), 0);
    let changed = false;
    for (const name of ['explorer', 'statement', 'side'] as const) {
      if (need <= window.innerWidth || name === opening || !open(name)) continue;
      all[name].set(false);
      folded.current.add(name);
      need -= MIN[name];
      changed = true;
    }
    if (!opening && !changed) {
      for (const name of folded.current) {
        if (need + MIN[name] > window.innerWidth) continue;
        all[name].set(true);
        folded.current.delete(name);
        need += MIN[name];
      }
    }
    // The assistant gives back any width beyond its minimum before the editor has to.
    const assistant = all.side.ref.current;
    if (window.innerWidth < 1200 && assistant && open('side') && assistant.getSize().inPixels > MIN.side) {
      assistant.resize(MIN.side);
    }
    return changed;
  }, []);
  // With everything open, the panes around the code give up spare width first.
  const protectCode = useCallback(() => {
    const centre = document.getElementById('centre');
    if (!centre || window.matchMedia(COMPACT).matches) return;
    let short = Math.min(560, window.innerWidth * 0.4) - centre.getBoundingClientRect().width;
    for (const name of ['statement', 'side', 'explorer'] as const) {
      const panel = panes.current[name].ref.current;
      if (short <= 1 || !panel || panel.isCollapsed()) continue;
      const size = panel.getSize().inPixels;
      const take = Math.min(short, size - MIN[name]);
      if (take <= 0) continue;
      panel.resize(size - take);
      short -= take;
    }
  }, []);
  const openPane = useCallback((name: 'explorer' | 'statement' | 'side') => {
    folded.current.delete(name);
    // A pane being folded keeps its space until its slide ends, so wait for that before opening.
    const wait = makeRoom(name) ? 280 : 30;
    window.setTimeout(() => {
      const pane = panes.current[name];
      pane.set(true);
      const panel = pane.ref.current;
      const roomy = window.innerWidth >= 1200;
      const size = roomy ? PREFERRED[name] : MIN[name];
      if (panel && panel.getSize().inPixels < size) panel.resize(size);
      window.setTimeout(protectCode, 280);
      window.setTimeout(protectCode, 700); // again once the slide has settled
    }, wait);
  }, [makeRoom, protectCode]);
  const togglePane = useCallback((name: 'explorer' | 'statement') => {
    if (window.matchMedia(COMPACT).matches) return setView(name === 'statement' ? 'problem' : 'files');
    const pane = panes.current[name];
    if (pane.ref.current?.isCollapsed()) openPane(name);
    else pane.set(false);
  }, [openPane]);

  const showView = useCallback((next: View) => {
    setView(next);
    if (next === 'files' || next === 'search') setLeftTab(next);
    if (next === 'chat' || next === 'notes' || next === 'settings') setSideTab(next);
    if (next === 'search') setSearchFocus((n) => n + 1);
    if (next === 'chat') setChatFocus((n) => n + 1);
    if (next === 'notes') setNotesFocus((n) => n + 1);
  }, []);

  const showLeft = useCallback((tab: 'files' | 'search') => {
    if (compact) return showView(tab);
    const pane = panes.current.explorer;
    const open = !(pane.ref.current?.isCollapsed() ?? true);
    if (open && leftTab === tab) return pane.set(false);
    setView(tab);
    setLeftTab(tab);
    if (tab === 'search') setSearchFocus((n) => n + 1);
    // Leaving the search box must not leave the keyboard nowhere.
    else window.setTimeout(() => document.querySelector<HTMLElement>('.tree-row[tabindex="0"]')?.focus(), 60);
    if (!open) openPane('explorer');
  }, [leftTab, openPane, compact, showView]);

  const load = useCallback(async (path: string) => {
    if (requested.current.has(path)) return;
    requested.current.add(path);
    try {
      const { content } = await api.readFile(id, path);
      setContents((old) => (path in old ? old : { ...old, [path]: content }));
    } catch (e) {
      requested.current.delete(path);
      setError(messageOf(e));
    }
  }, [id]);

  const openFile = useCallback((path: string) => {
    setOpened((old) => ({ tabs: old.tabs.includes(path) ? old.tabs : [...old.tabs, path], active: path }));
    setView('code');
  }, []);

  const jumpTo = useCallback((to: Location) => {
    openFile(to.path);
    setJump((old) => ({ ...to, n: (old?.n ?? 0) + 1 }));
  }, [openFile]);

  const closeTab = useCallback((path: string) => {
    setOpened((old) => {
      const index = old.tabs.indexOf(path);
      const next = old.tabs.filter((t) => t !== path);
      return { tabs: next, active: old.active === path ? next[Math.min(index, next.length - 1)] ?? '' : old.active };
    });
    // Keep the keyboard somewhere useful instead of dropping to the page.
    window.setTimeout(() => {
      const fallback = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?? document.querySelector<HTMLElement>('.tree-row[tabindex="0"]');
      if (document.activeElement === document.body) fallback?.focus();
    }, 30);
  }, []);

  useEffect(() => {
    if (active) load(active);
    if (problem) localStorage.setItem(`tabs:${id}`, JSON.stringify({ tabs, active }));
  }, [active, tabs, problem, id, load, generation]);

  // Move to the line once the file's text is in the editor.
  useEffect(() => {
    if (!jump || !instance || jump.path !== active || !(active in contents)) return;
    const timer = window.setTimeout(() => {
      instance.layout();
      instance.revealLineInCenter(jump.line);
      instance.setPosition({ lineNumber: jump.line, column: 1 });
      instance.focus();
      setJump(null);
    }, 30);
    return () => window.clearTimeout(timer);
  }, [jump, instance, active, contents]);

  const show = useCallback((data: Problem) => {
    setProblem(data);
    setResult(data.last_result);
    setOpened(loadTabs(id, data.files));
    setStale(data.files.some((f) => f.changed) && !!data.last_result);
    document.title = `${data.title} · Assessment practice`;
  }, [id]);

  useEffect(() => {
    api.open(id).then(show, (e) => setError(messageOf(e)));
    api.settings().then(setSettings, (e) => setError(messageOf(e)));
  }, [id, show]);

  const started = !!problem && (problem.untimed || !!problem.started_at);
  useEffect(() => {
    if (!started) return;
    // Twice: folding one pane changes what the others are allowed to be.
    let later = 0;
    const fit = () => {
      // One view at a time needs no folding, and folding here would be undone by nothing.
      if (window.matchMedia(COMPACT).matches) return;
      makeRoom(null);
      window.clearTimeout(later);
      later = window.setTimeout(() => { makeRoom(null); protectCode(); }, 300);
    };
    const first = window.setTimeout(fit, 100);
    window.addEventListener('resize', fit);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(later);
      window.removeEventListener('resize', fit);
    };
  }, [started, makeRoom, protectCode]);

  // Saves run one at a time, so Run and Reset can wait for everything already on the way.
  const writing = useRef<Promise<boolean>>(Promise.resolve(true));
  const writeBatch = useCallback(async () => {
    const batch = [...pending.current];
    pending.current.clear();
    if (!batch.length) return true;
    try {
      for (const [path, content] of batch) {
        const { files } = await api.writeFile(id, path, content);
        setProblem((old) => old && { ...old, files });
      }
      setSaveState('Saved');
      return true;
    } catch (e) {
      batch.forEach(([path, content]) => { if (!pending.current.has(path)) pending.current.set(path, content); });
      setSaveState(`Not saved: ${messageOf(e)}`);
      return false;
    }
  }, [id]);

  const flush = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    writing.current = writing.current.then(writeBatch);
    return writing.current;
  }, [writeBatch]);

  function edit(content: string | undefined) {
    if (content === undefined) return;
    setContents((old) => ({ ...old, [active]: content }));
    pending.current.set(active, content);
    setSaveState('Saving…');
    setStale(true);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(flush, SAVE_DELAY);
  }

  // Leaving the workspace or closing the tab must not drop the last keystrokes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current.size) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush();
    };
  }, [flush]);

  const run = useCallback(async (tests: string[] = []) => {
    if (running) return;
    setOnly(tests);
    setRunning(true);
    setRunError('');
    setStopped(false);
    drawer.set(true);
    setView('tests');
    try {
      if (!(await flush())) throw new Error('Your last edit could not be saved, so the tests were not run.');
      const outcome = await api.run(id, tests);
      if (outcome.cancelled) setStopped(true);
      else {
        setResult(outcome);
        // A failure gets more of the screen.
        const panel = drawer.ref.current;
        if (!outcome.ok && panel && panel.getSize().asPercentage < 55) {
          animate();
          panel.resize('55%');
        }
        // A partial run leaves the other results as old as they were.
        if (!outcome.partial) setStale(false);
      }
    } catch (e) {
      setRunError(messageOf(e));
      setStale(true);
    } finally {
      setRunning(false);
      // Stop disappears now; do not let focus fall to the page with it.
      window.setTimeout(() => { if (document.activeElement === document.body) runButton.current?.focus(); }, 30);
    }
  }, [id, running, flush, drawer.set, drawer.ref, animate]);

  const showSide = useCallback((tab: 'chat' | 'notes' | 'settings') => {
    if (compact) return showView(tab);
    if (!side.collapsed && sideTab === tab) side.set(false);
    else {
      setView(tab);
      setSideTab(tab);
      openPane('side');
      if (tab === 'chat') setChatFocus((n) => n + 1);
      if (tab === 'notes') setNotesFocus((n) => n + 1);
    }
  }, [side.collapsed, side.set, sideTab, openPane, compact, showView]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || submitting || resetDialog.current?.open) return;
      const handle = (action: () => void) => { e.preventDefault(); e.stopPropagation(); action(); };
      if (e.altKey && e.code === 'KeyW') return handle(() => active && closeTab(active));
      // On a Mac, Control belongs to text editing.
      if (!(MAC ? e.metaKey : e.ctrlKey)) return;
      if (e.key === 'Enter') handle(() => run());
      else if (e.code === 'KeyF' && e.shiftKey) {
        handle(() => {
          if (compact) return showView('search');
          setView('search');
          setLeftTab('search');
          setSearchFocus((n) => n + 1);
          if (panes.current.explorer.ref.current?.isCollapsed()) openPane('explorer');
        });
      }
      else if (e.code === 'KeyP') handle(() => setQuick(true));
      else if (e.code === 'KeyS') handle(flush);
      else if (e.code === 'KeyB') handle(() => (e.altKey ? showSide('chat') : showLeft('files')));
      else if (e.code === 'KeyJ') handle(() => (compact ? setView('tests') : drawer.toggle()));
      else if (e.code === 'KeyE') handle(() => togglePane('statement'));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [started, run, flush, active, closeTab, showSide, showLeft, openPane, togglePane, drawer.toggle, compact, showView, submitting]);

  async function reset() {
    resetDialog.current?.close();
    window.clearTimeout(saveTimer.current);
    pending.current.clear();
    try {
      await writing.current;
      pending.current.clear();
      const data = await api.reset(id);
      monaco.editor.getModels().forEach((m) => m.dispose());
      requested.current.clear();
      setContents({});
      setRunError('');
      setStopped(false);
      setSaveState('Saved');
      show(data);
      setGeneration((g) => g + 1);
    } catch (e) {
      setError(messageOf(e));
    }
  }

  const createFile = useCallback(async (path: string) => {
    try {
      const { files } = await api.createFile(id, path);
      setProblem((old) => old && { ...old, files });
      openFile(path);
      return '';
    } catch (e) {
      return messageOf(e);
    }
  }, [id, openFile]);

  const revertFile = useCallback(async (path: string) => {
    pending.current.delete(path);
    try {
      await writing.current;
      const { files } = await api.revert(id, path);
      setProblem((old) => old && { ...old, files });
      setStale(true);
      monaco.editor.getModels().filter((m) => m.uri.path.endsWith(`/${path}`)).forEach((m) => m.dispose());
      requested.current.delete(path);
      setContents((old) => {
        const next = { ...old };
        delete next[path];
        return next;
      });
      if (files.some((f) => f.path === path)) load(path);
      else closeTab(path);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [id, load, closeTab]);

  const changeMode = useCallback(async (mode: Mode) => {
    try {
      await api.setMode(id, mode);
      setProblem((old) => old && { ...old, mode });
    } catch (e) {
      setError(messageOf(e));
    }
  }, [id]);

  // Written only now, through the same checks as typing; ⌘Z in the editor takes it back.
  const applyEdit = useCallback(async (edit: Edit) => {
    try {
      await flush();
      if (edit.created) {
        await api.createFile(id, edit.path).catch((e) => {
          if (!messageOf(e).includes('already exists')) throw e;
        });
      }
      const { files } = await api.writeFile(id, edit.path, edit.after);
      setProblem((old) => old && { ...old, files });
      const model = monaco.editor.getModels().find((m) => m.uri.path.endsWith(`/${generation}/${edit.path}`));
      model?.pushEditOperations([], [{ range: model.getFullModelRange(), text: edit.after }], () => null);
      pending.current.delete(edit.path);
      requested.current.add(edit.path);
      setContents((old) => ({ ...old, [edit.path]: edit.after }));
      setStale(true);
      openFile(edit.path);
      return '';
    } catch (e) {
      return messageOf(e);
    }
  }, [id, flush, openFile, generation]);

  const openSettings = useCallback(() => {
    setSideTab('settings');
    setView('settings');
    if (!window.matchMedia(COMPACT).matches) openPane('side');
  }, [openPane]);

  const update = useCallback(async (changes: SettingsChange) => {
    try {
      setSettings(await api.saveSettings(changes));
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    }
  }, []);

  // A remembered layout can leave the code too narrow for this window; give it room once, on opening.
  useEffect(() => {
    if (!started || !settings) return;
    const timer = window.setTimeout(protectCode, 500);
    return () => window.clearTimeout(timer);
  }, [started, !settings, protectCode]);

  if (!problem) {
    return (
      <main className="list-page">
        {error
          ? (
            <>
              <p className="error-text" role="alert">{error}</p>
              <p><button className="btn" onClick={() => window.location.reload()}>Try again</button> <a href="#/">All problems</a></p>
            </>
          )
          : <p className="muted" role="status">Preparing your copy…</p>}
      </main>
    );
  }

  if (!started) {
    const ready = settings ? readiness(settings.connection, settings) : '';
    return (
      <Start problem={problem} theme={theme} setTheme={setTheme} error={error} busy={starting} onMode={changeMode}
        assistant={settings ? `Assistant: ${CONNECTIONS[settings.connection].label} (${ready.split(',')[0].toLowerCase()}).` : ''}
        picker={settings && <SettingsPanel settings={settings} update={update} />}
        onStart={(timed) => {
          setStarting(true);
          setError('');
          api.start(id, timed).then(show, (e) => setError(messageOf(e))).finally(() => setStarting(false));
        }} />
    );
  }

  const locked = !!problem.files.find((f) => f.path === active)?.locked;
  const sideOpen = !side.collapsed;

  return (
    <div className={compact ? 'workspace compact' : 'workspace'} data-view={view} data-animating={animating || undefined}>
      <header className="topbar">
        <a href="#/" className="icon-btn" title="All problems" aria-label="All problems"><ArrowLeft size={16} /></a>
        <h1>{problem.title}</h1>
        <button className="btn quiet" title="Reset" aria-label="Reset" onClick={() => resetDialog.current?.showModal()}>
          <RotateCcw size={14} /> <span className="reset-label">Reset</span>
        </button>
        <span className="spacer" />
        {/* Appears in the empty middle of the bar, so nothing beside Run moves. */}
        <button className="btn" style={{ visibility: running ? 'visible' : 'hidden', display: compact && !running ? 'none' : undefined }}
          onClick={() => api.cancelRun(id).catch((e) => setError(messageOf(e)))}>
          <Square size={12} /> Stop
        </button>
        {problem.submission
          ? <span className="muted">Submitted</span>
          : problem.started_at
            ? <Timer startedAt={problem.started_at} minutes={problem.minutes} />
            : <span className="muted">Untimed</span>}
        <button className="icon-btn" title="Shortcuts and help" aria-label="Shortcuts and help"
          onClick={() => {
            openSettings();
            // After the pane has slid open, so there is something to scroll.
            window.setTimeout(() => document.getElementById('shortcuts')?.scrollIntoView({ block: 'start' }), 700);
          }}>
          <CircleHelp size={16} />
        </button>
        <ThemeToggle theme={theme} setTheme={setTheme} />
        {/* aria-disabled, not disabled: the button keeps focus while the tests run. */}
        <button ref={runButton} className="btn primary" onClick={() => run()} aria-disabled={running} title="⌘ Return">
          {running ? <span className="btn-spinner" aria-hidden="true" /> : <Play size={14} />} {running ? 'Running…' : 'Run tests'}
        </button>
        {problem.submission
          ? <a className="btn submit" href={`#/p/${id}/report`}>Report</a>
          // Stop takes its room in a narrow window.
          : !(compact && running) && <button className="btn submit" disabled={running} onClick={() => setSubmitting(true)}>Submit</button>}
      </header>

      {error && (
        <p className="banner" role="alert">
          {error} <button className="link" onClick={() => setError('')}>Dismiss</button>
        </p>
      )}
      {saveState.startsWith('Not saved') && (
        <p className="banner" role="alert">
          Your last edit is not saved. <button className="link" onClick={flush}>Save again</button>
        </p>
      )}

      {compact && (
        <nav className="viewbar" aria-label="Views">
          {VIEWS.map(([id, label]) => (
            <button key={id} aria-pressed={view === id} onClick={() => showView(id)}>{label}</button>
          ))}
        </nav>
      )}

      <main className="body">
        <nav className="rail left" aria-label="Views">
          <button className="icon-btn" aria-pressed={!statement.collapsed} title="Problem (⌘E)" aria-label="Problem" data-pane="statement"
            onClick={() => togglePane('statement')}><BookOpen size={18} /><span aria-hidden="true">Problem</span></button>
          <button className="icon-btn" aria-pressed={!explorer.collapsed && leftTab === 'files'} title="Explorer (⌘B)"
            aria-label="Files explorer" data-pane="explorer" onClick={() => showLeft('files')}>
            <Files size={18} /><span aria-hidden="true">Files</span>
          </button>
          <button className="icon-btn" aria-pressed={!explorer.collapsed && leftTab === 'search'} title="Search (⌘⇧F)"
            aria-label="Search the project" data-pane="search" onClick={() => showLeft('search')}>
            <Magnifier size={18} /><span aria-hidden="true">Search</span>
          </button>
        </nav>

        <Group orientation="horizontal" className="panes"
          defaultLayout={columns.defaultLayout} onLayoutChanged={columns.onLayoutChanged}>
          <Panel id="statement" style={PANE} panelRef={statement.ref} onResize={statement.onResize} collapsible collapsedSize={0}
            defaultSize="28%" minSize={MIN.statement}>
            <div className="question" inert={!compact && statement.collapsed}>
              <header className="pane-head"><h2>Problem</h2></header>
              <Statement text={problem.statement} />
            </div>
          </Panel>
          <Separator className="split" aria-label="Resize problem pane" />
          <Panel id="work" minSize={300}>
            <Group orientation="horizontal" defaultLayout={work.defaultLayout} onLayoutChanged={work.onLayoutChanged}>
              <Panel id="explorer" style={PANE} panelRef={explorer.ref} onResize={explorer.onResize} collapsible collapsedSize={0}
                defaultSize={200} minSize={MIN.explorer} maxSize={420} groupResizeBehavior="preserve-pixel-size">
                <div className="fill" inert={!compact && explorer.collapsed}>
                  {/* Both stay mounted, so folded folders and search results survive switching. */}
                  <div className="fill" hidden={leftTab !== 'files'}>
                    <FileTree key={generation} files={problem.files} selected={active} onOpen={openFile}
                      onCreate={createFile} onRevert={revertFile} />
                  </div>
                  <div className="fill" hidden={leftTab !== 'search'}>
                    <Search key={generation} problemId={id} focusToken={searchFocus} onJump={jumpTo} beforeSearch={flush} />
                  </div>
                </div>
              </Panel>
              <Separator className="split" aria-label="Resize explorer" />
              <Panel id="centre" minSize={300}>
                <Group orientation="vertical" defaultLayout={rows.defaultLayout} onLayoutChanged={rows.onLayoutChanged}>
                  <Panel id="code" minSize={220}>
                    <div className="editor">
                      <Tabs open={tabs} active={active} files={problem.files} onSelect={openFile} onClose={closeTab} />
                      {active && <div className="crumbs">{active.split('/').join('  ›  ')}</div>}
                      <div className="editor-body" id="editor-panel" role="tabpanel" aria-label={active || 'Editor'}>
                        {!active && (
                          <p className="empty">No file open. Pick one in the Explorer (⌘B).</p>
                        )}
                        {active && !(active in contents) && <p className="empty" role="status">Loading file…</p>}
                        {active && active in contents && (
                          <Editor
                            path={`${id}/${generation}/${active}`}
                            language={languageFor(active)}
                            value={contents[active]}
                            theme={theme === 'dark' ? 'ide-dark' : 'ide-light'}
                            onChange={edit}
                            onMount={setInstance}
                            options={{
                              readOnly: locked, fontSize: prefs.fontSize, minimap: { enabled: prefs.minimap }, automaticLayout: true,
                              wordWrap: prefs.wordWrap ? 'on' : 'off',
                              scrollBeyondLastLine: false, tabSize: active.endsWith('.py') ? 4 : 2,
                              smoothScrolling: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
                              padding: { top: 8 }, fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
                            }}
                          />
                        )}
                      </div>
                      <StatusBar instance={instance} path={active} locked={locked} saveState={saveState} />
                    </div>
                  </Panel>
                  <Separator className="split" aria-label="Resize test results" />
                  <Panel id="results" style={PANE} panelRef={drawer.ref} onResize={drawer.onResize} collapsible
                    collapsedSize={DRAWER_HEAD} defaultSize={DRAWER_HEAD} minSize={120}
                    groupResizeBehavior="preserve-pixel-size">
                    <Results only={only} onRun={run} result={result} running={running} error={runError} stale={stale} files={problem.files}
                      stopped={stopped} startedAt={problem.started_at}
                      collapsed={!compact && drawer.collapsed} onToggle={compact ? undefined : drawer.toggle} onJump={jumpTo} />
                  </Panel>
                </Group>
              </Panel>
            </Group>
          </Panel>
          <Separator className="split" aria-label="Resize assistant" />
          <Panel id="side" role="complementary" aria-label="Assistant, notes and settings" style={PANE} panelRef={side.ref} onResize={side.onResize} collapsible collapsedSize={0}
            defaultSize={0} minSize={MIN.side} maxSize="45%" groupResizeBehavior="preserve-pixel-size">
            {settings && (
              <div className="fill" inert={!compact && side.collapsed}>
                {/* Both stay mounted, so switching never drops a reply that is on its way. */}
                <div className="side-view" hidden={sideTab !== 'chat'}>
                  <Chat key={generation} problemId={id} openFile={active} files={problem.files} settings={settings}
                    focusToken={chatFocus} update={update} onJump={jumpTo} onSettings={openSettings}
                    mode={problem.mode} onMode={changeMode} onReview={setReview} />
                </div>
                <div className="side-view" hidden={sideTab !== 'notes'}>
                  <Notes key={generation} problemId={id} focusToken={notesFocus} />
                </div>
                <div className="side-view" hidden={sideTab !== 'settings'}>
                  <SettingsPanel settings={settings} update={update} editor={{ prefs, setPrefs, theme, setTheme }} />
                </div>
              </div>
            )}
          </Panel>
        </Group>

        <nav className="rail right" aria-label="Panels">
          <button className="icon-btn" aria-pressed={sideOpen && sideTab === 'chat'} title="AI assistant (⌥⌘B)" data-pane="side"
            aria-label="AI assistant" onClick={() => showSide('chat')}><MessageSquare size={18} /><span aria-hidden="true">AI</span></button>
          <button className="icon-btn" aria-pressed={sideOpen && sideTab === 'notes'} title="Notes"
            aria-label="Notes" onClick={() => showSide('notes')}><NotebookPen size={18} /><span aria-hidden="true">Notes</span></button>
          <button className="icon-btn" aria-pressed={sideOpen && sideTab === 'settings'} title="Settings"
            aria-label="Settings" onClick={() => showSide('settings')}><Gear size={18} /><span aria-hidden="true">Settings</span></button>
        </nav>
      </main>

      {submitting && (
        <Submit problem={problem} flush={flush} onClose={() => setSubmitting(false)} />
      )}
      <Review problemId={id} edit={review} theme={theme} onApply={applyEdit} onClose={() => setReview(null)} />
      <QuickOpen open={quick} recent={tabs} files={problem.files} onPick={openFile} onClose={() => setQuick(false)} />

      <dialog ref={resetDialog} className="dialog" aria-labelledby="reset-title">
        <h2 id="reset-title">Reset this problem?</h2>
        <p>
          Your edits, notes, chat{problem.submission ? ', report' : ''} and test results are discarded{problem.started_at ? ' and the timer restarts' : ''}. This cannot
          be undone.
        </p>
        <div className="dialog-actions">
          <button className="btn" onClick={() => resetDialog.current?.close()}>Keep my work</button>
          <button className="btn danger" onClick={reset}>Reset problem</button>
        </div>
      </dialog>
    </div>
  );
}
