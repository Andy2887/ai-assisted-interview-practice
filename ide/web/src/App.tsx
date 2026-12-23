import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ProblemList from './ProblemList';
import Report from './Report';

// The editor is most of the download, so the problem list does not wait for it.
const Workspace = lazy(() => import('./Workspace'));

export type Theme = 'light' | 'dark';

/** `#/p/<id>` is the workspace, `#/p/<id>/report` its submitted attempt. */
const fromHash = () => {
  const [, id = null, report] = window.location.hash.match(/^#\/p\/([\w-]+)(\/report)?$/) ?? [];
  return { id, report: !!report };
};

export default function App() {
  const [{ id: problemId, report }, setRoute] = useState(fromHash);
  const [theme, applyTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || 'light');

  // The whole page cross-fades between themes where the browser can, instead of snapping.
  const setTheme = useCallback((next: Theme) => {
    const swap = () => flushSync(() => {
      applyTheme(next);
      document.documentElement.dataset.theme = next;
      localStorage.setItem('theme', next);
    });
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !still) document.startViewTransition(swap);
    else swap();
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(fromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (!problemId) return <ProblemList theme={theme} setTheme={setTheme} />;
  if (report) return <Report key={problemId} id={problemId} theme={theme} setTheme={setTheme} />;
  return (
    <Suspense fallback={<main className="list-page"><p className="muted" role="status">Loading the editor…</p></main>}>
      <Workspace key={problemId} id={problemId} theme={theme} setTheme={setTheme} />
    </Suspense>
  );
}
