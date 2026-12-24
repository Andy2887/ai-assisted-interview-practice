import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import { api } from './api';

const POLL = 250;

interface Props {
  problemId: string;
  /** What the last finished run printed. */
  output: string;
  running: boolean;
  error: string;
  collapsed: boolean;
  /** Absent when the terminal fills the screen and there is nothing to fold. */
  onToggle?: () => void;
}

/** The raw output of a run, as a terminal would show it. Reading it is part of the exercise, so nothing is picked out. */
function Terminal({ problemId, output, running, error, collapsed, onToggle }: Props) {
  const [live, setLive] = useState('');
  const screen = useRef<HTMLPreElement>(null);
  // Follows the output until the candidate scrolls up, and again once they are back at the end.
  const following = useRef(true);

  useEffect(() => {
    if (!running) return;
    let current = true;
    setLive('');
    following.current = true;
    const id = window.setInterval(() => {
      // A missed poll does not matter: the finished run brings the whole output.
      api.runOutput(problemId).then((data) => { if (current) setLive(data.console); }, () => {});
    }, POLL);
    return () => { current = false; window.clearInterval(id); };
  }, [running, problemId]);

  const text = running ? live : error || output;
  useLayoutEffect(() => {
    const el = screen.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [text]);
  // Resizing the drawer keeps the end in view too.
  useEffect(() => {
    const el = screen.current;
    if (!el) return;
    const observer = new ResizeObserver(() => { if (following.current) el.scrollTop = el.scrollHeight; });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="terminal" aria-label="Terminal">
      <header className="pane-head">
        <h2>
          {onToggle ? (
            <button className="drawer-toggle" aria-expanded={!collapsed} onClick={onToggle} title="⌘J">
              <ChevronUp size={15} className="chevron" /> Terminal
            </button>
          ) : 'Terminal'}
        </h2>
        <p className="sr-only" role="status">{running ? 'Running tests' : text && 'Run finished'}</p>
      </header>
      <pre ref={screen} className="terminal-screen" tabIndex={0} aria-label="Test output" inert={collapsed}
        onScroll={(e) => {
          const el = e.currentTarget;
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
        }}>
        {text || (!running && <span className="muted">Press Run tests (⌘ Return).</span>)}
      </pre>
    </section>
  );
}

export default memo(Terminal);
