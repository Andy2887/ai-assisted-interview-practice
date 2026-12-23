import { useEffect, useRef, useState } from 'react';
import { api, messageOf } from './api';
import { duration } from './Report';
import type { Problem } from './types';

interface Props {
  problem: Problem;
  flush: () => Promise<boolean>;
  onClose: () => void;
}

/** Stays open while the tests run, so nothing can be edited halfway through a submission. */
export default function Submit({ problem, flush, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const stop = useRef<HTMLButtonElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  // The disabled Submit would drop focus outside the dialog, where Escape is not caught.
  useEffect(() => { if (busy) stop.current?.focus(); }, [busy]);

  const left = problem.started_at ? Math.round(problem.started_at + problem.minutes * 60 - Date.now() / 1000) : null;

  async function submit() {
    setBusy(true);
    setNote('');
    try {
      if (!(await flush())) throw new Error('Your last edit could not be saved, so nothing was submitted.');
      const data = await api.submit(problem.id);
      if (data.submission) window.location.hash = `#/p/${problem.id}/report`;
      else setNote('Stopped. Nothing was submitted.');
    } catch (e) {
      setNote(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="submit-title" onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      // Chromium lets a second Escape through a cancelled dialog.
      onKeyDown={(e) => { if (busy && e.key === 'Escape') e.preventDefault(); }}>
      <h2 id="submit-title">Submit this attempt?</h2>
      <p>
        All tests run once more and the attempt ends{left !== null && left > 0 ? ` with ${duration(left)} left` : ''}. You get
        a report. You can still edit and run the code, but the report will not change.
      </p>
      {busy && <p role="status"><span className="btn-spinner" aria-hidden="true" /> Running all tests…</p>}
      {note && <p className="error-text" role="alert">{note}</p>}
      <div className="dialog-actions">
        {busy
          ? <button ref={stop} className="btn" onClick={() => api.cancelRun(problem.id).catch((e) => setNote(messageOf(e)))}>Stop</button>
          : <button className="btn" onClick={() => dialog.current?.close()} autoFocus>Keep working</button>}
        <button className="btn primary" disabled={busy} onClick={submit}>Submit</button>
      </div>
    </dialog>
  );
}
