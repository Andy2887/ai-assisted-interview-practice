import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Theme } from './App';
import HomeBar from './HomeBar';
import type { Mode, Problem } from './types';

interface Props {
  problem: Problem;
  /** Which assistant will answer, and whether it is usable. */
  assistant: string;
  /** Lets it be set up before the clock is running. */
  picker: ReactNode;
  error: string;
  busy: boolean;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  onStart: (timed: boolean) => void;
  onMode: (mode: Mode) => void;
}

/** Nothing is timed until the candidate chooses to begin. */
export default function Start({ problem, assistant, picker, error, busy, theme, setTheme, onStart, onMode }: Props) {
  return (
    <div className="home">
    <HomeBar theme={theme} setTheme={setTheme} />
    <main className="list-page">
      <a href="#/" className="back"><ArrowLeft size={14} aria-hidden="true" /> All problems</a>
      <h1>{problem.title}</h1>
      <dl className="facts">
        <div><dt>Duration</dt><dd>{problem.minutes} minutes</dd></div>
        <div><dt>Difficulty</dt><dd>{problem.difficulty}</dd></div>
        <div><dt>Type</dt><dd>{problem.type}</dd></div>
      </dl>
      <h2>Before you start</h2>
      <ul className="rules">
        <li>You work on your own copy of the project. The original never changes.</li>
        <li>The tests are read-only. Run them as often as you like.</li>
        <li>The clock warns you with 10 minutes left and does not lock the editor.</li>
        <li>Submit ends the attempt: all tests run and you get a report.</li>
        <li>Reset puts the code back and restarts the clock.</li>
      </ul>
      <fieldset className="modes">
        <legend>Assistant</legend>
        {([
          ['guarded', 'Interview', 'Follows the rules in CLAUDE.md: explains the code. You find and fix everything.'],
          ['open', 'Open', 'Can write code. You review each change before applying it.'],
        ] as const).map(([value, name, about]) => (
          <label key={value} className="choice">
            <input type="radio" name="mode" checked={problem.mode === value} onChange={() => onMode(value)} />
            <span>{name}<small>{about}</small></span>
          </label>
        ))}
      </fieldset>
      {assistant && (
        <details className="start-assistant">
          <summary>{assistant} Change</summary>
          {picker}
        </details>
      )}
      <div className="start-actions">
        <button className="btn primary" disabled={busy} onClick={() => onStart(true)}>
          Start {problem.minutes}-minute attempt
        </button>
        <button className="btn" disabled={busy} onClick={() => onStart(false)}>Practise without a clock</button>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
    </main>
    </div>
  );
}
