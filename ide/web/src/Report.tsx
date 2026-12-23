import { useEffect, useState } from 'react';
import { ArrowLeft, CircleCheck, CircleX } from 'lucide-react';
import type { Theme } from './App';
import { api, messageOf } from './api';
import HomeBar from './HomeBar';
import { readable } from './testText';
import type { Problem } from './types';

export function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return `${seconds} sec`;
  if (minutes < 60) return `${minutes} min ${seconds % 60} sec`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} days`;
}

/** The attempt as it stood when it was submitted. Later edits do not change it. */
export default function Report({ id, theme, setTheme }: { id: string; theme: Theme; setTheme: (theme: Theme) => void }) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.open(id).then((data) => {
      setProblem(data);
      document.title = `${data.title} report · Assessment practice`;
    }, (e) => setError(messageOf(e)));
  }, [id]);

  const report = problem?.submission;
  const failed = report?.tests.filter((t) => t.status !== 'passed' && t.status !== 'skipped') ?? [];

  return (
    <div className="home">
      <HomeBar theme={theme} setTheme={setTheme} />
      <main className="list-page report">
        <a href="#/" className="back"><ArrowLeft size={14} aria-hidden="true" /> All problems</a>
        {error && <p className="error-text" role="alert">{error}</p>}
        {!problem && !error && <p className="muted" role="status">Loading report…</p>}
        {problem && !report && (
          <p>This attempt has not been submitted. <a href={`#/p/${id}`}>Back to the problem</a></p>
        )}
        {problem && report && (
          <>
            <h1>{problem.title}: attempt report</h1>
            <p className="muted">Submitted {new Date(report.at * 1000).toLocaleString()}</p>
            <dl className="facts">
              <div>
                <dt>Tests passed</dt>
                <dd className={report.ok ? 'tone-pass' : 'tone-fail'}>
                  {report.total ? `${report.passed} of ${report.total}` : 'Tests could not run'}
                </dd>
              </div>
              <div>
                <dt>Time used</dt>
                <dd>{report.seconds_used === null ? 'Untimed' : duration(report.seconds_used)}</dd>
                {report.seconds_used !== null && report.seconds_used > problem.minutes * 60 && (
                  <dd className="small tone-warn">Over the {problem.minutes} minute limit</dd>
                )}
              </div>
              <div><dt>Questions to the assistant</dt><dd>{report.questions.length}</dd></div>
            </dl>

            <div className="start-actions">
              <a className="btn" href={`#/p/${id}`}>Back to the code</a>
            </div>
            <p className="muted small">To start again, use Reset in the editor.</p>

            <h2>Tests</h2>
            {!!report.total && !failed.length && <p><CircleCheck size={14} className="tone-pass" aria-hidden="true" /> Nothing failed.</p>}
            {!report.total && <p>No test ran. A syntax error or a timeout can cause this.</p>}
            <ul className="report-list">
              {failed.map((t) => (
                <li key={t.id}><CircleX size={14} className="tone-fail" aria-label="Failed" /> {readable(t.name)}</li>
              ))}
            </ul>

            <h2>Files changed</h2>
            {!report.changes.length && <p>None.</p>}
            <ul className="report-list">
              {report.changes.map((c) => (
                <li key={c.path}>
                  <code>{c.path}</code>
                  <span className="num muted">{c.created ? 'new, ' : ''}+{c.added} −{c.removed}</span>
                </li>
              ))}
            </ul>

            <h2>Questions you asked</h2>
            {!report.questions.length && <p>None.</p>}
            <ol className="report-questions">
              {report.questions.map((q, i) => (
                <li key={i}>
                  <p>{q.question}</p>
                  <p className="muted small">
                    {[
                      new Date(q.at * 1000).toLocaleTimeString(),
                      q.mode === 'open' ? 'Open mode' : 'Interview mode',
                      q.proposed.length && `Changes proposed to ${q.proposed.join(', ')}`,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </li>
              ))}
            </ol>
          </>
        )}
      </main>
    </div>
  );
}
