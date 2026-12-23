import { useEffect, useState } from 'react';
import { CircleCheck, CircleDot } from 'lucide-react';
import type { Theme } from './App';
import { api, messageOf } from './api';
import HomeBar from './HomeBar';
import type { ProblemSummary } from './types';

function timeLeft({ started_at, minutes }: ProblemSummary) {
  if (!started_at) return null;
  const left = Math.round(minutes - (Date.now() / 1000 - started_at) / 60);
  return left > 0 ? { text: `${left} min left`, late: false } : { text: 'Time is up', late: true };
}

/** Where the candidate stands on one problem, and what clicking it will do. */
function standing(problem: ProblemSummary) {
  const done = problem.submitted;
  if (done) return { score: done.total ? `${done.passed} / ${done.total}` : 'Could not run', action: 'Report', kind: done.ok ? 'solved' : 'open' };
  const run = problem.last_run;
  if (run?.ok) return { score: `${run.total} / ${run.total}`, action: 'Review', kind: 'solved' };
  if (problem.started_at || problem.untimed || run) {
    return { score: run ? `${run.passed} / ${run.total}` : 'Not run', action: 'Resume', kind: 'open' };
  }
  return { score: '', action: 'Start', kind: 'new' };
}

export default function ProblemList({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const [problems, setProblems] = useState<ProblemSummary[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Assessment practice';
    api.problems().then(setProblems, (e) => setError(messageOf(e)));
  }, []);

  const solved = problems?.filter((p) => standing(p).kind === 'solved').length ?? 0;

  return (
    <div className="home">
      <HomeBar theme={theme} setTheme={setTheme} />
      <main className="list-page">
        <div className="list-head">
          <h1>Practice tests</h1>
          {!!problems?.length && <span className="muted num">{solved} of {problems.length} solved</span>}
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error} <button className="link" onClick={() => window.location.reload()}>Try again</button>
          </p>
        )}
        {!problems && !error && <p className="muted" role="status">Loading problems…</p>}
        {problems?.length === 0 && (
          <p className="muted">No problems found. Set PRACTICE_REPO to the folder that holds the numbered problem folders.</p>
        )}
        {!!problems?.length && (
          <table className="problems">
            <thead>
              <tr>
                <th><span className="sr-only">Status</span></th>
                <th>Problem</th>
                <th>Difficulty</th>
                <th className="wide">Type</th>
                <th className="wide">Time</th>
                <th>Tests passed</th>
                <th><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {problems.map((p) => {
                const state = standing(p);
                const left = state.kind === 'open' && !p.submitted ? timeLeft(p) : null;
                return (
                  <tr key={p.id}>
                    <td className="status-icon">
                      {state.kind === 'solved' && <CircleCheck size={16} className="tone-pass" aria-label="Solved" />}
                      {state.kind === 'open' && <CircleDot size={16} aria-label={p.submitted ? 'Submitted' : 'In progress'} />}
                    </td>
                    <td className="about">
                      <h2><a href={`#/p/${p.id}${p.submitted ? '/report' : ''}`}>{p.title}</a></h2>
                      <p>{p.summary}</p>
                      {state.score && <p className="phone num">{state.score}{state.score.includes('/') ? ' passed' : ''}{left ? ` · ${left.text}` : ''}</p>}
                    </td>
                    <td className={`level-${p.difficulty.split(/\W/)[0].toLowerCase()}`}>{p.difficulty}</td>
                    <td className="wide">{p.type}</td>
                    <td className="wide num">
                      {p.minutes} min
                      {left && <div className={left.late ? 'tone-warn' : 'muted'}>{left.text}</div>}
                    </td>
                    <td className="num">{state.score || <span className="muted">–</span>}</td>
                    <td><span className={`go ${state.kind}`} aria-hidden="true">{state.action}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </main>
    </div>
  );
}
