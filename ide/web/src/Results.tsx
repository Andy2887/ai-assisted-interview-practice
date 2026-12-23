import { Fragment, memo, useEffect, useState } from 'react';
import { ChevronRight, ChevronUp, CircleCheck, CircleMinus, CircleX, Play, TriangleAlert, type LucideIcon } from 'lucide-react';
import { locate, type Location } from './links';
import { comparison, readable, suite } from './testText';
import type { FileEntry, RunResult, TestCase, TestStatus } from './types';

const STATUS: Record<TestStatus, { icon: LucideIcon; label: string; tone: string }> = {
  passed: { icon: CircleCheck, label: 'Passed', tone: 'pass' },
  failed: { icon: CircleX, label: 'Failed', tone: 'fail' },
  error: { icon: TriangleAlert, label: 'Error', tone: 'fail' },
  load_error: { icon: TriangleAlert, label: 'Could not load', tone: 'fail' },
  skipped: { icon: CircleMinus, label: 'Skipped', tone: 'muted' },
};

const broken = (t: TestCase) => t.status !== 'passed' && t.status !== 'skipped';

/** Ticks on its own, so the list below is not redrawn ten times a second. */
function Elapsed({ slow }: { slow: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setSeconds((Date.now() - started) / 1000), 100);
    return () => window.clearInterval(id);
  }, []);
  return (
    <>
      <span className="num muted">{seconds.toFixed(1)}s</span>
      {slow && seconds > 4 && <span className="muted">The first run also installs Django.</span>}
    </>
  );
}

/** What was expected and what came back, then the traceback with file lines linked into the editor. */
function Output({ test, files, onJump }: { test: TestCase; files: FileEntry[]; onJump: (to: Location) => void }) {
  if (!test.output) return <p className="muted">No output. Took {test.seconds}s.</p>;
  const lines = test.output.trimEnd().split('\n');
  const headline = broken(test) ? lines.find((l) => /^[\w.]*(Error|Exception|Exit)\b/.test(l)) : undefined;
  const values = broken(test) ? comparison(test) : null;
  return (
    <div className="output">
      {values ? (
        <>
          <h4>Expected</h4>
          <pre className="value">{values.expected}</pre>
          <h4>Got</h4>
          <pre className="value">{values.got}</pre>
        </>
      ) : headline && <p className="headline">{headline}</p>}
      <h4>{broken(test) ? 'Traceback' : 'Output'}</h4>
      <pre>
        {lines.filter((line) => line !== headline && !/^\s*[~^]+\s*$/.test(line)).map((line, i) => {
          const frame = line.match(/File "([^"]+)", line (\d+)/);
          const to = frame && locate(`${frame[1]}:${frame[2]}`, files);
          const indent = line.length - line.trimStart().length;
          return (
            <Fragment key={i}>
              {to ? (
                <>
                  {line.slice(0, indent)}
                  <button className="frame" onClick={() => onJump(to)} title="Open in editor">{line.slice(indent)}</button>
                </>
              ) : line}
              {'\n'}
            </Fragment>
          );
        })}
      </pre>
    </div>
  );
}

interface Props {
  result: RunResult | null;
  running: boolean;
  error: string;
  stale: boolean;
  stopped: boolean;
  /** When the clock started, for the time taken on a solved problem. */
  startedAt: number | null;
  collapsed: boolean;
  files: FileEntry[];
  /** The tests of a partial run in progress; empty means all of them. */
  only: string[];
  onRun: (tests: string[]) => void;
  /** Absent when results fill the screen and there is nothing to fold. */
  onToggle?: () => void;
  onJump: (to: Location) => void;
}

function Results({ result, running, error, stale, stopped, startedAt, collapsed, files, only, onRun, onToggle, onJump }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [showPassed, setShowPassed] = useState(false);
  const [view, setView] = useState<'cases' | 'console'>('cases');
  // Select what was asked for: the one test re-run, otherwise the first failure.
  useEffect(() => {
    const all = result?.tests ?? [];
    const asked = result?.partial && only.length === 1 ? only[0] : null;
    const first = asked ?? all.find(broken)?.id ?? all[0]?.id ?? null;
    setSelected(first);
    setView('cases');
    if (all.some((t) => t.id === first && !broken(t))) setShowPassed(true);
    if (!first) return;
    // Bring it into view and put the keyboard on it, unless the candidate has gone back to typing.
    const timer = window.setTimeout(() => {
      const row = document.querySelector<HTMLElement>('.results .case[aria-current]');
      row?.scrollIntoView({ block: 'nearest' });
      if (!document.activeElement?.closest('.monaco-editor, .composer, .notes')) row?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
    // `only` is read as it was when this result arrived.
    // eslint-disable-next-line
  }, [result]);

  // "2 min ago" has to keep moving.
  const [, setMinute] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setMinute((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const tests = result?.tests ?? [];
  const reran = result?.partial && only.length === 1 ? tests.find((t) => t.id === only[0]) : undefined;
  const failing = tests.filter(broken);
  const passing = tests.filter((t) => !broken(t));
  const current = tests.find((t) => t.id === selected);
  const used = result && startedAt ? Math.max(1, Math.round((result.at - startedAt) / 60)) : 0;
  const ago = result ? Math.round((Date.now() / 1000 - result.at) / 60) : 0;
  const spinning = (test: TestCase) => running && (!only.length || only.includes(test.id));

  function row(test: TestCase) {
    const { icon: Icon, label, tone } = STATUS[test.status];
    return (
      <li key={test.id}>
        <button className="case" aria-current={test.id === selected || undefined} onClick={() => setSelected(test.id)} title={test.name}>
          {spinning(test) ? <span className="ring" /> : <Icon size={14} className={`tone-${tone}`} aria-hidden="true" />}
          <span className="sr-only">{spinning(test) ? 'Running' : label}: </span>
          <span>{readable(test.name)}</span>
        </button>
      </li>
    );
  }

  return (
    <section className="results" aria-label="Test results">
      <header className="pane-head drawer-head">
        <h2>
          {!onToggle ? 'Results' : (
          <button className="drawer-toggle" aria-expanded={!collapsed} onClick={onToggle} title="⌘J">
            <ChevronUp size={15} className="chevron" />
            <span><span className="wide-word">Test </span><span className="cap">results</span></span>
          </button>
          )}
        </h2>
        <div className="run-status">
          {/* Only the start and the outcome are announced; the ticking time sits outside. */}
          <p role="status">
            {running && `Running ${(only.length || tests.length) ? `${only.length || tests.length} ` : ''}${only.length === 1 ? 'test' : 'tests'}…`}
            {!running && result?.timed_out && <span className="tone-fail">Run stopped after 2 minutes</span>}
            {!running && result && !result.timed_out && !tests.length && <span className="tone-fail">No tests ran</span>}
            {!running && result && !result.timed_out && tests.length > 0 && (
              <span className={`num ${stale ? 'muted' : result.ok ? 'tone-pass' : 'tone-fail'}`}>
                <span className="long">{result.passed} of {result.total} passed</span>
                <span className="short">{result.passed}/{result.total}</span>
                {reran && <span className="sr-only">. Re-ran {reran.name}: {STATUS[reran.status].label}</span>}
              </span>
            )}
          </p>
          {running && <Elapsed slow={!tests.length} />}
          {!running && result && !result.timed_out && tests.length > 0 && (
            <span className="muted run-meta">
              {used && result.ok && !stale ? `Solved in ${used} min · ` : ''}{result.partial ? 'partial run' : `${result.seconds}s`}{ago > 0 ? ` · ${ago} min ago` : ''}
            </span>
          )}
        </div>
        {!collapsed && failing.length > 0 && (
          <button className="btn small" aria-disabled={running} title="Run failing" onClick={() => onRun(failing.map((t) => t.id))}>
            <Play size={12} /> <span className="run-label">Run failing</span>
          </button>
        )}
        {!collapsed && !!result && (
          <div className="views">
            <button aria-pressed={view === 'cases'} onClick={() => setView('cases')}>Tests</button>
            <button aria-pressed={view === 'console'} onClick={() => setView('console')}>Console</button>
          </div>
        )}
      </header>
      {running && <div className="run-bar" aria-hidden="true"><i /></div>}
      <div className="results-body" inert={collapsed}>
        {error && <pre className="console tone-fail" role="alert">{error}</pre>}
        {!running && stopped && <p className="notice">Run stopped. Anything below is from the run before.</p>}
        {!running && stale && result && <p className="notice">Code changed since this run. Run tests again to check it.</p>}
        {!error && !result && !running && (
          <p className="empty">You have not run the tests yet. Press Run tests (⌘ Return).</p>
        )}
        {running && !tests.length && <p className="empty">Running tests…</p>}
        {result && view === 'console' && <pre className="console">{result.console || 'Nothing was printed.'}</pre>}
        {!running && result?.timed_out && <p className="empty tone-fail">The run was stopped after 2 minutes.</p>}
        {!running && result && !tests.length && view === 'cases' && (
          <p className="empty tone-fail">No tests ran. The Console tab shows why.</p>
        )}
        {tests.length > 0 && view === 'cases' && (
          <div className="cases-view">
            <div className="cases">
              <ul>{failing.map(row)}</ul>
              {passing.length > 0 && (
                <>
                  <button className="group-toggle" aria-expanded={showPassed} onClick={() => setShowPassed((v) => !v)}>
                    <ChevronRight size={14} className="chevron" aria-hidden="true" /> Passed ({passing.length})
                  </button>
                  {showPassed && <ul>{passing.map(row)}</ul>}
                </>
              )}
            </div>
            {current && (
              <div className="detail">
                <div className="detail-head">
                  <h3>{readable(current.name)}</h3>
                  <span className={spinning(current) ? 'muted' : `tone-${STATUS[current.status].tone}`}>
                    {spinning(current) ? 'Running' : STATUS[current.status].label}
                  </span>
                  <button className="btn small" aria-disabled={running} onClick={() => onRun([current.id])}>
                    <Play size={12} /> Run this test
                  </button>
                  <p className="detail-id">{suite(current.group)} · {current.name}</p>
                </div>
                <Output key={current.id} test={current} files={files} onJump={onJump} />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default memo(Results);
