import { memo, useEffect, useRef, useState } from 'react';
import { api, messageOf } from './api';
import type { Location } from './links';
import type { Match } from './types';

interface Props { problemId: string; focusToken: number; onJump: (to: Location) => void; beforeSearch: () => Promise<unknown> }

/** The hit itself is marked, and a long line starts near it. */
function Marked({ text, term }: { text: string; term: string }) {
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0) return <>{text}</>;
  const from = at > 18 ? at - 12 : 0;
  return (
    <>
      {from > 0 && '…'}{text.slice(from, at)}<mark>{text.slice(at, at + term.length)}</mark>{text.slice(at + term.length)}
    </>
  );
}

/** Text search across the project. */
function Search({ problemId, focusToken, onJump, beforeSearch }: Props) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const wanted = query.trim();

  useEffect(() => {
    if (!focusToken) return;
    const id = window.setTimeout(() => input.current?.select(), 250);
    return () => window.clearTimeout(id);
  }, [focusToken]);

  useEffect(() => {
    setError('');
    if (wanted.length < 2) return setMatches(null);
    let live = true;
    const id = window.setTimeout(async () => {
      try {
        await beforeSearch(); // so the last keystrokes are on disk
        const found = await api.search(problemId, wanted);
        if (live) setMatches(found.matches);
      } catch (e) {
        if (live) setError(messageOf(e));
      }
    }, 250);
    return () => { live = false; window.clearTimeout(id); };
  }, [problemId, wanted, focusToken, beforeSearch]);

  const paths = [...new Set(matches?.map((m) => m.path))];
  const summary = matches === null ? 'Type at least 2 characters.'
    : matches.length
      ? `${matches.length >= 100 ? 'First 100' : matches.length} ${matches.length === 1 ? 'match' : 'matches'} in ${paths.length} ${paths.length === 1 ? 'file' : 'files'}`
      : 'No matches.';

  return (
    <div className="search">
      <div className="pane-head"><h2>Search</h2></div>
      <div className="search-box">
        <input ref={input} aria-label="Search the project" placeholder="Search the project" value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQuery('')} />
        <p className={error ? 'small error-text' : 'small muted'} role="status">{error || summary}</p>
      </div>
      <div className="search-results">
        {paths.map((path) => (
          <div key={path}>
            <h3 title={path}>{path}</h3>
            <ul>
              {matches!.filter((m) => m.path === path).map((m) => (
                <li key={m.line}>
                  <button className="hit" onClick={() => onJump(m)}>
                    <span className="num muted">{m.line}</span>
                    <code><Marked text={m.text} term={wanted} /></code>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export default memo(Search);
